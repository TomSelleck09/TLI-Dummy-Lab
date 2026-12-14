// Demolisher Charges gained as events on the server's frames, and the skills an Activation Medium: Demolisher casts on them (Thea Groundshaker audit F6,
// user-approved 2026-12-13; research/build-thea-groundshaker-audit-2026-12-12.md §5).
//
// Activation Medium: Demolisher, record 420453504: a collector (node 612, data type 11000110, value 1) on your Demolisher Charges gained runs node 2320,
// which casts the supported skill (checkCD) behind node 206's 0.1 s. So the skill is cast when a charge is GAINED, if the gate is open and the skill is
// ready: not on a clock of its own. The skill's stored charges (src/max-charges.js) are spent one per cast and recover one per effective cooldown on one
// timer, which runs on while a cast waits for the next charge: with one charge the casts snap up to the charge grid (a 4.02 s cooldown on a charge every
// 0.5 s casts every 4.5 s), with more they keep the cooldown's long-run rate.
//
// The charge itself restores only while none is held (src/demolisher-charge-walk.js), faster while Raging Warcry's buff is up (its row 975432), and each
// restored charge may cast Raging Warcry: one deterministic walk of both. The closed form (the buff's share at the Demolisher skill's uses and over time,
// the share of uses that find a charge) and the opening schedule read this walk, and the tick engine runs the same caster (`createEventCaster`) from its
// live charge gauge, so the two cast on the same frames.
//
// One frame, in the engine's stage order (src/tick-engine.js): the casters' recharge timers; the gauge (a whole charge is a gain, and a gain casts);
// charges gained on your other skills' uses; then the uses, which read the buff and spend the charge. A cast takes effect on the gain's own frame, with no
// use time (a triggered cast; the collector's run a frame later is not counted: inferred). Of several Demolisher skills each holds its own charge and
// every gain is an event.
//
// Streams beside the first one have no known phase: the steady shares average a fixed set of phases, as src/demolisher-charge-walk.js does; the opening
// schedule is the first of them.
import { PHASE_STEPS } from "./demolisher-charge-walk.js";

const TICKS_PER_SECOND = 30, EPS = 1e-9;
// The engine's timer classes (src/tick-engine.js, which only its own seam may import; tests/demolisher-event-casts.test.js holds the two together): a fixed
// node gate on the nearest whole frame, a cooldown or a buff's end on the first frame at or after its time.
export const gateFramesOf = (seconds) => Math.max(1, Math.round(seconds * TICKS_PER_SECOND));
export function framesAtOrAfter(seconds) {
  let frames = Math.ceil(seconds * TICKS_PER_SECOND);
  while (frames > 0 && (frames - 1) / TICKS_PER_SECOND >= seconds) frames -= 1;
  while (frames / TICKS_PER_SECOND < seconds) frames += 1;
  return frames;
}
export const DEMOLISHER_MEDIUM_GATE_SECONDS = 0.1;
// The steady window: 100 s to 700 s, the long run the follower's ring values are read over (src/follower-model.js).
export const STEADY_FROM_FRAME = 100 * TICKS_PER_SECOND, STEADY_TO_FRAME = 700 * TICKS_PER_SECOND;
const PHASES = 24;

/**
 * The caster of one event-triggered skill: `cast(frame)` on an event, in frame order; null when its gate is shut or no charge is stored.
 * @param {object} p { cooldownSeconds (null: none), maxCharges, gateSeconds, ownStacks ({ cap, seconds }: src/empower-buffs.js ownEffectStacks),
 *   levelAt(seconds, stacks): the buff's level at a cast (its Effect then ÷ the mean one) }
 */
