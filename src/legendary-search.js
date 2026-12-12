// The Craft Legendary list's search (user request 2026-12-08): a legendary matches by its name (and variant), its lines, and also its
// item type: the game base type ("INT Gloves", "One-Handed Sword", "Wand") and the slot label the list shows ("Main Hand", "Left Ring"),
// each with its Chinese through the caller's game-text helpers. "glove" finds "Gloves" (a substring); a plural query ("swords",
// "gloves") also tries its singular.
import { legendaryGameBase } from "./first-aember.js";

// The list's slot label in English (src/app.js titleCase: "mainHand" -> "Main Hand").
const slotLabel = (entry) => String(entry?.slot || "").replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());

/**
 * The text a legendary's search reads, lower case. deps: { name(entry) -> name search text, type(text) -> item type search text,
 * slot(entry) -> slot label search text, variant(text) -> the variant's translation }; each defaults to the English.
 */
export function legendarySearchText(entry, deps = {}) {
  const name = deps.name || ((item) => item.name), type = deps.type || ((text) => text), slot = deps.slot || slotLabel, variant = deps.variant || ((text) => text);
  const baseType = legendaryGameBase(entry).type || "";
  return [name(entry), entry.variant ? `${entry.variant} ${variant(entry.variant)}` : "", baseType ? type(baseType) : "", slot(entry), ...(entry.modifiers || [])].join(" ").toLowerCase();
}

/** Does the legendary match the query? An empty query matches all. */
export function legendaryMatchesSearch(entry, query, deps = {}) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return true;
  const text = legendarySearchText(entry, deps);
  if (text.includes(needle)) return true;
  // A plural query reads as its singular ("swords" -> "sword", "gloves" -> "glove").
  const singular = needle.replace(/(?:es|s)$/, (end) => (/(?:ss|sh|ch|x)es$/.test(needle) ? end.slice(0, -2) : end.slice(0, -1)));
  return singular !== needle && singular.length > 1 && text.includes(singular);
}
