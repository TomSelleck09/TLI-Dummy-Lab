// Miraculous Gain, the effect of the Ethereal Prism core Miraculous Touch ("Triggers Miraculous Gain when casting an Elixir Skill"). Pure: the outcomes, how
// often each one comes, and how likely its buff is to be up on a frame. src/planner.js hands each outcome to the model that already reads its kind.
//
// Game record 910275584 (proven at the data level): on each Elixir cast (trigger 1000069, tag 6000420) one Probability node with bAverage and no weights
// over 13 children, so 1 in 13 each ("uniform over the children" is inferred; open question miraculous-gain-uniform), at most 4 times per 0.99 s (row 2,
// node 206). The children:
// - ten node 2320 casts at level 20 with checkCD false (MIRACULOUS_SKILLS): the cast waits for no cooldown and takes no press of yours. The level takes the
//   build's skill level lines as an item trigger's does (the same node; inferred for a prism line, open question miraculous-gain-skill-levels);
// - buff 20420 for 2 s: its record 944547904 casts the Main Skill every 0.2 s, the first after 0.2 s, 10 casts. Cap 1 and a new one replaces the old one, so
//   picks less than 2 s apart give fewer than 10 casts each;
// - God of War's Blessing, buff 3 × 5 for 6 s (record 200000139), only while buff 20430 is not held, and buff 20430 for the same 6 s. 20430 refuses a new
//   application while held (its header: cap 1, stack mode 4, refresh rule 0), so a pick while it is up does nothing. A second node gives your Minions the
//   same stacks (not read);
// - buff 20421 for 6 s (record 34363844): +1 max stack of every Blessing, and each second, the first at once, all three filled to their max with their own
//   duration (node 301, duration -2). So the stacks outlast it: they stay for that duration after the last fill, 5 s after the pick.
// None of these four buffs carries the duration tag 5100310, so "+X% Skill Effect Duration" does not lengthen them.
//
// The buffs start at 0 at engagement and build from the first Elixir cast (skill-built buffs start at 0, user rule 2026-12-17). Every probability here is
// carried from cast to cast on the Elixirs' own frames (src/random-blessings.js castFramesOf), nothing is drawn: a buff a new pick renews is up on a
// frame with probability 1 − (12/13)^(casts within its duration); one that refuses a pick while held follows its own recursion. The sustained figure is the
// long-run mean of the same walk. Two outcomes are read as independent of each other; one cast gives only one of them, so in game they are up together a
// little less often (about 0.01 of the time for two 6 s buffs at 2.5 casts a second).
import { castFramesOf } from "./random-blessings.js";
import { MIRACULOUS_GAIN_LINE, elixirCastStreams } from "./elixir-model.js";
import { normalizePercentageText } from "./percentage-text.js";

const TICKS = 30, EPS = 1e-9;
const round = (value) => Math.round(value * 10000) / 10000;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

export const MIRACULOUS_OUTCOMES = 13;
export const MIRACULOUS_GAIN_SHARE = 1 / MIRACULOUS_OUTCOMES;
export const MIRACULOUS_SKILL_LEVEL = 20;
/** The ten skills it casts, by their stone: `kind` names the model that reads the cast (src/empower-buffs.js, src/aim-model.js, src/defensive-buffs.js). */
export const MIRACULOUS_SKILLS = Object.freeze([
  { name: "Bull's Rage", stone: 1230, kind: "empower" }, { name: "Arcane Circle", stone: 2120, kind: "empower" }, { name: "Aim", stone: 1790, kind: "aim" },
  { name: "Rising Edge", stone: 2480, kind: "empower" }, { name: "Machine Army", stone: 2070, kind: "empower" }, { name: "Black Hole", stone: 1850, kind: "empower" },
  { name: "Burst of Anger", stone: 1740, kind: "empower" }, { name: "Frost Shield", stone: 1250, kind: "defensive" }, { name: "Aegis of Fire", stone: 1690, kind: "defensive" },
  { name: "Safeguard Ring", stone: 2190, kind: "defensive" }
].map(Object.freeze));
/** The three outcomes that are no skill cast (their keys in `off`): the Main Skill's casts, God of War's Blessing, the Blessings' fill. */
export const MAIN_SKILL_CASTS = Object.freeze({ key: "Main Skill", buff: 20420, seconds: 2, everySeconds: 0.2, casts: 10 });
export const GOD_OF_WAR = Object.freeze({ key: "God of War's Blessing", buff: 3, marker: 20430, seconds: 6, stacks: 5, maxStacks: 10 });
export const BLESSING_FILL = Object.freeze({ key: "Blessings", buff: 20421, seconds: 6, lastFillSeconds: 5, extraMax: 1 });
/** At most this many gains per window (record 910275584 row 2: gate 206, 0.99 s, on whole frames). */
export const MIRACULOUS_GATE = Object.freeze({ gains: 4, frames: Math.round(0.99 * TICKS) });

