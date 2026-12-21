// The dummy's Affliction rating, derived from the build (automatic combat-condition mode).
//
// The rating rises at the build's Affliction per second and caps at 100 (max Affliction; the
// whole planner treats 100 as the cap: theoretical-damage.js, ailment-model.js, dummy-recount.js).
// Nothing else lowers it except a full-Affliction Reap that removes Affliction (Torturer's Touch:
// "Reaping removes X% Affliction from enemies"). Such a Reap fires at 100, drops the rating by
// the removed points, and fires again after max(recovery, refill) — the same interval
// calculateReaping (theoretical-damage.js) and maxAfflictionUptime (max-affliction-resistance.js) use.
//
// Steady value = time average over one Reap cycle:
//   refill r / a seconds rising linearly from 100 − r to 100 (average 100 − r / 2),
//   then 100 for the rest of the interval while the Reap waits on its recovery.
// Without a remover the rating stays at 100 once reached (first after 100 / a seconds).
// With several removers the one that leaves the lowest average limits the rating.
// Damage over time scales linearly with the rating, so the time average is the right input.

import { frameSnap as snapToFrames } from "./frame-snapping.js";
import { afflictionRefillFrames, reapGateReady, reapGateRestart, wholeFramesAtOrAfter } from "./tick-frames.js";

const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits;

// Periodic clears by another unit (the follower's Pain Amplification, src/follower-model.js afflictionClear: "Clears 10 Affliction when this skill
// deals damage. Interval: 2s"). The rating is one resource on the dummy (SS14 client, research/oq-r1-r2-rea-2026-11-04.md R1.9, proven), so the
// clear comes off your rating. A clear lands on the skill's damage events (every `eventSeconds` from `firstSeconds`), at most once per
// `gateSeconds` (the gate restarts when it clears), only while the rating is at least `minRating`. A cycle has no closed form beside the
// gain's clamp, so it is run on whole 1/30 s frames (the gain, then the clear: the follower's hit lands in the Damage stage before it) over a
// 20 s warm-up and a 60 s measure. Returns the average rating and the share of frames at 100, or null without a clear.
const CLEAR_FRAMES_PER_SECOND = 30;
export function afflictionClearCycle({ afflictionPerSecond = 0, clears = [] } = {}) {
  const rate = Math.max(0, Number(afflictionPerSecond) || 0);
  const list = (clears || []).filter((item) => item?.amount > 0 && item.eventSeconds > 0 && Number.isFinite(item.eventSeconds));
  if (!(rate > 0) || !list.length) return null;
  const warm = 20 * CLEAR_FRAMES_PER_SECOND, measure = 60 * CLEAR_FRAMES_PER_SECOND;
  const states = list.map((item) => ({ item, next: item.firstSeconds || 0, gateUntil: -Infinity }));
  let rating = 0, sum = 0, atMax = 0, cleared = 0;
  for (let frame = 0; frame < warm + measure; frame += 1) {
    const time = frame / CLEAR_FRAMES_PER_SECOND;
    rating = Math.min(100, rating + rate / CLEAR_FRAMES_PER_SECOND);
    for (const state of states) {
      while (state.next <= time + 1e-9) {
        if (state.next >= state.gateUntil - 1e-9 && rating >= (state.item.minRating ?? state.item.amount) - 1e-9) {
          rating = Math.max(0, rating - state.item.amount);
          state.gateUntil = state.next + (state.item.gateSeconds || 0);
          if (frame >= warm) cleared += state.item.amount;
        }
        state.next += state.item.eventSeconds;
      }
    }
    if (frame >= warm) { sum += rating; if (rating >= 100 - 1e-9) atMax += 1; }
  }
  return { average: sum / measure, atMaxFraction: atMax / measure, clearedPerSecond: cleared / (measure / CLEAR_FRAMES_PER_SECOND), sources: list.map((item) => item.source).filter(Boolean) };
}

