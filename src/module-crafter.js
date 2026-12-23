// The skill selector's module crafter (user request 2026-12-22: "can we update the modules to the new crafting system we put every where
// else?"): a Module skill's affixes (Programs, Protocols, the Ultimate module's Aura Overwrites and Source Codes; src/module-protocols.js)
// as three rows on the module's preview card and a panel of choices beside it. src/app.js draws them with the support crafter's markup,
// handlers and CSS (src/support-crafter.js / .css); before, each slot was a dropdown above the card.
//
// Pure rules here: the three slots' affix ids in (numbers or null, the selector's selectorModuleAffixes), rows, panel groups or new slots
// out; no DOM. The game's values are fixed, so a pick is the affix alone: no tier and no roll. Tests: tests/module-crafter.test.js.
import { MODULE_AFFIX_SLOT_COUNT, isModuleSkillName, moduleAffixById, moduleAffixOptions, rollableModuleAffix } from "./module-protocols.js";

/** The panel's families in order: the heading (a UI string) and whether only the Ultimate module item rolls them. */
export const MODULE_CRAFTER_FAMILIES = Object.freeze([
  Object.freeze({ family: "Program", heading: "Programs", ultimate: false }),
  Object.freeze({ family: "Protocol", heading: "Protocols", ultimate: false }),
  Object.freeze({ family: "Aura Overwrite", heading: "Aura Overwrites", ultimate: true }),
  Object.freeze({ family: "Source Code", heading: "Source Codes", ultimate: true }),
]);

/** Whether the skill selector shows the module crafter for a skill. */
export const moduleCrafterApplies = (name) => isModuleSkillName(name);

/** The slots as a full-length list: an id per slot, null when empty. */
export function moduleCrafterSlots(ids) {
  return Array.from({ length: MODULE_AFFIX_SLOT_COUNT }, (_, index) => ids?.[index] ?? null);
}

/**
 * The card's rows: [{ key, index, number, id, name, lines }] with name null and no lines for an empty slot. A saved affix the game no
 * longer rolls keeps its row (its own record), whatever the panel offers.
 */
export function moduleCrafterRows(ids) {
  return moduleCrafterSlots(ids).map((id, index) => {
    const record = id == null ? null : moduleAffixById(id);
    return { key: `module-${index}`, index, number: index + 1, id: record ? record.id : null, name: record?.name ?? null, lines: record ? [...record.text] : [] };
  });
}

/** The row open when the crafter opens: the first empty one, else the first. */
export function openModuleRow(ids) {
  const rows = moduleCrafterRows(ids);
  return (rows.find((row) => row.id == null) || rows[0]).key;
}

/**
 * The panel's options for one slot, by family: [{ family, heading, ultimate, options: [{ id, name, lines, search, checked, takenBy }] }].
 * takenBy is the number of another slot that holds the affix (a module carries an affix once: record.affix, as saved states are read),
 * else null.
 */
export function moduleCrafterGroups(ids, slotIndex) {
  const slots = moduleCrafterSlots(ids).map((id) => (id == null ? null : moduleAffixById(id)));
  const own = rollableModuleAffix(slots[slotIndex] || null), options = moduleAffixOptions();
  return MODULE_CRAFTER_FAMILIES.map(({ family, heading, ultimate }) => ({
    family, heading, ultimate,
    options: options.filter((record) => record.family === family).map((record) => {
      const holder = slots.findIndex((other, index) => index !== slotIndex && other?.affix === record.affix);
      return { id: record.id, name: record.name, lines: [...record.text], search: [record.name, ...record.text, heading].join(" "), checked: own?.id === record.id, takenBy: holder < 0 ? null : holder + 1 };
    }),
  }));
}

/**
 * A click on a panel option for one slot: { ids, index } with the new slots and the slot open next. The checked option empties the slot,
 * which stays open; another one takes the slot and the next empty slot opens (after it, then from the first; the same one when all are
 * filled). An option another slot holds, or an unknown id, changes nothing.
 */
export function pickModuleAffix(ids, slotIndex, optionId) {
  const slots = moduleCrafterSlots(ids), id = Number(optionId);
  const option = moduleCrafterGroups(slots, slotIndex).flatMap((group) => group.options).find((entry) => entry.id === id);
  if (!option || option.takenBy != null || !(slotIndex in slots)) return { ids: slots, index: slotIndex };
  if (option.checked) return { ids: clearModuleAffix(slots, slotIndex), index: slotIndex };
  slots[slotIndex] = option.id;
  const order = slots.map((_, step) => (slotIndex + step) % slots.length);
  return { ids: slots, index: order.find((index) => slots[index] == null) ?? slotIndex };
}

/** The slots with one emptied. */
export function clearModuleAffix(ids, slotIndex) {
  return moduleCrafterSlots(ids).map((id, index) => (index === slotIndex ? null : id));
}
