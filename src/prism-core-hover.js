// The Ethereal Prism: Haze base affix on its panel's core talent hover (user request 2026-12-05, 10 T Hammer of Ash line sweep §7.4).
// Haze's base affix ("Adds an additional effect to the Core Talent on the Any Advanced Talent Panel", game row 1204200106) adds its lines to the
// core of the Advanced panel that holds the prism; src/modifier-texts.js pushes them (origin "prism") only while that panel has an active core,
// under the source this module names, so the hover shows exactly the lines the calculation counts. A slate or belt copy of the core is not that
// panel's core and shows nothing.

import { t } from "./i18n.js";

/** The source src/modifier-texts.js gives a panel's Haze base-affix lines. */
export const hazeBaseSource = (panelName) => `${panelName} · Haze base affix`;

/** The planner's Haze base-affix lines for one panel (empty when the panel has no Haze, no base affix or no active core). */
export function hazeCoreLines(modifierTexts, panelName) {
  const source = hazeBaseSource(panelName);
  return (modifierTexts || []).filter((line) => line?.origin === "prism" && line.source === source);
}

const escapeHtml = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The hover section for a panel's core talent, in the talent node tooltip's prism block (.basic-talent-prism / .talent-prism-affix), or "".
 * `prism`: the panel's installed prism; `statusOf(text)` / `reasonOf(text, status)`: a line's badge and reason; `renderLine(text)`: the line's
 * markup; `badge(status, reason)`: the badge markup; `prismName`: the prism's display name.
 */
export function hazeCoreSectionHtml({ prism, panelName, modifierTexts, statusOf, reasonOf = () => "", renderLine = escapeHtml, badge, prismName = "" }) {
  if (!prism || prism.type !== "ethereal" || prism.base !== "Haze" || !prism.baseAffix) return "";
  const lines = hazeCoreLines(modifierTexts, panelName);
  if (!lines.length) return "";
  const rows = lines.map((line) => {
    const status = statusOf(line.text);
    const reason = status === "In calc" ? "" : reasonOf(line.text, status);
    return `<div class="talent-prism-affix ${status === "Inactive" ? "inactive" : "active"}"><b>${t("Base affix")}</b><p>${renderLine(line.text)} ${badge(status, reason)}</p>${reason ? `<small>${escapeHtml(reason)}</small>` : ""}</div>`;
  }).join("");
  return `<section class="basic-talent-prism"><h4>${t("Prism effects")} <span>${escapeHtml(prismName)}</span></h4>${rows}</section>`;
}