// A net-negative continuous Affliction per second (user-approved 2026-12-19; research/affliction-negative-rate-2026-12-19.md). Every continuous
// source writes one field per unit (char field 2006467: your lines, Magmaskull's "-6 per +10% Affliction Effect" (record 7989645), Fire
// Explosion's buff, the follower's Catalyst on its own entry); the SS14 client sums the fields of every attacker holding a DoT record, signed,
// with no floor (0x141d48bc0 / 0x141d4cd50, proven), adds sum × the frame constant to the rating each frame and only then clamps it to its
// bounds (0 and 100, inferred: open question affliction-negative-rate). Node 627 adds (Cataclysm's +8 on the supported skill's DoT damage
// behind its 1 s gate, which Cooldown Recovery Speed shortens) are lumps on the rating, not part of the sum. Where the continuous sum is at
// least 0 the rating sits at the cap whatever the lumps do, so the closed form below (lumps folded into the rate) stays; where it is below 0
// this walks whole 1/30 s frames in the tick engine's order: a full-Affliction remover in the Buff stage (rating at 100, its continuous
// recovery ready on the first frame at or after it, the remainder carried: src/tick-frames.js reapGateReady, user decision 2026-12-20), the rating read, another unit's clears, then each lump on its gate and the frame's gain, each clamped to [0, 100]. Your DoT
// is held throughout (the steady assumption), so Magmaskull's first-infliction set (once per DoT episode) leaves the steady value unchanged and
// the walk starts from 0; a 4 s gap with no DoT record (buff 400, the set re-fires) is the tick engine's. Returns the average read rating and
// the shares of frames read at 100 and above 0 (the dummy has Affliction: Magmaskull's hit line) over 60 s after a 20 s warm-up.
const WALK_WARM_SECONDS = 20, WALK_MEASURE_SECONDS = 60;
export function afflictionFrameWalk({ continuousPerSecond = 0, lumps = [], removers = [], clears = [] } = {}) {
  const perTick = (Number(continuousPerSecond) || 0) / CLEAR_FRAMES_PER_SECOND;
  const clamp = (value) => Math.max(0, Math.min(100, value));
  const lumpStates = (lumps || []).filter((lump) => lump?.amount > 0).map((lump) => ({ amount: lump.amount, frames: Math.max(1, lump.frames ?? wholeFramesAtOrAfter(lump.intervalSeconds ?? 1)), last: null }));
  const removerStates = (removers || []).map((remover) => ({ removed: Math.max(0, Math.min(100, remover.afflictionRemovedPercent ?? 100)), frames: Math.max(0, remover.recoverySeconds || 0) * CLEAR_FRAMES_PER_SECOND, last: null, source: remover.source })).filter((item) => item.removed > 0);
  const clearStates = (clears || []).filter((item) => item?.amount > 0 && item.eventSeconds > 0 && Number.isFinite(item.eventSeconds)).map((item) => ({ item, next: item.firstSeconds || 0, gateUntil: -Infinity }));
  const warm = WALK_WARM_SECONDS * CLEAR_FRAMES_PER_SECOND, measure = WALK_MEASURE_SECONDS * CLEAR_FRAMES_PER_SECOND;
  let rating = 0, sum = 0, atMax = 0, positive = 0, removals = 0, lumped = 0;
  for (let frame = 0; frame < warm + measure; frame += 1) {
    const time = frame / CLEAR_FRAMES_PER_SECOND, measuring = frame >= warm;
    for (const remover of removerStates) {
      if (rating < 100 - 1e-9 || !reapGateReady(remover.last, frame, remover.frames)) continue;
      remover.last = reapGateRestart(remover.last, frame, remover.frames);
      rating = clamp(rating - remover.removed);
      if (measuring) removals += 1;
    }
    if (measuring) { sum += rating; if (rating >= 100 - 1e-9) atMax += 1; if (rating > 0) positive += 1; }
    for (const state of clearStates) {
      while (state.next <= time + 1e-9) {
        if (state.next >= state.gateUntil - 1e-9 && rating >= (state.item.minRating ?? state.item.amount) - 1e-9) { rating = clamp(rating - state.item.amount); state.gateUntil = state.next + (state.item.gateSeconds || 0); }
        state.next += state.item.eventSeconds;
      }
    }
    for (const lump of lumpStates) {
      if (lump.last !== null && frame - lump.last < lump.frames) continue;
      lump.last = frame;
      rating = clamp(rating + lump.amount);
      if (measuring) lumped += lump.amount;
    }
    rating = clamp(rating + perTick);
  }
  return { average: sum / measure, atMaxFraction: atMax / measure, positiveFraction: positive / measure, removalsPerSecond: removals / WALK_MEASURE_SECONDS, lumpsPerSecond: lumped / WALK_MEASURE_SECONDS };
}

