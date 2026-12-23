// Stab In The Back's Blur cycle (user request 2026-12-20, "Model stab in the back"; F3 of research/build-frost-terra-ss20-audit-2026-12-19.md).
//
// Records (proven at the data level):
//   112064  Stab In The Back: trigger 1000069 on the Main tag 6020000 (every Main Skill cast instance), gate node 10 on Blur's state 4000060,
//           node 302 removes buff 220 (Blur), node 624 aFL 57191 (bOnlyNextLoopAction, bOnceToSkill) adds +P1% additional damage to that cast
//           instance. The row lists node 302 before node 624, and the cast's DoT record is built after the cast instance exists, so the cast's
//           own records read Blur already removed (inferred: the record build after the removal; open question stab-in-the-back-blur-cycle).
//   979125312 "Gains Blur for P1 s after losing Blur" (Long Night Sorcerer's Wristband): trigger 1000120 (a Blur layer lost, raised by node 302's
//           removal: SS14 client 0x141f71a20, reason 1) runs a Wait of p0 seconds (the [whole, fraction × 1e8] pair holds the parameter itself,
//           as the 0.1 s Wait of 541428864 is [0, 10000000]) and then node 301 adds buff 220. So Blur comes back p0 s after each loss.
//   361675  "P2% chance to gain Blur per P1 m you move": node 612 on data type 10000100 (distance moved) runs its row every P1 × 100 units, a
//           gate 188 roll at P2% adding buff 220. While moving (the Movement group), at the player's movement speed: a roll every P1 ÷ speed s.
//   Energy Shield starting to charge (Lich (3,2) "Gains Blur when Energy Shield starts to Charge"): the training dummy never hits you, so
//           Energy Shield never drops and never starts to charge: no regain on the dummy (the "Hit or blocked recently" best case does not
//           model Energy Shield lost; the alternative is listed in the open question).
//   Other gains the planner rates (your Reaps × their chance, Phantom Trace's one gain per server tick while its DoT ticks, the Wilt stacks):
//           an even stream of their events (one every 30 ÷ events frames, phase averaged), each at its chance: a stream of sure gains slower than
//           the casts gives Q5's share (gains ÷ casts, user-confirmed 2026-10-18); one every frame regains Blur on the frame it is lost.
//
// The cycle, frame by frame and exact in expectation (a periodic roll averaged over its phase against the casts):
//   Timer stage   a Wait that ends this frame (the loss frame + ceil(30 × p0)) gives Blur back;
//   Skill stage   a Main Skill cast that finds Blur removes it (a loss: the Wait starts, the cast takes Stab In The Back's +P1%); one that finds
//                 none removes nothing (no loss is raised, so the Wait does not start again);
//   Records       a DoT record the cast builds and a buff area's check (the tick engine's Trigger / Skill and Buff stages) read Blur here,
//                 before this frame's gains (`recordAt`, RECORD_READS);
//   Gains         the rolls and rated gains of this frame (a gain raised by a damage event, a DoT tick or a Reap, comes in the Damage stage,
//                 after the records: the engine's order, as R4's tick-dot-state-order reads a cast's record before that frame's hits);
//   then the frame's hits read Blur as it stands (the time share and `heldAt`).
// The opening (`prebuilt`): Blur held at engagement (a gain that needs no target: walking up to the dummy, a pre-built gain).
// Pure: no imports.

export const FRAMES_PER_SECOND = 30;
const EPS = 1e-9;
// What a record built on a frame reads (open question stab-in-the-back-blur-cycle): "beforeGains" (the engine's stage order: the cast's own record
// and a buff area's check before the frame's damage events, so the cast's own record reads Blur just removed) or "afterGains" (the alternative:
// that frame's gains first, so a gain raised every frame, Phantom Trace's, gives the cast's own record Blur back).
export const RECORD_READS = "beforeGains";
// The Blur Rating's step (481277's parameter 10, % of max, every 1 s), as a share of the max.
export const RATING_STEP = 0.1;

/** The Rating of a Blur `age` frames after it started, ÷ 100: −10 at each whole second of its age (481277), Blur's end at 0. */
export const blurRatingAtAge = (age) => Math.max(0, 1 - RATING_STEP * Math.floor(age / FRAMES_PER_SECOND + EPS));

