// The Demolisher Charge on the server's frames (12 T Rosa Groundshaker audit F3, 2026-12-12; research/build-12t-groundshaker-audit-2026-12-12.md §5).
//
// The rule (game text "Time is only recorded when a Demolisher Skill currently has no Demolisher Charges"; SS14 client, proven: the energy
// update 0x141f3edb0 runs once a frame, while the whole part is under the max, current += base rate × (1 + field 2403020 ÷ 100) × frame time;
// 0x141df38c0 clamps it to [0, max] after every change; a cast spends the whole part, nothing at 0: 0x141ddf710). So with one charge held at most:
// - restoration runs only while no charge is held, from the cast that spent the last one; it is whole after F = 30 × base ÷ (1 + R) frame
//   updates, read at the first whole frame at or after F;
// - a cast that finds no whole charge spends nothing and keeps the progress;
// - a charge gained on another event (record 168890, addRank 1) is clamped to 1: lost while one is held, and it voids the restoration's progress.
// One periodic stream of uses N frames apart therefore finds a charge on one use in ceil(F ÷ N): nothing is gained between "every second use" and
// "every use", and a rate ratio min(1, N ÷ F) overstates it. Between two casts N frames apart there are N updates whichever of cast and update
// comes first in a frame, so the tie does not matter.
//
// The closed form covers one stream on a whole number of frames; every other case walks its own events (the k-th use of a stream of interval I
// at the first whole frame at or after (phase + k) × I, the engine's carry convention: CAST_OVERSHOOT_RULE). The phases of several streams
// against each other are not known: they are averaged over a fixed low-discrepancy set, so streams on a common grid read as their
// incommensurate neighbours do and a small change of one interval does not swing the result.

const FRAMES_PER_SECOND = 30;
const EPS = 1e-9;
const WALK_USES = 240, WALK_PHASES = 24, BURN_IN_USES = 12, SINGLE_USES = 6000, MIN_CONSUMES = 60, MAX_USES = 24000;
// Fractions of the generalized golden ratio sequences: one step per stream beside the first.
export const PHASE_STEPS = [0.7548776662466927, 0.5698402909980532, 0.8191725133961645, 0.6710436067037893, 0.5497004779019703, 0.4502995220980298];

/** Whole frame updates until an empty charge is whole: the first frame at or after F (exactly +500% on 3 s is 15 frames, float noise aside). */
export function demolisherReadyFrames(baseSeconds, restorationPercent = 0) {
  const frames = FRAMES_PER_SECOND * baseSeconds / Math.max(EPS, 1 + restorationPercent / 100);
  return Math.max(1, Math.ceil(frames - EPS * Math.max(1, frames)));
}

// Earlier consuming casts whose lingering entity is up at a consuming cast: the entity joins `joinFrames` after its cast and stands `lifeFrames`.
const standing = (gap, linger) => gap >= linger.joinFrames && gap < linger.joinFrames + linger.lifeFrames;

const frameOf = (value) => Math.ceil(value - 1e-6);
const cache = new Map();

/**
 * The share of a Demolisher skill's uses that find a whole charge.
 * @param {object} p
 * @param {number} p.readyFrames demolisherReadyFrames
 * @param {{ intervalFrames: number, size?: number }[]} p.streams the skill's own use streams; `size` casts that land together (a burst spends at most
 *   one charge, on its first cast)
 * @param {{ gateFrames: number, intervals: number[] }[]} [p.gains] charges gained on other skills' uses: each line's use streams (frames apart) behind one gate
 * @param {{ lifeFrames: number, joinFrames: number }} [p.linger] entities a consuming cast leaves (Groundshaker's lingering fissures)
 * @returns {{ share, consumesPerFrame, standing }} share: consuming casts ÷ casts; standing: earlier entities up at a consuming cast, on average
 */
export function demolisherChargeShare({ readyFrames, streams = [], gains = [], linger = null }) {
  const uses = streams.filter((stream) => stream.intervalFrames > 0 && Number.isFinite(stream.intervalFrames)).map((stream) => ({ intervalFrames: stream.intervalFrames, size: stream.size > 0 ? stream.size : 1 }));
  const castsPerFrame = uses.reduce((total, stream) => total + stream.size / stream.intervalFrames, 0);
  if (!(castsPerFrame > 0)) return { share: 0, consumesPerFrame: 0, standing: 0 };
  const gained = gains.map((gain) => ({ gateFrames: gain.gateFrames, intervals: (gain.intervals || []).filter((value) => value > 0 && Number.isFinite(value)) })).filter((gain) => gain.intervals.length);
  if (uses.length === 1 && !gained.length && Math.abs(uses[0].intervalFrames - Math.round(uses[0].intervalFrames)) < 1e-6) {
    const gap = Math.max(1, Math.round(uses[0].intervalFrames)) * Math.ceil(readyFrames / Math.max(1, Math.round(uses[0].intervalFrames)));
    let count = 0;
    if (linger) for (let k = 1; k * gap < linger.joinFrames + linger.lifeFrames; k += 1) if (standing(k * gap, linger)) count += 1;
    return { share: 1 / (gap * castsPerFrame), consumesPerFrame: 1 / gap, standing: count };
  }
  const key = JSON.stringify([readyFrames, uses, gained, linger]);
  let found = cache.get(key);
  if (!found) {
    const walked = walk({ readyFrames, uses, gained, linger });
    const consumesPerFrame = walked.perCast !== null ? walked.perCast * castsPerFrame : walked.perFrame;
    found = { share: consumesPerFrame / castsPerFrame, consumesPerFrame, standing: walked.standing };
    if (cache.size > 500) cache.clear();
    cache.set(key, found);
  }
  return found;
}

