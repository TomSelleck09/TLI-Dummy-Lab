// The dialogs on a phone (user request 2026-12-12; research/mobile-layout-2026-12-12.md "Dialogs (phone)"; src/mobile-dialogs.css draws
// them). The dialogs and their handlers are the desktop's: this file only says which part of one is on screen. A crafter's affix panel and
// a picker's details, beside the card or the list on a wide window, are layers here: a tap that selects opens one, "Back" or a choice
// goes back to the card or the list, which stays where it was scrolled to. The layers are classes on the <dialog>, so a render inside it
// keeps them; a window wider than the phone layout has none.
import { PHONE_QUERY } from "./phone-shell.js";

/**
 * Per dialog, the layers over its first view, lowest first: `cls` on the dialog, `opens` (what a tap selects) and `closes` (a choice that
 * is done with the layer), `panel` the element the layer shows (no layer while it is hidden: a line without choices), `title` (English).
 */
const AFFIXES = { cls: "phone-panel", title: "Affixes" }, DETAILS = { cls: "phone-detail", title: "Details" };
export const PHONE_LAYERS = {
  "equipment-crafter": [{ ...AFFIXES, panel: "[data-craft-affix-panel]", opens: "[data-card-row-toggle],[data-legendary-card] .legendary-mod-control,[data-legendary-card] .craft-card-aember", closes: "[data-affix-panel-family],[data-affix-panel-option],[data-affix-panel-choice],[data-card-clear]" }],
  "hero-memory-selector": [{ ...AFFIXES, panel: "[data-memory-panel]", opens: "[data-memory-row]", closes: "[data-memory-panel-option],[data-memory-row-clear]" }],
  "slate-inventory": [{ ...AFFIXES, panel: "[data-slate-panel]", opens: "[data-slate-row]", closes: "[data-slate-panel-option],[data-slate-row-clear]" }],
  "prism-crafter-dialog": [{ ...AFFIXES, panel: "[data-prism-panel]", opens: "[data-prism-row]", closes: "[data-prism-panel-option],[data-prism-row-clear]" }],
  "kismet-crafter": [{ ...DETAILS, panel: ".kismet-detail-pane", opens: "[data-select-kismet]", closes: "" }],
  "skill-selector": [
    { ...DETAILS, panel: "#skill-selector-detail", opens: "[data-selector-choice]", closes: "" },
    { ...AFFIXES, panel: "[data-support-panel]", opens: "[data-support-row]", closes: "[data-support-option],.support-crafter-clear" },
  ],
};
// A tap on a line's own control (its value box, slider or Normal / Corroded switch) is that control's, not a selection of the line.
const LINE_CONTROL = "input,select,textarea,label,a,button";

/** What a tap on `target` does to the layers of dialog `id`: { open: layer } , { close: layer } or null. `open` is the open layers' classes. */
export function layerChange(id, target, open = []) {
  for (const layer of [...(PHONE_LAYERS[id] || [])].reverse()) {
    if (layer.closes && open.includes(layer.cls) && target.closest(layer.closes)) return { close: layer };
    const row = target.closest(layer.opens);
    if (!row || (open.includes(layer.cls) && target.closest(layer.panel))) continue;
    const control = target.closest(LINE_CONTROL);
    if (control && control !== row && row.contains(control) && !control.matches(layer.opens)) continue;
    return { open: layer };
  }
  return null;
}

const HISTORY_MARK = "phoneDialog";
const CLOSELESS = "#import-build-dialog,#import-game-log-dialog";

/** The part of the screen a keyboard leaves free, or null when none is open (or the page is zoomed in, which shrinks it too). */
export function keyboardRoom(viewport, innerHeight) {
  if (!viewport || Math.abs((viewport.scale || 1) - 1) > 0.02 || innerHeight - viewport.height < 80) return null;
  return { height: Math.round(viewport.height), top: Math.max(0, Math.round(viewport.offsetTop || 0)) };
}

/**
 * The element an opening dialog gives the focus to, or null when it keeps what the browser chose. By touch a full-screen dialog takes it
 * itself: a search field would bring up the keyboard over the list, and the "?" beside the title would open its help.
 */
export const neutralFocus = (dialog, active, touch) => (touch && dialog.open && dialog.hasAttribute("data-phone-full") && active !== dialog ? dialog : null);

/**
 * `phone()` is the phone layout, `touch()` a finger on the screen, `select` the searchable dropdown ({ isOpen, close, open(select) }) and
 * `sheet` the info sheet (src/touch-sheet.js), whose history entry lies over this one's. Returns { back } : closes the top layer, true
 * when there was one.
 */
