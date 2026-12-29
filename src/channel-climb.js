// A channel starts at its minimum stacks and gains one a step (2026-12-27; F8 of research/build-howling-gale-audit-2026-12-27.md; user rule of
// 2026-12-17: a stack your own uses build starts at 0). The sustained figure holds the full channel; the 5 s / 20 s windows and the 60 s recount read
// the climb: the hits a stack brings (Howling Gale: Furious Sweep, Thundercloud's strikes, Ring of Blades' blades), "At max channeled stacks" lines from
// the step that fills it, and Rapid Sweep's stack a second. A restarted channel keeps its stacks (client 0x1421f4280), so the climb is once.
const EPS = 1e-9;

// A hit paced by its own timer (a component's perUse `frameTimer`; Howling Gale's Gale): the update looks at the time left once a server frame, hits
// once when none is left and adds the interval, with no loop (SS14 client 0x141ee5590, proven; research/howling-gale-rate-2026-12-24.md), so the
// long-run rate is 1 ÷ interval up to one hit a frame. The leftover carries only while the interval is a frame or longer. P1 of
// research/build-howling-gale-fire-audit-2026-12-29.md. Thundercloud's own timer strikes once per cloud an update (0x1423f9bb0) and never gets there: its
// shortest wait is 0.125 s, 24 strikes a second for Heavy Cloud's three clouds; so it carries no flag.
export const FRAME_TIMER_SECONDS = 1 / 30;
export const frameTimerInterval = (spec, seconds) => spec?.frameTimer && seconds > 0 ? Math.max(FRAME_TIMER_SECONDS, seconds) : seconds;

/**
 * Whether a hit's timer still asks for a hit every frame with one speed source out of it (the hit's `rate.frameCap`): the source then brings no hit.
 * `increasedPercent` leaves the increased pool, `factor` is a factor of its own.
 */
export function stillAtFrameCap(hit, { increasedPercent = 0, factor = 1 } = {}) {
  const cap = hit?.rate?.frameCap;
  if (!cap || !(factor > 0)) return false;
  const pool = 100 + (cap.increasedPercent ?? 0);
  return cap.uncappedPerSecond / factor * Math.max(0, pool - increasedPercent) / pool >= 1 / FRAME_TIMER_SECONDS - 1e-9;
}

/** The stacks step by step from the start: [[seconds, stacks], …] up to the maximum. */
export function channelSteps({ startStacks = 1, maxStacks, stepsPerSecond }) {
  const start = Math.min(maxStacks, Math.max(0, startStacks)), points = [[0, start]];
  if (!(stepsPerSecond > 0)) return points;
  for (let step = 1; points.at(-1)[1] < maxStacks - EPS; step += 1) points.push([step / stepsPerSecond, Math.min(maxStacks, start + step)]);
  return points;
}

/** When the channel is full. */
export const channelFullSeconds = (channel) => channel?.stepsPerSecond > 0 ? channelSteps(channel).at(-1)[0] : 0;

/**
 * A component's hits at each stack count over its hits at the full channel ([at 1, at 2, …]), null when the stacks change none. For blades that circle you
 * (src/orbit-hits.js) `cap` is the blades held, one more a step (`allAtOnce`, Blade Formation: all of them from the first), and `rateAt` one blade's hits a
 * second at a stack count. `speedFactor`: what else shortens the interval (Cast Speed), read by a timer that hits at most once a frame.
 */
export function hitsByStack(spec, fullStacks, { cap = fullStacks, allAtOnce = false, rateAt = () => 1, speedFactor = 1 } = {}) {
  const at = typeof spec?.intervalAtStacks === "function" ? (stacks) => 1 / frameTimerInterval(spec, spec.intervalAtStacks(stacks) / speedFactor) : spec?.orbit ? (stacks) => (allAtOnce ? cap : Math.min(stacks, cap)) * rateAt(stacks) : null;
  const full = at?.(fullStacks);
  if (!(full > 0)) return null;
  const shares = Array.from({ length: Math.max(1, Math.ceil(fullStacks)) }, (_, index) => at(Math.min(fullStacks, index + 1)) / full);
  return shares.some((share) => Math.abs(share - 1) > EPS) ? shares : null;
}

/** The opening of one channelled hit as a timed part: its damage at the stacks held over its damage at the full channel. */
export function channelHitPart(hit, startStacks = 1) {
  const climb = hit.rate?.channelClimb;
  if (!climb || !(hit.rate.usesPerSecond > 0)) return null;
  const total = hit.components.reduce((sum, component) => sum + (component.perUse || 0), 0);
  if (!(total > 0)) return null;
  const share = (stacks) => hit.components.reduce((sum, component) => sum + (component.perUse || 0) * (climb.byComponent[String(component.strikeKey ?? component.key ?? "").split(/[+>:]/)[0]]?.[Math.max(1, Math.round(stacks)) - 1] ?? 1), 0) / total;
  const points = channelSteps({ startStacks, maxStacks: climb.maxStacks, stepsPerSecond: hit.rate.usesPerSecond }).map(([seconds, stacks]) => [seconds, share(stacks) - 1]);
  return { type: null, reach: "hit", keys: [hit.key], target: "self", percent: 100, schedule: { kind: "steps", points, sustained: 0 }, source: `${hit.name}: channeled stacks from the start` };
}

/** Rapid Sweep: one stack for each second the Gale has lasted, from the hit's first use. */
export function galeSecondsPart(hit, clause) {
  if (!(clause?.cap > 0) || !(clause.value > 0)) return null;
  const from = hit.rate?.firstUseSeconds ?? 0;
  const points = [[0, 0], ...Array.from({ length: clause.cap }, (_, index) => [from + index + 1, clause.value * (index + 1) / 100])];
  return { type: null, reach: "hit", keys: [hit.key], target: "self", percent: 100, schedule: { kind: "steps", points, sustained: clause.value * clause.cap / 100 }, source: `${hit.name}: a stack for each second of the Gale` };
}
