// The stat boxes of the hero trait hovers (Burst, Berserk and src/trait-stat-boxes.js): one look, CSS .burst-* in src/styles.css. Rows of a label and its
// numbers (those that follow the build green), a bar and one closing line. Display only: a box never works a number out, it shows the calculation's.
import { t } from "./i18n.js";

const EPS = 1e-6;
export const plain = (value, digits) => String(Number(value.toFixed(digits)));
/** A number that follows the build. */
export const green = (text) => `<b class="burst-value">${text}</b>`;
export const boxRow = (label, html) => `<p class="burst-row"><span>${label}</span><span class="burst-amount">${html}</span></p>`;
export const boxBar = (percent) => `<div class="burst-bar" aria-hidden="true"><i style="width:${percent}%"></i></div>`;
export const boxLine = (html) => html ? `<p class="burst-line">${html}</p>` : "";
/** `pending`: the build changed and its numbers are not calculated yet, so they stay blank in their place. */
export const traitBox = (title, parts, { pending = false, className = "" } = {}) => `<div class="burst-section${className ? ` ${className}` : ""}${pending ? " is-pending" : ""}"><h4>${title}</h4>${parts.join("")}</div>`;

/** A share of the time: below 100% it never reads 100, above 0 never 0. */
export const shareText = (share) => share >= 1 - 1e-9 ? "100%" : share <= EPS ? "0%" : `${plain(Math.min(99.9, Math.max(0.1, share * 100)), 1)}%`;
/** That row with its bar. */
export const shareRows = (label, share) => [boxRow(label, green(shareText(share))), boxBar(plain(Math.min(1, share) * 100, 1))];
export const secondsText = (value) => t("{seconds} s", { seconds: value < 0.1 ? plain(value, 2) : plain(value, 1) });
/** A count or a rate: two decimals under 1, one under 100, whole above. */
export const amountText = (value) => plain(value, value < 1 ? 2 : value < 100 ? 1 : 0);
/** A cooldown, with its printed one before it where they differ. */
export const cooldownText = (base, now) => `${secondsText(base) === secondsText(now) ? "" : `<i class="burst-base">${secondsText(base)}</i> → `}${green(secondsText(now))}`;
/** An amount still missing, rounded up: one decimal up to 10, whole above. */
export const missingText = (value) => { const scale = value >= 10 ? 1 : 10; return plain(Math.ceil(value * scale - 1e-6) / scale, 1); };

/**
 * The smallest amount that missingText shows (0.1, 0.2, … 10, 11, 12, …) at which `holds` is true, or null when `most` is not enough either. `holds` asks the
 * calculation's own function, so the amount shown is one that works there.
 */
export function smallestShown(holds, most = 5000) {
  const at = (step) => step <= 100 ? step / 10 : step - 90;
  if (!holds(most)) return null;
  let low = 0, high = 1;
  while (at(high) < most && !holds(at(high))) { low = high; high = Math.min(most + 90, high * 2); }
  while (high - low > 1) { const middle = (low + high) >> 1; if (holds(at(middle))) high = middle; else low = middle; }
  return at(high);
}
