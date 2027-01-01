// The follower's own Spell Burst, and Mystic Spread, which counts it (2026-12-30; research/follower-mystic-spread-2026-12-30.md §2). Pure: it reads the
// cadence entries (src/follower-model.js followerCadence) and the casts of its ring (followerRingTimeline).
//
// Spell Burst: the follower's entity holds a Spell Burst component of its own (client 0x141ec4fb0), full at engagement; none of your Max Spell Burst or
// Charge Speed reaches it (its creation, 0x141fa58b0, reads neither). Max Spell Burst is 0 + the "+N Max Spell Burst" affixes of all its skills (records
// 916010005, 916010025: written on the follower, no tag); nothing raises its Charge Speed, so a full charge takes 2 s. Only a cast that finds it full
// activates and empties it (the player's rule, the same component), then casts the skill Max Spell Burst more times, 0.15 s apart, no ring time. Which
// skills: a Spell with no cooldown that is not a Sentry, Channeled or Focus Skill, and no "cannot trigger Spell Burst" affix on it.
//
// Mystic Spread (Origin Tartarus: Arcane Circle, record 5964637): a cast gives you 1 stack (row 2); an activation of any of its skills one roll at 50% ×
// the Spell Burst stacks consumed for 1 more while you stand in the area (row 1: buff 12000 on you); Transmutation: Spell Expansion a second roll at 30%
// each (916010037). Buff 12001: each stack its own 8 s, up to 4 (+ "+N Max Mystic Spread"), the oldest replaced at the cap. The damage is one write on the
// area buff 12000 (10541677: attr 5719 on Spell = GetBuffStack(12001) × 14), so the stacks add and count only inside the area, which stands 6 s from
// 0.3 s after the cast (Split 950669; that it follows the follower, and so holds you, is inferred). Open question follower-mystic-spread.

export const FOLLOWER_SPELL_BURST = Object.freeze({ chargeSeconds: 2, component: 0x4b, maxRecords: [916010005, 916010025] });
export const MYSTIC_SPREAD = Object.freeze({ skill: "Origin Tartarus: Arcane Circle", buff: 12001, areaBuff: 12000, gainRecord: 5964637, damageRecord: 10541677, expansionRecord: 916010037, seconds: 8, cap: 4, perStackPercent: 14, areaSeconds: 6, areaDelaySeconds: 0.3 });

export const MAX_SPELL_BURST_LINE = /^\+(\d+) Max Spell Burst$/i;
export const SPELL_EXPANSION_LINE = /^\+(\d+(?:\.\d+)?)% chance to gain 1 additional stack of Mystic Spread for each stack of Spell Burst consumed$/i;
const CANNOT_BURST = /\bcannot trigger Spell Burst\b/i;
// Where in its use a cast happens: at the end of the action's precast, 0.2 s of the casting action's 0.8 s (0.2 + 0.13 + 0.47, the most common row of the
// follower's Spell Splits); an instant skill's at its press. It matters here because an area ends a moment before the next cast renews it.
const CAST_POINT_SHARE = 0.25;
export const castPointOf = (cast, entry) => cast.press + (entry?.instant ? 0 : CAST_POINT_SHARE * (cast.fire - cast.press));
const EPS = 1e-9;
const linesOf = (entry) => (entry?.skill?.affixLines || []).map((text) => String(text || "").replace(/\s+/g, " ").trim());
const sumLines = (entry, pattern) => linesOf(entry).reduce((sum, text) => sum + (Number(text.match(pattern)?.[1]) || 0), 0);

/** Whether the follower's Spell Burst can start from this skill's casts. */
export function canSpellBurst(entry) {
  const tags = entry?.skill?.tags || [];
  return tags.includes("Spell") && !["Sentry", "Channeled", "Focus"].some((tag) => tags.includes(tag)) && !(entry.cooldownSeconds > 0) && !linesOf(entry).some((text) => CANNOT_BURST.test(text));
}

/**
 * The follower's Spell Burst on its ring: { max, eligible (the skills whose casts can activate it), activations: [{ index, at }], perSecond: activations
 * a second per entry (over `from`–`to`), reason (why there are none) }.
 * @param {object[]} entries cadence entries, in ring order
 * @param {{ index: number, press: number, fire: number }[]} timeline followerRingTimeline(entries)
 */
