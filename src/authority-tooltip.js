// The "Authority Effect" section of a Nether King's Divinity's tooltip (user request 2026-12-22; display only): the Authority's name and
// text, Banishment's chosen Bonus Effect (its lines while Alt is held, a badge a line), and whether it is in effect, by src/nether-king-authority.js authorityState
// (the calculation's own rules). Pure: src/app.js passes its text, badge and coverage helpers. Tests: tests/authority-tooltip.test.js.
import { AUTHORITY_TEXTS, BANISHMENT_EFFECTS, BANISHMENT_MIN_SLATES } from "./nether-king-authority.js";
import { t } from "./i18n.js";

// The lines the readers get (BANISHMENT_EFFECTS.read) behind a shown line worded differently, by the shown line's index: its badge is theirs.
const READ_BEHIND = { Demolisher: { 0: [0], 1: [1] }, Projection: { 0: [0], 1: [1], 2: [0] }, Indomitable: { 1: [0, 1] } };
const STATUS_ORDER = ["In calc", "Provisional", "Partly modeled"];

/** The badge of one Bonus Effect line while the Bonus Effect is in force: its reader's own coverage, else (no reader) neutral. */
export function bonusEffectLineStatus(name, index, coverage) {
  const effect = BANISHMENT_EFFECTS[name], line = effect.lines[index];
  const behind = READ_BEHIND[name]?.[index]?.map((at) => effect.read[at]) || (effect.read.includes(line) ? [line] : []);
  if (!behind.length) return effect.status === "Not on dummy" || name === "Indomitable" ? "Not on dummy" : "No DPS effect";
  const statuses = behind.map((text) => coverage(text));
  return STATUS_ORDER.find((status) => statuses.includes(status)) || statuses[0];
}

/** The muted status line: in effect, or why not. */
export function authorityStatusText(state) {
  if (!state.placed) return t("Inactive: not on the board");
  if (state.brands < 3) return t("Inactive: {count} of 3 Brand slots filled", { count: state.brands });
  if (!state.withinLimit) return t("Inactive: only {limit} Nether King's Divinity takes effect", { limit: state.limit });
  if (state.authority === "Banishment" && !state.countsMet) return t("Bonus Effect needs {min} adjacent and {min} non-adjacent slates: {adjacent} / {nonAdjacent} now", { min: BANISHMENT_MIN_SLATES, adjacent: state.adjacent, nonAdjacent: state.nonAdjacent });
  return t("Active");
}

/**
 * The section's markup. `line` draws an affix line, `badge(status, title)` a coverage badge, `name` an Authority's or effect's shown name,
 * `coverage` a line's live coverage on this build.
 */
export function authoritySectionMarkup(state, { line, badge, name, coverage, escapeHtml }) {
  if (!state || !AUTHORITY_TEXTS[state.authority]) return "";
  const status = authorityStatusText(state), rows = [`<li><strong class="slate-authority-name">${name(state.authority)}</strong><span>${line(AUTHORITY_TEXTS[state.authority])}</span></li>`];
  let bonus = "";
  if (state.authority === "Banishment") {
    const effect = BANISHMENT_EFFECTS[state.effect];
    if (!effect) bonus = `<p class="slate-authority-note">${escapeHtml(t("No Bonus Effect chosen"))}</p>`;
    else {
      // Its lines sit behind "Hold Alt for details", its name a blue keyword (user request 2026-12-22), as the core talents' (src/styles.css
      // core-slate-hint / core-slate-detail; a phone's sheet shows them at once). The badge beside the name is the lines' best one.
      const read = effect.lines.map((text, index) => (!state.placed ? "Not equipped" : !state.effectActive ? "Inactive" : bonusEffectLineStatus(state.effect, index, coverage)));
      const badgeOf = (shown) => badge(shown, shown === "Not equipped" ? "" : `${shown}: ${state.effectActive ? effect.reason : status}`);
      const lines = effect.lines.map((text, index) => `<span class="slate-authority-line"><span>${line(text)}</span><span class="slate-affix-badges">${badgeOf(read[index])}</span></span>`);
      const overall = STATUS_ORDER.find((shown) => read.includes(shown)) || read[0];
      bonus = `<ul class="slate-authority-bonus${state.effectActive ? "" : " off"}"><li><strong class="slate-authority-name">${escapeHtml(t("Bonus Effect"))}: <span class="keyword-roll-name">${name(state.effect)}</span></strong><small class="core-slate-hint">${escapeHtml(t("Hold Alt for details"))}</small><span class="core-slate-detail">${lines.join("")}</span><div class="slate-affix-badges">${badgeOf(overall)}</div></li></ul>`;
    }
  }
  return `<section class="slate-authority-section"><h3>${escapeHtml(t("Authority Effect"))}</h3><ul${state.active ? "" : ' class="off"'}>${rows.join("")}</ul>${bonus}<p class="slate-authority-note">${escapeHtml(status)}</p></section>`;
}
