// Sentences a model builds with values in them ("pressed every 3 s", "Requires 9 points in God of War") reach the views as finished
// English text: the planner result never holds translated text. tForm translates such a text where it is shown, by finding which of
// the given keys produced it. Display only.
import { currentLanguage, displayGameText, hasTranslation, t } from "./i18n.js";

// Placeholders that stand for a figure match only one ("{count} stacks held" is not "Best case: 3 Hymn stacks held").
const FIGURES = new Set(["count", "number", "seconds", "percent", "meters", "near", "max", "used", "budget", "cost", "left", "limit", "fired", "slot", "factor", "first", "second", "low", "high", "base", "flat", "node"]);
const compiled = new Map();
function compile(form) {
  if (!compiled.has(form)) {
    const names = [];
    const pattern = form.split(/\{(\w+)\}/).map((part, index) => (index % 2 ? (names.push(part), FIGURES.has(part) ? "([\\d.,+−-]+)" : "(.+?)") : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("");
    compiled.set(form, { names, pattern: new RegExp(`^${pattern}$`, "s") });
  }
  return compiled.get(form);
}

/** Declares the keys a tForm call reads; scripts/i18n-untranslated.mjs checks that each has an entry in the string table. */
export const textForms = (...forms) => Object.freeze(forms);

/**
 * `text` in the current language: its own table entry, else the first of `forms` ("pressed every {seconds} s") that matches it, with
 * the values put back (`shown(value, name)` may translate one, or return null: not this form). A text no form matches stays English.
 */
export function tForm(text, forms, shown = (value) => value) {
  const english = String(text ?? "");
  if (currentLanguage() === "en" || !english) return english;
  if (hasTranslation(english)) return t(english);
  for (const form of forms) {
    const { names, pattern } = compile(form);
    const match = pattern.exec(english);
    if (!match || !hasTranslation(form)) continue;
    const values = names.map((name, index) => [name, shown(match[index + 1], name)]);
    if (values.every(([, value]) => value != null)) return t(form, Object.fromEntries(values));
  }
  return english;
}

// The rule texts the view shows as they come from the models.
const TALENT_REASONS = textForms("Prism replaces this talent node", "Maximum rank reached", "Maximum {count} talent points reached", "Requires {count} points in {panel}",
  "Requires an allocated connected talent to the left", "Talent path contains a cycle", "No points allocated", "A later talent still requires {count} panel points",
  "A connected talent to the right still depends on this node");
/** Why a talent node cannot take or lose a point (src/talent-rules.js). */
export const talentReasonText = (reason) => tForm(reason, TALENT_REASONS, (value, name) => (name === "panel" ? displayGameText("talent", value) : value));

const CURSE_LIMIT = textForms("Over the curse limit ({used}/{max} slots: {names}): counted anyway");
/** The curse limit warning (src/curse-limit.js); any other message stays as it is. */
export const curseLimitText = (message) => tForm(message, CURSE_LIMIT, (value, name) => (name === "names" ? value.split(", ").map((item) => displayGameText("skill", item)).join(", ") : value));

const PACT_LIMITS = textForms("{level} assumed", "Pact Points {used}/{budget} at {level}: past the budget (outermost first)", "Pact Points {used}/{budget} at {level} — needs {cost}, {left} left",
  "{kind} limit {limit}/{max} reached ({count} installed): past the limit (outermost first)", "Micro Fate limit {used}/{max} — add an Undetermined Fate to raise it",
  "Medium Destiny limit {used}/{max} (Medium Fates, Kismets, Dual Kismets) — add an Undetermined Fate to raise it");
/** The pact page limits (src/pact-limits.js). */
export const pactLimitText = (reason) => tForm(reason, PACT_LIMITS, (value, name) => (name === "kind" ? t(value) : name === "level" ? tForm(value, ["{level} assumed"]) : value));

const REFUSALS = textForms("{name} needs an empty row below {parent} ({row})", "Remove a trait first: the path holds {count} traits", "Select {name} first", "{name} has no free row",
  "{name} belongs in support slot {slot}", "{name} cannot support {skill}", "{name} is already linked to {skill}", "Invalid support slot", "The source slot is empty",
  "A support can only be linked once to the same skill", "Duplicate onto an empty support slot", "That skill has no room for another support",
  "Kismet source is empty", "Duplicate onto an empty Kismet slot", "No Kismet selected");
const objectName = (value) => ["support", "skill", "trait"].map((kind) => displayGameText(kind, value)).find((text) => text !== value) ?? value;
/** A toast's message: a fixed one by its table entry, a refused move (src/support-slot-transfer.js, src/kismet-slot-transfer.js, src/hero-trait-tree.js) or pact limit by its form. */
export function noticeText(message) {
  const text = tForm(message, REFUSALS, objectName);
  return text === String(message ?? "") ? pactLimitText(message) : text;
}

const FATE_SLOTS = textForms("Extra Micro Fate Slot {number}", "Extra Medium Fate Slot {number}");
export const fateSlotName = (label) => tForm(label, FATE_SLOTS);

const SAVED_FLAGS = textForms("needs item level {level}", "needs {rarity} or better", "needs {what}", "not on this rarity");
/** Why a saved affix is outside what its item or memory allows now (src/affix-tier-eligibility.js). */
export const savedFlagText = (flag) => tForm(flag, SAVED_FLAGS, (value) => t(value));

/** A named follower ("Arianrhod Scion of Light"): the game has its name and its title apart, so the title goes first ("title·name"). */
export function followerNameText(displayName) {
  const english = String(displayName ?? ""), whole = displayGameText("follower", english), words = english.split(" ");
  if (whole !== english) return whole;
  for (let at = 1; at < words.length; at += 1) {
    const name = words.slice(0, at).join(" "), title = words.slice(at).join(" ");
    const nameShown = displayGameText("follower", name), titleShown = displayGameText("follower", title);
    if (nameShown !== name && titleShown !== title) return `${titleShown}·${nameShown}`;
  }
  return english;
}
