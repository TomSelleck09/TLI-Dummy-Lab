// Display language (user requests 2026-11-24 and 2026-12-24): English, Simplified and Traditional Chinese, Japanese, Korean,
// Russian, German, French, Spanish, Portuguese, Thai, Vietnamese and Indonesian. Display only: the calculation, the item reader, the stored state and build codes stay English and never read the
// language. Import-safe in Node: nothing here touches navigator, localStorage or document at load; src/app.js calls initLanguage
// with the browser's objects, tests pass mocks.
import { ZH_CN } from "./i18n-strings.js";

export const LANGUAGE_STORAGE_KEY = "tli-builder:language:v1";
// The selector's order. colon joins a label and its value ("Label: value"), as the language's own game text does.
export const LANGUAGES = Object.freeze([
  Object.freeze({ code: "en", short: "EN", name: "English", htmlLang: "en", colon: ": " }),
  Object.freeze({ code: "zh-CN", short: "简中", name: "简体中文", htmlLang: "zh-CN", colon: "：" }),
  Object.freeze({ code: "zh-TW", short: "繁中", name: "繁體中文", htmlLang: "zh-TW", colon: "：" }),
  Object.freeze({ code: "ja", short: "日本語", name: "日本語", htmlLang: "ja", colon: "：" }),
  Object.freeze({ code: "ko", short: "한국어", name: "한국어", htmlLang: "ko", colon: ": " }),
  Object.freeze({ code: "ru", short: "RU", name: "Русский", htmlLang: "ru", colon: ": " }),
  Object.freeze({ code: "de", short: "DE", name: "Deutsch", htmlLang: "de", colon: ": " }),
  Object.freeze({ code: "fr", short: "FR", name: "Français", htmlLang: "fr", colon: " : " }),
  Object.freeze({ code: "es", short: "ES", name: "Español", htmlLang: "es", colon: ": " }),
  Object.freeze({ code: "pt", short: "PT", name: "Português", htmlLang: "pt", colon: ": " }),
  Object.freeze({ code: "th", short: "ไทย", name: "ไทย", htmlLang: "th", colon: ": " }),
  Object.freeze({ code: "vi", short: "VI", name: "Tiếng Việt", htmlLang: "vi", colon: ": " }),
  Object.freeze({ code: "id", short: "ID", name: "Bahasa Indonesia", htmlLang: "id", colon: ": " })
]);
const entryOf = (code) => LANGUAGES.find((item) => item.code === code) || LANGUAGES[0];

// What a language loads, only while it is shown: the game's own text for game objects (about 1.2 to 2.3 MB) and, for every
// language but Simplified Chinese (whose table is also the list of the strings that can be translated), its UI strings.
const SOURCES = {
  "zh-CN": { game: () => import("./data/i18n/zh-cn.generated.js") },
  "zh-TW": { game: () => import("./data/i18n/zh-tw.generated.js"), strings: () => import("./i18n-strings-zh-tw.js").then((module) => module.ZH_TW) },
  ja: { game: () => import("./data/i18n/ja.generated.js"), strings: () => import("./i18n-strings-ja.js").then((module) => module.JA) },
  ko: { game: () => import("./data/i18n/ko.generated.js"), strings: () => import("./i18n-strings-ko.js").then((module) => module.KO) },
  ru: { game: () => import("./data/i18n/ru.generated.js"), strings: () => import("./i18n-strings-ru.js").then((module) => module.RU) },
  de: { game: () => import("./data/i18n/de.generated.js"), strings: () => import("./i18n-strings-de.js").then((module) => module.DE) },
  fr: { game: () => import("./data/i18n/fr.generated.js"), strings: () => import("./i18n-strings-fr.js").then((module) => module.FR) },
  es: { game: () => import("./data/i18n/es.generated.js"), strings: () => import("./i18n-strings-es.js").then((module) => module.ES) },
  pt: { game: () => import("./data/i18n/pt.generated.js"), strings: () => import("./i18n-strings-pt.js").then((module) => module.PT) },
  th: { game: () => import("./data/i18n/th.generated.js"), strings: () => import("./i18n-strings-th.js").then((module) => module.TH) },
  vi: { game: () => import("./data/i18n/vi.generated.js"), strings: () => import("./i18n-strings-vi.js").then((module) => module.VI) },
  id: { game: () => import("./data/i18n/id.generated.js"), strings: () => import("./i18n-strings-id.js").then((module) => module.ID) }
};
// Per language: { translate, strings, load, done }. A language's own entry is the only one its text is read from, so a table that
// arrives after another switch never shows under the wrong language; a loaded one is kept.
const loads = new Map();
const NOTHING = Object.freeze({});
const uiTable = (lang) => (lang === "zh-CN" ? ZH_CN : loads.get(lang)?.strings) || NOTHING;
const gameTranslator = () => loads.get(language)?.translate || null;

