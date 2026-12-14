// The Craft Rare Item dialog's Item type and Base item pickers (#craft-item-picker; user request 2026-12-14): what each shows and what its
// search finds. src/app.js draws them and sets the dialog's own hidden selects, which stay the only source of the item.
import { affixSearchMatches } from "./affix-editor-input.js";

const SLOT_GROUPS = { helmet: "Helmet", chest: "Chest Armor", gloves: "Gloves", boots: "Boots", secondaryHand: "Shield", necklace: "Accessories", leftRing: "Accessories", belt: "Accessories" };
// The cards in their order; "Other" holds a type of a slot this list does not know, so no type is ever missing.
const GROUPS = [{ key: "helmet", name: "Helmet" }, { key: "chest", name: "Chest Armor" }, { key: "gloves", name: "Gloves" }, { key: "boots", name: "Boots" }, { key: "shield", name: "Shield" }, { key: "accessories", name: "Accessories" }, { key: "one-handed", name: "One-Handed" }, { key: "two-handed", name: "Two-Handed" }, { key: "other", name: "Other" }];
const ACCESSORY_ORDER = ["Necklace", "Ring", "Spirit Ring", "Belt"];
const accessoryPlace = (type) => (ACCESSORY_ORDER.indexOf(type) + 1) || ACCESSORY_ORDER.length + 1;

/** The type picker's cards [{ key, name, types }] from the catalog's [type, slot] pairs; a card without a type is left out. */
export function craftTypeGroups(itemTypes, twoHandedTypes = []) {
  const groupOf = ([type, slot]) => slot === "mainHand" ? (twoHandedTypes.includes(type) ? "Two-Handed" : "One-Handed") : SLOT_GROUPS[slot] || "Other";
  const groups = GROUPS.map((group) => ({ ...group, types: itemTypes.filter((entry) => groupOf(entry) === group.name).map(([type]) => type) }));
  groups.find((group) => group.key === "accessories").types.sort((a, b) => accessoryPlace(a) - accessoryPlace(b));
  return groups.filter((group) => group.types.length);
}

/** A type's picture: the icon of its highest-level base (the first of them in the list's order), or "". */
export function craftTypeIcon(bases) {
  return bases.reduce((best, entry) => (!best || entry.level > best.level ? entry : best), null)?.icon || "";
}

/** A type tile's background class: red, green or blue for an STR, DEX or INT type, the slates' dark one for every other. */
export const craftTypeTint = (type) => `type-${/^(STR|DEX|INT) /.exec(type)?.[1].toLowerCase() || "plain"}`;

/** The cards a search leaves: a type stays when every word is in its own name or its card's. The two functions give a name's search text. */
export function searchTypeGroups(groups, query, { typeText = String, groupText = String } = {}) {
  return groups.map((group) => ({ ...group, types: group.types.filter((type) => affixSearchMatches(query, `${typeText(type)} ${groupText(group.name)}`)) })).filter((group) => group.types.length);
}

/**
 * The picker's way through a NEW rare item, before its dialog opens: "type" → "base" → the dialog. `event` is "pick" or "close" (×, Esc,
 * the backdrop, the phone's Back). Returns the next step and what to do: "bases" (show the type's bases), "crafter" (open the dialog),
 * "strip" (the focus goes back to the strip button) or "" (nothing: closing the type step cancels). Step "" is a picker that a strip
 * button opened; "done" is the moment between the last pick and the close that pick causes.
 */
export function craftPickerStep(step, event) {
  if (event === "pick") return step === "type" ? { step: "base", action: "bases" } : step === "base" ? { step: "done", action: "crafter" } : { step: "", action: "" };
  return { step: "", action: step === "base" ? "crafter" : step ? "" : "strip" };
}

const LEVEL_QUERY = /(?:^|\s)(?:lv|level)\.?\s*(\d+)(?=\s|$)/i;
/** The bases a search leaves: words and whole numbers in the name, the level and the implicit lines; "lv 82" asks for the level alone. */
export function searchCraftBases(bases, query, { nameText = String, lineText = String } = {}) {
  const level = LEVEL_QUERY.exec(String(query || ""))?.[1], words = String(query || "").replace(LEVEL_QUERY, " ");
  return bases.filter((entry) => (level === undefined || entry.level === Number(level)) && affixSearchMatches(words, `${nameText(entry.name)} lv ${entry.level} ${entry.modifiers.map(lineText).join(" ")}`));
}
