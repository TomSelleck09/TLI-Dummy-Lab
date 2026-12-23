// Thunderbolt Overload on one dummy: how many of a cast's explosions land on it (user-approved 2026-12-23; research/thunderbolt-overload-landings-2026-12-23.md,
// the skill's Splits 891918 / 149137 and the SS14 client, read statically). Pure: no planner state. Every explosion that reaches the dummy is a full hit.
//
// The rules (proven but for the links the open question thunderbolt-overload-landings lists):
// - One main ball flies to the target and explodes on it. With Splits it breaks into that many balls (at most 3 on this skill) and is gone; without, it
//   bounces itself.
// - Each split ball lands 4 m from the main landing and explodes. No ball splits twice.
// - Then a ball bounces: once, + the supports' "+N Jump(s) for the supported skill" (record 591387712, field 2600161, read by this Split alone; the "+N
//   Jumps" lines of Horizontal projectiles and chains write other fields). Each bounce ends in an explosion.
// - A bounce lands on an enemy that stands between 4 and 6 m from the ball, the enemy's own radius counted. Else it lands at a random spot 3.5 to 5.5 m
//   away, in any direction. So a ball 4 m from the dummy always comes back onto it, and a ball on the dummy never finds it.
// - With Retribution each bounce flies to the target instead (within 8 m).
// - An explosion hits the dummy when its centre is closer than its radius + the dummy's own radius.
// Random spots are read as chances: each bounce's chance is exact for a ball that starts on the dummy or inside the ring, and a fixed sum over distance and
// direction for one that starts elsewhere (a bounce after a miss, a split landing moved by a scatter line). Nothing is drawn.

const meters = (value) => value / 100;
/** The skill's distances (Splits 891918 / 149137, 100 units a metre) and the dummy's radius (config_npc 1021 / 1023, the field inferred). */
export const LANDING_RULES = Object.freeze({
  radiusMeters: meters(250), scalePercent: 133, projectileQuantityAreaPercent: 20,
  splitDistanceMeters: meters(400),
  ringMeters: Object.freeze([meters(400), meters(600)]), missMeters: Object.freeze([meters(350), meters(550)]), targetedMeters: meters(800),
  dummyRadiusMeters: meters(40), baseJumps: 1
});

const EPS = 1e-9, DISTANCE_NODES = 48, STEP_NODES = 12, EDGE_NODES = 16;
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const overlap = ([a, b], [c, d]) => Math.max(0, Math.min(b, d) - Math.max(a, c));

/**
 * An explosion's radius in metres: 2.5 m × (133% + what Projectile Quantity adds) × √Skill Area. The skill fires one ball whatever the Projectile Quantity;
 * each one widens the explosion instead, √(1 + 20% × quantity) − 1.
 * @param {number} areaFactor (1 + Σ increased Skill Area) × Π(1 + additional)
 */
export function explosionRadius(areaFactor = 1, projectileQuantity = 0, rules = LANDING_RULES) {
  const wider = Math.sqrt(Math.max(0, 1 + rules.projectileQuantityAreaPercent / 100 * (Number(projectileQuantity) || 0))) - 1;
  return rules.radiusMeters * Math.max(0, rules.scalePercent / 100 + wider) * Math.sqrt(Math.max(0, areaFactor));
}

// The share of a full turn that leaves a ball `start` m from the dummy, `hop` m further on, within `reach` m of it.
function turnShareWithin(start, hop, reach) {
  if (reach >= start + hop) return 1;
  if (reach < Math.abs(start - hop)) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (start * start + hop * hop - reach * reach) / (2 * start * hop)))) / Math.PI;
}

/**
 * The chance that each bounce of one ball lands on the dummy, bounce 1 first.
 * @param {number} start how far from the dummy the ball stands (0: on it)
 * @param {number[]} radii the explosion radius of each bounce
 * @param {{ targeted?: boolean }} [options] Retribution: each bounce flies to the target
 */
