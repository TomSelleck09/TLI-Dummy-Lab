// Sage's Pungent Stimulant Salt (record 10568261) as the client runs it (F4, user-approved 2026-12-22;
// research/scorch-salt-client-trace-2026-12-22.md §3 and §5, SS14 client, static; it replaces the prepare grid of 2026-12-18).
//
// The row has no trigger, so it is checked every frame: when the Basic bottle's Elixir is active, at least one Empower or Curse Skill of Active
// slots 1–5 is ready (its cooldown over, or a stored charge left) and N s have passed since the Salt's last cast, it casts one of the skills
// ready on that frame, each with the same odds. The interval is spent only when it casts: a frame with no ready skill spends nothing and the next
// frame asks again. The first cast comes at engagement (gate 206 has no start-up wait). The additional effect sits on the Salt's own casts only
// (the cast's added tag 6210050); a press of yours, or the skill's own Activation Medium, starts the same cooldown and gives a plain buff.
//
// saltWalk runs that rule on 30 Hz frames, exact in expectation: every random pick splits the probability, nothing is drawn. saltPlan decides which
// skills you leave to the Salt. Readings the records do not settle (open question sage-prepared-skills):
//   - a skill's own Activation Medium and the Salt ready on one frame: the Activation Medium goes first (its casts then keep the skill on
//     cooldown, so the Salt casts it only when its own interval is the longer one);
//   - a later cast of a skill replaces the buff the earlier one gave, a plain one a boosted one too;
//   - an Elixir up part of the time is up from each of its casts, which are evenly spaced from engagement.
import { TICKS_PER_SECOND, wholeFramesAtOrAfter } from "./tick-frames.js";

const HORIZON_FRAMES = 120 * TICKS_PER_SECOND;
// Random picks forget the opening within a few casts; an Elixir up part of the time makes long beats, so it is averaged for longer.
const SETTLE_FRAMES = 150 * TICKS_PER_SECOND;
const AVERAGE_FRAMES = 300 * TICKS_PER_SECOND, AVERAGE_BEATS_FRAMES = 1500 * TICKS_PER_SECOND;
const EPS = 1e-9, DROP = 1e-15;
const walks = new Map();

// The running sum of a table of changes, a whole 0 or 1 kept whole.
function running(table) {
  let sum = 0;
  for (let frame = 0; frame < table.length; frame += 1) { sum += table[frame]; table[frame] = Math.abs(sum) < 1e-12 ? 0 : Math.abs(sum - 1) < 1e-12 ? 1 : sum; }
  return table;
}
// One skill's result: the averages over [from, to), and the opening frame by frame.
function readTables(boosted, plain, from, to, casts) {
  const mean = (table) => { let sum = 0; for (let frame = from; frame < to; frame += 1) sum += table[frame]; const value = sum / (to - from); return Math.abs(value - 1) < 1e-9 ? 1 : value < 1e-12 ? 0 : value; };
  const out = { boostedShare: mean(boosted), plainShare: mean(plain), saltCastsPerSecond: casts.salt, plainCastsPerSecond: casts.plain };
  const early = boosted.slice(0, HORIZON_FRAMES), earlyPlain = plain.slice(0, HORIZON_FRAMES);
  return { ...out, boostedAt: (frame) => (frame < 0 ? 0 : frame < HORIZON_FRAMES ? early[frame] : out.boostedShare), plainAt: (frame) => (frame < 0 ? 0 : frame < HORIZON_FRAMES ? earlyPlain[frame] : out.plainShare) };
}

const cooldownFrames = (seconds) => (seconds > 0 ? Math.max(1, wholeFramesAtOrAfter(seconds)) : 1);
const buffFrames = (seconds) => (seconds > 0 && Number.isFinite(seconds) ? wholeFramesAtOrAfter(seconds) : Infinity);
const intervalFramesOf = (seconds) => Math.max(1, Math.round(seconds * TICKS_PER_SECOND));