export function createEventCaster({ cooldownSeconds = null, maxCharges = 1, gateSeconds = DEMOLISHER_MEDIUM_GATE_SECONDS, ownStacks = null, levelAt = null } = {}) {
  const gate = gateSeconds > 0 ? gateFramesOf(gateSeconds) : 0, recharge = cooldownSeconds > 0 ? Math.max(1, framesAtOrAfter(cooldownSeconds)) : 0, most = Math.max(1, Math.floor(maxCharges || 1));
  let charges = most, timer = null, last = null, stacks = 0;
  // One timer: a charge is back on the first frame at or after its cooldown, and the timer starts again there while one is missing.
  const settle = (frame) => { while (timer !== null && frame - timer >= recharge) { charges += 1; timer = charges < most ? timer + recharge : null; } };
  return {
    cast(frame) {
      settle(frame);
      if (charges < 1 || (last !== null && frame - last < gate)) return null;
      if (recharge > 0) { charges -= 1; if (timer === null) timer = frame; }
      // Each cast adds a stack and renews them all; a gap of their duration or more has lost them.
      if (ownStacks) stacks = Math.min(ownStacks.cap, (last !== null && frame - last < framesAtOrAfter(ownStacks.seconds) ? stacks : 0) + 1);
      last = frame;
      return { frame, stacks, level: levelAt ? levelAt(frame / TICKS_PER_SECOND, stacks) : 1 };
    },
    /** A flat "−X s Cooldown" (the engine's reduceCooldowns). */
    credit(seconds) { if (timer !== null) timer -= seconds * TICKS_PER_SECOND; }
  };
}

const streamsOf = (skill) => skill.streams.filter((stream) => stream.intervalFrames > 0 && Number.isFinite(stream.intervalFrames));
const walkCache = new Map();

/**
 * The walk of every Demolisher skill's charge.
 * @param {object} p
 * @param {object[]} p.skills { key, baseSeconds, staticPercent, streams: [{ intervalFrames, size }], firstUseSeconds (of the first stream), gains:
 *   [{ gateFrames, intervals }], opensCharged }
 * @param {object[]} p.feedback what raises the restoration while it is up: an event caster's buff { signature, percent (at level 1), durationSeconds,
 *   create() } or a buff on a clock of its own { signature, percent, clockAt(seconds) → level }
 * @returns {{ gains: number[], uses: Map<string, { frames: number[], charged: boolean[] }>, casts: object[][] }[]} one run per phase; frames from
 *   engagement (1 is the first), up to STEADY_TO_FRAME; `casts`: each event feedback's casts
 */
export function walkDemolisherCharges({ skills = [], feedback = [] } = {}) {
  const key = feedback.every((item) => item.signature) ? JSON.stringify([skills, feedback.map((item) => [item.signature, item.percent, item.durationSeconds ?? null])]) : null;
  if (key && walkCache.has(key)) return walkCache.get(key);
  const several = skills.reduce((total, skill) => total + streamsOf(skill).length + (skill.gains || []).reduce((sum, gain) => sum + gain.intervals.length, 0), 0) > 1;
  const runs = Array.from({ length: several ? PHASES : 1 }, (_, phase) => walkRun(skills, feedback, phase));
  if (key) { if (walkCache.size > 60) walkCache.clear(); walkCache.set(key, runs); }
  return runs;
}

