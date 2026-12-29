// Only one Vorax item can be worn at a time; any number may lie in the Inventory (user decision 2026-12-29). The game's text on all ten Vorax
// bases: "You can only equip 1 Vorax Gear" (SS14 language table; research/vorax-graft-same-legendary-2026-12-29.md).
//
//   - Equipping one takes the other one off (takeOffOtherVorax): every equip path of src/app.js and the damage badges' candidate states
//     (src/damage-change.js) use it.
//   - A saved, shared or imported build that wears two or more is never changed: the first in slot order counts and the other slots are read as
//     switched off, as a Weapon 2 under a two-handed weapon is (disabledSlotsInEffect: src/planner.js, src/stand-in-planner.js; extraVorax: the tiles).
import { equipmentSlots } from "./data/gear/crafting-catalog-ss13.js";
import { voraxBase } from "./vorax-graft-rule.js";
import { twoHandedOffHandBlock } from "./weapon-damage-model.js";

const SLOT_ORDER = equipmentSlots.map(([slot]) => slot);
/** Whether an item is a Vorax item (any of the ten Vorax bases). */
export const isVoraxItem = (item) => Boolean(voraxBase(item));

/** The worn Vorax items in slot order. `items`: the equipped items ({ slot, name, base }); `disabledSlots`: the slots that are switched off. */
function wornVorax(items, disabledSlots) {
  const off = new Set(disabledSlots || []);
  return (items || []).filter((item) => item && !off.has(item.slot) && isVoraxItem(item)).sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
}

/** The worn Vorax items that count for nothing, since another one is worn in an earlier slot: [{ slot, item, counted }], `counted` the item that counts. */
export function extraVorax(items = [], disabledSlots = []) {
  const [counted, ...rest] = wornVorax(items, disabledSlots);
  return rest.map((item) => ({ slot: item.slot, item, counted }));
}

/** The extra Vorax items as the planner result names them (planner.extraVorax). */
export const extraVoraxFacts = (extra) => extra.map(({ slot, item, counted }) => ({ slot, name: item.name, counted: { slot: counted.slot, name: counted.name } }));

/**
 * The slots that count for nothing with these items equipped: the switched-off ones, a Weapon 2 item under a two-handed weapon, and every Vorax item past
 * the first. { slots, offHandBlock (twoHandedOffHandBlock), extra (extraVorax) }; `slots` is `disabledSlots` itself when nothing is added.
 */
export function disabledSlotsInEffect(items = [], disabledSlots = []) {
  const offHandBlock = twoHandedOffHandBlock(items, disabledSlots), extra = extraVorax(items, disabledSlots);
  const added = [...(offHandBlock?.stored ? ["secondaryHand"] : []), ...extra.map((entry) => entry.slot)];
  return { slots: added.length ? [...disabledSlots, ...added] : disabledSlots, offHandBlock, extra };
}

// The worn copy as an Inventory item. A ring's Inventory slot is Ring 1, as the crafters write it.
const inventoryCopy = ({ sourceInventoryId: _id, remoteIcon: _icon, inactiveCoreLines: _lines, ...item }, id) => ({ ...Object.fromEntries(Object.entries(structuredClone(item)).filter(([, value]) => value !== undefined)), id, slot: item.slot === "rightRing" ? "leftRing" : item.slot });

/**
 * What wearing `item` in `slot` takes off: every other worn Vorax item when `item` is one, else nothing. `state`: { disabledEquipmentSlots,
 * equipmentOverrides, equipmentInventory, removedInventoryItemIds }, with the slot the item itself was worn in already switched off; `items`: the equipped
 * items of that state. Returns { disabledEquipmentSlots, equipmentInventory, takenOff: [item] } (the state's own lists when nothing comes off).
 * A worn copy with no twin in the Inventory (its item was lost, or it was entered by hand) is put there, so nothing is lost; a state without an
 * Inventory (the damage badges' calculated one) gets none.
 */
export function takeOffOtherVorax(state, item, slot, items) {
  const disabledEquipmentSlots = state.disabledEquipmentSlots || [], { equipmentInventory } = state;
  const takenOff = isVoraxItem(item) ? wornVorax(items, disabledEquipmentSlots).filter((worn) => worn.slot !== slot) : [];
  if (!takenOff.length) return { disabledEquipmentSlots, equipmentInventory, takenOff };
  const slots = [...disabledEquipmentSlots, ...takenOff.map((worn) => worn.slot)];
  if (!equipmentInventory) return { disabledEquipmentSlots: slots, equipmentInventory, takenOff };
  const removed = new Set(state.removedInventoryItemIds || []), inventory = [...equipmentInventory];
  // The captured items of the default build are in the Inventory by themselves, as "captured-<slot>", unless they were deleted.
  const stored = (id) => !removed.has(id) && (inventory.some((entry) => entry.id === id) || id.startsWith("captured-"));
  for (const worn of takenOff) {
    const override = state.equipmentOverrides?.[worn.slot], source = override ? override.sourceInventoryId : `captured-${worn.slot}`;
    if (source && stored(source)) continue;
    let id = source && !removed.has(source) ? source : `gear-kept-${worn.slot}`;
    for (let copy = 2; removed.has(id) || inventory.some((entry) => entry.id === id); copy += 1) id = `gear-kept-${worn.slot}-${copy}`;
    inventory.push(inventoryCopy(worn, id));
  }
  return { disabledEquipmentSlots: slots, equipmentInventory: inventory.length > equipmentInventory.length ? inventory : equipmentInventory, takenOff };
}