/**
 * The Salt's casts frame by frame.
 * @param {object} p
 * @param {number} p.everySeconds the Salt's interval N
 * @param {{ share: number, castsPerSecond: number }|null} [p.elixir] the bottle's Elixir (null or a share of 1: always active)
 * @param {{ cooldownSeconds: number, durationSeconds: number|null, charges?: number, ownEverySeconds?: number|null, mode?: "salt"|"fill" }[]} p.skills
 *   the Empower and Curse Skills of Active slots 1–5. `durationSeconds` null: its buff lasts until the next cast. `ownEverySeconds`: its own
 *   Activation Medium's interval. `mode`: "salt" left to the Salt, "fill" pressed by you when its buff has run out and the Salt has not cast it.
 * @returns {{ simple: boolean, skills: object[] }} per skill { boostedShare, plainShare, saltCastsPerSecond, plainCastsPerSecond, boostedAt(frame),
 *   plainAt(frame) }: the shares of time a Salt cast's buff and a plain cast's are up (long run), the casts a second, and the same probabilities by
 *   frame from engagement (up to 120 s, then the long run's)
 */
export function saltWalk({ everySeconds, elixir = null, skills = [] }) {
  const share = elixir && elixir.share < 1 - EPS && elixir.castsPerSecond > 0 ? Math.max(0, elixir.share) : 1;
  const key = JSON.stringify([everySeconds, share < 1 ? [share, elixir.castsPerSecond] : 1, skills.map((skill) => [skill.cooldownSeconds, skill.durationSeconds ?? null, skill.charges ?? 1, skill.ownEverySeconds ?? null, skill.mode ?? "salt"])]);
  const known = walks.get(key);
  if (known) return known;
  const every = intervalFramesOf(everySeconds), count = skills.length;
  const spec = skills.map((skill) => ({ cooldown: cooldownFrames(skill.cooldownSeconds), duration: buffFrames(skill.durationSeconds), charges: Math.max(1, Math.round(skill.charges ?? 1)), own: skill.ownEverySeconds > 0 ? intervalFramesOf(skill.ownEverySeconds) : null, mode: skill.mode ?? "salt" }));
  const period = share < 1 ? TICKS_PER_SECOND / elixir.castsPerSecond : 0;
  // The first frame from `frame` on with the Elixir active.
  const elixirFrom = (frame) => {
    if (!(period > 0) || !(share > 0)) return share > 0 ? frame : Infinity;
    const cycle = Math.floor(frame / period + EPS), into = frame - cycle * period;
    return into < share * period - EPS ? frame : Math.max(frame, Math.ceil((cycle + 1) * period - EPS));
  };
  const settle = Math.max(SETTLE_FRAMES, HORIZON_FRAMES), end = settle + every * Math.ceil((share < 1 ? AVERAGE_BEATS_FRAMES : AVERAGE_FRAMES) / every);
  const make = () => new Float64Array(end + 1);
  const boosted = spec.map(make), plain = spec.map(make), salt = spec.map(() => 0), other = spec.map(() => 0);
  const add = (table, from, to, mass) => { if (from > end) return; table[from] += mass; if (to <= end) table[to] -= mass; };
  // A state: the frame the Salt's interval is over, and per skill its stored charges, the next recharge, its buff's end and kind, its own medium's gate.
  const start = { gate: 0, skills: spec.map((item) => ({ charges: item.charges, back: 0, until: 0, boosted: false, own: 0 })) };
  const queue = new Map([[0, new Map([["", { state: start, mass: 1 }]])]]);
  const frames = [0];
  const push = (frame, state, mass) => {
    if (!(frame <= end) || !(mass > DROP)) return;
    let at = queue.get(frame);
    if (!at) { at = new Map(); queue.set(frame, at); let low = 0, high = frames.length; while (low < high) { const mid = (low + high) >> 1; if (frames[mid] < frame) low = mid + 1; else high = mid; } frames.splice(low, 0, frame); }
    const id = `${Math.max(state.gate, frame)}|${state.skills.map((item, index) => `${item.charges},${item.charges < spec[index].charges ? item.back : 0},${item.until > frame ? `${item.until}${item.boosted ? "b" : ""}` : 0},${Math.max(item.own, frame)}`).join("|")}`;
    const held = at.get(id);
    if (held) held.mass += mass; else at.set(id, { state, mass });
  };
  const cast = (state, index, frame, mass, isSalt) => {
    const item = state.skills[index], skill = spec[index];
    if (item.until > frame) add(item.boosted ? boosted[index] : plain[index], frame, item.until === Infinity ? end + 1 : item.until, -mass);
    const until = frame + skill.duration;
    add(isSalt ? boosted[index] : plain[index], frame, until === Infinity ? end + 1 : until, mass);
    if (frame >= settle && frame < end) (isSalt ? salt : other)[index] += mass;
    if (item.charges === skill.charges) item.back = frame + skill.cooldown;
    item.charges -= 1;
    item.until = until;
    item.boosted = isSalt;
  };
  const copy = (state) => ({ gate: state.gate, skills: state.skills.map((item) => ({ ...item })) });
  // One skill makes no pick, so its casts repeat: the long run is one whole cycle of them, found by the state (as frames from now) coming back.
  const seen = count === 1 && share >= 1 ? new Map() : null;
  const relative = (state, frame) => { const item = state.skills[0]; return [Math.max(0, state.gate - frame), item.charges, item.charges < spec[0].charges ? Math.max(0, item.back - frame) : 0, item.until > frame ? item.until - frame : 0, item.boosted, Math.max(0, item.own - frame)].join(","); };
  let from = settle, to = end, before = null;
  while (frames.length) {
    const frame = frames.shift(), at = queue.get(frame);
    queue.delete(frame);
    if (seen && frame >= settle) {
      const id = relative([...at.values()][0].state, frame), first = seen.get(id);
      if (first) { from = first.frame; to = frame; before = first; break; }
      seen.set(id, { frame, salt: [...salt], other: [...other] });
    }
    for (const { state: held, mass } of at.values()) {
      const state = copy(held);
      state.skills.forEach((item, index) => { while (item.charges < spec[index].charges && item.back <= frame) { item.charges += 1; item.back += spec[index].cooldown; } });
      const ready = (index) => state.skills[index].charges > 0;
      // The skill's own Activation Medium goes before the Salt, a press that fills a gap after it.
      for (let index = 0; index < count; index += 1) {
        if (spec[index].own && ready(index) && state.skills[index].own <= frame) { cast(state, index, frame, mass, false); state.skills[index].own = frame + spec[index].own; }
      }
      const branches = [];
      const open = state.gate <= frame && elixirFrom(frame) === frame ? spec.map((_, index) => index).filter(ready) : [];
      if (open.length) for (const index of open) { const next = open.length > 1 ? copy(state) : state; cast(next, index, frame, mass / open.length, true); next.gate = frame + every; branches.push({ state: next, mass: mass / open.length }); }
      else branches.push({ state, mass });
      for (const branch of branches) {
        const now = branch.state;
        for (let index = 0; index < count; index += 1) if (spec[index].mode === "fill" && now.skills[index].charges > 0 && now.skills[index].until <= frame) cast(now, index, frame, branch.mass, false);
        // The next frame anything can happen on.
        let next = Infinity, soonest = Infinity;
        now.skills.forEach((item, index) => {
          const from = item.charges > 0 ? frame + 1 : item.back;
          soonest = Math.min(soonest, from);
          if (spec[index].own) next = Math.min(next, Math.max(from, item.own));
          if (spec[index].mode === "fill") next = Math.min(next, Math.max(from, item.until));
        });
        next = Math.min(next, elixirFrom(Math.max(now.gate, soonest)));
        push(Math.max(frame + 1, next), now, branch.mass);
      }
    }
  }
  const seconds = (to - from) / TICKS_PER_SECOND;
  const result = {
    // One skill, left to the Salt, the Elixir always active, nothing else casting it: the tick engine runs the very trigger.
    simple: count === 1 && share >= 1 && !spec[0].own && spec[0].mode === "salt",
    skills: spec.map((_, index) => readTables(running(boosted[index]), running(plain[index]), from, to, { salt: (salt[index] - (before?.salt[index] ?? 0)) / seconds, plain: (other[index] - (before?.other[index] ?? 0)) / seconds }))
  };
  if (walks.size >= 64) walks.delete(walks.keys().next().value);
  walks.set(key, result);
  return result;
}