// The walk: 12 minutes, its first two (the opening, and more than any window reads) kept frame by frame; the rest, from one gain to another so that it
// holds whole cast intervals, averaged for the sustained figure.
const HORIZON_FRAMES = 120 * TICKS, RUN_FRAMES = 720 * TICKS;
const LOSE = 1 - MIRACULOUS_GAIN_SHARE;
const kept = new Map();
const remember = (key, make) => {
  if (!kept.has(key)) { if (kept.size > 200) kept.clear(); kept.set(key, make()); }
  return kept.get(key);
};
const castsKey = (casts) => JSON.stringify(casts.map((cast) => [cast.perSecond, cast.charges ?? 1, cast.spacingSeconds ?? 0, cast.outOfCombat ?? false]));
const buffFrames = (seconds) => Math.ceil(seconds * TICKS - EPS);

/** The frames of the Elixir casts that roll an outcome: every cast, at most MIRACULOUS_GATE.gains a window. Ascending. */
export function miraculousGainFrames(casts, frames = RUN_FRAMES) {
  const out = [];
  let window = -1, count = 0;
  for (const frame of castFramesOf(casts, frames, TICKS)) {
    const at = Math.floor((frame - 1) / MIRACULOUS_GATE.frames);
    if (at !== window) { window = at; count = 0; }
    if (count++ < MIRACULOUS_GATE.gains) out.push(frame);
  }
  return out;
}

// The stretch the long-run means are taken over, [from, to) in frames.
function longRun(gains) {
  const from = gains.find((frame) => frame >= HORIZON_FRAMES), to = gains.at(-1);
  return to > from ? [from, to] : [HORIZON_FRAMES, RUN_FRAMES];
}
// { share, points } of a level that changes on `edges` ([frame, level], ascending): the long-run mean, and [seconds, level] for the opening.
function levelOf(edges, [start, stop]) {
  let sum = 0;
  const points = [];
  edges.forEach(([frame, level], index) => {
    const end = Math.min(stop, edges[index + 1]?.[0] ?? stop), from = Math.max(start, frame);
    if (end > from) sum += (end - from) * level;
    if (frame <= 0 && points.length) points[0][1] = level; // (picked before the fight: a level up already at engagement)
    else if (frame < HORIZON_FRAMES) points.push([Math.max(0, frame) / TICKS, level]);
  });
  return { share: sum / (stop - start), points };
}

/**
 * How likely one outcome's buff is to be up.
 * @param {{ perSecond: number }[]} casts the Elixirs' cast streams
 * @param {number} seconds how long one pick keeps it
 * @param {{ refused?: boolean }} [options] `refused`: a pick while it is up does nothing (God of War's Blessing); else it renews the buff
 * @returns {{ share: number, points: [number, number][] }} the long-run share of the time, and the probability from engagement as a "steps" schedule
 */
