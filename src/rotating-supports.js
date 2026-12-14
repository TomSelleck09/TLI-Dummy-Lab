// Supports an item grants to the Main Skill in turns (2026-12-14): "Every 10 s, gains the following effects in turn: The Main Skill is supported
// by Lv. 25 Blind and Wind Projectiles. Main Skill is supported by Lv. 25 Increased Area and Slow Projectile." (Wriggling Tango, normal and
// corroded, as a graft on the six Vorax limbs that take its donor, and as one of Illusory Chimera's random legendary affixes). Pure.
//
// Game record 229621264 (config_affix_effect, three rows; the generated recipe table keeps rows 1 and 2 and drops their counter writes):
// - row 1: gate 300 on local 0 = -1; its start action sets local 0 to -1; two node 244 in one Parallel (Active slot 1, stones 10002690 Wind
//   Projectiles and 10002730 Blind, level p1);
// - row 2: gate 300 on local 0 = 1; two node 244 in one Parallel (stones 10002400 Slow Projectile and 10002070 Increased Area, level p2);
// - row 3, no gate: Wait p0 seconds, then local 0 = -local 0.
// Proven by the rows: the supports of one turn are on together, each turn has its own level, and one turn is on at any moment (the counter only
// holds -1 or 1, so there is no gap). Inferred: the first pair is the first turn (the one write of -1 is row 1's start action; from the default 0
// neither gate would ever open), and the Wait arms itself again (the text's "Every 10 s", the shape of record 980071's counter row).
// Nothing in the record ties the counter to a fight: it runs from the moment the item's affix starts, so which turn is on when the first hit
// lands is open. Read from engagement, the first turn first, and two such items in step (open question rotating-main-skill-supports).
//
// A catalog scan finds no other record that grants supports in turns: 980071 (additional damage, src/rotating-buffs.js), 456221 (Skill Area and
// Movement Speed), 26947844 (Lv. N Delayed Pain and Frost Shield), 12024293 (Blessings) and 608081 (Paralysis or Weaken) take turns over other
// effects and have their own readers or none.
//
// Reading: a turn's grants join the Main Skill as a constant grant does (no socket, no Energy, raised by the support level lines), where the
// game's stone filter lets them. Speed, projectile counts, area and tags do not average, so the planner runs once per turn (condition
// rotatingSupportTurn; the base pass is the first turn) and mixes whole results: the sustained figure is each row's mean over the turns, and the
// 5 s / 20 s windows and the 60 s recount read each source at the value of the turn that is on (src/pass-mix.js parts).

import { passPart, passScale } from "./pass-mix.js";
import { normalizePercentageText } from "./percentage-text.js";

const FRAMES_PER_SECOND = 30;
export const ROTATION_HORIZON_SECONDS = 120;
const EPS = 1e-9;
const round = (value, digits = 9) => Math.round(value * 10 ** digits) / 10 ** digits;

const HEADER = /^Every ([\d.]+) ?s, gains? (?:the )?following effects in turn: ?(.+)$/i;
const CLAUSE_BREAK = /\.\s+(?=(?:The )?Main Skill is supported by )/i;
const CLAUSE = /^(?:The )?Main Skill is supported by (?:a )?Lv\. (\d+|\(\d+[–-]\d+\)) (.+?)\.?$/i;

// "Blind and Wind Projectiles" / "A, B, and C" as names. A name that holds an "and" itself stays whole where `isSupport` knows it.
function supportNames(text, isSupport) {
  const parts = text.split(/(,\s*(?:and\s+)?|\s+and\s+)/i);
  const names = [];
  for (let at = 0; at < parts.length; at += 2) {
    let take = at;
    for (let end = parts.length - 1; end > at; end -= 2) if (isSupport?.(parts.slice(at, end + 1).join("").trim())) { take = end; break; }
    names.push(parts.slice(at, take + 1).join("").trim());
    at = take;
  }
  return names.filter(Boolean);
}

/**
 * A line that grants the Main Skill supports in turns: { text, seconds, turns: [[{ name, level }]] }, or null. A rolled range "(15–25)" (a catalog
 * row) reads its highest level. Every clause must be such a grant: a line with another effect among its turns is not read here.
 */
export function rotatingGrantLine(text, { isSupport = null } = {}) {
  const clean = normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
  const header = clean.match(HEADER);
  if (!header || !(Number(header[1]) > 0)) return null;
  const turns = header[2].split(CLAUSE_BREAK).map((clause) => {
    const match = clause.trim().match(CLAUSE);
    if (!match) return null;
    const level = Math.max(...match[1].match(/\d+/g).map(Number));
    return supportNames(match[2], isSupport).map((name) => ({ name, level }));
  });
  return turns.length > 1 && turns.every((turn) => turn?.length) ? { text: clean, seconds: Number(header[1]), turns } : null;
}

const gcd = (a, b) => b ? gcd(b, a % b) : a;