let language = "en";
let lastTranslated = "zh-CN"; // the language loadGameText() means while English is shown
let env = { storage: null, document: null };
const listeners = new Set();

/** The language code for a stored, requested or browser value ("zh-Hant-HK" → "zh-TW", "ja-JP" → "ja"); anything else null. */
export function normalizeLanguage(value) {
  const parts = String(value ?? "").trim().toLowerCase().split(/[-_]/);
  if (parts[0] === "zh") {
    const traditional = parts.includes("hant") || (!parts.includes("hans") && ["tw", "hk", "mo"].some((region) => parts.includes(region)));
    return traditional ? "zh-TW" : "zh-CN";
  }
  if (parts[0] === "in") return "id"; // Indonesian's older code, still sent by some Android browsers
  return LANGUAGES.some((item) => item.code === parts[0]) ? parts[0] : null; // "pt-BR" and "pt-PT" → "pt"
}

/** First visit: the first of navigator.languages / navigator.language the planner has, else English. */
export function detectLanguage(nav) {
  const list = [];
  try {
    if (Array.isArray(nav?.languages)) list.push(...nav.languages);
    if (nav?.language) list.push(nav.language);
  } catch { /* a navigator without these reads English */ }
  for (const item of list) { const code = normalizeLanguage(item); if (code) return code; }
  return "en";
}

function readStored(storage) {
  try { return normalizeLanguage(storage?.getItem?.(LANGUAGE_STORAGE_KEY)); } catch { return null; }
}
function writeStored(storage, value) {
  try { storage?.setItem?.(LANGUAGE_STORAGE_KEY, value); } catch { /* storage blocked: the choice lasts this page only */ }
}
function setDocumentLang(doc) {
  try { if (doc?.documentElement) doc.documentElement.lang = entryOf(language).htmlLang; } catch { /* no document */ }
}

/** Sets the language from the viewer's stored choice, else the browser languages. Returns the language. */
export function initLanguage({ navigator: nav = null, storage = null, document: doc = null } = {}) {
  env = { storage, document: doc };
  showLanguage(readStored(storage) || detectLanguage(nav));
  return language;
}

export function currentLanguage() { return language; }

/** The current language's joiner of a label and its value: ": ", "：" in Chinese and Japanese, " : " in French. */
export function labelColon() { return entryOf(language).colon; }

function showLanguage(next) {
  language = next;
  if (next !== "en") lastTranslated = next;
  shownToEnglish.clear();
  setDocumentLang(env.document);
  gameTextVersion += 1;
  if (next !== "en") loadGameText();
}
const notify = (subscribers, ...values) => { for (const listener of [...subscribers]) { try { listener(language, ...values); } catch (error) { console.error(error); } } };

/** Switches the language, remembers it for this viewer and tells the subscribers. Unknown values are ignored. */
export function setLanguage(value) {
  const next = normalizeLanguage(value);
  if (!next) return language;
  writeStored(env.storage, next);
  if (next === language) return language;
  showLanguage(next);
  notify(listeners, { arrived: false });
  return language;
}

/**
 * Subscribe to changes of the shown language: listener(language, { arrived }). arrived is false at a switch, and true when the
 * strings of the language already shown have finished loading (a language whose UI strings load with its game text shows English
 * until then), so every subscriber renders its text again. Returns the unsubscribe function.
 */
export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True when the current language has its own text for this key. */
export function hasTranslation(key, lang = language) {
  return Object.prototype.hasOwnProperty.call(uiTable(lang), key);
}

/** True for a string the planner's UI tables translate (Simplified Chinese holds every key; the others may still lack some). */
export function isUiString(key) { return hasTranslation(key, "zh-CN"); }

/**
 * A UI string in the current language. The key is the English text (the fallback when no translation exists);
 * "{name}" placeholders take params.name.
 */
export function t(key, params = null) {
  const english = String(key ?? "");
  const table = uiTable(language);
  const text = Object.prototype.hasOwnProperty.call(table, english) ? table[english] : english;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match));
}

