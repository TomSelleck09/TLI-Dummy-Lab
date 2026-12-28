// A Blessing gain line's game record, read for the gain's rate (2026-12-10; the consumption cores' Agility gain, src/consumption-procs.js
// agilitySourceRate). One line → its recipe (src/recipe-interpreter.js interpretLine: the line's game ids, else its wording) → every row with a
// node that gives the Blessing's buff (320 Agility, 340 Tenacity, 380 Focus) → one descriptor per row:
//   trigger      the row's trigger (src/recipe-interpreter.js TRIGGERS), null for a row with none (a periodic or a movement row)
//   crit         "crit" when the trigger needs the crit tag 5001010, "nonCrit" for the non-crit hit tag 5001050, else null
//   tags         the trigger's other `mine` tags (a skill type: Projectile 6001110, Mobility 6000010, Spell 6001100, Elixir 6000420), tagNames
//                their names (src/recipe-interpreter.js tagName)
//   once         the trigger's once-per-frame-per-target flag (bTriggerOnceWithSameSourceEntity): at most 30 successes a second on the dummy
//   chancePercent  gate 188 `probability` (row or node), null when the recipe table leaves it unbound (the caller reads the line's text)
//   cooldownSeconds gate 206 `cooldown` (row or node), null when unbound
//   stacks       node 301 `num` (1 when unbound: the caller reads the text), "max" for node 307 toMaxLimit
//   share        1 ÷ N for N buff nodes each behind a Probability comp with bAverage ("a random Blessing": one of them per success)
//   periodicSeconds node 303's interval (a gain every N s), movingGate: row gate 10 on the moving state 4000600, fullLifeGate: on Full Life 4000411
//   perMetres    a node 612 collector on data type 10000100 (distance moved, game units: value p0 × 100) that runs this row
//   inTurn       a row gated by node 300 on a counter local with a Wait: { waitSeconds, cycle } (the Blessings given one after another)
//   targetBuff   gate 184 on a buff held by the target (Numbed 170), notWithinMeters gate 189 Not (the target beyond N m: "distant")
//   minion       a row a node 111 hands to your Minions (filter target 3)
// Pure reading of the generated recipe table; the rate itself is the caller's. Nothing is guessed: a row with a gate this reader does not
// name keeps it in `unknownGates`.
import { affixRecipe, affixRecipesLoaded, evaluate, interpretLine, loadAffixRecipes, tagName } from "./recipe-interpreter.js";

try { await loadAffixRecipes(); } catch { /* the browser before the table loads: every reading returns null */ }

export const BLESSING_BUFF_IDS = Object.freeze({ Agility: 320, Tenacity: 340, Focus: 380 });
const GAIN_NODES = new Set([301, 303, 307, 374, 342]);
const CRIT_TAG = 5001010, NON_CRIT_TAG = 5001050, MOVING_STATE = 4000600, FULL_LIFE_STATE = 4000411, DISTANCE_DATA_TYPE = 10000100;
const buffOf = (node) => Number(node?.p?.buff ?? node?.p?.buffCfgId ?? node?.p?.id);
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

const cache = new Map();
/**
 * @param {string|object} lineOrText a modifier line ({ text, origin, source, … }) or its text
 * @param {string} blessing "Agility" | "Tenacity" | "Focus"
 * @returns {null | { id, rows: object[] }}
 */