function walkRun(skills, feedback, phase) {
  let unphased = 0;
  const offsetOf = (every) => { const step = PHASE_STEPS[unphased % PHASE_STEPS.length]; unphased += 1; return ((0.5 + (phase + 1) * step) % 1) * every; };
  const clock = (first, every) => ({ first, every, k: 0, next: Math.max(1, Math.ceil(first - 1e-6)) });
  const advance = (item) => { item.k += 1; item.next = Math.max(item.next, Math.ceil(item.first + item.k * item.every - 1e-6)); };
  const states = skills.map((skill, index) => ({
    skill, held: skill.opensCharged !== false, progress: 0,
    streams: streamsOf(skill).map((stream, at) => clock(index === 0 && at === 0 ? (skill.firstUseSeconds >= 0 ? skill.firstUseSeconds * TICKS_PER_SECOND : stream.intervalFrames) : offsetOf(stream.intervalFrames), stream.intervalFrames)),
    gains: (skill.gains || []).map((gain) => ({ gateFrames: gain.gateFrames, last: -Infinity, streams: gain.intervals.filter((every) => every > 0 && Number.isFinite(every)).map((every) => clock(offsetOf(every), every)) })),
    frames: [], charged: []
  }));
  const boosts = feedback.map((item) => ({ item, caster: item.create?.() ?? null, frames: item.durationSeconds > 0 ? framesAtOrAfter(item.durationSeconds) : 0, from: Infinity, until: -Infinity, level: 0, casts: [] }));
  const gains = [];
  const gain = (frame) => {
    gains.push(frame);
    for (const boost of boosts) { const cast = boost.caster?.cast(frame); if (cast) { boost.casts.push(cast); boost.from = frame; boost.until = frame + boost.frames; boost.level = cast.level; } }
  };
  for (let frame = 1; frame <= STEADY_TO_FRAME; frame += 1) {
    // The buff still counts for the gauge on the frame it runs out (the Affix stage comes before the Buff stage).
    let bonus = 0;
    for (const boost of boosts) bonus += boost.item.percent * (boost.item.clockAt ? boost.item.clockAt(frame / TICKS_PER_SECOND) : frame > boost.from && frame <= boost.until ? boost.level : 0);
    for (const state of states) {
      if (state.held) { state.progress = 0; continue; }
      state.progress += Math.max(0, 1 + (state.skill.staticPercent + bonus) / 100) / (TICKS_PER_SECOND * state.skill.baseSeconds);
      if (state.progress < 1 - EPS) continue;
      state.progress = 0; state.held = true;
      gain(frame);
    }
    for (const state of states) for (const line of state.gains) for (const stream of line.streams) while (stream.next <= frame) {
      advance(stream);
      if (frame - line.last < line.gateFrames) continue;
      line.last = frame;
      if (!state.held) { state.held = true; state.progress = 0; gain(frame); }
    }
    for (const state of states) for (const stream of state.streams) while (stream.next <= frame) {
      advance(stream);
      state.frames.push(frame); state.charged.push(state.held);
      // A use that finds no whole charge spends nothing and keeps the progress.
      if (state.held) { state.held = false; state.progress = 0; }
    }
  }
  return { gains, uses: new Map(states.map((state) => [state.skill.key, { frames: state.frames, charged: state.charged }])), casts: boosts.map((boost) => boost.casts) };
}

/** One skill's charge figures over the steady window, the runs averaged: as src/demolisher-charge-walk.js demolisherChargeShare returns them. */
export function demolisherShareOf(runs, skill) {
  const castsPerFrame = streamsOf(skill).reduce((total, stream) => total + (stream.size > 0 ? stream.size : 1) / stream.intervalFrames, 0);
  let consumes = 0, uses = 0, frames = 0, held = 0;
  for (const run of runs) {
    const own = run.uses.get(skill.key), recent = [];
    let first = null, last = null, spent = 0, count = 0, countAtLast = 0;
    own?.frames.forEach((frame, index) => {
      const steady = frame > STEADY_FROM_FRAME, { linger } = skill;
      if (steady && first !== null) count += 1;
      if (!own.charged[index]) return;
      while (linger && recent.length && frame - recent[0] >= linger.joinFrames + linger.lifeFrames) recent.shift();
      // Counted from one consuming use to the last, so a steady pattern reads exactly.
      if (steady && first === null) first = frame;
      else if (steady) { spent += 1; countAtLast = count; last = frame; if (linger) held += recent.filter((at) => frame - at >= linger.joinFrames).length; }
      if (linger) recent.push(frame);
    });
    if (spent > 0) { consumes += spent; uses += countAtLast; frames += last - first; }
  }
  const alone = streamsOf(skill).length === 1;
  const consumesPerFrame = alone ? (uses > 0 ? consumes / uses : 0) / streamsOf(skill)[0].intervalFrames : frames > 0 ? consumes / frames : 0;
  return { share: castsPerFrame > 0 ? consumesPerFrame / castsPerFrame : 0, consumesPerFrame, standing: consumes > 0 ? held / consumes : 0 };
}

/** The casts of one event caster on each run's gains: [{ frame, stacks, level }][]. */
export const castsOnGains = (runs, create) => runs.map((run) => { const caster = create(); return run.gains.flatMap((frame) => { const cast = caster.cast(frame); return cast ? [cast] : []; }); });

