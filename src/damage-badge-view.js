// The markup of the damage changes (src/damage-badges.js; 2026-12-27): the badge and the few controls around it. Strings and small writes into elements
// app.js hands in; no planner, no requests.
import { formatDamageChange } from "./damage-change.js";
import { formatShortNumber } from "./dummy-recount-panel.js";
import { escapeHtml } from "./html.js";
import { t } from "./i18n.js";

/**
 * What a badge shows: { kind, text, label, title }. `change`: a fraction, null (cannot be told), undefined (still calculated). `onItem`: the affix is on the
 * item already, `selected`: on the memory or slate. `unread`: no calculation reads the line, so its 0 says nothing. `error`: it could not be calculated, or why.
 */
export function damageBadge({ change, onItem = false, selected = false, unread = false, error = false } = {}) {
  if (onItem || selected) { const text = t(selected ? "Selected" : "On item"); return { kind: "on-item", text, label: text, title: "" }; }
  if (error || change === null) { const label = typeof error === "string" ? error : t(error ? "The change could not be calculated" : "No damage to compare with"); return { kind: "unknown", text: "?", label, title: label }; }
  if (change === undefined) return { kind: "waiting", text: "…", label: t("Calculating the change in Sustained damage"), title: "" };
  const { text, direction } = formatDamageChange(change);
  if (direction === "none" && unread) { const label = t("The planner doesn't calculate this line yet"); return { kind: "unknown", text: "?", label, title: label }; }
  if (direction === "none") return { kind: "same", text, label: t("No change in Sustained damage"), title: "" };
  return direction === "up" ? { kind: "up", text: `▲ ${text}`, label: t("{change} more Sustained damage", { change: text }), title: "" } : { kind: "down", text: `▼ ${text}`, label: t("{change} less Sustained damage", { change: text }), title: "" };
}
/** The badge element; `attributes` is raw attribute text (a data-* key to find it by). */
export function damageBadgeMarkup(badge, attributes = "") {
  return `<span class="damage-change ${badge.kind}" role="img" aria-label="${escapeHtml(badge.label)}"${badge.title ? ` title="${escapeHtml(badge.title)}"` : ""}${attributes ? ` ${attributes}` : ""}>${escapeHtml(badge.text)}</span>`;
}
/** Writes a badge into `holder` (an element kept for it); null empties it. The element stays while there is one. */
export function writeDamageBadge(holder, badge) {
  if (!holder) return;
  const element = holder.firstElementChild;
  if (!badge) { if (element) holder.replaceChildren(); return; }
  if (!element) { holder.innerHTML = damageBadgeMarkup(badge); return; }
  if (element.textContent !== badge.text) element.textContent = badge.text;
  const name = `damage-change ${badge.kind}`;
  if (element.className !== name) element.className = name;
  if (element.getAttribute("aria-label") !== badge.label) element.setAttribute("aria-label", badge.label);
  if (badge.title) element.setAttribute("title", badge.title); else if (element.hasAttribute("title")) element.removeAttribute("title");
}

const UNIT_LETTERS = { Thousand: "K", Million: "M", Billion: "B", Trillion: "T", Quadrillion: "Q", Quintillion: "Qi" };
/** A Sustained figure as the sidebar writes it, the English unit as its letter ("61.92 B"). */
export const shortDamage = (value) => formatShortNumber(value).replace(/ (Thousand|Million|Billion|Trillion|Quadrillion|Quintillion)$/, (_, word) => ` ${UNIT_LETTERS[word]}`);
/** "61.92 B → 52.88 B" */
export const damageStep = (before, after) => before === undefined ? "…" : `${shortDamage(before)} → ${after === undefined ? "…" : shortDamage(after)}`;