// Composite planner labels: "Effective HP · weakest: Erosion", "Reaping: Torturer's Touch", "Thunder Slash hits". Each " · " part
// takes its own translation; a part the table lacks keeps a translated "Label: " prefix, a translated ": value" tail (a fixed
// word or a game name after the colon), or the "{name} hits" form. A part that is a game object's name (a skill, item, trait
// …) shows the game's own name (displayGameText); anything else stays English.
const SUFFIX_FORMS = [[/^(.+) hits$/, "{name} hits"], [/^(.+) \(follower\)$/, "{name} (follower)"]];
const TRIGGER_NET = "{name} (triggers {skill}; net)";
const gameName = (text) => {
  const shown = displayGameText("name", text);
  return shown !== text ? shown : null;
};
function translatePart(part) {
  if (hasTranslation(part)) return t(part);
  const named = gameName(part);
  if (named != null) return named;
  const colon = /^([^:]+): (.+)$/.exec(part);
  if (colon) {
    const head = hasTranslation(colon[1]) ? t(colon[1]) : gameName(colon[1]);
    const tail = translatePart(colon[2]);
    if (head != null || tail !== colon[2]) return `${head ?? colon[1]}${labelColon()}${tail}`;
  }
  for (const [pattern, key] of SUFFIX_FORMS) {
    const match = pattern.exec(part);
    if (match && hasTranslation(key)) return t(key, { name: displayGameText("skill", match[1]) });
  }
  // A Main Skill trigger's row ("Vendetta (triggers Crescent Slash; net)"; src/vendetta-model.js).
  const trigger = /^(.+) \(triggers (.+); net\)$/.exec(part);
  if (trigger && hasTranslation(TRIGGER_NET)) return t(TRIGGER_NET, { name: displayGameText("skill", trigger[1]), skill: displayGameText("skill", trigger[2]) });
  return part;
}

/** A " · "-joined label in the current language, part by part (English unchanged). */
export function tParts(text) {
  const value = String(text ?? "");
  if (language === "en" || !value) return value;
  return value.split(" · ").map(translatePart).join(" · ");
}

// Game object text (skill, item, talent … names and lines): the game's own table of the language (src/data/i18n/<lang>.generated.js,
// built from the client's config_multi_language) loads lazily, only while that language is shown; until it has loaded, on a miss, or
// in English the English text is shown. Display only: callers pass the English (the key every calculation, state, option value and
// data-* attribute keeps) and show the result.
let gameTextVersion = 0;       // bumps when a table loads or the language changes (cache keys)
const gameTextListeners = new Set();
let importer = null;

/**
 * Test hook: fn(lang) imports a language's generated table instead of the planner's own importer, and strings(lang), when given, its UI
 * string table (null restores the defaults). Forgets every loaded table.
 */
export function setGameTextImporter(fn, { strings = null } = {}) { importer = fn || strings ? { game: fn, strings } : null; loads.clear(); }

/** Subscribe to "the game text table of the shown language arrived" where its UI strings were there already (Simplified Chinese); the other
 *  languages load both together and call the onLanguageChange subscribers. Returns the unsubscribe function. */
export function onGameTextLoaded(listener) {
  gameTextListeners.add(listener);
  return () => gameTextListeners.delete(listener);
}

/** True once the current language's game text table is loaded. */
export function gameTextLoaded() { return Boolean(gameTranslator()); }

/** A number that changes whenever displayed game text can change (language switch, table loaded): for cache keys. */
export function displayTextVersion() { return `${language}:${gameTextVersion}`; }

/**
 * Starts loading a language's tables (once; the current language, in English the last one shown) and resolves true when its game text is
 * ready, false when that import failed (game objects then stay English; no retry). The UI strings and the game text are put in place
 * together, so the page goes from English to the language in one step. Subscribers are told only while the language is still the one shown.
 */
