// Whole sentences of the calculation in the current language: a badge's reason ("In calc: Fire hits (skill-hit engine); +21% additional
// damage from skill level"), a recount assumption, a hover line. The models write them in plain English and the planner result keeps
// that English; they are translated here, where they are shown. All or nothing: a text with one part no key, form or game line covers
// stays English as a whole (long derivations and the open questions do), so nothing is ever half translated.
import { currentLanguage, displayGameText, displayTextVersion, hasTranslation, labelColon, t } from "./i18n.js";
import { followerNameText, tForm, textForms } from "./i18n-forms.js";

// Most specific first. {name} is a game object, {source}, {text}, {line} and {effect} are translated by themselves, the other placeholders are figures.
const SENTENCES = textForms(
  "{name} hits (skill-hit engine)", "{name} damage over time (skill-dot engine)", "{name} Minion damage (minion engine)",
  "{percent}% additional damage from skill level", "{percent}% Aim effect", "{percent}% additional damage while active (+{max}% average)",
  "{percent}% damage", "Artificial Moon lines: Inactive. Base trait level {count} < {limit}.", "Aim uptime {percent}% ({text})",
  "duration {first} s < recast {second} s", "duration {first} s ≥ recast {second} s", "Preparation every {seconds} s",
  "keeps {skill} up all the time: a {first} s area every {second} s; without it the area would end before the next one",
  "sets {skill}'s Terrain of Malice area cadence: a {first} s area every {second} s, uptime {percent}%",
  "Terrain of Malice: its {first} s area outlasts its {second} s period, so the curse holds", "supports {skill}, whose own damage is not modeled",
  "supports {skill} ({text})", "Empower Effect of {name}'s Euphoria", "not modeled: \"{line}\"", "uptime min(1, {first} s ÷ {second} s)",
  "triggered by {skill}", "Triggered by {skill}",
  "{name} stays out while the summon is on the board; first hit at {first} s, after the {second} s summon cast", "open question {id}",
  "pool {count} ÷ ×{factor}", "Armor {percent}%", "resistance {percent}%", "Resistance {percent}%", "additional damage taken ×{factor}",
  "×{factor} → {count} (additional ×{second})", "{percent}% additional damage taken each", "{percent}% effect received", "{percent}% chance to avoid",
  "{percent}% → {second}%", "{percent}% flat",
  "Usable pool ÷ {name} mitigation (Armor, resistance, additional damage taken). Evasion, block and avoidance are not counted here.",
  "Life after sealing + Energy Shield ({count}, no Barrier) ÷ {name} resistance and damage-taken lines that are not hit-only. Armor, evasion, block and avoidance do not apply.",
  "Reduction = 2 × Armor ÷ (0.9 × 2 × Armor + 3000 + 300 × min({level}, 90)); {percent}% of it against non-Physical; cap 80%",
  "Attack / Spell Block Chance × Block Ratio (cap {percent}%; reference data: 30% base, 60% max by default, up to 80%; Block Chance up to 100%)",
  "{name}: inactive.", "{name}: active.", "{name}: {text} (best case on the {seconds} s dummy figure).",
  "{source}: \"{line}\" — active ({text}); applied as {effect}.", "{source}: \"{line}\" — active ({text}).",
  "{source}: \"{line}\" — inactive ({text}).", "the follower's cadence for this skill: cast every {seconds} s ({text})",
  "cooldown {seconds} s with its support affix \"{line}\"", "slot {slot} of the ring ({names})", "cast every {seconds} s ({text})",
  "the follower marks the dummy with {name}, but no line of the build reads the dummy's ailments (ailment types, Ignited enemies), and its own {name} damage ({count} base) is not counted",
  "the base of the follower's {name} on the dummy (with the affix's {percent}% {name} chance); its own {name} damage is not counted",
  "{percent}% additional Projectile Ailment Damage", "{percent}% additional Cooldown Recovery Speed", "Inflicts {count} additional stack of Ignite",
  "Gain {count} Tenacity Blessing stack every {seconds} second while having Barrier",
  "{percent}% Erosion Damage per stack of Wilt inflicted, up to {count} stacks", "Base {name} damage", "node {node}", "rank {count}",
  "Modeled total: {count} Intelligence", "One additional damage factor: {percent}%", "{name} penetration", "user-confirmed {id}",
  "{count} ailment types on the dummy",
  "Frostbite Rating {count} ({first} base + Max Frostbite Rating, max {second}; provisional reading of the inflicted amount)",
  "{count}/s × {percent}% → {second}% of applications", "×{factor} own skill layers",
  "{percent}% additional Critical Strike Damage taken (Mark, ×(1 + {second}% Mark Effect))",
  "{count} stacks × {percent}% = ×{factor} additional Aura Effect", "slot {slot}", "support affix {count}", "Additional Projectile Ailment Damage",
  "{count} DPS ({seconds} s)", "Intermediate · {sequence}", "Advanced · {sequence}", "{name} talent ({node})", "{name} core", "{count} uses/s",
  "{count} casts/s", "{count} hits/s", "every {seconds} s", "{percent}% uptime", "{percent}% chance", "{count} stacks", "{name} (follower)",
  "{count} Affliction/s", "{name} support"
);