// `accrualSeconds` (10 T Barrier Burst triage L1, 2026-11-18): the rating gains only while one of your DoT records is on the dummy (SS14 client
// 0x141d4cd50, research/oq-r1-r2-rea-2026-11-04.md R1.3, proven; the tick engine's rule). When your only DoT record is an Ignite applied while the
// dummy is not Ignited and another unit keeps it Ignited for good (the follower's Additional Ignite), you hold a record for one Ignite duration
// only, so the steady rating is at most the rate × that duration; nothing lowers it after (buff 400 stays up while any DoT record ticks).
// `initialRating`: Magmaskull's first infliction (src/initial-affliction.js), the least that one held record gives.
// `afflictionPerSecond` is the signed total (the lumps folded in at their rate); `continuousPerSecond` (optional, default the total) the sum the
// client adds each frame and `lumps` the node 627 adds ({ source, amount, frames | intervalSeconds }): below 0 the frame walk above reads it.
export function deriveAfflictionRating({ afflictionPerSecond = 0, continuousPerSecond, lumps = [], removers = [], clears = [], accrualSeconds = Infinity, initialRating = 0 } = {}) {
  const total = Number(afflictionPerSecond) || 0;
  const continuous = Number.isFinite(Number(continuousPerSecond)) ? Number(continuousPerSecond) : total;
  if (continuous < 0) return withAccrualCap(drainingRating(total, continuous, lumps, removers, clears), total, accrualSeconds, initialRating);
  const rate = Math.max(0, total);
  // A sum of exactly 0 keeps the first infliction's set (Magmaskull) for the fight; nothing else raises the rating.
  const held = continuous === 0 && Number(initialRating) > 0 ? Math.min(100, Number(initialRating)) : 0;
  if (!(rate > 0)) return { rating: held, afflictionPerSecond: total, firstFullSeconds: held >= 100 ? 0 : Infinity, limitingRemover: null, text: held > 0 ? `Affliction ${round(held, 3)} (the first infliction's set; your Affliction per second sums to 0, so it holds).` : "Affliction 0 (the build inflicts no Affliction per second)." };
  return withAccrualCap(deriveUncapped(rate, removers, clears), rate, accrualSeconds, initialRating);
}

function withAccrualCap(result, rate, accrualSeconds, initialRating) {
  // A net-negative rate drains the first infliction's set over the held record: clamp(N + rate × D).
  const cap = !(Number.isFinite(accrualSeconds) && accrualSeconds >= 0) ? Infinity
    : rate < 0 ? Math.max(0, Math.min(100, (Number(initialRating) || 0) + rate * accrualSeconds))
    : Math.min(100, Math.max(rate * accrualSeconds, Number(initialRating) || 0));
  if (!(cap < result.rating)) return Number.isFinite(accrualSeconds) ? { ...result, accrualSeconds } : result;
  return { ...result, rating: cap, accrualSeconds, text: `Affliction ${round(cap, 3)} (${round(rate, 3)}/s for the ${round(accrualSeconds, 3)} s your one Ignite is held; the rating gains only while one of your DoT records is on the dummy, and another unit's Ignite then keeps it from being renewed).` };
}

