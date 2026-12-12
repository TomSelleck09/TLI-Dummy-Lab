// The Skills tab's Energy allocator card and the Auras sub-tab's Sealed Mana / Sealed Life cards (user request 2026-12-12; CSS
// "Energy and seal bars" in src/styles.css). Display only: the figures come from the planner result; nothing here is calculated
// for damage. src/app.js renderSkills writes these views into the static markup of index.html.
import { t } from "./i18n.js";

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const share = (used, maximum) => (maximum > 0 ? used / maximum * 100 : used > 0 ? 100 : 0);
const barPercent = (percent) => Math.max(0, Math.min(100, percent));
const splitFigure = (used, maximum) => `${whole.format(used)}<small> / ${whole.format(maximum)}</small>`;

/** The build's own Max Life and Max Mana before sealing, from the stat sheet's Effective HP model (the sidebar's Max Life hover). */
export function poolMaximaOf(ehp) {
  return { mana: ehp?.pools?.mana?.value ?? 0, life: ehp?.pools?.life?.value ?? 0 };
}

/** The Energy card: "500 / 531" and "31 left", or "12 over" past the budget. */
export function energyBudgetView(used, available) {
  const over = used > available;
  return {
    over, used, available,
    percent: barPercent(share(used, available)),
    figureHtml: splitFigure(used, available),
    note: t(over ? "{n} over" : "{n} left", { n: whole.format(Math.abs(available - used)) }),
    label: `${t("Energy allocator")}: ${whole.format(used)} / ${whole.format(available)} (${t("used / available")})`
  };
}

/**
 * One sealed pool: `maximum` before sealing, the sealed and requested percent of it. From 100% requested the second note is the
 * request instead of what is left.
 */
export function sealedPoolView(name, maximum, sealedPercent, demandPercent = sealedPercent) {
  const over = demandPercent >= 100;
  const total = Math.round(maximum), sealed = Math.round(maximum * sealedPercent / 100);
  const percentText = (value) => `${oneDecimal.format(value)}%`;
  return {
    over, sealed, maximum: total,
    percent: barPercent(sealedPercent),
    figureHtml: splitFigure(sealed, total),
    notes: [t("{percent} sealed", { percent: percentText(sealedPercent) }), over ? t("{percent} requested before cap", { percent: percentText(demandPercent) }) : t("{n} usable", { n: whole.format(Math.max(0, total - sealed)) })],
    label: `${t(name)}: ${whole.format(sealed)} / ${whole.format(total)}`
  };
}

/** Marks a bar's trough as a meter. A value past the maximum is announced by the label; aria-valuenow stays inside the range. */
export function describeMeter(element, label, value, maximum) {
  element.setAttribute("role", "meter");
  element.setAttribute("aria-label", label);
  element.setAttribute("aria-valuemin", "0");
  element.setAttribute("aria-valuemax", String(maximum));
  element.setAttribute("aria-valuenow", String(Math.max(0, Math.min(value, maximum))));
  element.setAttribute("aria-valuetext", label);
}
