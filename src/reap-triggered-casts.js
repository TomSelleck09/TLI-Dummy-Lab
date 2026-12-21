// Skills a line casts on your Reaps (9 T Serpent Beam audit G1, 2026-12-19; research/build-9t-serpent-beam-audit-2026-12-19.md).
//
// A line whose game record runs a node 2320 cast on trigger 1000032 (your Reap) behind a gate 188 chance and a gate 206 cooldown is read here from
// the record, not by name: its chance, its cooldown, the stone it casts and that stone's level. Today one record has the shape, 96616504 (the
// Nether King's Divinity: Contamination Brand "20% chance to trigger Lv. 1 Scorching Pulse when Reaping. Interval: 2 s"; Ultimate Nether King Talent
// Node 92100010): row 1, trigger 1000032; gate 188 probability p0; node 2320 { stoneCfgId 1760, level p1, withTarget } on the enemy (to [8]) under
// gate 324 (the target alive), gate 189 (within 20 m: the dummy stands within 10 m) and gate 206 cooldown p2 (no Cooldown Recovery flag: a fixed
// interval, on the nearest whole frame, src/frame-snapping.js fixedIntervalSeconds; not in cooldown at creation, so ready at engagement). Every node
// 2320 record in the game data carries castWithGhost false, so the cast is your own (the planner's reading of every node 2320 cast: an item-
// triggered skill).
//
// The cast skill's damage that is read: its own Reap. Stone 1760 (Scorching Pulse) holds affix 26179 [1.25] (config_skill_stone, read 2026-12-19):
// "Reaps 1.25 s of Damage Over Time when the skill hits", trigger 1000033 on this skill (once per frame), node 631 reapTime p0 with reapFromSelf and
// calcReapTimeIncress, so one Reap a cast that takes your Reaping Duration (and the Reap modifiers every Reap of yours takes). Its Split 825366 deals
// one hit of row 541; that hit (Lv. 1 plus the build's level lines) is not modeled. The skill's Reap is the planner's built-in Reap of that skill
// (src/skill-hit-profiles.js builtInReaping), so a cast skill with none is not read (Not modeled).
//
// The rate. Your Reaps (the follower's are its own unit's, never 1000032 on you; the cast's own Reap falls inside its own cooldown) arrive at R a
// second, each a success with chance p; after a success the gate holds for G, then the next success is a wait of 1 ÷ (p R): one cast every
// G + 1 ÷ (p R) (the planner's reading of a chance with a cooldown, as the item pair 607440 and Blur's gain attempts; exact for Poisson Reaps). On
// the tick loop (src/tick-engine.js, Reap trigger "reaps") each Reap of yours that fires rolls it in expectation through the same gate.
import { affixRecipe, affixRecipesLoaded, evaluate, interpretLine, loadAffixRecipes } from "./recipe-interpreter.js";
import { skillGameTagsSs13 } from "./data/skills/support-eligibility-ss13.generated.js";
import { SKILL_HIT_PROFILES } from "./skill-hit-profiles.js";
import { fixedIntervalSeconds } from "./frame-snapping.js";

try { await loadAffixRecipes(); } catch { /* the browser before the table loads: every reading returns null */ }

export const REAP_TRIGGER_ID = 1000032;
const CAST_NODE = 2320;
// Gates a reap-cast row may carry that the reading answers: 188 the chance, 206 the cooldown, 324 the target alive (the dummy is), 189 a range
// (the dummy stands within 10 m; a Not range would need the dummy far: unread).
const KNOWN_GATES = new Set([188, 206, 324, 189]);
// "(Max Active Divinity: N)" on a slate line (Nether King nodes): no part of the effect's record, left out before the record is read.
const MAX_ACTIVE = /\s*\(Max Active Divinity: \d+\)\s*$/i;
export const bareReapCastText = (text) => String(text ?? "").replace(MAX_ACTIVE, "").replace(/\s+/g, " ").trim();

let stoneNames = null;
const skillOfStone = (stone) => {
  stoneNames ??= new Map(Object.entries(skillGameTagsSs13).map(([name, entry]) => [Number(entry?.stoneId), name]));
  return stoneNames.get(Number(stone)) ?? null;
};

const cache = new Map();
/**
 * The reap-cast rows of one modifier line, or null when its record has none.
 * @param {object} line a modifier line ({ text, origin, source, … })
 * @returns {null | { recordId, text, source, origin, chancePercent, cooldownSeconds, gateSeconds, level, stone, skill, reap, unknownGates, reason }}
 */
