// "Set tiers" on the Gear tab (user-approved 2026-12-31): every equipped crafted item's prefixes and suffixes moved to one tier. Pure: src/set-tiers-panel.js
// draws it, src/app.js writes the state it returns. The preview figures and the real change read the same state, so they agree.
//
// Moves: an affix whose stored line reads as its tier's template, to the same affix's line at the picked tier. Stays: a grafted Legendary line, a corroded
// tier, an affix without that tier, one that has it already ("best" still raises its roll) and a line that does not read as its template (never guessed). Base affixes, implicits,
// corrosion, TOWER lines and blends are not touched, nothing is added or removed, the Energy stays. The item level only goes up, to what the moved lines need.
//
// Rolls: "same" keeps each roll's place between its lowest and highest value; a number the old tier does not roll has no place and takes the middle of
// the new range. "best" takes the better end by the line's words: a cost, a penalty and damage taken are better the other way round.
import { applyEquipmentOverrides } from "./engine.js";
import { selenaScorchingBeamGearSs13 as capturedGear } from "./data/gear/selena-scorching-beam-ss13.js";
import { voraxCraftingSs13 } from "./data/gear/vorax-crafting-ss13.generated.js";
import { equipmentSlots } from "./data/gear/crafting-catalog-ss13.js";
import { canonicalCraftFamilyId, craftAffixCatalog } from "./craft-affix-catalog.js";
import { craftTierRequiredLevel, isCorrodedTier, isGraftTier, raisedByCorrosion } from "./affix-tier-eligibility.js";
import { templateSlots } from "./craft-item-card.js";
import { resolveModifierRolls } from "./legendary-card-edit.js";
import { linkRollValues } from "./linked-rolls.js";
import { disabledSlotsInEffect } from "./one-vorax.js";
import { voraxBase } from "./vorax-graft-rule.js";

export const CRAFT_TIERS = Object.freeze(["0", "1", "2"]);
export const CRAFT_ROLLS = Object.freeze(["same", "best"]);

// ---------- a line and its template ----------
const RANGE = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g;
const plain = (text) => String(text ?? "").replace(/−/g, "-").replace(/\s+/g, " ").replace(/ %/g, "%").trim();
const NUMBER = "([+-]?\\d+(?:\\.\\d+)?)", MARK = "\u0001";
const readers = new Map();
/** The rolled values of `line` in the order of `template`'s ranges ([] for a template without a roll), or null where the line is not this template's: other words, another fixed number or a roll outside its range. */
export function lineRolls(template, line) {
  if (!readers.has(template)) {
    const words = plain(template).replace(RANGE, MARK).replace(/[.*?^${}()|[\]\\]/g, "\\$&").replace(/\+/g, "\\+?");
    readers.set(template, new RegExp(`^${words.replaceAll(MARK, NUMBER)}$`, "i"));
  }
  const match = readers.get(template).exec(plain(line)), rolls = match && match.slice(1).map(Number);
  return rolls && ranges(template).every((range, index) => rolls[index] >= range.min && rolls[index] <= range.max) ? rolls : null;
}
const ranges = (template) => templateSlots(template).filter((slot) => !slot.fixed);
const decimalsOf = (value) => String(value).split(".")[1]?.length || 0;

/** Whether the lower value of the range at `index` is the better one: a cost, damage you take, damage enemies deal, "per N" and "for every N". */
export function lowerRollIsBetter(template, index = 0) {
  const match = [...String(template).matchAll(RANGE)][index];
  if (!match) return false;
  const before = template.slice(0, match.index).split(/\n|\. /).at(-1), after = template.slice(match.index + match[0].length).split(/\n|\. /)[0];
  if (/\b(?:per|for every) \+?$/i.test(before) || /^%? ?Skill Cost\b/i.test(after)) return true;
  if (/^% of\b/i.test(after)) return false; // "Converts 30% of Erosion Damage taken to …", "12% of damage is taken from Mana …"
  return /\bdamage dealt by\b.*\benemies\b/i.test(after) || (/\bdamage(?: over time)? taken\b/i.test(after) && !/\btaken by\b/i.test(after));
}

/** The line of `to` with the rolls `rolls` read from a line of `from`. mode: "same" (the same place in the range) or "best". */
export function movedLine(from, to, rolls, mode = "same") {
  const fromSlots = templateSlots(from), toSlots = templateSlots(to);
  let read = 0, rolled = 0;
  const places = fromSlots.map((slot) => {
    if (slot.fixed) return null;
    const value = rolls[read++];
    return slot.max === slot.min || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, (value - slot.min) / (slot.max - slot.min)));
  });
  const values = toSlots.flatMap((slot, index) => {
    if (slot.fixed) return [];
    const place = mode === "best" ? (lowerRollIsBetter(to, rolled) ? 0 : 1) : places[index] ?? 0.5;
    rolled += 1;
    const step = 10 ** Math.max(decimalsOf(slot.min), decimalsOf(slot.max)), low = Math.round(slot.min * step), high = Math.round(slot.max * step);
    return [(low + Math.round(Number((place * (high - low)).toFixed(6)))) / step];
  });
  return resolveModifierRolls(to, linkRollValues(to, values));
}