export function installPhoneDialogs({ doc = globalThis.document, win = globalThis.window, t = (text) => text, phone = () => false, touch = () => false, select = null, sheet = null } = {}) {
  const layersOf = (dialog) => PHONE_LAYERS[dialog?.id] || [];
  const openLayers = (dialog) => layersOf(dialog).filter((layer) => dialog.classList.contains(layer.cls));
  // The bar over the title row while a layer is open. It is a child of the dialog itself: the renders replace what is inside the parts.
  function drawBar(dialog) {
    const top = openLayers(dialog).at(-1);
    let bar = dialog.querySelector(":scope > .phone-layer-bar");
    if (!top) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = doc.createElement("div");
      bar.className = "phone-layer-bar";
      bar.innerHTML = '<button type="button" data-phone-back><span aria-hidden="true">‹</span><b></b></button><strong></strong>';
      dialog.append(bar);
    }
    bar.querySelector("b").textContent = t("Back");
    bar.querySelector("strong").textContent = t(top.title);
    bar.hidden = false;
  }
  function setLayer(dialog, layer, on) {
    dialog.classList.toggle(layer.cls, on);
    // A layer goes with the one under it.
    if (!on) for (const above of layersOf(dialog).slice(layersOf(dialog).indexOf(layer) + 1)) dialog.classList.remove(above.cls);
    if (on) for (const scroller of dialog.querySelectorAll(`${layer.panel}, ${layer.panel} [data-affix-panel-list]`)) scroller.scrollTop = 0;
    drawBar(dialog);
  }
  const reset = (dialog) => { for (const layer of layersOf(dialog)) dialog.classList.remove(layer.cls); drawBar(dialog); };
  function back(dialog = [...doc.querySelectorAll("dialog[open]")].at(-1)) {
    const top = dialog && openLayers(dialog).at(-1);
    if (top) setLayer(dialog, top, false);
    return Boolean(top);
  }

  // After every handler of the planner's own (they sit on the document and below it): the rows and panels are drawn by then. The path is
  // read as dispatched, since a render may have replaced what was tapped.
  win.addEventListener("click", (event) => {
    const dialog = event.composedPath().find((node) => node.localName === "dialog");
    if (!dialog || !event.target.closest) return;
    if (event.target.closest("[data-phone-back]")) { back(dialog); return; }
    if (!phone() || !dialog.open) return;
    centreStrip(dialog);
    const open = openLayers(dialog).map((layer) => layer.cls), change = layerChange(dialog.id, event.target, open);
    if (change?.close) setLayer(dialog, change.close, false);
    else if (change?.open) { const panel = dialog.querySelector(change.open.panel); if (panel && !panel.hidden) setLayer(dialog, change.open, true); }
    // What the layer showed is gone (another item, a line without choices): so is the layer.
    for (const layer of openLayers(dialog)) { const panel = dialog.querySelector(layer.panel); if (!panel || panel.hidden) setLayer(dialog, layer, false); }
  });
  // Esc, and the system's Back where the browser sends it to the dialog (Android): the layer goes first, the dialog stays.
  doc.addEventListener("cancel", (event) => {
    if (event.target.localName !== "dialog" || !back(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  // The two import forms close by Cancel alone: on a phone their title row has the × of every other dialog, which presses it.
  function closeButton(dialog) {
    const drawn = dialog.querySelector(":scope > .phone-dialog-close");
    if (!phone()) { drawn?.remove(); return; } // its look is the phone style sheet's
    if (drawn || !dialog.matches(CLOSELESS)) return;
    const button = doc.createElement("button");
    button.type = "button"; button.className = "phone-dialog-close"; button.textContent = "×";
    button.addEventListener("click", () => { [...dialog.querySelectorAll(":scope > div:last-of-type > button")].find((own) => !own.hidden && /^(?:cancel|close)/.test(own.getAttributeNames().find((name) => name.startsWith("data-"))?.slice(5) || ""))?.click(); });
    dialog.prepend(button);
  }

  // The prism crafter's tiles slide sideways there: each drawn strip starts at the chosen tile.
  const centred = new WeakSet();
  function centreStrip(dialog) {
    const strip = dialog.querySelector(".prism-strip-tiles"), tile = strip?.querySelector(".active");
    if (!strip || centred.has(strip)) return;
    centred.add(strip);
    if (tile) strip.scrollLeft = tile.offsetLeft - strip.offsetLeft - (strip.clientWidth - tile.offsetWidth) / 2;
  }

  // The phone's Back closes what is on top: a layer, then its dialog. One history entry stands for all of them, however deep, and is put
  // right once the planner's handlers are done (a crafter that closes and opens the list it came from keeps it). Where the browser sends
  // Back to the dialog itself (Chrome on Android), the cancel listener above answers and only the entry is left to take away.
  const modals = () => [...doc.querySelectorAll("dialog[open]")].filter((dialog) => dialog.matches(":modal:not(.touch-sheet)"));
  let ownBack = false, timer = 0;
  function soon(ms = 0) { win.clearTimeout(timer); timer = win.setTimeout(settle, ms); }
  function settle() {
    if (ownBack) return; // its popstate comes back here
    if (sheet?.isOpen() || sheet?.settling) { soon(60); return; } // the sheet's entry is on top, or on its way out
    const want = phone() && modals().length > 0, have = Boolean(win.history.state?.[HISTORY_MARK]);
    try {
      if (want && !have) win.history.pushState({ [HISTORY_MARK]: true }, "");
      else if (!want && have) { ownBack = true; win.history.back(); }
    } catch { /* a page with no history: Back leaves it, as before */ }
  }
  win.addEventListener("popstate", (event) => {
    if (ownBack) { ownBack = false; event.stopImmediatePropagation(); soon(); return; }
    if (sheet?.isOpen() || sheet?.settling || !phone()) return; // the sheet's own
    const dialog = modals().at(-1);
    if (!dialog) return;
    event.stopImmediatePropagation();
    closeTop(dialog);
    soon();
  }, true);
  // A change of tab under an open dialog (a finished import shows its report over the Builds page) writes its own entry: ours goes on top.
  new win.MutationObserver(() => soon()).observe(doc.body, { attributes: true, attributeFilter: ["data-active-section"] });
  // What Esc would close, in its order: the dropdown, a cost box, a layer, the dialog.
  function closeTop(dialog) {
    if (select?.isOpen()) { select.close(); return; }
    const box = [...dialog.querySelectorAll(".craft-cost-box:not([hidden]) .craft-cost-close")].at(-1);
    if (box) { box.click(); return; }
    if (back(dialog)) return;
    if (dialog.dispatchEvent(new win.Event("cancel", { cancelable: true }))) dialog.close();
  }

  // Every dialog opens on its first view, and by touch with the focus on itself. The observer runs once the click's handler is done.
  new win.MutationObserver((records) => {
    for (const { target } of records) {
      if (target.localName !== "dialog" || target.matches(".touch-sheet")) continue;
      soon();
      if (target.id in PHONE_LAYERS) reset(target);
      closeButton(target);
      if (target.open && phone()) { centreStrip(target); target.querySelector(":scope > .phone-dialog-close")?.setAttribute("aria-label", t("Close")); }
      if (!neutralFocus(target, doc.activeElement, touch())) continue;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  }).observe(doc.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
  win.matchMedia?.(PHONE_QUERY)?.addEventListener?.("change", () => { for (const dialog of doc.querySelectorAll("dialog[open]")) { reset(dialog); closeButton(dialog); if (doc.activeElement === dialog) dialog.blur(); } });

  // The searchable dropdown by touch: a tap on the select opens it (a swipe that starts on one scrolls, and the browser's own list stays
  // shut), and a tap beside it only closes it.
  if (select) {
    const searchable = (target) => target.closest?.("select:not([data-native-select])");
    let start = null;
    win.addEventListener("touchstart", (event) => { const touched = event.touches[0]; start = event.touches.length === 1 ? { x: touched.clientX, y: touched.clientY, at: event.timeStamp, outside: select.isOpen() && !event.target.closest?.("#select-search-popover") } : null; }, { capture: true, passive: true });
    win.addEventListener("touchend", (event) => {
      const from = start, end = event.changedTouches[0];
      start = null;
      if (!from || !phone() || Math.hypot(end.clientX - from.x, end.clientY - from.y) >= 10) return;
      if (from.outside) { event.preventDefault(); select.close(); return; }
      const field = searchable(event.target);
      if (!field || field.disabled || event.timeStamp - from.at > 450) return;
      event.preventDefault(); // no click, no focus: the browser's own list would open over ours
      select.open(field);
    }, { capture: true, passive: false });
  }

  // Safari and Chrome lay the page out under the keyboard: the dialogs take the part that is left (src/mobile-dialogs.css).
  const viewport = win.visualViewport, root = doc.documentElement;
  const measure = () => {
    const room = phone() ? keyboardRoom(viewport, win.innerHeight) : null;
    if (room) { root.style.setProperty("--phone-vh", `${room.height}px`); root.style.setProperty("--phone-top", `${room.top}px`); }
    else { root.style.removeProperty("--phone-vh"); root.style.removeProperty("--phone-top"); }
  };
  viewport?.addEventListener("resize", measure);
  viewport?.addEventListener("scroll", measure);
  return { back };
}
