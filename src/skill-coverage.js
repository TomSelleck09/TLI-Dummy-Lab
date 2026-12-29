import { isInstantSetup } from "./instant-skills.js";
import { stillAtFrameCap } from "./channel-climb.js";
import { activationMediumUsesSkill } from "./activation-medium-use.js";
import { enemyBuffSet } from "./unit-buff-set.js";
import { auraMinionReachText, auraScopeCoverage, isAuraMinionLineSource } from "./aura-damage.js";
import { supportClauseSummary, resolveSupportEffects } from "./support-effects.js";
import { aegisOfFireState, AEGIS_OF_FIRE } from "./aegis-of-fire.js";
import { isFireOnlyLedgerLine } from "./ailment-shared.js";
import { curseTakenEffect, NO_DUMMY_EFFECT_CURSES } from "./curse-effects.js";
import { refdataSkillCatalogSs13, refdataSupportCatalogSs13 } from "./data/catalogs/refdata-ss13.js";
import { installedSupportRejected, supportRuleText } from "./support-compatibility.js";
import { turnPlanner, turnText } from "./rotating-supports.js";
import { isMinionOwnedSkill, minionOwnedSkill } from "./minion-skill-owners.js";
import { defensiveAuraRead, engineLineStatus, plannerEngines, refineCoverage } from "./line-coverage.js";
import { CURSE_SECONDS } from "./press-schedule.js";
import { TERRAIN_COOLDOWN_SECONDS, terrainDurationFactor } from "./terrain-curse.js";
import { aimAverageAt } from "./aim-model.js";
import { KNOCKBACK_CONVERTERS, OWN_KNOCKBACK_DISTANCE, knockbackDistanceTotals, knockbackGiven } from "./knockback-distance.js";
import { storedElixirText } from "./stored-elixirs.js";
import { chainsText } from "./youga-ultimate-one.js";

// Coverage badges for skills, auras, curses and supports, derived from the
// planner's own outputs (ledgers, aura entries, Aim sources, curse limit,
// enemy ailments) instead of a hard-coded name list.
//
// classifySkillCoverage(planner, { skillName, supportName, installed, enabled })
//   → { status, reason }
// Statuses: "In calc", "Partly modeled", "Not modeled", "No DPS effect",
// "Inactive", "Not installed".

// Skills the planner calculates hits for (src/planner.js models Scorching Beam's
// beam hits, explosion and ailments). Other "main" skills only contribute
// through the effects they apply (debuffs, enemy ailments).
const MODELED_MAIN_SKILLS = new Set(["Scorching Beam"]);
// Other skills are modeled when the planner's damage sources say so (src/skill-damage-profiles.js).
const modeledDamageSource = (planner, skillName) => (planner?.damageSources || []).find((source) => source.name === skillName && source.status === "modeled") || null;

// Skills whose damage buff cannot be sustained on the dummy and whose own hits have no model. Empty since chunk 9: Speed Phantom's Euphoria is
// read in src/empower-buffs.js (a Boss gives 5 stacks per explosion, record 594989).
const UNSUSTAINED_SKILLS = {};
// Skills whose own effect the planner does not model (Not modeled, with the reason). Youga's trait skills (catalog entries
// from scripts/import-refdata-skill-catalog.mjs) deal no damage of their own; what they do acts through Youga's Clockwork Core
// (src/youga-ultimate-one.js; yougaSkillCoverage below reads it). These reasons stand only without that state.
const UNMODELED_SKILLS = {
  "Stasis Vault": "Youga trait skill: Slow in the vault and its Clockwork Core projectile effects (Penetrate, Recall) are not modeled",
  "Supreme Descent": "Youga trait skill: the teleport is not modeled, and its Chains of Enslavement need Youga's Clockwork Core",
  "Selves of All Realms": "Youga trait skill: the Alternate Spacetime effects it grants are not modeled"
};
// Badge reasons for support clauses on Stasis Vault (exported for tests; research/youga-recall-mechanics-2026-10-18.md).
export const STASIS_VAULT_DAMAGE_REASON = "Stasis Vault deals no damage of its own; whether its supports reach Recalled hits is unconfirmed (game data favours no: a Recalled hit stays the bolt's own; see Open questions)";
export const STASIS_VAULT_AREA_REASON = "widens Stasis Vault (reference data: 50% of Skill Area bonuses apply to its 10 m radius, up to 140%); the Recall count, the Recall cooldown and the Vault uptime do not depend on the radius, and the dummy stands inside the vault (best case), so no figure moves; whether it matters in game is unconfirmed (see Open questions)";
// Supports whose effect only reaches an unmodeled part of the skill (Not modeled, with the reason). Clockwork Core is the
// support Youga's base trait grants (src/trait-board-grants.js); its effects are read by src/youga-ultimate-one.js
// (yougaCoreCoverage below), so its reason here stands only without that state.
const UNMODELED_SUPPORTS = {
  "Clockwork Core": "Youga trait support (I Am the Ultimate One): the Core summon, the Spell Tangle attachment at Max Tangle Quantity, the cooldown reduction on Critical Strikes and the bonuses it shares with the skill are not modeled. The support it replaces is left out of the calculation",
  "Focus Acceleration": "Focus Pts speed only: the Focus skills' orb / spike hits are modeled at their Focus-gain-bound rate, and general Focus Speed lines scale it (src/focus-speed.js), but this support's own Focus Speed is not read yet"
};

// Skills with no effect on damage to the dummy.
const NON_DAMAGE_SKILLS = {
  "Delayed Pain": "defensive skill",
  "Energy Fortress": "defensive aura",
  "Swiftness": "movement-speed aura",
  "Swiftness Dew": "movement-speed Elixir (+Movement Speed for 3 s)"
};

// Supports whose every effect is non-damage, wherever they are installed.
const NON_DAMAGE_SUPPORTS = {
  "Restrain": "aura reservation (Sealed Mana Compensation) only",
  "Precise Restrain": "aura reservation (Sealed Mana Compensation) only",
  "Seal Conversion": "moves the aura's reservation to Life",
  "Precise: Seal Conversion": "moves the aura's reservation to Life",
  "Magic Dash": "mobility charges and Movement Speed only",
  "Quick Mobility": "mobility cast speed and cooldown only",
  "Defense Layers": "Energy Shield only",
  "Iron Fortification": "Armor only"
};

// Supports whose damage line only scales the supported skill's own damage, or
// that only change area / cast behaviour. On an aura or curse (no damage of its
// own) they have no dummy-DPS effect.
const OWN_DAMAGE_OR_AREA_SUPPORTS = {
  "Increased Area": "skill area; its additional damage applies only to the supported skill's own damage",
  "Terrain of Malice": "instant cast and curse area; the dummy stands inside the area (best case)"
};

// On a curse: the planner treats curse uptime as continuous (a curse without Terrain of Malice is pressed when it lapses), so duration and
// cooldown supports change nothing. With Terrain of Malice (src/terrain-curse.js, user decision 2026-12-07) the curse holds only while its area
// lives, D of every max(trigger, cooldown): its duration, cooldown and trigger supports move that uptime (terrainCurseCoverage).
const CURSE_UPTIME_SUPPORTS = new Set(["Activation Medium: Preparation", "Extended Duration", "Cooldown Reduction"]);