const WORD = /[A-Za-z]{2}/;
// Working, not a game line: a quotation, a formula, a source file, a badge status in front.
const WORKING = /["×÷=→]| — |src\/|^(?:In calc|Provisional|Inactive|No DPS effect|Not on dummy|Not modeled|Partly modeled|Counted in stats): /;
// A figure or a level ("Lv.25"): shown as it is.
const FIGURE = /^(?:[\d.,+−×÷%★-]|\bLv\b\.? ?)*$/;
const NAMES = ["name", "skill", "support", "item", "talent"];
const LONGEST_NAME = 70, LONGEST_LINE = 220;

// A name starts with a capital or a bracket and holds no figure sign: what cannot be one is not looked up (each miss reads the whole game table).
const NAME_LIKE = /^[A-Z[][^"%;=×÷→]*$/;
function objectName(part) {
  if (hasTranslation(part)) return t(part);
  if (part.length > LONGEST_NAME || !NAME_LIKE.test(part)) return null;
  const name = NAMES.map((kind) => displayGameText(kind, part)).find((text) => text !== part) ?? followerNameText(part);
  if (name !== part) return name;
  const tier = /^(.+) (I{1,3})$/.exec(part), skill = tier && objectName(tier[1]); // "Tartarus: Tidewell III"
  return skill ? `${skill} ${tier[2]}` : null;
}
function value(part, name) {
  if (["text", "line", "effect", "source"].includes(name)) return whole(part);
  if (name === "name" || name === "skill") return objectName(part);
  if (name === "names") { const list = part.replace(/…$/, "").split(", ").map(objectName); return list.includes(null) ? null : list.join(", ") + (part.endsWith("…") ? "…" : ""); }
  if (name === "level") return /^[\d.,]+$/.test(part) ? part : null;
  if (name === "id") return /^[\w-]+$/.test(part) ? part : null;
  return part;
}

/** The parts of `text` between a joiner outside brackets and quotes. */
function split(text, joiner) {
  const items = [];
  let depth = 0, quoted = false, from = 0;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth -= 1;
    else if (char === '"') quoted = !quoted;
    else if (!depth && !quoted && text.startsWith(joiner, at)) { items.push(text.slice(from, at)); at += joiner.length - 1; from = at + 1; }
  }
  return [...items, text.slice(from)];
}
/** Where the bracket that ends `text` opens (after a space), else -1. */
function lastBracket(text) {
  if (!text.endsWith(")")) return -1;
  for (let at = text.length - 1, depth = 0; at > 0; at -= 1) {
    if (text[at] === ")") depth += 1;
    else if (text[at] === "(" && (depth -= 1) === 0) return text[at - 1] === " " ? at : -1;
  }
  return -1;
}
const JOINERS = ["; ", " · ", ", ", " → ", " + "];
const SOURCE_FILE = /^src\/[\w-]+\.js$/;

const parts = new Map(); // For one displayTextVersion.
let shownFor = "";
/** The whole text translated, or null when a part of it has no translation. */
function whole(text) {
  if (!parts.has(text)) parts.set(text, translated(text));
  return parts.get(text);
}
function translated(text) {
  if (!WORD.test(text) || FIGURE.test(text)) return text;
  if (hasTranslation(text)) return t(text);
  if (text.length <= LONGEST_LINE && !WORKING.test(text)) {
    const line = displayGameText("affix", text);
    if (line !== text) return line;
  }
  const form = tForm(text, SENTENCES, value);
  if (form !== text) return form;
  const name = objectName(text);
  if (name != null) return name;
  // "In calc: …", "Machine Army: …": a known label or name before a colon.
  for (let at = text.indexOf(": "); at > 0 && at <= LONGEST_NAME; at = text.indexOf(": ", at + 2)) {
    const head = whole(text.slice(0, at)), tail = head == null ? null : whole(text.slice(at + 2));
    if (tail != null) return `${head}${labelColon()}${tail}`;
  }
  // "+20% additional damage (5★ star bonus)"; the source file a reason names stays with the English.
  const open = lastBracket(text);
  if (open > 1) {
    const inner = split(text.slice(open + 1, -1), "; ").map((item) => split(item, ", ").filter((name) => !SOURCE_FILE.test(name)).join(", ")).filter(Boolean).join("; ");
    const head = whole(text.slice(0, open - 1)), tail = head == null ? null : inner ? whole(inner) : "";
    if (tail != null) return tail ? `${head} (${tail})` : head;
  }
  // A list translates when every item does.
  for (const joiner of JOINERS) {
    const items = split(text, joiner);
    if (items.length < 2) continue;
    const list = items.map(whole);
    return list.includes(null) ? null : list.join(joiner);
  }
  return /[^.]\.$/.test(text) ? whole(text.slice(0, -1)) : null;
}

/** `text` (one line) translated as a whole, else as it is. */
export function sentenceText(text) {
  const english = String(text ?? "");
  if (currentLanguage() === "en" || !WORD.test(english)) return english;
  if (displayTextVersion() !== shownFor || parts.size > 40000) { parts.clear(); shownFor = displayTextVersion(); }
  return whole(english) ?? english;
}

/** The same, line by line (a hover title lists one thing per line). */
export const sentenceLines = (text) => String(text ?? "").split("\n").map(sentenceText).join("\n");
