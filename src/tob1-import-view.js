// Markup for a Torch of Building ("TOB1:") import report in the Import code dialog (src/app.js wires it). Pure functions over the
// report of src/tob1-import.js; the same look as the "Import from game" summary (src/game-log-import-view.js classes).
import { escapeHtml } from "./html.js";
import { t } from "./i18n.js";

const SECTION_LABELS = { character: "Character", hero: "Hero traits and memories", gear: "Gear", skills: "Skills", talents: "Talents", slates: "Slates", pacts: "Pacts", follower: "Follower", config: "Config" };

/** How the objects were read: { id, text, reported } summed over every kind. */
export function tob1ResolveTotals(report) {
  return Object.values(report?.resolved || {}).reduce((sum, entry) => ({ id: sum.id + (entry.id || 0), text: sum.text + (entry.text || 0), reported: sum.reported + (entry.reported || 0) }), { id: 0, text: 0, reported: 0 });
}

export function tob1ImportSummaryMarkup(report, buildName = "") {
  const sections = Object.entries(report?.sections || {});
  const skippedOf = (value) => [...value.unresolved, ...value.missing, ...value.notes];
  const rows = sections.map(([key, value]) => `<tr><th scope="row">${escapeHtml(t(SECTION_LABELS[key] || key))}</th><td>${value.imported.length}</td><td>${skippedOf(value).length}</td></tr>`).join("");
  const list = sections.flatMap(([key, value]) => skippedOf(value).map((entry) => ({ section: t(SECTION_LABELS[key] || key), ...entry })));
  const totals = tob1ResolveTotals(report);
  const source = report?.source || {};
  const heading = buildName ? t("Imported as a new build: {name}", { name: buildName }) : t("Imported as a new build");
  const read = report?.restored
    ? t("Restored exactly from this planner's own build data in the code")
    : source.ids
    ?t("Read by game id: {id} · by name or line text: {text} · not imported: {reported}", totals)
    : t("Read by name or line text: {text} · not imported: {reported}", totals);
  const notices = (report?.notices || []).map((text) => `<p class="game-log-provisional">${escapeHtml(text)}</p>`).join("");
  // A build restored from this planner's own data (src/tob1-embedded.js) has no per-section reading to show.
  if (report?.restored) return `<p class="game-log-step">${escapeHtml(heading)}</p><p class="game-log-provisional">${escapeHtml(read)}</p>${notices}`;
  const provisional = report?.provisional?.length ? `<p class="game-log-provisional">${escapeHtml(t("Provisional"))}: ${report.provisional.map(escapeHtml).join("; ")}</p>` : "";
  return `<p class="game-log-step">${escapeHtml(heading)}</p><p class="game-log-provisional">${escapeHtml(read)}</p><table class="game-log-counts"><thead><tr><th scope="col">${escapeHtml(t("Section"))}</th><th scope="col">${escapeHtml(t("Imported"))}</th><th scope="col">${escapeHtml(t("Not imported or noted"))}</th></tr></thead><tbody>${rows}</tbody></table>${list.length ? `<details class="game-log-skipped"><summary>${escapeHtml(t("Not imported or noted ({count})", { count: list.length }))}</summary><ul>${list.map((entry) => `<li><b>${escapeHtml(entry.section)}</b> ${escapeHtml(entry.item)}${entry.reason ? `<small>${escapeHtml(entry.reason)}</small>` : ""}</li>`).join("")}</ul></details>` : ""}${notices}${provisional}`;
}
