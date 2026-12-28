// Keep It Up (Ranger core; game record 159886464, buff 20350: its own layers, cap 9): a Critical Strike gives a stack for 4 s, at most one every
// 0.5 s; each stack is +7% additional damage on Critical Strikes and -25% Critical Strike Rating.
//
// After the 0.5 s the next stack still waits for a Critical Strike, and every stack held lowers their chance (2026-12-28,
// research/howling-gale-cast-speed-2026-12-28.md §2 C). So with C(s) crit events a second at s stacks, a stack comes every 0.5 s + 1 ÷ C(s) and
// the stacks settle where s = 4 s ÷ (0.5 s + 1 ÷ C(s)). A seeded simulation of the rule on a steady stream of hits (tests/keep-it-up-stacks.test.js)
// holds within half a stack of that and within 3% of its damage; a stream whose hits nearly all crit holds up to a stack more (4% more damage).

import { luckyCritChance } from "./lucky-damage.js";

const clampPercent = (value) => Math.max(0, Math.min(100, value));

/**
 * One source of crit events (a hit, or the Scorching Beam), its crit rating put back to no stacks.
 * @param {{ events: number, crit: object, appliedPercent?: number }} p `events` landing hit events a second; `crit` the hit's crit summary (its
 *   chancePercent the chance it takes); `appliedPercent` the rating percent the stacks already took on this pass.
 */
export function critEventSource({ events, crit, chancePercent = crit?.chancePercent, appliedPercent = 0 }) {
  const perIncrease = ((crit?.baseRating || 0) + (crit?.flatRating || 0)) / 100, increased = Number(crit?.increasedRatingPercent) || 0;
  const pool = perIncrease * (100 + increased);
  // Rating lost to each 1% of increased rating, the additional factors included.
  const perPercent = pool > 0 && Number.isFinite(crit?.rating) ? crit.rating / (100 + increased) : perIncrease * (crit?.additionalRatingFactor ?? 1);
  return { events: Number(events) || 0, rating: perPercent * (100 + increased + appliedPercent), perPercent, lucky: Boolean(crit?.luckyCrit || crit?.luckyCritCombat), fixed: Boolean(crit?.guaranteedCrit), chancePercent: clampPercent(Number(chancePercent) || 0), appliedPercent };
}

const plainChance = (source, lostPercent) => { const chance = clampPercent((source.rating - source.perPercent * lostPercent) / 100); return source.lucky ? luckyCritChance(chance, 2) : chance; };

/** The source's crit chance in percent with its rating lowered by `lostPercent`: its own chance (two hands, part-time lines) moved as the plain rating's is. */
export function critChanceAt(source, lostPercent) {
  if (source.fixed) return source.chancePercent;
  const own = plainChance(source, source.appliedPercent);
  return own > 0 ? clampPercent(source.chancePercent * plainChance(source, lostPercent) / own) : plainChance(source, lostPercent);
}

/** Crit events a second with `stacks` held. Sources without a rating (a plain rate) keep it. */
export const critEventsAt = (sources, lostPercent) => sources.reduce((total, source) => total + source.events * critChanceAt(source, lostPercent) / 100, 0);

/** Stacks gained a second at `stacks` held. */
export const keepItUpGains = ({ sources, everySeconds, penaltyPercent }, stacks) => { const crits = critEventsAt(sources, penaltyPercent * stacks); return crits > 0 ? 1 / (everySeconds + 1 / crits) : 0; };

/** The stacks the build settles at: s = duration × gains(s), at most `cap`. */
export function keepItUpStacks(rule) {
  let low = 0, high = rule.cap;
  if (!(keepItUpGains(rule, 0) > 0)) return 0;
  if (rule.seconds * keepItUpGains(rule, high) >= high) return high;
  for (let step = 0; step < 60; step++) { const middle = (low + high) / 2; if (rule.seconds * keepItUpGains(rule, middle) > middle) low = middle; else high = middle; }
  return (low + high) / 2;
}

/** The mean stacks over time from the first hit, none held: [[seconds, stacks], …] one a frame until they settle. */
export function keepItUpOpening(rule, firstHitSeconds = 0) {
  const settled = keepItUpStacks(rule), frames = Math.ceil(rule.seconds * 30), gains = [], points = [[0, 0]];
  let stacks = 0;
  for (let frame = 0; frame < 4 * frames; frame++) {
    const gained = keepItUpGains(rule, stacks) / 30;
    gains.push(gained);
    stacks = Math.max(0, Math.min(rule.cap, stacks + gained - (frame >= frames ? gains[frame - frames] : 0)));
    points.push([firstHitSeconds + (frame + 1) / 30, stacks]);
  }
  points.push([firstHitSeconds + (4 * frames + 1) / 30, settled]);
  return points;
}

/**
 * A hit's damage at `stacks` held, over its damage at the settled stacks: the crit chance back up, the "+X% additional damage on Critical Strikes" down.
 * @param {{ crit: object, source: object, bonusPercent: number, penaltyPercent: number, settled: number }} p `crit` the final hit's summary
 */
export function keepItUpDamageRatio({ crit, source, bonusPercent, penaltyPercent, settled }, stacks) {
  const factor = Number(crit?.factor) || 1, chance = clampPercent(crit?.chancePercent || 0) / 100;
  if (!(chance > 0)) return 1;
  const critical = 1 + (factor - 1) / chance, moved = critical * (1 + bonusPercent * stacks / 100) / (1 + bonusPercent * settled / 100);
  return (1 + critChanceAt(source, penaltyPercent * stacks) / 100 * (moved - 1)) / factor;
}
