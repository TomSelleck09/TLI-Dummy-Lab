// Damage the build deals to itself, read from the game records (6 T claim audit P2 / F1b, user-approved 2026-12-21;
// research/build-6t-claim-audit-2026-12-21.md). "… if you have taken damage recently" (records 823572544, 855220224: gate node 611 on
// trigger 1000040, taking damage, 4 s / 8 s, more than 0) holds when such damage lands on you: 1000040 is raised on the target of every
// settled damage event, DoT records included, with no exception for self-damage (research/trigger-events-rea-2026-11-04.md §3, proven).
// Two sources, each found by its record (never by an item name):
//   reflected   a row on trigger 1000150 (inflicting an ailment) gated (node 1000) on the ailment's buff whose node 347 puts a damaging
//               ailment (value not 0) back on the holder: "Ailments inflicted are reflected back onto you" (record 11032701: Trauma 160,
//               Wilt 150, Ignite 130; its Frostbite and Numbed rows carry value 0). It needs that ailment inflicted by you (the reader
//               checks the dummy's buff set).
//   tick        a row with no trigger, gated only by node 206 (an interval) or by nothing, whose node 1018 deals a fixed positive amount to
//               the holder ("Takes 10 True Damage every 0.1s", record 969115264). Conditional ticks (a buff, a skill's Terra, Berserk, not
//               having used a Main Skill recently, on Block, the Spirit Magi's) are left out.
// Inferred (open question self-damage-taken-recently): the reflected record's damage under your own damage-taken reductions (Open Wounds'
// −99%) is above 0 and settles. Pure reading of the generated recipe table; null-safe before the table loads.
import { affixRecipe, affixRecipeTable, affixRecipesLoaded, evaluate, interpretLine, lineGameIds, loadAffixRecipes } from "./recipe-interpreter.js";
import { fixedIntervalSeconds } from "./frame-snapping.js";

try { await loadAffixRecipes(); } catch { /* the browser before the table loads: no source is found */ }

const INFLICT_AILMENT = 1000150;
// Node 347 ailmentType (the reflection rows of record 11032701 and the planner's ailment names).
const AILMENT_TYPE = Object.freeze({ 0: "Trauma", 3: "Ignite", 4: "Wilt" });
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

function nonZero(value, params) {
  if (typeof value === "number") return value !== 0;
  if (value === undefined || value === null || value === "0") return false;
  if (typeof value === "string" && /^rpn:/.test(value)) return true;
  try { return Number(evaluate(value, params).value) > 0; } catch { return false; }
}

/**
 * The self-damage rows of one recipe: [{ kind: "reflected", ailment } | { kind: "tick", everySeconds }]. With `amounts` each row also carries
 * what it deals: a reflection its value's base attribute and factor, a tick its damage, damage type and skipIncr.
 */
function selfDamageRows(recipe, params = {}, { amounts = false } = {}) {
  const rows = [];
  for (const row of recipe?.r || []) {
    const gates = row.g || [];
    for (const effect of row.e || []) {
      if (effect.to) continue;
      if (effect.n === 347 && row.tr?.id === INFLICT_AILMENT && gates.some((gate) => gate.n === 1000) && AILMENT_TYPE[effect.p?.ailmentType] && nonZero(effect.p?.value, params)) {
        // The value's form on the reflection rows: GetAttr(<base attr>, [] …) × <factor> (5821 × 4 Trauma, 5824 × 1.5 Wilt, 5823 × 4 Ignite).
        const value = String(effect.p.value).match(/^rpn:GetAttr\((\d+),\[\][^)]*\)\s+([\d.]+)\s+\*$/);
        rows.push({ kind: "reflected", ailment: AILMENT_TYPE[effect.p.ailmentType], ...(amounts && value ? { baseAttr: Number(value[1]), valueFactor: Number(value[2]) } : {}) });
      } else if (effect.n === 1018 && !row.tr && !effect.comp && !effect.c && gates.every((gate) => gate.n === 206) && Number(evaluate(effect.p?.damageValue ?? 0, params).value) > 0) {
        const cooldown = gates.find((gate) => gate.n === 206)?.p?.cooldown;
        rows.push({ kind: "tick", everySeconds: cooldown === undefined ? null : Number(evaluate(cooldown, params).value) || null, ...(amounts ? { damage: Number(evaluate(effect.p.damageValue, params).value), damageType: effect.p.damageType ?? null, skipIncr: Boolean(effect.p.skipIncr) } : {}) });
      }
    }
  }
  return rows;
}