/** The crafting dialogs' on / off button, in their header beside Craft cost and with its look (src/craft-cost-panel.css). */
export const damageToggleMarkup = (on) => `<button type="button" class="craft-cost-toggle damage-toggle" data-damage-toggle aria-pressed="${Boolean(on)}" title="${escapeHtml(t("Shows how much each affix and item changes your build's Sustained damage"))}">${escapeHtml(t("Damage change"))}</button>`;
/** The sort buttons above a list. */
export const damageSortMarkup = (sort) => `<span>${escapeHtml(t("Sort"))}</span>${[["damage", "Damage"], ["game", "Game order"]].map(([key, label]) => `<button type="button" data-damage-sort="${key}" aria-pressed="${key === sort}">${escapeHtml(t(label))}</button>`).join("")}`;
/** "Compared with your Weapon 1 ▼ 14.6% 61.92 B → 52.88 B" in a dialog's footer; slotLabel "" for an empty slot, `text` for other words. */
export const damageCompareMarkup = ({ slotLabel = "", text = "", badge, before, after }) => `<span>${escapeHtml(text || (slotLabel ? t("Compared with your {slot}", { slot: slotLabel }) : t("Compared with an empty slot")))}</span>${damageBadgeMarkup(badge)}${badge.kind === "unknown" && after === undefined ? "" : `<small>${escapeHtml(damageStep(before, after))}</small>`}`;
/** The end of an item's hover text. rows: [{ label, wornName, badge, before, after }], one per slot it fits; `wornName`: the item it would replace, "" for none. */
export function damageTooltipMarkup(rows) {
  const name = rows.length === 1 ? rows[0].wornName : "";
  return `<h4>${escapeHtml(name ? t("If you equip it instead of {name}", { name }) : t("If you equip it"))}</h4>${rows.map(({ label, badge, before, after }) => `<p><span>${escapeHtml(rows.length > 1 ? label : t("Sustained"))}</span><b>${escapeHtml(damageStep(before, after))}</b>${damageBadgeMarkup(badge)}</p>`).join("")}`;
}

/** The line in a placed slate's hover text: what the board has over the board without it. */
export const slateAddsMarkup = (badge) => `<p><span>${escapeHtml(t("This slate adds"))}</span>${damageBadgeMarkup(badge)}</p>`;

/** The same for a slate that is not on the board, counted on its own (src/damage-change.js withSlateOnItsOwn). */
export const slateOwnMarkup = ({ badge, before, after }) => `<p><span>${escapeHtml(t("This slate on its own"))}</span><b>${escapeHtml(damageStep(before, after))}</b>${damageBadgeMarkup(badge)}</p>`;
/** A copy slate off the board: nothing to count. */
export const slatePlaceNoteMarkup = () => `<p><span>${escapeHtml(t("Its damage depends on where you place it."))}</span></p>`;

/** The hover text of a hero trait or a talent. rows: [{ label, badge, before, after, gives }]; `gives`: what it is worth as it is, said without the figures, as a slate's.
 * While the new figure is on its way its place is kept, so the hover text does not grow when it comes. */
export const hoverChangeMarkup = (rows) => rows.map(({ label, badge, before, after, gives }) => {
  const step = before !== undefined && after === undefined && badge.kind === "waiting" ? `${escapeHtml(shortDamage(before))} → <i class="damage-wait">${escapeHtml(shortDamage(before))}</i>` : escapeHtml(damageStep(before, after));
  return `<p><span>${escapeHtml(t(label))}</span>${gives ? "" : `<b>${step}</b>`}${damageBadgeMarkup(badge)}</p>`;
}).join("");

/** Puts the elements of `list` that carry `attribute` and one of `ids` in that order, where they stand (a heading before them or a section after them stays). The focus and the scroll position stay. */
export function arrangeRows(list, attribute, ids) {
  const rows = [...list.querySelectorAll(`[${attribute}]`)], byId = new Map(rows.map((row) => [row.getAttribute(attribute), row]));
  const wanted = ids.map((id) => byId.get(id)).filter(Boolean);
  const among = new Set(wanted), standing = rows.filter((row) => among.has(row));
  if (wanted.every((row, index) => row === standing[index])) return false;
  const focused = list.ownerDocument.activeElement, held = list.contains(focused) ? focused : null, scrolled = list.scrollTop;
  const last = standing.at(-1), after = last.nextElementSibling; // (not one of them)
  if (after) after.before(...wanted); else (last.parentElement || list).append(...wanted);
  if (held && list.ownerDocument.activeElement !== held) held.focus({ preventScroll: true });
  list.scrollTop = scrolled;
  return true;
}
/** Whether an element shows within its scroller (and the window). */
export function onScreen(element, scroller = null) {
  const box = element.getBoundingClientRect(), view = element.ownerDocument.defaultView, frame = scroller?.getBoundingClientRect();
  return box.height > 0 && box.bottom > Math.max(0, frame?.top ?? 0) && box.top < Math.min(view.innerHeight, frame?.bottom ?? Infinity);
}
