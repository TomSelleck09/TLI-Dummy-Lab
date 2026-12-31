import { escapeHtml } from "./html.js";
import { t } from "./i18n.js";

// Hidden quality-of-life controls per planner section, shown by the small "?" button in each
// section header (hover, keyboard focus or a click / tap). All help text lives in this file;
// each line was checked against the handler that implements it (src/app.js contextmenu,
// pointerdown / drop, slate keys and wheel; src/slate-shortcuts.js; src/dummy-recount-panel.js;
// src/stat-sheet-tabs.js; src/build-tab-rename.js).
export const SECTION_HELP = {
  hero: {
    title: "Hero",
    items: [
      { action: "Right-click", text: "a chosen hero trait to remove it." },
      { action: "Right-click", text: "an equipped memory to unequip it (the base trait slot too)." },
      { action: "Right-click", text: "a memory in the list to equip it in an open slot, or to unequip it." },
      { action: "Right-click", text: "a trait support or Special Ammo support to remove it." },
      { action: "Drag", text: "a Dance of the Deep trait onto another row to move it, or swap the two." },
      { action: "Alt", text: "held over a memory tooltip shows its full revived and keyword effects." },
    ],
  },
  // The Hero panel's FOLLOWER tab (src/follower-panel.js; src/app.js swaps the header "?" to this key while the tab is open).
  follower: {
    title: "Follower",
    items: [
      { action: "Click", text: "Change Follower to pick a follower and its rarity; the rarity sets the skill slots." },
      { action: "Click", text: "an open skill slot to pick a Tartarus Skill; type to search the list." },
      { action: "Right-click", text: "a skill slot to clear it." },
      { action: "Hover", text: "a skill or the follower card for its text and what the planner applies." },
      { action: "Alt", text: "held over a ULT follower's tooltip shows its special effect's lines." },
    ],
  },
  talents: {
    title: "Talents",
    items: [
      { action: "Click", text: "a node to add a point." },
      { action: "Right-click", text: "a node to remove a point." },
      { action: "Right-click", text: "an empty node to fill it to max points, along with every node leading up to it." },
      { action: "Right-click", text: "a Prism's node to remove the Prism." },
      { action: "Drag", text: "a Prism to another node in the same tree to move it." },
      { action: "Right-click", text: "a core talent slot to clear it." },
      { action: "Right-click", text: "a tree slot to remove that tree and the ones after it." },
    ],
  },
  slates: {
    title: "Slates",
    items: [
      { action: "Drag", text: "a placed or parked slate to move it on the grid, or beside the grid to park it." },
      { action: "Right-click", text: "while dragging a slate rotates it (flips a Pedigree slate)." },
      { action: "Wheel", text: "while dragging, or the middle / back / forward mouse buttons, flips the slate." },
      { action: "A / D", text: "rotate the slate while dragging it or while it is selected." },
      { action: "W / S", text: "flip the slate while dragging it or while it is selected." },
      { action: "Wheel", text: "over the board with a slate selected rotates it (flips a Pedigree slate)." },
      { action: "Right-click", text: "a crafted slate in the list to place it in the first free spot, or beside a full grid." },
      { action: "Right-click", text: "a placed or parked slate to remove it." },
      { action: "Alt", text: "held over a core slate's tooltip shows its details." },
    ],
  },
  skills: {
    title: "Skills",
    items: [
      { action: "Drag", text: "a skill or aura onto another row to move it, or swap the two." },
      { action: "Drag", text: "a support onto another socket to move it, or swap the two." },
      { action: "Right-click", text: "while dragging a support to drop a copy instead." },
      { action: "Right-click", text: "a skill to remove it and its supports." },
      { action: "Right-click", text: "a support to remove it." },
    ],
  },
  gear: {
    title: "Gear",
    items: [
      { action: "Drag", text: "an item onto a highlighted slot to equip it, or between slots to move it." },
      { action: "Drag", text: "an equipped item back to the inventory to unequip it." },
      { action: "Right-click", text: "an equipped item to unequip it." },
      { action: "Right-click", text: "an inventory item to equip it." },
      { action: "Click", text: "Set tiers to put every equipped crafted item at T0, T1 or T2." },
      { action: "Click", text: "outside the item dialog to close it." },
    ],
  },
  pacts: {
    title: "Pactspirits",
    items: [
      { action: "Right-click", text: "a filled pact slot to remove the Pactspirit." },
      { action: "Right-click", text: "a node, in slot mode, to craft a Kismet or pick Fates." },
      { action: "Drag", text: "a Kismet, in slot mode, onto another allocated node of its kind to move it, or swap the two." },
      { action: "Right-click", text: "while dragging a Kismet to drop a copy instead." },
      { action: "Right-click", text: "a Kismet or Fate node, outside slot mode, to clear it." },
      { action: "Enter", text: "or Space activates a focused node." },
    ],
  },
  recount: {
    title: "Dummy recount",
    items: [
      { action: "Click", text: "a legend item or bar to leave that source out; click again to bring it back." },
      { action: "Click", text: "\"Show all\" to bring every source back." },
      { action: "Click", text: "a shortened number for the full figure (Enter or Space work too)." },
    ],
  },
  stats: {
    title: "Character stats",
    items: [
      { action: "Arrows", text: "Left / Right (or Home / End) on a focused tab move between tabs." },
      { action: "Click", text: "a row to open the lines behind it." },
      { action: "Hover", text: "a source row in the Damage path view for its breakdown." },
    ],
  },
  // The crafting menus list only their right-click and Tab controls, with no general footer (user request 2026-12-06).
  // Craft Rare Item / Craft Vorax Item (#equipment-crafter; src/app.js the equipment crafter's keydown handler, numberBoxTab, revertCardValue
  // and the card contextmenu handler). The dialog's "?" swaps to craftLegendary there.
  craftGear: {
    title: "Craft gear",
    noFooter: true,
    items: [
      { action: "Tab", text: "in a row's number box sets the value and moves to the next one, wrapping; Esc puts back the last value." },
      { action: "Right-click", text: "a filled row to remove it (as its Remove button)." },
    ],
  },
  craftLegendary: {
    title: "Craft Legendary",
    noFooter: true,
    items: [
      { action: "Tab", text: "in a line's number box sets its roll and moves to the next one, wrapping; Esc puts back the last value." },
      { action: "Right-click", text: "a filled Corrosion, Belt Blend or TOWER row to remove it." },
    ],
  },
  // The inventory item editor (#inventory-item-dialog in edit mode; src/app.js numberBoxTab / numberTabList: Tab moves between the
  // number boxes of #inventory-item-body, each box committed by its own change event on blur).
  inventoryItem: {
    title: "Edit item",
    noFooter: true,
    items: [
      { action: "Tab", text: "in a number box (item level, Energy, a line's roll) keeps what you typed and moves to the next one, wrapping." },
    ],
  },
  // The Hero Memory crafter (Craft Memory / Edit Memory in #hero-memory-selector; src/app.js memoryCardKeydown and the memory
  // contextmenu handler).
  memoryCraft: {
    title: "Craft memory",
    noFooter: true,
    items: [
      { action: "Tab", text: "in a value box sets it and moves to the next one, wrapping; Esc puts back the last value." },
      { action: "Right-click", text: "a filled row to remove it." },
    ],
  },
  // The prism crafter (#prism-crafter-dialog; src/app.js the prism keydown handler (Tab through the Mod Value boxes, setPrismCardRoll)
  // and its contextmenu handler).
  prismCraft: {
    title: "Craft prism",
    noFooter: true,
    items: [
      { action: "Tab", text: "in an Inverse Image Mod Value box sets it and moves to the next one, wrapping." },
      { action: "Right-click", text: "a filled row to remove it." },
    ],
  },
  // The Divinity Slate crafter (#slate-inventory while crafting; src/app.js renderSlateCrafter's contextmenu handler). No number boxes.
  slateCraft: {
    title: "Craft slate",
    noFooter: true,
    items: [
      { action: "Right-click", text: "a filled row to remove it (a copy direction always keeps one)." },
    ],
  },
  // The support crafter in the skill selector (src/app.js the #skill-selector keydown handler and the support crafter's contextmenu handler).
  supportCraft: {
    title: "Craft support",
    noFooter: true,
    items: [
      { action: "Tab", text: "in a line's number box sets it and moves to the next one, wrapping; Esc puts back the last value." },
      { action: "Right-click", text: "an optional Activation Medium line to remove its affix." },
    ],
  },
  builds: {
    title: "Builds",
    items: [
      { action: "Right-click", text: "the Active build tab, or focus it and press F2, to rename the build." },
      { action: "Enter", text: "saves the new name; Esc cancels." },
    ],
  },
};