let candidates = null;
// The recipe ids with a self-damage row, and their templates as patterns (a cheap prefilter before interpretLine).
function candidateRecipes() {
  if (candidates || !affixRecipesLoaded()) return candidates;
  const ids = new Set(), patterns = [];
  for (const [id, recipe] of Object.entries(affixRecipeTable())) {
    if (!selfDamageRows(recipe, new Proxy({}, { get: () => 1 })).length) continue;
    ids.add(Number(id));
    const template = clean(recipe.t);
    if (template) patterns.push(new RegExp(`^${template.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\$[+-]?P\d+\\\$/g, "[+-]?[\\d.]+")}$`, "i"));
  }
  candidates = { ids, patterns };
  return candidates;
}

/**
 * The build's self-damage rows: [{ kind, ailment?, everySeconds?, text, source }]. `modifierTexts` the planner's lines (derived lines are
 * left out). A reflected row's ailment still has to be inflicted by you (the caller checks the dummy).
 */
export function selfDamageSources(modifierTexts = [], { amounts = false } = {}) {
  const found = candidateRecipes();
  if (!found?.ids.size) return [];
  const out = [];
  for (const line of modifierTexts) {
    if (!line || line.origin === "derived") continue;
    const text = clean(line.text);
    const known = lineGameIds(line)?.ids?.some((id) => found.ids.has(Number(id)));
    if (!known && !found.patterns.some((pattern) => pattern.test(text))) continue;
    let chosen = null;
    try { chosen = interpretLine(text, { line, origin: line.origin ?? null })?.chosen; } catch { chosen = null; }
    if (!chosen?.id || !found.ids.has(Number(chosen.id))) continue;
    for (const row of selfDamageRows(affixRecipe(Number(chosen.id)), chosen.params || {}, { amounts })) out.push({ ...row, id: Number(chosen.id), text, source: line.source ?? null });
  }
  return out;
}

/** The sources that land on you now: ticks always, a reflected row while you inflict its ailment (`ownAilments`, names). */
export function activeSelfDamage(sources = [], ownAilments = []) {
  const own = new Set(ownAilments);
  return sources.filter((source) => source.kind === "tick" || own.has(source.ailment));
}

export function selfDamageText(active = []) {
  return active.map((source) => source.kind === "tick" ? `${source.text} (record ${source.id}, node 1018 on you${source.everySeconds ? ` every ${source.everySeconds} s` : ""})` : `your ${source.ailment} reflected back onto you (record ${source.id}, node 347 on trigger 1000150)`).join("; ");
}

// The base ailment attribute each reflection row reads (GetAttr with an empty query: the build-wide base, not a skill's "this skill" base).
const BASE_ATTR = Object.freeze({ Trauma: 5821, Ignite: 5823, Wilt: 5824 });
const r4 = (value) => Math.round(value * 10000) / 10000;

