// Rehan – Anger: how often Burst and Furious Roar fire in Berserk, on the server's 1/30 s frames (research/rehan-burst-chain-2026-12-31.md).
//
// The rules (SS14 client, static):
// - Each row has its own gate (node 251). It opens on the first frame with cooldown ≤ elapsed since its last success, so it stays shut a whole number of
//   frames. A hit that finds it shut triggers nothing: the row waits for the next hit. One success a frame at most.
// - Burst's row takes your Attacks' hits (every hit with Hero's Resourcefulness), Furious Roar's your Attacks' Critical Strikes.
// - A Burst cast on frame F, by either row, hits on frame F + 2, and that hit passes the rows as yours do: Burst's row always, Furious Roar's when it is a
//   Critical Strike and an Attack (Burst Blast is a Spell).
//
// Your hits: each stream's k-th use lands on the first frame at or after (phase + k) × its interval, the carry rule of held attacks and channel steps
// (research/whole-frame-uses-2026-12-26.md). So 12 attacks a second (every 2.5 frames) against a 3-frame gate pass every second time, 6 a second. Several
// streams' phases against each other are not known and are averaged, as for the Demolisher Charge (src/demolisher-charge-walk.js). A skill you press for
// part of your time (`share`) runs at its own pace in that part. The crits are read in expectation: every state of the two gates and of the Bursts still
// under way is carried with its probability.
import { TICKS_PER_SECOND } from "./tick-frames.js";
import { PHASE_STEPS } from "./demolisher-charge-walk.js";

/** The frames from Burst's cast to its hit: cast in the Damage stage of F, fired in the Skill stage of F + 1, tested in the Attack stage of F + 2. */
export const BURST_HIT_FRAMES = 2;
const EPS = 1e-9;
const SINGLE_USES = 6000, PHASES = 24, PHASE_USES = 240, ROAR_USES = 600, ROAR_PHASES = 8, ROAR_PHASE_USES = 150, BURN_IN = 60;
// Attacks so slow that Burst runs on between them: the walk stops after this many frames.
const LONG_BURN_IN = 600, LONG_FRAMES = 6000;
const round = (value) => Math.round(value * 1e4) / 1e4;
const frameOf = (value) => Math.ceil(value - 1e-6);
const cache = new Map();

/**
 * The Bursts a second of each row, in Berserk.
 * @param {object} p
 * @param {number} p.gate the frames Burst's row stays shut after a success; `roarGate`: Furious Roar's, null without it
 * @param {boolean} [p.base] Burst's own row is in the build
 * @param {{ usesPerSecond: number, crit?: number, attack?: boolean, share?: number }[]} p.streams your hitting uses: `crit` the chance that a use's hits
 *   hold a Critical Strike, `attack` an Attack Skill's, `share` the share of your time you press it (its uses a second are the average over all of it)
 * @param {boolean} [p.onHit] Burst's row takes every hit, not only the Attacks'
 * @param {number} [p.burstCrit] Burst's own crit chance (0–1); 0 where its hit is no Attack
 * @returns {{ main: number, roar: number }}
 */
export function burstRowRates({ gate, roarGate = null, base = true, streams = [], onHit = false, burstCrit = 0 }) {
  const kept = streams.filter((stream) => stream.usesPerSecond > EPS && (onHit || stream.attack !== false)).map((stream) => ({ rate: stream.usesPerSecond, crit: stream.attack === false ? 0 : Math.min(1, Math.max(0, Number(stream.crit) || 0)), share: stream.share > EPS && stream.share < 1 - EPS ? stream.share : 1 }));
  const at = (list) => rowRates({ gate, roarGate, base, burstCrit: round(burstCrit), streams: list });
  // Your hands do one thing at a time: the pressed skills take turns beside whatever triggers itself.
  const pressed = kept.filter((stream) => stream.share < 1), free = kept.filter((stream) => stream.share === 1);
  if (!pressed.length) return at(free);
  const shares = pressed.reduce((sum, stream) => sum + stream.share, 0), scale = Math.max(1, shares);
  const parts = pressed.map((stream) => [stream.share / scale, at([...free, { ...stream, rate: stream.rate / stream.share * scale }])]);
  if (shares < 1 - EPS) parts.push([1 - shares, at(free)]);
  // (A Burst that triggers itself runs on through your other presses.)
  const main = base && gate <= BURST_HIT_FRAMES ? TICKS_PER_SECOND / gate : parts.reduce((sum, [share, rates]) => sum + share * rates.main, 0);
  return { main, roar: parts.reduce((sum, [share, rates]) => sum + share * rates.roar, 0) };
}