// ---------- an item ----------
const isVorax = (item) => item?.rarity === "vorax" || Boolean(voraxBase(item));
/** Whether an item is a crafted one (rare or Vorax) that lists its prefixes and suffixes. */
export const isCraftedItem = (item) => Boolean(item) && !["legendary", "captured"].includes(item.rarity) && Boolean(isVorax(item) || craftAffixCatalog[item.base]) && [item.prefixModifiers, item.suffixModifiers].some((lines) => lines?.length);

const poolOf = (item, index) => (isVorax(item) ? voraxCraftingSs13.affixes[voraxBase(item)] : craftAffixCatalog[item.base])?.[index < 3 ? "prefix" : "suffix"] || [];
// The family's tiers that read the line: with the stored tier id, else any.
const tiersReading = (family, line, tierId = null) => (family?.tiers || []).filter((tier) => (tierId === null || String(tier.tier) === tierId) && lineRolls(tier.template, line));
// A family can list its tiers in several blocks (two affixes of one wording): which block a tier is in, and the tier of the same block.
const blockOf = (family, tier) => family.tiers.filter((entry) => String(entry.tier) === String(tier.tier)).indexOf(tier);
const tierInBlock = (family, id, block) => family.tiers.filter((entry) => String(entry.tier) === id)[block] || null;

/**
 * An item's affixes: [{ side, line, text, index, tierId, graft, family, tier }]. `line` the place in its side's list, `index` the crafter's slot (0-5; null for
 * a line no slot names), `family` / `tier` null where the line does not read as its stored tier. An item saved without its affix ids is read by its lines,
 * where only one affix fits.
 */
export function craftedAffixes(item) {
  const stored = (item.craftAffixFamilyIds || []).some(Boolean);
  return ["prefix", "suffix"].flatMap((side, sideIndex) => {
    const lines = item[`${side}Modifiers`] || [], first = sideIndex * 3, slots = [0, 1, 2].map((slot) => first + slot).filter((index) => item.craftAffixFamilyIds?.[index]);
    return lines.map((text, line) => {
      const index = slots.length === lines.length ? slots[line] : null;
      const tierId = index === null ? "" : String(item.craftAffixTierIds?.[index] ?? ""), graft = index !== null && Boolean(item.craftAffixLegendary?.[index] || isGraftTier(tierId));
      const affix = { side, line, text, index, tierId, graft, family: null, tier: null };
      if (graft || !text) return affix;
      const pool = poolOf(item, first);
      if (index !== null) {
        const family = pool.find((entry) => entry.id === canonicalCraftFamilyId(item.base, item.craftAffixFamilyIds[index])), tier = tiersReading(family, text, tierId)[0];
        if (tier) return { ...affix, family, tier };
      }
      if (stored) return affix;
      const found = pool.flatMap((family) => tiersReading(family, text).map((tier) => ({ family, tier })));
      return found.length === 1 ? { ...affix, ...found[0], tierId: String(found[0].tier.tier) } : affix;
    });
  });
}

// Where the prefix and suffix lines stand in `modifiers`: after the implicits and base affixes, else wherever that run is; -1 when it is nowhere.
function affixRun(item, texts) {
  const modifiers = item.modifiers || [], at = (start) => texts.every((text, index) => modifiers[start + index] === text);
  const usual = (item.implicitModifiers?.length || 0) + (item.baseAffixModifiers?.length || 0);
  return at(usual) ? usual : modifiers.findIndex((_, start) => at(start));
}

/**
 * An item with its affixes moved to `tier` ("0", "1" or "2"). { item, changed, before, after, notes }: `item` a new object (the given one when nothing
 * changes), `changed` how many lines moved, `before` / `after` the tier ids in order ("" unknown, "L" / "LC" a graft), `notes` why a line stays and the new
 * item level: [{ kind: "graft" | "corroded" | "noTier" | "unread" | "level", count, tier, from, to }].
 */
