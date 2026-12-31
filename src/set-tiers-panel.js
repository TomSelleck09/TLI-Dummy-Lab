// The "Set tiers" panel of the Gear tab (user-approved 2026-12-31; src/set-craft-tiers.js has the rules): pick T0, T1 or T2 for the equipped crafted items,
// see the Sustained each would give, set it. On a wide window it lies over the inventory (a dialog that is not modal), on a phone it fills the screen.
//
// The figures are calculated in the background only while the panel is open, by a client of its own (src/damage-change-client.js), with every choice compared
// again (`choices` null): a card's figure is the one the sidebar shows once the tiers are set. Nothing calculates on the main thread.
import { buildAtTier, CRAFT_TIERS } from "./set-craft-tiers.js";
import { formatDamageChange, relativeChange } from "./damage-change.js";
import { formatShortNumber } from "./dummy-recount-panel.js";
import { escapeHtml } from "./html.js";
import { t } from "./i18n.js";

const WAIT = 250; // after a tick or another roll choice
const ROLLS = [["same", "Same place in range"], ["best", "Highest"]];

/** The words under an item's name: why a line stays, and its new item level. */
export function setTierNotes(notes) {
  return notes.map(({ kind, count, tier, from, to }) => {
    if (kind === "graft") return t(count === 1 ? "The grafted line stays" : "The grafted lines stay");
    if (kind === "corroded") return t("The corroded {tier} stays", { tier: `T${tier}` });
    if (kind === "level") return t("Item level {from} → {to}", { from, to });
    if (kind === "noTier") return count === 1 ? t("1 affix has no {tier}", { tier: `T${tier}` }) : t("{count} affixes have no {tier}", { count, tier: `T${tier}` });
    return count === 1 ? t("1 affix can't be read and stays") : t("{count} affixes can't be read and stay", { count });
  }).join(" · ");
}
const chip = (tier) => {
  const graft = tier.startsWith("L"), kind = tier === "0" ? "t0" : tier === "0+" || /^LC/.test(tier) ? "corroded" : graft ? "graft" : "";
  return `<i class="set-tier-chip${kind ? ` ${kind}` : ""}">${graft ? "L" : tier ? `T${escapeHtml(tier)}` : "–"}</i>`;
};
const chips = (tiers) => `<span class="set-tier-chips">${tiers.map(chip).join("")}</span>`;

/** One choice card. `value`: a figure, null (none) or undefined (on its way); `now` likewise. */
export function setTierCard({ tier, on, value, now, error = false }) {
  const { text, direction } = value === undefined || now === undefined ? { text: "", direction: "none" } : formatDamageChange(relativeChange(now, value));
  const waiting = value === undefined && !error, figure = error ? "?" : waiting ? "…" : formatShortNumber(value ?? NaN);
  const change = text && `${direction === "up" ? "+" : direction === "down" ? "−" : ""}${text}`;
  return `<button type="button" class="set-tier-card${on ? " on" : ""}" data-set-tier="${tier}" aria-pressed="${on}"><strong>${escapeHtml(t("All {tier}", { tier: `T${tier}` }))}</strong><b${waiting ? ' class="waiting"' : ""}${error ? ` title="${escapeHtml(t("The change could not be calculated"))}"` : ""}>${escapeHtml(figure)}</b><span class="${direction}">${escapeHtml(change) || "&nbsp;"}</span></button>`;
}

/**
 * @param {object} options
 * @param {HTMLDialogElement} options.dialog
 * @param {HTMLButtonElement} options.button opens and closes it
 * @param {() => object} options.state the live build state (not edited here)
 * @param {() => number|null|undefined} options.now the build's Sustained; undefined while it is calculated, null where there is none
 * @param {() => object|null} options.createClient createDamageChangeClient(), made at the first figure; null for no figures
 * @param {(state: object, info: { tier: string, count: number }) => void} options.apply writes the state "Set to T0" gives
 * @param {() => boolean} options.phone the phone layout
 * @param {(item: object) => string} options.icon
 * @param {(item: object) => string} options.itemName
 */
