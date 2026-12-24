// The touch info sheet (user request 2026-12-12; research/mobile-layout-2026-12-12.md "Touch model"): the bottom sheet that shows, on a
// long press, what the planner tooltip shows on hover, with a button for what a right-click does there. This file holds the table of
// those buttons (TOUCH_ACTIONS), the sheet's markup and its opening and closing; src/app.js fills it and runs the actions, always through
// the planner's own handlers (a right-click event the touch guard lets through, or the existing function), never a copy of them.
import { escapeHtml } from "./html.js";
import { swipeCloses } from "./touch-gestures.js";

const filled = (className) => (element) => element.classList.contains(className);

/**
 * What a right-click does, per element: the selectors of the contextmenu handlers in src/app.js, in the order those handlers test them
 * (tests/touch-sheet.test.js reads the handlers and fails when one has no entry). `label(element, ctx)` names the action as the handler
 * would run it now, or is null when it would do nothing; the first entry whose selector matches decides, as in the handler. `danger`
 * marks a removal (red). `ctx` answers the questions only the build can (src/app.js touchActionContext).
 */
export const TOUCH_ACTIONS = [
  // The crafter cards' rows and the build name: their handlers sit on their own element and run before the document's.
  { selector: "[data-prism-card] [data-card-row]", danger: true, label: (row, ctx) => (ctx.rowRemovable(row) ? "Remove line" : null) },
  { selector: "[data-memory-card] [data-card-row]", danger: true, label: (row, ctx) => (ctx.rowRemovable(row) ? "Remove line" : null) },
  { selector: "[data-slate-card] [data-card-row]", danger: true, label: (row, ctx) => (ctx.rowRemovable(row) ? "Remove line" : null) },
  { selector: "[data-support-crafter-card] [data-support-card-row]", danger: true, label: (row, ctx) => (ctx.rowRemovable(row) ? "Remove line" : null) },
  { selector: "[data-aember-row]", danger: true, label: () => "Remove line" },
  { selector: "[data-card-row]", danger: true, label: (row, ctx) => (ctx.rowRemovable(row) ? "Remove line" : null) },
  { selector: ".loadout-tab", label: () => "Rename build" },
  // The document handler.
  { selector: "[data-follower-skill-slot].filled", danger: true, label: () => "Clear slot" },
  { selector: ".pact-tree-node[data-pact-node-allocate]", label: (node) => (node.dataset.openFateSlot ? (node.getAttribute("aria-pressed") === "true" ? "Choose Fate slots" : null) : node.dataset.kismetNode ? (filled("has-kismet")(node) ? "Edit Kismet" : "Choose a Kismet") : null) },
  { selector: "[data-open-fate-slot]", danger: true, label: (node, ctx) => (ctx.fateUnlocked(node.dataset.openFateSlot) ? "Remove Fate slots" : null) },
  { selector: "[data-kismet-node]", danger: (node, ctx) => !ctx.kismetSlotMode(), label: (node, ctx) => (ctx.kismetSlotMode() ? (filled("has-kismet")(node) ? "Edit Kismet" : "Choose a Kismet") : filled("has-kismet")(node) ? "Remove Kismet" : null) },
  { selector: ".pact-slot-select[data-pactspirit-name],.pact-slot-remove", danger: true, label: () => "Remove Pactspirit" },
  { selector: "[data-memory-inventory-id]", label: (item, ctx) => (ctx.memoryEquipped(item.dataset.memoryInventoryId) ? "Unequip" : "Equip"), danger: (item, ctx) => ctx.memoryEquipped(item.dataset.memoryInventoryId) },
  { selector: "[data-memory-tier]", danger: true, label: (socket, ctx) => (ctx.memoryInSlot(socket.dataset.memoryTier) ? "Unequip memory" : null), continues: true },
  { selector: "[data-open-carino-ammo][data-support-tooltip]", danger: true, label: () => "Remove support" },
  { selector: "[data-hero-trait-support-id]", danger: true, label: () => "Remove support" },
  { selector: "[data-hero-trait],[data-selena-dance-pick],[data-selena-dance-node]", danger: true, label: (trait) => (filled("selected")(trait) && !filled("base")(trait) ? "Remove trait" : null) },
  { selector: "[data-crafted-slate-inventory]", label: () => "Place on the board" },
  // Talents carry a - / + stepper as well (src/app.js touchTalentStepper), so "one point less" is the stepper's "-".
  { selector: ".talent-node[data-coordinate]", danger: (node, ctx) => ctx.talent(node).prism, label: (node, ctx) => { const talent = ctx.talent(node); return talent.prism ? "Remove prism" : talent.rank ? null : "Fill to max points"; } },
  { selector: "#equipment-grid [data-blocked-equipment-slot]", danger: true, label: (tile) => (filled("two-handed-stored")(tile) ? "Unequip" : null) },
  { selector: "[data-equipment-slot]", danger: true, label: (tile) => (filled("disabled")(tile) ? null : "Unequip"), continues: true },
  { selector: "[data-equip-inventory]", label: () => "Equip" },
  { selector: '[data-open-catalog="skill"]', danger: true, label: (socket) => (filled("empty-skill-slot")(socket) ? null : "Remove skill") },
  { selector: '[data-open-catalog="support"]', danger: true, label: (socket) => (filled("empty-support-socket")(socket) ? null : "Remove support") },
  { selector: "[data-slate-id]", danger: true, label: (piece, ctx) => (ctx.slateOnBoard(piece.dataset.slateId) ? "Take off the board" : null), continues: true },
  { selector: "[data-core-slot]", danger: true, label: (slot) => (filled("selected")(slot) ? "Remove core talent" : null) },
  { selector: "[data-talent-slot]", danger: true, label: (slot) => (filled("empty")(slot) ? null : "Remove this tree and the ones after it") },
  { selector: "[data-pactspirit-name]", danger: true, label: () => "Remove Pactspirit" },
];

