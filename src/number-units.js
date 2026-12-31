// Big-number units by display language (user requests 2026-11-24, 2026-12-24). English keeps the planner's units (Thousand / Million /
// Billion / Trillion / Quadrillion / Quintillion, or K / M / B / T / Q / Qi on the chain chips). The East Asian languages count in steps of 10^4 (Simplified
// Chinese 万 / 亿 / 万亿 as the game's own Chinese text does: 72.73 Billion → 727.3亿, 1.66 Trillion → 1.66万亿; 萬 / 億 / 兆; 만 / 억 / 조),
// Russian, German, French, Spanish, Portuguese (Brazil's), Thai, Vietnamese and Indonesian in thousands with a space (72.73 млрд, 72.73 Mrd.,
// 72.73 Md, 72.73 mil M, 72.73 bi, 72.73 พันล้าน, 72.73 tỷ, 72.73 M). Digits and separators are the same in every language.
// Display only: the value is never changed, only how it is written.
import { currentLanguage } from "./i18n.js";

// Largest first; each unit is `step` times the next.
const LOCAL_UNITS = Object.freeze({
  "zh-CN": { units: [[1e12, "万亿"], [1e8, "亿"], [1e4, "万"]], step: 1e4, gap: "" },
  "zh-TW": { units: [[1e12, "兆"], [1e8, "億"], [1e4, "萬"]], step: 1e4, gap: "" },
  ja: { units: [[1e12, "兆"], [1e8, "億"], [1e4, "万"]], step: 1e4, gap: "" },
  ko: { units: [[1e12, "조"], [1e8, "억"], [1e4, "만"]], step: 1e4, gap: "" },
  ru: { units: [[1e12, "трлн"], [1e9, "млрд"], [1e6, "млн"], [1e3, "тыс."]], step: 1e3, gap: " " },
  de: { units: [[1e12, "Bio."], [1e9, "Mrd."], [1e6, "Mio."], [1e3, "Tsd."]], step: 1e3, gap: " " },
  fr: { units: [[1e12, "Bn"], [1e9, "Md"], [1e6, "M"], [1e3, "k"]], step: 1e3, gap: " " },
  es: { units: [[1e12, "B"], [1e9, "mil M"], [1e6, "M"], [1e3, "mil"]], step: 1e3, gap: " " },
  pt: { units: [[1e12, "tri"], [1e9, "bi"], [1e6, "mi"], [1e3, "mil"]], step: 1e3, gap: " " },
  th: { units: [[1e12, "ล้านล้าน"], [1e9, "พันล้าน"], [1e6, "ล้าน"], [1e3, "พัน"]], step: 1e3, gap: " " },
  vi: { units: [[1e12, "nghìn tỷ"], [1e9, "tỷ"], [1e6, "triệu"], [1e3, "nghìn"]], step: 1e3, gap: " " },
  id: { units: [[1e12, "T"], [1e9, "M"], [1e6, "jt"], [1e3, "rb"]], step: 1e3, gap: " " }
});
const integerFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const localFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

/** True when big numbers take the display language's own units (every language but English). */
export const usesLocalUnits = (lang = currentLanguage()) => Object.prototype.hasOwnProperty.call(LOCAL_UNITS, lang);

/**
 * A big number in the language's units, up to 2 decimals with trailing zeros dropped (72,730,000,000 → "727.3亿", "72.73 млрд"); below
 * the smallest unit the rounded integer. A value that rounds up to a whole next unit takes it (99,999,999 → "1亿"); past the largest unit
 * the mantissa grows (3.2e15 → "3,200万亿").
 */
export function formatLocalShort(value, lang = currentLanguage()) {
  if (!Number.isFinite(value)) return "—";
  const { units, step, gap } = LOCAL_UNITS[lang] || LOCAL_UNITS["zh-CN"];
  const index = units.findIndex(([size]) => Math.abs(value) >= size);
  if (index < 0) {
    const rounded = Math.round(value);
    return Math.abs(rounded) >= step ? formatLocalShort(Math.sign(value) * step, lang) : integerFormat.format(rounded);
  }
  const [size, unit] = units[index];
  const mantissa = Math.sign(value) * Math.round(Math.abs(value / size) * 100) / 100;
  if (Math.abs(mantissa) >= step && index > 0) return `${localFormat.format(mantissa / step)}${gap}${units[index - 1][1]}`;
  return `${localFormat.format(mantissa)}${gap}${unit}`;
}

/** The unit word alone for a value ("" below the smallest unit): 14,913,986,413,374 → "万亿", "трлн". */
export function localMagnitude(value, lang = currentLanguage()) {
  if (!Number.isFinite(value)) return "";
  const entry = (LOCAL_UNITS[lang] || LOCAL_UNITS["zh-CN"]).units.find(([size]) => Math.abs(value) >= size);
  return entry ? entry[1] : "";
}

// The unit words a language's figures end in: English's and its own ("M" is a million in French and a thousand million in Indonesian, and
// the English axis labels' letters are no unit words). Longest first, so "mil M" and "ล้านล้าน" are not read as "M" and "ล้าน".
const spacedPatterns = new Map();
function spacedPattern(lang) {
  if (!spacedPatterns.has(lang)) {
    const own = LOCAL_UNITS[lang]?.gap ? LOCAL_UNITS[lang].units.map(([, unit]) => unit) : [];
    const words = ["Thousand", "Million", "Billion", "Trillion", "Quadrillion", "Quintillion", ...own].sort((a, b) => b.length - a.length);
    spacedPatterns.set(lang, new RegExp(`^(.*\\d) (${words.map((unit) => unit.replace(/\./g, "\\.")).join("|")})$`));
  }
  return spacedPatterns.get(lang);
}

/** Splits a short figure of the language (or English) into number and trailing unit word ("21.84 Trillion", "727.3亿", "72.73 млрд"), or null. */
export function splitUnitWord(short, lang = currentLanguage()) {
  const text = String(short ?? "");
  const spaced = spacedPattern(lang).exec(text);
  if (spaced) return { number: spaced[1], unit: spaced[2], gap: " " };
  const joined = /^(.*?\d)(万亿|[亿万億萬兆조억만])$/.exec(text);
  return joined ? { number: joined[1], unit: joined[2], gap: "" } : null;
}
