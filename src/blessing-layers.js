// How the stacks of a buff run out: the two refresh rules the planner's buffs use (config_char_buff's refresh rule, the number after the stack
// mode, config +0x2c; SS14 client, research/blessing-refresh-recheck-2026-12-13.md).
//
// Rule 1, refresh-all: a gain sets every stack held to the new stack's full duration (the add queues "key -> new time", the buff handler's
// per-tick update applies it to every instance and layer before it counts them down: 0x141d01450 / 0x141d2bac0 / 0x141d29a70, proven). So the stacks
// build up to the max, stay there while every gap between gains is shorter than the duration D, and are all lost together when one is not (a gap of
// exactly D is too late). The three Blessings (Tenacity 340, Agility 320, Focus 380) carry it, as the game manual says (1002010120, 1002010220,
// 1002010320). This replaces the 2026-11-04 reading "each layer its own timer" (research/oq-blessing-refresh-2026-11-04.md), which followed the add
// and missed the refresh it queues.
//
// Rule 1 too, read the same way (the same note §6.3): Laceration 35116, Gash 35112, Thornfield: Sacrifice 11762, Ice Cage 100020, Cage 35081, Feline
// Stimulant 11360, Stalker 82151, Fortitude 3481 and the rest of scripts/buff-header-census.mjs HOLDERS marked "shared".
//
// Rule 0, own timers: each stack runs out on its own, held = min(max, gains in the last D s) (Mechanical Parts 81842, Pure Heart 11290, Berserking
// Blade's 10060, God's Boon's 82113 / 82114, Numbed 170, Wilt 150).
//
// Pure functions. Refresh-all: the state { stacks, until } gain by gain (refreshGain, refreshHeld, refreshConsume; a whole list: refreshTimeline), the steady stacks of timed gain
// streams merged (refreshLayerPattern, refreshLayerStats) and of gains by chance (chanceRefreshStats on timed tries, randomRefreshStats at a rate, mergedRefreshStats
// for several sources).
// Own timers: periodicLayerStats, periodicLayerMean, layerStacksAt, poissonLayerMean. And the duration a "+X% [<Blessing>] Blessing Duration" line gives.

const EPS = 1e-9;
const FRAMES_PER_SECOND = 30;
export const BASE_BLESSING_SECONDS = 10;
/** What one stack of each Blessing gives its holder, before any Effect. */
export const blessingBaseEffects = Object.freeze({
  Tenacity: Object.freeze({ additionalDamagePerStack: 0, attackAndCastSpeedPerStack: 0 }),
  Focus: Object.freeze({ additionalDamagePerStack: 5, attackAndCastSpeedPerStack: 0 }),
  Agility: Object.freeze({ additionalDamagePerStack: 2, attackAndCastSpeedPerStack: 4 })
});
/** Commander's Gambit: your Minions gain every Blessing you gain (game affix 9552293). */
export const GAMBIT_SHARE = /^When gaining any Blessing, Minions within (\d+) ?m also gain it$/i;

/** A Blessing's duration: 10 s × (1 + Σ "+X% Blessing Duration" + Σ "+X% <name> Blessing Duration"), from modifier lines { text, multiplier }. */
export function blessingDurationSeconds(lines = [], name) {
  const pattern = new RegExp(`^\\+(\\d+(?:\\.\\d+)?)% (?:${name} )?Blessing Duration$`, "i");
  const bonus = lines.reduce((sum, line) => { const match = String(line?.text ?? "").match(pattern); return match ? sum + Number(match[1]) * (line.multiplier ?? 1) : sum; }, 0);
  return BASE_BLESSING_SECONDS * (1 + bonus / 100);
}

// ---------------------------------------------------------------- rule 1: refresh-all

/** The stacks a refresh-all state { stacks, until } holds at t: all of them until `until`, none from it on. */
export const refreshHeld = (state, t) => (state && t < state.until - EPS ? state.stacks : 0);

/** One gain at t: the stacks still held plus the new ones, up to the max, all lasting `durationSeconds` from t. (Times in any one unit.) */
export const refreshGain = (state, t, { stacks = 1, durationSeconds, maxStacks = Infinity }) => ({ stacks: Math.min(maxStacks, refreshHeld(state, t) + stacks), until: t + durationSeconds });