export function miraculousUptime(casts, seconds, { refused = false } = {}) {
  return remember(`${castsKey(casts)}/${seconds}/${refused}`, () => {
    const gains = miraculousGainFrames(casts), life = buffFrames(seconds), landed = [], edges = [];
    if (!(life > 0) || !gains.length) return { share: 0, points: [[0, 0]] };
    let from = 0, up = 0, at = 0;
    // The buff a gain gives runs out `life` frames later; gains and ends in frame order, an end before a gain on the same frame.
    const step = (frame) => { const level = refused ? Math.max(0, up) : 1 - LOSE ** (at - from); if (edges.at(-1)?.[0] === frame) edges.at(-1)[1] = level; else edges.push([frame, level]); };
    const end = () => { up -= landed[from]; from += 1; };
    while (at < gains.length) {
      while (from < at && gains[from] + life <= gains[at]) { const frame = gains[from] + life; end(); step(frame); }
      const lands = MIRACULOUS_GAIN_SHARE * (refused ? 1 - up : 1);
      landed.push(lands); up += lands; at += 1;
      step(gains[at - 1]);
    }
    return levelOf([[Math.min(0, gains[0] - 1), 0], ...edges], longRun(gains));
  });
}

/**
 * The Main Skill's casts a second: each pick casts it 10 times, 0.2 s apart, until the next pick replaces its buff.
 * @param {{ perSecond: number }[]} casts
 */
export function miraculousMainSkillCasts(casts) {
  return remember(`${castsKey(casts)}/main`, () => {
    const gains = miraculousGainFrames(casts), every = Math.round(MAIN_SKILL_CASTS.everySeconds * TICKS);
    const [start, stop] = longRun(gains);
    let sum = 0;
    gains.forEach((frame, index) => {
      if (frame < start || frame >= stop) return;
      for (let cast = 1, next = index + 1; cast <= MAIN_SKILL_CASTS.casts; cast += 1) {
        while (gains[next] <= frame + cast * every) next += 1;
        sum += LOSE ** (next - index - 1);
      }
    });
    return MIRACULOUS_GAIN_SHARE * sum / ((stop - start) / TICKS);
  });
}

/** The Miraculous Touch line of a build (one: cores never stack), or null. */
export const miraculousLine = (lines = []) => lines.find((line) => MIRACULOUS_GAIN_LINE.test(line.clean ?? clean(line.text))) || null;

/**
 * Miraculous Gain on a build: plain data, or null without the line or without an Elixir cast on the dummy.
 * @param {object|null} elixirs src/elixir-model.js resolveElixirs' result
 * @param {object[]} lines the build's lines
 * @param {{ blessingSeconds?: Object<string, number>, off?: string[] }} [options] `blessingSeconds`: each Blessing's duration (default 10 s); `off`: outcomes
 *   left out (a skill's name, or the `key` above), an internal reading for the tests: the odds of the others stay 1 in 13
 * @returns {null | { gainsPerSecond, casts, share, mainSkillUsesPerSecond, mainSkill, godOfWar, blessings, sources, line, off }}
 *   `mainSkill` / `godOfWar` / `blessings`: null when left out; `blessings.held` each Blessing's share of the time at its max, `blessings.plus` the share
 *   of the time with one max stack more
 */
export function miraculousGainState(elixirs = null, lines = [], { blessingSeconds = {}, off = [] } = {}) {
  const line = miraculousLine(lines);
  const casts = elixirCastStreams(elixirs);
  if (!line || !casts.length) return null;
  const elixirCasts = casts.reduce((sum, cast) => sum + cast.perSecond, 0);
  // Every cast rolls, unless they come faster than the gate lets them.
  // (Counted on the even casts: the stored charges only add to the opening.)
  const even = casts.map(({ perSecond }) => ({ perSecond })), all = castFramesOf(even, RUN_FRAMES, TICKS).length, rolled = miraculousGainFrames(even).length;
  const gainsPerSecond = rolled < all ? elixirCasts * rolled / all : elixirCasts;
  const on = (key) => !off.includes(key);
  const uptime = (seconds, options) => miraculousUptime(casts, seconds, options).share;
  const mainSkillUsesPerSecond = on(MAIN_SKILL_CASTS.key) ? miraculousMainSkillCasts(casts) : 0;
  const held = Object.fromEntries(["Tenacity", "Agility", "Focus"].map((name) => [name, round(uptime(BLESSING_FILL.lastFillSeconds + (Number(blessingSeconds[name]) > 0 ? Number(blessingSeconds[name]) : 10)))]));
  return {
    gainsPerSecond: round(gainsPerSecond), casts, share: MIRACULOUS_GAIN_SHARE,
    mainSkillUsesPerSecond: round(mainSkillUsesPerSecond), mainSkill: on(MAIN_SKILL_CASTS.key) ? { share: round(uptime(MAIN_SKILL_CASTS.seconds)), usesPerSecond: round(mainSkillUsesPerSecond) } : null,
    godOfWar: on(GOD_OF_WAR.key) ? { share: round(uptime(GOD_OF_WAR.seconds, { refused: true })), stacks: GOD_OF_WAR.stacks } : null,
    blessings: on(BLESSING_FILL.key) ? { held, plus: round(uptime(BLESSING_FILL.seconds)), seconds: Object.fromEntries(Object.keys(held).map((name) => [name, BLESSING_FILL.lastFillSeconds + (Number(blessingSeconds[name]) > 0 ? Number(blessingSeconds[name]) : 10)])) } : null,
    sources: [line.source], line: { source: line.source, text: line.text }, ...(off.length ? { off: [...off] } : {})
  };
}

