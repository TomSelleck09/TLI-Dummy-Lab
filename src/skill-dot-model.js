import { maxAfflictionLayerWindowScale } from "./max-affliction-resistance.js";
import { skillLevelDamageMultiplier } from "./engine.js";
import { supportEffectsFor } from "./support-effects.js";
import { townValueOf } from "./boss-enemy-count.js";
import { perMetreUse } from "./metres-per-use.js";
import { skillTagsWithSupportChanges } from "./support-compatibility.js";
import { expectedStrongestApplication, windowAverageStrongest } from "./ailment-model.js";
import { classifyDamageLine, routeDamageLine } from "./damage-line-classifier.js";
import { normalizePercentageText } from "./percentage-text.js";
import { AFFLICTION_DAMAGE_PER_POINT } from "./game-attribute-defaults.js";
import { damageTypeRestriction, restrictionLine } from "./damage-type-restriction.js";
import { luckyRollFraction, luckyRollsFor, randomRollNote } from "./lucky-damage.js";
import { areaReaddSchedule, meanAreaLayers } from "./area-dot-layers.js";
import { dummyTarget, dummyTargetWord } from "./dummy-target.js";

// Damage over time dealt by a skill itself (profile kind "dot", engine "skill-dot"): Wilting Beam.
//
// The status is refreshed by every use of the skill, so it behaves like a 100%-chance,
// fixed-magnitude "strongest application" ailment with the skill's own duration. Its magnitude
// goes through the layers every damage over time shares (src/ailment-shared.js: the Ignite
// ledger's non-Fire increased / additional lines, enemy damage taken, Affliction, target
// resistance) plus the skill's own layers: <Type> Damage lines, the supports installed on the
// setup, the skill-level bonus past Lv.20, channeled lines, Spell Damage for a Spell skill, and
// Cataclysm's Affliction. User-confirmed 2026-10-11: Spell Damage boosts a Spell skill's own DoT
// (not ailments). Area Damage boosts an Area skill's own DoT too, never ailments (the user's dummy test of 2026-12-27:
// Wilting Beam alone with and without Domain Expansion; it replaces the 2026-10-11 "never any damage over time").
// Lines that belong only to the Scorching Beam setup (its supports, its level) or only to
// ailments ("Ailment Damage", Fiery Fantasy) are removed from the shared layers. Ailment damage
// never crits and neither does this DoT (crit reaches it only through crit-scaling lines, none
// of which name a skill DoT).

const number = (value) => Number(String(value).replace("−", "-"));
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const product = (values) => values.reduce((factor, value) => factor * (1 + value / 100), 1);
const round = (value) => Math.round(value * 10000) / 10000;

// Shared-ledger entries that are scoped to another skill or to ailments only.
const otherSkillScoped = /^Support: |^Scorching Beam level |Disintegrate/i;
const ailmentOnly = /\bAilment\b|\bIgnite\b|Fiery Fantasy/i;
/** The text path's filter on the shared lists for a skill's own DoT (a recipe-placed entry passed the recipe's scope instead). */
export const keepForSkillDot = (line) => Boolean(line.recipe) || (!otherSkillScoped.test(line.source || "") && !ailmentOnly.test(line.source || "") && !ailmentOnly.test(line.text || ""));

const signedText = (value) => `${value >= 0 ? "+" : ""}${value}`;
const ELEMENTAL = ["Fire", "Cold", "Lightning"];
const suffix = (clause) => clause.origin === "leveled" ? ` (Lv.${clause.level})` : clause.origin === "roll" ? ` (T${clause.tier ?? "?"} roll)` : clause.origin === "fixed" ? " (fixed)" : "";