function walk({ readyFrames, uses, gained, linger }) {
  const sources = [...uses.map((stream) => ({ every: stream.intervalFrames, size: stream.size, use: true })), ...gained.flatMap((gain, index) => gain.intervals.map((every) => ({ every, gain: index })))];
  const alone = sources.length === 1, phases = alone ? 1 : WALK_PHASES, fastest = Math.min(...uses.map((stream) => stream.intervalFrames));
  const usesNeeded = Math.min(MAX_USES, Math.max(alone ? SINGLE_USES : WALK_USES, Math.ceil(MIN_CONSUMES * readyFrames / fastest)));
  const burnIn = BURN_IN_USES * Math.max(fastest, readyFrames), horizon = burnIn + usesNeeded * fastest;
  // Counted from one consuming cast to the last, so a steady pattern reads exactly: a stream alone per cast (one in N, not one in N less the run's
  // edges), several sources per frame.
  let consumes = 0, casts = 0, frames = 0, held = 0;
  for (let p = 0; p < phases; p += 1) {
    // The next event of each source; the first stream keeps phase 0, the others a fixed fraction of their own interval.
    const next = sources.map((source, index) => { const offset = index === 0 ? 0 : (0.5 + (p + 1) * PHASE_STEPS[(index - 1) % PHASE_STEPS.length]) % 1; return { ...source, offset, k: 0, frame: frameOf(offset * source.every) }; });
    const lastPass = gained.map(() => -Infinity), recent = [];
    let spentAt = 0, charged = true, made = 0, from = null, last = null, spent = 0;
    for (;;) {
      // Gains land before the uses of the same frame (a use's effects before the frame's hits, as on the loop).
      let event = next[0];
      for (const item of next) if (item.frame < event.frame || (item.frame === event.frame && event.use && !item.use)) event = item;
      const frame = event.frame;
      if (frame > horizon) break;
      event.k += 1;
      event.frame = Math.max(frame, frameOf((event.offset + event.k) * event.every));
      if (!event.use) {
        if (frame - lastPass[event.gain] >= gained[event.gain].gateFrames) { lastPass[event.gain] = frame; charged = true; }
        continue;
      }
      made += event.size;
      if (!charged && frame - spentAt < readyFrames) continue;
      charged = false; spentAt = frame;
      if (frame > burnIn) {
        if (from === null) from = { made, frame };
        else { spent += 1; last = { made, frame }; if (linger) held += recent.filter((at) => standing(frame - at, linger)).length; }
      }
      if (linger) { recent.push(frame); while (recent.length && frame - recent[0] >= linger.joinFrames + linger.lifeFrames) recent.shift(); }
    }
    if (spent > 0) { consumes += spent; casts += last.made - from.made; frames += last.frame - from.frame; }
  }
  return { perCast: alone ? (casts > 0 ? consumes / casts : 0) : null, perFrame: frames > 0 ? consumes / frames : 0, standing: consumes > 0 ? held / consumes : 0 };
}

/**
 * The share with Restoration Speed that is up only part of the time (Raging Warcry's buff below 100% uptime): the on and off states are read
 * apart and averaged, never the Restoration Speed before the threshold. Their windows are read as independent of the uses (an approximation at
 * the window's edges).
 * @param {{ baseSeconds, staticPercent, timed: { fullPercent, uptime }[], streams, gains, linger }} p
 * @returns {{ share, consumesPerFrame, standing, readyFrames, states }} readyFrames: the mean time to a whole charge (per charge, over the states)
 */
export function demolisherChargeStates({ baseSeconds, staticPercent = 0, timed = [], streams = [], gains = [], linger = null }) {
  let states = [{ weight: 1, percent: staticPercent }];
  for (const line of timed) {
    const uptime = Math.max(0, Math.min(1, line.uptime));
    states = states.flatMap((state) => [{ weight: state.weight * uptime, percent: state.percent + line.fullPercent }, { weight: state.weight * (1 - uptime), percent: state.percent }]).filter((state) => state.weight > 1e-12);
  }
  const read = states.map((state) => { const readyFrames = demolisherReadyFrames(baseSeconds, state.percent); return { ...state, readyFrames, ...demolisherChargeShare({ readyFrames, streams, gains, linger }) }; });
  const total = (pick) => read.reduce((sum, state) => sum + state.weight * pick(state), 0);
  const consumesPerFrame = total((state) => state.consumesPerFrame);
  return { share: read.length === 1 ? read[0].share : total((state) => state.share), consumesPerFrame, standing: read.length === 1 ? read[0].standing : consumesPerFrame > 0 ? total((state) => state.consumesPerFrame * state.standing) / consumesPerFrame : 0, readyFrames: read.length === 1 ? read[0].readyFrames : 1 / total((state) => 1 / state.readyFrames), states: read };
}