/** The elements a hold can act on, whatever their state. */
export const TOUCH_ACTION_SELECTOR = TOUCH_ACTIONS.map((entry) => entry.selector).join(",");

/** The Overview only shows the build: its tiles carry the other tabs' attributes but no action. */
const READ_ONLY = "#overview-board";

/** The right-click action of `target` as { label, danger, element }, or null (nothing there, or it would do nothing now). */
export function touchActionFor(target, ctx) {
  if (!target?.closest || target.closest(READ_ONLY)) return null;
  for (const entry of TOUCH_ACTIONS) {
    const element = target.closest(entry.selector);
    if (!element) continue;
    const label = entry.label(element, ctx);
    if (!label && entry.continues) continue;
    if (!label) return null;
    return { label, danger: typeof entry.danger === "function" ? Boolean(entry.danger(element, ctx)) : Boolean(entry.danger), element };
  }
  return null;
}

// Things with an explanation and no action of their own: a tap shows it. Everything else needs a hold.
const TAP_INFO = [
  "#overview-board .ov-item", "#overview-board .overview-slates .slate-piece",
  "[data-damage-source]", "[data-damage-limit]", "[data-qol-help]",
  ".stat-sheet-row[title]", ".energy-total[title]", ".calc-coverage[title]",
  ".skill-row-name[data-skill-tooltip]", ".follower-showcase [data-follower-tooltip]",
].join(",");
const INTERACTIVE = 'button,a[href],input,select,textarea,label,summary,[role="button"],[contenteditable="true"]';

/** The element whose explanation a tap on `target` shows, or null when the tap keeps its own action. */
export function tapInfoTarget(target) {
  const info = target?.closest?.(TAP_INFO);
  if (!info) return null;
  if (info.matches("[data-qol-help]") || info.closest(READ_ONLY)) return info;
  // A control on or around the row keeps its tap (a figure's short / full toggle, a tile that opens an editor).
  const control = target.closest(INTERACTIVE);
  return control ? null : info;
}

