// The rates a build's readers take, settled at its own final hits (user decision 2026-12-28; research/contradiction-check-2026-12-28.md, fault 2).
//
// The planner computes a build twice: a measuring pass finds its uses, hits, crits and trigger events a second (hitRateFacts), and the second pass gives
// every reader of them (stack buffs, uptimes, chances, press times, consumption, trigger intervals …) those rates. The measuring pass has none of the
// buffs those readers give, so where one feeds a use rate, a crit chance or a hit count, the second pass's own hits run at other rates than its readers
// took. So the finished pass is measured again, the same way, and the build runs again on that measurement until the rates it reads are the ones its
// hits make. A build whose rates already agree keeps its first second pass as it is.
//
// The tolerance is the measurement's own floor: the Life balance places each consume on whole 30 Hz frames (src/life-balance.js), so the use rate it feeds
// wanders by 1e-5 to 6e-4 relative (10 T Frost Spike, 4 T Berserking).
export const RATE_SETTLE_TOLERANCE = 1e-3;
export const RATE_SETTLE_MAX_PASSES = 8;

// What a measurement holds beside rates: figures and texts no reader takes a rate from, and the values the next pass pairs with the rates (fed back, not
// compared): the Rage cycle's crit share (Burst's rate, which reads it, is compared) and the Attack Speed it was measured at, Keep It Up's sources (its stacks are compared).
const NOT_A_RATE = /\.press\.(?:dps|model)$|^\.facts\.keepItUp\.sources|^\.facts\.rehan\.(?:attackCritUses|burstCritChance|attackIncreasedPercent|rageAttackSpeedPercent|selfDamageTaken\.parts|(?:attackStreams|spellBurst\.streams)\[\d+\]\.(?:crit|firstSeconds|landings\[\d+\]\.(?:crit|share)))|^\.facts\.numbedEffect(?:Percent|Buffs)$|^\.facts\.standStill\.handShare$/;
// The Numbed store takes a stack per 1% or more of the dummy's Max Life (src/numbed-stacks.js), so its Lightning damage a second counts from there.
const FLOORS = [[/^\.facts\.numbedLightning/, 2e12]];
// The Elemental damage Mercury Baptism records: only which types there are and their order are read.
const ORDER_ONLY = /^\.facts\.rosa\.elementalByType$/;
const orderOf = (values = {}) => Object.keys(values).filter((key) => values[key] > 0).sort((a, b) => values[b] - values[a]);
const floorOf = (path) => FLOORS.find(([pattern]) => pattern.test(path))?.[1] ?? 1;

/**
 * The largest change between the rates a pass read and the ones its own hits make: relative, from 1 a second up (absolute below), 1 where a flag, a tag list
 * or a rate that was not there differs. { change, path }.
 */
export function rateChange(read, measured) {
  const largest = { change: 0, path: null };
  const note = (change, path) => { if (change > largest.change) { largest.change = change; largest.path = path; } };
  const number = (value) => (value === undefined ? 0 : value);
  const walk = (a, b, path) => {
    if (a === b || NOT_A_RATE.test(path)) return;
    if (a instanceof Map || b instanceof Map) {
      for (const key of new Set([...(a?.keys?.() ?? []), ...(b?.keys?.() ?? [])])) walk(a?.get?.(key), b?.get?.(key), `${path}<${String(key)}>`);
      return;
    }
    if (typeof a === "number" || typeof b === "number") {
      const x = number(a), y = number(b);
      if (typeof x !== "number" || typeof y !== "number") return note(1, path); // (null: not measured, or never)
      if (x === y || (Number.isNaN(x) && Number.isNaN(y))) return;
      const change = Math.abs(x - y) / Math.max(floorOf(path), Math.abs(x), Math.abs(y));
      return note(Number.isNaN(change) ? 1 : change, path);
    }
    if (Array.isArray(a) || Array.isArray(b)) {
      const x = a ?? [], y = b ?? [];
      if ([...x, ...y].every((item) => typeof item === "string")) { if (x.length !== y.length || x.some((item) => !y.includes(item))) note(1, path); return; }
      for (let index = 0; index < Math.max(x.length, y.length); index += 1) walk(x[index], y[index], `${path}[${index}]`);
      return;
    }
    if (ORDER_ONLY.test(path)) { if (orderOf(a).join() !== orderOf(b).join()) note(1, path); return; }
    if ((a && typeof a === "object") || (b && typeof b === "object")) {
      for (const key of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) walk(a?.[key], b?.[key], `${path}.${key}`);
      return;
    }
    if (typeof a === "boolean" || typeof b === "boolean") { if (Boolean(a) !== Boolean(b)) note(1, path); }
  };
  walk(read, measured, "");
  return largest;
}