export function readReapCastLine(line) {
  if (!line || !affixRecipesLoaded()) return null;
  const text = bareReapCastText(line.text);
  if (!text || !/\bwhen Reaping\b/i.test(text)) return null;
  const key = `${line.origin ?? ""}|${text}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  try {
    const bare = { ...line, text };
    const chosen = interpretLine(text, { line: bare, origin: line.origin ?? null })?.chosen ?? interpretLine(text, {})?.chosen;
    const recipe = chosen?.id ? affixRecipe(chosen.id) : null;
    if (recipe) out = readRows(chosen.id, recipe, chosen.params || {}, text);
  } catch { out = null; }
  cache.set(key, out);
  return out;
}

function readRows(id, recipe, params, text) {
  const missing = (expr) => [...JSON.stringify(expr ?? null).matchAll(/\bp(\d+)\b/g)].some((match) => !(`p${match[1]}` in params));
  const value = (expr) => { if (expr === undefined || expr === null || missing(expr)) return null; const number = Number(evaluate(expr, params, { scale: 1 }).value); return Number.isFinite(number) ? number : null; };
  for (const row of recipe.r || []) {
    if (Number(row.tr?.id) !== REAP_TRIGGER_ID) continue;
    const node = (row.e || []).find((item) => item.n === CAST_NODE && Number(item.p?.stoneCfgId) > 0);
    if (!node) continue;
    let chancePercent = null, cooldownSeconds = null;
    const unknownGates = [];
    const gates = [...(row.g || []), ...[].concat(node.c || []).flat()].flatMap((gate) => gate?.ty === "And" ? gate.k || [] : [gate]).filter(Boolean);
    for (const gate of gates) {
      if (gate.n === 188) chancePercent = value(gate.p?.probability);
      else if (gate.n === 206) cooldownSeconds = value(gate.p?.cooldown);
      else if (!KNOWN_GATES.has(gate.n) || (gate.n === 189 && gate.comp === "Not")) unknownGates.push(gate.n);
    }
    const level = value(node.p?.level);
    const stone = Number(node.p.stoneCfgId), skill = skillOfStone(stone);
    const builtIn = skill ? SKILL_HIT_PROFILES[skill]?.builtInReaping ?? null : null;
    const reason = !skill ? `casts stone ${stone}, which the planner does not name`
      : !builtIn ? `casts ${skill}, whose damage the planner does not model (no Reap of its own)`
      : unknownGates.length ? `its record carries gate${unknownGates.length === 1 ? "" : "s"} ${unknownGates.join(", ")}, which this reading does not answer`
      : !(chancePercent > 0) ? "its chance reads 0"
      : null;
    return {
      recordId: Number(id), text, chancePercent: chancePercent ?? 100, cooldownSeconds: cooldownSeconds ?? 0, gateSeconds: cooldownSeconds > 0 ? fixedIntervalSeconds(cooldownSeconds) : 0,
      level, stone, skill, reap: builtIn ? { baseDurationSeconds: builtIn.baseDurationSeconds, source: builtIn.source } : null, unknownGates, reason
    };
  }
  return null;
}

/** Every reap-cast line of the build: { line, reading } for each modifier line whose record has the shape (one entry per line). */
export function collectReapCastLines(modifierTexts = []) {
  const out = [];
  for (const line of modifierTexts || []) {
    if (line?.origin === "derived") continue;
    const reading = readReapCastLine(line);
    if (reading) out.push({ line, reading });
  }
  return out;
}

/**
 * Casts a second from your Reaps: R your Reaps a second (the cast's own left out), p the chance, G the gate: 1 ÷ (G + 1 ÷ (p R)); with no gate p R.
 * @returns {number}
 */
export function reapCastRate({ reapsPerSecond, chancePercent, gateSeconds }) {
  const success = Math.max(0, Number(reapsPerSecond) || 0) * Math.max(0, Math.min(100, Number(chancePercent) || 0)) / 100;
  if (!(success > 0)) return 0;
  const gate = Math.max(0, Number(gateSeconds) || 0);
  return 1 / (gate + 1 / success);
}

/** Your own Reaps a second on a Reaping model's sources (src/reaping-model.js): the follower's and the reap-cast sources left out. */
export const ownReapsPerSecond = (sources = []) => sources.filter((source) => !source.follower && source.holder !== "follower" && !source.reapCast).reduce((sum, source) => sum + (Number(source.reapsPerSecond) || 0), 0);

/**
 * The Reap source of one reap-cast line at `reapsPerSecond` of your Reaps (src/reaping-model.js trigger "Reaping": one Reap per cast at the
 * rate, your Reaping Duration and the Reap modifiers on its seconds; no recovery of its own).
 */
export function reapCastSource({ line, reading }, reapsPerSecond) {
  const rate = reading.reason ? 0 : reapCastRate({ reapsPerSecond, chancePercent: reading.chancePercent, gateSeconds: reading.gateSeconds });
  const round = (value) => Math.round(value * 10000) / 10000;
  return {
    source: `${line.source}: ${reading.skill || `stone ${reading.stone}`} (Lv. ${reading.level ?? "?"}) when Reaping`, trigger: "Reaping",
    baseDurationSeconds: reading.reap?.baseDurationSeconds ?? 0, baseRecoverySeconds: rate > 0 ? 1 / rate : Math.max(reading.gateSeconds, 1), usesPerSecond: rate, fixedRecovery: true,
    reapCast: { recordId: reading.recordId, skill: reading.skill, level: reading.level, chancePercent: reading.chancePercent, gateSeconds: reading.gateSeconds, reapsPerSecond, castsPerSecond: rate, text: line.text, lineSource: line.source },
    note: `${reading.chancePercent}% of your Reaps (${round(reapsPerSecond)}/s) cast Lv. ${reading.level ?? "?"} ${reading.skill} through its ${round(reading.gateSeconds)} s gate (record ${reading.recordId}): one cast every ${rate > 0 ? round(1 / rate) : "∞"} s, each Reaping ${reading.reap?.baseDurationSeconds ?? 0} s of Damage Over Time (stone affix 26179) with your Reaping Duration (provisional: open question reap-triggered-cast-duration)`
  };
}

/**
 * The planner's report of every reap-cast line (planner.reapTriggeredCasts) and each line's badge: Provisional where a cast Reaps a DoT of yours on
 * the sustained figure, Inactive with the reason where it cannot fire (no Reap of yours, no DoT), Not modeled where the cast or a gate is not read,
 * or on the Scorching Beam Ignite path (no damage paths: that path reads no Reap but its ledger's).
 */
export function reapCastReport(entries, reaping) {
  return entries.map(({ line, reading }) => {
    const source = (reaping?.sources || []).find((item) => item.reapCast?.text === line.text && item.reapCast?.lineSource === line.source) || null;
    const base = { text: line.text, bareText: reading.text, source: line.source, recordId: reading.recordId, skill: reading.skill, level: reading.level, chancePercent: reading.chancePercent, gateSeconds: reading.gateSeconds };
    if (reading.reason) return { ...base, status: "Not modeled", reason: reading.reason };
    if (!reaping) return { ...base, status: "Not modeled", reason: "the Scorching Beam Ignite path reads no Reap but its ledger's (no damage paths on this build)" };
    if (!source) return { ...base, status: "Not modeled", reason: "no Reap source was built for it" };
    const ownReaps = source.reapCast.reapsPerSecond;
    const castsPerSecond = source.reapCast.castsPerSecond;
    if (!(ownReaps > 0)) return { ...base, status: "Inactive", reason: "no Reap of yours to trigger it", castsPerSecond: 0, reapingDps: 0 };
    if (!(source.reapingDps > 0)) return { ...base, status: "Inactive", reason: "no damage over time of yours for its Reap to settle", castsPerSecond, reapingDps: 0 };
    return { ...base, status: "Provisional", reason: source.note, castsPerSecond, ownReapsPerSecond: ownReaps, reapingDps: source.reapingDps };
  });
}

const reapCastEntry = (text, planner) => {
  const entries = planner?.reapTriggeredCasts;
  if (!Array.isArray(entries) || !entries.length) return null;
  // A slate line's "Class: <Talent type>:" prefix off, as src/calculation-coverage.js slateLineCoverage reads it.
  const bare = bareReapCastText(String(text ?? "").replace(/^[^:|·]+:\s*[^:|·]*Talent[^:|·]*:\s*/i, ""));
  return entries.find((item) => item.bareText === bare) ?? null;
};
/** The badge of a reap-cast line on this build, or null when the text is none (src/line-coverage.js refineCoverage). */
export const reapCastLineStatus = (text, planner) => reapCastEntry(text, planner)?.status ?? null;
/** Why a reap-cast line reads its badge (the slate tooltip's title, src/calculation-coverage.js slateLineCoverageReason), or "". */
export const reapCastLineReason = (text, planner) => reapCastEntry(text, planner)?.reason ?? "";
