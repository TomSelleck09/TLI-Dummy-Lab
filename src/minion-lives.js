// The lives of a Synthetic Troop that dies on its own (2026-12-14, finding F7 of research/build-6t-punisher-audit-2026-12-14.md;
// research/activation-mediums-on-summons-2026-12-14.md §B). Pure functions; src/minion-damage-model.js runs a Minion's cycle once per life.
//
// Game records and client:
//   - Overload Program (record 12604117): "Synthetic Troop Minions will be defeated 6 s after spawning": row 2 on each troop waits p0 s, then
//     eliminates it at 100% Life (node 1003): proven;
//   - a summon cast only fills a free place (the Split's plain spawn counts first, text 27302: proven), so the place is refilled by the next cast
//     after the death: an Activation Medium's next one (src/summon-casts.js; with two copies of one summon the earlier of the two, our working default
//     of 2026-12-14, inferred), Grim Phantom's own summon every 1 s, else your own cast, pressed as the troop falls (best case);
//   - whole frames (30 a second). A cast on the very frame of the death is read as finding the place still taken (inferred);
//   - a new Minion starts over: its birth skill, every cooldown ready, its own buffs gone.
// Bond (8090973): row 2 sits on every Minion of yours and removes the whole buff 500 from you when it dies (trigger 1000020). Node 1003's kill raises
// 1000020: it deals its Life as damage (0x141fbbc50) through the damage step 0x141fbf950, whose fatal branch calls 0x141fb9570, the routine that
// raises it (client; that the kill's record carries the step's "fatal" flag is inferred). The gain row sits behind "a Minion is out" (row 3) and its
// 6 s gate starts on cooldown, so the gain starts over too when the last Minion falls.

const FPS = 30;
const toFrames = (seconds) => Math.round(seconds * FPS);

/**
 * The lives of `count` places until `horizonSeconds`: { lives: [{ slot, from, until }] in order of birth, periodSeconds } (`periodSeconds`: the time
 * between two births of one place once it settles, null while it has not).
 * @param {object} p
 * @param {number} p.lifeSeconds a Minion's life
 * @param {number} p.count the places (Max Minion Quantity)
 * @param {number} p.perCast Minions per cast
 * @param {number} p.firstSeconds the first summon
 * @param {boolean} p.allAtFirst every place filled at the first summon (own buffs pre-built, or "replenishes … upon entering the stage")
 * @param {{ firstSeconds, periodSeconds }[]} p.casts casts on a schedule; with none, your own:
 * @param {{ castSeconds, cooldownSeconds }} p.hand your cast of the summon, pressed as soon as a place is free and the summon is ready
 */
export function minionLives({ lifeSeconds, count = 1, perCast = 1, firstSeconds = 0, allAtFirst = true, casts = [], hand = null, horizonSeconds = 80 }) {
  const life = toFrames(lifeSeconds), horizon = toFrames(horizonSeconds), first = toFrames(firstSeconds);
  const ends = Array(count).fill(null), lives = [];
  const fill = (frame, number) => {
    for (let slot = 0; slot < count && number > 0; slot++) {
      if (ends[slot] !== null && ends[slot] >= frame) continue;
      ends[slot] = frame + life; number -= 1;
      lives.push({ slot, from: frame / FPS, until: (frame + life) / FPS });
    }
  };
  fill(first, allAtFirst ? count : perCast);
  const grids = casts.filter((cast) => cast.periodSeconds > 0).map((cast) => ({ first: toFrames(cast.firstSeconds), period: Math.max(1, toFrames(cast.periodSeconds)) }));
  if (grids.length) {
    const next = (after) => Math.min(...grids.map((grid) => grid.first + Math.max(0, Math.floor((after - grid.first) / grid.period) + 1) * grid.period));
    for (let frame = next(first); frame < horizon; frame = next(frame)) fill(frame, perCast);
  } else if (hand) {
    const cast = Math.max(1, Math.ceil(hand.castSeconds * FPS - 1e-6)), cooldown = Math.max(cast, Math.ceil((hand.cooldownSeconds || 0) * FPS - 1e-6));
    for (let ready = first, guard = 0; guard < 100000; guard++) {
      const free = Math.min(...ends.map((end) => end === null ? first : end + 1)), press = Math.max(free, ready);
      if (press + cast >= horizon) break;
      fill(press + cast, perCast);
      ready = press + cooldown;
    }
  }
  return { lives, periodSeconds: settledPeriod(lives, count) };
}