function deriveUncapped(rate, removers, clears) {
  const cleared = withClears(rate, clears);
  const firstFullSeconds = 100 / rate;
  let best = null;
  for (const remover of removers) {
    const removed = Math.max(0, Math.min(100, remover.afflictionRemovedPercent ?? 100));
    if (!(removed > 0)) continue;
    const fillSeconds = removed / rate;
    // A frame-snapped remover (src/frame-snapping.js, internal frameSnap only: the Reap toggle is gone, the tick engine (src/tick-recount.js, chunk 15) runs the Reaps on whole 1/30 s frames on the recount and the windows; the Reap toggle of 2026-10-23 is gone) fires on a whole 1/30 s frame.
    // The wait is max(recovery, refill), the recovery continuous (user decision 2026-12-20), the refill in whole frames as the engine fires it
    // (src/tick-frames.js afflictionRefillFrames: the rating's per-frame gain). A refill-bound remover fires on the first frame the rating reads 100,
    // so no read sits at 100: the rating rises over the whole interval.
    const refillSeconds = afflictionRefillFrames(removed, rate) / CLEAR_FRAMES_PER_SECOND, recoverySeconds = Math.max(0, remover.recoverySeconds || 0);
    const intervalSeconds = snapToFrames(Math.max(recoverySeconds, refillSeconds), remover.frameSnap === true);
    const atMaxSeconds = refillSeconds >= recoverySeconds - 1e-12 ? 0 : intervalSeconds - fillSeconds;
    const average = ((100 - removed / 2) * (intervalSeconds - atMaxSeconds) + 100 * atMaxSeconds) / intervalSeconds;
    if (!best || average < best.average) best = { source: remover.source, removedPercent: removed, fillSeconds, intervalSeconds, recoverySeconds: remover.recoverySeconds || 0, atMaxSeconds, average };
  }
  const perSecond = round(rate, 3);
  if (!best) return cleared({ rating: 100, afflictionPerSecond: rate, firstFullSeconds, limitingRemover: null,
    text: `Affliction 100 (${perSecond}/s, nothing removes it; full after ${round(firstFullSeconds, 3)} s).` });
  const waits = best.atMaxSeconds > 1e-12;
  return cleared({ rating: best.average, afflictionPerSecond: rate, firstFullSeconds, limitingRemover: best,
    text: `Affliction avg ${round(best.average, 1)} (fills ${round(100 - best.removedPercent, 1)}→100 in ${round(best.fillSeconds, 3)} s at ${perSecond}/s, ${best.removedPercent}% removed on each ${best.source} Reap${waits ? `; waits ${round(best.atMaxSeconds, 3)} s at 100 for the ${round(best.recoverySeconds, 3)} s recovery` : best.intervalSeconds > best.fillSeconds + 1e-12 ? `; it fires every ${round(best.intervalSeconds * CLEAR_FRAMES_PER_SECOND, 3)} frames, the first frame the rating reads 100` : ""}).` });
}

// A continuous sum below 0: the frame walk (afflictionFrameWalk), from the lumps, removers and clears.
function drainingRating(total, continuous, lumps, removers, clears) {
  const walk = afflictionFrameWalk({ continuousPerSecond: continuous, lumps, removers, clears });
  const lumpText = (lumps || []).filter((lump) => lump?.amount > 0).map((lump) => `${lump.source || "a node 627 add"} +${round(lump.amount, 3)} every ${lump.frames ?? wholeFramesAtOrAfter(lump.intervalSeconds ?? 1)} frames`).join(", ");
  return { rating: walk.average, afflictionPerSecond: total, continuousPerSecond: continuous, firstFullSeconds: Infinity, limitingRemover: null, walk,
    text: `Affliction avg ${round(walk.average, 3)} (your continuous Affliction per second sums to ${round(continuous, 3)}, so the rating drains toward 0 each frame${lumpText ? `; ${lumpText} lift it, at 100 on ${round(walk.atMaxFraction * 100, 2)}% of frames` : ""}; a first-infliction set (Magmaskull) opens the fight higher and drains; open question affliction-negative-rate).` };
}

// The follower's clears on top of the reading above: the rating loses the cycle's deficit from 100 (with a full-Affliction remover as well the
// two deficits add, an approximation: no fixture has both).
function withClears(rate, clears) {
  const cycle = afflictionClearCycle({ afflictionPerSecond: rate, clears });
  return (result) => {
    if (!cycle) return result;
    const rating = Math.max(0, result.rating - (100 - cycle.average));
    return { ...result, rating, clears: cycle, text: `${result.text.replace(/.$/, "")}; ${cycle.sources.join(", ") || "a follower skill"} clears ${round(cycle.clearedPerSecond, 2)} Affliction a second: avg ${round(rating, 2)}.` };
  };
}