// A curse with Terrain of Malice (planner.terrainCurses): Terrain itself and the supports or clauses that set the area's duration, its cooldown or
// its trigger. In calc (provisional: open question terrain-curse-area-end) where the area is up part of the time, else No DPS effect (the area
// outlasts its period, so the curse holds). Null when the setup carries no Terrain area or the support / clause is none of these.
function terrainCurseCoverage(planner, supportName, setup, clause = null) {
  const entry = (planner?.terrainCurses || []).find((item) => item.setupKey === setup?.setupKey) || (planner?.terrainCurses || []).find((item) => item.name === setup?.name);
  if (!entry) return null;
  const family = clause?.family;
  const timing = clause ? ["trigger", "cooldown", "duration"].includes(family) || /persistently|instant-cast/i.test(clause.text || "") : supportName === "Terrain of Malice" || supportName === "Preparation" || CURSE_UPTIME_SUPPORTS.has(supportName);
  if (!timing) return null;
  const pct = `${Math.round((entry.uptimeExact ?? entry.uptime) * 10000) / 100}%`;
  if (entry.uptimeExact < 1) return result("Provisional", `${supportName === "Terrain of Malice" ? `${setup.name} holds on the dummy only while its Terrain of Malice area lives` : `sets ${setup.name}'s Terrain of Malice area cadence`}: ${entry.cadence}, uptime ${pct} (src/terrain-curse.js; open question terrain-curse-area-end)`);
  // The area outlasts its period, so the curse holds. A duration or cooldown clause it would not outlast it without keeps it so (Sage Groundshaker
  // badges, 2026-12-23: Timid's Cooldown Reduction, x0.982 without it).
  if (clause && Number.isFinite(clause.value) && ["duration", "cooldown"].includes(family)) {
    const seconds = family === "duration" ? entry.durationSeconds * terrainDurationFactor((entry.durationLines || []).filter((line) => line.source !== clause.source || line.text !== clause.text)) / terrainDurationFactor(entry.durationLines || []) : entry.durationSeconds;
    const speed = TERRAIN_COOLDOWN_SECONDS / entry.cooldownSeconds, without = family === "cooldown" ? clause.additional ? speed / (1 + clause.value / 100) : speed - clause.value / 100 : speed;
    if (seconds < Math.max(entry.intervalSeconds ?? 0, TERRAIN_COOLDOWN_SECONDS / Math.max(1e-9, without)) - 1e-9) return result("In calc", `keeps ${setup.name} up all the time: ${entry.cadence}; without it the area would end before the next one`);
  }
  // Else the press-time reading (terrainHeldCurse) and the rules below decide.
  return null;
}

// On Aim: these change Aim's duration, cooldown or trigger cadence, which feed the
// derived Aim uptime (src/aim-model.js).
const AIM_UPTIME_SUPPORTS = new Set(["Activation Medium: Preparation", "Extended Duration", "Cooldown Reduction", "Activation Medium: Elite"]);

// Ledger categories whose values are counts or flat amounts, not percentages.
const UNITLESS_CATEGORY = /stacks|limit|per second|rating|^Base /i;
const round = (value) => Number(Number(value).toFixed(2));
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const signed = (value) => `${value >= 0 ? "+" : ""}${round(value)}`;

function categoryText(category) {
  if (!category) return "";
  return /^(Additional|Increased) /.test(category) ? category[0].toLowerCase() + category.slice(1) : category;
}

// Every {source, value|percent, category?} the calculation used, in priority
// order (entries with categories first, so reasons read well).
const contributionCache = new WeakMap();
// Keys holding lines an engine read but did not apply (build-mechanics' generic.inactive, the Minion model's unread lines,
// the Ignite ledger's inactive sources, dropped curses): never a contribution.
// A hit's `ledger` is its primary component's lists; a line that lands only on another part (a converted part such as Hammer of Ash's
// "pummel>Erosion", an Explosion) sits in that component's own lists (10 T Hammer of Ash line sweep L2, 2026-12-05: Precise: Erosion
// Amplification's "+60.69% additional Erosion Damage" moved the build ×1.6 while its badge read "the build deals no Erosion damage").
// Only components that deal damage (perUse > 0) count, so a line on a 0-hit or gated-off part does not read In calc.
const COMPONENT_LINE_LISTS = ["added", "increased", "additional", "combatAdditional", "taken", "penetration", "armourPenetration", "maxOnly", "minOnly"];
function visitDealingComponents(hit, visitList) {
  for (const component of hit?.components || []) {
    if (!(Number(component?.perUse) > 0)) continue;
    for (const key of COMPONENT_LINE_LISTS) if (component[key] && typeof component[key] === "object") visitList(component[key]);
  }
}
const SKIPPED_KEYS = new Set(["inactive", "inactiveSources", "unread", "unrecognized", "unsupported", "dropped", "overLimit"]);
// Shared with src/line-coverage.js, which matches tooltip lines against the same ledgers.
export function plannerContributions(planner) { return contributions(planner); }
function contributions(planner) {
  if (!planner || typeof planner !== "object") return [];
  if (contributionCache.has(planner)) return contributionCache.get(planner);
  const list = [];
  const seen = new Set();
  const visit = (node, depth, fallbackCategory = "") => {
    if (!node || typeof node !== "object" || depth > 6 || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { node.forEach((item) => visit(item, depth + 1, fallbackCategory)); return; }
    const value = Number.isFinite(node.value) ? node.value : Number.isFinite(node.percent) ? node.percent : null;
    if (typeof node.source === "string" && value !== null) list.push({ source: node.source, value, category: node.category || fallbackCategory, bucket: typeof node.bucket === "string" ? node.bucket : "", text: typeof node.text === "string" ? node.text : "" });
    for (const [key, child] of Object.entries(node)) if (key !== "state" && !SKIPPED_KEYS.has(key) && child && typeof child === "object") visit(child, depth + 1, fallbackCategory);
  };
  // Talent batch T7: a ledger only counts when its engine runs in this build. The Ignite ledger (and the build-mechanics
  // lines feeding it) also feeds Trauma, Wilt and skill DoTs (src/ailment-shared.js), so it counts with any DoT or the
  // beam; the beam hit ledger with the beam; an ailment with a base. Lists of lines an engine did not apply are skipped.
  const active = planner.activation?.activeNames || new Set();
  const beam = active.has("Scorching Beam");
  // An ailment counts with a base and a chance to inflict it (badge movement probe 2026-11-15: a Base Ignite or Base Ailment line on the no-gear
  // Hammer of Ash, whose hits have no Ignite or Trauma chance, opened the ledger, so Fearless Warcry's Ailment Damage line counted and the press
  // rotation pressed it for nothing).
  const ailmentEntries = Object.values(planner.ailments || {}).filter((entry) => entry && typeof entry === "object" && (entry.base?.max ?? 1) > 0 && !(entry.chancePercent === 0 && !(entry.combat?.steadyDps > 0)));
  // An applier's not-Ignited chance alone counts (10 T Barrier Burst triage L1, 2026-11-18: the dummy starts clean).
  const igniteApplies = (applier) => applier.chancePercent > 0 || applier.notActiveChancePercent > 0;
  const anyDot = ailmentEntries.length > 0 || (planner.skillDots || []).some((dot) => dot?.modeled) || (planner.theoretical?.totals?.baseIgniteDamage?.max > 0 && (beam || (planner.igniteAppliers || []).some(igniteApplies)));
  const igniteActive = planner.theoretical?.totals?.baseIgniteDamage?.max > 0 && (planner.igniteAppliers || []).some(igniteApplies);
  if (beam || igniteActive || !planner.activation) {
    visit(planner.theoretical?.combat?.ledger, 0);
    visit(planner.theoretical?.ledger, 0);
    visit(planner.mechanics, 0);
  } else if (anyDot) {
    // Without the beam and Ignite, only the non-Fire lines of the Ignite ledger reach a DoT (src/ailment-shared.js).
    const shared = (lines) => (Array.isArray(lines) ? lines : []).filter((line) => !isFireOnlyLedgerLine(line));
    visit(shared(planner.theoretical?.combat?.ledger), 0);
    visit(shared(planner.theoretical?.ledger), 0);
    const { generic, ignite, hit, ...rest } = planner.mechanics || {};
    visit(rest, 0);
    visit(shared(generic?.applied).filter((line) => line.dot), 0);
    for (const lines of Object.values(ignite || {})) visit(shared(lines), 0);
  }
  visit(planner.aim?.sources, 0);
  visit(planner.activation ? ailmentEntries : planner.ailments, 0);
  if (beam || !planner.activation) visit(planner.directHit?.ledger, 0, "hit damage");
  // The generic engines (talent batch T7): spell / attack hits, skill DoTs, Minions and the weapon model, so a line one of
  // them applied reads "In calc" (it read "Inactive" / "No DPS effect" when only the beam and the Ignite path were visited).
  for (const hit of planner.skillHits || []) if (hit?.modeled) { visit(hit.ledger, 0, "hit damage"); visit(hit.rate?.castSpeedSources, 0); visit(hit.rate?.cooldownSources, 0); visit(hit.crit?.conditionalSources, 0); visitDealingComponents(hit, (list) => visit(list, 0, "hit damage")); }
  for (const dot of planner.skillDots || []) if (dot?.modeled) visit(dot.ledger, 0, "damage over time");
  for (const minion of planner.minions || []) if (minion?.modeled) visit(minion.lines, 0, "minion");
  if ((planner.skillHits || []).some((hit) => hit?.modeled && hit.rate?.speedType === "attack-speed")) {
    const weapon = planner.weaponAttack;
    visit(weapon?.additional, 0); visit(weapon?.increased, 0); visit(weapon?.addedToAttacks, 0); visit(weapon?.attackSpeed?.sources, 0); visit(weapon?.crit?.sources, 0);
  }
  contributionCache.set(planner, list);
  return list;
}

// The per-skill ledgers of the generic engines (src/skill-hit-model.js hits, src/minion-damage-model.js Minions) for one
// skill: support lines they applied (additional, added, crit-only, speed, cooldown). Read only by the support badges, so
// the tooltip-line coverage (plannerContributions) keeps its own ledger set (B7).
function skillLedgerContributions(planner, skillName) {
  const list = [];
  const seen = new Set();
  const visit = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 6 || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { node.forEach((item) => visit(item, depth + 1)); return; }
    const value = Number.isFinite(node.value) ? node.value : Number.isFinite(node.percent) ? node.percent : null;
    if (typeof node.source === "string" && value !== null) list.push({ source: node.source, value, category: node.category || "", bucket: "", text: typeof node.text === "string" ? node.text : "" });
    for (const [key, child] of Object.entries(node)) if (!["state", "profile", "setup"].includes(key) && child && typeof child === "object") visit(child, depth + 1);
  };
  for (const hit of planner?.skillHits || []) if (hit?.name === skillName) { visit(hit.ledger, 0); visit(hit.crit?.critOnlySources, 0); visit(hit.rate?.castSpeedSources, 0); visit(hit.rate?.cooldownSources, 0); visitDealingComponents(hit, (list) => visit(list, 0)); }
  for (const minion of planner?.minions || []) if ((minion?.setupNames || []).includes(skillName)) visit(minion.lines, 0);
  return list;
}

// Clause statuses the support resolver gave this support on this setup (src/support-effects.js).
function supportClauses(planner, setup, supportName) {
  if (!setup) return null;
  return supportClauseSummary(planner?.supportEffects?.[setup.setupKey] || setup.supportEffects, supportName);
}
const clauseList = (clauses, limit = 3) => { const text = clauses.slice(0, limit).map((clause) => `"${clause.text}"`).join(", "); return clauses.length > limit ? `${text}, …` : text; };

function nameVariants(name, parent) {
  const variants = new Set([name]);
  let short = name;
  if (parent && short.startsWith(`${parent}: `)) short = short.slice(parent.length + 2);
  variants.add(short);
  variants.add(short.replace(/\s*\((?:Noble|Magnificent)\)$/, ""));
  return [...variants].filter((entry) => entry.length >= 3);
}

function matchingContributions(planner, name, parent, extra = []) {
  const patterns = nameVariants(name, parent).map((variant) => new RegExp(`(?<![\\w])${escapeRegExp(variant)}(?![\\w])`));
  const byValue = new Map();
  for (const entry of [...contributions(planner), ...extra]) {
    if (!entry.value || !patterns.some((pattern) => pattern.test(entry.source))) continue;
    const key = round(entry.value);
    if (!byValue.has(key)) byValue.set(key, entry);
  }
  return [...byValue.values()];
}

function contributionReason(entries, limit = 3) {
  const text = entries.slice(0, limit).map((entry) => entry.text
    || `${signed(entry.value)}${UNITLESS_CATEGORY.test(entry.category) ? "" : "%"}${entry.category ? ` ${categoryText(entry.category)}` : ` (${entry.source})`}`).join(", ");
  return entries.length > limit ? `${text}, …` : text;
}

function humanizeEffectKey(key) {
  const percent = /Percent$/.test(key);
  // An enemy-count gated Aura stat (Precise: Domain Expansion's "at least 5 enemies"; the Boss dummy counts as 5).
  if (/CrowdPercent$/.test(key)) return { percent, label: `${humanizeEffectKey(key.replace(/CrowdPercent$/, "Percent")).label} (at least 5 enemies: the Boss dummy counts as 5)` };
  const words = key.replace(/Percent$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").split(" ");
  const label = words.map((word, index) => index === 0 && /^(additional|increased)$/i.test(word) ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1)).join(" ");
  return { percent, label };
}

function auraEffectReason(entry) {
  const effects = Object.entries(entry?.effectiveEffects || {}).filter(([, value]) => Number.isFinite(value) && value !== 0);
  return effects.map(([key, value]) => { const { percent, label } = humanizeEffectKey(key); return `${signed(value)}${percent ? "%" : ""} ${label}`; }).join(", ");
}

function enemyAilmentFrom(planner, name) {
  return planner?.mechanics?.enemyAilments?.types?.find((type) => typeof type.source === "string" && (type.source === name || type.source.endsWith(`: ${name}`)));
}

// damage: a Not modeled clause that would change dummy damage (counts against the header badge).
const result = (status, reason = "", damage = false) => (damage ? { status, reason, damage: true } : { status, reason });

// Youga – The Ultimate One's trait skills and Clockwork Core (src/youga-ultimate-one.js, planner.yougaUltimateOne): what each
// does on the dummy, from the settled state; null without that state (another hero), so the fixed reasons above stand.
const pct = (value) => `${Math.round(value * 1000) / 10}%`;
function yougaSkillCoverage(planner, skillName) {
  const y = planner?.yougaUltimateOne;
  const key = { "Stasis Vault": "vault", "Supreme Descent": "descent", "Selves of All Realms": "selves" }[skillName];
  if (!y?.active || !key || !y.traitSkills?.[key]) return null;
  const off = y.traitSkills?.pressed === false ? "never pressed (the Trait Skill switch on the Config tab is off)" : null;
  if (skillName === "Stasis Vault") {
    if (off) return result("Inactive", off);
    if (!y.vault) return result("Inactive", "not active");
    const recall = !y.core?.applied ? `no Recall (${y.core?.reason || "Clockwork Core supports no skill"})` : !y.projectile?.canRecall ? `no Recall (${y.main?.name} cannot Recall: ${y.projectile?.recallBlock})` : `Recall: ${Math.round((y.solved?.recallHitsPerUse || 0) * 1000) / 1000} extra hits per ${y.main.name} use${y.recallHits ? "" : " (Recalled hits switched off)"}`;
    return result("In calc", `pressed on cooldown, up ${pct(y.vault.uptime)} (lasts ${Math.round(y.vault.baseDuration * 100) / 100} s, cooldown ${Math.round(y.vault.cooldown * 100) / 100} s${y.vault.permanent ? "; kept up by I Come to Claim My Due" : ""}); ${recall}; Slow: No DPS effect (provisional readings in the assumptions)`);
  }
  if (skillName === "Supreme Descent") {
    if (off) return result("Inactive", off);
    const chains = y.chains ? chainsText(y.chains) : "";
    if (!y.governance) return y.chains?.applied ? result("Provisional", chains) : result("No DPS effect", `teleport, no damage of its own. ${chains}`.trim());
    return result("In calc", `${chains ? `${chains} ` : ""}It links the dummy (an Elite) with Chains of Enslavement, so I Command All's Governance is held at ${y.governanceStacks} stacks (+${y.governanceStacks}% additional Clockwork Core damage); link duration unpublished, held while pressed on cooldown (provisional)`);
  }
  if (off) return result("Inactive", off);
  if (!y.selves) return result("Inactive", "not active");
  const alt = y.alternate;
  const effect = !alt ? (y.core?.reason || "Clockwork Core supports no skill") : alt.lines?.length ? `${alt.skill}: ${alt.lines.map((line) => `${line.text} (${line.working})`).join("; ")}` : `${alt.skill}'s Alternate Spacetime effect: ${alt.status} (${alt.reason})`;
  const status = alt?.lines?.length || alt?.status === "In calc" || y.lift ? "In calc" : alt?.status === "Not modeled" ? "Not modeled" : "Inactive";
  return result(status, `pressed on cooldown, up ${pct(y.selves.uptime)} (lasts ${Math.round(y.selves.duration * 100) / 100} s, cooldown ${Math.round(y.selves.cooldown * 100) / 100} s); ${effect}${y.lift ? `; I Need Not Lift a Finger +${y.lift.percent}% additional Core damage, up ${pct(y.selves.afterUptime)}` : ""}`, status === "Not modeled");
}
/** Activation Medium: Resonance on a skill whose Resonance comes from a trait skill's presses: which skill casts it, and that the wait for a press is not read. */
function resonanceSourceNote(planner, clause, setup) {
  if (clause?.family !== "trigger" || clause.event !== "resonance") return "";
  const names = (planner?.activation?.setups || []).filter((item) => item !== setup && item.setupKey !== setup?.setupKey && item.enabled !== false && item.traitGranted && (item.supports || []).some((support) => support.enabled !== false && support.name === "Activation Medium: Resonance Activation")).map((item) => item.name);
  return names.length ? `; it is cast by a use of ${names.join(" / ")} that finds it off cooldown, read as pressed often enough that its cooldown sets the pace (best case, open question youga-supreme-descent-presses)` : "";
}
function yougaCoreCoverage(planner) {
  const y = planner?.yougaUltimateOne;
  if (!y?.active) return null;
  if (!y.core?.applied) return result("Inactive", y.core?.reason || "Clockwork Core supports no skill");
  const parts = [
    y.tangles.reading ? `${y.tanglesUsed} Tangles on the Core each trigger ${y.main.name} at its casting interval (${Math.round((y.solved?.coreUsesPerSecond || 0) * 1000) / 1000} Clockwork Core triggers/s; Tangle casts cannot activate Spell Burst) (user-supplied 2026-10-18); only these Core triggers hit: the player's casts only summon or move the Core and fire nothing (user-decided 2026-10-18 from game-code evidence)` : "one use per casting interval (Tangle switch off)",
    `-0.1 s Cooldown for all skills per crit: cooldowns ÷ ${Math.round((y.solved?.critFactor || 1) * 10000) / 10000}`,
    "its bonuses (Youga's +X% additional Clockwork Core Damage lines) reach the skill's hits"
  ];
  return result("In calc", `${parts.join("; ")}. Provisional readings, listed in the assumptions. The support it replaces is left out of the calculation`);
}

// Whether a modeled source reads an Empower / Warcry buff entry's lines (src/empower-buffs.js): a skill hit whose components carry
// its source, a DoT for a DoT line, a modeled Minion for a Minion line, a hit for speed / Lucky, the Mark, Numbed on the dummy.
/** Whether a ledger of this build reads one of the buff entry's lines (src/empower-buffs.js). */
export function empowerBuffReaches(planner, entry) {
  const hits = (planner?.skillHits || []).filter((hit) => hit.modeled);
  const prefix = entry.kind === "warcry" ? `${entry.skill}: Warcry buff` : `${entry.skill}: `;
  const minions = (planner?.minions || []).filter((minion) => minion.modeled);
  const anyHit = hits.length > 0 || Boolean(planner?.activation?.activeNames?.has?.("Scorching Beam"));
  // An ailment with a base but no chance to inflict it is no DoT on the dummy (badge movement probe 2026-11-15: a Base Ignite line on the no-gear
  // Hammer of Ash, which has no Ignite chance, made Fearless Warcry's Ailment Damage line read and the press rotation press it for nothing).
  const igniteChance = (planner?.igniteAppliers || []).some((applier) => applier.chancePercent > 0 || applier.notActiveChancePercent > 0) || planner?.theoretical?.totals?.applicationChancePercent > 0;
  const anyDot = (planner?.skillDots || []).length > 0 || Object.values(planner?.ailments || {}).some((ailment) => ailment?.base?.max > 0 && (ailment.chancePercent > 0 || ailment.combat?.steadyDps > 0)) || (planner?.theoretical?.totals?.baseIgniteDamage?.max > 0 && igniteChance);
  return (entry.lines || []).some((line) => {
    // The Warcry buff lines carry no `kind` (src/empower-buffs.js WARCRY buffs): a damage line, or a Minion line when flagged.
    // Before 2026-10-27 they matched no branch, so Shockwave Warcry read Inactive on a Combo skill whose Finisher took it
    // (badge movement probe, scripts/badge-movement-probe.mjs).
    const kind = line.kind || (line.minion ? "minion" : "damage");
    if (kind === "damage") return line.reach === "dot" || /Ailment Damage dealt by/.test(line.text) ? anyDot : hits.some((hit) => (hit.components || []).some((component) => (component.additional || []).some((item) => String(item.source || "").startsWith(prefix)))) || (line.reach === "all" && (anyDot || anyHit));
    // Growth moves damage only through a line that reads it (a per-Growth line, Circle of Life, Merging Stream) or, up all the time, the Stage.
    if (kind === "growth") return minions.some((minion) => minion.magus && ((minion.magus.partTimeGrowthMatters ?? minion.magus.initialGrowthMatters) || minion.heroTraits?.merging?.receivedPercent > 0));
    if (kind === "minion" || line.minion) return minions.length > 0;
    if (kind === "speed" || kind === "lucky") return anyHit;
    if (kind === "mark") return Boolean(planner?.mark?.active);
    // The dummy's unit buff set (W8 step 2): the enemy-ailment model's types, the same names as its list.
    if (kind === "numbed") return (enemyBuffSet(planner?.mechanics?.enemyAilments)?.types() ?? (planner?.mechanics?.enemyAilments?.types || []).map((type) => type.name)).includes("Numbed");
    return false;
  });
}

// Why a buff skill's buff (Empower Euphoria, Warcry buff) does nothing on the dummy, or null when it reaches something (the badge's rule
// below: Inactive / Not modeled, or no ledger reads it). Read by the press rotation (src/press-schedule.js): such a skill is not pressed.
// `otherDamageOnly`: the skill's own hits and damage over time are left out, so a buff that only boosts the skill's own hits reads idle. The
// press rotation asks this for a Mobility skill under the damage-window rule (user decision 2026-11-23: a Mobility skill is pressed for the
// damage it keeps up, not for its own hits; 8 T Ghost Blade audit G8, 2026-12-21: Speed Phantom's Spell-only Euphoria reached only its own
// Remnant explosion and kept it pressed every 2.1 s, 47.7% of your time).
export function idleBuffReason(planner, skillName, { otherDamageOnly = false } = {}) {
  const entry = (planner?.empowerEffects?.entries || []).find((item) => (item.kind === "euphoria" || item.kind === "warcry") && item.skill === skillName && item.lines && !item.item) || null;
  if (!entry) return null;
  if (entry.status === "Inactive" || entry.status === "Not modeled" || !entry.active) return entry.text || entry.status || "inactive";
  const view = otherDamageOnly ? { ...planner, skillHits: (planner?.skillHits || []).filter((hit) => hit?.name !== skillName), skillDots: (planner?.skillDots || []).filter((dot) => dot?.name !== skillName) } : planner;
  return empowerBuffReaches(view, entry) || matchingContributions(view, skillName).length > 0 ? null : otherDamageOnly ? `it boosts nothing but ${skillName}'s own hits` : `nothing in this build reads it`;
}

// The skill-hit result of a modeled hit source that never fires on the dummy (its inactive reason, or 0 uses and 0 DPS), or null.
// The setup a skill badge reads: the enabled one first (a build that keeps the captured Selena setup also holds a disabled Scorching
// Beam setup listed before the board's; its supports read "not yet classified" from it; batch 7 badge fixes, 2026-10-28).
function coverageSetup(planner, skillName) {
  const setups = (planner?.activation?.setups || []).filter((item) => item.name === skillName);
  return setups.find((item) => item.enabled !== false && (!planner.activation.activeNames || planner.activation.activeNames.has(item.name))) || setups[0];
}
function idleSkillHit(planner, skillName) {
  if (!modeledDamageSource(planner, skillName)) return null;
  return (planner?.skillHits || []).find((hit) => hit.name === skillName && (hit.inactiveReason || (hit.modeled && !(hit.rate?.usesPerSecond > 0) && !(hit.combat?.dps > 0)))) || null;
}
const IDLE_SKILL_REASON = /^supports .+, which never fires on the dummy/;
// A clause that only states how long the previous clause's buff lasts ("The buff lasts 2s") shares that clause's status.
function inheritBuffDuration(lines) {
  lines.forEach((line, index) => { if (index && /^The buff lasts [\d.]+ ?s$/i.test(line.text)) Object.assign(line, result(lines[index - 1].status, lines[index - 1].reason)); });
  return lines;
}

function classifySkill(planner, skillName, setup) {
  const role = setup?.role;
  if (NON_DAMAGE_SKILLS[skillName]) return result("No DPS effect", NON_DAMAGE_SKILLS[skillName]);
  if (setup && planner?.activation?.activeNames && !planner.activation.activeNames.has(skillName)) return result("Inactive", "switched off on the board");
  // A Mobility skill the press rotation does not press (user decision 2026-11-23, src/press-schedule.js `notPressed`: nothing it keeps up moves
  // a damage figure): its own hits and damage over time deal nothing, so the skill changes no figure (the same four figures as switched off).
  const notPressed = setup?.setupKey ? (planner?.hitRateFacts?.pressInputs?.skills || []).find((item) => item.key === setup.setupKey && item.notPressed) : null;
  if (notPressed && planner?.pressRotation) return result("No DPS effect", notPressed.reason);
  // A listed skill whose hits the skill-hit engine now models (Speed Phantom's Remnant explosion; badge movement probe 2026-10-27:
  // it moved every probe build while it read Not modeled): its hits are in calc, the rest of its text is not.
  const listed = UNSUSTAINED_SKILLS[skillName] || UNMODELED_SKILLS[skillName];
  if (listed && (planner?.skillHits || []).some((hit) => hit.modeled && hit.name === skillName && (!setup || hit.setupKey === setup.setupKey))) return result("Partly modeled", `its hits are in the calculation (skill-hit engine); not modeled: ${listed}`, true);
  if (UNSUSTAINED_SKILLS[skillName]) return result("Not modeled", UNSUSTAINED_SKILLS[skillName]);
  const youga = yougaSkillCoverage(planner, skillName);
  if (youga) return youga;
  if (UNMODELED_SKILLS[skillName]) return result("Not modeled", UNMODELED_SKILLS[skillName]);
  // Empower Skills' Euphoria and Warcry Skills' own buffs (census 2026-10-26 #1 / #3 / #7; src/empower-buffs.js): the board copy's
  // entry (an item copy that is stronger replaces it). In calc where a ledger reads the buff, Inactive where nothing reads its bucket.
  const buffEntry = (planner?.empowerEffects?.entries || []).find((entry) => (entry.kind === "euphoria" || entry.kind === "warcry") && entry.skill === skillName && entry.lines && !entry.item) || null;
  if (buffEntry && (role === "empower" || role === "main" || (setup?.tags || []).some((tag) => tag === "Empower" || tag === "Warcry"))) {
    // A buff skill with hits of its own (Speed Phantom's Remnants): its hits stay in the figures whatever the buff does.
    const ownHits = (planner?.skillHits || []).some((hit) => hit.modeled && hit.name === skillName && (!setup || hit.setupKey === setup.setupKey));
    if (ownHits && (buffEntry.status === "Inactive" || !buffEntry.active)) return result("In calc", `its hits are in the calculation; its buff: ${buffEntry.text}`);
    if (buffEntry.status === "Inactive" || !buffEntry.active) return result(buffEntry.status === "Not modeled" ? "Not modeled" : "Inactive", buffEntry.text, buffEntry.status === "Not modeled");
    const reaches = ownHits || empowerBuffReaches(planner, buffEntry) || matchingContributions(planner, skillName).length > 0;
    if (!reaches) return result("Inactive", `nothing in this build reads it: ${buffEntry.text}`);
    return result(buffEntry.status === "Partly modeled" ? "Partly modeled" : "In calc", buffEntry.text, buffEntry.status === "Partly modeled");
  }
  if (buffEntry && buffEntry.status === "Not modeled") return result("Not modeled", buffEntry.text, true);
  // A curse skill past the curse limit applies all the same (user decision 2026-10-21; src/curse-limit.js): no Inactive badge,
  // the skill bar and tooltip carry the warning.
  if (role === "empower" && skillName === "Aim") {
    const aim = planner?.aim;
    if (!aim?.active) return result("Inactive", "Aim is turned off in combat conditions");
    const uptime = aim.damagePercent ? aim.averageDamagePercent / aim.damagePercent * 100 : 0;
    return result("In calc", `${signed(aim.damagePercent)}% additional damage while active (${signed(aim.averageDamagePercent)}% average); ${aim.uptimeLabel || `${round(uptime)}% uptime`}`);
  }
  // Elixir Skills (core audit B8, src/elixir-model.js): the Elixir Effect's value lines, time-averaged by the uptime that Charging
  // Progress per second gives on the dummy (it is never defeated, so kill-based charging is 0 there).
  const elixir = (setup?.tags || []).includes("Elixir") ? (planner?.lineEffects?.combat?.elixir?.setups || []).find((item) => item.name === skillName) : null;
  if (elixir) {
    if (elixir.kind === "restoration") return result("No DPS effect", "Restoration Elixir: restores Life / Mana");
    if (elixir.stored) return elixir.values.some((value) => value.damage) ? result("In calc", `${storedElixirText(elixir)} (${elixir.values.filter((value) => value.damage).map((value) => value.text).join("; ")} × ${round(elixir.effectFactor)} Elixir Skill Effect): it counts in the 5 s and 20 s windows and the 60 s recount, not in the sustained figure (provisional)`) : result("No DPS effect", `${storedElixirText(elixir)}; its Elixir Effect changes no dummy damage`);
    if (!(elixir.uptime > 0)) return result("Not on dummy", `charged by defeating enemies (${elixir.progressPerCharge} Charging Progress per charge); the dummy is never defeated and no "Elixir Skills gain N Charging Progress every second" line recharges it`);
    const fed = elixir.effectLines.filter((line) => line.derivedText && line.damage);
    const unread = elixir.states.filter((line) => line.damage);
    const uptime = `uptime ${round(elixir.uptime * 100)}% (${elixir.castsPerSecond} casts/s × ${elixir.durationSeconds} s; provisional)`;
    if (!fed.length) return result(unread.length ? "Not modeled" : "No DPS effect", unread.length ? `${uptime}; not modeled: ${unread.map((line) => line.text).join("; ")}` : `${uptime}; its Elixir Effect changes no dummy damage`);
    const reason = `${fed.map((line) => `${line.text} → ${line.derivedText} on average`).join("; ")}; ${uptime}`;
    return unread.length ? result("Partly modeled", `${reason}; not modeled: ${unread.map((line) => line.text).join("; ")}`) : result("In calc", reason);
  }
  if (MODELED_MAIN_SKILLS.has(skillName)) {
    const level = matchingContributions(planner, skillName).find((entry) => /level/.test(entry.source));
    return result("In calc", `hit and ailment ledgers${level ? `; ${signed(level.value)}% ${categoryText(level.category) || "damage"} from skill level` : ""}`);
  }
  const damageSource = modeledDamageSource(planner, skillName);
  // A modeled hit source the engine found unable to fire on the dummy (Ice Focus without Frostbite, a weapon restriction,
  // a Focus skill whose trigger never happens): the skill-hit result decides, not the profile (gear-pact batch G14).
  const idleHit = idleSkillHit(planner, skillName);
  // A Focus skill's own buff (src/focus-buffs.js, W6c 2026-11-03) holds while the skill is on the board, whether its hits fire or not
  // (Ice Focus without Frostbite still gives its additional Cold Damage).
  const focusBuffLines = (planner?.modifierTexts || []).filter((line) => line.focusBuff === skillName && line.origin === "derived");
  // The buff counts where one of its lines reaches the build's damage (src/line-coverage.js engineLineStatus): Ice Focus's additional Cold Damage
  // on a build with no Cold damage reads nothing (badge movement probe 2026-11-15: In calc on nine Fire / Physical probes, moving none).
  const focusBuffRead = idleHit && focusBuffLines.length ? focusBuffLines.filter((line) => engineLineStatus(line.text, planner) === "In calc") : [];
  if (idleHit && focusBuffLines.length) return result(focusBuffRead.length ? "In calc" : "Inactive", `Focus buff: ${[...new Set(focusBuffLines.map((line) => line.text))].join(", ")}${focusBuffRead.length ? "" : " (no line of it reaches this build's damage)"}; its own hits: ${idleHit.inactiveReason || "they never fire on the dummy in this build (0 uses per second)"}`);
  if (idleHit) return result("Inactive", idleHit.inactiveReason || "it never fires on the dummy in this build (0 uses per second)");
  if (damageSource) {
    const level = matchingContributions(planner, skillName).find((entry) => /level/.test(entry.source));
    // A profile that names parts of the skill it does not model (src/skill-damage-profiles.js / skill-hit-profiles.js `unmodeled`).
    const unmodeled = damageSource.profile.unmodeled || [];
    if (unmodeled.length) return result("Partly modeled", `${damageSource.profile.damageType} damage (${damageSource.profile.engine} engine); not modeled: ${unmodeled.join(", ")}`, true);
    // The engine names what is modeled: hits (skill-hit, the item-trigger and Main-Skill-trigger engines), damage over time
    // (skill-dot) or Minion damage (2026-10-18: every engine read "damage over time", Homing Frost Bolt's hits included).
    const kind = damageSource.profile.engine === "skill-dot" ? "damage over time" : damageSource.profile.engine === "minion" ? "Minion damage" : "hits";
    // A random damage roll the DoT engine settled (src/skill-dot-model.js randomRoll: Voltaic Ripple's Voltage, Lucky or the average).
    const randomRoll = damageSource.profile.randomRoll ? Object.values(planner?.ailments || {}).find((item) => item?.skillDot && item.name === skillName && item.randomRoll)?.randomRoll : null;
    return result("In calc", `${damageSource.profile.damageType} ${kind} (${damageSource.profile.engine} engine)${randomRoll ? `; ${randomRoll.text}` : ""}${level ? `; ${signed(level.value)}% ${categoryText(level.category) || "damage"} from skill level` : ""}`);
  }
  if (role === "aura") {
    const entry = planner?.aura?.entries?.find((item) => item.name === skillName);
    const matches = matchingContributions(planner, skillName);
    // Its buff on your Minions (G1, src/aura-damage.js auraAllyMinionLines) is named apart: the Minion's copy is not yours (Selfless).
    if (matches.length) { const own = matches.filter((item) => !isAuraMinionLineSource(item.source)); return result("In calc", [own.length ? auraEffectReason(entry) || contributionReason(own) : "", auraMinionReachText(entry, planner)].filter(Boolean).join("; ") || contributionReason(matches)); }
    // No ledger line names this aura: decide per stat whether it can reach the dummy at all
    // (src/aura-damage.js), e.g. Weapon Amplification without a Physical ailment, Swiftness.
    const scoped = entry ? auraScopeCoverage(entry, planner) : null;
    if (scoped) return result(scoped.status, scoped.reason);
    return result("Not modeled", Object.keys(entry?.effectiveEffects || {}).length ? "aura effects are not applied to dummy damage" : "no captured aura effects");
  }
  const matches = matchingContributions(planner, skillName);
  const ailment = enemyAilmentFrom(planner, skillName);
  if (role === "main") {
    const applied = [contributionReason(matches), ailment ? `inflicts ${ailment.name}` : ""].filter(Boolean).join(", ");
    // A Mobility skill whose text deals no damage (Blink: "Casts the skill and moves in the target direction"): nothing of its own
    // to model. On the board it is the build's Mobility Skill, so the "after using Mobility Skills" lines are held (user rule
    // 2026-10-14, best-case switch mobilitySkillUsed). It read "Not modeled" before 2026-10-18.
    const tags = new Set(setup?.tags || []);
    const deals = (refdataSkillCatalogSs13.find((entry) => entry.name === skillName)?.effects || []).some((text) => /\bDeals?\b|Damage\b/.test(String(text)));
    if (!applied && tags.has("Mobility") && !deals) {
      const held = (planner?.lineEffects?.lines || []).filter((line) => line.condition === "mobility" && line.active);
      return held.length ? result("In calc", `no damage of its own; as the build's Mobility Skill it holds the "after using Mobility Skills" lines (best case, user rule 2026-10-14): ${held.map((line) => `${line.source}: ${line.text}`).join("; ")}`) : result("No DPS effect", "a Mobility skill with no damage of its own");
    }
    return applied ? result("Partly modeled", `${applied}; its own damage is not modeled`) : result("Not modeled", "its own damage is not in the calculation");
  }
  if (matches.length || ailment) return result("In calc", [contributionReason(matches), ailment ? `inflicts ${ailment.name}` : ""].filter(Boolean).join(", "));
  // Typed damage-taken curses (src/curse-effects.js, gear-pact batch G3): applied as a derived line; no ledger row names the
  // curse when the build deals no damage of its type (Electrocute on a Fire build), so it changes nothing there.
  if (role === "curse") {
    // The Minion engine reads the dummy's damage taken and resistance from the curse's derived lines, but no Minion ledger row names
    // the curse (badge movement probe 2026-10-27: Vulnerability, Timid, Biting Cold, Scorch moved the Minion probes while they read
    // Inactive / Not modeled).
    const derived = (planner?.modifierTexts || []).filter((line) => line.origin === "derived" && String(line.source || "").startsWith(skillName));
    const taken = curseTakenEffect(skillName);
    const minionTakes = (minion) => !taken || taken.type === "Hit" || (minion.skills || []).some((skill) => skill.type === taken.type || skill.baseType === taken.type);
    if (derived.length && (planner?.minions || []).some((minion) => minion.modeled && minionTakes(minion))) return result("In calc", `on the Minions' hits: ${derived.map((line) => line.text).join("; ")}`);
    if (taken) {
      const reads = (planner?.modifierTexts || []).some((line) => line.origin === "derived" && String(line.source).startsWith(`${skillName} curse`));
      return reads ? result("Inactive", `+${taken.value}% additional ${taken.type} Damage taken: the build deals no ${taken.type === "Hit" ? "hit" : taken.type} damage that reads it`) : result("Not modeled", "curse effect is not applied");
    }
    // Ominous's Ill Omen line: the training dummy is immune (user-confirmed 2026-12-03, src/ill-omen.js), so left out; with Reap
    // Purification its provisional continuous reading is in the figures (switch illOmen). Scorch reaches a Fire Minion through the planner's
    // own curse value, with no ledger row of its name (chunk 9: the two rule B fails of the badge probe, since 2026-10-27).
    if (skillName === "Ominous" && planner?.illOmen?.main?.applied) return result("In calc", `Ill Omen with Reap Purification, best case (switch "Ill Omen"): ${planner.illOmen.main.factor}× the DoT and Reap damage as True Damage (src/ill-omen.js; provisional)`);
    if (skillName === "Ominous" && planner?.illOmen?.main?.reason) return result("Not on dummy", `Ill Omen: ${planner.illOmen.main.reason} (src/ill-omen.js)`);
    if (skillName === "Scorch" && planner?.conditions?.scorch !== false && (planner?.minions || []).some((minion) => minion.modeled && (minion.skills || []).some((skill) => skill.type === "Fire" || skill.baseType === "Fire"))) return result("In calc", "+Fire Damage taken on the Minions' Fire hits");
    if (NO_DUMMY_EFFECT_CURSES[skillName]) return result("Not on dummy", NO_DUMMY_EFFECT_CURSES[skillName]);
    // The two curses with their own models (src/curse-effects.js DEDICATED_CURSE_MODELS) where no ledger row names them: a build with no damage
    // of their reach (badge movement probe 2026-11-15: both read "Not modeled" on Physical / Erosion probes, as though the curse were unread).
    const engines = plannerEngines(planner);
    const fire = !engines || engines.beam || engines.ignite || engines.dotTypes.has("Fire") || engines.hits.some((hit) => [...(hit.dealtTypes || [hit.damageType]), ...(hit.components || []).flatMap((component) => [component.type, component.originalType])].includes("Fire"));
    if (skillName === "Scorch" && !fire) return result("Inactive", "Scorch lowers the dummy's Fire Resistance: the build deals no Fire damage that reads it");
    const anyDot = (planner?.skillDots || []).some((dot) => dot?.modeled) || Object.values(planner?.ailments || {}).some((ailment) => ailment?.combat?.steadyDps > 0) || planner?.theoretical?.totals?.applicationChancePercent > 0;
    if (skillName === "Entangled Pain" && !anyDot) return result("Inactive", "Entangled Pain's additional Damage Over Time taken: the build deals no damage over time that reads it");
  }
  // A Spirit Magus's Empower Skill sits on the catalog with role "empower": it belongs to its summon, and the Minion model casts it (chunk 7).
  if (isMinionOwnedSkill(skillName)) return result("In calc", `a Minion skill of ${minionOwnedSkill(skillName)?.owner || "its summon"}: the Minion model casts it`);
  return result(role === "curse" ? "Not modeled" : "Partly modeled", role === "curse" ? "curse effect is not applied" : "not yet classified");
}

// An installed support the game does not allow on the skill (src/support-compatibility.js installedSupportRejected; the
// planner flags it `incompatible` and leaves it out of the calculation): the rule it breaks, or null. Saved setups keep it.
function incompatibleSupport(supportName, skillName, setup) {
  const installed = setup?.supports?.find((item) => item.name === supportName);
  if (installed?.granted && !installed.incompatible) return null;
  const support = refdataSupportCatalogSs13.find((entry) => entry.name === supportName);
  const skill = refdataSkillCatalogSs13.find((entry) => entry.name === skillName);
  if (!installed?.incompatible && !installedSupportRejected(support, skill, setup?.supports || [])) return null;
  return supportRuleText(support);
}

// Terrain of Malice on a curse the press rotation would press when it lapses (src/press-schedule.js: every 5 s, its Split's duration): one cast
// holds the curse in its area, so it takes none of the Main Skill's time (badge movement probe 2026-11-15: ×1.25 on the no-gear Hammer of Ash with
// Scorch while it read No DPS effect). Null when it is not that case (the rotation off, or the curse not on the board).
function terrainHeldCurse(planner, supportName, setup) {
  if (supportName !== "Terrain of Malice" || !setup?.setupKey || !planner?.pressRotation) return null;
  const input = (planner.hitRateFacts?.pressInputs?.skills || []).find((item) => item.key === setup.setupKey);
  // Since 2026-12-07 (src/terrain-curse.js) a Terrain curse is pressed when its area ends, an instant cast (no time): it still frees the press time
  // a curse without Terrain takes every 5 s.
  const freed = input?.kind === "held" || (input?.kind === "pressed" && input.pressSeconds === 0 && /Terrain of Malice/.test(String(input.useNote || "")));
  return freed ? result("In calc", `${setup.name} is an instant cast with Terrain of Malice, recast when its area ends, so it takes none of the Main Skill's time where it would be pressed every ${CURSE_SECONDS} s (src/press-schedule.js); the curse's own effect is unchanged`) : null;
}

// A trigger clause (an Activation Medium's trigger, a Tangle) that makes a setup the press rotation would press triggered-only (src/press-schedule.js
// untriggeredKind "pressed"): the Main Skill keeps that press's time, so the figure moves even where the trigger's own condition is not modeled
// (badge movement probe 2026-11-15: Activation Medium: Life / Rejuvenation on Resurrection Warcry, a Tangle on Bull's Rage beside an attack read
// Not modeled and moved): Provisional, for a clause that otherwise reads Not modeled (a medium another model reads, Activation Medium: Sentry's
// re-deploy, keeps its own reading). On a setup the rotation would not press (its buff read by nothing) it frees nothing: the clause keeps its reading.
const TRIGGER_CLAUSE = /attempts to trigger|triggers the supported skill|\bcast as a (?:Spell )?Tangle\b|\bCreates Tangles?\b/i;
function instantResonance(planner, clause, setup) {
  const note = resonanceSourceNote(planner, clause, setup);
  return note ? result("Provisional", `casts ${setup.name} for you${note}`) : null;
}
function pressFreedBy(planner, supportName, setup, clause) {
  if (!setup?.setupKey || !planner?.pressRotation || !(clause.family === "trigger" || TRIGGER_CLAUSE.test(clause.text || ""))) return null;
  const input = (planner.hitRateFacts?.pressInputs?.skills || []).find((item) => item.key === setup.setupKey);
  if (input?.kind !== "triggered" || input.untriggeredKind !== "pressed") return null;
  const tangle = /tangle/i.test(supportName) && /triggered by a Tangle/.test(input.reason || "");
  if (!tangle && !String(input.reason || "").includes(`triggered by ${supportName}:`) && !String(input.reason || "").includes(`used automatically by ${supportName} `)) return null;
  // A buff, curse, Elixir or Defensive skill (6 T claim audit B3, 2026-12-21): its own model reads the trigger's casts (src/empower-buffs.js,
  // src/terrain-curse.js, src/elixir-model.js, src/defensive-buffs.js), so the freed press time is the whole reading: In calc. A hero-trait
  // granted skill keeps its trait model's reading. Only the triggers those models rate count (an "always attempts" Elite / Boss / interval medium,
  // Preparation's "Prepares the supported skill every N s"); an event medium (Spell Burst, Demolisher, Multistrike, …), a trigger with no rate on
  // the dummy (a player state, a movement event) or a Tangle keeps Provisional: the buff keeps its older reading there. A Terrain of Malice curse
  // up only part of the time keeps its area reading (terrainCurseCoverage).
  const terrain = terrainCurseCoverage(planner, supportName, setup, clause);
  if (terrain) return terrain;
  // An instant skill takes none of your time by hand either (src/instant-skills.js, 2026-12-27): the trigger frees nothing.
  if (isInstantSetup(setup)) return !tangle && !setup.traitGranted && ratedTrigger(clause) && (setup.tags || []).some((tag) => BUFF_SKILL_TAGS.has(tag)) ? result("No DPS effect", `${setup.name} is an instant cast: pressing it yourself would take none of the Main Skill's time either; its own buff, curse or Defensive model reads the trigger's casts`) : instantResonance(planner, clause, setup);
  if (!tangle && !setup.traitGranted && ratedTrigger(clause) && (setup.tags || []).some((tag) => BUFF_SKILL_TAGS.has(tag))) return result("In calc", `makes ${setup.name} triggered-only, so the Main Skill keeps the time its press took (src/press-schedule.js); its own buff, curse or Defensive model reads the trigger's casts`);
  return result("Provisional", `makes ${setup.name} triggered-only, so the Main Skill keeps the time its press took (src/press-schedule.js); the trigger's own condition and casts are not modeled${resonanceSourceNote(planner, clause, setup)}`);
}
// An Elixir's trigger where something counts the Elixir's casts (Sage Groundshaker badges, 2026-12-23: Activation Medium: Perpetual Motion read Not
// modeled on both Elixirs): Feline Stimulant hears a Main Skill's triggered casts, and a trigger that casts with no enemy near has them going before
// the fight (src/gain-start.js castOutOfCombat).
function triggeredCastsRead(planner, supportName, setup, clause) {
  if (clause.family !== "trigger" || !ratedTrigger(clause) || !(setup?.tags || []).includes("Elixir")) return null;
  const elixir = (planner?.lineEffects?.combat?.elixir?.setups || []).find((item) => item.name === setup.name);
  if (!(elixir?.castsPerSecond > 0)) return null;
  const state = planner.lineEffects.state || {}, main = planner.mainSkill?.setupKey === setup.setupKey && state.mainTriggeredUsesPerSecond > 0 && (planner.lineEffects.combat.timedEffects || []).some((effect) => effect.id === "felineStimulant" && effect.active);
  if (main) return result("In calc", `casts the Main Skill ${round(elixir.castsPerSecond)} times a second: Feline Stimulant counts each triggered cast`);
  const counted = planner.miraculousGain || (planner.blessings?.entries || []).some((entry) => (entry.gainSources || []).some((source) => source.available && (source.casts || source.random)));
  return elixir.outOfCombat && counted ? result("In calc", `casts ${setup.name} with no enemy near too, so what its casts give is up when the fight starts`) : null;
}
const BUFF_SKILL_TAGS = new Set(["Curse", "Empower", "Warcry", "Elixir", "Defensive"]);
const RATED_TRIGGER_KINDS = new Set(["target", "interval"]);
const ratedTrigger = (clause) => RATED_TRIGGER_KINDS.has(clause.kind) || /^Prepares the supported skill every [\d.]+ ?s\b/i.test(String(clause.text || ""));

function classifySupport(planner, supportName, skillName, setup) {
  const role = setup?.role;
  if (NON_DAMAGE_SKILLS[skillName]) return result("No DPS effect", `supports ${skillName} (${NON_DAMAGE_SKILLS[skillName]})`);
  if (NON_DAMAGE_SUPPORTS[supportName]) return result("No DPS effect", NON_DAMAGE_SUPPORTS[supportName]);
  if (UNSUSTAINED_SKILLS[skillName]) return result("Not modeled", `supports ${skillName}: ${UNSUSTAINED_SKILLS[skillName]}`);
  const youga = supportName === "Clockwork Core" ? yougaCoreCoverage(planner) : null;
  if (youga) return youga;
  if (UNMODELED_SUPPORTS[supportName]) return result("Not modeled", UNMODELED_SUPPORTS[supportName]);
  // A supported skill that never fires on the dummy (Ice Focus without Frostbite: its Focus Pts never fill): its supports act on
  // nothing, whatever their own clauses read (batch 7 badge fixes, 2026-10-28: Frigid Wind / Solemn Chill read In calc).
  const idle = idleSkillHit(planner, skillName);
  if (idle) return result("Inactive", `supports ${skillName}, which never fires on the dummy in this build: ${idle.inactiveReason || "0 uses per second"}`);
  if (role === "aura") {
    const entry = planner?.aura?.entries?.find((item) => item.name === skillName);
    const source = entry?.supportEffectSources?.find((item) => item.source === supportName);
    if (source) {
      const parts = [source.increasedPercent ? `${signed(source.increasedPercent)}% Aura Effect` : "", source.additionalPercent - (source.receivedPercent || 0) ? `${signed(source.additionalPercent - (source.receivedPercent || 0))}% additional Aura Effect` : "", source.receivedPercent ? `${signed(source.receivedPercent)}% additional Aura Effect received (yours only: your Minions take the Aura's full effect)` : ""].filter(Boolean);
      if (defensiveAuraRead(entry, planner) === false) return result("Counted in stats", `${parts.join(", ") || "Aura Effect"} on ${skillName}: its buff is defence only and no line of the build turns it into damage`);
      return result("In calc", `${parts.join(", ") || "Aura Effect"} on ${skillName}`);
    }
    if ((entry?.unsupportedSupportEffects || []).some((item) => (item?.source ?? item?.name ?? item) === supportName)) return result("Not modeled", `its Aura Effect on ${skillName} is not applied`);
    if (OWN_DAMAGE_OR_AREA_SUPPORTS[supportName]) return result("No DPS effect", OWN_DAMAGE_OR_AREA_SUPPORTS[supportName]);
  }
  if (role === "curse") {
    const terrain = terrainCurseCoverage(planner, supportName, setup);
    if (terrain) return terrain;
    const held = terrainHeldCurse(planner, supportName, setup);
    if (held) return held;
    if (CURSE_UPTIME_SUPPORTS.has(supportName)) return result("No DPS effect", "duration/cooldown only; curse uptime is already continuous");
    if (OWN_DAMAGE_OR_AREA_SUPPORTS[supportName]) return result("No DPS effect", OWN_DAMAGE_OR_AREA_SUPPORTS[supportName]);
  }
  if (role === "empower" && skillName === "Aim") {
    const source = planner?.aim?.sources?.find((item) => item.source === `Support: ${supportName}`);
    if (source) return result("In calc", `${signed(source.value)}% ${source.category || "Aim effect"}`);
    if (AIM_UPTIME_SUPPORTS.has(supportName)) {
      const aim = planner?.aim;
      const own = (entry) => entry?.source === `Support: ${supportName}` || entry?.source === supportName;
      const lines = [
        ...(aim?.durationSources || []).filter(own).map((entry) => `${signed(entry.value)}% ${entry.kind === "additional" ? "additional " : ""}Duration`),
        ...(aim?.cooldownSources || []).filter(own).map((entry) => `${signed(entry.value)}% ${entry.kind === "additional" ? "additional " : ""}Cooldown Recovery Speed`),
        ...(own(aim?.trigger) || own(aim?.prepared?.ownTrigger) ? [aim.trigger.text] : [])
      ];
      if (!lines.length) return result("Partly modeled", "its Aim duration/cooldown/trigger line is not recognised by the Aim model");
      if (aim?.uptimeSource === "manual") return result("Partly modeled", `${lines.join(", ")} feeds the derived uptime (${round(aim.derivedUptimePercent)}%), but ${aim.uptimeLabel}`);
      if (aim && !own(aim.trigger) && !own(aim.prepared?.ownTrigger) && aimStill(aim, { cooldown: (aim.cooldownSources || []).find(own), duration: (aim.durationSources || []).find(own) })) return result("No DPS effect", `${lines.join(", ")}: Aim is up ${round(aim.uptimePercent)}% of the time with or without it alone (${aim.uptimeLabel})`);
      return result("In calc", `${aim?.uptimeLabel || "Aim uptime"}; ${lines.join(", ")}`);
    }
  }
  const ailment = enemyAilmentFrom(planner, supportName);
  if (ailment) return result("In calc", `inflicts ${ailment.name} (${ailment.reason})`);
  if (["Glacial Freeze", "High Voltage"].includes(supportName)) return result("No DPS effect", `${skillName} deals no matching hit damage, so no ailment is inflicted`);
  const matches = matchingContributions(planner, supportName, skillName, skillLedgerContributions(planner, skillName));
  // Clause statuses from the support resolver: a support with an applied ledger line and an unread damage clause is
  // Partly modeled, with the unread clauses named.
  const clauses = supportClauses(planner, setup, supportName);
  // A Scorching Beam ledger support whose every applied line is an ailment chance or ailment damage line (parenthesised notes such as
  // "(crit branch only; not Ignite)" aside, so crit and hit supports keep their badge) (Enhanced Ailment, Additional
  // Ignite: the beam has no clause reading of its own) while the dummy never carries that damaging ailment (no base for it in the
  // build): it inflicts nothing (batch 7 badge fixes, 2026-10-28; src/enemy-ailments.js: a damaging ailment needs a base).
  if (matches.length && MODELED_MAIN_SKILLS.has(skillName) && planner?.mechanics?.enemyAilments && matches.every((entry) => /\b(?:Ignite|Ailments?)\b/i.test(`${entry.category || ""} ${entry.text || ""}`.replace(/\([^)]*\)/g, "")))) {
    const carried = new Set((planner.mechanics.enemyAilments.types || []).map((type) => String(type.name).toLowerCase()));
    const wanted = matches.some((entry) => /\bAilments?\b/i.test(entry.text || "")) ? DAMAGING_AILMENT_KEYS : ["ignite"];
    if (!wanted.some((key) => carried.has(key))) return result("Inactive", `the build has no base ${wanted.map((key) => key[0].toUpperCase() + key.slice(1)).join(" / ")} damage, so the dummy never carries it (src/enemy-ailments.js: a damaging ailment needs a base)`);
  }
  if (matches.length) {
    if (clauses?.missing.length) return result("Partly modeled", `${contributionReason(matches)}; not modeled: ${clauseList(clauses.missing)}`);
    return result("In calc", contributionReason(matches));
  }
  if (role === "main" && !MODELED_MAIN_SKILLS.has(skillName) && !modeledDamageSource(planner, skillName)) return result("Not modeled", `supports ${skillName}, whose own damage is not modeled`);
  // Generic spell-hit engine (src/skill-hit-model.js): it reads the support resolver's clauses (additional damage, added
  // damage, speed, cooldown recovery, crit-only, stars and rolls) but no trigger / Activation Medium mechanics.
  // A trigger the hit model reads (src/trigger-interval.js: Wind Rhythm, Boss / Elite, interval triggers) sets its rate on rate.trigger.
  if (/^Activation Medium: /.test(supportName) && !activationMediumUsesSkill(supportName) && modeledDamageSource(planner, skillName)?.profile?.engine === "skill-hit" && !(planner?.skillHits || []).find((hit) => hit.name === skillName)?.rate?.trigger) return result("Not modeled", `${skillName}'s hit model reads no Activation Medium trigger`);
  if (clauses) {
    const reasonOf = (list) => list.map((clause) => `${clause.text} (${clause.reason})`).slice(0, 3).join("; ");
    if (clauses.status === "In calc") return result("In calc", reasonOf(clauses.applied));
    if (clauses.status === "Partly modeled") return result("Partly modeled", `${reasonOf(clauses.applied)}; not modeled: ${clauseList(clauses.missing)}`);
    if (clauses.status === "Not modeled") return result("Not modeled", `not modeled: ${clauseList(clauses.missing)}`);
    return result(clauses.status, reasonOf(clauses.clauses));
  }
  return result("Partly modeled", "not yet classified");
}