// The one time between births every place keeps over the second half of the list, or null.
function settledPeriod(lives, count) {
  const gaps = new Set();
  for (let slot = 0; slot < count; slot++) {
    const own = lives.filter((life) => life.slot === slot), late = own.slice(Math.floor(own.length / 2));
    if (late.length < 3) return null;
    for (let index = 1; index < late.length; index++) gaps.add(toFrames(late[index].from - late[index - 1].from));
  }
  return gaps.size === 1 ? [...gaps][0] / FPS : null;
}

/**
 * Bond's stacks over time when Minions die: one per `intervalSeconds` while a Minion is out (the first one interval in), all lost at each death.
 * @param {object} p { maxStacks, intervalSeconds, deaths: s, out: [{ from, until }] the times at least one Minion is out }
 * @returns {(seconds) => number}
 */
export function bondWithDeaths({ maxStacks, intervalSeconds, deaths = [], out = [] }) {
  const resets = [...deaths].sort((a, b) => a - b), spans = mergeSpans(out);
  return (time) => {
    let reset = -Infinity;
    for (const death of resets) { if (death <= time + 1e-9) reset = death; else break; }
    let gains = 0;
    for (const span of spans) {
      if (span.from > time) break;
      // Gains of this span at from + k × interval, k ≥ 1, after the last death and up to now.
      const until = Math.min(time, span.until), upTo = Math.floor((until - span.from) / intervalSeconds + 1e-9), before = reset > span.from ? Math.min(upTo, Math.floor((reset - span.from) / intervalSeconds + 1e-9)) : 0;
      if (span.until > reset) gains += Math.max(0, upTo - before);
    }
    return Math.min(maxStacks, gains);
  };
}

/** Overlapping or touching spans joined, in order. */
export function mergeSpans(spans = []) {
  const out = [];
  for (const span of [...spans].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && span.from <= last.until + 1e-9) last.until = Math.max(last.until, span.until);
    else out.push({ from: span.from, until: span.until });
  }
  return out;
}

// When a use's hits land inside it, as a share of the use time (the once event's time ÷ the Split's animation length; SkillEditor Splits, 2026-10-31
// extraction: read by tests/minion-lives.test.js where the files are present), plus a fixed delay for a later strike. Read only where a life ends inside
// a use: the hits before the end still land. A skill that is not here has no single such event (several steps, a projectile's own timer), so a use cut
// short deals nothing.
export const MINION_HIT_MOMENTS = Object.freeze({
  "Twinstrike": Object.freeze({ split: 777128, event: "once_atk", share: 0.35, strikes: Object.freeze([0, 0.1]) }),
  "Impaling Thrust": Object.freeze({ split: 897152, event: "once_atk", share: 0.625, strikes: Object.freeze([0]) }),
  "Ravaging Slash": Object.freeze({ split: 631304, event: "once_attack", share: 0.6, strikes: Object.freeze([0]) }),
  "Auric Shot": Object.freeze({ split: 780352, event: "once_shot", share: 0.0817, strikes: Object.freeze([0]) }),
  "Gravelshot": Object.freeze({ split: 268784, event: "once_2", share: 0.1614, strikes: Object.freeze([0]) }),
  "Javelin of Judgment": Object.freeze({ split: 571960, event: "once_2", share: 0.8125, strikes: Object.freeze([0]) }),
  "Tailsweep": Object.freeze({ split: 486128, event: "once_atk", share: 0.4865, strikes: Object.freeze([0]) })
});

/** The part of a use's hits that land by `endSeconds`, and when the last of them does: { share, at } ({ share: 0 } when none does). */
export function hitsBeforeEnd(name, { startSeconds, useSeconds, endSeconds }) {
  const moment = MINION_HIT_MOMENTS[name];
  if (!moment) return { share: 0, at: null };
  const landed = moment.strikes.map((delay) => startSeconds + useSeconds * moment.share + delay).filter((at) => at <= endSeconds + 1e-9);
  return { share: landed.length / moment.strikes.length, at: landed.length ? landed[landed.length - 1] : null };
}
