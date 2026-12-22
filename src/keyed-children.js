// A container's children updated in place from their markup (the Talents tab's tree, 2026-12-21). The tree renders twice for one edit: at
// once from the state, and again when the planner worker's result arrives. A child whose markup did not change keeps its element, so the
// focused node, the hovered node's tooltip, a press under way and a running drag survive the second render; a changed one keeps its element
// too and takes the new attributes and content.
const rendered = new WeakMap(); // container → Map(key → { element, html })

function fromHtml(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content.firstElementChild;
}

function copyInto(element, next) {
  for (const name of element.getAttributeNames()) if (!next.hasAttribute(name)) element.removeAttribute(name);
  for (const name of next.getAttributeNames()) if (element.getAttribute(name) !== next.getAttribute(name)) element.setAttribute(name, next.getAttribute(name));
  if (element.innerHTML !== next.innerHTML) element.innerHTML = next.innerHTML;
}

/** Renders `parts` ([{ key, html }], one root element each, keys unique) as the container's only children, in order. */
export function renderKeyedChildren(container, parts, { create = fromHtml } = {}) {
  const before = rendered.get(container) || new Map(), after = new Map();
  for (const { key, html } of parts) {
    const old = before.get(key), kept = old && old.element.parentNode === container ? old.element : null;
    if (kept && old.html === html) { after.set(key, old); continue; }
    const next = create(html);
    if (kept && kept.tagName === next.tagName) { copyInto(kept, next); after.set(key, { element: kept, html }); }
    else after.set(key, { element: next, html });
  }
  const wanted = new Set([...after.values()].map((entry) => entry.element));
  for (const child of [...container.childNodes]) if (!wanted.has(child)) child.remove();
  // A child already in its place is not moved (moving an element drops its focus).
  let at = container.firstChild;
  for (const { element } of after.values()) {
    if (element === at) at = at.nextSibling;
    else container.insertBefore(element, at);
  }
  rendered.set(container, after);
}