// ---- Per-clause support coverage (support tooltips; support badge audit 2026-10-14) ----
// The support resolver (src/support-effects.js) gives each clause its status for the engine that computes the setup's own
// damage. Setups with no damage engine (Auras, Aim, curses, Elixirs, Aegis of Fire) and a few clauses read outside that engine
// (Control Spell's Critical Strike Rating in The Cycle I Resist, a Sentry re-deploy the hit model already assumes) get their
// status here from the planner output that does read them, so every tooltip line carries a badge.
const NO_ENGINE_REASON = /^the setup's own damage has no engine/;
const APPLIED_STATUSES = new Set(["In calc", "Provisional"]);
const NEUTRAL_STATUSES = new Set(["Counted in stats", "No DPS effect", "Not on dummy"]);
const own = (entry, supportName) => entry?.source === `Support: ${supportName}` || entry?.source === supportName;

// Clauses of one support on a setup: the planner's resolved clauses, or (a disabled support, which the resolver skips) a fresh
// resolution of its texts, whose statuses the caller replaces.
function supportClauseEntries(planner, setup, supportName) {
  const effects = planner?.supportEffects?.[setup?.setupKey] || setup?.supportEffects;
  const listed = (effects?.clauses || []).filter((clause) => clause.support === supportName);
  if (listed.length || !setup) return listed;
  const support = (setup.supports || []).find((item) => item.name === supportName);
  if (!support) return [];
  return resolveSupportEffects({ ...setup, supports: [{ ...support, enabled: true }] }, { engine: effects?.engine ?? null, specialSupportConfigs: planner?.state?.skills?.specialSupportConfigs || {} }).clauses;
}