/**
 * How much of a cast's buff (`durationSeconds`, its level fixed at the cast) is up over the steady window, the runs averaged: over time, and at the uses of the
 * given skills (what their hits read; a buff cast on a charge grid covers whole uses, not its share of the time).
 * @returns {{ uptime, level, atUses: { uptime, level }, bySkill, casts, gapSeconds, firstSeconds }} level: the time (use) average of level × up; bySkill:
 *   skill key → the level at its uses, at the ones that spend a charge and, weighed by the earlier entities standing then, at its re-activations
 *   (the buff raises the restoration, so a use that finds a charge finds the buff up more often than another)
 */
export function castsUptime(runs, castRuns, durationSeconds, skills = []) {
  const life = framesAtOrAfter(durationSeconds), span = STEADY_TO_FRAME - STEADY_FROM_FRAME;
  let up = 0, level = 0, uses = 0, upUses = 0, levelUses = 0, casts = 0, gaps = 0, gapFrames = 0;
  const sums = new Map(skills.map((skill) => [skill.key, { uses: 0, level: 0, charged: 0, chargedLevel: 0, standing: 0, standingLevel: 0 }]));
  runs.forEach((run, index) => {
    const list = castRuns[index];
    list.forEach((cast, at) => {
      const end = Math.min(cast.frame + life, list[at + 1]?.frame ?? Infinity, STEADY_TO_FRAME), held = Math.max(0, end - Math.max(cast.frame, STEADY_FROM_FRAME));
      up += held; level += held * cast.level;
      if (cast.frame >= STEADY_FROM_FRAME) { casts += 1; if (list[at + 1]) { gaps += 1; gapFrames += list[at + 1].frame - cast.frame; } }
    });
    for (const { key, linger } of skills) {
      const own = run.uses.get(key), total = sums.get(key), recent = [];
      let at = -1;
      own?.frames.forEach((frame, use) => {
        while (at + 1 < list.length && list[at + 1].frame <= frame) at += 1;
        const charged = own.charged[use], now = at >= 0 && frame < list[at].frame + life ? list[at].level : 0;
        while (linger && recent.length && frame - recent[0] >= linger.joinFrames + linger.lifeFrames) recent.shift();
        const standing = charged && linger ? recent.filter((from) => frame - from >= linger.joinFrames).length : 0;
        if (charged && linger) recent.push(frame);
        if (frame <= STEADY_FROM_FRAME) return;
        uses += 1; total.uses += 1; total.level += now; levelUses += now;
        if (now > 0) upUses += 1;
        if (charged) { total.charged += 1; total.chargedLevel += now; total.standing += standing; total.standingLevel += standing * now; }
      });
    }
  });
  const bySkill = Object.fromEntries([...sums].filter(([, total]) => total.uses > 0).map(([key, total]) => [key, { uses: total.level / total.uses, charged: total.charged > 0 ? total.chargedLevel / total.charged : 0, reactivated: total.standing > 0 ? total.standingLevel / total.standing : 0 }]));
  const time = runs.length * span;
  return { uptime: up / time, level: level / time, atUses: uses > 0 ? { uptime: upUses / uses, level: levelUses / uses } : { uptime: up / time, level: level / time }, bySkill, casts: casts / runs.length,
    gapSeconds: gaps > 0 ? gapFrames / gaps / TICKS_PER_SECOND : null, firstSeconds: castRuns[0]?.[0] ? castRuns[0][0].frame / TICKS_PER_SECOND : null };
}

/** A cast buff's steps schedule (src/timed-effects.js) from engagement: its level from each cast's frame, 0 once it has run out. */
export function castsSchedule(casts = [], durationSeconds, { sustained = 0, horizonSeconds = 120 } = {}) {
  const life = framesAtOrAfter(durationSeconds), points = [[0, 0]];
  casts.forEach((cast, at) => {
    if (cast.frame >= horizonSeconds * TICKS_PER_SECOND) return;
    points.push([cast.frame / TICKS_PER_SECOND, cast.level]);
    if (!(casts[at + 1]?.frame <= cast.frame + life)) points.push([(cast.frame + life) / TICKS_PER_SECOND, 0]);
  });
  return { kind: "steps", points, sustained };
}
