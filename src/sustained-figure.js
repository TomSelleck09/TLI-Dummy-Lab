// The build's Sustained figure as the stat sheet and the stats sidebar show it ("Total modeled DPS"), read from a planner result alone: which skill the
// stat sheet opens on, whether the damage paths or the beam's Ignite path give its total, and the total's sum. Pure, no display text: src/stat-sheet.js
// builds its model on it, and calculateSustained (src/planner.js) reads the figure from a pass that has nothing else (2026-12-27).
import { sustainedBeamDps } from "./scorching-beam-delivery.js";
import { isFocusSkill, isPassiveInActiveSlot } from "./magus-active-slot.js";

// The Spirit Magus summons keep the catalog's Aura role (they seal Mana like an Aura) in an Aura slot and, on Iris 1 / 2, in an
// active slot (src/magus-active-slot.js), but deal damage through their Minion: a setup the planner lists as a Minion damage
// source (src/skill-damage-profiles.js, engine "minion") is a damage skill here whatever its role (2026-10-21: a new Iris build
// with only a Magus showed "No active skill" and an empty list). So is a Focus in an active slot (2026-12-31): its strikes are its own hits.
const activeSlotFocus = (setup) => isPassiveInActiveSlot(setup) && isFocusSkill(setup);
export function statSheetSkillOptions(planner) {
  const minionSummons = new Set((planner.damageSources || []).filter((source) => source.profile?.engine === "minion").map((source) => source.setupKey));
  return planner.activation.setups.filter((setup) => setup.enabled && (!["aura", "passive", "support"].includes(setup.role) || minionSummons.has(setup.setupKey) || activeSlotFocus(setup)));
}

// On the damage-path branch the sustained total also takes Ill Omen and Spacetime Turbulence, as damagePaths.sustained.totalDps does (Turbulence
// since 2026-11-12: research/build-20t-mind-control-audit-2026-11-12.md G2).
const sustainedModeledDps = ({ hitDps, dotDps, reapingDps }) => hitDps + dotDps + reapingDps;

/** The skill the stat sheet shows (`selectedKey`, else the one that deals the build's modeled damage), its models, and its total modeled DPS. */
export function shownDamage(planner, selectedKey) {
  const options = statSheetSkillOptions(planner);
  // Without a saved choice, open on the skill that deals the build's modeled damage (not simply the first setup).
  const modeledNames = new Set((planner.damageSources || []).filter((source) => source.status === "modeled").map((source) => source.name));
  // A modeled source whose own hit or damage over time deals nothing (no uses: a Main Skill set to Never with nothing triggering it, or one not
  // pressed while another skill is held, Config tab Skill use) yields to the next one that deals damage.
  const dealsDamage = (setup) => setup?.name === "Scorching Beam" || (planner.skillHits || []).some((hit) => hit.modeled && hit.setupKey === setup?.setupKey) || (planner.skillDots || []).some((dot) => dot.modeled && dot.setupKey === setup?.setupKey) || (planner.minions || []).some((item) => item.modeled && item.setupKeys?.includes(setup?.setupKey));
  const skill = options.find((setup) => setup.setupKey === selectedKey || setup.name === selectedKey)
    || options.find((setup) => activeSlotFocus(setup) && setup.setupKey === planner.mainSkill?.setupKey && dealsDamage(setup))
    || options.find((setup) => modeledNames.has(setup.name) && dealsDamage(setup)) || options.find((setup) => modeledNames.has(setup.name)) || options[0];
  const active = Boolean(skill && planner.activation.activeNames.has(skill.name));
  const beam = active && skill?.name === "Scorching Beam";
  // A main skill whose own damage over time is modeled (src/skill-dot-model.js, e.g. Wilting Beam).
  const skillDot = active ? (planner.skillDots || []).find((dot) => dot.setupKey === skill?.setupKey && dot.modeled) || null : null;
  // A skill whose hits the generic spell-hit engine models (src/skill-hit-model.js, e.g. Fire Burst).
  const skillHit = active ? (planner.skillHits || []).find((hit) => hit.setupKey === skill?.setupKey && hit.modeled) || null : null;
  // A Minion skill (src/minion-damage-model.js, e.g. a Module's Overstrike): the Minion that the setup activates.
  const minion = active ? (planner.minions || []).find((item) => item.modeled && item.setupKeys.includes(skill?.setupKey)) || null : null;
  const cycle = beam ? planner.nativeHitCycle : null;
  const ignite = beam ? planner.theoretical?.combat?.expectedActiveIgnite : null;
  const reapingDps = beam ? planner.combatProjection?.reapingDps || 0 : 0;
  // Builds with Trauma or Wilt use the combined damage paths (all ailments and
  // independent Reaping sources); Ignite-only builds keep the calibrated recount.
  // No saved choice and no skill that deals damage of its own (a Main Skill set to Never with nothing triggering it, Config tab Skill use): the
  // build's damage paths still give its total (another skill's hits, the follower).
  const paths = beam || skillDot || skillHit || minion || (!selectedKey && planner.damagePaths && !options.some(dealsDamage)) ? planner.damagePaths : null;
  // "Total modeled DPS": one definition on both paths (research/damage-path-switch-2026-10-12.md §4): the sustained hit
  // figure plus every DoT and Reaping as dealt to the target (mitigated), as damagePaths.sustained sums it.
  // The beam as delivered to the dummy (src/scorching-beam-delivery.js sustainedBeamDps), as damagePaths.sustained and the recount read it.
  const beamDps = cycle ? sustainedBeamDps(planner.beamDelivery, cycle) : 0;
  const totalDps = paths ? sustainedModeledDps({ hitDps: paths.sustained.beamDps + paths.sustained.hits.reduce((sum, hit) => sum + hit.dps, 0), dotDps: paths.sustained.dots.reduce((sum, dot) => sum + dot.dps, 0), reapingDps: paths.sustained.reaping.reapingDps }) + (paths.sustained.illOmen?.dps || 0) + (paths.sustained.turbulence?.dps || 0)
    : cycle ? sustainedModeledDps({ hitDps: beamDps, dotDps: ignite?.expectedDps || 0, reapingDps }) : null;
  return { options, skill, active, beam, skillDot, skillHit, minion, cycle, ignite, beamDps, reapingDps, paths, totalDps };
}

/**
 * The sidebar's Sustained under "All skills" (src/stats-sidebar.js sidebarTotalsModel): the shown skill's total modeled DPS, 0 without modeled damage,
 * null where the row shows a dash. `recount`: whether the result has a recount timeline (a finished planner's own by default).
 */
export function sustainedFigure(planner, { recount = Boolean(planner.dummyRecount?.timeline) } = {}) {
  const shown = shownDamage(planner);
  const modeledSource = (planner.damageSources || []).some((source) => source.status === "modeled" && source.name === shown.skill?.name);
  return (shown.beam && planner.nativeHitCycle) || (recount && modeledSource) ? shown.totalDps ?? null : 0;
}