// The build's readers of sealed Life (10 T Hammer of Ash line sweep L3, 2026-12-05: Seal Conversion on Precise: Charged Flames moved the build
// ×1.21 while its clauses read Counted in stats). `gates`: lines that hold only while Life is sealed (record 97720264 "+X% additional damage when
// having both Sealed Mana and Life": GetStatReserve(1001) > 0 and GetStatReserve(1301) > 0); a held Low Life / not-at-Full-Life line while the
// Life left after sealing sets it. `amount`: lines that read the sealed share itself (per % Life sealed; per % Life lost while sealed Life is
// the Life lost, 2026-11-05). Threshold-only and current-Life readers are not listed (no static rule settles them).
function sealedLifeReaders(planner) {
  const state = planner?.lineEffects?.state || {};
  const lifeSealed = Number(state.lifeSealedPercent) > 0, manaSealed = Number(state.manaRemainingPercent) < 100;
  // A reader counts only where its own badge moves damage (a per-Life-lost Attack Speed line on a build with no attack reads Counted in stats).
  const moves = (text) => ["In calc", "Provisional"].includes(refineCoverage("Not modeled", text, planner));
  const inForce = (line) => line?.active && ["In calc", "Provisional"].includes(line.status) && moves(line.text);
  const lines = (planner?.lineEffects?.lines || []).filter(inForce);
  const amount = [], gates = [];
  if (lifeSealed) {
    for (const line of lines) {
      if (line.condition === "perLifeSealed" || (line.condition === "perLifeLost" && /sealed/i.test(String(state.lifeLostReason || "")))) amount.push(`"${line.text}" (${line.source})`);
      else if (["lowLife", "notFullLife"].includes(line.condition) && /sealing/i.test(String(state.lifeReason || ""))) gates.push(`"${line.text}" (${line.source})`);
    }
    if (manaSealed) for (const line of planner?.modifierTexts || []) if (/^\+[\d.]+% additional damage when having both Sealed Mana and Life$/i.test(String(line.text || "").trim())) gates.push(`"${line.text}" (${line.source})`);
  }
  // A gate needs this seal only when it is the build's one Life seal (20 T Mind Control and the Trauma fixture seal Life on two Auras:
  // switching one Seal Conversion off moved nothing).
  const lifeSeals = (planner?.aura?.entries || []).filter((entry) => entry?.reservation?.resource === "life" && (entry.reservation.reservedPercent ?? 0) > 0).length;
  return { amount: [...new Set(amount)], gates: [...new Set(gates)], lifeSeals };
}

