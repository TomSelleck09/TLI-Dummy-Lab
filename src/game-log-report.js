// "Report an import problem" in the "Import from game" dialog: the importer facts a report carries, and the build data a player may add to it
// ("TLBLOG1:" codes). Pure but for the codec's streams; nothing is sent here (src/feedback-dialog.js sends).
//
// Privacy: reports are public, so the data is built by an allowlist, never by taking known names out. LOG_FIELDS below names every field that can
// be sent, each with the form its value must have: a game id, a number, true or false. There is no form for text, so a name, a path or an account
// id has no place to be in. Unknown fields are never looked at, and a table's own keys are not sent (its rows become a plain list). A skill item's
// instance id becomes its game id and a running number ("7007_1"). The text part of a report comes from importing that same clean data.
//
// The data is one login after the merge (src/game-log-import.js mergedSnapshot): what the import read from the chosen login and from the older ones
// that filled it. Importing it gives the same build (tests/importer-logs-and-report.test.js; scripts/read-import-report.mjs does it for a report).
import { EXPECTED_LOG_SECTIONS, importSnapshot, mergedSnapshot } from "./game-log-import.js";
import { IMPORT_REPORT_PREFIX, isImportReportCode } from "./build-code-compact.js";
import { TOB1_PREFIX, decodeTob1Json, encodeTob1Build } from "./tob1-code.js";

/** Longer codes lose whole sections (DROP_ORDER): GitHub takes 65,000 characters for the whole report. */
export const IMPORT_REPORT_MAX_CHARS = 50000;
/** The sections left out of a code that is too long, the least needed for an import problem first. */
const DROP_ORDER = [["Talents", ["geniusInfos"]], ["Pacts", ["ContractInfosV2", "ServantInfos"]], ["Slates", ["bag.dressingTalentBlocks", "talentBlockInfluence"]], ["Skills", ["skills", "skillLayout", "SkillSlot", "bag.dressSkillItems"]], ["Hero traits and memories", ["heroCharacterv3OverView"]], ["Gear", ["bag.wearItems"]]];

// ---------------------------------------------------------------- the allowlist

const ID = /^\d{1,10}$/, WHOLE = /^-?\d{1,6}$/, NUMBER = /^-?\d{1,7}(?:\.\d{1,20})?(?:e[+-]?\d{1,2})?$/i, FLAG = /^(?:true|false)$/;
/** A table: its rows (each of form `row`) as a list; `needs` is the field a row is worthless without. */
const table = (row, needs = "") => ({ row, needs });
const affixes = table({ Id: ID, DynArgs: table(NUMBER) }, "Id");
const gearItem = { BaseId: ID, UniqueItmId: ID, Level: WHOLE, cost: NUMBER, BaseAttrAffix: affixes, BaseAffix: affixes, FixedBaseAffix: affixes, Prefix: affixes, Suffix: affixes, PrefixSlots: table({ affixId: ID }), SuffixSlots: table({ affixId: ID }), EnchantAffixs: affixes, ChipAffix: affixes };
const slateItem = { BaseId: ID, UniqueItmId: ID, ShapeId: ID, Direction: WHOLE, InfluenceId: ID, growCount: WHOLE, BaseTalentList: table(ID), EnchantTalentList: table(ID), talentSlotList: table({ talentId: ID, effectDevilBlockIdx: WHOLE }) };
const skillItem = { Id: "item", Level: WHOLE, Prefix: affixes, Suffix: affixes };
const prismItem = { BaseId: ID, BaseAttrAffix: affixes, BaseAffix: affixes, Prefix: affixes };
const memory = { BaseId: ID, RareValue: WHOLE, ReminiscenceLevel: WHOLE, BaseAttrAffix: affixes, BaseAffix: affixes, Suffix: affixes, InherentOffset: table(NUMBER), AwakenAffix: affixes };
/** Every field a report can carry, in the log's own names: the fields the importer reads, no other (a test compares the two). */
export const LOG_FIELDS = Object.freeze({
  player: { HeroPurchaseId: ID, Level: WHOLE },
  bag: { wearItems: table({ Index: WHOLE, Item: gearItem }), dressSkillItems: table({ Index: WHOLE, Item: skillItem }), dressingTalentBlocks: table({ Index: WHOLE, Item: slateItem }) },
  geniusInfos: { info: table({
    geniusCareerId: ID,
    geniusList: table({ geniusId: ID, point: NUMBER, position: { x: WHOLE, y: WHOLE } }),
    bonusGeniusInfo: table({ value: { geniusId: ID, isPrismSkill: FLAG } }),
    prismInfo: { geniusId: ID, item: prismItem, extAffix: affixes }
  }) },
  skillLayout: { slots: table({ key: WHOLE, value: { skillId: "item" } }) },
  skills: { skills: table(skillItem) },
  talentBlockInfluence: {},
  SkillSlot: { costSlot: table(WHOLE) },
  ContractInfosV2: {
    ContractDatas: table({ areaId: WHOLE, servantId: ID }),
    pointDatas: table({ contractPointId: ID, isActive: FLAG, selectContract: WHOLE, tattoInfo: { BaseId: ID, BaseAffix: affixes }, Modifiers: affixes })
  },
  ServantInfos: { servantData: table({ servantId: ID, starLevel: WHOLE }) },
  heroCharacterv3OverView: { heroPurchaseId: ID, pointOverView: { activeId: table(ID) }, treeActivatedNodes: table({ node_id: ID, matched_slot: WHOLE }, "node_id"), reminiscenceOverView: { reminiscence: table({ index: WHOLE, detail: memory }) } }
});

