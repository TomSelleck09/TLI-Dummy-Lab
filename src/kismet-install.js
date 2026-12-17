// "Install Kismet" on the Pacts page (user request 2026-12-16): craft a Kismet first, then click the node it goes on, as the
// talent page's Install Prism does. Display and placement only: the saved slot is the same { name, rolls } the node crafter
// writes, through the same install rule (src/pact-limits.js kismetInstallBlock), so no calculation or state field changes.
import { kismetInstallBlock } from "./pact-limits.js";
import { normalizeKismetRolls } from "./kismet-crafting.js";

/** The button shows once a pact slot holds a spirit. */
export function showInstallKismetButton(selectedSpirits = []) {
  return (selectedSpirits || []).some((name) => Boolean(String(name || "").trim()));
}

/** How the crafter dialog reads: opened from a node (key set) or from Install Kismet (install mode, no node yet). */
export function kismetCrafterMode(slot) {
  const install = Boolean(slot?.install);
  const kind = slot?.kind === "medium" ? "medium" : "micro";
  const kindLabel = kind === "micro" ? "Micro" : "Medium";
  return {
    install,
    kind,
    title: install ? "Install Kismet" : kind === "micro" ? "Select Micro Kismet" : "Select Medium Kismet",
    confirmLabel: install ? "Install" : "Confirm",
    showClear: !install,
    showKindSwitch: install,
    previewHint: install ? `Then click a ${kindLabel} node to place it.` : `Install to replace this ${kindLabel} node.`,
    // No node: no per-node install-limit note (each target says its own reason while placing).
    checkInstallBlock: !install && Boolean(slot?.key),
  };
}

/** One pact node while placing: a target of the pending kind, and the game's install-limit reason if it refuses this one. */
export function kismetPlacementTarget(pacts = {}, node = {}, kind, character = {}) {
  if (!kind || !node?.key || node.kind !== kind) return { target: false, block: null };
  return { target: true, block: kismetInstallBlock({ ...pacts, kismetSlotMode: true }, node.key, kind, character) };
}

/** The nodes (`[{ key, kind }]`, read from `[data-kismet-node]`) a pending Kismet of `kind` can go on, with their reasons. */
export function kismetPlacementTargets(pacts = {}, nodes = [], kind, character = {}) {
  return (nodes || []).map((node) => ({ ...node, ...kismetPlacementTarget(pacts, node, kind, character) })).filter((node) => node.target);
}

/**
 * Puts `entry` (a catalog Kismet) with `rolls` on slot `key`, the rule the node crafter and Install Kismet share.
 * Returns { block } when the game's install limit refuses it, else { slots, replaced } (`replaced` the previous Kismet's name).
 */
export function installKismetInSlot(pacts = {}, key, entry, rolls = [], character = {}) {
  if (!key || !entry) return { block: "No Kismet selected" };
  const block = kismetInstallBlock({ ...pacts, kismetSlotMode: true }, key, entry.kind, character);
  if (block) return { block };
  const previous = pacts.kismetSlots?.[key]?.name || "";
  const slots = { ...(pacts.kismetSlots || {}), [key]: { name: entry.name, rolls: normalizeKismetRolls(entry, rolls) } };
  return { slots, replaced: previous && previous !== entry.name ? previous : "" };
}

/** Removes the Kismet on `key` (the node crafter's Clear Slot). */
export function clearKismetInSlot(pacts = {}, key) {
  const slots = { ...(pacts.kismetSlots || {}) };
  delete slots[key];
  return { slots };
}