// Supports on the setup that change the DoT or the target, read from the shared resolver (src/support-effects.js).
// Returns ledger lines by layer, in support order. Reaches the DoT: generic "additional damage for the supported
// skill" (leveled, fixed, the Magnificent / Noble star bonus and roll as separate lines: B4), typed lines whose damage
// type matches the DoT (and Spell lines on a Spell skill: user-confirmed 2026-10-11), "additional Damage Over Time for
// the supported skill", Overload per Focus Blessing stack, increased lines, Passivation, Cataclysm; Area lines on an Area
// skill (2026-12-27). Never: crit-only lines (damage over time never crits; manual "Damage Over Time"; B1), Hit-only,
// Projectile / Melee / Attack scopes (provisional), added flat damage (manual: addition of damage does not affect DoT).
function supportLayers(setup, damageType, profile = null, { triggered = false, useSeconds = null, damageEventsPerSecond = 0 } = {}) {
  const additional = [], increased = [], additionalAffliction = [], notes = [], afflictionPerSecond = [], maxAffliction = [], taken = [];
  const tags = new Set(profile?.tags || setup?.tags || []);
  const effects = supportEffectsFor(setup, { profile, engine: "skill-dot", damageType, tags: [...tags] });
  const typedReaches = (typed) => typed === damageType || (typed === "Elemental" && ELEMENTAL.includes(damageType)) || (["Spell", "Area"].includes(typed) && tags.has(typed));
  for (const clause of effects.clauses) {
    const label = clause.source;
    if (clause.family === "additional") {
      if (!clause.value) continue;
      if (clause.origin === "star") { additional.push({ source: label, text: `+${clause.value}% additional damage (${clause.stars ?? "?"}★ star bonus)`, value: clause.value, category: "Additional damage" }); continue; }
      if (!clause.typed) { additional.push({ source: label, text: `${signedText(clause.value)}% additional damage for the supported skill${suffix(clause)}`, value: clause.value, category: "Additional damage" }); continue; }
      if (typedReaches(clause.typed)) additional.push({ source: label, text: `${signedText(clause.value)}% additional ${clause.typed} Damage for the supported skill${suffix(clause)}`, value: clause.value, category: "Additional damage" });
      continue;
    }
    // Conditional lines resolved from the planner's state (src/support-effects.js): damage dealt to a Cursed / Numbed target,
    // per ailment type, one enemy nearby, standing still or moving, distance. Unresolved (no state) adds nothing.
    // Lines for triggered uses only (Rhythm's movement bonus) apply when an Activation Medium triggers the skill (as on skill hits).
    // hitOnly (Recklessness, game recipe 506943104: Attack hits only) never reaches a DoT.
    // Census item #2 typed bodies (Elemental Conversion, Electric Overload, Blazing Scorch; src/support-effects.js typedParts): the
    // parts of the DoT's type.
    if (clause.family === "conditionalAdditional" && clause.typedParts) { if (clause.active && ["In calc", "Provisional"].includes(clause.status)) for (const part of clause.typedParts) if (part.value && typedReaches(part.typed)) additional.push({ source: label, text: `${signedText(part.value)}% additional ${part.typed} Damage (${clause.text}) — ${clause.conditionText}`, value: part.value, category: "Additional damage", condition: clause.conditionText }); continue; }
    if (clause.family === "conditionalAdditional") { if (clause.active && clause.appliedValue && !clause.hitOnly && (!clause.triggeredOnly || triggered)) { const use = perMetreUse(clause.perMetre, useSeconds); additional.push({ source: label, text: `${clause.text}${suffix(clause)} — ${use?.text || clause.conditionText}`, value: use ? use.value : clause.appliedValue, category: "Additional damage", condition: clause.conditionText, ...(clause.condition === "perBlurRating" ? { blurRating: true } : {}) }); } continue; }
    // Elemental Impact (2026-10-15 patch update): the skill's own Elemental DoT while the skill deals all three Elemental types
    // (src/support-effects.js; the planner settles `active` from the hit parts for hitting skills).
    if (clause.family === "allElementalAdditional") { if (clause.active && clause.value && typedReaches("Elemental")) additional.push({ source: label, text: `${signedText(clause.value)}% additional Elemental Damage for the supported skill${suffix(clause)} — the skill deals Fire, Cold and Lightning`, value: clause.value, category: "Additional damage", condition: "the skill deals all three Elemental types" }); continue; }
    // Tendonslicer's debuff (record 13336589: trigger 1000030 on the skill, gate 188 P1%, node 306 for P3 s on the enemy, attr 57201 mod 3 on
    // the attacker's skill): the skill's own damage over time raises the event once per server tick while it ticks (wiring audit W2 gap 4), so
    // the debuff holds 1 − (1 − P1%)^(events in P3 s) of the time (the hit model's rule; 8 T Thornfield audit G5, 2026-11-13). One damage-taken
    // factor on this skill's DoT, as on its hits (the record writes increased damage taken, attr 57201 mod 3; provisional).
    if (clause.family === "selfDebuff") {
      const uptime = damageEventsPerSecond > 0 ? 1 - Math.pow(1 - Math.min(100, clause.chancePercent) / 100, damageEventsPerSecond * clause.durationSeconds) : 0;
      if (uptime > 0 && clause.value) taken.push({ source: label, text: `${clause.text} — uptime ${round(uptime * 100)}% at ${round(damageEventsPerSecond)} damage events/s (the DoT once per server tick; trigger 1000030; provisional)`, value: clause.value * uptime, category: "Additional damage taken (from this skill)" });
      continue;
    }
    if (clause.family === "dotAdditional" && clause.value) { additional.push({ source: label, text: `${signedText(clause.value)}% additional Damage Over Time for the supported skill${suffix(clause)}`, value: clause.value, category: "Additional damage" }); continue; }
    // Pain Amplification (reference data): "+X% additional Damage Over Time against enemies with Max Affliction for the supported skill".
    // Held while the dummy's Affliction rating is 100 (frost-terra audit 2026-10-13); the recount gates it on the simulated rating.
    if (clause.family === "maxAfflictionDot" && clause.value) { maxAffliction.push({ source: label, text: `${signedText(clause.value)}% additional Damage Over Time against enemies with Max Affliction for the supported skill${suffix(clause)}`, value: clause.value, category: "Additional damage", condition: "the dummy is at Max Affliction (rating 100)" }); continue; }
    if (clause.family === "perStack" && clause.stackSource === "focusBlessing" && clause.appliedValue) { additional.push({ source: label, text: `+${clause.value}% additional damage for the supported skill × ${clause.stacks} Focus Blessing stacks${suffix(clause)}`, value: clause.appliedValue, category: "Additional damage" }); continue; }
    if (clause.family === "increased" && clause.value && (!clause.typed || typedReaches(clause.typed))) { increased.push({ source: label, text: `${clause.text}${suffix(clause)}`, value: clause.value, category: "Increased damage" }); continue; }
    // Passivation: "deals more damage to enemies with more Life, up to +X% additional Erosion Damage".
    if (clause.family === "conditionalTyped" && clause.typed === damageType && clause.value) {
      const level = clause.level ?? "fixed";
      additional.push({ source: label, text: `up to +${clause.value}% additional ${damageType} Damage vs enemies with more Life (Lv.${level}; full value assumed)`, value: clause.value, category: "Additional damage", condition: "target at high Life (best case)" });
      notes.push(`${clause.support}: the "more Life" scaling is taken at its full +${clause.value}% (the dummy's Life share is not tracked).`);
      continue;
    }
    if (clause.family === "affliction" && clause.support === "Cataclysm") {
      // reference data: "inflicts 8 Affliction on the enemy. Effect Cooldown: 1 s" while the supported skill deals
      // damage over time, plus "Affliction grants an additional X% effect to the supported skill".
      if (clause.kind === "perSecond") afflictionPerSecond.push({ source: label, text: "8 Affliction per second while the skill deals damage over time (8 per 1 s effect cooldown)", value: 8 });
      else if (clause.value) additionalAffliction.push({ source: label, text: `Affliction grants an additional ${clause.value}% effect to the supported skill (Lv.${clause.level ?? "?"})`, value: clause.value, category: "Additional Affliction effect" });
    }
  }
  return { additional, increased, additionalAffliction, afflictionPerSecond, maxAffliction, notes, taken };
}

// Affliction per second the setup's own supports add (Cataclysm), independent of the ledger.
export function skillDotAfflictionPerSecond(setup) {
  return supportLayers(setup, "").afflictionPerSecond.reduce((sum, line) => sum + line.value, 0);
}