const isObject = (value) => Boolean(value && typeof value === "object");
const CUT = "...", isCutRow = (value) => isObject(value) && Object.hasOwn(value, CUT);
/** `value` in the form `form`, or undefined when it has another one. `item` numbers the item ids. */
function clean(value, form, item) {
  if (form === "item") return typeof value === "string" ? item(value) : undefined;
  if (form instanceof RegExp) return typeof value === "string" && form.test(value) ? value : undefined;
  if (!isObject(value)) return undefined;
  if (Object.hasOwn(form, "row")) {
    const rows = [];
    for (const row of Object.values(value)) {
      if (isCutRow(row)) { rows.push({ [CUT]: {} }); continue; } // where the log cut the table short
      const kept = clean(row, form.row, item);
      if (kept !== undefined && (!form.needs || kept[form.needs] !== undefined)) rows.push(kept);
    }
    return rows;
  }
  const out = {};
  for (const [name, field] of Object.entries(form)) {
    const kept = Object.hasOwn(value, name) ? clean(value[name], field, item) : undefined;
    if (kept !== undefined) out[name] = kept;
  }
  return out;
}
/** A tree with the allowlist's fields only. Item ids are numbered 1, 2, 3 … in the order they come. */
export function cleanLogTree(tree) {
  const numbers = new Map();
  const item = (id) => {
    if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
    return `${/^(\d{1,8})_/.exec(id)?.[1] ?? "0"}_${numbers.get(id)}`;
  };
  return clean(isObject(tree) ? tree : {}, LOG_FIELDS, item);
}

const sectionNames = (list) => (Array.isArray(list) ? EXPECTED_LOG_SECTIONS.filter((name) => list.includes(name)) : []);
const dayOf = (stamp) => /^\d{4}-\d{2}-\d{2}/.exec(String(stamp ?? ""))?.[0] ?? null;
/** The report's data from any object: the allowlist applied (also to a code read back, which anyone can write). */
function cleanData(data) {
  const omitted = DROP_ORDER.map(([name]) => name).filter((name) => Array.isArray(data?.omitted) && data.omitted.includes(name));
  return { version: 1, day: dayOf(data?.day), cut: sectionNames(data?.cut), dropped: sectionNames(data?.dropped), ...(omitted.length ? { omitted } : {}), build: cleanLogTree(data?.build) };
}