export function createSetTiersPanel({ dialog, button, state, now, createClient, apply, phone, icon, itemName }) {
  const doc = dialog.ownerDocument, body = dialog.querySelector("[data-set-tiers-body]"), confirm = dialog.querySelector("[data-confirm-set-tiers]");
  let tier = CRAFT_TIERS[0], rolls = ROLLS[0][0], skip = new Set(), client = null, handle = null, timer = null, plans = {}, figures = {};

  const stop = () => { clearTimeout(timer); timer = null; handle?.cancel(); handle = null; };
  function draw() {
    const { rows, changed } = plans[tier], before = now(), focused = doc.activeElement?.closest?.("[data-set-tiers-body]") === body ? doc.activeElement.getAttributeNames().filter((name) => name.startsWith("data-set-")).map((name) => `[${name}="${doc.activeElement.getAttribute(name)}"]`)[0] : null;
    const scrolled = body.querySelector(".set-tier-rows")?.scrollTop || 0;
    body.innerHTML = rows.length ? `<div class="set-tier-cards" role="group" aria-labelledby="set-tiers-title">${CRAFT_TIERS.map((id) => setTierCard({ tier: id, on: id === tier, now: before, ...figures[id] })).join("")}</div>
      <div class="set-tier-rolls"><span id="set-tier-rolls-label">${escapeHtml(t("Rolls"))}</span><span class="set-tier-roll-choices" role="group" aria-labelledby="set-tier-rolls-label">${ROLLS.map(([id, label]) => `<button type="button" data-set-rolls="${id}" aria-pressed="${id === rolls}">${escapeHtml(t(label))}</button>`).join("")}</span><em>${before === null ? "" : escapeHtml(t("Now {damage}", { damage: before === undefined ? "…" : formatShortNumber(before) }))}</em></div>
      <div class="set-tier-rows">${rows.map(({ slot, item, on, before: from, after, notes }) => { const note = on ? setTierNotes(notes) : ""; return `<div class="set-tier-row${on ? "" : " off"}"><label><input type="checkbox" data-set-slot="${slot}"${on ? " checked" : ""}><img src="${escapeHtml(icon(item))}" alt=""><span>${escapeHtml(itemName(item))}${note ? `<small>${escapeHtml(note)}</small>` : ""}</span></label><div class="set-tier-change">${chips(from)}<span class="set-tier-arrow" aria-hidden="true">→</span>${chips(after)}</div></div>`; }).join("")}</div>` : `<p class="set-tier-none">${escapeHtml(t("No crafted items are equipped."))}</p>`;
    const list = body.querySelector(".set-tier-rows"); if (list) list.scrollTop = scrolled;
    if (focused) body.querySelector(focused)?.focus({ preventScroll: true });
    confirm.textContent = t("Set to {tier}", { tier: `T${tier}` });
    confirm.disabled = !changed;
    confirm.hidden = !rows.length;
  }
  // The figures not known yet are asked for, the picked card's first. Without the build's own figure (it is being calculated) nothing is.
  function calculate(live, delay) {
    stop();
    const before = now();
    figures = {};
    if (before === undefined) return;
    if (before !== null) client ||= createClient();
    const jobs = [tier, ...CRAFT_TIERS.filter((id) => id !== tier)].flatMap((id) => {
      const { state: next, changed } = plans[id], known = !changed ? { sustained: before } : before === null || !client?.available ? { sustained: null } : client.peek(next);
      figures[id] = known ? { value: known.sustained } : {};
      return known ? [] : [{ key: id, state: next }];
    });
    if (jobs.length) timer = setTimeout(() => {
      timer = null;
      const unknown = () => { for (const { key } of jobs) if (figures[key].value === undefined && !figures[key].error) figures[key] = { error: true }; draw(); };
      handle = client.request(jobs, { base: live,
        onResult: ({ key, sustained, error }) => { figures[key] = error ? { error: true } : { value: sustained }; draw(); },
        onDone: ({ failed } = {}) => { handle = null; if (failed) unknown(); } });
    }, delay);
  }
  function refresh({ delay = 0 } = {}) {
    if (!dialog.open) return;
    if (!dialog.getClientRects().length) { close(); return; } // another tab is open: no figures in the background
    const live = state();
    plans = Object.fromEntries(CRAFT_TIERS.map((id) => [id, buildAtTier(live, { tier: id, rolls, skip })]));
    calculate(live, delay);
    draw();
  }
  function open() {
    if (dialog.open) return;
    tier = CRAFT_TIERS[0]; rolls = ROLLS[0][0]; skip = new Set();
    if (phone()) dialog.showModal(); else dialog.show();
    button.setAttribute("aria-expanded", "true");
    refresh();
    if (!phone()) (body.querySelector("[data-set-tier]") || dialog.querySelector("[data-close-set-tiers]:not([aria-label])")).focus({ preventScroll: true });
  }
  const close = () => { if (dialog.open) dialog.close(); };

  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => (dialog.open ? close() : open()));
  dialog.addEventListener("close", () => { stop(); button.setAttribute("aria-expanded", "false"); button.focus({ preventScroll: true }); });
  dialog.addEventListener("click", (event) => {
    const card = event.target.closest("[data-set-tier]"), roll = event.target.closest("[data-set-rolls]");
    if (event.target.closest("[data-close-set-tiers]")) { close(); return; }
    if (card) { tier = card.dataset.setTier; draw(); return; }
    if (roll && roll.dataset.setRolls !== rolls) { rolls = roll.dataset.setRolls; refresh({ delay: WAIT }); return; }
    if (!event.target.closest("[data-confirm-set-tiers]")) return;
    const { state: next, changed } = buildAtTier(state(), { tier, rolls, skip }), info = { tier, count: changed };
    close();
    if (changed) apply(next, info);
  });
  dialog.addEventListener("change", (event) => {
    const { setSlot } = event.target.dataset;
    if (!setSlot) return;
    if (event.target.checked) skip.delete(setSlot); else skip.add(setSlot);
    refresh({ delay: WAIT });
  });
  // Esc closes a dialog of its own accord only while it is modal.
  doc.addEventListener("keydown", (event) => { if (event.key === "Escape" && dialog.open && !event.defaultPrevented && !doc.querySelector("dialog:modal")) { event.preventDefault(); close(); } });

  return { /** The gear, the build or its figure is another one: call it after the Gear tab was drawn. */ refresh, close, get open() { return dialog.open; } };
}