function rowRates({ gate, roarGate, base, burstCrit, streams }) {
  const uses = streams.reduce((sum, stream) => sum + stream.rate, 0);
  if (!(uses > EPS)) return { main: 0, roar: 0 };
  const list = streams.map((stream) => ({ every: TICKS_PER_SECOND / round(stream.rate), crit: round(stream.crit) })).filter((stream) => Number.isFinite(stream.every)).sort((a, b) => a.every - b.every);
  // At 2 frames or less Burst's own hit finds its gate open: one every `gate` frames once a hit has started it.
  const chains = base && gate <= BURST_HIT_FRAMES;
  if (!roarGate && (chains || !list.length || (list.length === 1 && list[0].every >= gate))) return { main: chains ? TICKS_PER_SECOND / gate : base ? uses : 0, roar: 0 };
  const key = JSON.stringify([gate, roarGate, base, burstCrit, list]);
  let walked = cache.get(key);
  if (!walked) {
    walked = walk({ gate, roarGate, base, burstCrit, streams: list });
    if (cache.size > 300) cache.clear();
    cache.set(key, walked);
  }
  // Per use of yours, so that a slow attack no gate refuses reads its own rate exactly; per frame where Burst runs on without your uses.
  const per = chains || walked.long ? TICKS_PER_SECOND / walked.frames : uses / walked.uses;
  return { main: chains ? TICKS_PER_SECOND / gate : walked.main * per, roar: walked.roar * per };
}

function walk({ gate, roarGate, base, burstCrit, streams }) {
  const alone = streams.length === 1, phases = alone ? 1 : roarGate ? ROAR_PHASES : PHASES, wanted = alone ? (roarGate ? ROAR_USES : SINGLE_USES) : roarGate ? ROAR_PHASE_USES : PHASE_USES;
  const roarShut = roarGate || 1, total = { main: 0, roar: 0, uses: 0, frames: 0, long: false };
  for (let phase = 0; phase < phases; phase += 1) {
    const next = streams.map((stream, index) => { const offset = index === 0 ? 0 : (0.5 + (phase + 1) * PHASE_STEPS[(index - 1) % PHASE_STEPS.length]) % 1; return { ...stream, offset, k: 0, frame: frameOf(offset * stream.every) }; });
    // A state: the frames since each row's last success (at most its gate), the Bursts that land on the next frame and on the one after.
    let states = new Map([[stateKey(gate, roarShut, 0, 0), { main: gate, roar: roarShut, soon: 0, later: 0, p: 1 }]]);
    let last = -1, from = null, walked = 0;
    for (;;) {
      let frame = Math.min(...next.map((stream) => stream.frame));
      let soon = false, later = false;
      for (const state of states.values()) { if (state.soon) soon = true; else if (state.later) later = true; }
      if (soon) frame = Math.min(frame, last + 1); else if (later) frame = Math.min(frame, last + 2);
      // Counted from a use of the first stream to a later one: a steady pattern reads exactly.
      if (next[0].frame === frame) {
        if (from === null && next[0].k >= 12 && frame >= BURN_IN) from = { frame, k: next[0].k };
        else if (from !== null && next[0].k - from.k >= wanted) { total.frames += frame - from.frame; break; }
      }
      walked += 1;
      if (from === null && walked > LONG_BURN_IN) from = { frame, k: next[0].k };
      else if (walked > LONG_BURN_IN + LONG_FRAMES) { total.frames += frame - from.frame; total.long = true; break; }
      const elapsed = frame - last;
      let hits = 0, noCrit = 1;
      for (const stream of next) while (stream.frame === frame) { hits += 1; noCrit *= 1 - stream.crit; stream.k += 1; stream.frame = frameOf((stream.offset + stream.k) * stream.every); }
      if (from !== null) total.uses += hits;
      const after = new Map();
      for (const state of states.values()) {
        const main = Math.min(gate, state.main + elapsed), roar = Math.min(roarShut, state.roar + elapsed);
        const landing = elapsed === 1 ? state.soon : elapsed === 2 ? state.later : 0, still = elapsed === 1 ? state.later : 0;
        const fires = base && main >= gate && hits + landing > 0 ? 1 : 0;
        const crit = roarGate && roar >= roarShut ? 1 - noCrit * (1 - burstCrit) ** landing : 0;
        for (const [roars, chance] of crit > 0 ? [[1, crit], [0, 1 - crit]] : [[0, 1]]) {
          const p = state.p * chance;
          if (!(p > 1e-13)) continue;
          if (from !== null) { total.main += p * fires; total.roar += p * roars; }
          const entry = { main: fires ? 0 : main, roar: roars ? 0 : roar, soon: still, later: fires + roars, p };
          const key = stateKey(entry.main, entry.roar, entry.soon, entry.later), held = after.get(key);
          if (held) held.p += p; else after.set(key, entry);
        }
      }
      states = after; last = frame;
    }
  }
  return total;
}
const stateKey = (main, roar, soon, later) => ((main * 1024 + roar) * 3 + soon) * 3 + later;