/** The clean data of one login, merged as the import merges it: only worn gear, equipped skills, slates, pacts and memories. */
export function importReportData(scan, dumpId, idMap) {
  const { tree, chosen, skills, points } = mergedSnapshot(scan, dumpId, idMap);
  const build = { ...tree }, slots = [...skills.slots.values()], cutRow = skills.cut ? [{ [CUT]: {} }] : [];
  // The equipped skills alone (the log lists every owned one), in the tables this login had, so a missing one is still seen as missing.
  if (tree.skills) build.skills = { skills: [] };
  if (slots.length || tree.bag) build.bag = { ...tree.bag, ...(slots.length || tree.bag?.dressSkillItems ? { dressSkillItems: [...slots.filter(({ item }) => item).map(({ slot, item }) => ({ Index: slot, Item: item })), ...cutRow] } : {}) };
  const bare = slots.filter(({ item }) => !item);
  if (tree.skillLayout || bare.length) build.skillLayout = { slots: [...bare.map(({ slot, itemId }) => ({ key: slot, value: { skillId: itemId } })), ...cutRow] };
  if (tree.ContractInfosV2) build.ContractInfosV2 = { ...tree.ContractInfosV2, pointDatas: [...Object.values(tree.ContractInfosV2.pointDatas || {}), ...points] };
  if (tree.ServantInfos) {
    const equipped = new Set(Object.values(tree.ContractInfosV2?.ContractDatas || {}).map((entry) => entry?.servantId));
    build.ServantInfos = { servantData: Object.values(tree.ServantInfos.servantData || {}).filter((entry) => equipped.has(entry?.servantId)) };
  }
  return cleanData({ day: chosen.stamp, cut: chosen.cutSections, dropped: chosen.droppedSections, build });
}

/** The data as a scan of one login, for importSnapshot (id "report"). */
export function importReportScan(data) {
  const { day, cut, dropped, build } = cleanData(data);
  return { dumps: [{ id: "report", stamp: `${day || "2000-01-01"}T00:00:00.000Z`, character: 1, identified: true, accountGroup: null, topLevelCut: false, cutSections: cut, droppedSections: dropped, changesAfter: 0, attributeSnapshotAfter: false, tree: build }] };
}

// ---------------------------------------------------------------- the code

/** Packs the data ("TLBLOG1:" + base64url of deflated JSON). Over `max` characters it leaves out whole sections, named in `omitted`. */
export async function encodeImportReport(data, { max = IMPORT_REPORT_MAX_CHARS } = {}) {
  const kept = cleanData(data), omitted = [];
  const pack = async () => IMPORT_REPORT_PREFIX + (await encodeTob1Build(omitted.length ? { ...kept, omitted } : kept)).slice(TOB1_PREFIX.length);
  let code = await pack();
  for (const [name, paths] of DROP_ORDER) {
    if (code.length <= max) break;
    for (const path of paths) { const keys = path.split("."), last = keys.pop(), node = keys.reduce((at, key) => at?.[key], kept.build); if (node) delete node[last]; }
    omitted.push(name);
    code = await pack();
  }
  return { code, omitted };
}
/** Reads a code back, allowlist applied. Throws an Error with a plain reason. */
export async function decodeImportReport(text) {
  if (!isImportReportCode(text)) throw new Error("This is not build data from an import report.");
  let data;
  try { data = await decodeTob1Json(TOB1_PREFIX + text.trim().slice(IMPORT_REPORT_PREFIX.length)); }
  catch { throw new Error("The import report's data is damaged or cut short."); }
  return cleanData(data);
}

// ---------------------------------------------------------------- the report's text

const TEXT_LINES = 40, TEXT_CHARS = 5000;
const SECTION_NAMES = { character: "Character", gear: "Gear", talents: "Talents", skills: "Skills", slates: "Slates", pacts: "Pacts", hero: "Hero traits and memories" };
const LOG_STATES = { ok: "read", unreadable: "could not be read", writing: "login still being written", "logging-off": "logging was off at login", "no-login": "no login in it", "unknown-format": "not a game log" };
const count = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0);
function logFileText(facts, index) {
  const parts = [`${(count(facts?.size) / 1e6).toFixed(1)} MB${facts?.partial ? " (end of the file read)" : ""}`, LOG_STATES[facts?.status] || "unknown"];
  if (facts?.status === "unreadable") { if (/^[A-Za-z]{1,40}$/.test(facts.errorName || "")) parts.push(facts.errorName); }
  else {
    parts.push(`game log lines: ${facts?.gameLog ? "yes" : "no"}`, `logins: ${count(facts?.logins)}`);
    for (const [key, label] of [["incompleteDumps", "still being written"], ["skippedDumps", "not parsed"], ["loginsWhileLoggingOff", "while logging was off"]]) if (count(facts?.[key])) parts.push(`${label}: ${count(facts[key])}`);
  }
  return `- log ${index + 1}: ${parts.join(", ")}`;
}
/**
 * The report's automatic text (English, as every report): counts and what was not read. `report` is the import's own report (counts and section names
 * are taken from it, no text), `cleanReport` the report of importing the clean data (its lines hold the game's texts and typed values only).
 */
