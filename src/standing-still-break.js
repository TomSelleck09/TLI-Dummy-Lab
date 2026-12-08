// A Mobility press breaks standing still (user statement 2026-12-05, observed in game: "It would break standing still so the damage would need
// to ramp after again", on Frigid Transmission pressed for the Soldier Spectacles' Arena). Pure: src/planner.js hands in the presses and the
// hit pass's shares, the readers (src/line-conditions.js, src/support-effects.js, src/skill-hit-model.js, src/bing-traits.js, the timed parts
// of src/timed-effects.js) read the result.
//
// Game files:
// - The client's state update (SS14 0x141f3d790, StateSystem) sets the moving state 4000600 from the movement component's (0x67) flag at +0x34
//   and the standing-still state 4000700 from its negation, every update (proven): one is held exactly when the other is not, so while the
//   press moves you, you are moving, and standing still returns the update the flag clears. How long a press holds the flag is not traced:
//   read as the press's whole use time (inferred, open question standing-still-break).
// - Which skills move you: their Split carries a charge (413779) or jump (330857) component
//   (src/data/skills/displacing-skills-ss14.generated.js, scripts/build-displacing-skills.mjs; a support-selected Split counts when that
//   support is on the setup). A teleport does not count as moving (user statement 2026-12-05: "teleporting doesn't count as moving"), so a
//   Split whose only displacement is a blink (554628: Frigid Transmission, Speed Phantom, Shadow Dash, Blink) does not break it (the first
//   statement's own case, Frigid Transmission for the Arena, is one); the data file still records the blink (it lists what the Split
//   carries). A Mobility skill whose Split moves nothing (Thunder Spike's own Split, Groundshaker's) does not break it either.
// - "+X% additional Attack Damage after standing still for 0.1s" (541428864): row 2 gates on 4000700 and runs row 3 after a Wait of
//   [0, 10000000] (the same fixed-point 1e8-per-second encoding as 543076864's [0, 25000000] = "every 0.25s"): back 0.1 s after standing still
//   resumes, removed when it ends.
// - "+X% additional damage every 0.25s while standing still, up to +Y%" (The Brave's Static, 834376064): buff 20360 added on entering 4000700
//   (1000090), removed with 20361 on leaving it (1000100); its 543076864 adds a stack of 20361 every 0.25 s from 0.25 s (inCdOnCreating): the
//   ramp restarts at 0 after each break.
// - Willpower (905178944 / 128208264): the damage line gates on 4000700; the stacks are kept for P2 s (0.5 s) after you start moving, so a
//   press shorter than that keeps them; a longer one loses them, and they come back one per use of the supported skill while standing still.
// - Activation Medium: Motionless (140415664): each auto-use gates on 4000700 (no interval): no auto-use during the press, back at once.
// - Firepower Coverage's bombs (7999301) have no 4000700 gate; their "-37% additional Bomb Throwing Speed while moving" (6565213, tag 4000600)
//   holds during the press.
//
// Reading (provisional, open question standing-still-break): presses start at 0 and every interval (the loop's own placement: a pressed skill's
// first use is its use time, "skills start ready", user rule 2026-10-22), each off for its use time. A skill whose uses take your time (your
// presses, a Motionless / Still Attack auto-use) deals nothing during the press (the rotation share already takes that time), so a standing-
// still effect costs it only the time after the press until the effect is back (its delay or ramp); damage that lands on its own clock (a
// trigger's casts, the bombs, damage over time, Sentries, Minions) loses the press time too. A line read by both takes the hit pass's damage
// share of each ("hand" vs "free").

import { DISPLACING_SKILLS_SS14 } from "./data/skills/displacing-skills-ss14.generated.js";

export const FRAMES_PER_SECOND = 30;
const HORIZON_SECONDS = 120;
const round = (value, digits = 6) => Math.round(value * 10 ** digits) / 10 ** digits;

// The components that move you out of standing still: a blink (teleport) does not (user statement 2026-12-05).
const BREAKING_MOVES = new Set(["charge", "jump"]);
const breaking = (moves) => (moves || []).filter((move) => BREAKING_MOVES.has(move));

