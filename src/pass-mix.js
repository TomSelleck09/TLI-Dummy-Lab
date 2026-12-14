// One timed part for a damage source read from several planner passes: the same build in different states that take turns on the dummy
// (standing still or in a Mobility press, src/standing-still-break.js; each turn of a rotating support grant, src/rotating-supports.js).
// Pure. The ledgers hold the base state's value; `ratio` is a state's value ÷ the base's, and a part's factor at a state is that ratio:
// (1 + p × L(state)) ÷ (1 + p × L(base)) (src/timed-effects.js partFactorAt), with the levels between 0 (the lowest state) and 1 (the highest).

const EPS = 1e-9;
const LOWEST = 1e-6;
const clamp = (ratio) => Math.max(LOWEST, Number.isFinite(ratio) ? ratio : 1);

/**
 * The scale of a part over its states' ratios (the base state's 1 included): { percent, level(ratio), base }, or null when they are all equal.
 * @param {number[]} ratios every state's value ÷ the base state's
 */
export function passScale(ratios) {
  const values = [1, ...ratios.map(clamp)];
  const high = Math.max(...values), low = Math.min(...values);
  if (!(low < high - EPS)) return null;
  const p = high / low - 1;
  const level = (ratio) => ratio === high ? 1 : (clamp(ratio) / high * (1 + p) - 1) / p;
  return { percent: p * 100, level, base: level(1) };
}

/** A part over piecewise-constant states: `points` [[seconds, level], …], the ledger at the base state's level. */
export function passPart(key, scale, points, extra = {}) {
  return { type: null, reach: "all", percent: scale.percent, keys: [key], target: "self", schedule: { kind: "steps", points, sustained: scale.base }, ...extra };
}