// The mean of the measurements a build goes round in: each number its average (a rate that is not there 0), a flag, a tag or a list entry held where any of
// them holds it, a text the first's.
function meanOf(values) {
  const present = values.filter((value) => value !== undefined && value !== null);
  if (!present.length) return values[0];
  if (present.length === 1 && values.length === 1) return present[0];
  const first = present[0];
  if (present.every((value) => value === first) && present.length === values.length) return first;
  if (present.some((value) => typeof value === "number")) { const numbers = values.map((value) => (typeof value === "number" ? value : 0)); return numbers.every(Number.isFinite) ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : first; }
  if (typeof first === "boolean") return present.some(Boolean);
  if (first instanceof Map) return new Map([...new Set(present.flatMap((value) => [...value.keys()]))].map((key) => [key, meanOf(values.map((value) => value?.get?.(key)))]));
  if (first instanceof Set) return new Set(present.flatMap((value) => [...value]));
  if (Array.isArray(first)) {
    if (present.flat().every((item) => typeof item === "string")) return [...new Set(present.flat())];
    return Array.from({ length: Math.max(...present.map((value) => value.length)) }, (_, index) => meanOf(present.map((value) => value[index]).filter((value) => value !== undefined)));
  }
  if (typeof first === "object") {
    const mean = Object.fromEntries([...new Set(present.flatMap((value) => Object.keys(value)))].map((key) => [key, meanOf(values.map((value) => value?.[key]))]));
    // (A value kept off the enumerable ones, the Demolisher walk's feedback, is the first's.)
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(first))) if (!descriptor.enumerable) Object.defineProperty(mean, key, descriptor);
    return mean;
  }
  return first;
}
export const meanRates = (measurements) => ({ facts: meanOf(measurements.map((item) => item.facts)), rates: meanOf(measurements.map((item) => item.rates)) });

/**
 * Run a build's second pass until the rates it reads are the ones its own hits make. `first`: the measuring pass's { facts, rates }; `run(given)` the second
 * pass on such a measurement: { result, measured }, `measured` its own.
 * - The first pass that agrees stands (within RATE_SETTLE_TOLERANCE): a build whose rates never moved runs once.
 * - A build that goes round (a buff its own rate turns on and off again: pass n measures the rates pass n - k read) has no such pass. In game it changes
 *   between those states as time goes on, so its readers see the average rate: one last pass on the mean of the round's rates, where a stack count reads
 *   the average and a threshold is held or not by it. The mean is the same wherever the round is entered or left, so the number of passes changes nothing.
 * - One that neither agrees nor repeats within RATE_SETTLE_MAX_PASSES takes the mean of its last two the same way.
 * @returns {{ result, passes, settled, changes: number[], last: string|null, round?: number }}
 */
export function settleRates(first, run, { tolerance = RATE_SETTLE_TOLERANCE, maxPasses = RATE_SETTLE_MAX_PASSES } = {}) {
  const readBy = [], changes = [];
  let given = first, last = null;
  for (let passes = 1; ; passes += 1) {
    const { result, measured } = run(given);
    const { change, path } = rateChange(given, measured);
    readBy.push(given); changes.push(change); last = path;
    if (change <= tolerance) return { result, passes, settled: true, changes, last };
    const next = { facts: { ...given.facts, ...measured.facts }, rates: measured.rates };
    // (The measuring pass is no state of the build: a round starts at the second pass's own rates.)
    const back = readBy.findIndex((read, index) => index > 0 && index < readBy.length - 1 && rateChange(read, next).change <= tolerance);
    if (back > 0 || passes >= maxPasses) {
      const round = back > 0 ? readBy.slice(back) : [given, next];
      const mean = { facts: { ...given.facts, ...meanRates(round).facts }, rates: meanRates(round).rates };
      return { result: run(mean).result, passes: passes + 1, settled: false, changes, last, ...(back > 0 ? { round: round.length } : {}) };
    }
    given = next;
  }
}
