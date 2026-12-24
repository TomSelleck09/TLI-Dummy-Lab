// Static page text and the header language selector (user request 2026-11-24). index.html stays English and unchanged: at
// startup, before anything renders, captureStaticText records the page's own text nodes and title / aria-label / placeholder
// attributes; applyStaticText sets each one that has a translation to the current language (and back to English). Text that
// src/app.js renders later is not touched here: those templates call t() themselves.
import { LANGUAGES, currentLanguage, isUiString, t } from "./i18n.js";

const ATTRIBUTES = ["title", "aria-label", "placeholder"];
const SKIP_PARENTS = new Set(["SCRIPT", "STYLE", "TEXTAREA"]);
let captured = [];

const keyOf = (text) => String(text || "").replace(/\s+/g, " ").trim();

/**
 * Records the static text under `root` (the document body) that the string tables can translate: every key of the UI tables, whatever
 * the current language's own table holds or has loaded so far.
 */
export function captureStaticText(root) {
  captured = [];
  if (!root) return 0;
  const doc = root.ownerDocument || root;
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (SKIP_PARENTS.has(node.parentNode?.nodeName)) continue;
    const key = keyOf(node.nodeValue);
    if (!key || !isUiString(key)) continue;
    const [lead] = node.nodeValue.match(/^\s*/), [trail] = node.nodeValue.match(/\s*$/);
    captured.push({ node, key, lead, trail, shown: node.nodeValue });
  }
  for (const element of root.querySelectorAll(ATTRIBUTES.map((name) => `[${name}]`).join(","))) {
    for (const name of ATTRIBUTES) {
      const value = element.getAttribute(name);
      const key = keyOf(value);
      if (key && isUiString(key)) captured.push({ element, attribute: name, key, shown: value });
    }
  }
  return captured.length;
}

/** Shows the captured text in the current language. A node or attribute the app has changed since is left alone. */
export function applyStaticText() {
  for (const entry of captured) {
    const text = t(entry.key);
    if (entry.node) {
      if (entry.node.nodeValue !== entry.shown) continue;
      entry.node.nodeValue = entry.shown = `${entry.lead}${text}${entry.trail}`;
    } else {
      if (entry.element.getAttribute(entry.attribute) !== entry.shown) continue;
      entry.element.setAttribute(entry.attribute, text);
      entry.shown = text;
    }
  }
}