/** The sheet's fixed parts; the body and the footer are filled per opening. */
export function touchSheetMarkup(t) {
  return `<div class="touch-sheet-panel" role="document"><header class="touch-sheet-head" data-touch-sheet-swipe><span class="touch-sheet-grab" aria-hidden="true"></span><button type="button" class="touch-sheet-close" data-touch-sheet-close aria-label="${escapeHtml(t("Close"))}">×</button></header><div class="touch-sheet-body" tabindex="-1" autofocus></div><footer class="touch-sheet-actions" hidden></footer></div>`;
}

/** The footer: the talent stepper ({ rank, max }), then one button per action ({ label, danger }). Labels are English keys. */
export function touchSheetActionsMarkup({ stepper = null, actions = [] } = {}, t = (text) => text) {
  const step = stepper
    ? `<div class="touch-sheet-stepper" role="group" aria-label="${escapeHtml(t("Talent points"))}"><button type="button" data-touch-sheet-step="-1" aria-label="${escapeHtml(t("Remove one point"))}"${stepper.rank > 0 ? "" : " disabled"}>−</button><strong aria-live="polite">${stepper.rank}/${stepper.max}</strong><button type="button" data-touch-sheet-step="1" aria-label="${escapeHtml(t("Add one point"))}"${stepper.rank < stepper.max ? "" : " disabled"}>+</button></div>`
    : "";
  return step + actions.map((action, index) => `<button type="button" class="touch-sheet-action${action.danger ? " danger" : ""}" data-touch-sheet-action="${index}">${escapeHtml(t(action.label))}</button>`).join("");
}

const HISTORY_MARK = "touchSheet";

/**
 * The one sheet of the page. `open(view)` shows it, replacing what it shows; view: { fill(body), stepper, actions: [{ label, danger,
 * run, stays }], step(delta) }. A button closes the sheet and then runs, unless it `stays`; `update(view)` redraws the open sheet. It is a
 * modal <dialog>, so it sits above any dialog that is already open, and it keeps one browser history entry, so Back closes it.
 */