/** Whether a setup's Split (or the Split one of its enabled supports selects) moves the user: the components it carries that break standing still, or null. */
export function setupDisplaces(setup) {
  const entry = DISPLACING_SKILLS_SS14[setup?.name];
  if (!entry) return null;
  const supports = new Set((setup.supports || []).filter((support) => support && support.enabled !== false).map((support) => support.name));
  for (const [support, variant] of Object.entries(entry.variants || {})) {
    if (!supports.has(support)) continue;
    const moves = breaking(variant.moves);
    return moves.length ? { split: variant.split, moves, support } : null;
  }
  const moves = breaking(entry.moves);
  return moves.length ? { split: entry.split, moves } : null;
}

/**
 * The presses that break standing still. `skills`: the press inputs (src/press-schedule.js collectPressInputs: { key, name, kind, intervalSeconds,
 * pressSeconds }); `setups`. Only pressed Mobility skills whose Split moves you by a charge or jump (a blink does not count).
 */
export function breakingPresses(skills = [], setups = [], { isMobility = (setup) => (setup?.tags || []).includes("Mobility") } = {}) {
  const out = [];
  for (const skill of skills) {
    if (skill?.kind !== "pressed" || !(skill.intervalSeconds > 0) || !(skill.pressSeconds > 0)) continue;
    const setup = setups.find((item) => item.setupKey === skill.key);
    if (!setup || !isMobility(setup)) continue;
    const moves = setupDisplaces(setup);
    if (!moves) continue;
    out.push({ key: skill.key, name: skill.name, intervalSeconds: skill.intervalSeconds, pressSeconds: Math.min(skill.pressSeconds, skill.intervalSeconds), moves: moves.moves, split: moves.split, ...(moves.support ? { support: moves.support } : {}) });
  }
  return out;
}

/**
 * The break: the presses, their share of the time, and the frames walk the readers use. `handShare`: the damage share whose uses take your time
 * (the hit pass), `handBySetup`: each setup's own.
 * @returns {null|{ active: true, presses, movingShare, handShare, handBySetup, text }}
 */
export function standStillBreak({ presses = [], handShare = 1, handBySetup = {} } = {}) {
  if (!presses.length) return null;
  const movingShare = Math.min(1, presses.reduce((sum, press) => sum + press.pressSeconds / press.intervalSeconds, 0));
  const text = presses.map((press) => `${press.name} pressed every ${round(press.intervalSeconds, 4)} s moves you for its ${round(press.pressSeconds, 4)} s use (its Split's ${press.moves.join(" / ")}${press.support ? `, ${press.support}` : ""})`).join("; ");
  return { active: true, presses, movingShare: round(movingShare), handShare: round(Math.max(0, Math.min(1, handShare))), handBySetup, text };
}

/**
 * How long after a press the build's standing-still effects take to come back, as equivalent full-off seconds: the longest among the active
 * "while / after standing still" lines (src/line-effects.js entries, condition standingStill): an "after standing still for X s" line X s (its
 * Wait), a ramp ("+P% every N s, up to +C%", restarting at 0) its deficit N × (n + 1) ÷ 2 for n = C ÷ P steps. Meditate's stacks outlast a
 * press (0). Willpower's damage and Motionless's recasts come back at once (0).
 * @returns {{ seconds: number, source: string|null, text: string|null }}
 */
export function breakWindowSeconds(entries = []) {
  let best = { seconds: 0, source: null, text: null };
  for (const entry of entries) {
    if (entry?.condition !== "standingStill" || !entry.active || entry.params?.outlastsBreak) continue;
    const ramp = entry.params?.ramp;
    const seconds = ramp?.stepSeconds > 0 && ramp.perStep > 0 && ramp.cap > 0 ? ramp.stepSeconds * (Math.ceil(ramp.cap / ramp.perStep - 1e-9) + 1) / 2 : Number(entry.params?.afterSeconds) || 0;
    if (seconds > best.seconds) best = { seconds, source: entry.source, text: entry.text };
  }
  return best;
}

