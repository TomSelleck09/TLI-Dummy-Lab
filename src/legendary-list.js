// The Craft Legendary list by item type (user request 2026-12-14, "split them by item type but keep the search bar"): the start view's
// type cards with their counts, one type's legendaries, and a search's results under type headings. src/app.js draws them; the search
// itself is src/legendary-search.js, over every legendary whichever view is open.
import { craftTypeGroups } from "./craft-item-picker.js";
import { legendaryGameBase } from "./first-aember.js";

/** A legendary's item type: its game base's ("INT Gloves", "Two-Handed Sword"). */
export const legendaryItemType = (entry) => legendaryGameBase(entry).type;

/** The view to show: "search" with a search text, else "type" with a chosen type, else "types" (the start view). */
export const legendaryListView = (query, type) => (String(query || "").trim() ? "search" : type ? "type" : "types");

/**
 * The start view's cards [{ key, name, types: [{ type, count }] }], the gear picker's (craftTypeGroups): itemTypes are the catalog's
 * [type, slot] pairs. A type without a legendary is left out; one the catalog does not know stands on the card of its legendaries' slot.
 */
export function legendaryTypeGroups(entries, itemTypes, twoHandedTypes = []) {
  const counts = new Map(), slots = new Map(itemTypes);
  for (const entry of entries) {
    const type = legendaryItemType(entry);
    counts.set(type, (counts.get(type) || 0) + 1);
    if (!slots.has(type)) slots.set(type, entry.slot);
  }
  return craftTypeGroups([...slots].filter(([type]) => counts.has(type)), twoHandedTypes)
    .map((group) => ({ ...group, types: group.types.map((type) => ({ type, count: counts.get(type) })) }));
}

/** Legendaries under their types, [{ type, entries }], in the cards' order (groups: legendaryTypeGroups of the whole catalog); each keeps its order. */
export function legendariesByType(entries, groups) {
  return groups.flatMap((group) => group.types).map(({ type }) => ({ type, entries: entries.filter((entry) => legendaryItemType(entry) === type) })).filter((section) => section.entries.length);
}