function typedLines(damageType, modifierTexts, { spell = false } = {}) {
  // "Elemental Damage" writes the Fire, Cold and Lightning damage attributes (5107 + 5108 + 5109; src/damage-line-classifier.js),
  // so a Fire / Cold / Lightning DoT reads "+X% [additional] Elemental Damage" like its own type (pact badge audit 2026-10-13:
  // Dreamweaver's "+24% Elemental Damage" node read In calc but never reached Frost Terra's Cold DoT). The shared ledger drops
  // every Elemental line for skill DoTs (src/ailment-shared.js isFireOnlyLedgerLine), so nothing is counted twice.
  const T = ELEMENTAL.includes(damageType) ? `(?:${escape(damageType)}|Elemental)` : escape(damageType);
  const rules = [
    ["increased", new RegExp(`^\\+(\\d+(?:\\.\\d+)?)% ${T} Damage(?: Over Time)?$`, "i")],
    ["additional", new RegExp(`^([+-]?\\d+(?:\\.\\d+)?)% additional ${T} Damage(?: Over Time)?$`, "i")],
    ["taken", new RegExp(`^\\+(\\d+(?:\\.\\d+)?)% additional ${T} Damage taken$`, "i")],
    // Enemy "Spell Damage taken" debuffs (Frail, record 665425600; the follower's Speed Phantom, 3578901, and Lightning Beam) write damage
    // taken with the Spell tag on the damage side and no Hit tag, so they reach a Spell skill's own DoT and the Reaps that settle it (user
    // decision 2026-11-13, "Yes" after a user-pasted AI answer agreeing with the records; 8 T Thornfield audit G8; supersedes the 2026-10-18
    // hit-only reading for a Spell skill's own DoT). Never ailments: an ailment's DoT record keeps only whitelisted tags, no Spell
    // (src/ailment-record-tags.js), and this reader is the skill-DoT ledger's only. Each debuff holds where the build holds it on the dummy
    // (src/combat-states.js Frail, src/follower-model.js): no uptime is added here.
    // A line whose record writes the Spell half on {Spell, hit} (Wings of Light's Intimidated, 611468864: `spellHitOnly`) stays off it.
    ...(spell ? [["taken", /^\+(\d+(?:\.\d+)?)% additional Spell Damage taken$/i, "spellTaken"]] : [])
  ];
  const result = { increased: [], additional: [], taken: [] };
  for (const line of modifierTexts) {
    for (const [bucket, pattern, kind] of rules) {
      if (kind === "spellTaken" && line.spellHitOnly) continue;
      const match = line.text.match(pattern);
      if (!match) continue;
      result[bucket].push({ source: line.source, text: line.text, value: number(match[1]) * (line.multiplier ?? 1), category: bucket === "increased" ? "Increased damage" : bucket === "additional" ? "Additional damage" : "Additional damage taken" });
      break;
    }
  }
  return result;
}

// Spell Damage on a Spell skill's own DoT (user-confirmed 2026-10-11): plain "+X% [additional] Spell Damage"
// templates and Spell-scoped variants ("+X% Erosion Spell Damage"), read through the shared classifier with
// Spell let through to the DoT side, plus aura "+X% additional Spell Damage". Ailments never get these (the
// shared DoT ledger keeps every skill-type tag out). Lines with other skill tags (Beam) are not read here;
// conditional wordings stay with their own models.
// Channeled Skill damage (user decision 2026-10-25; game 101010617 / 101010620: all-damage with the Channeled skill tag) reaches a
// channeled skill's own DoT the same way, as the in-game DoT-tab Damage Bonus of the trauma fixture's channeled main skill holds them
// (attr 20213 = 735% = 549 + 186; research/game-log-comparison-2026-10-09.md row 1). Ailments never take them.
// Terra Skill damage (game affix 145146720 / 130009: attr 5719 on [Terra], user decision 2026-10-31) reaches a Terra's own DoT too, as the
// same write at −100% (15632749, "Non-Main Terra Skill cannot deal damage") has to.
// Area Damage (attr 5719 on [Area 6000130]) reaches an Area skill's own DoT, and so the Reaps that settle it (2026-12-27: the user's dummy
// test; the client puts the skill's Area tag on the DoT record; research/area-damage-skill-dot-2026-12-27.md). Ailments keep it out: their
// records hold only whitelisted tags, and "Ailment Damage dealt by Area Skills" is its own line there.
/** The skill-type tags whose damage lines reach a skill's own DoT (the text readers, src/recipe-dot-layers.js and the badges read this one list). */
export const OWN_DOT_SKILL_TAGS = Object.freeze(["Spell", "Channeled", "Terra", "Area"]);
/** Those of them the skill has. */
export const ownDotSkillTags = (tags) => { const own = new Set(tags || []); return new Set(OWN_DOT_SKILL_TAGS.filter((tag) => own.has(tag))); };
// "+X% additional Erosion Area Damage against Elites" (record 717032384): the dummy is a Boss, so also an Elite (src/dummy-target.js), as on hits.
const withoutDummyTarget = (text) => String(text || "").replace(/(?<=\bArea Damage) against (Elites|Bosses)$/i, (suffix, word) => { const flag = dummyTargetWord(word); return flag && dummyTarget[flag] ? "" : suffix; });
function spellLines(profile, modifierTexts, auraEntries) {
  const tags = new Set(profile.tags || []);
  const result = { increased: [], additional: [] };
  const own = ownDotSkillTags(tags);
  if (own.size) for (const line of modifierTexts) {
    if (/ Damage Enhancement$/.test(String(line.derivedFrom || ""))) continue; // the Damage Enhancement sum has its own term (`enhancement` below)
    // "Area Skills deal up to +X% additional damage to enemies at the center" (Focused Strike) is not an Area Damage write: its record (101080223)
    // sets field 2007120, a bonus by the distance from the hit's center. Whether damage over time reads it is not known: hits only, as before.
    if (line.lineEffect?.key === "center") continue;
    const parsed = classifyDamageLine(withoutDummyTarget(line.text));
    if (parsed?.kind !== "damage" || !parsed.skillTags?.size || ![...parsed.skillTags].some((tag) => own.has(tag))) continue;
    const route = routeDamageLine(parsed, { skillTags: tags, damageType: profile.damageType, dotAilment: null, hitActive: false, dotSkillTags: own });
    if (!route.dot) continue;
    result[route.dot].push({ source: line.source, text: line.text, value: parsed.value * (line.multiplier ?? 1), category: route.dot === "increased" ? "Increased damage" : "Additional damage", fromModifierText: true });
  }
  if (tags.has("Spell")) for (const entry of auraEntries) {
    const value = entry.effectiveEffects?.additionalSpellDamagePercent;
    if (value) result.additional.push({ source: `Aura: ${entry.name} / Spell Damage`, text: `+${round(value)}% additional Spell Damage`, value, category: "Additional damage" });
  }
  if (tags.has("Area")) for (const entry of auraEntries) {
    const value = entry.effectiveEffects?.additionalAreaDamagePercent;
    if (value) result.additional.push({ source: `Aura: ${entry.name} / Area Damage`, text: `+${round(value)}% additional Area Damage`, value, category: "Additional damage" });
  }
  return result;
}
// Precise: Domain Expansion's "at least 5 enemies within 10 m" line (record 263618880; the Boss dummy counts as 5) on an Area skill's own DoT: its
// own factor, in combat only (no enemy in town), as on the skill's hits.
function crowdAreaLines(profile, auraEntries) {
  if (!(profile.tags || []).includes("Area")) return [];
  return auraEntries.map((entry) => ({ name: entry.name, value: entry.effectiveEffects?.additionalAreaDamageCrowdPercent })).filter((item) => item.value)
    .map(({ name, value }) => ({ source: `Aura: ${name} / Area Damage (at least 5 enemies)`, text: `+${round(value)}% additional Area Damage`, value, category: "Additional damage" }));
}