/** The Blessings' fill for src/blessing-model.js, or null when no Miraculous Gain fills them. */
export const miraculousFillOf = (state) => state?.blessings ? { held: state.blessings.held, plus: state.blessings.plus, source: "Miraculous Gain" } : null;
/** The skills of one kind it casts on this build. */
export const miraculousSkillNames = (state, kind) => state ? MIRACULOUS_SKILLS.filter((skill) => skill.kind === kind && !state.off?.includes(skill.name)).map((skill) => skill.name) : [];

/**
 * The filled Blessings together on the tick loop (one pick fills all three, so they rise and fall as one): the probability of each joint level on a frame, by
 * how long ago the last pick was. The shape src/tick-random-blessings.js stackReaders reads.
 * @param {{ perSecond: number }[]} casts
 * @param {{ name: string, maxStacks: number, seconds: number, extra: number }[]} types `seconds` a pick holds it, `extra` stacks more for the first 6 s
 */
export function miraculousBlessingWalk(casts, types) {
  const ages = [...new Set([...(types.some((type) => type.extra > 0) ? [BLESSING_FILL.seconds] : []), ...types.map((type) => type.seconds)])].sort((left, right) => left - right);
  const combos = [...ages, Infinity].map((age) => Object.fromEntries(types.map((type) => [type.name, age <= type.seconds + EPS ? type.maxStacks + (age <= BLESSING_FILL.seconds + EPS ? type.extra : 0) : 0])));
  const ups = ages.map((age) => miraculousUptime(casts, age)), split = (levels) => combos.map((_, index) => (levels[index] ?? 1) - (index ? levels[index - 1] : 0));
  const frames = new Map(), steady = split(ups.map((up) => up.share));
  const sharesAt = (frame) => { if (!frames.has(frame)) frames.set(frame, split(ups.map((up) => levelAt(up.points, frame / TICKS)))); return frames.get(frame); };
  const over = (shares, values) => shares.reduce((sum, share, index) => sum + share * values[index], 0);
  return { combos, sharesAt, mean: (value) => { const values = combos.map(value); return (frame) => over(sharesAt(frame), values); }, cycleMean: (value) => over(steady, combos.map(value)) };
}
function levelAt(points, seconds) {
  let low = 0, high = points.length - 1;
  while (low < high) { const mid = (low + high + 1) >> 1; if (points[mid][0] <= seconds + EPS) low = mid; else high = mid - 1; }
  return points[low][1];
}

const percent = (share) => `${Math.round(share * 1000) / 10}%`;
/**
 * What the outcomes' own models made of them, for the badge: { skills, mainBlock, blessingsFixed }. A skill whose buff nothing on the build takes says so.
 * @param {object} p `gain` the state above; `empowerEntries`, `aim`, `defensiveBuffs`, `blessings`, `skillHits` the planner's; `mainBlock` why the Main Skill
 *   takes no casts, or null
 */
