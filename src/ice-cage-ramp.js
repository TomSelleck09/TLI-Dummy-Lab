// Ice Puppet's Ice Cage on the dummy: its stacks over time (CLAUDE.md: in the 5 s / 20 s windows the dummy starts clean, so its
// debuffs build from zero).
//
// In-game tooltip at Ice Puppet Lv2 (user, 2026-10-13): "Focus energy to create an ice prison Near yourself and the Pact
// Holder, which debuffs Frostbitten enemies inside every second and makes them take +10% additional Cold Damage, up to 4
// stacks, for 6s. Cooldown: 10s".
//
// Game records (proven; research/remediation-cap-census-2026-11-21.md row 1, 2026-11-22): Split 552980 (stone 80030) stands 6 s and
// its timer pulses 6 times 1 s apart from 0 s, each pulse struct 428666 adding 1 stack of buff 100020 for 6 s. Buff 100020 is cap 4 with
// refresh rule 1: a new stack renews every stack held (research/blessing-refresh-recheck-2026-12-13.md, client, proven). Inferred: struct
// 428666 reaches the same add routine as node 301. (2026-11-22 to 2026-12-13 each stack was read on its own 6 s, 3.2 on average.)
//
// One cast (t = 0, then every cooldown; the cast timing stays provisional, open question pact-spirit-skill-timing) gives 1, 2, 3 and from
// its fourth pulse 4 stacks; the last pulse, at 5 s, keeps them to 11 s, and the next cast's first pulse comes at 10 s: 4 stacks for good,
// the sustained level the ledgers hold. A cooldown of 11 s or more lets them lapse. The windows and the recount read the same walk (a
// "steps" schedule, src/timed-effects.js), as a factor relative to that sustained level (src/combat-states.js derives the line).
//
// The stacks multiply (2026-12-13): the +X% additional Cold Damage taken is in the buff's first effect list, which the client writes once per
// stack, so n stacks are (1 + X)^n (research/buff-stack-form-trace-2026-12-13.md, proven; they were added before, +40% for the ×1.4641 of 4 at 10%).
// Every average (a cooldown that lets them lapse, a window) is of those values, never of the stacks.
import { refreshTimeline } from "./blessing-layers.js";
import { hitTypeShares, partFactorAt, scheduleLevelAt, sustainedLevel, timedBoundaries, timedWindowFactor, TIMED_EFFECT_HORIZON_SECONDS } from "./timed-effects.js";

export const ICE_CAGE_STACK_INTERVAL_SECONDS = 1;
// Split 552980: 6 pulses, 1 s apart from 0 s (the prison stands 6 s).
export const ICE_CAGE_PULSES = 6;
export const ICE_CAGE_LAYER_SECONDS = 6;
export const ICE_CAGE_COOLDOWN_SECONDS = 10;
const EPS = 1e-9;
const round9 = (value) => Math.round(value * 1e9) / 1e9;

const cageParams = (cage) => {
  const value = typeof cage === "number" ? { stacks: cage } : cage || {};
  const positive = (number, fallback) => (Number(number) > 0 ? Number(number) : fallback);
  return {
    maxStacks: Math.max(0, Math.floor(Number(value.stacks) || 0)),
    layerSeconds: positive(value.layerSeconds, ICE_CAGE_LAYER_SECONDS),
    pulses: Math.max(1, Math.floor(positive(value.pulses, ICE_CAGE_PULSES))),
    pulseIntervalSeconds: positive(value.pulseIntervalSeconds, ICE_CAGE_STACK_INTERVAL_SECONDS),
    cooldownSeconds: positive(value.cooldownSeconds, ICE_CAGE_COOLDOWN_SECONDS)
  };
};

/**
 * The prison's stacks walked in time: a cast at t = 0 and every cooldown, each pulse one stack more, up to the cap, renewing them all (src/blessing-layers.js
 * refreshTimeline: a pulse exactly one duration after the last finds them gone). Returns the level after every change, [[t, stacks], …] up to
 * `horizon` + one cycle, and the long-run average over one cooldown of `worthOf(stacks)` (the stacks themselves by default).
 */
