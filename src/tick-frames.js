// The 1/30 s frame rules shared by the tick engine (src/tick-engine.js) and the closed form (src/reaping-model.js, src/theoretical-damage.js, the
// Affliction removers, Approaching Nightfall's cycle). Pure: no imports, no state.
//
// A speed-scaled timer (nodes 251 / 6 / 252 / 254) runs base ÷ max(0.1, speed) seconds and ends on the first tick whose elapsed time is at least
// that, compared as doubles (FUN_141dac340 floors the speed at 0.1; the elapsed check is cd ≤ elapsed): ceil(30 × cd) frames
// (speedScaledTimerFrames).
//
// A Reap's recovery (node 254) is the same timer: whole frames, rounded up, and the next one counts from the frame it fired on, nothing carried
// (reapRecoveryFrames, reapGateReady). Seen in game on a Season 14 recording (a recovery of 4.07 frames fired every 5 frames, every time) and proven
// in the client (research/gate-rounding-2026-12-31.md; user decision 2026-12-31). It supersedes the continuous reading of 2026-12-20, which came
// from the totals of dummy runs (research/reap-frames-ab-test-2026-12-20.md). Open question reap-recovery-continuous.

/** Server ticks per second (the client's default frame time). */
export const TICKS_PER_SECOND = 30;
/** FUN_141dac340 floors a timer's speed factor at 0.1: a cooldown never grows past ×10. */
export const MIN_SPEED_FACTOR = 0.1;

/** The smallest whole frame count n with n ÷ 30 ≥ seconds, compared as doubles (the "first tick at or after" of the elapsed check). */
export function wholeFramesAtOrAfter(seconds) {
  if (seconds === Infinity) return Infinity;
  let frames = Math.ceil(seconds * TICKS_PER_SECOND);
  while (frames > 0 && (frames - 1) / TICKS_PER_SECOND >= seconds) frames -= 1;
  while (frames / TICKS_PER_SECOND < seconds) frames += 1;
  return frames;
}

/** The running length of a speed-scaled timer: base ÷ max(0.1, speed). */
export const speedScaledSeconds = (baseSeconds, speedFactor) => baseSeconds / Math.max(MIN_SPEED_FACTOR, speedFactor);

/** Frames a speed-scaled timer lasts at a constant speed: ceil(30 × base ÷ max(0.1, speed)), at least one. */
export function speedScaledTimerFrames(baseSeconds, speedFactor = 1) {
  return Math.max(1, wholeFramesAtOrAfter(speedScaledSeconds(baseSeconds, speedFactor)));
}

/**
 * The server frames a speed-scaled gate of `seconds` stays shut: it opens on the first frame with cooldown ≤ elapsed, never on its own frame. A
 * billionth of a second of slack keeps a cooldown of exactly N frames at N, whatever the sum of the speeds rounds to.
 */
export const gateFrames = (seconds) => Math.max(1, wholeFramesAtOrAfter(seconds - 1e-9));

/** A Reap's recovery in 1/30 s frames: base ÷ max(0.1, speed) on that gate, rounded up. */
export const reapRecoveryFrames = (baseSeconds, speedFactor = 1) => gateFrames(speedScaledSeconds(baseSeconds, speedFactor));

/** The same recovery in seconds. */
export const reapRecoverySeconds = (baseSeconds, speedFactor = 1) => reapRecoveryFrames(baseSeconds, speedFactor) / TICKS_PER_SECOND;

/**
 * The mean wait for an event from the frame a gate opens on, in seconds: events come on frames, `perSecond` of them a second, and one on the very
 * frame it opens counts (cooldown ≤ elapsed), so 1 ÷ rate less one frame, and none where every frame has an event.
 */
export const eventWaitSeconds = (perSecond) => Math.max(0, 1 / perSecond - 1 / TICKS_PER_SECOND);

/** A Reap's gate: `last` the frame it last fired on (null before the first), `recoveryFrames` the whole frames above. The caller restarts it there. */
export const reapGateReady = (last, frame, recoveryFrames) => last === null || last === undefined || frame - last >= recoveryFrames;

/**
 * The frames a full-Affliction remover's refill takes on the loop (2026-12-19; the rating's own per-frame gain, client-proven, not a Reap timer):
 * the tick engine removes
 * the points in the Buff stage of a frame (rating 100 → max(0, 100 − removed)), the rating then gains perSecond ÷ 30 at the end of that frame and
 * each one after, clamped at 100, and the remover fires again on the first frame whose Buff stage reads it at 100 (≥ 100 − 1e-9) with its recovery
 * ready (src/tick-engine.js fireRemovers). So the refill is the smallest k with (100 − removed) + k × perSecond ÷ 30 ≥ 100 − 1e-9, the gains
 * accumulated as the engine adds them, and the Reap fires every max(whole recovery frames, k frames). 0 for a remover that removes nothing.
 */
