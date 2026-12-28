// The item the Craft Legendary dialog adds to the Inventory, and that item with one line changed (2026-12-27): Add to Inventory builds it here, and the
// damage changes (src/damage-badges.js) ask with the same item what a legendary, a line or a pick would do. Pure: no item is changed in place.
import { legendaryGameBaseLines } from "./legendary-base-lines.js";

const defined = (record) => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));

/**
 * The item for the catalog legendary `entry`. lines: its rolled lines in catalog order; corroded: the places of the Corroded ones; blend / sequence: the Belt
 * Blend / TOWER Sequence { id, modifier } or null; corrosion: the Corrosion Implicit's line, or First Aember's lines.
 */
export function craftedLegendaryItem({ entry, base, lines, energy = 0, corroded = [], blend = null, sequence = null, corrosion = [] }) {
  const { remoteIcon: _icon, variant: _variant, ...own } = structuredClone(entry), implicit = legendaryGameBaseLines({ ...entry, modifiers: lines })?.lines || [];
  return defined({
    ...own, beltBlendId: blend?.id, towerSequenceId: sequence?.id, legendaryModifiers: [...lines], implicitModifiers: implicit.length ? implicit : own.implicitModifiers, itemLevel: 100, energy,
    modifiers: [...lines, ...implicit, ...(blend ? [blend.modifier] : []), ...(sequence ? [sequence.modifier] : [])], corrodedModifierIndices: [...corroded], base, rarity: "legendary",
    corrosionModifiers: corrosion.length ? [...corrosion] : own.corrosionModifiers
  });
}

/** `item` with the legendary line `from` replaced by `to`; "" takes it off, and a line the item lacks is added. */
export function withLegendaryLine(item, from, to) {
  const at = item.modifiers.indexOf(from), modifiers = [...item.modifiers];
  const swap = (list) => { const place = list.indexOf(from); return place < 0 ? (to ? [...list, to] : list) : [...list.slice(0, place), ...(to ? [to] : []), ...list.slice(place + 1)]; };
  let corrodedModifierIndices = item.corrodedModifierIndices || []; // places in `modifiers`
  if (at < 0) { if (to) modifiers.push(to); }
  else if (to) modifiers[at] = to;
  else { modifiers.splice(at, 1); corrodedModifierIndices = corrodedModifierIndices.filter((index) => index !== at).map((index) => (index > at ? index - 1 : index)); }
  return { ...item, modifiers, corrodedModifierIndices, ...(item.legendaryModifiers ? { legendaryModifiers: swap(item.legendaryModifiers) } : {}) };
}

/** `item` with its Belt Blend (key "beltBlendId") or TOWER Sequence ("towerSequenceId") `from` replaced by `to`: each { id, modifier } or null. */
export function withLegendarySpecial(item, key, from, to) {
  const at = from ? item.modifiers.lastIndexOf(from.modifier) : -1, { [key]: _old, ...rest } = item;
  return { ...rest, ...(to ? { [key]: to.id } : {}), modifiers: [...item.modifiers.filter((_, index) => index !== at), ...(to ? [to.modifier] : [])] };
}

/** `item` with these corrosion lines (the Corrosion Implicit's, or First Aember's); [] for none. */
export function withLegendaryCorrosion(item, lines) {
  const { corrosionModifiers: _old, ...rest } = item;
  return lines.length ? { ...rest, corrosionModifiers: [...lines] } : rest;
}
