// Scorching Beam's explosions (2026-12-07; research/immolate-explosions-2026-12-07.md; open question scorching-beam-shockwave).
//
// The explosion is a hit event of the skill: the Fire Explosion row (config_skill_damage 462, kind 1), with the beam tick's own damage
// group tags (Hit 6001060 among them) and its own hit rule (Split 759831 / 681194: bHitParent 1, bHitBrother 1, brother group 2, table 30).
// So every reader of the beam's hits counts it: crit events at the beam's spell crit chance, the beam's ailment attempts, the hit-pass
// facts (hits and crit hits per second), the loop's explosion hit with the beam's strike effects, and Shockwave's explosions.
//
// The cadence comes from the Split the setup runs. A support selects a Split through its stone affixes' node 436 (skillLogicId), as
// scripts/build-skill-timing.mjs reads it: Immolate (Noble)'s 181890304 row 2 → Split 681194. The base Split is the skill's own
// (skill-timing `splitId`, 759831). Each Split's "on each loop" group (component 105493: requireChargeLevelEqualOrMoreThan, everyXLoop,
// countingFromFirstXLoop) and its reactions:
// - 759831: 0 / 1 / 0, `reaction_check_level` → explosion + `reaction_clear_level`: an explosion when the channel's charge level is met
//   (max stacks), the stacks cleared; one explosion per full channel (the hit cycle's maxChannelStacks uses). Proven (data).
// - 681194: 0 / 3 / 0, `reaction_explosion` + `reaction_self_explosion`, no level check and no stack clear: an explosion every 3rd channel
//   loop at max stacks too, the stacks kept. Proven at the data level; the field identity (everyXLoop is the middle i32) is inferred from
//   the schema order in components_default_value.json. `reaction_self_explosion` has bNoDamage 1, hitCountLimit 0: no hit on the dummy.
// Inferred: one channel loop is one planner beam use; the explosion crits with its own roll and rolls the beam's ailments; the first
// explosion on the 3rd loop (countingFromFirstXLoop 0 read as counting from the first loop); one explosion per exploding loop for the
// events (extra Beams: open); each crit event counted (Aeterna Martyr's once-a-frame flag not applied: open).
import { AFFIX_RECIPES } from "./data/game/affix-recipes.generated.js";
import { SUPPORT_STONES } from "./data/game/skill-game-values.generated.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";

// The channel-loop explosion component of each Split that has one (SkillEditor export, component 105493 and its reactions).
export const CHANNEL_LOOP_EXPLOSIONS = Object.freeze({
  759831: Object.freeze({ skill: "Scorching Beam", levelCheck: true, everyXLoop: 1, clearsStacks: true, status: "proven (data): an explosion at the charge-level check (max stacks), stacks cleared" }),
  681194: Object.freeze({ skill: "Scorching Beam", levelCheck: false, everyXLoop: 3, clearsStacks: false, status: "proven (data): an explosion every 3rd channel loop, no stack requirement, stacks kept (everyXLoop field identity inferred)" })
});

// The Split a support stone selects (node 436 skillLogicId on one of its affixes), or null.
const supportSplitCache = new Map();
export function supportSelectedSplit(supportName) {
  if (supportSplitCache.has(supportName)) return supportSplitCache.get(supportName);
  const stone = SUPPORT_STONES[supportName];
  let split = null;
  for (const [id] of [...(stone?.base || []), ...(stone?.star || [])]) {
    JSON.stringify(AFFIX_RECIPES[id] ?? null, (key, value) => {
      if (split == null && value?.n === 436 && Number.isInteger(value.p?.skillLogicId)) split = value.p.skillLogicId;
      return value;
    });
    if (split != null) break;
  }
  supportSplitCache.set(supportName, split);
  return split;
}

// The Split a setup of `skillName` runs: the one an enabled support named after the skill selects, else the skill's own.
export function setupSplit(skillName, supports = []) {
  for (const support of supports || []) {
    if (!support || support.enabled === false) continue;
    const name = String(support.name || "");
    if (!name.startsWith(`${skillName}:`)) continue;
    const split = supportSelectedSplit(name);
    if (split != null) return { splitId: split, support: name };
  }
  return { splitId: skillTimingSs13[skillName]?.splitId ?? null, support: null };
}

/**
 * The beam's explosion cadence for a setup.
 * @param {object} p
 * @param {Array} p.supports the setup's supports ({ name, enabled })
 * @param {number} p.maxChannelStacks the uses of one full channel a level-check Split explodes after
 * @param {string} [p.skillName]
 * @returns {{ splitId, support, levelCheck, clearsStacks, cycleUses, explosionsPerUse, reason }}
 */
export function beamExplosionCadence({ supports = [], maxChannelStacks = 5, skillName = "Scorching Beam" } = {}) {
  const { splitId, support } = setupSplit(skillName, supports);
  const rule = CHANNEL_LOOP_EXPLOSIONS[splitId] || null;
  if (!rule) return { splitId, support, levelCheck: false, clearsStacks: false, cycleUses: 0, explosionsPerUse: 0, reason: `Split ${splitId ?? "unknown"} has no channel-loop explosion` };
  const full = Math.max(1, Math.round(Number(maxChannelStacks) || 1));
  const cycleUses = rule.levelCheck ? full : Math.max(1, rule.everyXLoop);
  const reason = rule.levelCheck
    ? `Split ${splitId}: one explosion when the channel reaches max stacks (every ${cycleUses} uses), stacks cleared`
    : `Split ${splitId}${support ? ` (${support})` : ""}: one explosion every ${cycleUses} channel loops, stacks kept at max`;
  return { splitId, support, levelCheck: rule.levelCheck, clearsStacks: rule.clearsStacks, cycleUses, explosionsPerUse: 1 / cycleUses, reason };
}