export function afflictionRefillFrames(removedPercent, perSecond) {
  const removed = Math.max(0, Math.min(100, Number(removedPercent) || 0));
  if (!(removed > 0)) return 0;
  if (!(perSecond > 0)) return Infinity;
  const perTick = perSecond / TICKS_PER_SECOND;
  // Past a long refill the repeated add is the ceiling (the rounding of thousands of adds is below a frame's share).
  if (removed / perTick > 100000) return Math.ceil(removed / perTick - 1e-9);
  let rating = Math.max(0, 100 - removed), frames = 0;
  while (rating < 100 - 1e-9) { rating = Math.min(100, rating + perTick); frames += 1; }
  return frames;
}

/**
 * What a full-Affliction Reap that removes the rating settles at (2026-12-20; research/reap-settle-short-gap-2026-12-20.md; open question
 * tick-reap-settle). The Reap's amount is the target's cached DoT values × the per-record scalar the last DoT pass wrote (SS14 0x141f96200: no read
 * of the rating or of the max-Affliction state at the fire; the per-pass writer proven on SS13, inferred on SS14), and the max-Affliction state
 * 4000900 its gate needs is added in place when the rating's change reaches its max, at the end of a frame's Damage loop (SS14 listener 0x141d62160;
 * its link to the rating resource inferred). So a Reap that fires on the first frame the rating reads 100 settles the DoT pass of the frame before,
 * which read the refill's last step below 100 and no max-Affliction term; one that waits at least one more frame settles a pass that read 100.
 * With the refill k whole frames (afflictionRefillFrames) and a recovery of R whole frames (reapRecoveryFrames): every fire is that short when
 * R ≤ k (refill-bound), none when R ≥ k + 1. `rating` is that read: max(0, 100 − removed) plus k − 1 frame gains, accumulated as the engine adds them.
 * A remover that removes nothing (Traceless Pain) and a rate of 0 or less settle at 100 (share 0). Clears, lumps and other removers are left out,
 * as the closed form's Reap interval leaves them out.
 * @returns {{ shortShare: number, rating: number, refillFrames: number, recoveryFrames: number }} `shortShare` 0 or 1
 */
export function fullAfflictionReapRead(removedPercent, perSecond, recoverySeconds) {
  const removed = Math.max(0, Math.min(100, Number(removedPercent) || 0));
  const recoveryFrames = gateFrames(Math.max(0, Number(recoverySeconds) || 0));
  const none = { shortShare: 0, rating: 100, refillFrames: 0, recoveryFrames };
  if (!(removed > 0) || !(perSecond > 0)) return none;
  const refillFrames = afflictionRefillFrames(removed, perSecond);
  if (!Number.isFinite(refillFrames) || refillFrames < 1) return none;
  const shortShare = recoveryFrames <= refillFrames ? 1 : 0;
  const perTick = perSecond / TICKS_PER_SECOND;
  let rating = Math.max(0, 100 - removed);
  if (refillFrames > 100000) rating = Math.min(100, rating + (refillFrames - 1) * perTick);
  else for (let frame = 1; frame < refillFrames; frame += 1) rating = Math.min(100, rating + perTick);
  return { shortShare, rating, refillFrames, recoveryFrames };
}

/**
 * A Reap recovery's text: "0.1356 s → 5 frames, 6.00/s", the recovery before rounding (`unroundedSeconds`, base ÷ speed), the server frames it takes
 * and the Reaps a second they allow. A Reap with no recovery of its own (a skill use: no unrounded time) reads its interval: "0.1049 s, 9.53/s".
 */
export function reapRecoveryLabel(seconds, unroundedSeconds = null) {
  const shown = (value) => `${Math.round(value * 10000) / 10000} s`;
  if (!Number.isFinite(seconds)) return "";
  if (!(seconds > 0)) return shown(seconds);
  if (!Number.isFinite(unroundedSeconds)) return `${shown(seconds)}, ${Math.min(TICKS_PER_SECOND, 1 / seconds).toFixed(2)}/s`;
  const frames = gateFrames(seconds);
  return `${shown(unroundedSeconds)} → ${frames} ${frames === 1 ? "frame" : "frames"}, ${(TICKS_PER_SECOND / frames).toFixed(2)}/s`;
}
