// What an "Import from game" report entry says to the player, beside its technical label and reason (src/game-log-import.js adds both):
//   { list, thing, line, outcome, whole, id, left }
// list     "lost" (the player has to fix it by hand), "check" (imported with a guess) or "none" (nothing lost or changed: technical list only).
// thing    where to fix it: { slot, name, part }, shown "Belt: Eternity" / "Skill 2: Focused Shot, support 3".
// line     the lost line's own words, joined with colons; null when the thing itself says it all.
// outcome  what the planner did instead and what to do, a key of OUTCOMES with its numbers.
// A piece of text is [kind, English game text] (src/i18n.js displayGameText) or { t: a planner string, …its values }.
// Entries on one thing (the same words, or the same id) show under one heading; `whole` marks a lost item, skill or slate; `left` a part the
// planner has no place for, which the player cannot fix.
import { labelColon, displayGameLine, displayGameText, t } from "./i18n.js";

/** The report sections as the planner's tabs name them: the lists' group headings and the count table's rows. */
export const IMPORT_TABS = Object.freeze({ gear: "Gear", skills: "Skills", talents: "Talents", slates: "Slates", pacts: "Pacts", hero: "Hero and memories", character: "Character" });

export const UNKNOWN = Object.freeze({
  line: Object.freeze([{ t: "A line the planner doesn't know" }]),
  item: Object.freeze([{ t: "An item the planner doesn't know" }]),
  skill: Object.freeze([{ t: "A skill the planner doesn't know" }]),
  support: Object.freeze([{ t: "A support the planner doesn't know" }]),
  tree: Object.freeze([{ t: "A talent tree the planner doesn't know" }]),
  talent: Object.freeze([{ t: "A talent the planner doesn't know" }]),
  slate: Object.freeze([{ t: "A slate the planner doesn't know" }]),
  spirit: Object.freeze([{ t: "A pactspirit the planner doesn't know" }]),
  kismet: Object.freeze([{ t: "A kismet the planner doesn't know" }]),
  memory: Object.freeze([{ t: "A hero memory the planner doesn't know" }]),
  hero: Object.freeze([{ t: "A hero the planner doesn't know" }]),
  trait: Object.freeze([{ t: "A hero trait the planner doesn't know" }])
});

export const OUTCOMES = Object.freeze({
  other: "Left out. See the technical details below.",
  tab: "This whole part was left out: the planner cannot hold one of its values. Add it by hand and report it.",
  item: "The whole item was left out. Add it by hand in the Gear tab.",
  itemLine: "Left out. Add it by hand in the item's editor.",
  itemCut: "The log cuts this item short. Compare it with the game and add what is missing.",
  itemTier: "The planner has no such tier. Tier {tier}'s line was used with your values.",
  trees: "Not in the log. Pick your trees in the Talents tab.",
  tree: "The whole tree was left out. Pick it in the Talents tab.",
  talent: "Left out. Set its points on the tree by hand.",
  talentsFull: "The log stops before this tree's last talents ({count}). They were set to full points, as your core talent needs them.",
  talentsCut: "The log stops before this tree's last talents ({count}). Set their points by hand.",
  core: "Left out. Pick the core talent on the tree.",
  prism: "The whole prism was left out. Craft it in the Talents tab.",
  prismLine: "Left out. Add it by hand in the prism's editor.",
  prismBase: "The planner takes this line from the prism's base. Compare it with the game.",
  prismRange: "Set to -100%. Enter your value in the prism's editor.",
  skill: "The whole skill was left out. Add it by hand in the Skills tab.",
  skillCut: "Cut from the log. Add it by hand in the Skills tab.",
  support: "The whole support was left out. Add it by hand in the Skills tab.",
  supportTier: "Set to the default tier. Check it in the support's settings.",
  supportStars: "Stars and tier are not in the log. Set to the default. Check them in the support's settings.",
  supportNear: "The logged value fits no tier. The nearest one, tier {tier}, was used.",
  level: "Its level is not in the log. Level {level} was used.",
  protocol: "Left out. Pick it in the module's settings.",
  module: "Module affixes were never seen in a log before. Compare them with the game.",
  slate: "The whole slate was left out. Craft it in the Slates tab.",
  slateLine: "Left out. Add it by hand in the slate's editor.",
  slateParked: "Slate kept in the inventory. Place it on the board yourself.",
  slateTurn: "The log holds no direction for it. The game's default was used.",
  slateNew: "Its shape or direction in the log is new to the planner. Compare it with the game.",
  slateSize: "Its size in the log does not match its Brands. The Brands were used.",
  slateFit: "The log does not settle its place. It was put where it fits.",
  pacts: "Not in the log. Pick your pactspirits in the Pacts tab.",
  spirit: "The whole pactspirit was left out. Pick it in the Pacts tab.",
  spiritLevel: "Its level is not in the log. Set it in the Pacts tab.",
  spiritLevels: "Their levels are read as the star level plus 1. Compare them with the game.",
  spiritAccount: "Some levels come from another login of the same account. Compare them with the game.",
  dropSpirit: "Left out. The planner has no place for drop pactspirits.",
  node: "Left out. Switch it on in the Pacts tab.",
  nodeOff: "The log contradicts itself about it. It was left off.",
  nodesCut: "The log stops here. Switch on the nodes you have in the Pacts tab.",
  nodeKismet: "The log stops here. If a kismet sits there, add it by hand.",
  kismet: "Left out. Put it on the node in the Pacts tab.",
  fate: "The log shows no kismet in its slots. Choose its slots in the Pacts tab.",
  fateSlots: "The log does not name its slots. The smallest set that holds its kismets was used.",
  hero: "Left out. Pick your hero in the Hero tab.",
  trait: "Left out. Pick it in the Hero tab.",
  memory: "The whole memory was left out. Craft it in the Hero tab.",
  memoryRarity: "Its rarity is unknown. Set it in the memory's editor.",
  memoryOrder: "Its rarity is a guess. Compare it with the game.",
  memoryLine: "Left out. Add it by hand in the memory's editor.",
  memoryValue: "The logged value differs from the planner's table. The planner's value was used.",
  memoryRoll: "The planner keeps one of this line's two rolls. The other one is a guess."
});