/** A consumption at t: `stacks` of them go (default all); the rest keep their time. */
export const refreshConsume = (state, t, stacks = Infinity) => ({ stacks: Math.max(0, refreshHeld(state, t) - stacks), until: state?.until ?? t });

/**
 * The stacks of a refresh-all buff over a list of gain times (ascending), walked gain by gain: `stacksAt(t)`, and `ends` the moments all its stacks run out.
 */
export function refreshTimeline(times, { durationSeconds, maxStacks, stacks = 1 }) {
  const states = [], ends = [];
  for (const t of times) {
    const last = states[states.length - 1]?.state ?? null;
    if (last && !(t < last.until - EPS)) ends.push(last.until);
    states.push({ t, state: refreshGain(last, t, { stacks, durationSeconds, maxStacks }) });
  }
  if (states.length) ends.push(states[states.length - 1].state.until);
  const stacksAt = (t) => {
    let low = 0, high = states.length;
    while (low < high) { const mid = (low + high) >> 1; if (states[mid].t <= t + EPS) low = mid + 1; else high = mid; }
    return low ? refreshHeld(states[low - 1].state, t) : 0;
  };
  return { stacksAt, ends };
}

/** Whether gains every `intervalSeconds` renew a refresh-all buff before it runs out (a gap of exactly D does not). */
export const refreshRenews = (intervalSeconds, durationSeconds) => intervalSeconds > 0 && intervalSeconds < durationSeconds - EPS;

/** The longest gap between gains that still renews a buff of `durationSeconds` on the game's 30 Hz frames: one frame short of it. */
export const longestRefreshGap = (durationSeconds) => Math.max(1, Math.ceil(durationSeconds * FRAMES_PER_SECOND - EPS) - 1) / FRAMES_PER_SECOND;

/**
 * The steady pattern of timed gain streams { intervalSeconds, phaseSeconds = 0, stacks = 1 } merged (each gain renews what every stream gave), the
 * streams having run forever. With every gap shorter than D the max is held. Otherwise every stack goes D after the last gain before each longer
 * gap and the count restarts. `maxStacks` finite.
 * @returns {{ holds: boolean, periodSeconds: number, segments: { from: number, to: number, stacks: number }[], stateAt: (t: number) => { stacks: number, secondsLeft: number } }}
 *   `segments` over one period from the first gain after a longer gap; `stateAt(t)` the stacks at t and the time they have left
 */
export function refreshLayerPattern(streams, durationSeconds, maxStacks) {
  // Intervals to 1e-6 s, as their common period, so a measured rate's interval never lands a gain twice at the end of the period.
  const live = streams.filter((stream) => stream.intervalSeconds > 0 && (stream.stacks ?? 1) > 0).map((stream) => ({ ...stream, intervalSeconds: Math.max(1, Math.round(stream.intervalSeconds * 1e6)) / 1e6 }));
  const period = commonPeriod(live);
  const nothing = { holds: false, periodSeconds: period, segments: [], stateAt: () => ({ stacks: 0, secondsLeft: 0 }) };
  if (!live.length || !(period > 0) || !(durationSeconds > 0) || !(maxStacks > 0)) return nothing;
  const held = { holds: true, periodSeconds: period, segments: [{ from: 0, to: period, stacks: maxStacks }], stateAt: () => ({ stacks: maxStacks, secondsLeft: durationSeconds }) };
  if (live.some((stream) => refreshRenews(stream.intervalSeconds, durationSeconds))) return held;
  // Every gain of one period, those landing together as one.
  const gains = [];
  for (const stream of live) {
    const T = stream.intervalSeconds, phase = ((stream.phaseSeconds ?? 0) % T + T) % T;
    for (let start = 0; start + phase < period - EPS; start += T) gains.push({ t: start + phase, stacks: stream.stacks ?? 1 });
  }
  gains.sort((a, b) => a.t - b.t);
  const merged = [];
  for (const gain of gains) { const last = merged[merged.length - 1]; if (last && gain.t - last.t < EPS) last.stacks += gain.stacks; else merged.push({ ...gain }); }
  const gapBefore = (index) => merged[index].t - (index ? merged[index - 1].t : merged[merged.length - 1].t - period);
  const first = merged.findIndex((gain, index) => !refreshRenews(gapBefore(index), durationSeconds));
  if (first < 0) return held;
  // One period gain by gain, from the first one after a lapse.
  const ordered = [...merged.slice(first), ...merged.slice(0, first).map((gain) => ({ ...gain, t: gain.t + period }))];
  const origin = ordered[0].t, segments = [];
  let state = null;
  ordered.forEach((gain, index) => {
    const next = ordered[index + 1]?.t ?? origin + period;
    state = refreshGain(state, gain.t, { stacks: gain.stacks, durationSeconds, maxStacks });
    const end = Math.min(next, state.until);
    segments.push({ from: gain.t, to: end, stacks: state.stacks, until: state.until });
    if (next - end > EPS) segments.push({ from: end, to: next, stacks: 0, until: end });
  });
  const stateAt = (t) => {
    const at = origin + (((t - origin) % period) + period) % period;
    const segment = segments.find((item) => at >= item.from - EPS && at < item.to - EPS) ?? segments[segments.length - 1];
    return { stacks: segment.stacks, secondsLeft: segment.stacks > 0 ? segment.until - at : 0 };
  };
  return { holds: false, periodSeconds: period, segments, stateAt };
}