// The state of each frame over 120 s: 0 standing still, 1 in a press (moving), 2 on the way back after it (standing still again, the delayed
// lines not back yet). Presses start at 0 s and every interval (whole frames).
function frameStates(standBreak, afterSeconds) {
  const frames = HORIZON_SECONDS * FRAMES_PER_SECOND;
  const state = new Uint8Array(frames);
  const back = Math.round(Math.max(0, Number(afterSeconds) || 0) * FRAMES_PER_SECOND);
  for (const press of standBreak.presses) {
    const every = press.intervalSeconds * FRAMES_PER_SECOND, length = Math.round(press.pressSeconds * FRAMES_PER_SECOND);
    for (let start = 0; start < frames; start += every) {
      const at = Math.round(start);
      for (let frame = at; frame < Math.min(frames, at + length + back); frame += 1) state[frame] = frame < at + length ? 1 : state[frame] === 1 ? 1 : 2;
    }
  }
  return state;
}

/** The long-run shares of the time in a press and on the way back after it (whole frames, presses not overlapping). */
export function breakShares(standBreak, afterSeconds) {
  if (!standBreak?.active) return { press: 0, after: 0 };
  const back = Math.round(Math.max(0, Number(afterSeconds) || 0) * FRAMES_PER_SECOND);
  const press = standBreak.presses.reduce((sum, item) => sum + Math.round(item.pressSeconds * FRAMES_PER_SECOND) / (item.intervalSeconds * FRAMES_PER_SECOND), 0);
  const after = standBreak.presses.reduce((sum, item) => sum + back / (item.intervalSeconds * FRAMES_PER_SECOND), 0);
  return { press: round(Math.min(1, press)), after: round(Math.min(1 - Math.min(1, press), after)) };
}

/**
 * The mix: each damage source's still value, its value with every standing-still effect off (the "broken" pass: `ratioPress`, broken ÷ still)
 * and with only the delayed ones off (`ratioAfter`), taken for the shares of the time in a press and on the way back. A source whose uses take
 * your time (`hand`) deals nothing during the press (the rotation share already takes it): only the way back; the pressed skill's own hits
 * (`inPress`) land in the press, all at its ratio. Returns per source the factor on
 * its sustained figure, c = 1 − fp × (1 − ratioPress) − fa × (1 − ratioAfter), and the timed part for the windows and the recount:
 * (1 + p × L(t)) ÷ (1 + p) with p = 1 ÷ r − 1 for the lower ratio r and L = 1 standing still, so the ledgers keep the still value (L̄ = 1).
 */
export function breakMix(standBreak, sources = [], afterSeconds = 0) {
  if (!standBreak?.active) return [];
  const shares = breakShares(standBreak, afterSeconds);
  const states = frameStates(standBreak, afterSeconds);
  return sources.map((source) => {
    const clamp = (value) => Math.max(1e-6, Math.min(1, Number.isFinite(value) ? value : 1));
    const hand = Boolean(source.hand) && !source.inPress;
    const ratioPress = hand ? 1 : clamp(source.ratioPress), ratioAfter = clamp(source.ratioAfter ?? source.ratioPress);
    const fp = hand ? 0 : shares.press, fa = shares.after;
    // The pressed skill's own hits land in its press (moving): all of them at the press's ratio.
    const factor = source.inPress ? ratioPress : 1 - fp * (1 - ratioPress) - fa * (1 - ratioAfter);
    const low = Math.min(ratioPress, ratioAfter);
    let part = null;
    if (low < 1 - 1e-9 && fp + fa > 0) {
      const p = 1 / low - 1;
      const level = (ratio) => (ratio * (1 + p) - 1) / p;
      const levels = [1, hand ? 1 : level(ratioPress), level(ratioAfter)];
      const points = [];
      let previous = null;
      // The pressed skill's own hits: the loop places them on its own presses, so the press's ratio on all of them (a constant level).
      if (source.inPress) points.push([0, round(level(ratioPress), 9)]);
      else for (let frame = 0; frame < states.length; frame += 1) { const value = round(levels[states[frame]], 9); if (value !== previous) { points.push([frame / FRAMES_PER_SECOND, value]); previous = value; } }
      part = { type: null, reach: "all", percent: p * 100, keys: [source.key], target: "self", schedule: { kind: "steps", points, sustained: 1 } };
    }
    return { ...source, ratioPress: round(ratioPress), ratioAfter: round(ratioAfter), pressShare: fp, afterShare: fa, factor: round(factor, 9), part };
  });
}

/** The text a reader shows. */
export function breakText(standBreak) {
  return `${standBreak.text} (the press breaks standing still: user statement 2026-12-05; provisional, open question standing-still-break)`;
}