/**
 * The damage the active self-damage sources deal you a second, for Hysteria's "Generates N points of Rage when taking damage equal to X% of
 * the sum of Max Life and Max Energy Shield" (record 737968: node 612 on data type 10000021, the damage you take in % of Max Life + Max
 * Energy Shield, activeAffixType 2, so linear in the amount with the remainder carried; src/rehan-traits.js turns it into Rage).
 *   tick       node 1018's damage every node 206 interval (a fixed interval: the nearest whole frame, D2; record 969115264: 10 every 0.1 s =
 *              3 frames), read unreduced: node 1018 with skipIncr deals it past your own modifiers (the reading of Thornfield's own True
 *              Damage, src/support-conditional-batch4.js sacrificeState; inferred).
 *   reflected  each landed application of yours (trigger 1000150) puts the same ailment on you (node 347, filter the holder), valued
 *              GetAttr(base) × factor, the factor its base duration (record 11032701: Trauma 5821 × 4, Wilt 5824 × 1.5, Ignite 5823 × 4): your
 *              build-wide base a second per stack, as the planner reads every ailment's base. Held on you: min(the ailment's stack limit,
 *              landed a second × its duration) (one constant amount, so every landing lands). Its DoT record reads its attacker's layers at
 *              its build (R4, proven for DoT records; you are the caster: inferred), so it takes the ailment's build-wide increased,
 *              additional and recent-crit layers (the planner's steps; a skill's own layers left out: the record carries no skill id,
 *              inferred), then your own mitigation of its type (`mitigationOf(damageType, ailment)`, src/effective-hp.js ownDotTakenFactor).
 * `active` sources with amounts (selfDamageSources(…, { amounts: true }) through activeSelfDamage); `ailments` the planner's ailment results
 * by key (trauma / wilt / ignite); `baseDurationOf(name)` the ailment's base duration. Returns { perSecond, parts } or null with no amount.
 */
export function selfDamageTaken(active = [], { ailments = {}, mitigationOf = () => 1, baseDurationOf = () => null } = {}) {
  const parts = [];
  let total = 0;
  for (const source of active) {
    if (source.kind === "tick") {
      if (!(source.damage > 0) || !(source.everySeconds > 0)) continue;
      const interval = fixedIntervalSeconds(source.everySeconds);
      const perSecond = source.damage / interval;
      total += perSecond;
      parts.push({ kind: "tick", id: source.id, text: source.text, source: source.source, damage: source.damage, intervalSeconds: r4(interval), perSecond: r4(perSecond),
        note: `${source.damage} every ${r4(interval)} s (node 206 ${source.everySeconds} s on whole frames), read past your own modifiers (node 1018${source.skipIncr ? ", skipIncr" : ""})` });
      continue;
    }
    const ailment = ailments[String(source.ailment || "").toLowerCase()];
    const baseDuration = Number(baseDurationOf(source.ailment));
    if (!ailment?.modeled || source.baseAttr !== BASE_ATTR[source.ailment] || !(source.valueFactor > 0) || !(baseDuration > 0)) continue;
    const base = ((Number(ailment.base?.min) || 0) + (Number(ailment.base?.max) || 0)) / 2;
    const landed = Number(ailment.combat?.landedPerSecond ?? ailment.combat?.successesPerSecond) || 0;
    const duration = Number(ailment.durationSeconds) || baseDuration;
    const held = Math.min(Math.max(1, Number(ailment.stackLimit) || 1), landed * duration);
    const steps = ailment.steps || {};
    const attackerFactor = (Number(steps.increasedFactor) || 1) * (Number(steps.additionalFactor) || 1) * (Number(steps.recentCritFactor) || 1);
    const mitigation = Math.max(0, Number(mitigationOf(ailment.damageType, source.ailment)) || 0);
    const perStackPerSecond = base * source.valueFactor / baseDuration;
    const perSecond = held * perStackPerSecond * attackerFactor * mitigation;
    if (!(perSecond > 0)) continue;
    total += perSecond;
    parts.push({ kind: "reflected", ailment: source.ailment, id: source.id, text: source.text, source: source.source, base: r4(base), valueFactor: source.valueFactor, heldStacks: r4(held), landedPerSecond: r4(landed), perStackPerSecond: r4(perStackPerSecond), attackerFactor: r4(attackerFactor), mitigation: r4(mitigation), perSecond: r4(perSecond),
      note: `${r4(held)} ${source.ailment} stack(s) on you (min(limit ${ailment.stackLimit}, ${r4(landed)} landed/s × ${r4(duration)} s)) × base ${r4(base)} × ${source.valueFactor} ÷ ${baseDuration} s × your ${source.ailment} layers ×${r4(attackerFactor)} × your mitigation ×${r4(mitigation)}` });
  }
  if (!parts.length) return null;
  return { perSecond: total, parts };
}
