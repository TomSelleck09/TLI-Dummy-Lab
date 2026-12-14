// The touch model's gesture logic (user request 2026-12-12; research/mobile-layout-2026-12-12.md "Touch model"): pure state, no DOM and
// no timers, so it is unit-tested (tests/touch-gestures.test.js); src/app.js feeds it the events. Touch pointers only: mouse and pen never
// reach it.

/** A finger held this long without moving opens the info sheet. */
export const HOLD_MS = 450;
/** A finger that moves this far (px) is scrolling or dragging, not holding. */
export const HOLD_MOVE_PX = 10;
/** After a hold is released, a click within this time is the hold's own (iOS sends one, Android does not). */
export const HOLD_CLICK_MS = 700;

/**
 * One finger's tap / hold / move states. `press` and the others return what the caller does with its timer: "arm" (start the hold
 * timer), "disarm" (clear it) or null. `expire()` is the timer running out: true when the press became a hold.
 */
export function createHoldGesture({ movePx = HOLD_MOVE_PX, clickMs = HOLD_CLICK_MS } = {}) {
  let state = "idle", pointer = null, startX = 0, startY = 0, releasedAt = null;
  const disarm = (next) => { const armed = state === "pressed"; state = next; return armed ? "disarm" : null; };
  return {
    get state() { return state; },
    press({ id, x, y, primary = false }) {
      // A second finger is a pinch or a stray touch: neither finger holds. A new first finger always starts afresh.
      if (!primary && pointer !== null && pointer !== id) return state === "held" ? null : disarm("moved");
      pointer = id; startX = x; startY = y; releasedAt = null; state = "pressed";
      return "arm";
    },
    move({ id, x, y }) {
      if (id !== pointer || state !== "pressed" || Math.hypot(x - startX, y - startY) < movePx) return null;
      return disarm("moved");
    },
    release({ id, time = 0 }) {
      if (id !== pointer) return null;
      pointer = null;
      if (state === "held") { releasedAt = time; return null; }
      return disarm("idle");
    },
    // The browser took the pointer over (it scrolls the page).
    cancel({ id }) {
      if (id !== pointer) return null;
      pointer = null;
      if (state === "held") return null;
      return disarm("idle");
    },
    expire() {
      if (state !== "pressed") return false;
      state = "held";
      return true;
    },
    /** A press that cannot hold (a text field, the open sheet) ends the last hold too: its own click must run. */
    reset() { pointer = null; return disarm("idle"); },
    /** The press is not a hold after all (nothing to show for its target): it stays a plain tap. */
    reject() { if (state === "held") state = "idle"; },
    /** True for a click that belongs to the hold just made: it must not run. */
    swallowsClick(time = 0) {
      if (state !== "held") return false;
      return releasedAt === null ? pointer !== null : time - releasedAt <= clickMs;
    },
  };
}

/**
 * What to do with a `contextmenu` event. "allow": a mouse, pen or keyboard one, or the sheet's own (letThrough); "native": a touch one on
 * a text field, whose menu (Paste) stays the browser's but never reaches the planner's right-click handlers; "swallow": any other touch
 * one (Android sends it on a long press: it removed the held item). `pointerType` is the event's own where the browser gives it, else
 * `lastPointer`, the type of the last pointerdown ("keyboard" after a key press).
 */
export function contextMenuDecision({ letThrough = false, pointerType = "", lastPointer = "", textField = false } = {}) {
  if (letThrough) return "allow";
  if ((pointerType || lastPointer) !== "touch") return "allow";
  return textField ? "native" : "swallow";
}

/** True when a downward swipe on the sheet closes it: a third of the sheet (at most 120 px), or a quick flick of 30 px or more. */
export function swipeCloses({ dy = 0, ms = 0, height = 0 } = {}) {
  if (dy < 30) return false;
  return dy >= Math.min(120, height / 3 || 120) || (ms > 0 && dy / ms >= 0.5);
}

const MOUSE_WORDS = /\b(?:right-|left-)?click|\bdrag(?:ging)?\b|\bhover\b|\bwheel\b|右键|左键|单击|点击|拖动|拖放|悬停/i;
/** True when the text tells the reader to use a mouse. */
export const namesMouse = (text) => MOUSE_WORDS.test(String(text || ""));

/**
 * A hint line without its mouse parts ("Click to edit · Right-click to remove · Replaces Micro node" -> "Replaces Micro node"): the parts
 * between " · " or "; ", and bracketed asides. "" when nothing else is left.
 */
export function withoutMouseHints(text) {
  const cleaned = String(text || "").replace(/\s*[(（]([^()（）]*)[)）]/g, (part, inside) => (namesMouse(inside) ? "" : part));
  return cleaned.split("\n").map((line) => line.split(/\s+·\s+/).map((part) => part.split(/;\s+/).filter((piece) => !namesMouse(piece)).join("; ")).filter((part) => part.trim()).join(" · ")).filter((line) => line.trim()).join("\n").trim();
}