/**
 * What the text readers make of one modifier line for this skill's own DoT (typed <Type> / Elemental lines and the skill-type
 * lines of OWN_DOT_SKILL_TAGS), in the per-line reading shape the recipe plans compare with (src/recipe-trauma-layers.js planLinesWith;
 * src/recipe-dot-layers.js planSkillDotRecipe).
 */
export function textSkillDotReading(line, profile) {
  const typed = typedLines(profile.damageType, [line], { spell: (profile.tags || []).includes("Spell") });
  const spell = spellLines(profile, [line], []);
  return {
    typed: { increased: [...typed.increased, ...spell.increased], additional: [...typed.additional, ...spell.additional], taken: typed.taken },
    genericChance: [], genericDuration: [], chanceToDamage: [],
    reaping: { duration: [], recovery: [], additionalRecovery: [], recentReap: [], ailmentType: [], reapTwice: [] }
  };
}

/**
 * Model one skill's own damage over time.
 * @param {object} p
 * @param {object} p.setup the resolved setup (supports with effective levels)
 * @param {object} p.profile its damage profile (src/skill-damage-profiles.js, kind "dot")
 * @param {object[]} p.modifierTexts flattened modifier lines (src/modifier-texts.js)
 * @param {object} p.shared buildAilmentSharedLayers(...) for this DoT's damage type / resistance
 * @param {object[]} p.auraEntries active aura entries (effectiveEffects)
 * @param {number} p.castsPerSecond uses per second (each use refreshes the status)
 * @param {{ gapSeconds: number, factor: number }[]|null} p.castPattern repeating casts with uneven gaps (Gash: src/selena-dance.js gashCastPattern), each
 *   cast's own factor over the ledger's; their mean rate is castsPerSecond
 * @param {object} p.crit beam critical inputs (information only)
 * @param {number} [p.sustainedWindowSeconds]
 * @param {boolean} [p.triggered] an Activation Medium triggers the skill (src/trigger-interval.js): triggered-only lines apply
 * @param {number} [p.triggerSeconds] the time between two of those triggers (Rhythm's per-metre bonus, src/metres-per-use.js)
 * @param {object} [p.lucky] the build's Lucky state (src/lucky-damage.js readLuckyDamage, via src/combat-states.js)
 */