export function bounceChances(start, radii, { targeted = false } = {}, rules = LANDING_RULES) {
  const chances = radii.map(() => 0), body = rules.dummyRadiusMeters, [near, far] = rules.missMeters;
  const ring = [rules.ringMeters[0] - body, rules.ringMeters[1] + body], inRing = (distance) => distance >= ring[0] - EPS && distance <= ring[1] + EPS;
  const walk = (distance, index, mass) => {
    if (index >= radii.length || mass <= 1e-12) return;
    if (targeted ? distance <= rules.targetedMeters + body + EPS : inRing(distance)) { chances[index] += mass; walk(0, index + 1, mass); return; }
    if (targeted) { if (distance <= radii[index] + body + EPS) chances[index] += mass; walk(distance, index + 1, mass); return; }
    const reach = radii[index] + body, last = index === radii.length - 1;
    if (distance <= EPS) {
      // From the dummy the ball's next distance is the hop itself, evenly between 3.5 and 5.5 m.
      chances[index] += mass * clamp01((reach - near) / (far - near));
      if (last) return;
      walk((ring[0] + ring[1]) / 2, index + 1, mass * overlap([near, far], ring) / (far - near));
      for (const [from, to] of [[near, Math.min(far, ring[0])], [Math.max(near, ring[1]), far]]) {
        if (!(to - from > EPS)) continue;
        for (let node = 0; node < EDGE_NODES; node += 1) walk(from + (node + 0.5) * (to - from) / EDGE_NODES, index + 1, mass * (to - from) / (far - near) / EDGE_NODES);
      }
      return;
    }
    for (let node = 0; node < DISTANCE_NODES; node += 1) chances[index] += mass / DISTANCE_NODES * turnShareWithin(distance, near + (node + 0.5) * (far - near) / DISTANCE_NODES, reach);
    if (last) return;
    let returns = 0;
    for (let node = 0; node < STEP_NODES; node += 1) {
      const hop = near + (node + 0.5) * (far - near) / STEP_NODES, part = mass / STEP_NODES;
      returns += part * Math.max(0, turnShareWithin(distance, hop, ring[1]) - turnShareWithin(distance, hop, ring[0]));
      for (let turn = 0; turn < STEP_NODES; turn += 1) {
        const next = Math.sqrt(Math.max(0, distance * distance + hop * hop - 2 * distance * hop * Math.cos((turn + 0.5) * Math.PI / STEP_NODES)));
        if (!inRing(next)) walk(next, index + 1, part / STEP_NODES);
      }
    }
    walk((ring[0] + ring[1]) / 2, index + 1, returns);
  };
  walk(Math.max(0, start), 0, 1);
  return chances.map((chance) => clamp01(chance));
}

/** Each number of split balls a cast can have, with its share of the casts: the sure Splits + every chance that comes up, at most `cap`. */
export function splitOutcomes({ splits = 0, chances = [], cap = Infinity } = {}) {
  let outcomes = [{ splits, share: 1 }];
  for (const { percent, splits: more } of chances) {
    const chance = clamp01((Number(percent) || 0) / 100);
    outcomes = outcomes.flatMap((item) => [{ splits: item.splits, share: item.share * (1 - chance) }, { splits: item.splits + more, share: item.share * chance }]).filter((item) => item.share > 0);
  }
  const balls = new Map();
  for (const item of outcomes) { const count = Math.max(0, Math.min(cap, Math.floor(item.splits + EPS))); balls.set(count, (balls.get(count) || 0) + item.share); }
  return [...balls].map(([splits, share]) => ({ splits, share })).sort((left, right) => left.splits - right.splits);
}

/**
 * The Skill Area states of a cast: every on / off combination of the parts held for a share of the time (read as independent), each with its own area and
 * Projectile Quantity. A landing's chance is not linear in the area, so an averaged area would give another count.
 * @param {{ increasedPercent?: number, additionalFactor?: number, partTime?: { percent: number, share: number, projectileQuantity?: number }[] }} area
 */