export function miraculousDetails({ gain, mainBlock = null, empowerEntries = [], aim = null, defensiveBuffs = [], blessings = null, skillHits = [] }) {
  const skills = MIRACULOUS_SKILLS.filter((skill) => !gain.off?.includes(skill.name)).map(({ name, kind }) => {
    if (kind === "aim") {
      if (!aim?.random) return `${name}: not cast here (the build cannot trigger Empower Skills, or Aim is off)`;
      return `${name} Lv. ${aim.level}: +${round(aim.random.damagePercent)}% additional Projectile, Beam and Ailment Damage and ${aim.castSpeedPercent}% Attack and Cast Speed, up ${percent(aim.random.share)} of the time${aim.random.own ? ` beside your own Aim (${percent(aim.uptimePercent / 100)} together)` : ""}`;
    }
    if (kind === "defensive") {
      if (name === "Safeguard Ring") return `${name}: a Sentry that lowers the damage you take, not read`;
      const buff = defensiveBuffs.find((entry) => entry.name === name), hits = name === "Frost Shield" && skillHits.some((hit) => hit.modeled && /^item-trigger-random:/.test(String(hit.setupKey)));
      return `${name}${buff?.level ? ` Lv. ${buff.level}` : ""}: up ${percent(buff?.uptimeExact ?? 0)} of the time, a defence${name === "Aegis of Fire" ? " (its block chance is not read)" : ""}${hits ? ", and its hits" : ""}`;
    }
    const entry = empowerEntries.find((item) => item.skill === name && !item.superseded && (item.item?.random || item.alsoRandom)) ?? empowerEntries.find((item) => item.skill === name && item.item?.random);
    if (!entry) return `${name}: not cast here (the build cannot trigger Empower Skills)`;
    const lines = (entry.lines || []).filter((line) => line.average).map((line) => line.text);
    return `${name} Lv. ${entry.level}: up ${percent(entry.uptime)} of the time${entry.alsoRandom ? " with your own" : ""}, ${lines.length ? `${lines.join(" and ")} on average` : "nothing it raises is read here"}${name === "Black Hole" ? " (its own damage over time is not read)" : ""}`;
  });
  const fixed = [...new Set((blessings?.entries || []).filter((entry) => entry.hardCap && entry.miraculousGain).map((entry) => entry.name))];
  return { skills, mainBlock, blessingsFixed: fixed.length === 3 ? "your max stacks are fixed" : fixed.length ? `the max of ${fixed.join(", ")} is fixed` : null };
}
/**
 * What each outcome does on this build, for the badge and the hit notes. `skills`: one text per skill cast (miraculousDetails); without it the casts are
 * named only.
 */
export function miraculousText(state, { skills = null, mainBlock = null, blessingsFixed = null } = {}) {
  const parts = [], war = state.godOfWar;
  if (state.mainSkill) parts.push(mainBlock ? `no casts of the Main Skill (${mainBlock})` : `the Main Skill cast every ${MAIN_SKILL_CASTS.everySeconds} s for ${MAIN_SKILL_CASTS.seconds} s: +${state.mainSkillUsesPerSecond} uses/s`);
  if (war) parts.push(`${war.stacks} stacks of God of War's Blessing ${percent(war.share)} of the time (a pick while it is up does nothing): +${war.stacks * 10}% Movement Speed, +${war.stacks * 10}% Skill Area${war.quantity > 0 ? `, +${war.quantity} Projectile Quantity (the half projectile is lost)` : ""} while up`);
  if (state.blessings) {
    const shares = [...new Set(Object.values(state.blessings.held))].map(percent).join(" / ");
    parts.push(`every Blessing filled to its max, held ${shares} of the time (its own duration after the last fill), with +${BLESSING_FILL.extraMax} max stack ${percent(state.blessings.plus)} of the time${blessingsFixed ? ` (${blessingsFixed})` : ""}`);
  }
  if (skills) parts.push(...skills);
  else parts.push(`the Lv. ${MIRACULOUS_SKILL_LEVEL} casts of ${MIRACULOUS_SKILLS.filter((skill) => !state.off?.includes(skill.name)).map((skill) => skill.name).join(", ")}`);
  return `Miraculous Gain on ${state.gainsPerSecond} Elixir casts/s, one of ${MIRACULOUS_OUTCOMES} equal outcomes each (game record 910275584): ${parts.join("; ")} (provisional)`;
}