function auraClauseStatus(planner, setup, supportName, clause) {
  const entry = planner?.aura?.entries?.find((item) => item.name === setup.name);
  const text = clause.text;
  if (!entry) return result("Inactive", `${setup.name} is not active`);
  if (/Aura effect/i.test(text)) {
    const source = entry.supportEffectSources?.find((item) => item.source === supportName);
    if (source) {
      const parts = [source.increasedPercent ? `${signed(source.increasedPercent)}% Aura Effect` : "", source.additionalPercent - (source.receivedPercent || 0) ? `${signed(source.additionalPercent - (source.receivedPercent || 0))}% additional Aura Effect` : "", source.receivedPercent ? `${signed(source.receivedPercent)}% additional Aura Effect received (yours only: your Minions take the Aura's full effect)` : ""].filter(Boolean);
      if (defensiveAuraRead(entry, planner) === false) return result("Counted in stats", `${parts.join(", ")} on ${setup.name}: its buff is defence only (${Object.keys(entry.effectiveEffects).join(", ")}) and no line of the build turns it into damage`);
      return result("In calc", `${parts.join(", ")} on ${setup.name} (its effects scale with Aura Effect)`);
    }
    if ((entry.unsupportedSupportEffects || []).some((item) => (item?.source ?? item) === supportName)) return result("Not modeled", `its Aura Effect on ${setup.name} is not applied`);
    return result("Inactive", `adds no Aura Effect to ${setup.name} in this build`);
  }
  if (/Sealed Mana Compensation/i.test(text)) {
    const smc = entry.sealedManaCompensation;
    const lines = (smc?.sources || []).filter((item) => item.source === supportName);
    if (!lines.length) return result("Not modeled", `not read into ${setup.name}'s Sealed Mana Compensation`);
    const value = lines.map((item) => `${signed(item.percent)}%${item.additional ? " additional" : ""}`).join(", ");
    const seal = `${setup.name}'s own Sealed Mana Compensation ${round(smc.ownPercent)}%: its ${entry.reservation?.resource === "life" ? "Life" : "Mana"} seal (${round(entry.reservation?.reservedPercent ?? 0)}% reserved)`;
    if (smc.auraEffectPerPercent) return result("In calc", `${value} → ${seal} and its Aura Effect (${signed(smc.auraEffectPerPercent)}% Aura Effect per 1% Sealed Mana Compensation: ${signed(smc.auraEffectPercent)}%)`);
    // The seal's size has a reader when the Aura seals Life and a per-%-Life-sealed or per-%-Life-lost line reads it.
    const amount = entry.reservation?.resource === "life" ? sealedLifeReaders(planner).amount : [];
    return amount.length
      ? result("In calc", `${value} → ${seal}, which ${amount.join("; ")} read${amount.length === 1 ? "s" : ""}`)
      : result("Counted in stats", `${value} → ${seal}; the build has no line that turns it into damage`);
  }
  if (/Replaces Sealed Mana .*Sealed Life/i.test(text)) {
    const readers = sealedLifeReaders(planner);
    const all = [...(readers.lifeSeals === 1 ? readers.gates : []), ...readers.amount];
    if (all.length && entry.reservation?.resource === "life" && (entry.reservation?.reservedPercent ?? 0) > 0) return result("In calc", `${setup.name} seals Life instead of Mana (${round(entry.reservation?.reservedPercent ?? 0)}% reserved), which ${all.join("; ")} read${all.length === 1 ? "s" : ""}`);
    return result("Counted in stats", `${setup.name} seals Life instead of Mana (${round(entry.reservation?.reservedPercent ?? 0)}% reserved); Full Life and "Life sealed" lines read the sealed Life`);
  }
  if (/other allies/i.test(text)) return entry.alliesExcluded && (planner?.minions || []).some((minion) => minion?.modeled) ? result("In calc", `${setup.name}'s buff does not reach your Minions (allies; src/aura-damage.js auraAllyMinionLines, provisional)`) : result("No DPS effect", "allies only; no Minion is modeled in this build");
  // A Focus Aura with its own hits (Acuteness / Thunder / Corrosion / Ice Focus: src/skill-hit-profiles.js rate models) deals damage, so
  // its damage clauses keep their own status (batch 7 damage fixes 2026-10-28: Acuteness Focus: Sharpening's and Thunder Focus: Tremor's
  // additional damage moved the Focus strikes ×1.2 / ×1.14 while reading "deals none").
  if (["additional", "increased"].includes(clause.family) && (planner?.skillHits || []).some((hit) => hit.setupKey === setup?.setupKey && hit.modeled)) return null;
  // A Spirit Magus summon in an Aura slot: its supports reach the Minion skills it summons (src/summon-support-minion.js; provisional, open
  // question summon-support-minion-tags), so its damage clauses keep the clause's own status where a modeled Minion of the summon deals damage
  // (badge fix 2026-11-30, 22 T Iris line sweep: Slow Projectile's and Jump's additional damage moved the Thunder Magi ×1/0.774 and ×1/0.921
  // while reading "deals none").
  if (["additional", "increased"].includes(clause.family) && (planner?.minions || []).some((minion) => minion?.modeled && (minion.setupKeys || []).includes(setup?.setupKey) && (minion.combat?.dps || 0) > 0)) return null;
  if (["additional", "increased"].includes(clause.family)) return result("No DPS effect", `applies only to the supported skill's own damage; ${setup.name} deals none`);
  return null;
}

// Aim's cooldown and duration without the given lines (its own sources), and whether that leaves its average as it is (src/aim-model.js aimAverageAt):
// with Pungent Stimulant Salt casting Aim, a line that moves neither its casts nor its uptime does nothing.
function aimWithout(aim, { cooldown = null, duration = null }) {
  const factor = (list, line) => {
    if (!line) return 1;
    const increased = (list || []).filter((entry) => entry.kind !== "additional").reduce((sum, entry) => sum + entry.value, 0);
    return line.kind === "additional" ? 1 + line.value / 100 : (1 + increased / 100) / Math.max(1e-9, 1 + (increased - line.value) / 100);
  };
  return { cooldownSeconds: aim.cooldownSeconds * factor(aim.cooldownSources, cooldown), durationSeconds: aim.durationSeconds / Math.max(1e-9, factor(aim.durationSources, duration)) };
}
const aimStill = (aim, lines) => Boolean(aim.prepared) && Math.abs(aimAverageAt(aim, aimWithout(aim, lines)) - aimAverageAt(aim)) < 1e-9;