export function calculateSkillDot({ setup, profile, modifierTexts: allModifierTexts = [], shared, auraEntries = [], castsPerSecond = 0, firstApplicationSeconds = null, crit = {}, aim = null, sustainedWindowSeconds = 20, extraAdditional = [], triggered = false, triggerSeconds = null, lucky = null, dotTicksPerSecond = 0, castPattern = null, skillEffectDurationPercent = 0, maxAfflictionShare = undefined }) {
  // A buff for the character's "other skills" (Ice Bond's Euphoria, src/empower-effects.js) skips the skill that grants it.
  const ownKey = setup?.setupKey || setup?.instanceId;
  // The setup's stone-filter tag changes are the skill's own tags (wiring audit W1 gap 1; src/planner.js applies them to the sources too).
  if (setup?.supportAddedTags?.length || setup?.supportRemovedTags?.length) profile = { ...profile, tags: [...skillTagsWithSupportChanges(profile.tags, setup)] };
  const modifierTexts = allModifierTexts.filter((line) => !line.exceptSetupKey || line.exceptSetupKey !== ownKey);
  const level = Math.max(1, Math.floor(setup?.effectiveLevel ?? profile.dot.referenceLevel));
  const perSecond = profile.dot.perSecondAtLevel(level);
  const base = { min: perSecond, max: perSecond };
  const damageType = profile.damageType;
  // Recipe path (2026-10-25, TLI_DOT_PATH; src/recipe-dot-layers.js): the shared lists arrive with every modifier line placed from its
  // game recipe (src/ailment-shared.js), and the typed / Spell / Channeled lines come from the same plan (`shared.recipe.inputs`:
  // recipe placements, the text readers for the lines the recipe cannot place).
  const recipeInputs = shared?.recipe?.inputs || null;
  const withCategory = (list, category) => (list || []).map((line) => line.category ? line : { ...line, category });
  const typed = recipeInputs ? { increased: withCategory(recipeInputs.typed.increased, "Increased damage"), additional: withCategory(recipeInputs.typed.additional, "Additional damage"), taken: withCategory(recipeInputs.typed.taken, "Additional damage taken") } : typedLines(damageType, modifierTexts, { spell: (profile.tags || []).includes("Spell") });
  // The DoT's damage events (trigger 1000030): one per server tick (`dotTicksPerSecond`, the planner's DOT_TICKS_PER_SECOND) while it ticks.
  // A DoT a lasting area keeps applying (profile.dot.areaSeconds: Thornfield's buffArea, Split 411245: the area lasts 6 s × Skill Effect Duration,
  // attr 3402, and gives units inside its 2 s status, "bufftime" 2): the status holds while the area lasts and its 2 s after, so one cast keeps
  // the DoT up for area + status seconds (8 T Thornfield audit G6, 2026-11-13; the area re-applying its status while the dummy stands in it is
  // read from the buffArea component: inferred). One area at a time (Max Terra quantity 1): a recast replaces it.
  // One layer at a time (Nether Grasp): the setup's own Duration clauses ("+X% Duration for the supported skill", attr 3402 on this skill) join, as on
  // every other timed area or buff (src/terrain-curse.js, src/empower-buffs.js); the calculator (634254) reads both.
  const ownDuration = profile.dot.areaLayers?.oneLayer ? (setup?.supportEffects?.clauses || []).filter((clause) => clause.family === "duration" && Number.isFinite(clause.value)) : [];
  const areaDurationFactor = Math.max(0, 1 + ((Number(skillEffectDurationPercent) || 0) + ownDuration.filter((clause) => !clause.additional).reduce((sum, clause) => sum + clause.value, 0)) / 100) * product(ownDuration.filter((clause) => clause.additional).map((clause) => clause.value));
  const areaSeconds = profile.dot.areaSeconds > 0 ? profile.dot.areaSeconds * areaDurationFactor : 0;
  // The area's layers (profile.dot.areaLayers; 8 T Thornfield audit S1, applied 2026-11-13 on the user's decision; src/area-dot-layers.js): the
  // area adds one 2 s layer of the DoT buff to the dummy at its checks, re-added only after it ends; the buff has no cap, so layers add. A recast
  // destroys the old area and its teardown removes its live layer RECAST_REMOVAL_TICKS ticks after the recast frame, nothing settled (2026-12-07,
  // user decision; superseding S1's "the deleted area's last layer ticks to its own end"). This replaces G6's held uptime: the DoT is one layer's
  // value × the long-run layers held (meanLayers), and it ticks on `coverage` of the frames. Open question thornfield-area-layers.
  const areaLayers = areaSeconds > 0 && profile.dot.areaLayers ? meanAreaLayers({ ...profile.dot.areaLayers, layerSeconds: profile.dot.durationSeconds, areaSeconds }, castsPerSecond) : null;
  const heldSeconds = areaLayers ? profile.dot.durationSeconds : profile.dot.durationSeconds + areaSeconds;
  // Casts with uneven gaps: each holds the status for its own gap at most, at its own factor.
  const patternSeconds = !areaLayers && castPattern?.length ? castPattern.reduce((sum, cast) => sum + cast.gapSeconds, 0) : 0;
  const patternShare = (weight) => castPattern.reduce((sum, cast) => sum + weight(cast) * Math.min(cast.gapSeconds, heldSeconds), 0) / patternSeconds;
  const tickingShare = areaLayers ? areaLayers.coverage : patternSeconds > 0 ? patternShare(() => 1) : Math.min(1, heldSeconds * castsPerSecond);
  const supports = supportLayers(setup, damageType, profile, { triggered, useSeconds: triggerSeconds, damageEventsPerSecond: dotTicksPerSecond * tickingShare });
  const ledger = shared?.ledger || {};
  // A recipe-placed entry already passed the recipe's scope (the DoT's damage types, DoT / skill tags; never ailment-only tags).
  const keep = keepForSkillDot;
  const sharedIncreased = (ledger.increased || []).filter(keep);
  const sharedAdditional = [...(ledger.additional || []), ...(ledger.extraTown || [])].filter(keep);
  const sharedCombat = [...(ledger.combatOutgoing || []), ...(ledger.extraCombat || [])].filter(keep);
  // Aim (reference data): "+35% additional damage for Projectile and Beam Skills" (Ranged before the 2026-10-15 data; game tag
  // 6001130 → 6001110) (and separately +35% additional Ailment
  // Damage, which this DoT does not get). Uptime-averaged like the Ailment line in the Ignite ledger.
  // User-confirmed 2026-10-10: Aim boosts Wilting Beam's DoT.
  if (aim?.active && aim.averageDamagePercent && (profile.tags || []).some((tag) => tag === "Beam" || tag === "Projectile")) sharedCombat.push({ source: `Aim: Projectile and Beam Skills additional damage (${aim.uptimeLabel || "uptime averaged"})`, text: `+${round(aim.damagePercent)}% while active`, value: aim.averageDamagePercent, category: "Additional damage" });
  const sharedTaken = (ledger.taken || []).filter(keep);
  // Auras: "+X% additional <Type> Damage" arrives as a derived modifier text (src/aura-damage.js) and is read
  // with the typed lines above; "+X% additional Spell Damage" and "+X% additional Area Damage" (Domain Expansion) with the
  // skill-type lines, each on a skill with that tag.
  const spell = spellLines(profile, recipeInputs ? [] : modifierTexts, auraEntries);
  sharedCombat.push(...crowdAreaLines(profile, auraEntries));
  // Typed aura stats on the skill's own DoT of that type (gear-pact batch chunk 2, G4): Charged Flames on a Fire DoT, Frigid
  // Domain on Cold, Electric Conversion on Lightning. Physical / Erosion arrive as derived texts (read with the typed lines);
  // an aura the shared ledger already carries is not added again.
  for (const entry of auraEntries) {
    const stat = `additional${damageType}DamagePercent`;
    const value = entry.effectiveEffects?.[stat];
    if (!value || modifierTexts.some((line) => line.aura === entry.name && line.stat === stat) || sharedAdditional.some((line) => String(line.source || "").startsWith(`Aura: ${entry.name}`))) continue;
    spell.additional.push({ source: `Aura: ${entry.name} / ${damageType} Damage`, text: `+${round(value)}% additional ${damageType} Damage`, value, category: "Additional damage" });
  }
  const levelLine = level > 20 ? [{ source: `${profile.name} level ${level}`, text: `+${round((skillLevelDamageMultiplier(level) - 1) * 100)}% additional damage (reference data Skill Level: +10%/level 21–30, +8%/level 31+)`, value: (skillLevelDamageMultiplier(level) - 1) * 100, category: "Additional damage" }] : [];

  const increased = [...sharedIncreased, ...typed.increased, ...spell.increased, ...supports.increased];
  // Damage Enhancement (game manual 1001012926 / 1001013030: "additionally increases the damage and Ailment Damage dealt by
  // Focus (Combo) Skills, and the values of each Enhancement affix are stacked together"). Game data: "+X% Terra Damage
  // Enhancement" (affix 6635189) writes the same field 2006249 as Focus (826715904) and Ailment (15289773) Damage
  // Enhancement, tagged with the skill type (6000370 / 6000290). src/line-effects.js sums the lines into one derived
  // "+Σ% additional <Kind> Skill Damage"; a skill with that tag takes it on its own DoT here, as one additional multiplier
  // (frost-terra audit 2026-10-13).
  const tags = new Set(profile.tags || []);
  const enhancement = modifierTexts.filter((line) => { const kind = String(line.derivedFrom || "").match(/^(\w+) Damage Enhancement$/)?.[1]; return kind && tags.has(kind); })
    .map((line) => ({ source: line.source, text: `${line.text} (Damage Enhancement: one additional multiplier on the skill's damage, its own damage over time included; game manual and field 2006249)`, value: Number(String(line.text).match(/^\+?(\d+(?:\.\d+)?)%/)?.[1]) || 0, category: "Additional damage" }));
  // extraAdditional: skill-specific lines the caller settles (e.g. a Terra skill's Terra Charge bonus, src/skill-hit-profiles.js).
  // "You can only deal Cold Damage" (Extreme Coldness; src/damage-type-restriction.js, user-confirmed 2026-10-18): a DoT of another
  // type deals 0 (a DoT's damage type is not converted: manual "Damage Over Time"), so its Reaps settle 0 too.
  const typeRestriction = restrictionLine(damageTypeRestriction(modifierTexts), damageType, "damage over time");
  // A random damage roll on the skill's own DoT (profile.randomRoll; Voltaic Ripple's Voltage "changes randomly between 50% and
  // 150%"): the listed value is the midpoint. SS14 client FUN_141d07730 (the typed roll, min / max + fields 2600691 / 2600692): the luck
  // count of the hit roll, n = (Lucky or the type's Lucky) + 2 × Very Lucky − (Unlucky 3000094 or the type's Unlucky), so Lucky and
  // Unlucky cancel here too (src/lucky-damage.js luckyRollFraction). A scoped Lucky line counts only when it names this damage (type,
  // Spell; a Hit scope never reaches a DoT).
  const randomRoll = profile.randomRoll ? (() => {
    const target = { damageType, tags: profile.tags || [], hit: false };
    const rolls = luckyRollsFor(lucky, target);
    const fraction = luckyRollFraction(lucky, target);
    // Voltaic Ripple: Turmoil (chunk 8; recipe 606635584: fields 2600691 / 2600692 on the Voltage tag): the support's range replaces the skill's.
    const replaced = (setup?.supportEffects?.dotRoll || [])[0] ?? null;
    const minPercent = replaced?.min ?? profile.randomRoll.minPercent, maxPercent = replaced?.max ?? profile.randomRoll.maxPercent;
    const note = randomRollNote(profile.randomRoll.label, minPercent, maxPercent, rolls, fraction);
    return { ...profile.randomRoll, minPercent, maxPercent, rolls, factor: note.factor, text: note.text };
  })() : null;
  const randomRollLine = randomRoll ? [{ source: `${profile.name}: ${profile.randomRoll.label}`, text: randomRoll.text, value: (randomRoll.factor - 1) * 100, category: "Additional damage" }] : [];
  const townAdditional = [...sharedAdditional, ...typed.additional, ...spell.additional, ...supports.additional, ...levelLine, ...enhancement, ...extraAdditional, ...randomRollLine, ...(typeRestriction ? [typeRestriction] : [])];
  const combatRating = shared?.combatAfflictionRating ?? 0;
  // Max Affliction lines (Pain Amplification, record 200000378: attr 5719 mod 4 on [this skill, DoT] behind the target's state 4000900) at the share
  // of time the dummy is at Max Affliction (src/planner.js maxAfflictionShareFor: the uptime's steady share, 1 while the rating holds 100), one
  // factor 1 + X × share, as on the ailments a skill inflicts (src/ailment-applications.js ownAilmentStateLines). A direct call without the share
  // reads the rating: at 100 the whole time. F2 of research/build-frost-terra-ss20-audit-2026-12-19.md (user decision 2026-12-19): it read a binary
  // gate on the average rating, so a rating at 100 on 98.9% of the time (the follower's clears) dropped the line whole. Each line keeps its full
  // value (`fullValue`): the tick engine reads it at each application with the rating at 100 (src/tick-ailments.js, R4).
  const atMaxShare = Number.isFinite(maxAfflictionShare) ? Math.max(0, Math.min(1, maxAfflictionShare)) : combatRating >= 100 ? 1 : 0;
  const maxAfflictionLines = !(atMaxShare > 0) ? [] : atMaxShare >= 1 ? supports.maxAffliction
    : supports.maxAffliction.map((line) => ({ ...line, value: line.value * atMaxShare, fullValue: line.value, atMaxShare, text: `${line.text} × ${Math.round(atMaxShare * 10000) / 100}% of the time at Max Affliction` }));
  const combatAdditional = [...townAdditional, ...sharedCombat, ...maxAfflictionLines];
  // An enemy debuff on all damage (an untagged attr 5720 write on the enemy: Deepened Curse, record 611820480; src/planner.js marks its derived line
  // `allDamageTaken`) reaches the skill's own DoT, and so its Reaps (2026-11-12, research/build-20t-mind-control-audit-2026-11-12.md G6): it
  // arrives in the shared `taken` list (src/build-mechanics.js addLateDamageTakenLine, with Ignite / Trauma / Wilt), counted once there.
  const taken = [...sharedTaken, ...typed.taken, ...supports.taken];
  const increasedPercent = increased.reduce((sum, line) => sum + line.value, 0);
  const afflictionEffectPercent = shared?.afflictionEffectPercent || 0;
  const additionalAfflictionEffectFactor = (shared?.additionalAfflictionEffectFactor ?? 1) * product(supports.additionalAffliction.map((line) => line.value));
  // Damage per point of Affliction: config_attributes 5724 default 0.01 (2026-10-17 game attribute data).
  const afflictionFactor = (rating) => 1 + Math.max(0, Math.min(100, rating)) * AFFLICTION_DAMAGE_PER_POINT * (1 + afflictionEffectPercent / 100) * additionalAfflictionEffectFactor;
  // "−X% All Resistance when the enemy has max Affliction" (user decision 2026-10-21; src/ailment-shared.js): time share at max.
  const maxAfflictionResistance = shared?.maxAfflictionResistance?.active ? shared.maxAfflictionResistance : null;
  const resistanceFactor = maxAfflictionResistance ? maxAfflictionResistance.steadyFactor : Math.max(0, 1 - ((shared?.targetResistancePercent || 0) - (shared?.penetrationPercent || 0)) / 100);
  const windowResistance = (seconds) => maxAfflictionResistance ? maxAfflictionLayerWindowScale(maxAfflictionResistance, seconds) : 1;
  const takenFactor = product(taken.map((line) => line.value));
  const townFactor = (1 + increasedPercent / 100) * product(townAdditional.map(townValueOf)) * afflictionFactor(shared?.townAfflictionRating ?? 0);
  const combatFactor = (1 + increasedPercent / 100) * product(combatAdditional.map((line) => line.value)) * afflictionFactor(combatRating) * takenFactor * resistanceFactor * (shared?.takenConversionFactor ?? 1);

  const roll = { min: base.min, max: base.max, chancePercent: 100, critChancePercent: 0, critFactor: 1 };
  const steadyStrongest = expectedStrongestApplication({ ...roll, attempts: castsPerSecond * sustainedWindowSeconds });
  const durationSeconds = heldSeconds;
  // Uptime: a status applied less often than it lasts (a cooldown-bound area; a skill-hit Terra's 2 s DoT once per 6 s
  // Terra) is active duration × applications/s of the time; a channeled beam refreshing every use, or a DoT Terra recast
  // whenever a Terra Charge is available (at least every 2 s), keeps it at 1.
  const uptime = areaLayers ? areaLayers.coverage : patternSeconds > 0 ? patternShare(() => 1) : Math.min(1, durationSeconds * castsPerSecond);
  // The value held over one layer's: the layers held (an area's overlapping layers), else the uptime (uneven casts: each at its own factor).
  const held = areaLayers ? areaLayers.meanLayers : patternSeconds > 0 ? patternShare((cast) => cast.factor) : uptime;
  // firstApplicationSeconds (src/planner.js dotFirstApplication; user decision 2026-10-22): a triggered recast ready at engagement
  // applies at that time and then at its rate; null keeps the first application one interval in.
  const window = (seconds) => windowAverageStrongest({ ...roll, seconds, applicationsPerSecond: castsPerSecond, firstApplicationSeconds }) * combatFactor * held * windowResistance(seconds);
  const key = `skill:${setup?.setupKey || setup?.instanceId || profile.name}`;
  return {
    key, name: profile.name, damageType, skillDot: true, setupKey: setup?.setupKey, profile, typeRestriction, randomRoll,
    // The area's layer schedule (S1): the recount carries the layers per recast, the tick engine their frames (src/dummy-recount-inputs.js, src/tick-ailments.js).
    ...(areaLayers ? { areaLayers: { meanLayers: areaLayers.meanLayers, coverage: areaLayers.coverage, addsPerUse: areaLayers.addsPerUse, settledPerUse: areaLayers.settledPerUse, removalTicks: areaLayers.removalTicks, gapFrames: areaLayers.gapFrames, layerSeconds: profile.dot.durationSeconds, areaSeconds, ...(areaLayers.oneLayer ? { oneLayer: true, heldSeconds: areaLayers.heldSeconds } : {}), checkIntervalSeconds: areaLayers.schedule.checkIntervalSeconds, step: areaLayers.schedule.step, checks: areaLayers.schedule.checks, lifeFrames: areaLayers.schedule.lifeFrames, layerFrames: areaLayers.schedule.layerFrames, buff: profile.dot.areaLayers.buff ?? null, source: profile.dot.areaLayers.source ?? null } } : {}),
    // A persistent buff area holding the DoT (profile.dot.buffArea): after a removal (Approaching Nightfall) it adds a fresh layer at its next check
    // while it lives (src/area-dot-layers.js areaReaddSchedule; user decision 2026-12-19, research/frost-terra-area-readd-2026-12-19.md). Read by
    // src/approaching-nightfall.js nightfallSteadyCycle and the tick engine (src/dummy-recount-inputs.js, src/tick-ailments.js).
    ...(profile.dot.buffArea ? (() => { const schedule = areaReaddSchedule(profile.dot.buffArea, ownDuration.length ? (areaDurationFactor - 1) * 100 : skillEffectDurationPercent); return schedule ? { areaReadd: schedule } : {}; })() : {}),
    ...(patternSeconds > 0 ? { castPattern } : {}),
    level, base, chancePercent: 100, rawChancePercent: 100, durationSeconds, stackLimit: 1, applicationsPerSecond: castsPerSecond, firstApplicationSeconds: Number.isFinite(firstApplicationSeconds) && firstApplicationSeconds >= 0 ? firstApplicationSeconds : null,
    town: { perBaseFactor: townFactor, minimumDps: base.min * townFactor, maximumDps: base.max * townFactor },
    fullAfflictionScale: combatRating > 0 ? afflictionFactor(100) / afflictionFactor(combatRating) : 1,
    fullAfflictionResistanceScale: maxAfflictionResistance ? maxAfflictionResistance.fullScale : 1,
    maxAfflictionWindowScale: { 0: 1, 5: windowResistance(5), 20: windowResistance(20) },
    maxAfflictionResistance: maxAfflictionResistance ? { reductionPercent: maxAfflictionResistance.reductionPercent, steadyFraction: maxAfflictionResistance.steadyFraction, firstMaxSeconds: maxAfflictionResistance.firstMaxSeconds, recount: maxAfflictionResistance.recount, sources: shared.maxAfflictionResistanceSources || [] } : null,
    afflictionPerPoint: (afflictionFactor(100) - 1) / 100,
    afflictionPerSecond: supports.afflictionPerSecond.reduce((sum, line) => sum + line.value, 0),
    builtInReaping: profile.builtInReaping ? { ...profile.builtInReaping } : null,
    combat: { factor: combatFactor, steadyDps: steadyStrongest * combatFactor * held, uptime, steadyStrongestBase: steadyStrongest, stacking: "strongest", steadyActiveStacks: areaLayers ? areaLayers.meanLayers : castsPerSecond > 0 ? 1 : 0, averageApplication: perSecond, successesPerSecond: castsPerSecond, fiveSecondAverageDps: window(5), twentySecondAverageDps: window(20), critOnlyFactor: 1, recentCritStacks: [] },
    steps: {
      increasedFactor: 1 + increasedPercent / 100,
      additionalFactor: product(combatAdditional.map((line) => line.value)),
      recentCritFactor: 1,
      afflictionFactor: afflictionFactor(combatRating),
      takenFactor, resistanceFactor,
      perAilmentTypeFactor: 1, enemyAilmentTypes: 0,
      afflictionRating: combatRating,
      targetResistancePercent: shared?.targetResistancePercent || 0,
      penetrationPercent: shared?.penetrationPercent || 0
    },
    crit, shared,
    ledger: { base: [{ source: `${profile.name} Lv.${level}`, text: `${perSecond} ${damageType} damage per second (${profile.sources?.gameData || "Reference data"}${level > 20 ? "; base frozen past Lv.20" : ""})`, value: perSecond, min: perSecond, max: perSecond, category: `Base ${profile.name} damage` }], increased, additional: townAdditional, combatAdditional: [...sharedCombat, ...maxAfflictionLines], taken, affliction: [...supports.additionalAffliction, ...supports.afflictionPerSecond.map((line) => ({ ...line, category: "Affliction per second" }))] },
    sources: {
      typed: { base: [{ source: `${profile.name} Lv.${level}`, text: `${perSecond} ${damageType} damage per second`, min: perSecond, max: perSecond }], chance: [], duration: [], increased: [...typed.increased, ...spell.increased, ...supports.increased], additional: [...typed.additional, ...spell.additional, ...supports.additional, ...levelLine], taken: typed.taken, critOnlyAdditional: [], perRecentCritAdditional: [], perCritDamageAdditional: [], stackLimit: [], reapingDuration: [] },
      chance: [{ source: profile.name, text: "Applied by every use of the skill", value: 100 }], duration: [{ source: profile.name, text: areaLayers?.oneLayer ? `Each layer lasts ${profile.dot.durationSeconds} s; the Terra stands ${round(areaSeconds)} s (${profile.dot.areaSeconds} s × its Duration; ${profile.dot.areaSource || "its Split"}) and lays the next one as soon as the last has ended, one at a time: on the dummy ${round(areaLayers.coverage * 100)}% of the time (a cast every ${round(areaLayers.gapFrames / 30)} s; open question nether-grasp-area-layers)` : areaLayers ? `Each layer lasts ${profile.dot.durationSeconds} s; the skill's ${round(areaSeconds)} s area (${profile.dot.areaSeconds} s × Skill Effect Duration; ${profile.dot.areaSource || "its Split"}) adds a layer to the dummy at its checks (every ${profile.dot.areaLayers.checkIntervalSeconds} s), again once its layer has ended; a recast destroys the area and its live layer comes off ${areaLayers.removalTicks} tick(s) later (no remainder; the buff has no cap): ${round(areaLayers.addsPerUse)} layers per recast, ${round(areaLayers.meanLayers)} held on average (one every ${round(areaLayers.gapFrames)} frames; provisional, thornfield-area-layers)` : areaSeconds > 0 ? `Lasts ${profile.dot.durationSeconds} s, applied while the dummy stands in the skill's ${round(areaSeconds)} s area (${profile.dot.areaSeconds} s × Skill Effect Duration; ${profile.dot.areaSource || "its Split"}): held ${round(heldSeconds)} s per cast` : `Lasts ${durationSeconds} s, refreshed by each use`, value: 0 }],
      increasedPercent, townAdditional: townAdditional.map((line) => line.value), combatAdditional: combatAdditional.map((line) => line.value), perCritDamageTown: [], perCritDamageCombat: []
    },
    notes: randomRoll ? [...supports.notes, randomRoll.text] : supports.notes,
    // The Max Affliction share of the combat factor (Pain Amplification): the recount applies it once the simulated rating is 100.
    maxAfflictionAdditional: { factor: product(maxAfflictionLines.map((line) => line.value)), ...(maxAfflictionLines.length && atMaxShare < 1 ? { fullFactor: product(maxAfflictionLines.map((line) => line.fullValue)), share: atMaxShare } : {}), lines: maxAfflictionLines },
    // Modifier texts the skill-type rule (OWN_DOT_SKILL_TAGS) applied (normalized like build-mechanics' `recognized` keys), for the coverage badges.
    spellLineTexts: [...spell.increased, ...spell.additional, ...(recipeInputs ? [...typed.increased, ...typed.additional] : [])].filter((line) => line.fromModifierText || line.skillTags).map((line) => normalizePercentageText(line.text)),
    modeled: perSecond > 0 && castsPerSecond > 0
  };
}