const FOOTER = "Anywhere: click a dropdown or type to search it; Enter picks, Esc closes. Ctrl + F: search everything on this page; Ctrl + F again in the search box: browser find";

/** The small circular "?" for a section header. Unknown keys render nothing. */
export function qolHelpButton(key) {
  const section = SECTION_HELP[key];
  if (!section) return "";
  return `<button type="button" class="qol-help" data-qol-help="${escapeHtml(key)}" aria-label="${escapeHtml(t("{name} controls", { name: t(section.title) }))}">?</button>`;
}

const listHtml = (items) => `<ul class="qol-help-list">${items.map((item) => `<li><kbd>${escapeHtml(t(item.action))}</kbd><span>${escapeHtml(t(item.text))}</span></li>`).join("")}</ul>`;

/**
 * Tooltip body for a section: only that section's controls. Talents (talent panel header) and
 * Slates (slate board, beside Inventory) have separate buttons.
 */
export function qolHelpTooltipHtml(key) {
  const section = SECTION_HELP[key];
  if (!section) return "";
  return `<strong>${escapeHtml(t("Controls · {title}", { title: t(section.title) }))}</strong>${listHtml(section.items)}${section.note ? `<small class="qol-help-note">${escapeHtml(section.note)}</small>` : ""}${section.noFooter ? "" : `<small class="qol-help-footer">${escapeHtml(t(FOOTER))}</small>`}`;
}