export function followerSpellBurst(entries, timeline, { from = 100, to = 700 } = {}) {
  const max = entries.reduce((sum, entry) => sum + sumLines(entry, MAX_SPELL_BURST_LINE), 0);
  const eligible = entries.map(canSpellBurst), names = entries.filter((_, index) => eligible[index]).map((entry) => entry.name);
  const none = (reason) => ({ max, eligible: names, activations: [], perSecond: entries.map(() => 0), reason });
  if (!(max > 0)) return none("its Max Spell Burst is 0 (no \"+N Max Spell Burst\" affix on its skills)");
  if (!names.length) return none("none of its skills can Spell Burst: that takes a Spell with no cooldown that is not a Sentry Skill");
  const activations = [];
  let full = 0;
  for (const cast of timeline) {
    const at = castPointOf(cast, entries[cast.index]);
    if (!eligible[cast.index] || at < full - EPS) continue;
    activations.push({ index: cast.index, at });
    full = at + FOLLOWER_SPELL_BURST.chargeSeconds;
  }
  if (!activations.length) return none(`the follower never casts ${names.join(" or ")}`);
  // The long-run rate: the activations' own spacing, shared by the skills that start them.
  const steady = activations.filter((item) => item.at >= from && item.at < to), rate = steady.length > 1 ? (steady.length - 1) / (steady.at(-1).at - steady[0].at) : 0;
  const perSecond = entries.map((_, index) => rate ? rate * steady.filter((item) => item.index === index).length / steady.length : 0);
  return { max, eligible: names, activations, perSecond, reason: null };
}

// How many of independent rolls (each stack's chance) landed: [share, count].
function countSpread(chances) {
  const sure = chances.filter((chance) => chance >= 1 - EPS).length, open = chances.filter((chance) => chance > EPS && chance < 1 - EPS);
  let spread = [1];
  for (const chance of open) { const next = new Array(spread.length + 1).fill(0); spread.forEach((share, count) => { next[count] += share * (1 - chance); next[count + 1] += share * chance; }); spread = next; }
  return spread.map((share, count) => [share, sure + count]);
}
const cappedMean = (spread, cap) => spread.reduce((sum, [share, count]) => sum + share * Math.min(cap, count), 0);

/**
 * Mystic Spread on you over the fight: the stacks held and those that count (inside the area), from engagement.
 * { stacks, atCap (the share of the time at the cap), counted, areaShare, points: [[t, counted stacks]] up to `horizon`, castsPerSecond, activationsPerSecond, chance, expansionChance }
 * @param {object} p
 * @param {object[]} p.entries, p.timeline, p.burst (followerSpellBurst), p.index (Arcane Circle's place in the ring)
 * @param {number} p.chancePercent the roll per Spell Burst stack consumed ("There is a 50% chance …")
 */
export function mysticSpreadTimeline({ entries, timeline, burst, index, chancePercent = 50, seconds = MYSTIC_SPREAD.seconds, cap = MYSTIC_SPREAD.cap, from = 100, to = 700, horizon = 120 }) {
  const chance = Math.min(1, chancePercent / 100 * burst.max), expansionChance = Math.min(1, sumLines(entries[index], SPELL_EXPANSION_LINE) / 100 * burst.max);
  const casts = timeline.filter((cast) => cast.index === index).map((cast) => castPointOf(cast, entries[index]));
  const { areaSeconds, areaDelaySeconds } = MYSTIC_SPREAD;
  // A recast before the area ends keeps the buff on you: the spans joined.
  const areas = [];
  for (const cast of casts) { const start = cast + areaDelaySeconds, end = start + areaSeconds, last = areas.at(-1); if (last && start <= last[1] + EPS) last[1] = end; else areas.push([start, end]); }
  const inside = (list) => { let at = 0; return (time) => { while (at < list.length && list[at][1] <= time + EPS) at += 1; return at < list.length && list[at][0] <= time + EPS; }; };
  const areaAtGain = inside(areas), gained = burst.activations.filter((item) => areaAtGain(item.at));
  const gains = [...casts.map((at) => [at, [1]]), ...gained.map((item) => [item.at, [chance, expansionChance]])].sort((a, b) => a[0] - b[0]);
  const edges = [...new Set([0, from, to, ...gains.flatMap(([at]) => [at, at + seconds]), ...areas.flat()].map((at) => Math.round(at * 1e9) / 1e9))].filter((at) => at <= to).sort((a, b) => a - b);
  const areaAt = inside(areas), points = [];
  let first = 0, held = 0, counted = 0, area = 0, full = 0;
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const [start, end] = [edges[i], edges[i + 1]], middle = (start + end) / 2;
    while (first < gains.length && gains[first][0] + seconds <= middle) first += 1;
    const chances = [];
    for (let k = first; k < gains.length && gains[k][0] <= middle; k += 1) chances.push(...gains[k][1]);
    const spread = countSpread(chances), stacks = cappedMean(spread, cap), here = areaAt(middle) ? stacks : 0;
    if (start < horizon && (points.length ? points.at(-1)[1] : 0) !== here) points.push([start, here]);
    if (start >= from - EPS) { held += (end - start) * stacks; full += (end - start) * spread.reduce((sum, [share, count]) => sum + (count >= cap ? share : 0), 0); counted += (end - start) * here; area += areaAt(middle) ? end - start : 0; }
  }
  const span = to - from, rate = (list) => list.filter((at) => at >= from && at < to).length / span;
  return { stacks: held / span, atCap: full / span, counted: counted / span, areaShare: area / span, points, castsPerSecond: rate(casts), activationsPerSecond: rate(gained.map((item) => item.at)), chance, expansionChance };
}