const framesAtOrAfter = (seconds) => {
  if (!Number.isFinite(seconds)) return Infinity;
  let frames = Math.ceil(seconds * FRAMES_PER_SECOND);
  while (frames > 0 && (frames - 1) / FRAMES_PER_SECOND >= seconds) frames -= 1;
  while (frames / FRAMES_PER_SECOND < seconds) frames += 1;
  return frames;
};

/**
 * The cycle's averages over the steady casts.
 * @param {object} p
 * @param {number} p.castsPerSecond Main Skill casts per second (each a cast instance raising 1000069)
 * @param {number|null} [p.waitSeconds] the shortest "Gains Blur … after losing Blur" Wait (979125312), null without one
 * @param {{ periodFrames: number, chance: number }[]} [p.rolls] periodic rolls (a per-metre gain while moving; a rated gain's events)
 * @param {number[]} [p.perFrame] other gains as a chance each frame
 * @param {number} [p.phases] phases a periodic roll is averaged over
 * @returns {{ findShare, heldShare, ratingShare, heldAt, ratingAt, recordAt, recordRatingAt, castFrames, waitFrames, removalsPerSecond }}
 *   findShare: the share of casts that find Blur (they take +P1% and remove it); heldShare: Blur's share of the frames, read after each frame's gains
 *   (the time-averaged readers); ratingShare: the same weighted by the Blur Rating ÷ 100 (the per-Rating readers); heldAt[o] / ratingAt[o]: o frames
 *   after a cast, after that frame's gains; recordAt[o] / recordRatingAt[o]: what a record built then reads (RECORD_READS); castFrames the mean cast
 *   interval in frames.
 * The Blur Rating (buff 220's own records, proven: research/stealth-stab-blur-refresh-2026-12-07.md §1.2): a Blur that starts sets it to 100% of
 * max (762138); 481277 changes it by −10% of max every 1 s and removes Blur at 0 (a loss, so the Wait starts again); a gain while Blur is held is
 * refused (header stack mode 4), so it does not refill the Rating. Read: −10 at each whole second of the Blur's age (the first step 30 frames after
 * its start: inferred), its end after 10 s.
 */