export function areaStates({ increasedPercent = 0, additionalFactor = 1, partTime = [] } = {}, projectileQuantity = 0) {
  let states = [{ share: 1, increasedPercent, projectileQuantity }];
  for (const part of partTime) {
    const share = clamp01(Number(part.share) || 0);
    states = states.flatMap((state) => [{ ...state, share: state.share * (1 - share) }, { share: state.share * share, increasedPercent: state.increasedPercent + (Number(part.percent) || 0), projectileQuantity: state.projectileQuantity + (Number(part.projectileQuantity) || 0) }]).filter((state) => state.share > 0);
  }
  return states.map((state) => ({ share: state.share, projectileQuantity: state.projectileQuantity, areaFactor: Math.max(0, 1 + state.increasedPercent / 100) * additionalFactor }));
}

/**
 * The landings of one cast on the dummy, the ball aimed at it.
 * @param {object} p
 * @param {number} [p.splits] sure Splits; `splitChances` [{ percent, splits }] the Splits a cast gains by chance; `cap` the skill's Max Split Quantity
 * @param {number} [p.jumps] bounces a ball makes
 * @param {boolean} [p.targeted] Retribution: the bounces fly to the target
 * @param {number} [p.splitDistanceMeters] how far from the main landing a split ball lands
 * @param {object} [p.area] the Skill Area (areaStates); `projectileQuantity` the added Projectile Quantity
 * @param {number} [p.perJumpAreaPercent] additional Skill Area, and `perJumpDamagePercent` additional damage, for each bounce the ball has made
 * @returns {{ groups: { key: string, jump: number, count: number, damagePercent: number }[], count: number, weighted: number, states: object[], outcomes: object[] }}
 *   `groups`: the main landing, the split balls' first landing and each bounce, their expected count a cast; `weighted` the landings × their damage
 */
export function thunderboltLandings({ splits = 0, splitChances = [], cap = Infinity, jumps = LANDING_RULES.baseJumps, targeted = false, splitDistanceMeters = LANDING_RULES.splitDistanceMeters, area = {}, projectileQuantity = 0, perJumpAreaPercent = 0, perJumpDamagePercent = 0 } = {}, rules = LANDING_RULES) {
  const outcomes = splitOutcomes({ splits, chances: splitChances, cap }), bounces = Math.max(0, Math.floor(jumps + EPS)), body = rules.dummyRadiusMeters;
  const damageOf = (jump) => perJumpDamagePercent * jump;
  const states = areaStates(area, projectileQuantity).map((state) => {
    const radius = explosionRadius(state.areaFactor, state.projectileQuantity, rules);
    const radii = Array.from({ length: bounces }, (_, index) => explosionRadius(state.areaFactor * Math.max(0, 1 + perJumpAreaPercent / 100 * (index + 1)), state.projectileQuantity, rules));
    const reaches = splitDistanceMeters <= radius + body + EPS ? 1 : 0;
    const own = bounceChances(0, radii, { targeted }, rules), split = bounceChances(splitDistanceMeters, radii, { targeted }, rules);
    const counts = [1, 0, ...radii.map(() => 0)];
    for (const { splits: balls, share } of outcomes) {
      counts[1] += share * balls * reaches;
      radii.forEach((_, index) => { counts[index + 2] += share * (balls > 0 ? balls * split[index] : own[index]); });
    }
    return { ...state, radiusMeters: radius, counts };
  });
  const counts = Array.from({ length: bounces + 2 }, (_, index) => states.reduce((sum, state) => sum + state.share * state.counts[index], 0));
  const groups = counts.map((count, index) => ({ key: index === 0 ? "main" : index === 1 ? "split" : `bounce${index - 1}`, jump: Math.max(0, index - 1), count, damagePercent: damageOf(Math.max(0, index - 1)) }));
  const total = (list, weighted) => list.reduce((sum, count, index) => sum + count * (weighted ? 1 + damageOf(Math.max(0, index - 1)) / 100 : 1), 0);
  return { groups, count: total(counts, false), weighted: total(counts, true), outcomes, states: states.map(({ counts: own, ...state }) => ({ ...state, count: total(own, false), weighted: total(own, true) })) };
}

