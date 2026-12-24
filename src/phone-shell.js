// The phone layout's shell (user request 2026-12-12; research/mobile-layout-2026-12-12.md "Shell (phone)"): the header's one menu, the
// stats card's open state and where the page stands after a tab change. The markup is always in the page and src/mobile.css shows it only
// on a window of at most PHONE_MAX_WIDTH. Nothing here does a menu row's job: each row clicks the planner's own button.
import { escapeHtml } from "./html.js";

export const PHONE_MAX_WIDTH = 760;
export const PHONE_QUERY = `(max-width: ${PHONE_MAX_WIDTH}px)`;

/**
 * The menu's rows in order: the label (an English key), the button the row clicks and its own icon where that button has none. The
 * Language row holds one button per language, My reports the count of unread replies (src/my-reports-dialog.js showUnreadCount).
 */
export const PHONE_MENU = [
  { label: "Builds", target: '.header-actions [data-view="builds"]' },
  { label: "Search", target: "[data-planner-search-reopen]", icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/></svg>' },
  { label: "Import from game", target: "#import-game-log" },
  { label: "Import code", target: "#import-build" },
  { label: "Import from file", target: "#import-build-file" },
  { label: "Copy build code", target: "#export-build" },
  { label: "Copy Torch of Building code", target: "#export-tob1" },
  { label: "Backup", target: "#backup-build" },
  { label: "Language", languages: true },
  { label: "My reports", target: ".tab-row-actions [data-my-reports]", badge: '<b class="my-reports-badge" data-unread-replies hidden></b>' },
  { label: "Report bug", target: ".tab-row-actions [data-report-bug]" },
  { label: "Reset build", target: "#reset-build", danger: true },
];

const GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>';

/**
 * The menu button, its panel and the cover behind it. They use the header menus' own wiring (data-header-menu in src/app.js): one open at
 * a time, closed by a choice, a tap outside or Esc. `icon(target)` is the svg of the button a row stands for, `languages` the
 * [{ code, name, htmlLang }] of src/i18n.js and `lang` the current one.
 */
export function phoneMenuMarkup({ t = (text) => text, icon = () => "", languages = [], lang = "en", flag = () => "" } = {}) {
  const row = (item, index) => {
    const label = escapeHtml(t(item.label));
    if (item.languages) {
      const options = languages.map((entry) => `<button type="button" role="menuitemradio" aria-checked="${entry.code === lang}" data-language="${escapeHtml(entry.code)}" lang="${escapeHtml(entry.htmlLang)}">${flag(entry.code)}<span>${escapeHtml(entry.name)}</span></button>`).join("");
      return `<div class="phone-menu-row phone-menu-languages" role="group" aria-label="${label}">${GLOBE}<span>${label}</span>${options}</div>`;
    }
    return `<button type="button" role="menuitem" class="phone-menu-row${item.danger ? " danger" : ""}" data-phone-menu-row="${index}">${item.icon || icon(item.target)}<span>${label}</span>${item.badge || ""}</button>`;
  };
  const name = escapeHtml(t("Menu"));
  return `<div class="header-menu-wrap phone-menu-wrap"><button class="phone-menu-button" type="button" data-header-menu="phone-menu" aria-label="${name}" aria-haspopup="true" aria-expanded="false" aria-controls="phone-menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><i class="phone-menu-dot" data-unread-replies hidden></i></button><div id="phone-menu" class="header-menu phone-menu" role="menu" aria-label="${name}" hidden>${PHONE_MENU.map(row).join("")}</div><div class="phone-menu-cover"></div></div>`;
}

// The stats card: closed unless this viewer left it open.
export const PHONE_STATS_KEY = "tli-builder:phone-stats:v1";
export const readPhoneStatsOpen = (storage) => { try { return storage?.getItem(PHONE_STATS_KEY) === "open"; } catch { return false; } };
export const writePhoneStatsOpen = (storage, open) => { try { storage?.setItem(PHONE_STATS_KEY, open ? "open" : "closed"); } catch { /* closed again next time */ } };

/** The font size that puts text of `needs` px into `room` px (one to spare: widths are whole px), down to `min`, never above its `size`. */
export const fittedFontSize = ({ size, needs, room, min = 12 }) => (needs <= room || !room ? size : Math.max(min, Math.floor(size * (room - 1) / needs * 10) / 10));

/**
 * The stats card's figures whole, number and unit: one wider than its column ("2,036.74 Trillion" at 360 px) gets a smaller font. A figure
 * the viewer has opened to its full digits wraps instead (src/mobile.css). Outside the phone layout the sizes are the style sheet's.
 */
export function fitPhoneFigures(card, phone) {
  for (const figure of card?.querySelectorAll(".dummy-recount-value") || []) {
    if (figure.style.fontSize) figure.style.fontSize = "";
    if (!phone || !figure.clientWidth || figure.getAttribute("aria-expanded") === "true") continue;
    if (figure.scrollWidth <= figure.clientWidth) continue;
    figure.style.fontSize = `${fittedFontSize({ size: parseFloat(getComputedStyle(figure).fontSize), needs: figure.scrollWidth, room: figure.clientWidth })}px`;
  }
}

/**
 * Where the page stands after a change of tab. On a phone the header scrolls away and the tab row sticks: from further down, the new tab
 * starts right under the stuck row; with the header still showing, the page stays as it is. The Builds page has no tab row and starts at
 * its top, as every tab does on a wider window.
 */
export function tabScrollTop({ phone = false, scrollY = 0, headerHeight = 0, builds = false } = {}) {
  return phone && !builds ? Math.min(scrollY, headerHeight) : 0;
}