// The same sections by touch (user request 2026-12-12; the touch model in src/app.js, src/touch-sheet.js TOUCH_ACTIONS): what a tap, a
// hold and the two drags left do. Shown in the info sheet.
export const TOUCH_HELP = {
  hero: [
    { action: "Tap", text: "a trait to pick it, or a memory slot to choose its memory." },
    { action: "Hold", text: "a trait or a memory for its details; a memory has Equip or Unequip there, a chosen trait or a support Remove." },
  ],
  follower: [
    { action: "Tap", text: "Change Follower to pick a follower and its rarity; the rarity sets the skill slots." },
    { action: "Tap", text: "a skill slot to pick a Tartarus Skill." },
    { action: "Hold", text: "a skill for its text and to clear the slot." },
  ],
  talents: [
    { action: "Tap", text: "a node to add a point." },
    { action: "Hold", text: "a node for its details, with buttons to add or remove a point or to fill it to max points." },
    { action: "Hold", text: "a Prism's node, a core talent slot or a tree slot for its details and to remove it." },
    { action: "Drag", text: "a Prism to another node in the same tree to move it." },
  ],
  slates: [
    { action: "Drag", text: "a placed or parked slate to move it on the grid, or beside the grid to park it." },
    { action: "Tap", text: "a placed or parked slate to rotate, flip or edit it, or to take it off the board." },
    { action: "Hold", text: "a crafted slate in the list for its details and to place it on the board." },
  ],
  skills: [
    { action: "Tap", text: "a skill or a support slot to choose what goes in it." },
    { action: "Hold", text: "a skill or a support for its details and to remove it." },
  ],
  gear: [
    { action: "Tap", text: "an item to open it, or an empty slot to choose an item for it." },
    { action: "Hold", text: "an item for its details and to equip or unequip it." },
    { action: "Tap", text: "Set tiers to put every equipped crafted item at T0, T1 or T2." },
  ],
  pacts: [
    { action: "Tap", text: "a pact slot to choose a Pactspirit, or a node to craft a Kismet or pick Fates." },
    { action: "Tap", text: "a node, in slot mode, to allocate or refund it." },
    { action: "Hold", text: "a Pactspirit, Kismet or Fate node for its details and to remove it; in slot mode, to choose its Kismet or Fates." },
  ],
  recount: [
    { action: "Tap", text: "a legend item or bar to leave that source out; tap again to bring it back." },
    { action: "Tap", text: "a shortened number for the full figure." },
  ],
  stats: [
    { action: "Tap", text: "a row to open the lines behind it." },
    { action: "Tap", text: "a source row in the Damage path view for its breakdown." },
  ],
  craftGear: [{ action: "Hold", text: "a filled row to remove it." }],
  craftLegendary: [{ action: "Hold", text: "a filled Corrosion, Belt Blend or TOWER row to remove it." }],
  inventoryItem: [{ action: "Tap", text: "a number box to type its value." }],
  memoryCraft: [{ action: "Hold", text: "a filled row to remove it." }],
  prismCraft: [{ action: "Hold", text: "a filled row to remove it." }],
  slateCraft: [{ action: "Hold", text: "a filled row to remove it (a copy direction always keeps one)." }],
  supportCraft: [{ action: "Hold", text: "an optional Activation Medium line to remove its affix." }],
  builds: [{ action: "Hold", text: "the build's name above the tabs to rename the build." }],
};

/** The info sheet's body for a section's "?" on a touch screen. */
export function touchHelpTooltipHtml(key) {
  const section = SECTION_HELP[key], items = TOUCH_HELP[key];
  if (!section || !items) return "";
  return `<strong>${escapeHtml(t("Controls · {title}", { title: t(section.title) }))}</strong>${listHtml(items)}`;
}