export function stabBlurCycle({ castsPerSecond, waitSeconds = null, rolls = [], perFrame = [], phases = 24, warmCasts = 8, measureCasts = 48 } = {}) {
  if (!(castsPerSecond > 0)) return null;
  const interval = FRAMES_PER_SECOND / castsPerSecond;
  const waitFrames = Number.isFinite(waitSeconds) && waitSeconds >= 0 ? framesAtOrAfter(waitSeconds) : Infinity;
  const q = 1 - (perFrame || []).reduce((rest, value) => rest * (1 - Math.max(0, Math.min(1, Number(value) || 0))), 1);
  const liveRolls = (rolls || []).filter((roll) => roll.periodFrames > 0 && roll.chance > 0);
  const castAt = (k) => Math.ceil(k * interval - EPS);
  const firstMeasured = castAt(warmCasts), endFrame = castAt(warmCasts + measureCasts);
  const maxGap = Math.ceil(interval + 1);
  const phaseCount = liveRolls.length ? Math.max(1, phases) : 1;
  const rating = blurRatingAtAge;
  const lifeFrames = RATING_STEP > 0 ? Math.round(FRAMES_PER_SECOND / RATING_STEP) : Infinity;
  let found = 0, casts = 0, heldSum = 0, ratingSum = 0, frames = 0;
  const size = maxGap + 1, sums = { heldAt: new Array(size).fill(0), ratingAt: new Array(size).fill(0), recordAt: new Array(size).fill(0), recordRatingAt: new Array(size).fill(0) }, countAt = new Array(size).fill(0);
  for (let phase = 0; phase < phaseCount; phase += 1) {
    // Each roll's frames: phase × its period + j × period, on the first frame at or after (the distance collector runs once its 6 m are passed).
    const nextRoll = liveRolls.map((roll) => ({ roll, at: phase / phaseCount * roll.periodFrames }));
    // Blur held at engagement (walked up to the dummy), started at frame 0; each held part keeps the frame its Blur started.
    let held = [{ start: 0, mass: 1 }], lastCast = 0, k = 0, nextCast = castAt(0);
    const pending = [];
    const heldMass = () => held.reduce((sum, item) => sum + item.mass, 0);
    const heldRating = (frame) => held.reduce((sum, item) => sum + item.mass * rating(frame - item.start), 0);
    for (let frame = 0; frame < endFrame; frame += 1) {
      // Blur's own end at Rating 0 (481277): a loss.
      const ended = held.filter((item) => frame - item.start >= lifeFrames);
      if (ended.length) { held = held.filter((item) => frame - item.start < lifeFrames); pending.push({ loss: frame, mass: ended.reduce((sum, item) => sum + item.mass, 0) }); }
      // Timer stage: the Wait of a loss that ends now starts a fresh Blur.
      let back = 0;
      for (const item of pending) if (item.mass > 0 && frame - item.loss >= waitFrames) { back += item.mass; item.mass = 0; }
      if (back > 0) held.push({ start: frame, mass: back });
      // Skill stage: a cast that finds Blur removes it.
      if (frame === nextCast) {
        const mass = heldMass();
        if (frame >= firstMeasured) { found += mass; casts += 1; }
        if (mass > 0) pending.push({ loss: frame, mass });
        held = [];
        lastCast = frame;
        k += 1;
        nextCast = castAt(k);
      }
      const recordHeld = heldMass(), recordRating = heldRating(frame);
      // Gains: the rated gains and the rolls that land this frame (a gain while Blur is held is refused).
      let miss = 1 - q;
      for (const item of nextRoll) while (item.at < frame + 1 - EPS) { miss *= 1 - item.roll.chance; item.at += item.roll.periodFrames; }
      if (miss < 1) {
        let gained = 0;
        for (const item of pending) if (item.mass > 0) { const part = item.mass * (1 - miss); item.mass -= part; gained += part; }
        if (gained > 0) held.push({ start: frame, mass: gained });
      }
      for (let index = pending.length - 1; index >= 0; index -= 1) if (!(pending[index].mass > 1e-15)) pending.splice(index, 1);
      if (held.length > 64) held = held.filter((item) => item.mass > 1e-15);
      if (frame >= firstMeasured) {
        const nowHeld = heldMass(), nowRating = heldRating(frame);
        heldSum += nowHeld;
        ratingSum += nowRating;
        frames += 1;
        const offset = Math.min(maxGap, frame - lastCast);
        sums.heldAt[offset] += nowHeld;
        sums.ratingAt[offset] += nowRating;
        sums.recordAt[offset] += recordHeld;
        sums.recordRatingAt[offset] += recordRating;
        countAt[offset] += 1;
      }
    }
  }
  const average = (values) => {
    const table = values.map((sum, offset) => countAt[offset] > 0 ? sum / countAt[offset] : null);
    // Offsets no cast gap reached read the last one reached.
    for (let offset = 1; offset < table.length; offset += 1) if (table[offset] === null) table[offset] = table[offset - 1];
    return table.map((value) => value ?? 0);
  };
  const findShare = casts > 0 ? found / casts : 0;
  const after = average(sums.heldAt), afterRating = average(sums.ratingAt), before = average(sums.recordAt), beforeRating = average(sums.recordRatingAt);
  const afterGains = RECORD_READS === "afterGains";
  return { findShare, heldShare: frames > 0 ? heldSum / frames : 0, ratingShare: frames > 0 ? ratingSum / frames : 0, heldAt: after, ratingAt: afterRating, beforeGainsAt: before,
    recordAt: afterGains ? after : before, recordRatingAt: afterGains ? afterRating : beforeRating, castFrames: interval, waitFrames: Number.isFinite(waitFrames) ? waitFrames : null, removalsPerSecond: findShare * castsPerSecond };
}