export function loadGameText(lang = language === "en" ? lastTranslated : language) {
  const source = SOURCES[lang];
  if (!source) return Promise.resolve(false);
  let entry = loads.get(lang);
  if (entry) return entry.load;
  entry = { translate: null, strings: null, load: null };
  loads.set(lang, entry);
  const failed = (what) => (error) => { console.error(`${entryOf(lang).name}: the ${what} could not be loaded and stay English.`, error); return null; };
  const game = Promise.resolve().then(() => (importer?.game ? importer.game(lang) : source.game())).then((module) => {
    if (typeof module?.translateGameText !== "function") throw new Error(`${lang} game text table has no translateGameText`);
    return module.translateGameText;
  }).catch(failed("game objects"));
  const strings = !source.strings ? null : Promise.resolve().then(() => (importer?.strings ? importer.strings(lang) : source.strings())).catch(failed("planner's own strings"));
  entry.load = Promise.all([game, strings]).then(([translate, table]) => {
    entry.translate = translate; entry.strings = table;
    if (translate || table) {
      gameTextVersion += 1;
      if (language === lang && loads.get(lang) === entry) {
        if (source.strings) notify(listeners, { arrived: true }); else notify(gameTextListeners);
      }
    }
    return Boolean(translate);
  });
  return entry.load;
}

/**
 * The displayed text of a game object (`kind`: skill, support, item, itemType, legendary, affix, talent, core, slate, prism,
 * pact, pactNode, kismet, hero, trait, memory, follower, tartarus, keyword, tag, ingredient). Names: the whole text or the
 * English. Lines ({ partial: true }, or displayGameLine): every clause the table knows translated, the rest left English.
 */
let englishGameText = 0;
/** Runs fn with game text shown in English (the planner search indexes both forms); returns fn's result. */
export function withEnglishGameText(fn) {
  englishGameText += 1;
  try { return fn(); } finally { englishGameText -= 1; }
}

export function displayGameText(kind, english, { partial = false } = {}) {
  const gameTranslate = gameTranslator();
  if (language === "en" || englishGameText || !gameTranslate || english == null || english === "") return english;
  try {
    const source = String(english);
    // A level-100 item's name carries " - Priceless" (the planner's suffix, no game row): the base name translates, the suffix
    // stays English.
    const priceless = /^(.+) - Priceless$/.exec(source);
    if (priceless) {
      const base = gameTranslate(kind, priceless[1], { partial });
      return base == null ? english : `${base} - Priceless`;
    }
    const text = gameTranslate(kind, source, { partial });
    if (text != null && text !== source) rememberShown(text, source);
    return text == null ? english : text;
  } catch {
    return english;
  }
}

// Shown text -> English, for the searches that match what a list shows (a translated label still finds its English words).
const shownToEnglish = new Map();
function rememberShown(shown, english) {
  if (shownToEnglish.size >= 50000) shownToEnglish.clear();
  shownToEnglish.set(shown, english);
}

/**
 * Search text for a shown label: the label plus the English of every part displayGameText translated (" · " / " — " parts
 * too). English and untranslated labels come back unchanged.
 */
export function searchableText(label) {
  const text = String(label ?? "");
  if (language === "en" || !shownToEnglish.size) return text;
  const extra = [];
  const whole = shownToEnglish.get(text.trim());
  if (whole) extra.push(whole);
  for (const part of text.split(/\s+[·—]\s+|:\s+|：/)) { const english = shownToEnglish.get(part.trim()); if (english) extra.push(english); }
  return extra.length ? `${text} ${extra.join(" ")}` : text;
}

/** A game line (modifier, affix, skill description) for display: displayGameText with { partial: true }. */
export function displayGameLine(kind, english) {
  return displayGameText(kind, english, { partial: true });
}

/**
 * A game line template with "#" for its numbers ("[Basic Affix] +# Max Life", a craft family's label): each "#" stands in as a
 * unique number for the lookup and comes back as "#" in the shown line.
 */
export function displayGameTemplate(kind, english) {
  if (language === "en" || englishGameText || !gameTranslator() || !String(english ?? "").includes("#")) return displayGameLine(kind, english);
  const marks = [];
  const source = String(english).replace(/#/g, () => { const mark = String(97531 + marks.length * 7); marks.push(mark); return mark; });
  const shown = displayGameLine(kind, source);
  if (shown === source) return english;
  let out = shown;
  for (const mark of marks) out = out.split(mark).join("#");
  return out;
}

/** Display text of a list of names joined the same way ("A, B"). */
export function displayGameNames(kind, names, joiner = ", ") {
  return (names || []).map((name) => displayGameText(kind, name)).join(joiner);
}

/**
 * Search text for a game object: the English (search always matches it) plus the displayed text when it differs, so a
 * search in the shown language matches either.
 */
export function gameSearchText(kind, english, { partial = false } = {}) {
  const shown = displayGameText(kind, english, { partial });
  return shown && shown !== english ? `${english} ${shown}` : String(english ?? "");
}
