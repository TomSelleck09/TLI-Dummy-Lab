// Rehan (both loadouts): the "Berserk" section of the hero trait hover (user request 2027-01-01): how much of the fight Berserk is up, how long it lasts, how
// fast Rage fills again and what is missing for it never to end. Display only: every number is the Rage cycle's of src/rehan-traits.js (state.rage).
import { t } from "./i18n.js";
import { boxLine, boxRow, green, missingText, plain, secondsText, shareRows, traitBox } from "./trait-box.js";

const EPS = 1e-6;
const REHAN = /^rehan-/;
/** Whether a trait's (English) text is about Rage or Berserk. */
export const namesRage = (text) => /\b(?:Rage|Berserk)\b/.test(String(text ?? ""));

/**
 * What the section shows, or null: no Berserk in the build, or its uses are not measured yet. `uptime` 0–1; `net` Rage a second in Berserk; `lasts` seconds
 * (Infinity: never ends), `refill` seconds outside it (null where it never ends or never starts); `missing`: the Rage a second that would keep it up.
 */
export function berserkTooltipFacts(rage) {
  if (!rage?.enters || !rage.measured) return null;
  const starts = rage.uptime > EPS, endless = starts && rage.berserkSeconds === Infinity, ends = starts && !endless;
  return { uptime: rage.uptime, starts, endless, net: starts ? rage.netB : null, lasts: starts ? rage.berserkSeconds : null, refill: ends && Number.isFinite(rage.fillSeconds) ? rage.fillSeconds : null, missing: ends && rage.netB < 0 ? -rage.netB : null };
}

/** The section's markup; "" without one. `pending`: the build changed and its numbers are not calculated yet, so they stay blank in their place. */
export function berserkTooltipHtml(facts, { pending = false } = {}) {
  if (!facts) return "";
  const { uptime, starts, endless, net, lasts, refill, missing } = facts, rows = shareRows(t("Uptime"), uptime), row = (label, text) => rows.push(boxRow(label, green(text)));
  if (starts) row(t("Rage per second (in Berserk)"), `${net > 0.05 ? "+" : ""}${plain(net, 1)}`);
  if (starts && !endless) row(t("Berserk lasts"), secondsText(lasts));
  if (refill !== null) row(t("Rage fills again in"), secondsText(refill));
  const line = !starts ? t("No Rage is gained, so Berserk never starts.") : endless ? t("Berserk never ends.") : missing !== null ? t("{rage} more Rage per second and Berserk never ends.", { rage: green(missingText(missing)) }) : "";
  return traitBox(t("Berserk"), [...rows, boxLine(line)], { pending, className: "berserk-section" });
}

/** The section for a trait of `heroId` with the (English) `description`, from the planner the hovers read. */
export function berserkTraitSectionHtml(planner, heroId, description) {
  if (!REHAN.test(String(heroId)) || !namesRage(description)) return "";
  return berserkTooltipHtml(berserkTooltipFacts(planner?.lineEffects?.state?.rehan?.rage), { pending: Boolean(planner?.standIn) });
}