const entryOf = (list) => (thing, line, outcome, { whole = false, id = "", left = false, ...values } = {}) => ({ list, thing, line, outcome: { t: OUTCOMES[outcome], ...values }, whole, id: String(id), ...(left ? { left } : {}) });
/** The player has to fix it by hand. */
export const lost = entryOf("lost");
/** Imported, with a guess or an approximation. */
export const check = entryOf("check");
/** Nothing lost, nothing changed. */
export const HARMLESS = Object.freeze({ list: "none" });

const pieceText = (piece) => {
  if (!piece) return "";
  if (!Array.isArray(piece)) { const { t: key, ...values } = piece; return t(key, values); }
  const [kind, text] = piece, lines = String(text).split("\n").filter((line) => line.trim());
  return lines.map((line) => (lines.length > 1 ? displayGameLine(kind, line) : displayGameText(kind, line, { partial: true }))).join(" · ");
};
const joined = (pieces) => pieces.map(pieceText).filter(Boolean).join(labelColon());
/** An entry's three lines in the shown language. */
export const plainText = ({ thing = {}, line, outcome }) => ({
  thing: [joined([thing.slot, thing.name]), pieceText(thing.part)].filter(Boolean).join(", "),
  line: line ? joined(line) : "",
  outcome: pieceText(outcome)
});

/** An entry the importer gave no plain words (none should be left): never hidden, listed under its tab. */
const fallbackOf = (section, kind) => (kind === "notes" ? check : lost)({ name: { t: IMPORT_TABS[section] || section } }, UNKNOWN.line, "other");

/**
 * The summary's two lists: { lost, check }, each [{ section, things: [{ entry, whole, rows: [{ lines, outcome }] }] }] in the tabs' order (what
 * was lost whole first), and `left`: something the planner has no place for was left out. A gap the "Missing from the log" box names is in neither.
 */
export function importBlocks(report) {
  const blocks = { lost: [], check: [], left: false };
  for (const section of Object.keys(IMPORT_TABS)) {
    const value = report.sections[section], things = { lost: new Map(), check: new Map() };
    if (!value) continue;
    const entries = [...["unresolved", "missing", "notes"].flatMap((kind) => value[kind].map((entry) => ({ ...entry, kind }))), ...(report.checks || []).filter((rule) => rule.section === section)];
    for (const entry of entries) {
      if (entry.boxed) continue;
      const plain = entry.plain || fallbackOf(section, entry.kind);
      if (plain.list === "none") continue;
      if (plain.left) blocks.left = true;
      const text = plainText(plain), key = JSON.stringify([plain.id, text.thing]);
      if (!things[plain.list].has(key)) things[plain.list].set(key, { thing: text.thing, whole: false, rows: [] });
      const shown = things[plain.list].get(key), row = shown.rows.find((other) => other.outcome === text.outcome);
      shown.whole ||= plain.whole;
      if (row) { if (text.line) row.lines.push(text.line); } else shown.rows.push({ lines: text.line ? [text.line] : [], outcome: text.outcome });
    }
    for (const list of ["lost", "check"]) if (things[list].size) blocks[list].push({ section, things: [...things[list].values()].sort((a, b) => b.whole - a.whole) });
  }
  return blocks;
}
export const blockCount = (groups) => groups.reduce((sum, group) => sum + group.things.length, 0);
