// The Hero Memories dialog's "Base Trait Slot" bar (user request 2026-12-16): shown whenever the base trait slot is open (an equipped
// memory carries an Artificial Moon / Base Trait Slot revived affix), in both dialog modes. It shows the slotted memory or an empty
// dashed tile, a Remove button (data-clear-base-memory, the existing unequip path) and takes a dragged memory row; src/app.js wires the
// drag and drop to equipBaseTraitMemory, the same function the base-slot Equip button calls. Display only: nothing here reads or
// changes a figure.
import { memoryFitsBaseTraitSlot } from "./data/heroes/memory-revival-ss13.js";

const RARITY_ORDER = ["normal", "magic", "epic", "legendary", "ultimate"];
const escapeText = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[character]);
const revived = (memory) => Boolean(memory && (memory.revivedAffix || memory.waxAndWane || memory.risingMoon || (memory.revivalMethod && memory.revivalMethod !== "none")));

/** Why a memory cannot go into the base trait slot, as a translated sentence; "" when it fits. Same checks as
 *  canEquipBaseTraitMemory in src/app.js (memoryFitsBaseTraitSlot and not revived), each with its own reason. */
export function baseTraitRefusalReason(memory, slot, equippedIds = [], { t = (text, values) => fillText(text, values), typeName = (type) => type, rarityName = (rarity) => rarity } = {}) {
  if (!slot) return t("No base trait slot is open");
  if (!memory) return t("Only a matching, unequipped memory fits this base trait slot");
  if (memory.id && memory.id === slot.source?.id) return t("This memory opens the base trait slot");
  if (revived(memory)) return t("A revived memory cannot sit in the base trait slot");
  if (memory.type !== slot.memoryType) return t("The base trait slot takes {type}", { type: typeName(slot.memoryType) });
  const rarity = RARITY_ORDER.indexOf(String(memory.rarity || "normal").toLowerCase());
  if (rarity > RARITY_ORDER.indexOf(slot.maxRarity)) return t("The base trait slot takes {rarity} or lower", { rarity: rarityName(slot.maxRarity) });
  if (equippedIds.includes(memory.id)) return t("This memory is equipped in another slot");
  return memoryFitsBaseTraitSlot(memory, slot, equippedIds) ? "" : t("Only a matching, unequipped memory fits this base trait slot");
}

function fillText(text, values = {}) {
  return String(text).replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

/** The bar's markup. flag: the "Kept as saved: …" text for a saved memory the slot refuses (shown after the memory). helpers: { t, escapeHtml, gameName(kind, name) (HTML), displayGameText(kind, name), icon(type), rarityLabel(rarity), touch } */
export function baseTraitBarMarkup({ slot, memory, flag = "", helpers }) {
  if (!slot) return "";
  const { t, escapeHtml = escapeText, gameName = (kind, name) => escapeText(name), displayGameText = (kind, name) => name, icon = () => "", rarityLabel = (rarity) => rarity, touch = false } = helpers || {};
  const typeText = displayGameText("memory", slot.memoryType);
  const subtitle = memory
    ? `${gameName("memory", memory.name || memory.type)} · ${escapeHtml(t(rarityLabel(memory.rarity || "normal")))}${flag ? ` · <span class="affix-level-warning" data-base-trait-kept>${escapeHtml(flag)}</span>` : ""}`
    : escapeHtml(t(touch ? "Accepts {type} without a revived affix" : "Accepts {type} without a revived affix — drag one here", { type: typeText }));
  const tile = memory
    ? `<span class="hero-memory-base-bar-tile filled memory-rarity-${escapeHtml(memory.rarity || "normal")}"><img src="${escapeHtml(icon(memory.type))}" alt="" draggable="false"></span>`
    : `<span class="hero-memory-base-bar-tile empty" aria-hidden="true"></span>`;
  return `<section class="hero-memory-base-bar${memory ? " filled" : ""}" data-base-trait-bar aria-label="${escapeHtml(t("Base Trait Slot"))}"><div class="hero-memory-base-bar-target">${tile}<div class="hero-memory-base-bar-text"><strong>${escapeHtml(t("Base Trait Slot"))}</strong><small data-base-trait-bar-subtitle>${subtitle}</small></div>${memory ? `<button type="button" class="hero-memory-base-bar-remove" data-clear-base-memory>${escapeHtml(t("Remove"))}</button>` : ""}</div></section>`;
}
