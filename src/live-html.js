// A view's markup written into the page without replacing what stays (2026-12-22). While the planner Web Worker calculates, a view renders
// twice for one edit: at once from the state (src/app.js renderInstantViews) and again with the result. `setHtml` gives the container the
// same content as `container.innerHTML = html`, but an element that is still there keeps its node: the keyboard focus, the hovered element's
// tooltip, a scroll position, a press under way (its click still lands) and a running drag survive, and an unchanged picture does not flash.
//
// Children are matched by their id or their first filled data-* attribute (a gear slot, a slate, a board row), equal keys in their order;
// what has no partner by key takes the next one of the same tag. The result equals the markup but for:
//   - classes a drag or the planner search put on an element (TRANSIENT_CLASS), and the inline style of an element being dragged;
//   - a `title` the hover tooltip took over (it moves it to data-tooltip-hint while it shows its own);
//   - with `keepTyping`, the text the user is typing in the focused field (the second render must not take it back).
export const TRANSIENT_CLASS = /^(?:[\w-]*dragging|[\w-]*-drag-source|[\w-]*-drop-(?:target|eligible|blocked)|prism-source-revealed|planner-search-(?:match|flash))$/;
const DRAGGED_CLASS = /(?:^|\s)[\w-]*(?:dragging|-drag-source)(?:\s|$)/;
const HINT = "data-tooltip-hint";
const ELEMENT = 1;

function parse(html, container) {
  const template = container.ownerDocument.createElement("template");
  template.innerHTML = html;
  return template.content;
}

function keyOf(node) {
  if (node.nodeType !== ELEMENT) return null;
  const id = node.getAttribute("id");
  if (id) return `#${id}`;
  for (const name of node.getAttributeNames()) if (name.startsWith("data-") && name !== HINT) { const value = node.getAttribute(name); if (value) return `${name}=${value}`; }
  return null;
}
const kindOf = (node) => node.nodeType === ELEMENT ? node.tagName : `#${node.nodeType}`;

// next child → the live child it is written into, or null (it is inserted itself).
function pairChildren(liveNodes, nextNodes) {
  const byKey = new Map(), pairs = new Map(), used = new Set();
  for (const node of liveNodes) { const key = keyOf(node); if (key) { const id = `${kindOf(node)} ${key}`; if (!byKey.has(id)) byKey.set(id, []); byKey.get(id).push(node); } }
  for (const next of nextNodes) { const key = keyOf(next), live = key ? byKey.get(`${kindOf(next)} ${key}`)?.shift() : null; if (live) { pairs.set(next, live); used.add(live); } }
  const rest = liveNodes.filter((node) => !used.has(node));
  for (const next of nextNodes) {
    if (pairs.has(next)) continue;
    const at = rest.findIndex((node) => kindOf(node) === kindOf(next));
    if (at >= 0) pairs.set(next, rest.splice(at, 1)[0]);
  }
  return pairs;
}

function writeAttributes(live, next) {
  const dragged = DRAGGED_CLASS.test(live.getAttribute("class") || "");
  for (const name of live.getAttributeNames()) {
    if (next.hasAttribute(name) || (name === "style" && dragged)) continue;
    if (name === HINT && next.hasAttribute("title")) continue;
    if (name === "class") { const kept = transient(live); if (kept.length) { live.setAttribute("class", kept.join(" ")); continue; } }
    live.removeAttribute(name);
  }
  for (const name of next.getAttributeNames()) {
    let value = next.getAttribute(name);
    if (name === "style" && dragged) continue;
    if (name === "title" && live.hasAttribute(HINT)) { if (live.getAttribute(HINT) !== value) live.setAttribute(HINT, value); continue; }
    if (name === "class") { const kept = transient(live); if (kept.length) value = `${value} ${kept.join(" ")}`; }
    if (live.getAttribute(name) !== value) live.setAttribute(name, value);
  }
}
const transient = (element) => (element.getAttribute("class") || "").split(/\s+/).filter((name) => TRANSIENT_CLASS.test(name));

// A control's own value: innerHTML would have made a new control with the markup's.
function writeControl(live, next, context) {
  if (live.tagName === "SELECT") { if (live.selectedIndex !== next.selectedIndex) live.selectedIndex = next.selectedIndex; return; }
  if (live.tagName !== "INPUT" && live.tagName !== "TEXTAREA") return;
  if (live.tagName === "INPUT" && /^(?:checkbox|radio)$/i.test(next.getAttribute("type") || "")) { const on = next.hasAttribute("checked"); if (live.checked !== on) live.checked = on; return; }
  const value = live.tagName === "TEXTAREA" ? next.textContent : next.getAttribute("value") ?? "";
  if (context.typing && context.typing === live) return;
  if (live.value !== value) live.value = value;
}

function writeNode(live, next, context) {
  if (live.nodeType !== ELEMENT) { if (live.nodeValue !== next.nodeValue) live.nodeValue = next.nodeValue; return; }
  writeAttributes(live, next);
  writeChildren(live, next, context);
  writeControl(live, next, context);
}

function writeChildren(live, next, context) {
  const liveNodes = [...live.childNodes], nextNodes = [...next.childNodes];
  if (!liveNodes.length && !nextNodes.length) return;
  const pairs = pairChildren(liveNodes, nextNodes), kept = new Set(pairs.values());
  for (const node of liveNodes) if (!kept.has(node)) node.remove();
  // A child already in its place is not moved (moving an element drops its focus and its scroll position).
  let at = live.firstChild;
  for (const node of nextNodes) {
    const partner = pairs.get(node);
    if (partner) {
      if (partner === at) at = at.nextSibling; else live.insertBefore(partner, at);
      writeNode(partner, node, context);
    } else live.insertBefore(node, at);
  }
}

/** container.innerHTML = html, keeping every element that stays. */
export function setHtml(container, html, { keepTyping = false } = {}) {
  const focused = container.ownerDocument.activeElement, inside = focused && focused !== container && container.contains(focused);
  const editable = inside && (focused.tagName === "TEXTAREA" || (focused.tagName === "INPUT" && !/^(?:checkbox|radio|button|submit|range)$/i.test(focused.getAttribute("type") || "")));
  const typed = keepTyping && editable && focused.value !== (focused.tagName === "TEXTAREA" ? focused.textContent : focused.getAttribute("value") ?? "");
  writeChildren(container, parse(html, container), { typing: typed ? focused : null });
  if (inside && focused.isConnected && container.ownerDocument.activeElement !== focused) focused.focus({ preventScroll: true });
}