/**
 * The Rating a held Blur has on average, ÷ 100, when Stab In The Back does not take it (F3 of research/build-30t-serpent-beam-audit-2-2026-12-22.md,
 * user-approved 2026-12-22): the same records, a fresh Blur at 100, −10 at each whole second of its age, a gain while it is held refused.
 *   refresh  Valerie's Night Stroll (537278 / 63845) puts a fresh Blur in its place on the first Blur gain attempt after its gate: X = T + Exp(λ), the
 *            interval src/blur-effects.js reads for Stealth Stab. Without it a Blur runs down to 0 in 10 s and ends (481277), 55 on average.
 *   gains    points of Rating on their own clock ({ points, periodSeconds }: Folklore of Locking Fingers' +9 every second in the right Ring slot,
 *            739127744, node 206 1 s and node 627; "Gains N points of Blur Rating for every M m of movement", 582751), never past 100, each at every
 *            phase against the Blur's own seconds alike.
 * Returns { ratingShare, lifeSeconds }: lifeSeconds the time from one fresh Blur to the next, or to its own end (null: it never ends).
 */
const renewals = new Map();
export function renewedBlurRating({ gateSeconds = null, attemptsPerSecond = null, gains = [] } = {}) {
  const refreshed = Number.isFinite(gateSeconds) && attemptsPerSecond > 0, live = (gains || []).filter((gain) => gain.points > 0 && gain.periodSeconds > 0);
  const key = JSON.stringify([refreshed ? [gateSeconds, attemptsPerSecond === Infinity ? "held" : attemptsPerSecond] : null, live.map((gain) => [gain.points, gain.periodSeconds])]);
  if (renewals.has(key)) return renewals.get(key);
  // The time a Blur is still the same one within a frame [f, f + 1), as a share of the frame.
  const gateFrames = refreshed ? gateSeconds * FRAMES_PER_SECOND : Infinity, rate = refreshed ? attemptsPerSecond / FRAMES_PER_SECOND : 0;
  const alive = (frame) => {
    const before = Math.max(0, Math.min(1, gateFrames - frame));
    if (before >= 1 || rate === Infinity) return before;
    const from = Math.max(0, frame + before - gateFrames), to = Math.max(0, frame + 1 - gateFrames);
    return before + (Math.exp(-rate * from) - Math.exp(-rate * to)) / rate;
  };
  const horizon = 600 * FRAMES_PER_SECOND, phases = live.length ? FRAMES_PER_SECOND : 1;
  let time = 0, sum = 0, endless = false;
  for (let phase = 0; phase < phases; phase += 1) {
    const next = live.map((gain, index) => ((phase + 0.5) / phases + index * 0.618034) % 1 * gain.periodSeconds * FRAMES_PER_SECOND);
    let rating = 100;
    for (let frame = 0; ; frame += 1) {
      if (frame > 0 && frame % FRAMES_PER_SECOND === 0) rating -= 100 * RATING_STEP;
      if (!(rating > 1e-9)) break;
      live.forEach((gain, index) => { while (next[index] < frame + 1) { rating = Math.min(100, rating + gain.points); next[index] += gain.periodSeconds * FRAMES_PER_SECOND; } });
      const share = alive(frame);
      if (share < 1e-12) break;
      if (frame >= horizon) { endless = !refreshed; break; }
      time += share;
      sum += share * rating / 100;
    }
  }
  const out = { ratingShare: time > 0 ? sum / time : 1, lifeSeconds: endless ? null : time / phases / FRAMES_PER_SECOND };
  if (renewals.size > 200) renewals.clear();
  renewals.set(key, out);
  return out;
}

/** Blur a record built `offset` frames after the last Main Skill cast reads (`recordAt`; the table's last entry past its end). */
export function blurHeldAtOffset(cycle, offset) {
  const table = cycle?.recordAt || cycle?.heldAt || [];
  if (!table.length) return 1;
  const index = Math.max(0, Math.min(table.length - 1, Math.round(Number(offset) || 0)));
  return table[index];
}

/**
 * A record a Main Skill cast builds `offset` frames after the cast, relative to the ledger's held share `ledgerShare`: (1 + (R − 1) × B(o)) ÷ (1 +
 * (R − 1) × ledgerShare), R the record's value with Blur held over its value without (its Blur lines on or off together).
 */
export function blurRecordFactor(cycle, offset, ratio, ledgerShare) {
  if (!(ratio > 0) || ratio === 1) return 1;
  const held = blurHeldAtOffset(cycle, offset);
  return (1 + (ratio - 1) * held) / (1 + (ratio - 1) * ledgerShare);
}