export function importProblemText({ report = null, cleanReport = null, logs = [], failed = false } = {}) {
  const lines = [logs.length ? "Log files:" : "Log files: none read", ...logs.map(logFileText)];
  if (failed) lines.push("Import: this login could not be turned into a build");
  else if (!report) lines.push("Import: no character data found");
  if (report) {
    const day = dayOf(report.source?.stamp);
    lines.push(`Login: ${day || "day unknown"}${report.source?.changesAfter ? `, ${count(report.source.changesAfter)} build changes after it` : ""}`, "Imported / not read / missing:");
    for (const [key, name] of Object.entries(SECTION_NAMES)) {
      const counts = report.counts?.[key] || {}, filled = report.sources?.[key]?.from?.length;
      lines.push(`- ${name}: ${count(counts.imported)} / ${count(counts.unresolved)} / ${count(counts.missing)}${filled ? ` (filled from ${count(filled)} other login${filled === 1 ? "" : "s"})` : ""}`);
    }
  }
  const found = Object.entries(SECTION_NAMES).flatMap(([key, name]) => ["unresolved", "missing"].flatMap((kind) => (cleanReport?.sections?.[key]?.[kind] || []).map((entry) => `- ${name}, ${kind === "missing" ? "missing" : "not read"}: ${entry.item}${entry.reason && !entry.boxed ? ` (${entry.reason})` : ""}`)));
  if (found.length) lines.push("What was not read:");
  let left = found.length, size = lines.join("\n").length;
  for (const line of found) {
    if (found.length - left >= TEXT_LINES || size + line.length > TEXT_CHARS) break;
    lines.push(line); size += line.length + 1; left -= 1;
  }
  if (left) lines.push(`- and ${left} more`);
  return lines.join("\n");
}

/** The data as JSON to read: a row that fits on a line takes one. */
function readableJson(value, indent = "") {
  const line = JSON.stringify(value);
  if (!isObject(value) || line.length + indent.length <= 100) return line;
  const inner = `${indent}  `, list = Array.isArray(value);
  const rows = Object.entries(value).map(([key, entry]) => `${inner}${list ? "" : `${JSON.stringify(key)}: `}${readableJson(entry, inner)}`);
  return `${list ? "[" : "{"}\n${rows.join(",\n")}\n${indent}${list ? "]" : "}"}`;
}

/**
 * Everything the report dialog shows and sends: { text, code, preview, omitted }. `preview` is the code read back, so it is exactly what is sent.
 * `scan` and `dumpId` are the shown login's (none: no character was found, so there is no data to add), `report` its import's report.
 */
export async function importProblem({ scan = null, dumpId = null, report = null, logs = [], idMap = null } = {}) {
  if (!scan || !dumpId || !idMap) return { text: importProblemText({ logs }), code: "", preview: "", omitted: [] };
  let cleanReport = null, code = "", omitted = [], preview = "", own = report;
  if (!own) { try { own = importSnapshot(scan, dumpId, idMap).report; } catch { own = null; } }
  try {
    const data = importReportData(scan, dumpId, idMap);
    ({ code, omitted } = await encodeImportReport(data));
    preview = readableJson(await decodeImportReport(code));
    cleanReport = importSnapshot(importReportScan(data), "report", idMap).report;
  } catch { /* the facts alone, or the data without the details */ }
  return { text: importProblemText({ report: own, cleanReport, logs, failed: !own }), code, preview, omitted };
}
