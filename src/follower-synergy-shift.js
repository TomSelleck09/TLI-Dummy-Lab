// Origin Tartarus: Black Hole's Synergy Shift (buff 12161 on the follower while its hole stands, record 3385901; 2026-12-31,
// research/follower-mystic-spread-2026-12-30.md §5.2): four rows, one an element, each on the follower's damage of that element (trigger 1000030, once a
// frame) behind its own 0.1 s gate: a layer of its own 4 s on the dummy, up to 30 a row, that lowers the dummy's resistance to that element and raises the
// other three (attrs 5101, 5102, 5103 and 5401, mod 1). Amplification: Deep Etch (1033360314) adds -0.6 / +0.3 a layer. Physical damage has no row.
import { TICKS_PER_SECOND } from "./tick-frames.js";

export const SYNERGY_SHIFT = Object.freeze({ buff: 12161, affix: 3385901, types: Object.freeze(["Fire", "Cold", "Lightning", "Erosion"]), lower: 2, raise: 1, seconds: 4, cap: 30, gateSeconds: 0.1, deepEtch: Object.freeze({ affix: 1033360314, lower: 0.6, raise: 0.3 }) });

/**
 * The dummy's resistance changes over time.
 * @param {object} p holes: [[start, end]] in seconds; events: { [type]: { hits: [times], spans: [[start, end]] } } (a span: damage every frame)
 * @returns {{ layers, spread: { [type]: [[change, share]] }, points: { [type]: [[time, change]] } }} the averages over `from`–`to`, the points to `horizon`
 */
export function synergyShiftTimeline({ holes = [], events = {}, lower = SYNERGY_SHIFT.lower, raise = SYNERGY_SHIFT.raise, from = 100, to = 700, horizon = 120 } = {}) {
  const { types, seconds, cap, gateSeconds } = SYNERGY_SHIFT, frameOf = (time) => Math.ceil(time * TICKS_PER_SECOND - 1e-6), last = frameOf(to), life = frameOf(seconds), gate = Math.round(gateSeconds * TICKS_PER_SECOND);
  const mark = (spans, start = 0) => { const on = new Uint8Array(last + 1); for (const [a, b] of spans) for (let frame = frameOf(a) + start; frame <= last && frame < frameOf(b); frame += 1) on[frame] = 1; return on; };
  // (The row's gate starts running when the hole gives the follower the buff.)
  const up = mark(holes), rows = types.map((type) => {
    const damage = mark(events[type]?.spans || []);
    for (const time of events[type]?.hits || []) { const frame = frameOf(time); if (frame <= last) damage[frame] = 1; }
    return { type, damage, layers: [], ready: gate };
  });
  const spread = Object.fromEntries(types.map((type) => [type, new Map()])), points = Object.fromEntries(types.map((type) => [type, []])), held = Object.fromEntries(types.map((type) => [type, 0]));
  const first = frameOf(from), end = frameOf(horizon);
  for (let frame = 0; frame <= last; frame += 1) {
    if (up[frame] && !(frame && up[frame - 1])) for (const row of rows) row.ready = frame + gate;
    let total = 0;
    for (const row of rows) {
      while (row.layers.length && row.layers[0] <= frame) row.layers.shift();
      if (up[frame] && row.damage[frame] && frame >= row.ready) { if (row.layers.length >= cap) row.layers.shift(); row.layers.push(frame + life); row.ready = frame + gate; }
      total += row.layers.length;
    }
    for (const { type, layers } of rows) {
      const change = Math.round((raise * (total - layers.length) - lower * layers.length) * 1e6) / 1e6;
      if (frame < end) { const list = points[type]; if (list.length ? list.at(-1)[1] !== change : change) list.push([frame / TICKS_PER_SECOND, change]); }
      if (frame >= first && frame < last) { spread[type].set(change, (spread[type].get(change) || 0) + 1); held[type] += layers.length; }
    }
  }
  const span = last - first;
  return { layers: Object.fromEntries(types.map((type) => [type, held[type] / span])), spread: Object.fromEntries(types.map((type) => [type, [...spread[type]].map(([change, count]) => [change, count / span])])), points };
}

/** The dummy's resistance to `type` with one change on it: a raise stops at its Max Resistance. */
export const shiftedResistance = (statPercent, change, maxPercent) => change > 0 ? Math.max(statPercent, Math.min(statPercent + change, maxPercent)) : statPercent + change;
/** The time average of it. */
export const averageShiftedResistance = (shift, type, statPercent, maxPercent) => (shift?.spread?.[type] || [[0, 1]]).reduce((sum, [change, share]) => sum + share * shiftedResistance(statPercent, change, maxPercent), 0);