/** The steady time average of `f(stacks)` (default the stacks) of timed streams under refresh-all, in periodicLayerStats' shape. */
export function refreshLayerStats(streams, durationSeconds, maxStacks, f = (stacks) => stacks) {
  const { segments, periodSeconds } = refreshLayerPattern(streams, durationSeconds, maxStacks);
  if (!segments.length) return { mean: f(0), shares: { 0: 1 }, peak: 0, low: 0, periodSeconds };
  const shares = {};
  for (const segment of segments) shares[segment.stacks] = (shares[segment.stacks] || 0) + (segment.to - segment.from) / periodSeconds;
  return { ...sharesMean(shares, f), periodSeconds };
}

// { mean, shares, peak, low } of a distribution { [stacks]: share }: a whole mean and a whole share stay whole.
function sharesMean(raw, f = (stacks) => stacks) {
  const shares = Object.fromEntries(Object.entries(raw).filter(([, share]) => share > EPS).map(([stacks, share]) => [stacks, Math.abs(share - 1) < EPS ? 1 : share]));
  const counts = Object.keys(shares).map(Number);
  let mean = counts.reduce((sum, stacks) => sum + shares[stacks] * f(stacks), 0);
  if (Math.abs(mean - Math.round(mean)) < EPS) mean = Math.round(mean);
  return { mean, shares, peak: Math.max(...counts), low: Math.min(...counts) };
}

// A chain of gains by chance: at a moment something is held with probability `now`, and behind each gain the one before it came in time with
// probability `before`, so i gains or more are still in the count with probability now x before^(i - 1); each gives `stacksPerGain`.
function chainStats(now, before, maxStacks, stacksPerGain, f) {
  const top = Math.ceil(maxStacks / stacksPerGain - EPS), shares = { 0: 1 - now };
  let reach = now;
  for (let gains = 1; gains <= top; gains += 1) {
    const next = gains < top ? reach * before : 0, stacks = Math.min(maxStacks, gains * stacksPerGain);
    shares[stacks] = (shares[stacks] || 0) + reach - next;
    reach = next;
  }
  return sharesMean(shares, f);
}

/**
 * Tries every `intervalSeconds`, each a gain with probability `chance`, under refresh-all: the steady { mean, shares, peak, low }. chance 1 is the
 * timed form; very short intervals at a fixed chance / interval are randomRefreshStats.
 */
export function chanceRefreshStats({ intervalSeconds, chance = 1, stacks = 1 }, durationSeconds, maxStacks, f) {
  const p = Math.max(0, Math.min(1, chance));
  if (!(intervalSeconds > 0) || !(p > 0) || !(durationSeconds > 0) || !(maxStacks > 0)) return sharesMean({ 0: 1 }, f);
  // Tries younger than D at a random moment: `whole` or one more (for the share `part` of an interval); before a gain: those less than D back.
  const tries = durationSeconds / intervalSeconds, whole = Math.floor(tries + EPS), part = Math.max(0, tries - whole);
  const hit = (n) => (p >= 1 ? (n > 0 ? 1 : 0) : 1 - (1 - p) ** n);
  const before = hit(part > EPS ? whole : whole - 1);
  return chainStats(part * hit(whole + 1) + (1 - part) * hit(whole), before, maxStacks, stacks, f);
}