// ---------- the lines it reads ----------
const tidy = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const N = "([+-]?\\d+(?:\\.\\d+)?)";
/** The supports' clauses, by the field their record writes on this skill (one Split, 891918 or 149137, reads them). `kind` names each in `landingInput`. */
export const LANDING_CLAUSES = Object.freeze([
  { kind: "jumps", recipe: 591387712, pattern: new RegExp(`^${N} Jump\\(s\\) for the supported skill$`, "i") },
  { kind: "jumpArea", recipe: 241706592, pattern: new RegExp(`^${N}% additional Skill Area for every time the supported skill Jumps$`, "i") },
  { kind: "jumpDamage", recipe: 961821312, pattern: new RegExp(`^${N}% additional damage for every time the supported skill Jumps$`, "i") },
  { kind: "jumpSpeed", recipe: 273598432, pattern: new RegExp(`^${N}% additional Projectile Speed for every time the supported skill Jumps$`, "i") },
  { kind: "targeted", recipe: 440839872, pattern: /^After the supported skill's Projectiles land, they target an enemy with the highest rarity within 8 ?m and Jump at the target(?:\. Projectiles Jump on the spot after the target is defeated)?\.?$/i },
  { kind: "splitChance", recipe: 425519584, pattern: new RegExp(`^When casting the supported skill, ${N}% chance to ${N} Split Quantity for that cast$`, "i") }
].map(Object.freeze));
/** One of those clauses as { kind, value, recipe }, or null. A `splitChance` has `percent` and `splits` for its value. */
export function landingClause(text) {
  const clean = tidy(text).replace(/([+-]?\d) %/g, "$1%");
  for (const { kind, recipe, pattern } of LANDING_CLAUSES) {
    const match = clean.match(pattern);
    if (match) return kind === "splitChance" ? { kind, recipe, percent: Number(match[1]), splits: Number(match[2]) } : { kind, recipe, ...(match[1] !== undefined ? { value: Number(match[1]) } : {}) };
  }
  return null;
}
// "Parabolic Projectiles' landing points are more scattered / focused after splitting": field 2006122, ± 1 m on every Parabolic skill (records 1602, 373272).
const SCATTER_LINE = /^Parabolic Projectiles' landing points are more (scattered|focused) after splitting\.?$/i;
/** How far each such line moves a split ball's landing, in metres (+1 scattered, −1 focused), or 0. */
export const scatterMeters = (text) => { const match = tidy(text).match(SCATTER_LINE); return match ? (/scattered/i.test(match[1]) ? 1 : -1) : 0; };

/**
 * What thunderboltLandings takes on one setup, with where each part comes from.
 * @param {object} p `rule` the profile's landings ({ maxSplits }); `buildSplits` the build's Split Quantity (buildSplitQuantity: { total, sources });
 *   `clauses` the setup's resolved support clauses; `modifierTexts` the build's lines; `area` the Skill Area pool; `projectileQuantity` the added quantity
 */
export function landingInput({ rule, buildSplits, clauses = [], modifierTexts = [], area = null, projectileQuantity = 0 }) {
  const read = clauses.flatMap((clause) => { const own = landingClause(clause.text); return own ? [{ ...own, source: clause.source ?? `Support: ${clause.support}`, text: tidy(clause.text) }] : []; });
  const of = (kind) => read.filter((item) => item.kind === kind), sum = (kind) => of(kind).reduce((total, item) => total + item.value, 0);
  const scatter = modifierTexts.flatMap((line) => { const value = scatterMeters(line?.text) * (line?.multiplier ?? 1); return value ? [{ source: line.source, text: tidy(line.text), value }] : []; });
  return {
    splits: buildSplits?.total || 0, splitChances: of("splitChance").map(({ percent, splits, source }) => ({ percent, splits, source })), cap: rule?.maxSplits ?? Infinity,
    jumps: LANDING_RULES.baseJumps + sum("jumps"), targeted: of("targeted").length > 0,
    splitDistanceMeters: Math.max(0, LANDING_RULES.splitDistanceMeters + scatter.reduce((total, item) => total + item.value, 0)),
    area: { increasedPercent: area?.increasedPercent || 0, additionalFactor: area?.additionalFactor ?? 1, partTime: area?.partTime || [] },
    projectileQuantity, perJumpAreaPercent: sum("jumpArea"), perJumpDamagePercent: sum("jumpDamage"),
    sources: [...(buildSplits?.sources || []).map((item) => ({ kind: "splits", ...item })), ...read, ...scatter.map((item) => ({ kind: "scatter", ...item }))]
  };
}
/** Whether a change to a hit's landing input moves its damage: the badges of the lines it reads. */
export const landingsMove = (input, change) => Math.abs(thunderboltLandings({ ...input, ...change }).weighted / thunderboltLandings(input).weighted - 1) > 1e-9;

/**
 * The part-time Skill Area with a schedule of its own (the follower's buffs), each as what the landings are worth while it is up against while it is not:
 * [{ source, percent, schedule }]. The others stay at their share.
 */
export function landingPartTimes(input) {
  return input.area.partTime.flatMap((part) => {
    if (!part.schedule) return [];
    const at = (share) => thunderboltLandings({ ...input, area: { ...input.area, partTime: input.area.partTime.map((item) => (item === part ? { ...item, share } : item)) } }).weighted;
    const percent = (at(1) / at(0) - 1) * 100;
    return Math.abs(percent) > 1e-9 ? [{ source: part.source, percent, schedule: part.schedule }] : [];
  });
}

// What the landings would read without one clause of the setup's supports, or null for a clause they do not read.
function withoutClause(input, clause) {
  const text = tidy(clause.text);
  switch (clause.family === "landing" ? clause.kind : null) {
    case "jumps": return { jumps: input.jumps - clause.value };
    case "jumpArea": return { perJumpAreaPercent: input.perJumpAreaPercent - clause.value };
    case "jumpDamage": return { perJumpDamagePercent: input.perJumpDamagePercent - clause.value };
    case "targeted": return { targeted: false };
    case "splitChance": return { splitChances: input.splitChances.filter((item) => item.percent !== clause.percent || item.splits !== clause.splits) };
    default: break;
  }
  if (clause.family === "projectileQuantity") return { projectileQuantity: input.projectileQuantity - (Number(clause.value) || 0) };
  const area = text.match(/^([+-]?\d+(?:\.\d+)?)% (additional )?Skill Area for the supported skill$/i);
  if (!area) return null;
  return { area: area[2] ? { ...input.area, additionalFactor: input.area.additionalFactor / (1 + Number(area[1]) / 100) } : { ...input.area, increasedPercent: input.area.increasedPercent - Number(area[1]) } };
}
/** The badges of the supports' clauses a skill's landings read, once its hit is known: read where taking the clause out moves the damage. */
export function settleLandingBadges(hits = [], setups = []) {
  for (const hit of hits) {
    if (!hit?.landings || !hit.modeled) continue;
    const { input } = hit.landings, count = Math.round(hit.landings.count * 100) / 100;
    for (const clause of setups.find((setup) => setup.setupKey === hit.setupKey)?.supportEffects?.clauses || []) {
      const own = clause.family === "landing", without = withoutClause(input, clause);
      if (!without || (own && clause.status !== "Provisional")) continue;
      const record = own ? `game record ${clause.recipe}; ` : "";
      if (landingsMove(input, without)) Object.assign(clause, { status: own ? "Provisional" : "In calc", damage: true, consumers: ["skill-hit"], reason: `read on the skill's landings: ${count} explosions of a cast reach the dummy (${record}open question thunderbolt-overload-landings)` });
      else Object.assign(clause, { status: "No DPS effect", consumers: [], reason: `${count} explosions of a cast reach the dummy with or without it${own ? ` (game record ${clause.recipe})` : ""}` });
    }
  }
}