/**
 * The build's rotation over every such line, or null without one. The lines run in step from 0 s; lines of one period share their turns, lines of
 * different periods give each combination its own turn.
 * @param {Array<{ text, source }>} modifierTexts the build's lines
 * @returns {null|{ lines, cycleSeconds, turns: Array<{ share, grants: Array<{ name, level, source, text, seconds, everySeconds }> }>, points: Array<[number, number]> }}
 *   `turns[0]` the one on at 0 s, `share` its share of the time, `points` [seconds, turn] over ROTATION_HORIZON_SECONDS
 */
export function supportRotation(modifierTexts = [], { isSupport = null } = {}) {
  const lines = modifierTexts.flatMap((line) => {
    const read = rotatingGrantLine(line.text, { isSupport });
    return read ? [{ ...read, source: line.source, ...(line.slot ? { slot: line.slot } : {}) }] : [];
  });
  if (!lines.length) return null;
  const periods = lines.map((line) => Math.max(1, Math.round(line.seconds * FRAMES_PER_SECOND)) * line.turns.length);
  const horizon = ROTATION_HORIZON_SECONDS * FRAMES_PER_SECOND;
  const cycle = Math.min(horizon, periods.reduce((all, period) => all / gcd(all, period) * period, 1));
  const edges = new Set([0]);
  lines.forEach((line, index) => { const step = periods[index] / line.turns.length; for (let at = step; at < horizon; at += step) edges.add(at); });
  const turns = [], byKey = new Map(), points = [], starts = [...edges].sort((a, b) => a - b);
  starts.forEach((start, index) => {
    const picks = lines.map((line, item) => Math.floor(start / (periods[item] / line.turns.length)) % line.turns.length);
    const key = picks.join(",");
    if (!byKey.has(key)) {
      byKey.set(key, turns.length);
      const grants = new Map();
      lines.forEach((line, item) => { for (const grant of line.turns[picks[item]]) if (!(grants.get(grant.name)?.level >= grant.level)) grants.set(grant.name, { ...grant, source: line.source, text: line.text, seconds: line.seconds, everySeconds: line.seconds * line.turns.length }); });
      turns.push({ frames: 0, grants: [...grants.values()] });
    }
    const turn = byKey.get(key), end = Math.min(cycle, starts[index + 1] ?? horizon);
    if (end > start) turns[turn].frames += end - start;
    if (points.at(-1)?.[1] !== turn) points.push([start / FRAMES_PER_SECOND, turn]);
  });
  return { lines, cycleSeconds: cycle / FRAMES_PER_SECOND, turns: turns.map(({ frames, grants }) => ({ share: frames / cycle, grants })), points };
}

const toMainSkill = (grant) => !["passive", "tag"].includes(grant.target);

/**
 * The item grants of one turn: the constant ones and this turn's, one copy of a support each (the higher level, the constant one on a tie: the
 * rule a grant follows against a socketed copy). The other turns' supports follow, marked `offTurn`: they support nothing in this pass and
 * stay on the setup for the list of granted supports.
 */
export function turnGrants(constant = [], rotation = null, turn = 0) {
  if (!rotation) return constant;
  const now = rotation.turns[turn]?.grants || [];
  const best = (name, level) => constant.some((grant) => toMainSkill(grant) && grant.active && grant.name === name && grant.level >= level);
  const on = now.filter((grant) => !best(grant.name, grant.level));
  const kept = constant.filter((grant) => !(toMainSkill(grant) && grant.active && on.some((item) => item.name === grant.name)));
  const taken = new Set([...on, ...kept.filter((grant) => toMainSkill(grant) && grant.active)].map((grant) => grant.name)), off = new Map();
  for (const item of rotation.turns) for (const grant of item.grants) if (!taken.has(grant.name) && !(off.get(grant.name)?.level >= grant.level)) off.set(grant.name, grant);
  const entry = (grant, extra = {}) => ({ name: grant.name, level: grant.level, source: grant.source, text: grant.text, active: true, reason: "item grant in turns", rotating: { seconds: grant.seconds, everySeconds: grant.everySeconds, source: grant.source }, ...extra });
  return [...kept, ...on.map((grant) => entry(grant)), ...[...off.values()].map((grant) => entry(grant, { offTurn: true }))];
}

/** "10 s of every 20 s", for a support's `rotating` tag. */
export const turnText = (rotating) => `${round(rotating.seconds, 2)} s of every ${round(rotating.everySeconds, 2)} s`;

/**
 * The timed parts of the mix: each source at the value of the turn that is on. `sources`: [{ key, values }], the source's steady figure in each
 * turn (values[0] the base pass's, which the ledgers hold). A source the first turn gives nothing has no ledger to scale and is left out.
 */