export function blessingGainRecord(lineOrText, blessing = "Agility") {
  if (!affixRecipesLoaded()) return null;
  const line = typeof lineOrText === "string" ? null : lineOrText;
  const text = clean(line ? line.text : lineOrText);
  const buff = BLESSING_BUFF_IDS[blessing];
  if (!text || !buff) return null;
  const key = `${blessing}|${line?.origin ?? ""}|${line?.source ?? ""}|${text}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  try {
    const chosen = interpretLine(text, { line, origin: line?.origin ?? null })?.chosen;
    const recipe = chosen?.id ? affixRecipe(chosen.id) : null;
    if (recipe) out = readRows(chosen.id, recipe, chosen.params || {}, buff);
  } catch { out = null; }
  cache.set(key, out);
  return out;
}

/** The rows of one recipe by game id with no line's numbers bound (the census: every buff row read, its numbers from the caller's text). */
export function blessingGainRecordById(id, blessing = "Agility") {
  const recipe = affixRecipesLoaded() ? affixRecipe(Number(id)) : null;
  return recipe && BLESSING_BUFF_IDS[blessing] ? readRows(id, recipe, {}, BLESSING_BUFF_IDS[blessing]) : null;
}

function readRows(id, recipe, params, buff) {
  // A parameter the line's numbers did not bind reads as unbound (null), never as 0.
  const missing = (expr) => [...JSON.stringify(expr).matchAll(/\bp(\d+)\b/g)].some((match) => !(`p${match[1]}` in params));
  const value = (expr) => { if (expr === undefined || expr === null || missing(expr)) return null; const number = Number(evaluate(expr, params, { scale: 1 }).value); return Number.isFinite(number) ? number : null; };
  const rows = recipe.r || [];
  const rowNo = (row, index) => row.no ?? index + 1;
  // Rows a node 111 hands to the Minions, and rows a distance collector (node 612, data type 10000100) runs.
  const minionRows = new Set(), metreRows = new Map();
  for (const row of rows) for (const node of row.e || []) {
    if (node.n === 111 && [].concat(node.to || []).includes(3)) for (const no of [].concat(node.p?.affixes || [])) minionRows.add(Number(no));
    if (node.n === 612 && Number(node.p?.dataType) === DISTANCE_DATA_TYPE) { const units = value(node.p?.value); metreRows.set(Number(node.p?.affix), Number.isFinite(units) && units > 0 ? units / 100 : null); }
  }
  const counterRows = rows.filter((row) => (row.g || []).some((gate) => gate.n === 300) && (row.e || []).some((node) => GAIN_NODES.has(node.n)));
  const out = [];
  rows.forEach((row, index) => {
    // A node with its own receivers (`to`: enemies 8, Minions 3, another row's copy 4) gives the Blessing to another unit, not to you.
    const nodes = (row.e || []).filter((node) => GAIN_NODES.has(node.n) && buffOf(node) === buff && ![].concat(node.to || []).length);
    if (!nodes.length) return;
    const no = rowNo(row, index);
    const gainNodes = (row.e || []).filter((node) => GAIN_NODES.has(node.n));
    const averaged = gainNodes.filter((node) => node.comp === "Probability" && (node.d || []).some((d) => d?.t === "Probability" && d?.p?.bAverage));
    const node = nodes[0];
    const mine = [].concat(row.tr?.tags?.mine || []).map(Number);
    const descriptor = { row: no, index, trigger: Number(row.tr?.id) >= 1000000 ? Number(row.tr.id) : null, once: Boolean(row.tr?.once),
      crit: mine.includes(CRIT_TAG) ? "crit" : mine.includes(NON_CRIT_TAG) ? "nonCrit" : null, tags: mine.filter((tag) => tag !== CRIT_TAG && tag !== NON_CRIT_TAG), tagNames: mine.filter((tag) => tag !== CRIT_TAG && tag !== NON_CRIT_TAG).map((tag) => tagName(tag)),
      others: [].concat(row.tr?.tags?.others || []).map(Number), chancePercent: null, chanceUnbound: false, cooldownSeconds: null, cooldownUnbound: false,
      stacks: node.n === 307 && node.p?.toMaxLimit ? "max" : 1, stacksUnbound: false, share: averaged.length > 1 && averaged.includes(node) ? 1 / averaged.length : 1,
      minion: minionRows.has(no), unknownGates: [] };
    if (node.n === 301 || node.n === 374) { const num = node.p?.num; if (num !== undefined) { const n = value(num); if (Number.isFinite(n) && n > 0) descriptor.stacks = n; else descriptor.stacksUnbound = true; } }
    if (node.n === 303) { const seconds = value(node.p?.interval); if (Number.isFinite(seconds) && seconds > 0) descriptor.periodicSeconds = seconds; else descriptor.periodicUnbound = true; }
    if (metreRows.has(no)) { if (metreRows.get(no) > 0) descriptor.perMetres = metreRows.get(no); else descriptor.perMetresUnbound = true; }
    const readGate = (gate) => {
      if (gate.n === 188) { const p = value(gate.p?.probability); if (Number.isFinite(p)) descriptor.chancePercent = Math.max(0, p); else descriptor.chanceUnbound = true; }
      else if (gate.n === 206) { const s = value(gate.p?.cooldown); if (Number.isFinite(s) && s > 0) descriptor.cooldownSeconds = s; else descriptor.cooldownUnbound = true; }
      else if (gate.n === 10 && Number(gate.p?.tag) === MOVING_STATE) descriptor.movingGate = true;
      else if (gate.n === 10 && Number(gate.p?.tag) === FULL_LIFE_STATE) descriptor.fullLifeGate = true;
      else if (gate.n === 184 && gate.p?.bUseBuffCfgId && Number(gate.p?.buff) > 0) descriptor.targetBuff = Number(gate.p.buff);
      else if (gate.n === 189 && gate.comp === "Not") { const range = value(gate.p?.range); if (Number.isFinite(range)) descriptor.notWithinMeters = range / 100; }
      else if (gate.n === 300 && counterRows.length > 1) {
        const wait = (row.e || []).flatMap((item) => item.d || []).find((d) => d?.t === "Wait");
        descriptor.inTurn = { waitSeconds: Number(wait?.p?.wait) || null, cycle: counterRows.length };
      }
      else descriptor.unknownGates.push(gate.n);
    };
    for (const gate of row.g || []) readGate(gate);
    for (const condition of [].concat(node.c || []).flat()) if (condition) readGate(condition);
    out.push(descriptor);
  });
  return out.length ? { id: Number(id), rows: out } : null;
}
