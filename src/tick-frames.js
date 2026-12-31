// The 1/30 s frame rules shared by the tick engine (src/tick-engine.js) and the closed form (src/reaping-model.js, src/theoretical-damage.js, the
// Affliction removers, Approaching Nightfall's cycle). Pure: no imports, no state.
//
// A speed-scaled timer (nodes 251 / 6 / 252 / 254) runs base ÷ max(0.1, speed) seconds and ends on the first tick whose elapsed time is at least
// that, compared as doubles (FUN_141dac340 floors the speed at 0.1; the elapsed check is cd ≤ elapsed): ceil(30 × cd) frames
// (speedScaledTimerFrames, every timer but a Reap's recovery).
//
// A Reap's recovery is continuous (user decision 2026-12-20, "lets do continuous"; research/reap-frames-ab-test-2026-12-20.md, observed in game,
// over the client-code reading above, which the 2026-12-19 decision had applied to Reaps): it fires on the first frame at or after its due time,
// and a Reap that fires within one frame of it keeps the remainder (the next due time is the last due time + 30 × cd frames), so a recovery-bound
// Reap fires speed ÷ base times a second, at most once a frame (reapGateReady / reapGateRestart). Open question reap-recovery-continuous.
// One Reap keeps the whole frames (user decision 2026-12-31): the full-Affliction Reap that removes Affliction (Torturer's Touch;
// reapRecoveryInWholeFrames). The client's timer rounds up, and a player's frame-by-frame video test and the players' own calculators use
// whole-frame steps for it (research/torturers-touch-video-test-2026-12-31.md); the runs behind the continuous rule had Dark Gaze only.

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
 * The frames a full-Affliction remover's refill takes on the loop (2026-12-19; kept by the 2026-12-20 continuous decision: the refill is the rating's
 * own per-frame gain, client-proven, not a Reap timer): the tick engine removes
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
 * With the refill k whole frames (afflictionRefillFrames) and a recovery of R frames: every fire is that short when R ≤ k (refill-bound), none when
 * R ≥ k + 1. This Reap's R is whole (reapRecoveryInWholeFrames), so it is one or the other; a continuous R between them would give the share
 * k + 1 − R (gaps of k and k + 1 frames, the 2026-12-20 reading). `rating` is that read: max(0, 100 − removed) plus k − 1 frame gains, accumulated as the engine adds them.
 * A remover that removes nothing (Traceless Pain) and a rate of 0 or less settle at 100 (share 0). Clears, lumps and other removers are left out,
 * as the closed form's Reap interval leaves them out.
 * @returns {{ shortShare: number, rating: number, refillFrames: number, recoveryFrames: number }}
 */
export function fullAfflictionReapRead(removedPercent, perSecond, recoverySeconds) {
  const removed = Math.max(0, Math.min(100, Number(removedPercent) || 0));
  const exactFrames = TICKS_PER_SECOND * Math.max(0, Number(recoverySeconds) || 0);
  const recoveryFrames = Math.abs(exactFrames - Math.round(exactFrames)) < 1e-9 ? Math.round(exactFrames) : exactFrames;
  const none = { shortShare: 0, rating: 100, refillFrames: 0, recoveryFrames };
  if (!(removed > 0) || !(perSecond > 0)) return none;
  const refillFrames = afflictionRefillFrames(removed, perSecond);
  if (!Number.isFinite(refillFrames) || refillFrames < 1) return none;
  const shortShare = Math.max(0, Math.min(1, refillFrames + 1 - recoveryFrames));
  const perTick = perSecond / TICKS_PER_SECOND;
  let rating = Math.max(0, 100 - removed);
  if (refillFrames > 100000) rating = Math.min(100, rating + (refillFrames - 1) * perTick);
  else for (let frame = 1; frame < refillFrames; frame += 1) rating = Math.min(100, rating + perTick);
  return { shortShare, rating, refillFrames, recoveryFrames };
}

/**
 * Whether a Reap's recovery takes whole frames, rounded up: only the full-Affliction Reap that removes Affliction (user decision 2026-12-31). Every
 * other Reap is continuous (2026-12-20), a full-Affliction one that removes nothing (Traceless Pain) included.
 */
export const reapRecoveryInWholeFrames = (trigger, removedPercent) => trigger === "full Affliction" && Number(removedPercent) > 0;

/**
 * A Reap's recovery in 1/30 s frames: 30 × base ÷ max(0.1, speed), rounded up where `wholeFrames` (reapRecoveryInWholeFrames). A whole count on the
 * gate below never leaves a remainder, so that Reap's timer restarts from the frame it fires on.
 */
export const reapRecoveryFrames = (baseSeconds, speedFactor = 1, wholeFrames = false) => wholeFrames ? speedScaledTimerFrames(baseSeconds, speedFactor) : TICKS_PER_SECOND * speedScaledSeconds(baseSeconds, speedFactor);

/** The same recovery in seconds. */
export const reapRecoverySeconds = (baseSeconds, speedFactor = 1, wholeFrames = false) => wholeFrames ? speedScaledTimerFrames(baseSeconds, speedFactor) / TICKS_PER_SECOND : speedScaledSeconds(baseSeconds, speedFactor);

/**
 * A Reap's recovery gate on 30 Hz frames: `last` is the frame the timer last started (fractional after a carry of a continuous recovery; null before
 * the first fire), `recoveryFrames` the function above. Ready on the first frame at or after last + recoveryFrames
 * (one fire a frame at most: a later frame than `last`).
 */
export function reapGateReady(last, frame, recoveryFrames) {
  return last === null || last === undefined || (frame > last + 1e-9 && frame >= last + Math.max(0, recoveryFrames) - 1e-9);
}

/** Where a Reap's timer restarts when it fires on `frame`: its due time when it fires within one frame of it (the carried remainder), else the frame. */
export function reapGateRestart(last, frame, recoveryFrames) {
  if (last === null || last === undefined) return frame;
  const due = last + Math.max(0, recoveryFrames);
  return frame >= due - 1e-9 && frame - due < 1 - 1e-9 ? due : frame;
}

/**
 * A Reap recovery's reason text: "0.1345 s, 7.44/s" (the continuous time and the Reaps a second it allows, at most 30). A recovery on whole frames
 * passes its unrounded time too (`unroundedSeconds`): "0.1802 s, 6 frames, 5.00/s".
 */
export function reapRecoveryLabel(seconds, unroundedSeconds = null) {
  if (Number.isFinite(unroundedSeconds) && Number.isFinite(seconds) && seconds > 0) return `${Math.round(unroundedSeconds * 10000) / 10000} s, ${Math.round(seconds * TICKS_PER_SECOND)} frames, ${Math.min(TICKS_PER_SECOND, 1 / seconds).toFixed(2)}/s`;
  if (!Number.isFinite(seconds) || !(seconds > 0)) return Number.isFinite(seconds) ? `${Math.round(seconds * 10000) / 10000} s` : "";
  return `${Math.round(seconds * 10000) / 10000} s, ${Math.min(TICKS_PER_SECOND, 1 / seconds).toFixed(2)}/s`;
}