export function turnParts(rotation, sources = []) {
  return sources.flatMap(({ key, values }) => {
    const base = Number(values[0]);
    if (!(base > 0)) return [];
    const ratios = values.map((value) => (Number(value) || 0) / base), scale = passScale(ratios);
    if (!scale) return [];
    const levels = ratios.map((ratio) => round(scale.level(ratio), 12));
    return [{ ...passPart(key, scale, rotation.points.map(([seconds, turn]) => [seconds, levels[turn]])), ratios }];
  });
}

/** A source's average over [0, seconds) (0: over the whole cycle) relative to its first turn's value. */
export function turnFactor(rotation, values, seconds = 0) {
  const base = Number(values[0]);
  if (!(base > 0)) return 1;
  const shares = seconds > 0 ? rotation.points.reduce((list, [at, turn], index) => { const end = Math.min(seconds, rotation.points[index + 1]?.[0] ?? ROTATION_HORIZON_SECONDS); if (end > at) list[turn] += (end - at) / seconds; return list; }, rotation.turns.map(() => 0)) : rotation.turns.map((turn) => turn.share);
  return shares.reduce((sum, share, turn) => sum + share * (Number(values[turn]) || 0), 0) / base;
}

// One object's numeric fields named here, each the turns' weighted mean; every other field the first turn's.
const meanFields = (items, shares, fields) => ({ ...items[0], ...Object.fromEntries(fields.filter((field) => items.some((item) => Number.isFinite(item?.[field]))).map((field) => [field, items.reduce((sum, item, turn) => sum + shares[turn] * (Number(item?.[field]) || 0), 0)])) });

/**
 * The sustained window over the turns: every row (beam, hits, damage over time, each Reap source, Ill Omen, Turbulence) and the total are the
 * turns' weighted means of whole planner results, exact in each turn's own rates, counts and uptimes. A row only a later turn has joins at its share.
 * @param {object[]} windows damagePaths.sustained of each turn (the base pass first)
 */
export function meanSustained(windows, rotation) {
  const shares = rotation.turns.map((turn) => turn.share);
  const rows = (pick) => {
    const keys = [...new Set(windows.flatMap((window) => (pick(window) || []).map((row) => row.key)))];
    return keys.map((key) => {
      const own = windows.map((window) => (pick(window) || []).find((row) => row.key === key) || null), first = own.find(Boolean);
      const dps = own.reduce((sum, row, turn) => sum + shares[turn] * (row?.dps || 0), 0);
      return dps === first.dps ? first : { ...first, dps, turnDps: own.map((row) => row?.dps || 0) };
    });
  };
  const [base] = windows;
  const reaping = base.reaping ? meanFields(windows.map((window) => window.reaping), shares, ["reapingDps", "totalDotDps"]) : base.reaping;
  if (reaping) {
    // The Reap sources are the build's own lines, the same list in every turn.
    if (windows.every((window) => window.reaping?.sources?.length === base.reaping.sources?.length)) reaping.sources = (base.reaping.sources || []).map((_, index) => meanFields(windows.map((window) => window.reaping.sources[index]), shares, ["reapingDps", "reapsPerSecond", "damagePerReap"]));
    if (base.reaping.nightfall) reaping.nightfall = meanFields(windows.map((window) => window.reaping.nightfall), shares, ["dps", "removalsPerSecond"]);
  }
  return {
    ...meanFields(windows, shares, ["beamDps", "totalDps"]), hits: rows((window) => window.hits), dots: rows((window) => window.dots), reaping,
    illOmen: base.illOmen ? meanFields(windows.map((window) => window.illOmen), shares, ["dps", "basisDps"]) : base.illOmen,
    turbulence: base.turbulence ? meanFields(windows.map((window) => window.turbulence), shares, ["dps", "basisDps"]) : base.turbulence
  };
}

// The planner result of each turn behind a result's `rotatingSupports` summary (the first turn is the result itself: null), for the badges of
// the supports that turn grants (src/skill-coverage.js, src/line-coverage.js). Kept off the result, so it is neither stored nor compared.
const turnPlanners = new WeakMap();
export const rememberTurnPlanners = (summary, planners) => { turnPlanners.set(summary, planners); return summary; };
/** The planner result of `turn` behind `planner` (the planner itself for the first turn, or where none was kept). */
export const turnPlanner = (planner, turn) => (turn > 0 && turnPlanners.get(planner?.rotatingSupports)?.[turn]) || planner;

/**
 * What a carried rotating line does on this build: { active, supports: [{ name, turn, level, applied, reason }] } for `text`, or null when the line is
 * not one the planner carries.
 */
export function carriedRotation(planner, text) {
  const summary = planner?.rotatingSupports, read = summary ? rotatingGrantLine(text) : null;
  if (!read || !summary.lines.some((line) => line.text === read.text)) return null;
  return { active: summary.active, reason: summary.reason, supports: summary.turns.flatMap((turn) => turn.supports.filter((support) => support.text === read.text).map((support) => ({ ...support, turn: turn.index }))) };
}