function aimClauseStatus(planner, supportName, clause, setup = null) {
  const aim = planner?.aim;
  if (!aim) return result("Not modeled", "no Aim model output");
  if (!aim.active) return result("Inactive", "Aim is turned off in combat conditions");
  const text = clause.text;
  if (["trigger", "cooldown", "duration"].includes(clause.family) && aim.uptimeSource === "manual") return result("Inactive", `feeds only the derived Aim uptime (${round(aim.derivedUptimePercent)}%), but ${aim.uptimeLabel}`);
  if (clause.family === "trigger" && (own(aim.trigger, supportName) || own(aim.prepared?.ownTrigger, supportName))) return result("In calc", `${aim.trigger.text}: ${aim.uptimeLabel || `Aim uptime ${round(aim.uptimePercent)}%`}`);
  if (clause.family === "duration" || /Duration/i.test(text) && clause.family !== "empower") {
    const line = (aim.durationSources || []).find((entry) => own(entry, supportName));
    if (line && aim.prepared && aimStill(aim, { duration: line })) return result("No DPS effect", `Aim is up ${round(aim.uptimePercent)}% of the time with or without it alone (it lasts ${round(aim.durationSeconds)} s, ${round(aimWithout(aim, { duration: line }).durationSeconds)} s without; cast every ${round(aim.recastSeconds)} s)`);
    if (line) return result("In calc", `${signed(line.value)}% ${line.kind === "additional" ? "additional " : ""}Aim Duration: ${aim.uptimeLabel || "Aim uptime"}`);
  }
  if (clause.family === "cooldown") {
    const line = (aim.cooldownSources || []).find((entry) => own(entry, supportName));
    if (line && aim.prepared && aimStill(aim, { cooldown: line })) return result("No DPS effect", `Aim is up ${round(aim.uptimePercent)}% of the time with or without it alone (it lasts ${round(aim.durationSeconds)} s; cooldown ${round(aim.cooldownSeconds)} s, ${round(aimWithout(aim, { cooldown: line }).cooldownSeconds)} s without)`);
    if (line) return result("In calc",`${signed(line.value)}% ${line.kind === "additional" ? "additional " : ""}Cooldown Recovery Speed: ${aim.uptimeLabel || "Aim uptime"}`);
  }
  if (clause.family === "empower" && /Max Charges/i.test(text) && (aim.chargeSources || []).some((entry) => String(entry?.source ?? entry).includes(supportName))) return result("In calc", `Aim has ${aim.charges} charges (${aim.chargesSource || "base 1 + supports"}); the per-Charge effect reads them`);
  if (clause.family === "empower" || /Effect/i.test(text)) {
    const line = (aim.sources || []).find((entry) => own(entry, supportName));
    if (line) return result("In calc", `${signed(line.value)}% ${line.category || "Aim effect"}`);
  }
  const resonance = resonanceSourceNote(planner, clause, setup);
  if (clause.family === "trigger" && resonance) return result("Provisional", `Aim's recast is set by its cooldown${resonance}`);
  if (["trigger", "cooldown", "duration"].includes(clause.family) && (aim.trigger || aim.durationSources?.length)) return result("No DPS effect", aim.prepared ? `${aim.trigger.text}; this line does not change its uptime` : `Aim's recast is set by ${aim.trigger?.text || "its cooldown"}; this line does not change its uptime`);
  return result("Not modeled", "not read by the Aim model (src/aim-model.js)");
}

function aegisClauseStatus(planner, supportName, clause) {
  const aegis = aegisOfFireState(planner);
  if (!aegis.onBoard) return result("Inactive", aegis.reason || "Aegis of Fire is not active");
  const where = "Aegis of Fire is defence only (src/aegis-of-fire.js: Effective HP, no damage figure)";
  if (clause.family === "trigger" && aegis.recast?.includes(supportName.replace(/^Activation Medium: /, ""))) return result("Counted in stats", `sets Aegis of Fire's recast: ${aegis.summary}; ${where}`);
  // Its Armor also reaches the build's per-Armor lines while Aegis of Fire is up (src/combat-armor.js; wiring fix W6b).
  if (supportName === "Iron Fortification" && aegis.armor && aegis.active && planner?.lineEffects?.state?.armorReaderLive && !/Armor Effective Rate/i.test(clause.text)) return result("In calc", `+${aegis.armor.armor} Armor while Aegis of Fire lasts (${aegis.armor.source}), read by the build's per-Armor lines (combat Armor, src/combat-armor.js) and in Effective HP`);
  if (supportName === "Iron Fortification" && aegis.armor) return result("Counted in stats", /Armor Effective Rate/i.test(clause.text) ? `+${aegis.armor.nonPhysicalArmorRatePercent}% Armor Effective Rate against non-Physical Damage in Effective HP while Aegis of Fire lasts; ${where}` : `+${aegis.armor.armor} Armor in Effective HP while Aegis of Fire lasts (${aegis.armor.source}); ${where}`);
  if (clause.family === "duration" || /additional Duration/i.test(clause.text)) return result("Counted in stats", `Aegis of Fire's duration: ${aegis.summary}; ${where}`);
  return result("No DPS effect", `${where}; this line is not read by the Effective HP model`);
}

const DAMAGING_AILMENT_KEYS = ["ignite", "trauma", "wilt"];
// A support's speed or cooldown clause on a skill whose uses it cannot change (10 T Hammer of Ash line sweep L7 / L9, 2026-12-05; each ×1
// exactly on leave-one-out): a Main Skill cast only by Blast Nova's bombs (src/skill-hit-model.js rate.bombs: the throws read the character's
// Attack Speed, record 4881501's node 114 has no tags, so the supported skill's own speed lines reach no throw); a skill with a fixed use time
// (rate.speedType "fixed"); a cooldown on a skill pressed for its damage windows less often than its cooldown before any reduction
// (rate.rotation.pressEverySeconds ≥ rate.cooldownSeconds), unless the skill's own Empower buff is cast on its cooldown (src/empower-buffs.js).
function useCadenceClauseStatus(planner, setup, clause, keep) {
  if (!["speed", "cooldown"].includes(clause.family) || !["In calc", "Provisional"].includes(keep.status) || !setup) return null;
  const hits = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.setupKey === setup.setupKey);
  if (!hits.length) return null;
  if (clause.family === "speed") {
    if (clause.kind === "castFrequency") return null;
    if (hits.every((hit) => hit.rate?.bombs)) return result("No DPS effect", `${setup.name} is cast only by Blast Nova's bombs: the throws read the character's Attack Speed bonuses (record 4881501, node 114 with no tags), so the supported skill's own speed lines reach no throw`);
  }
  // Only a skill pressed for its damage windows (rate.rotation) with no Empower buff of its own: an Empower buff is cast on the skill's own
  // cooldown and use (Speed Phantom: Quick Mobility moved the 10 T Barrier Burst build ×1.08), and an unpressed skill's speed can gate other
  // casts (Barrier Burst's Spell Burst frames).
  const empowerBuff = (planner?.empowerEffects?.entries || []).some((entry) => entry?.active && !entry.item && (entry.setupKey === setup.setupKey || entry.skill === setup.name));
  if (empowerBuff) return null;
  // A Mobility skill the planner does not press (src/press-schedule.js notPressed: it keeps no damage window) has no use to speed up or recover.
  if (planner?.pressRotation?.bySetup?.[setup.setupKey]?.notPressed) return result("No DPS effect", `${setup.name} is not pressed (it keeps no damage window), so its use time and cooldown change nothing`);
  const press = (hit) => Number(hit.rate?.rotation?.pressEverySeconds) || 0;
  if (!hits.every((hit) => press(hit) > 0)) return null;
  if (clause.family === "speed") return hits.every((hit) => hit.rate?.speedType === "fixed") ? result("No DPS effect", `${setup.name} has a fixed use time (${round(hits[0].rate?.useTimeSeconds ?? 0)} s) and is pressed every ${round(press(hits[0]))} s for its damage windows: Attack and Cast Speed change neither`) : null;
  if (hits.every((hit) => press(hit) > 0 && Number(hit.rate?.cooldownSeconds) > 0 && press(hit) >= Number(hit.rate.cooldownSeconds) - 1e-9)) return result("No DPS effect", `${setup.name} is pressed every ${round(press(hits[0]))} s for its damage windows, longer than its ${round(hits[0].rate.cooldownSeconds)} s cooldown before any reduction: Cooldown Recovery Speed changes no press`);
  return null;
}

// A clause that only makes a hit's own timer faster, where it asks for a hit on every server frame without it too (src/channel-climb.js stillAtFrameCap).
function frameCapClauseStatus(planner, setup, clause, keep) {
  if (!["In calc", "Provisional"].includes(keep.status) || !setup) return null;
  const hits = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.setupKey === setup.setupKey);
  if (!hits.length || !hits.every((hit) => hit.rate?.frameCap)) return null;
  const value = Number(clause.value) || 0;
  const out = (hit) => clause.kind === "frequencyPerStack" ? { factor: 1 + value / 100 * (hit.rate.channelClimb?.maxStacks ?? hit.channel?.fullStacks ?? 0) }
    : clause.family === "speed" && clause.kind !== "attack" && clause.kind !== "castFrequency" ? (clause.additional ? { factor: 1 + value / 100 } : { increasedPercent: value }) : null;
  return hits.every((hit) => { const source = out(hit); return source && stillAtFrameCap(hit, source); }) ? result("No DPS effect", `${setup.name} already hits on every server frame without it, 30 a second, the most its timer allows`) : null;
}