/**
 * Gains at random at `rate` a second under refresh-all: with q = 1 - e^(-rate x D), at least j stacks are held with probability q^ceil(j / k), k the
 * stacks per gain.
 */
export function randomRefreshStats(rate, durationSeconds, maxStacks, stacksPerGain = 1, f) {
  const q = 1 - Math.exp(-Math.max(0, rate) * Math.max(0, durationSeconds));
  return q > 0 && maxStacks > 0 ? chainStats(q, q, maxStacks, stacksPerGain, f) : sharesMean({ 0: 1 }, f);
}

/**
 * Several gain sources of one refresh-all buff, each { ratePerSecond, chance } (evenly spaced tries at a chance; chance left out: gains at random),
 * merged: the steady { mean, shares, peak, low }. What counts is the chance that no gain at all comes for D, so the sources are read as one random
 * stream with that same chance; a sure source (chance 1) faster than D holds the max by itself. Exact for one random source and for a sure one
 * faster than D; for tries at a chance it leaves out that tries sit on a grid (chanceRefreshStats has that for one source).
 */
export function mergedRefreshStats(sources, durationSeconds, maxStacks, stacksPerGain = 1, f) {
  const rate = sources.reduce((sum, { ratePerSecond, chance = null }) => {
    if (!(ratePerSecond > 0) || chance === 0) return sum;
    if (chance === null) return sum + ratePerSecond;
    return sum + (chance < 1 ? -ratePerSecond * Math.log(1 - chance) : refreshRenews(1 / ratePerSecond, durationSeconds) ? Infinity : ratePerSecond);
  }, 0);
  return randomRefreshStats(rate, durationSeconds, maxStacks, stacksPerGain, f);
}

// ---------------------------------------------------------------- rule 0: own timers

/**
 * The live layers at time t of deterministic gain streams that have run forever (the steady pattern: own buffs built before engaging): a gain at
 * time g is live on [g, g + D). Each stream { intervalSeconds, phaseSeconds = 0, stacks = 1 } gains `stacks` layers at phase + k × interval.
 */
export function layerStacksAt(t, streams, durationSeconds, maxStacks = Infinity) {
  let total = 0;
  for (const stream of streams) {
    const T = stream.intervalSeconds, phase = stream.phaseSeconds ?? 0;
    if (!(T > 0) || !(durationSeconds > 0)) continue;
    // Gains g = phase + kT with t − D < g ≤ t.
    const count = Math.floor((t - phase) / T + EPS) - Math.floor((t - phase - durationSeconds) / T + EPS);
    total += Math.max(0, count) * (stream.stacks ?? 1);
  }
  return Math.min(maxStacks, total);
}

// The common period of the streams (their intervals to 1e-6 s), at most 3600 s.
function commonPeriod(streams) {
  const scale = 1e6;
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  let lcm = 0;
  for (const stream of streams) {
    const value = Math.round(stream.intervalSeconds * scale);
    if (!(value > 0)) continue;
    lcm = lcm ? lcm / gcd(lcm, value) * value : value;
    if (lcm / scale > 3600) return 3600;
  }
  return lcm ? lcm / scale : 0;
}

/**
 * The steady time average of `f(stacks)` (default the stacks) over the streams' common period, exact on the piecewise-constant count (every gain
 * and every expiry is a breakpoint). Returns { mean, shares: { [stacks]: time share }, peak, low, periodSeconds }.
 */