export function iceCageLayerWalk(cage, horizon = TIMED_EFFECT_HORIZON_SECONDS, worthOf = (stacks) => stacks) {
  const { maxStacks, layerSeconds, pulses, pulseIntervalSeconds, cooldownSeconds } = cageParams(cage);
  if (!maxStacks) return { points: [], sustained: 0 };
  const end = Math.max(horizon, maxStacks * cooldownSeconds) + cooldownSeconds + layerSeconds;
  const adds = [];
  for (let cast = 0; cast <= end + EPS; cast += cooldownSeconds) for (let pulse = 0; pulse < pulses; pulse += 1) adds.push(cast + pulse * pulseIntervalSeconds);
  adds.sort((a, b) => a - b);
  const { stacksAt, ends } = refreshTimeline(adds, { durationSeconds: layerSeconds, maxStacks });
  // One point per change of level.
  const points = [];
  for (const time of [...adds, ...ends].sort((a, b) => a - b)) { const level = stacksAt(time); if (!points.length || points[points.length - 1][1] !== level) points.push([round9(time), level]); }
  // The long-run level: the average over one cooldown cycle once the stacks have built up (every cast adds at least one).
  const start = maxStacks * cooldownSeconds;
  const schedule = { kind: "steps", points, sustained: 0 };
  const edges = [start, ...points.map(([at]) => at).filter((at) => at > start + EPS && at < start + cooldownSeconds - EPS), start + cooldownSeconds];
  let total = 0;
  for (let index = 0; index + 1 < edges.length; index += 1) total += worthOf(scheduleLevelAt(schedule, (edges[index] + edges[index + 1]) / 2)) * (edges[index + 1] - edges[index]);
  return { points: points.map(([at, stacks]) => [at, worthOf(stacks)]), sustained: Math.round(total / cooldownSeconds * 1e9) / 1e9 };
}


/** The Ice Cage's schedule: its walk as a "steps" schedule, `sustained` the long-run average (4 at a 10 s cooldown). */
export function iceCageSchedule(cage) {
  const { points, sustained } = iceCageLayerWalk(cage);
  return { kind: "steps", points, sustained };
}

/**
 * The Cold Damage taken the stacks are worth, as a fraction: one factor per stack, (1 + perStackPercent ÷ 100)^stacks − 1, walked as the stacks are;
 * `sustained` the long-run average of those values (what the ledger line holds).
 */
export function iceCageValueSchedule(cage, perStackPercent = cage?.perStackPercent) {
  const base = 1 + (Number(perStackPercent) || 0) / 100;
  const { points, sustained } = iceCageLayerWalk(cage, undefined, (stacks) => base ** stacks - 1);
  return { kind: "steps", points, sustained };
}

/** Stacks on the dummy at `time` seconds from engagement (`cage` a cage summary, or its stack cap with the record's timing). */
export function iceCageStacksAt(time, cage) {
  if (!(time >= 0)) return 0;
  return scheduleLevelAt(iceCageSchedule(cage), time);
}

/** The long-run average stacks of one prison (the sustained level the ledgers hold). */
export const iceCageHeldStacks = (cage) => sustainedLevel(iceCageSchedule(cage));

const activeCages = (cages) => (cages || []).filter((cage) => cage && cage.active && cage.perStackPercent > 0 && cage.stacks > 0);

/** The active cages as timed-effect parts: one multiplier each on Cold damage, hits and DoTs. */
export const iceCageParts = (cages) => activeCages(cages).map((cage) => ({ type: "Cold", reach: "all", percent: 100, schedule: iceCageValueSchedule(cage) }));

/** Cold damage factor at `time` relative to the sustained value: Π (1 + p)^k(t) ÷ the long-run average of (1 + p)^k. */
export function iceCageFactorAt(cages, time) {
  return iceCageParts(cages).reduce((factor, part) => factor * partFactorAt(part, time), 1);
}

/** Times inside (0, ∞) where the factor changes (stack gains and losses), sorted. */
export function iceCageBoundaries(cages) {
  return timedBoundaries(iceCageParts(cages));
}

/** Time average of the relative Cold factor over [0, seconds) (exact: piecewise constant). 1 for seconds ≤ 0 (sustained). */
export function iceCageWindowFactor(cages, seconds) {
  return timedWindowFactor(iceCageParts(cages), { hit: false, types: { Cold: 1 } }, seconds);
}

/** A source's factor when only `coldShare` of its damage is Cold. */
export const iceCageSourceFactor = (coldShare, coldFactor) => 1 + (Number(coldShare) || 0) * (coldFactor - 1);

/** Cold share of a generic skill hit's damage per use (its per-type components after target mitigation). */
export function coldShareOfHit(hit) {
  return hitTypeShares(hit).types.Cold || 0;
}

/** Assumption text for the recount and the Config tab. */
export function iceCageRampText(cages) {
  const active = activeCages(cages);
  if (!active.length) return "";
  const cage = active[0], { layerSeconds, pulses, cooldownSeconds } = cageParams(cage);
  const first = iceCageSchedule(cage).points.filter(([at]) => at < cooldownSeconds - EPS).map(([at, level]) => `${level} from ${at} s`).join(", ");
  return `the 5 s / 20 s windows and the recount walk its stacks on the clean dummy: each of the ${pulses} pulses (1 s apart from the cast) adds a stack, up to ${cage.stacks}, and renews them all for ${layerSeconds} s (buff 100020), a cast every ${cooldownSeconds} s from t = 0 (${first}; +${cage.perStackPercent}% per stack, multiplied); sustained figures hold the long-run ${iceCageHeldStacks(cage)} stacks`;
}