function refineSupportClause(planner, setup, supportName, clause, base) {
  const keep = result(clause.status, clause.reason || "");
  const noEngine = NO_ENGINE_REASON.test(clause.reason || "");
  const skillName = setup?.name;
  // A trigger that keeps a press off your time moves damage on any skill, a non-damage one included (6 T claim audit B3).
  const freedFirst = keep.status === "Not modeled" ? pressFreedBy(planner, supportName, setup, clause) : null;
  if (freedFirst && NON_DAMAGE_SKILLS[skillName]) return freedFirst;
  if (NON_DAMAGE_SKILLS[skillName]) return result("No DPS effect", `supports ${skillName} (${NON_DAMAGE_SKILLS[skillName]})`);
  if (skillName === AEGIS_OF_FIRE) return aegisClauseStatus(planner, supportName, clause);
  const recallBadge = yougaRecallClauseStatus(planner, setup, clause, keep);
  if (recallBadge) return recallBadge;
  const cadence = frameCapClauseStatus(planner, setup, clause, keep) ?? useCadenceClauseStatus(planner, setup, clause, keep);
  if (cadence) return cadence;
  // A Mobility Empower the press rotation does not press because its buff boosts nothing but its own hits (src/press-schedule.js `idleEmpower`,
  // 8 T Ghost Blade audit G8 / B4): it takes none of your time, its own hits deal nothing and its buff reaches no other damage, so a clause that
  // claims to change its uses, its charges or its buff's Effect moves nothing (Speed Phantom's Quick Mobility, Mass Effect, Magic Dash: ×1).
  const idlePress = setup?.setupKey && ["In calc", "Provisional"].includes(keep.status) && planner?.pressRotation?.bySetup?.[setup.setupKey]?.notPressed
    ? (planner?.hitRateFacts?.pressInputs?.skills || []).find((item) => item.key === setup.setupKey && item.notPressed && /its buff does nothing here/.test(item.reason || "")) : null;
  if (idlePress) return result("No DPS effect", `${skillName} is not pressed: ${String(idlePress.reason).replace(/^a Mobility skill not pressed: /, "").replace(/ \(user decision 2026-11-23.*$/, "")}`);
  // "+N Max Charges for the supported skill" (record 200000372: field 2006020 on this skill; Magic Dash) on a Mobility skill the planner does
  // not press (src/press-schedule.js: it keeps no damage window, so it takes none of your time and deals nothing): nothing reads its charges
  // (only Aim's charges and an Empower per-charge Effect do), so No DPS effect (build-12t review B2, 2026-11-30). A pressed or otherwise
  // used skill keeps Not modeled: more charges could mean more casts.
  if (keep.status === "Not modeled" && /^\+?\d+ Max Charges for the supported skill$/i.test(String(clause.text ?? "")) && (setup?.tags || []).includes("Mobility") && planner?.pressRotation?.bySetup?.[setup?.setupKey]?.notPressed) return result("No DPS effect", "Max Charges of a Mobility skill the planner does not press (it keeps no damage window): nothing reads its charges");
  // Iron Fortification's Armor on another Defensive skill (build-12t review B2, 2026-11-30): a defence, No DPS effect, unless a per-Armor line
  // is on the build: the combat Armor takes it only on Aegis of Fire (src/combat-armor.js), so there it is an unread Armor source.
  if (supportName === "Iron Fortification" && /^\+?[\d.]+ Armor while the supported skill lasts$/i.test(String(clause.text ?? "")) && planner?.lineEffects?.state?.armorReaderLive) return result("Not modeled", "a per-Armor line is on the build, but the combat Armor takes Iron Fortification's Armor only on Aegis of Fire (src/combat-armor.js)");
  if (setup?.role === "aura") { const status = auraClauseStatus(planner, setup, supportName, clause); if (status) return status; }
  if (setup?.role === "empower" && skillName === "Aim") return aimClauseStatus(planner, supportName, clause, setup);
  const freed = keep.status === "Not modeled" ? pressFreedBy(planner, supportName, setup, clause) : null;
  if (freed) return freed;
  const casts = keep.status === "Not modeled" ? triggeredCastsRead(planner, supportName, setup, clause) : null;
  if (casts) return casts;
  // Elemental Duo's Max Summonable Minions (G3, src/planner.js): In calc when the map cap gave this Magus skill its extra Magus.
  if (clause.family === "minionCount" && keep.status === "In calc") {
    const minion = (planner?.minions || []).find((item) => item?.modeled && (item.setupKeys || []).includes(setup?.setupKey));
    if (minion) return minion.extraMinions?.count > 0 ? result("In calc", `${minion.count} × ${minion.name} out (+${minion.extraMinions.count} from ${minion.extraMinions.sources.join(", ") || supportName}), within the map cap of one per Magus skill + the "Max Spirit Magi In Map" lines (provisional)`) : result("Inactive", `the map cap (one per Magus skill + the "Max Spirit Magi In Map" lines) leaves ${minion.name} no free slot`);
  }
  // A support's "inflicts N additional stack(s) of Ignite / Trauma" on a skill other than Scorching Beam (src/support-effects.js reads Not modeled):
  // since 2026-12-19 each applier carries its own support's extra stacks (src/ailment-applications.js skillExtraAilmentStacks → the applier's
  // extraStacks, read by the strongest-stacks chain and the loop's tables, src/ailment-model.js). In calc where this setup's applier carries them
  // below the ailment's limit; No DPS effect where one application already fills the limit (Serpent Beam badge check 2026-12-19).
  if (clause.family === "ailmentExtraStacks" && keep.status === "Not modeled" && planner?.ailments) {
    const ailment = planner.ailments[String(clause.ailment || "").toLowerCase()];
    const applier = (ailment?.appliers || []).find((entry) => entry.setupKey === setup?.setupKey && entry.extraStacks > 0);
    const carried = (planner.mechanics?.enemyAilments?.types || []).some((type) => String(type.name).toLowerCase() === String(clause.ailment || "").toLowerCase());
    if (applier && !carried) return result("Inactive", `the build has no base ${clause.ailment} damage, so the dummy never carries it (src/enemy-ailments.js: a damaging ailment needs a base)`);
    if (applier) return (ailment.stackLimit ?? 1) > (ailment.stacksPerApplication ?? 1) ? result("In calc", `${round(applier.extraStacks)} extra ${clause.ailment} stack(s) on each of ${applier.name}'s successful applications: ${round((ailment.stacksPerApplication ?? 1) + applier.extraStacks)} a success under the limit of ${ailment.stackLimit} (src/ailment-applications.js extraStacks, src/ailment-model.js)`) : result("No DPS effect", `one application already fills the ${clause.ailment} limit of ${ailment.stackLimit ?? 1} (${ailment.stacksPerApplication ?? 1} stack(s) a success), so the extra stacks add nothing`);
  }
  // A chance or extra stacks for a damaging ailment the dummy never carries (no base damage for it in the build, the support's own
  // clauses included): the chance inflicts nothing (batch 7, 2026-10-28: Improved Corrosion, Deep Wounds, Enhanced Ailment and
  // Additional Ignite read In calc on skills with no base and moved nothing). src/enemy-ailments.js: a damaging ailment needs a base.
  // The same for the support's own ailment damage clauses ("+X% additional Trauma Damage for the supported skill", Additional Ignite's
  // per-stack Ignite bonus). Not "additional Damage Over Time": it also reaches a hit skill's own DoT (Flame Jet; Shortened Duration).
  const ownAilmentClause = clause.family === "ailmentAdditional" || (clause.family === "perStack" && /\bIgnite\b/.test(clause.text || "") && /Ignite model/.test(keep.reason || ""));
  if ((["ailmentChance", "ailmentExtraStacks"].includes(clause.family) || ownAilmentClause) && ["In calc", "Provisional"].includes(keep.status) && planner?.mechanics?.enemyAilments) {
    const carried = new Set((planner.mechanics.enemyAilments.types || []).map((type) => String(type.name).toLowerCase()));
    const named = String(clause.ailment || (clause.family === "perStack" ? "ignite" : "")).toLowerCase();
    const wanted = DAMAGING_AILMENT_KEYS.includes(named) ? [named] : DAMAGING_AILMENT_KEYS;
    if (!wanted.some((key) => carried.has(key))) return result("Inactive", `the build has no base ${wanted.map((key) => key[0].toUpperCase() + key.slice(1)).join(" / ")} damage, so the dummy never carries it (src/enemy-ailments.js: a damaging ailment needs a base)`);
  }
  // Pain Amplification's Max Affliction DoT bonus (src/skill-dot-model.js maxAfflictionLines): the skill DoT holds it at the share of time the dummy
  // is at Max Affliction (F2 of the SS20 Frost Terra audit, 2026-12-19); a build that never gets there (no Affliction source) reads Inactive.
  if (clause.family === "maxAfflictionDot" && ["In calc", "Provisional"].includes(keep.status)) {
    const dot = (planner?.skillDots || []).find((entry) => entry.setupKey === setup?.setupKey);
    if (dot && !(dot.maxAfflictionAdditional?.lines || []).length) return result("Inactive", `the dummy never reaches Max Affliction in this build (combat Affliction rating ${round(dot.steps?.afflictionRating ?? 0)}; it needs 100), so it never applies`);
    const share = dot?.maxAfflictionAdditional?.share;
    if (dot && share > 0 && share < 1) return result(keep.status, `${keep.reason}; at Max Affliction ${round(share * 100)}% of the time here (removals or clears), so the steady figure takes +${round(dot.maxAfflictionAdditional.lines[0]?.value ?? 0)}%`);
    // On the ailments a hit skill inflicts (src/ailment-applications.js ownAilmentStateLines): Inactive when none of them carries it.
    if (!dot && keep.status === "Provisional" && planner?.ailments) {
      const carried = Object.values(planner.ailments).some((ailment) => (ailment?.appliers || []).some((applier) => applier.setupKey === setup?.setupKey && (applier.scaleSources || []).some((line) => line.source === clause.source)));
      if (!carried) return result("Inactive", "the supported skill inflicts no Ignite, Trauma or Wilt that reaches Max Affliction on the dummy, so it never applies");
    }
  }
  // Deepened Curse (src/support-effects.js curseTaken → src/planner.js): In calc while the planner carries its derived line.
  if (clause.family === "curseTaken") {
    const carried = (planner?.modifierTexts || []).find((line) => line.origin === "derived" && String(line.source || "").startsWith(`${skillName}: ${supportName} (curse on the dummy`));
    return carried ? result("In calc", `${carried.text} on the dummy (skill hits, the beam's hits, a skill's own DoT, Ignite, Trauma and Wilt, and so their Reaps): the curse stays on it, so sustained figures hold it; the 5 s / 20 s windows and the recount start it ${clause.delaySeconds} s after engagement`) : result("Inactive", `${skillName} is not on the dummy (inactive, or over the curse limit)`);
  }
  // Youga's trait skills deal no damage of their own (reference data texts of Stasis Vault, Supreme Descent, Selves of All Realms), so a
  // support's damage clauses on them change nothing (2026-10-18: Increased Area's "+X% additional damage" read Not modeled).
  // Stasis Vault (research/youga-recall-mechanics-2026-10-18.md, "Increased Area on Stasis Vault"): game data agrees (no damage
  // entry in its skill file, no modifiers on its buff), and the Recall routine keeps a Recalled hit the bolt's own, so the
  // Vault's supports are not passed to Recalled hits; not tested in game (open question youga-stasis-vault-modifiers).
  if (setup?.traitGranted && ["additional", "increased", "critOnlyAdditional", "dotAdditional", "perStack", "conditionalAdditional"].includes(clause.family) && !(refdataSkillCatalogSs13.find((entry) => entry.name === skillName)?.effects || []).some((text) => /\bDeals?\b/.test(String(text)))) return result("No DPS effect", skillName === "Stasis Vault" ? STASIS_VAULT_DAMAGE_REASON : `${skillName} deals no damage of its own (skill text)`);
  // Skill Area on Stasis Vault widens the vault (reference data: 50% of Skill Area bonuses apply to its 10 m radius, up to 140%); the
  // Recall count, the Recall cooldown and the Vault uptime do not read the radius, and the dummy stands inside it (best case).
  // Supreme Descent's press rate sets nothing the planner reads: the link stays from the first cast and Governance is held. It would set how often its
  // Resonance fires (open question youga-supreme-descent-presses).
  if (setup?.traitGranted && skillName === "Supreme Descent" && clause.family === "cooldown") return result("No DPS effect", `only how often ${skillName} is pressed: its Chains of Enslavement stay linked from the first cast, and the Resonance its presses activate is read at the triggered skills' own cooldowns (open question youga-supreme-descent-presses)`);
  if (setup?.traitGranted && skillName === "Stasis Vault" && /\bSkill Area\b/i.test(clause.text) && !/damage/i.test(clause.text)) return result("No DPS effect", STASIS_VAULT_AREA_REASON);
  // Youga – I Will Hunt You Down (src/youga-ultimate-one.js): the Clockwork Core skill's Jumps raise its Max Recall Count and its
  // Penetrations its Recalled-hit bonus, so those support clauses reach the dummy through Recall even though one dummy has no
  // other enemy to Jump to or Penetrate into (2026-10-18: they read "no rule" / Not on dummy).
  const youga = planner?.yougaUltimateOne;
  const recall = youga?.core?.applied && youga.core.setupKey === setup?.setupKey ? youga.projectile : null;
  if (recall && /\bJumps?\b/.test(clause.text) && (recall.jumps?.sources || []).some((line) => line.source === `Support: ${supportName}` && line.text === clause.text)) {
    return recall.recallBonus > 0 && (youga.solved?.recallHitsPerUse || 0) > 0 ? result("In calc", `+${recall.recallBonus} Max Recall Count from ${recall.jumps.total} Jump${recall.jumps.total === 1 ? "" : "s"} (I Will Hunt You Down): ${recall.maxRecall} Recalls per projectile, each a full hit on the dummy; the Jump itself needs another enemy`) : result("Not on dummy", "a Jump goes to another enemy; no Recall bonus reads it in this build");
  }
  if (recall && /Penetrat/i.test(clause.text) && (recall.penetration?.sources || []).some((line) => line.source === `Support: ${supportName}` && line.text === clause.text)) {
    return recall.penetrationBonus?.valuePercent > 0 && (youga.solved?.recallHitsPerUse || 0) > 0 ? result("In calc", `+${recall.penetrationBonus.valuePercent}% additional damage on Recalled hits (I Will Hunt You Down: +${recall.penetrationBonus.perPercent}% per Penetration × ${recall.penetration.total}, up to +${recall.penetrationBonus.capPercent}%)`) : result("Not on dummy", "Penetration needs another enemy behind the dummy; no Recall bonus reads it in this build");
  }
  // Gale-type conversions (src/skill-hit-model.js projectileSpeedState): the supported skill's Projectile Speed clause joins the
  // increased Projectile Speed pool the conversion turns into Projectile Damage.
  if (/% Projectile Speed for the supported skill$/i.test(clause.text)) {
    const speedHit = (planner?.skillHits || []).find((item) => item.setupKey === setup?.setupKey && item.modeled && item.projectileSpeed?.lines?.length);
    if (speedHit && speedHit.projectileSpeed.sources.some((line) => line.source === clause.source && line.text === clause.text)) return result("In calc", `joins ${skillName}'s +${round(speedHit.projectileSpeed.increasedPercent)}% increased Projectile Speed, which ${speedHit.projectileSpeed.converters.map((line) => `${line.source} (${line.share}%)`).join(", ")} turns into ${speedHit.projectileSpeed.lines.map((line) => line.text.split(" (")[0]).join(", ")}`);
  }
  // "+X% Knockback distance for the supported skill" (Melee Knockback; src/knockback-distance.js): its hits read it where a line in force turns the
  // distance into damage and that line's cap still needs it; the push itself does no damage.
  if (OWN_KNOCKBACK_DISTANCE.test(clause.text)) {
    const total = knockbackDistanceTotals(planner).find((item) => item.setupKey && item.setupKey === setup?.setupKey);
    const own = Number(clause.text.match(OWN_KNOCKBACK_DISTANCE)[1]);
    const readers = (planner?.lineEffects?.lines || []).filter((line) => KNOCKBACK_CONVERTERS.includes(line.condition) && ["In calc", "Provisional"].includes(line.status));
    const moved = total ? readers.filter((line) => Math.abs(knockbackGiven(line, total.total) - knockbackGiven(line, total.total - own)) > 1e-9) : [];
    if (moved.length) return result("In calc", `${skillName}'s hits read ${round(total.total)}% Knockback distance with it, which ${[...new Set(moved.map((line) => line.source))].join(", ")} turns into damage`);
    return result("No DPS effect", total && readers.length ? `the push itself does no damage, and the lines that turn Knockback distance into damage are at their cap without it` : "the push itself does no damage, and nothing on the build turns Knockback distance into damage");
  }
  if (setup?.role === "curse" && noEngine) {
    const terrain = terrainCurseCoverage(planner, supportName, setup, clause);
    if (terrain) return terrain;
    const held = /persistently|instant-cast/i.test(clause.text) ? terrainHeldCurse(planner, supportName, setup) : null;
    if (held) return held;
    if (/^[+-]?\d+(?:\.\d+)?% (?:additional )?Curse Effect/i.test(clause.text)) return base.status === "In calc" ? result("In calc", base.reason) : result("Not modeled", "curse effect from supports is not applied");
    return result("No DPS effect", ["trigger", "cooldown", "duration"].includes(clause.family) ? "duration/cooldown only; curse uptime is already continuous" : ["additional", "increased"].includes(clause.family) ? "applies only to the supported skill's own damage; the curse deals none" : "curse area / cast behaviour only: the dummy stands inside the area (best case)");
  }
  // An Elixir's own Duration clause (Extended Duration, an Activation Medium's "+X% additional Duration"): src/elixir-model.js reads it into the
  // Effect's duration and so its uptime (mas0ny1 Agony Dew, 2026-12-19: it read Not modeled while applied); In calc while dropping it alone (as one factor) would lower an uptime that feeds damage.
  { const elixir = clause.family === "duration" && Number.isFinite(clause.value) && (setup?.tags || []).includes("Elixir") ? (planner?.lineEffects?.combat?.elixir?.setups || []).find((item) => item.name === skillName) : null; if (elixir?.stored && elixir.values.some((value) => value.damage)) return result("In calc", `${signed(clause.value)}% ${clause.additional ? "additional " : ""}Duration of ${skillName}'s Elixir Effect: ${storedElixirText(elixir)} (src/stored-elixirs.js; provisional)`); if (elixir && elixir.uptime > 0 && (elixir.effectLines || []).some((line) => line.derivedText && line.damage)) return elixir.castsPerSecond * elixir.durationSeconds / (1 + clause.value / 100) < 1 ? result("In calc", `${signed(clause.value)}% ${clause.additional ? "additional " : ""}Duration of ${skillName}'s Elixir Effect: ${elixir.durationSeconds} s × ${elixir.castsPerSecond} casts/s, uptime ${round(elixir.uptime * 100)}% (src/elixir-model.js; provisional)`) : result("No DPS effect", `${skillName}'s Elixir Effect is up all the time without it (${elixir.castsPerSecond} casts/s × ${elixir.durationSeconds} s)`); }
  const hit = (planner?.skillHits || []).find((item) => item.name === skillName && item.modeled);
  if (hit && /no Sentries are within/i.test(clause.text)) return result("No DPS effect", `the model keeps ${skillName}'s Sentry deployed for the whole window anyway (recast on expiry; best case), so the automatic re-deploy changes no figure`);
  // "+N Max Sentries that can be deployed at the same time by the supported skill" (Multifaceted Guard, record 501846: attr 6322 on this skill):
  // the hit model's Sentry quantity reads it (src/skill-hit-model.js rate.sentryQuantity, supportMaxSentryQuantity; the Ghost Blade ES audit's
  // G3); In calc where this support's clause is among its sources and raises the count held, else Not modeled (8 T Ghost Blade audit B5: the old
  // "one Sentry is modeled" reason was stale).
  if (hit && /Sentries that can be deployed/i.test(clause.text)) {
    const quantity = hit.rate?.sentryQuantity;
    const own = (quantity?.sources || []).find((line) => line.source === `Support: ${supportName}` && line.value > 0);
    if (own && quantity.count > (quantity.base ?? 1)) return result("In calc", `${skillName} holds ${quantity.count} Sentries deployed (max base ${quantity.base ?? 1} + ${quantity.sources.map((line) => `${line.text} (${line.source})`).join(", ")}${Number.isFinite(quantity.deployCap) && quantity.deployCap !== null ? `, capped at ${quantity.deployCap}` : ""}); each hits the dummy`);
    if (own) return result("No DPS effect", `${skillName}'s Sentry count is capped at ${quantity.count} (${quantity.deployCap !== null ? `"can only deploy ${quantity.deployCap}"` : "base"})`);
    return result("Not modeled", `${skillName}'s hit model does not read this clause (no Sentry quantity on its hit)`, true);
  }
  if (hit && clause.family === "empower" && /Max Charges/i.test(clause.text) && clause.status === "Not modeled") return result("Not modeled", `support Max Charges are not read by ${skillName}'s hit model (one use per cooldown); the sustained rate is the same, only the opening window's banked use is missing`, true);
  // Guard: "Every N time(s) the supported skill is used, gains a Barrier" (user-confirmed 2026-10-11: Guard keeps Barrier up;
  // src/planner.js guardBarrierSources sets the Barrier condition).
  if (/gains a Barrier/i.test(clause.text)) {
    const barrier = (planner?.barrierSources || []).find((source) => source.available && String(source.source).startsWith(`${supportName} support`));
    if (!barrier) return result("Inactive", "no Barrier source from this support");
    const named = (lines) => lines.slice(0, 2).map((line) => `${line.source}: ${line.text}`).join("; ");
    const damage = (planner?.lineEffects?.lines || []).filter((line) => line.active && /Barrier/i.test(`${line.text} ${line.conditionText || ""}`));
    if (damage.length) return result("In calc", `keeps a Barrier up (user-confirmed 2026-10-11); read by ${named(damage)}`);
    const readers = (planner?.modifierTexts || []).filter((line) => /Barrier/i.test(String(line.text || "")));
    return readers.length ? result("Counted in stats", `keeps a Barrier up (user-confirmed 2026-10-11); read by ${named(readers)} (no damage line)`) : result("No DPS effect", "keeps a Barrier up (user-confirmed 2026-10-11); no line in this build reads Barrier");
  }
  // Grudge's Paralysis (src/support-effects.js family "paralysis" → src/combat-states.js chanceParalysis at the skill's hit rate).
  // Cripple's fissure Paralysis (2026-10-14) shares the path; Not on dummy where the skill model has no fissure hitting it.
  const fissureParalysis = /^When the fissure created by the supported skill spreads, inflicts Paralysis/i.test(clause.text);
  if (/chance to Paraly[sz]e/i.test(clause.text) || fissureParalysis) {
    const paralysis = planner?.lineEffects?.combat?.chanceParalysis;
    const item = (paralysis?.sources || []).find((entry) => entry.support === supportName && (entry.setupKey === setup?.setupKey || entry.skill === skillName));
    if (!item && fissureParalysis && clause.status === "Not on dummy") return result("Not on dummy", clause.reason);
    if (!item) return result("Not modeled", `${skillName} has no modeled hits, so the Paralysis uptime has no hit rate`, true);
    if (!item.active) return result("Inactive", item.reason);
    if (paralysis.held) return result("No DPS effect", "Paralysis is already held by an on-hit source (1 stack), so this chance adds nothing");
    const combined = paralysis.mergedInto ? `; combined with Witch Antelope's turns (1 − Π(1 − uptime), 1 stack)` : paralysis.sources.filter((entry) => entry.active).length > 1 ? "; combined with the other Paralysis chances (1 − Π(1 − uptime), 1 stack)" : "";
    return result("In calc", `Paralysis +${paralysis.value}% damage taken (manual rule 1002020420): ${item.reason}${combined}; ×${paralysis.factor} on every damage source in sustained figures. Freezing Point's Empower Effect on debuffs is not applied to it (open)`);
  }
  if (noEngine) {
    // The resolver's own non-damage families hold whatever engine the setup has (checked first, so a clause keeps its own
    // reason rather than the support's summary).
    if (clause.family === "nonDamage") return result("No DPS effect", "no effect on damage to one dummy");
    if (NEUTRAL_STATUSES.has(base.status)) return result(base.status, base.reason);
    if (clause.family === "notOnDummy") return result("Not on dummy", "needs an enemy to be defeated; the dummy never dies");
  }
  return keep;
}

