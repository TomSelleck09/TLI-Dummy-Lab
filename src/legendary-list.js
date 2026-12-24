// The Craft Legendary list by item type (user request 2026-12-14, "split them by item type but keep the search bar"): the start view's
// type cards with their counts, one type's legendaries, and a search's results under type headings. src/app.js draws them; the search
// itself is src/legendary-search.js, over every legendary whichever view is open.
import { craftTypeGroups } from "./craft-item-picker.js";
import { legendaryGameBase } from "./first-aember.js";

/** A legendary's item type: its game base's ("INT Gloves", "Two-Handed Sword"). */
export const legendaryItemType = (entry) => legendaryGameBase(entry).type;

/** The list's type of a legendary (user request 2026-12-14, "Don't split by str, dex, int"): its item type without the stat ("Gloves"). */
export const legendaryKind = (entry) => kindOf(legendaryItemType(entry));
const kindOf = (type) => type.replace(/^(?:STR|DEX|INT) /, "");

// One legendary the catalog holds once per variant (Unholy Prayer: Agility, Focus, Tenacity) is one tile, and its variant is chosen on the card
// (user request 2026-12-23). The entries keep their own ids, so saved items and imports are as before.
/** The entries of the catalog that are one legendary with `entry`, or [] for one without variants. */
export function legendaryVariants(entries, entry) {
  const own = entry?.variant ? entries.filter((other) => other.variant && other.name === entry.name) : [];
  return own.length > 1 ? own : [];
}
/** The tiles' entries: the first of each legendary's variants (after a search, the first that matches, so "focus" opens Focus). */
export function legendariesListed(entries) {
  const seen = new Set();
  return entries.filter((entry) => !entry.variant || (!seen.has(entry.name) && seen.add(entry.name)));
}

/** The stat step of an item type (user request 2026-12-23): [{ type: "STR Helmet", count }] in STR, DEX, INT order; [] for a type with no such split. */
export function legendaryStatTypes(entries, kind) {
  return ["STR", "DEX", "INT"].map((stat) => `${stat} ${kind}`).map((type) => ({ type, count: entries.filter((entry) => legendaryItemType(entry) === type).length })).filter(({ count }) => count);
}
/** Whether a legendary is of a chosen type, with its stat ("STR Helmet") or without ("Belt"). */
export const legendaryOfType = (entry, type) => legendaryItemType(entry) === type || legendaryKind(entry) === type;

// Each type's picture: one of its own legendaries, picked by eye for a clear shape of its own among its neighbours.
export const LEGENDARY_TYPE_PICKS = {
  Helmet: "Imperial_Iron_Sentry", "Chest Armor": "Unbreakable_Armor", Gloves: "Vows_Grasp", Boots: "Royal_Guards_Boots", Shield: "Shield_of_Judgment",
  Necklace: "Clarity", Ring: "Heart_of_Rock", "Spirit Ring": "Decayed_Mind", Belt: "Winter_of_Origin",
  Claw: "Elemental_Whirl", Dagger: "Frantic_Shadow", "One-Handed Sword": "Fleeting_Regret", "One-Handed Hammer": "Interlocking_Soul", "One-Handed Axe": "End_Night_Banquet", Wand: "Spring_Resurrection", Scepter: "Supreme_Throne", Cane: "Twisted_Branch", Pistol: "Severed_Wrist",
  "Two-Handed Sword": "Circular_Clearing", "Two-Handed Hammer": "Incorrect_Arbitration", "Two-Handed Axe": "Highest_Glance", "Tin Staff": "Scorching_Tempo", Bow: "Mountain_Howling", Crossbow: "Ralphs_Ambition", Musket: "Scorching_Wave",
  "STR Helmet": "Magnus_Scar", "DEX Helmet": "Corrupted_Marrow", "INT Helmet": "Brainwave_Emitter",
  "STR Chest Armor": "Crimson_King", "DEX Chest Armor": "Phantasm", "INT Chest Armor": "Israfels_Sorrow",
  "STR Gloves": "Magnus_Laws", "DEX Gloves": "Golden_Touch", "INT Gloves": "Ice_Pulse",
  "STR Boots": "Dragon_Scale_Shoes", "DEX Boots": "Rat_Kings_Escape_Show", "INT Boots": "Frozen_Ripples",
  "STR Shield": "Shield_of_Judgment", "DEX Shield": "Electricity_Amplifier", "INT Shield": "The_Cowards_Counterfire",
};
/** The legendary a type's tile shows: the pick above, else the type's first of the highest level. */
export function legendaryTypePicture(entries, type, picks = LEGENDARY_TYPE_PICKS) {
  const own = entries.filter((entry) => legendaryOfType(entry, type));
  return own.find((entry) => entry.id === picks[type]) || own.reduce((best, entry) => (!best || entry.level > best.level ? entry : best), null);
}

/** The view to show: "search" with a search text, else "stats" with a chosen type split by stat (statTypes: legendaryStatTypes), "type" with
 * any other chosen type, else "types" (the start view). */
export const legendaryListView = (query, type, statTypes = []) => (String(query || "").trim() ? "search" : type ? (statTypes.length ? "stats" : "type") : "types");

const ARMOR = ["helmet", "chest", "gloves", "boots", "shield"];
/**
 * The start view's cards [{ key, name, types: [{ type, count }] }]: "Armor" (helmets to shields), then the gear picker's other cards
 * (craftTypeGroups). itemTypes are the catalog's [type, slot] pairs. A type without a legendary is left out; one the catalog does not
 * know stands on the card of its legendaries' slot.
 */
export function legendaryTypeGroups(entries, itemTypes, twoHandedTypes = []) {
  const counts = new Map(), slots = new Map(itemTypes.map(([type, slot]) => [kindOf(type), slot]));
  for (const entry of entries) {
    const type = legendaryKind(entry);
    counts.set(type, (counts.get(type) || 0) + 1);
    if (!slots.has(type)) slots.set(type, entry.slot);
  }
  const cards = craftTypeGroups([...slots].filter(([type]) => counts.has(type)), twoHandedTypes), armor = cards.filter((card) => ARMOR.includes(card.key));
  return [...(armor.length ? [{ key: "armor", name: "Armor", types: armor.flatMap((card) => card.types) }] : []), ...cards.filter((card) => !armor.includes(card))]
    .map((card) => ({ ...card, types: card.types.map((type) => ({ type, count: counts.get(type) })) }));
}

/** Legendaries under their types, [{ type, entries }], in the cards' order (groups: legendaryTypeGroups of the whole catalog); each keeps its order. */
export function legendariesByType(entries, groups) {
  return groups.flatMap((group) => group.types).map(({ type }) => ({ type, entries: entries.filter((entry) => legendaryKind(entry) === type) })).filter((section) => section.entries.length);
}