/** A skill's uptime without the Salt: cast by its own Activation Medium, or pressed whenever it is ready. */
export function ownCastShare(skill) {
  const duration = buffFrames(skill.durationSeconds);
  return duration === Infinity ? 1 : Math.min(1, duration / Math.max(cooldownFrames(skill.cooldownSeconds), skill.ownEverySeconds > 0 ? intervalFramesOf(skill.ownEverySeconds) : 1));
}

/**
 * Which skills you leave to the Salt. A skill with its own Activation Medium is cast by both. Any other is left to the Salt alone, or also
 * pressed when its buff has run out, whichever gives the skills the most effect together (each measured against pressing it whenever it is ready,
 * all counted alike: a best case). One you do not use yourself is always left to the Salt.
 * @param {object} p { everySeconds, elixir, bonusPercent: { Empower, Curse }, skills: [{ name, setupKey, type, cooldownSeconds, durationSeconds, charges,
 *   ownEverySeconds, castByYou }] }
 * @returns {{ simple, everySeconds, elixir, skills: object[] }} per skill its input fields and { mode, factor (1 + bonus), boostedShare, plainShare,
 *   ownShare, relative (its average effect ÷ the plain one's), saltCastsPerSecond, plainCastsPerSecond }
 */
export function saltPlan({ everySeconds, elixir = null, bonusPercent = {}, skills = [] }) {
  const items = skills.map((skill) => ({ ...skill, factor: Math.max(0, 1 + (Number(bonusPercent[skill.type]) || 0) / 100), ownShare: ownCastShare(skill) }));
  const read = (modes) => {
    const walk = saltWalk({ everySeconds, elixir, skills: items.map((item, index) => ({ cooldownSeconds: item.cooldownSeconds, durationSeconds: item.durationSeconds ?? null, charges: item.charges ?? 1, ownEverySeconds: item.ownEverySeconds ?? null, mode: modes[index] })) });
    const relative = walk.skills.map((entry, index) => (entry.plainShare + items[index].factor * entry.boostedShare) / Math.max(EPS, items[index].ownShare));
    return { walk, relative, total: relative.reduce((sum, value) => sum + value, 0) };
  };
  let modes = items.map(() => "salt"), best = read(modes);
  for (let pass = 0; pass < items.length + 1; pass += 1) {
    let changed = false;
    items.forEach((item, index) => {
      if (item.ownEverySeconds > 0 || item.castByYou === false) return;
      const trial = modes.map((value, at) => (at !== index ? value : value === "salt" ? "fill" : "salt")), result = read(trial);
      if (result.total > best.total + 1e-6) { modes = trial; best = result; changed = true; }
    });
    if (!changed) break;
  }
  return { simple: best.walk.simple, everySeconds, elixir, skills: items.map((item, index) => {
    const { boostedShare, plainShare, saltCastsPerSecond, plainCastsPerSecond } = best.walk.skills[index];
    return { ...item, mode: modes[index], boostedShare, plainShare, relative: best.relative[index], saltCastsPerSecond, plainCastsPerSecond };
  }) };
}

/** The walk of a settled plan's skills (memoised: the same inputs give the same tables), for the readers that need it frame by frame. */
export const saltPlanWalk = (plan) => saltWalk({ everySeconds: plan.everySeconds, elixir: plan.elixir, skills: plan.skills.map((skill) => ({ cooldownSeconds: skill.cooldownSeconds, durationSeconds: skill.durationSeconds ?? null, charges: skill.charges ?? 1, ownEverySeconds: skill.ownEverySeconds ?? null, mode: skill.mode })) });
/** The walk of one skill of a plan's inputs (src/aim-model.js `prepared`: { inputs, at }), for the tick engine's layer. */
export const preparedWalk = ({ inputs, at }) => saltPlanWalk(saltPlan(inputs)).skills[at];