export function itemAtTier(item, { tier, rolls = "same" }) {
  const affixes = craftedAffixes(item), mode = isVorax(item) ? "vorax" : "rare", run = affixRun(item, affixes.map((affix) => affix.text));
  const count = { graft: 0, noTier: 0, unread: 0 }, corroded = new Map(), moved = new Map();
  let needs = 0;
  affixes.forEach((affix, place) => {
    if (affix.graft) { count.graft += 1; return; }
    if (affix.tierId === tier && rolls !== "best") return;
    if (isCorrodedTier(affix.tierId) || (mode === "rare" && affix.tier && raisedByCorrosion(affix.family, affix.tier, item.itemLevel))) { corroded.set(affix.tierId, (corroded.get(affix.tierId) || 0) + 1); return; }
    if (!affix.tier || run < 0) { count.unread += 1; return; }
    const target = tierInBlock(affix.family, tier, blockOf(affix.family, affix.tier));
    if (!target) { count.noTier += 1; return; }
    const text = movedLine(affix.tier.template, target.template, lineRolls(affix.tier.template, affix.text), rolls);
    if (affix.tierId === tier && plain(text) === plain(affix.text)) return; // at the tier and at its best roll already
    moved.set(place, text);
    needs = Math.max(needs, craftTierRequiredLevel(affix.family, target, { mode }) || 0);
  });
  const notes = [...(count.graft ? [{ kind: "graft", count: count.graft }] : []), ...[...corroded].map(([id, number]) => ({ kind: "corroded", count: number, tier: id })),
    ...(count.noTier ? [{ kind: "noTier", count: count.noTier, tier }] : []), ...(count.unread ? [{ kind: "unread", count: count.unread }] : [])];
  const before = affixes.map((affix) => affix.tierId), after = before.map((id, place) => (moved.has(place) ? tier : id));
  if (!moved.size) return { item, changed: 0, before, after, notes };
  const next = { ...item, modifiers: [...item.modifiers], prefixModifiers: [...(item.prefixModifiers || [])], suffixModifiers: [...(item.suffixModifiers || [])], ...(item.craftAffixTierIds ? { craftAffixTierIds: [...item.craftAffixTierIds] } : {}) };
  for (const [place, text] of moved) {
    const { side, line, index } = affixes[place];
    next.modifiers[run + place] = text;
    next[`${side}Modifiers`][line] = text;
    if (index !== null) next.craftAffixTierIds[index] = tier;
  }
  const level = Number(item.itemLevel);
  if (level > 0 && needs > level) { next.itemLevel = needs; notes.push({ kind: "level", from: level, to: needs }); }
  return { item: next, changed: moved.size, before, after, notes };
}

// ---------- the build ----------
const SLOTS = ["mainHand", "secondaryHand", ...equipmentSlots.map(([slot]) => slot).filter((slot) => !/Hand$/.test(slot))];
/** The equipped crafted items: [{ slot, item }], weapons first, `item` the worn copy with what only its Inventory entry holds. A slot that counts for nothing is left out. */
export function equippedCraftedItems(state) {
  const overrides = state.equipmentOverrides || {}, { slots } = disabledSlotsInEffect(applyEquipmentOverrides(capturedGear.items, overrides), state.disabledEquipmentSlots || []);
  const off = new Set(slots), stored = new Map((state.equipmentInventory || []).map((item) => [item.id, item]));
  return SLOTS.filter((slot) => overrides[slot]?.sourceInventoryId && !off.has(slot))
    .map((slot) => { const { sourceInventoryId, ...worn } = overrides[slot]; return { slot, item: { ...stored.get(sourceInventoryId), ...worn } }; })
    .filter(({ item }) => isCraftedItem(item));
}

/**
 * The build with its equipped crafted items at `tier`, but those in `skip` (slot keys). { state, rows, changed }: `state` a new state that shares what does
 * not change (the given one when nothing does), `rows` [{ slot, item, on, changed, before, after, notes }], `changed` the number of items that change.
 * The Inventory entry and the worn copy change together, as the crafter's Save Changes writes them.
 */
export function buildAtTier(state, { tier, rolls = "same", skip = new Set() }) {
  let equipmentOverrides = state.equipmentOverrides, equipmentInventory = state.equipmentInventory, changed = 0;
  const rows = equippedCraftedItems(state).map(({ slot, item }) => {
    const on = !skip.has(slot), made = itemAtTier(item, { tier, rolls });
    if (on && made.changed) {
      const id = state.equipmentOverrides[slot].sourceInventoryId, { id: _id, source: _source, slot: _slot, remoteIcon: _icon, ...worn } = made.item;
      equipmentOverrides = { ...equipmentOverrides, [slot]: { ...structuredClone(worn), sourceInventoryId: id } };
      equipmentInventory = equipmentInventory?.map((entry) => (entry.id === id ? { ...structuredClone(made.item), id } : entry));
      changed += 1;
    }
    return { slot, item, on, changed: made.changed, before: made.before, after: on ? made.after : made.before, notes: made.notes };
  });
  return { state: changed ? { ...state, equipmentOverrides, ...(equipmentInventory ? { equipmentInventory } : {}) } : state, rows, changed };
}