export function createTouchSheet({ doc = globalThis.document, win = globalThis.window, t = (text) => text, onOpen = () => {}, onClose = () => {} } = {}) {
  let dialog = null, view = null, shown = false, backdropPress = false, swipe = null, ownBack = false;
  const body = () => dialog.querySelector(".touch-sheet-body"), panel = () => dialog.querySelector(".touch-sheet-panel");
  const isOpen = () => Boolean(dialog?.open);

  function draw(next) {
    view = next;
    const target = body(), footer = dialog.querySelector(".touch-sheet-actions");
    target.replaceChildren();
    view.fill(target);
    footer.innerHTML = touchSheetActionsMarkup(view, t);
    footer.hidden = !footer.innerHTML;
    // A sheet that fits is swiped down from anywhere; one that scrolls only by its head.
    dialog.classList.toggle("touch-sheet-fits", target.scrollHeight <= target.clientHeight + 1);
  }
  // The close event comes a task later, when the sheet may be open again: close() tidies up at once, the event only after Esc or the
  // system's Back.
  function close() { if (isOpen()) { dialog.close(); closed(); } }
  const pushEntry = () => { try { win.history.pushState({ [HISTORY_MARK]: true }, ""); } catch { /* a page with no history: Back leaves it, as without a sheet */ } };
  function closed() {
    if (!shown || isOpen()) return;
    shown = false; view = null; swipe = null;
    if (!ownBack && win.history?.state?.[HISTORY_MARK]) { ownBack = true; win.history.back(); }
    onClose(dialog);
  }
  function run(action) {
    if (action.stays) { action.run(); return; }
    close();
    action.run();
  }
  function build() {
    dialog = doc.createElement("dialog");
    dialog.className = "touch-sheet";
    dialog.setAttribute("aria-label", t("Details"));
    dialog.innerHTML = touchSheetMarkup(t);
    doc.body.append(dialog);
    dialog.addEventListener("close", closed);
    // The finger that opened the sheet lifts over the backdrop: only a press that began there closes it.
    dialog.addEventListener("pointerdown", (event) => {
      backdropPress = event.target === dialog;
      const grip = event.target.closest("[data-touch-sheet-swipe]") || (dialog.classList.contains("touch-sheet-fits") && event.target.closest(".touch-sheet-body"));
      swipe = grip && !event.target.closest("button") ? { id: event.pointerId, y: event.clientY, at: event.timeStamp } : null;
    });
    dialog.addEventListener("pointermove", (event) => {
      if (swipe?.id !== event.pointerId) return;
      panel().style.transform = `translateY(${Math.max(0, event.clientY - swipe.y)}px)`;
    });
    const endSwipe = (event) => {
      if (swipe?.id !== event.pointerId) return;
      const closes = event.type === "pointerup" && swipeCloses({ dy: event.clientY - swipe.y, ms: event.timeStamp - swipe.at, height: panel().offsetHeight });
      swipe = null;
      panel().style.transform = "";
      if (closes) close();
    };
    dialog.addEventListener("pointerup", endSwipe);
    dialog.addEventListener("pointercancel", endSwipe);
    dialog.addEventListener("click", (event) => {
      event.stopPropagation(); // the shown markup carries the tooltips' own attributes: the page's click handlers must not read them
      if (event.target === dialog) { if (backdropPress) close(); backdropPress = false; return; }
      if (event.target.closest("[data-touch-sheet-close]")) { close(); return; }
      const step = event.target.closest("[data-touch-sheet-step]");
      if (step) { view?.step?.(Number(step.dataset.touchSheetStep)); return; }
      const action = event.target.closest("[data-touch-sheet-action]");
      if (action) { const chosen = view?.actions?.[Number(action.dataset.touchSheetAction)]; if (chosen) run(chosen); return; }
      // A badge's reason is its hover title: a tap writes it under the badge's line, another takes it away.
      const badge = event.target.closest(".touch-sheet-body [title]");
      if (badge) {
        const line = badge.closest("li,p,section,div") || badge, shown = line.querySelector(":scope > .touch-sheet-reason");
        if (shown) { const same = shown.textContent === badge.title; shown.remove(); if (same) return; }
        const reason = doc.createElement("em");
        reason.className = "touch-sheet-reason"; reason.textContent = badge.title;
        line.append(reason);
      }
    });
    dialog.addEventListener("keydown", (event) => event.stopPropagation());
    // Back: the sheet's own history entry goes, before the page's handlers see it. A capture listener on window runs first.
    win.addEventListener("popstate", (event) => {
      // Our own step back after a close; a sheet opened in the meantime gets its entry now.
      if (ownBack) { ownBack = false; event.stopImmediatePropagation(); if (isOpen()) pushEntry(); return; }
      if (isOpen()) { event.stopImmediatePropagation(); close(); }
    }, true);
  }
  return {
    isOpen, close,
    get element() { return dialog; },
    /** True while the sheet's own step back is on its way: no other entry may be pushed before it lands (src/phone-dialogs.js). */
    get settling() { return ownBack; },
    open(next) {
      if (!dialog) build();
      dialog.setAttribute("aria-label", t("Details")); // the language may have changed since the last opening
      dialog.querySelector("[data-touch-sheet-close]").setAttribute("aria-label", t("Close"));
      if (!isOpen()) {
        backdropPress = false;
        panel().style.transform = "";
        dialog.showModal();
        shown = true;
        if (!ownBack) pushEntry();
        onOpen(dialog);
      }
      draw(next);
      body().scrollTop = 0;
    },
    update(next) { if (isOpen()) { const top = body().scrollTop; draw(next); body().scrollTop = top; } },
  };
}

// The one-time hint (per viewer): what a tap and a hold do.
export const TOUCH_HINT_KEY = "tli-builder:touch-hint:v1";
export const TOUCH_HINT_TEXT = "Tap to edit. Press and hold for details and remove.";
export const touchHintSeen = (storage) => { try { return Boolean(storage?.getItem(TOUCH_HINT_KEY)); } catch { return true; } };
export const rememberTouchHint = (storage) => { try { storage?.setItem(TOUCH_HINT_KEY, "1"); } catch { /* shown again next time */ } };
export const touchHintMarkup = (t) => `<span>${escapeHtml(t(TOUCH_HINT_TEXT))}</span><button type="button" data-touch-hint-dismiss>${escapeHtml(t("Got it"))}</button>`;