export function periodicLayerStats(streams, durationSeconds, maxStacks = Infinity, f = (stacks) => stacks) {
  const live = streams.filter((stream) => stream.intervalSeconds > 0);
  const period = commonPeriod(live);
  if (!live.length || !(period > 0) || !(durationSeconds > 0)) return { mean: f(0), shares: { 0: 1 }, peak: 0, low: 0, periodSeconds: period };
  const points = new Set([0, period]);
  for (const stream of live) {
    const T = stream.intervalSeconds, phase = ((stream.phaseSeconds ?? 0) % T + T) % T, expiry = ((phase + durationSeconds) % T + T) % T;
    for (let start = 0; start < period - EPS; start += T) { points.add(Math.min(period, start + phase)); points.add(Math.min(period, start + expiry)); }
  }
  const edges = [...points].sort((a, b) => a - b);
  let mean = 0, peak = -Infinity, low = Infinity;
  const shares = {};
  for (let index = 0; index + 1 < edges.length; index++) {
    const width = edges[index + 1] - edges[index];
    if (!(width > EPS)) continue;
    const stacks = layerStacksAt((edges[index] + edges[index + 1]) / 2, live, durationSeconds, maxStacks);
    mean += f(stacks) * width / period;
    shares[stacks] = (shares[stacks] || 0) + width / period;
    peak = Math.max(peak, stacks);
    low = Math.min(low, stacks);
  }
  // A whole mean stays whole (float widths would leave 5.999999999999999 for 6).
  if (Math.abs(mean - Math.round(mean)) < 1e-9) mean = Math.round(mean);
  for (const key of Object.keys(shares)) if (Math.abs(shares[key] - 1) < 1e-9) shares[key] = 1;
  return { mean, shares, peak, low, periodSeconds: period };
}

/** The steady mean held stacks of deterministic gain streams: the time average of min(max, gains in the last D). */
export function periodicLayerMean(streams, durationSeconds, maxStacks = Infinity) {
  return periodicLayerStats(streams, durationSeconds, maxStacks).mean;
}

/**
 * Chance-based gains at `rate` events per second (each `stacksPerGain` layers): E[min(max, stacksPerGain × N)], N ~ Poisson(rate × D), the held
 * stacks of gains that arrive at random.
 */
export function poissonLayerMean(rate, durationSeconds, maxStacks, stacksPerGain = 1) {
  const lambda = Math.max(0, rate) * Math.max(0, durationSeconds);
  if (!(lambda > 0) || !(maxStacks > 0)) return 0;
  // Σ_n P(N = n) min(M, k n): every n with k n ≥ M contributes M; sum the rest exactly.
  const below = Math.ceil(maxStacks / stacksPerGain - EPS);
  let p = Math.exp(-lambda), cumulative = 0, mean = 0;
  for (let n = 0; n < below; n++) {
    mean += p * n * stacksPerGain;
    cumulative += p;
    p *= lambda / (n + 1);
  }
  return mean + Math.max(0, 1 - cumulative) * maxStacks;
}

/**
 * A gain source's deterministic stream when its text states its interval ("Gains a stack of Focus Blessing every 6 s", "per 0.5 s when moving"), else null.
 * Stacks per gain from "N stack(s)" (default 1); the phase from the source (`phaseSeconds`, Thea's cycle), else 0.
 */
export function periodicGainStream(source) {
  const text = String(source?.text ?? "");
  // A gain on a measured event rate (one per Spell Burst activation, src/blessing-model.js): a stream at that rate's mean interval.
  if (Number(source?.ratePerSecond) > 0) return { intervalSeconds: 1 / Number(source.ratePerSecond), phaseSeconds: Number(source.phaseSeconds) || 0, stacks: Number((text.match(/\b(\d+) stacks?(?:\(s\))?\b/i) || [])[1]) || 1 };
  // ("per second": record 671712384's gate 206 at 0.99 s, looked at once a frame, so every 30 frames.)
  const every = text.match(/\b(?:every|per) ([\d.]+) ?s(?:econds?)?\b/i) || (/\bper second\b/i.test(text) ? [null, 1] : null);
  if (!every || !(Number(every[1]) > 0)) return null;
  const stacks = Number((text.match(/\b(\d+) stacks?(?:\(s\))?\b/i) || [])[1]) || 1;
  return { intervalSeconds: Number(every[1]), phaseSeconds: Number(source.phaseSeconds) || 0, stacks };
}

// A Blessing gain only the dummy can raise: on your Reaps, hits, crits or damage (src/tick-layers.js onTargetBlessing reads the same kinds), on a Regain
// (it lands on a hit) or on your Minions' damage.
const DUMMY_GAIN = [/\bwhen Reaping\b/i, /\bNon-Critical Strikes?\b/i, /\bon Critical Strike\b/i, /\bon hit\b/i, /\b(?:upon|when) (?:dealing|inflicting) damage\b|\bwhen hitting an? enem/i, /\bRegaining\b/i, /when Minions deal damage/i];
export const gainNeedsDummy = (text) => DUMMY_GAIN.some((pattern) => pattern.test(String(text ?? "")));