// Flags as small inline SVG (Windows renders no flag emoji), 18 × 12. Traditional Chinese has a plain tile with its first character; Portuguese has
// Brazil's flag, as the game's Portuguese is Brazil's. Shapes
// are filled, never stroked: the header's rule for its own icons reaches a stroked path (src/styles.css).
const FLAGS = {
  en: `<svg class="language-flag" viewBox="0 0 18 12" width="18" height="12" aria-hidden="true" focusable="false"><rect width="18" height="12" fill="#b22234"/><path d="M0 1.38h18M0 3.23h18M0 5.08h18M0 6.92h18M0 8.77h18M0 10.62h18" stroke="#fff" stroke-width=".92"/><rect width="7.6" height="6.46" fill="#3c3b6e"/><g fill="#fff"><circle cx="1.3" cy="1.2" r=".38"/><circle cx="3.1" cy="1.2" r=".38"/><circle cx="4.9" cy="1.2" r=".38"/><circle cx="6.7" cy="1.2" r=".38"/><circle cx="2.2" cy="2.5" r=".38"/><circle cx="4" cy="2.5" r=".38"/><circle cx="5.8" cy="2.5" r=".38"/><circle cx="1.3" cy="3.8" r=".38"/><circle cx="3.1" cy="3.8" r=".38"/><circle cx="4.9" cy="3.8" r=".38"/><circle cx="6.7" cy="3.8" r=".38"/><circle cx="2.2" cy="5.1" r=".38"/><circle cx="4" cy="5.1" r=".38"/><circle cx="5.8" cy="5.1" r=".38"/></g></svg>`,
  "zh-CN": `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#de2910"/><g fill="#ffde00"><path d="M5 2L5.68 4.07L7.85 4.07L6.09 5.36L6.76 7.43L5 6.15L3.24 7.43L3.91 5.36L2.15 4.07L4.32 4.07z"/><circle cx="10" cy="2" r=".9"/><circle cx="12" cy="4" r=".9"/><circle cx="12" cy="7" r=".9"/><circle cx="10" cy="9" r=".9"/></g></svg>`,
  "zh-TW": `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" rx="3" fill="#3a3226"/><text x="15" y="16" fill="#f9ca65" text-anchor="middle" font-family="'Microsoft JhengHei','PingFang TC','Noto Sans TC',sans-serif" font-size="17" font-weight="700">繁</text></svg>`,
  ja: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/></svg>`,
  ko: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#fff"/><g transform="rotate(33.7 15 10)"><circle cx="15" cy="10" r="5" fill="#cd2e3a"/><path d="M10 10a2.5 2.5 0 0 0 5 0a2.5 2.5 0 0 1 5 0a5 5 0 0 1-10 0z" fill="#0047a0"/></g><g fill="#111"><path transform="rotate(-56.3 6.2 4.2)" d="M3.7 2.3h5v.9h-5zM3.7 3.8h5v.9h-5zM3.7 5.3h5v.9h-5z"/><path transform="rotate(56.3 23.8 4.2)" d="M21.3 2.3h2.2v.9h-2.2zM24.1 2.3h2.2v.9h-2.2zM21.3 3.8h5v.9h-5zM21.3 5.3h2.2v.9h-2.2zM24.1 5.3h2.2v.9h-2.2z"/><path transform="rotate(56.3 6.2 15.8)" d="M3.7 13.9h5v.9h-5zM3.7 15.4h2.2v.9h-2.2zM6.5 15.4h2.2v.9h-2.2zM3.7 16.9h5v.9h-5z"/><path transform="rotate(-56.3 23.8 15.8)" d="M21.3 13.9h2.2v.9h-2.2zM24.1 13.9h2.2v.9h-2.2zM21.3 15.4h2.2v.9h-2.2zM24.1 15.4h2.2v.9h-2.2zM21.3 16.9h2.2v.9h-2.2zM24.1 16.9h2.2v.9h-2.2z"/></g></svg>`,
  ru: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#fff"/><rect y="6.67" width="30" height="6.67" fill="#0039a6"/><rect y="13.33" width="30" height="6.67" fill="#d52b1e"/></svg>`,
  de: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/></svg>`,
  fr: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#fff"/><rect width="10" height="20" fill="#0055a4"/><rect x="20" width="10" height="20" fill="#ef4135"/></svg>`,
  es: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/><path d="M6.5 7h5v3.2a2.5 2.5 0 0 1-5 0z" fill="#aa151b"/></svg>`,
  pt: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#009c3b"/><path d="M15 2L27.5 10L15 18L2.5 10z" fill="#ffdf00"/><circle cx="15" cy="10" r="4.4" fill="#002776"/><path d="M10.72 9a11 11 0 0 1 8.4 2.55l-.36.7a10.2 10.2 0 0 0-8.14-2.4z" fill="#fff"/></svg>`,
  th: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#a51931"/><rect y="3.33" width="30" height="13.34" fill="#f4f5f8"/><rect y="6.67" width="30" height="6.67" fill="#2d2a4a"/></svg>`,
  vi: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#da251d"/><path d="M15 4.2L16.36 8.13L20.52 8.21L17.2 10.71L18.41 14.69L15 12.3L11.59 14.69L12.8 10.71L9.48 8.21L13.64 8.13z" fill="#ffff00"/></svg>`,
  id: `<svg class="language-flag" viewBox="0 0 30 20" width="18" height="12" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#fff"/><rect width="30" height="10" fill="#ce1126"/></svg>`
};
export const languageFlag = (code) => FLAGS[code] || FLAGS.en;

/**
 * The header's language selector: a command button (current flag, short label, ▾) opening a header menu of the languages.
 * Uses the header menu wiring of src/app.js (data-header-menu); the items carry data-language.
 */
export function languageSelectorMarkup(lang = currentLanguage()) {
  const current = LANGUAGES.find((item) => item.code === lang) || LANGUAGES[0];
  const items = LANGUAGES.map((item) => {
    const checked = item.code === current.code;
    return `<button type="button" role="menuitemradio" aria-checked="${checked}" class="language-option${checked ? " current" : ""}" data-language="${item.code}" lang="${item.htmlLang}">${languageFlag(item.code)}<span class="language-option-name">${item.name}</span><b class="language-check" aria-hidden="true">${checked ? "✓" : ""}</b></button>`;
  }).join("");
  const label = t("Language");
  return `<div class="header-menu-wrap language-selector"><button class="button button-secondary command-button language-button" type="button" data-header-menu="language-menu" aria-label="${label}: ${current.name}" title="${t("Change language")}" aria-haspopup="true" aria-expanded="false" aria-controls="language-menu">${languageFlag(current.code)}<span>${current.short} ▾</span></button><div id="language-menu" class="header-menu language-menu" role="menu" aria-label="${label}" hidden>${items}</div></div>`;
}