/**
 * Per-clause coverage of one installed support, for its tooltip: [{ text, status, reason }] in the resolver's clause order.
 * A disabled, incompatible or uninstalled support reads that status on every clause.
 */
export function supportClauseCoverage(planner, { skillName, supportName, installed = true, enabled = true } = {}) {
  const setup = coverageSetup(planner, skillName);
  const base = classifySkillCoverage(planner, { skillName, supportName, installed, enabled });
  const clauses = supportClauseEntries(planner, setup, supportName);
  const lines = clauses.map((clause) => ({ text: clause.text, baseText: clause.baseText, origin: clause.origin, ...(clause.game?.source?.startsWith("config_char_buff") && clause.text !== clause.baseText ? { displayText: clause.text } : {}), ...(["Inactive", "Not installed"].includes(base.status) && (!enabled || !installed || /^cannot support|^disabled$/.test(base.reason) || IDLE_SKILL_REASON.test(base.reason)) ? result(base.status, base.reason) : refineSupportClause(planner, setup, supportName, clause, base)) }));
  // A clause that only states how long the previous clause's buff lasts ("The buff lasts 2s") shares its status.
  return inheritBuffDuration(lines);
}

const signature = (text) => String(text || "").toLowerCase().replace(/^(?:t\d+|main affix|activation affix|star (?:level|bonus))(?: · t\d+)? · /i, "").replace(/[+-]?\d+(?:\.\d+)?|[()–%+\-]/g, " ").replace(/\s+/g, " ").trim();
/**
 * The coverage of one support tooltip line (a reference data text line, "T1 · …" Activation Medium line, or "Star level · …" line)
 * among the clause coverage of supportClauseCoverage: the clause with the same wording (numbers ignored), else the one whose
 * words overlap most; null when nothing matches.
 */
export function supportLineCoverage(clauseCoverage = [], text = "", fallback = null) {
  if (!String(text || "").trim() || SUPPORT_ELIGIBILITY_LINE.test(String(text).trim())) return null;
  if (!clauseCoverage.length) return fallback;
  if (/^Star (?:level|bonus) · /i.test(text)) return clauseCoverage.find((line) => line.origin === "star") || fallback;
  // Only a star line takes the star clause's badge (above): at 1 star its "+0% additional damage" reads No DPS effect, and a rolled line of the same wording is not that.
  const own = clauseCoverage.filter((line) => line.origin !== "star");
  if (own.length && own.length < clauseCoverage.length) return supportLineCoverage(own, text, fallback);
  const key = signature(text);
  const exact = clauseCoverage.find((line) => signature(line.text) === key || signature(line.baseText) === key);
  if (exact) return exact;
  const words = new Set(key.split(" ").filter((word) => word.length > 2));
  let best = null, bestScore = 0;
  for (const line of clauseCoverage) {
    const other = signature(line.text).split(" ").filter((word) => word.length > 2);
    const score = other.filter((word) => words.has(word)).length / Math.max(words.size, other.length, 1);
    if (score > bestScore) { best = line; bestScore = score; }
  }
  return bestScore >= 0.6 ? best : fallback;
}
// Eligibility lines of a support's reference data text (the resolver drops them; src/support-effects.js): no badge.
const SUPPORT_ELIGIBILITY_LINE = /^(?:Supports? |Cannot support |This skill can only be installed|Support Mobility)/i;

// Overall support status from its refined clauses, so the header badge agrees with the line badges: any Not modeled clause
// with an applied one is Partly modeled; applied clauses only read In calc; all-neutral clauses read the neutral status.
function overallFromClauses(base, lines) {
  if (!lines.length || ["Inactive", "Not installed"].includes(base.status)) return base;
  const describe = (list) => list.slice(0, 3).map((line) => `${line.text} (${line.reason})`).join("; ");
  const applied = lines.filter((line) => APPLIED_STATUSES.has(line.status));
  const missing = lines.filter((line) => line.status === "Not modeled" && line.damage);
  if (missing.length) {
    const status = applied.length ? "Partly modeled" : "Not modeled";
    return base.status === status ? base : result(status, `${applied.length ? `${describe(applied)}; ` : ""}not modeled: ${clauseList(missing)}`);
  }
  if (applied.length) return base.status === "In calc" ? base : result("In calc", describe(applied));
  const neutral = lines.filter((line) => NEUTRAL_STATUSES.has(line.status));
  if (neutral.length === lines.length) {
    const status = neutral.some((line) => line.status === "Counted in stats") ? "Counted in stats" : neutral.every((line) => line.status === "Not on dummy") ? "Not on dummy" : "No DPS effect";
    return base.status === status ? base : result(status, describe(neutral.filter((line) => line.status === status)));
  }
  if (lines.some((line) => line.status === "Not modeled")) return base;
  return base.status === "Inactive" ? base : result("Inactive", describe(lines.filter((line) => !NEUTRAL_STATUSES.has(line.status))));
}

export function classifySkillCoverage(planner, { skillName, supportName = "", installed = true, enabled = true } = {}) {
  if (!installed) return result("Not installed");
  const setup = coverageSetup(planner, skillName);
  const incompatible = supportName ? incompatibleSupport(supportName, skillName, setup) : null;
  if (incompatible !== null) return result("Inactive", `cannot support ${skillName} in game${incompatible ? ` (${incompatible})` : ""}`);
  // A skill or support a hero trait set aside (src/trait-board-grants.js): kept in the build, left out of the calculation.
  const traitReplaced = supportName ? setup?.supports?.find((item) => item.name === supportName)?.traitReplaced : setup?.traitReplaced;
  if (traitReplaced) return result("Inactive", supportName
    ? `replaced by ${traitReplaced.by} (${traitReplaced.trait}) in the second support slot; kept in the build and left out of the calculation`
    : `replaced by ${traitReplaced.by} (${traitReplaced.keyword}, ${traitReplaced.trait}) in Active slot ${traitReplaced.row + 1}; kept in the build and left out of the calculation`);
  // A support an item grants in turns (src/rotating-supports.js): its status in the turn that holds it, from that turn's own pass.
  const rotating = supportName ? setup?.supports?.find((item) => item.name === supportName && item.rotating) : null;
  if (rotating && setup.enabled !== false && planner.rotatingSupports) {
    const index = planner.rotatingSupports.turns.findIndex((turn) => turn.supports.some((support) => support.name === supportName && support.applied));
    const pass = rotating.offTurn ? turnPlanner(planner, index) : planner;
    const read = index < 0 ? result("Inactive", "no turn of its item grants it to this skill") : rotating.offTurn && pass === planner ? result("Provisional", "granted in another turn than the one shown") : classifySupportCoverage(pass, supportName, skillName, coverageSetup(pass, skillName));
    return result(read.status, `${read.reason}; granted ${turnText(rotating.rotating)} by ${rotating.rotating.source} (the sustained figure is the mean of the turns: src/rotating-supports.js, provisional)`);
  }
  if (!enabled) return result("Inactive", "disabled");
  if (!supportName) return classifySkill(planner, skillName, setup);
  return classifySupportCoverage(planner, supportName, skillName, setup);
}

// An installed support's badge: the support's own reading with its clauses' statuses.
function classifySupportCoverage(planner, supportName, skillName, setup) {
  const base = classifySupport(planner, supportName, skillName, setup);
  const lines = supportClauseEntries(planner, setup, supportName).map((clause) => { const refined = refineSupportClause(planner, setup, supportName, clause, base); return { text: clause.text, ...refined, damage: Boolean(refined.damage || clause.damage) }; });
  // The header badge reads the clauses as the tooltip lines do ("The buff lasts 2s" shares the previous clause's status; batch 7
  // badge fixes, 2026-10-28: Magic Dash's Movement Speed buff duration read Provisional in the header only).
  return overallFromClauses(base, inheritBuffDuration(lines));
}

// 15 T Homing Frost Bolt audit B4-B7 (research/build-15t-homing-frost-bolt-audit-2026-12-01.md §5, 2026-12-01).
function yougaRecallClauseStatus(planner, setup, clause, keep) {
  const text = String(clause.text ?? "").replace(/\s+/g, " ").trim();
  // B7: a Cooldown Recovery Speed clause (Cooldown Reduction) on an Aura: an Aura has no cooldown.
  if (setup?.role === "aura" && (setup.tags || []).includes("Aura") && keep.status === "Not modeled" && /Cooldown Recovery Speed for the supported skill$/i.test(text)) return result("No DPS effect", `${setup.name} is an Aura: it has no cooldown`);
  // B5: Deep Chill's nova needs a Frost-Sealed enemy (Split 505568: reaction_check_freeze tests buff 115, then a kill or the Elite tag); "Frozen
  // non-Boss enemies will be Frost-Sealed" (manual 1002020622), and the dummy is a Boss. Its secondary Icy Blades' Recall rule goes with it.
  if (/Frost-Sealed (?:enemies|Elites)|^Secondary Icy Blades cannot return or be Recalled$/i.test(text)) return result("Not on dummy", "the nova needs a Frost-Sealed enemy (Split 505568: buff 115); only Frozen non-Boss enemies are Frost-Sealed (manual 1002020622) and the dummy is a Boss");
  const y = planner?.yougaUltimateOne;
  // B6 / B7 (and the 15 T Hound's Fangs audit's B6 / B7, 2026-12-21): Stasis Vault's and Selves of All Realms' own Duration and Cooldown Recovery
  // Speed clauses set the trait skill's duration and cooldown, so its uptime (src/youga-ultimate-one.js). A clause whose skill stays up 100% without
  // it (the uptime with the clause's own value taken out, the rest as solved) moves nothing: No DPS effect. Selves' own Cooldown Recovery Speed also
  // feeds I Am the Measure of All Time's effect, so with that line it keeps its reading. A Vault held permanently (I Come to Claim My Due's
  // extension) takes nothing from either.
  const traitTiming = { "Stasis Vault": "vault", "Selves of All Realms": "selves" }[setup?.name];
  const timingKind = /Cooldown Recovery Speed/i.test(text) ? "cooldown" : /\bDuration\b/i.test(text) ? "duration" : null;
  const solved = traitTiming ? y?.[traitTiming] : null;
  if (solved && timingKind && ["In calc", "Provisional", "Not modeled", "No DPS effect"].includes(keep.status) && !(traitTiming === "selves" && timingKind === "cooldown" && y.measure?.effect)) {
    const timing = y.traitSkills?.[traitTiming]?.timing || {};
    const value = Number(clause.appliedValue ?? clause.value) || 0;
    const additional = /additional/i.test(text);
    const permanent = traitTiming === "vault" && solved.permanent;
    let uptimeWithout = solved.uptime;
    if (!permanent && value) {
      if (timingKind === "duration") {
        const effectiveness = traitTiming === "selves" ? (y.measure?.durationEffectiveness ?? 1) : 1;
        const pool = (y.skillEffectDurationPercent || 0) + (timing.duration || []).reduce((sum, line) => sum + (Number(line.value) || 0), 0);
        const ratio = additional ? 1 / (1 + value / 100) : Math.max(0, 1 + effectiveness * (pool - value) / 100) / Math.max(1e-9, 1 + effectiveness * pool / 100);
        uptimeWithout = solved.cooldown > 0 ? Math.min(1, solved.duration * ratio / solved.cooldown) : 1;
      } else if (traitTiming === "selves" && y.measure?.extend) uptimeWithout = solved.uptime; // its cooldown grows with Cooldown Recovery Speed: taking one out only shortens it
      else {
        const pool = (y.cooldownRecovery?.increasedPercent || 0) + (timing.cooldown || []).reduce((sum, line) => sum + (Number(line.value) || 0), 0);
        const ratio = additional ? 1 + value / 100 : Math.max(1e-4, 1 + pool / 100) / Math.max(1e-4, 1 + (pool - value) / 100);
        uptimeWithout = solved.cooldown > 0 ? Math.min(1, solved.duration / (solved.cooldown * ratio)) : 1;
      }
    }
    const name = setup.name;
    if (permanent || (solved.uptime >= 1 - 1e-9 && uptimeWithout >= 1 - 1e-9)) return result("No DPS effect", permanent ? `${name}'s ${timingKind} is read, but the Vault is up permanently, so it changes nothing` : `${name}'s ${timingKind} is read (lasts ${round(solved.duration)} s, cooldown ${round(solved.cooldown)} s), but ${name} is up 100% with or without this clause, so it changes nothing`);
    return result(keep.status === "Provisional" ? "Provisional" : "In calc", `${name}'s ${timingKind}, and so its uptime (${round(solved.uptime * 100)}%; ${round(uptimeWithout * 100)}% without this clause; src/youga-ultimate-one.js)`);
  }
  // B4: Frost Barb's conditional Penetration feeds no reader on one dummy but I Will Hunt You Down's per-Penetration Recalled bonus, which it
  // cannot raise past its cap.
  const barb = text.match(/^\+(\d+) Penetration\(s\) for the supported skill when having at least \d+ unfired Frost Bolt\(s\)$/i);
  const pen = y?.projectile?.penetrationBonus;
  if (barb && pen && y.recallHits && pen.capPercent > 0 && pen.valuePercent >= pen.capPercent) return result("No DPS effect", `I Will Hunt You Down's +${round(pen.perPercent)}% per Penetration is already at its +${round(pen.capPercent)}% cap (${pen.penetration} Penetration)`);
  return null;
}
