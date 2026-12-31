// The Calculations and Damage path views' labels in the current language: row and stage titles, short values and the sources behind a figure
// ("Aeterna Martyr: +25% Reaping Recovery Speed", "Lich talent (4,3)", "Thunder Slash hits"). The models write them in plain English (sources
// are also keys: data-damage-source, the recount's toggles), so they are translated where they are shown. The long working sentences
// (rules, notes, assumptions of a reading) have no entry here and stay English.
import { currentLanguage, displayGameText, displayTextVersion, hasTranslation, labelColon, t, tParts } from "./i18n.js";
import { followerNameText, tForm, textForms } from "./i18n-forms.js";
import { CONFIG_LABELS } from "./config-text.js";
import { sentenceText } from "./reason-text.js";

// Most specific first.
const NAMED = textForms(
  "Steady-state {name} DPS to the Lv.85 dummy", "sustained {name} DPS to the Lv.85 dummy", "{name} hit DPS to the Lv.85 dummy", "{name} Minion damage calculation", "{name} (skill damage over time)",
  "{name} DPS to the Lv.85 dummy", "{name} mutated core downside", "{name} damage calculation", "Added flat {name} damage", "{name} damage per second", "{name} (blessing model)", "{name} damage over time",
  "{name} hit calculation", "{name} (Divine Grace)", "{name} (True Damage)", "Added {name} damage", "{name} calculation", "{name} damage path", "additional {name}", "{name} (follower)", "{name} resistance", "{name} spell hits",
  "Minion of {name}", "Strongest {name}", "{name} (Shadows)", "{name} spell hit", "{name} talent ({node})", "{name} (Minion)", "{name} support", "{name} Damage", "{name} damage", "{name} level {level}", "{name} talent",
  "Added {name}", "{name} curse", "{name} Buff", "{name} core", "{name} hits", "{name} node", "{name} Lv.{level}", "{name} hit");
const PLAIN = textForms(
  "{percent}% damage taken per stack", "{seconds} s, {count} frames, {factor}/s",
  "(base + flat + gear) × (1 + increased%) × additional = {count}", "Life after sealing {count} + Energy Shield {max} + Guard Barrier {second}", "Life after sealing {count} + Energy Shield {max} + Barrier {second}",
  "{count} expected damage at the {percent}% Fire Resistance dummy", "{percent}% additional damage taken by the selected enemy", "Dummy counts as a Boss (and Elite) within {meters} m",
  "{percent}% increased, {second}% additional, ×{factor} Ceaseless Tide", "{count} DPS before the target (primary component)", "{percent}% of Max Life once, after {second}% of life dealt",
  "fixed at {count} (the lines below do not count)", "Reaps {seconds}s when dealing damage over time", "Life after sealing {count} + Energy Shield {max}", "beam and explosion damage ÷ {seconds} seconds",
  "{count} DPS at the {percent}% Fire Resistance dummy", "{percent}% additional damage for Spirit Magi", "Reaps {seconds}s when inflicting an ailment", "Lasts {seconds} s, refreshed by each use",
  "{count} before armour and resistance", "{name}; {percent}% per point, added together", "{percent}% × {count} Empower Effect × {second} uptime", "{seconds} s of beam and explosion hits",
  "After sealing {percent}% of {max} Max Life", "Adds {low} - {high} Base Ignite Damage", "Adds {low} - {high} Base Trauma Damage", "Lv.{level} value {percent}% × {count} Curse Effect",
  "Added {name} (× {percent}% effectiveness)", "Adds {low} - {high} Base Wilt Damage", "Within {seconds} s after Blur ends", "{count} stacks, {percent}% Torment Effect", "{percent}% additional {name} for Minions",
  "{percent}% damage taken × {second}% uptime", "{percent}% increased, {second}% additional", "{percent}% per channeled stack × {count}", "buff {count}: holding a Shield", "{count} additional; skill text",
  "{percent}% in town → {second}% in combat", "Reaps {seconds}s when skill use", "{count} DPS before the target", "{count} per use (provisional)", "{percent}% of the {seconds}-second total", "{seconds}-second dummy window",
  "{count} {name} damage per second", "{percent}% Focus Buff Effect", "{percent}% additional {name} taken", "({base} base + {flat} flat, {percent}%)", "{count} damage ÷ {seconds} seconds", "at least {count} enemies",
  "{count} DPS to the dummy", "{percent}% gear (per item)", "{percent}% → {second}% crit damage", "{seconds} s ÷ ×{factor} cast speed", "Bond {count} of {max} stacks", "every {count} beam uses", "{percent}% Torment Effect",
  "{percent}% of Base Damage", "{count} applications/s", "{count} per use (text)", "{seconds} s ÷ ×{factor} recovery", "{seconds}-second average", "{count} DPS (every {seconds}s)", "{count} expected base",
  "{percent}% (star bonus)", "{percent}% of successes", "{percent}% while active", "{percent}% {name} for Minions", "game keyword {count}", "{count} Affliction/s", "{count} damage in {seconds} s", "{name}; {percent}% per point",
  "{percent}% additional {name}", "{percent}% of Max Life", "{percent}% of Max Mana", "{count}★ star bonus", "{percent}% additional", "×{factor} additional", "×{factor} to maximum", "×{factor} to minimum",
  "Explosion {low}–{high}", "effective {percent}%", "{count} additional", "{percent}% crit only", "{percent}% increased", "{percent}% per point", "{percent}% × {count} uptime", "game buff {count}", "uncapped {percent}%",
  "{percent}% duration", "{percent}% uncapped", "{seconds} s recount", "{seconds}s recovery", "maximum {percent}%", "talent ({node})", "{count} per {name} hit", "{count} stacks; {name}", "{first} s and {second} s",
  "{seconds} s window", "× {count} stacks", "every {seconds} s", "first {seconds} s", "keyword {count}", "{count} Minions", "{count} casts/s", "{count} crits/s", "{percent}% chance", "{percent}% effect", "{percent}% uptime",
  "Evade {percent}%", "below {percent}%", "{count} Minion", "{count} damage", "{count} hits/s", "{count} rating", "{count} stacks", "{count} uses/s", "{seconds} s base", "Beam {low}–{high}", "Level {level}", "T{count} roll",
  "level {level}", "{count} beams", "{count} stack", "×{factor} crit", "base {count}", "flat {count}", "gear {count}", "max {percent}%", "{count} base", "{count} flat", "×{factor} max", "×{factor} min", "{count} max",
  "{name} {seconds}s");

// The parts shown as a translated source with a short English line behind it ("蜷尾哨兵：Rat Guard"): never taken into a longer text.
const partial = new Set();
// A name inside a form, translated by itself; null when it stays (partly) English, so "… 12 damage" is not read as a name.
const nameText = (value) => {
  if (value.includes(": ") && !hasTranslation(value) && displayGameText("name", value) === value) return null;
  const text = partText(value);
  return text !== value && !partial.has(value) ? text : null;
};
const formValue = (value, name) => (name === "name" ? nameText(value) : name === "skill" ? displayGameText("skill", value) : name === "level" && !/^[\d.]+$/.test(value) ? null : value);
// A Synthetic Troop Minion ("Lean Phantom") has no row of its own: its module's name without the "Module:" word.
const moduleMinion = (name) => {
  const shown = displayGameText("name", `Module: ${name}`), mark = labelColon().trim();
  return shown.startsWith("Module") || !shown.includes(mark) ? name : shown.slice(shown.indexOf(mark) + mark.length).trim();
};

// A part with nothing left in English: a figure, or a text partText translates (a list is shown translated only when all of it is).
const translates = (part) => !/[A-Za-z]{2}/.test(part) || (partText(part) !== part && !partial.has(part));
const LONGEST_LABEL = 3; // Words of an English label that may stand behind a translated source; a longer text keeps the whole in English.

const shownTexts = new Map(), shownParts = new Map(); // For one displayTextVersion.
let shownFor = "";
const LONGEST_PART = 260; // A longer one is a derivation: it stays English (and is not taken apart).
function partText(part) {
  if (!shownParts.has(part)) { shownParts.set(part, part); shownParts.set(part, translatedPart(part)); }
  return shownParts.get(part);
}
function translatedPart(part) {
  const sentence = sentenceText(part);
  if (sentence !== part || part.length > LONGEST_PART) return sentence;
  const option = tForm(part, CONFIG_LABELS);
  if (option !== part) return option;
  const plain = tForm(part, PLAIN, formValue);
  if (plain !== part) return plain;
  // "Precise: Thunder Focus hits" is a name in a form, not a "Precise:" label.
  const named = tForm(part, NAMED, formValue);
  if (named !== part) return named;
  const colon = part.indexOf(": "), whole = colon < 0 || displayGameText("name", part) !== part ? tParts(part) : part;
  if (whole !== part) return whole;
  for (const joiner of [" / ", " + ", " → "]) {
    const joined = part.split(joiner);
    if (joined.length > 1 && joined.every(translates)) return joined.map(partText).join(joiner);
  }
  // The longest known name before a colon is the source ("Module: Lean Phantom: …"); the rest is its line.
  for (let at = part.lastIndexOf(": "); at > 0; at = part.lastIndexOf(": ", at - 1)) {
    const head = part.slice(0, at), tail = part.slice(at + 2);
    if (!translates(head) || partText(head) === head) continue;
    if (!translates(tail)) { if (partial.has(tail) || tail.split(" ").length > LONGEST_LABEL) continue; partial.add(part); }
    return `${partText(head)}${labelColon()}${partText(tail)}`;
  }
  const follower = followerNameText(part);
  if (follower !== part) return follower;
  const bracket = /^(.+?) \((.+)\)$/.exec(part);
  if (bracket) {
    const head = partText(bracket[1]);
    if (head !== bracket[1] && !partial.has(bracket[1]) && translates(bracket[2])) return `${head} (${partText(bracket[2])})`;
  }
  // An Aura's value names come from its field names ("additional Cold Damage", "movement Speed", "armor").
  if (/^[a-z]+(?: [A-Z]|$)/.test(part)) { const label = `${part[0].toUpperCase()}${part.slice(1)}`, shown = partText(label); if (shown !== label) return shown; }
  return /^[A-Z][\w' ]+$/.test(part) ? moduleMinion(part) : part;
}

/** A label, source or short value of a calculation view (plain text: escape it after). */
export function calcText(text) {
  const english = String(text ?? "");
  if (currentLanguage() === "en" || !/[A-Za-z]{2}/.test(english)) return english;
  if (displayTextVersion() !== shownFor) { shownTexts.clear(); shownParts.clear(); partial.clear(); shownFor = displayTextVersion(); }
  if (!shownTexts.has(english)) {
    if (shownTexts.size > 20000) { shownTexts.clear(); shownParts.clear(); partial.clear(); }
    const sentence = sentenceText(english), cells = english.split(" · ");
    // Cells of a row stand alone, but one that is an English sentence keeps the row in English.
    const mixed = cells.length > 1 && cells.some((cell) => !translates(cell) && cell.split(" ").length > 2 * LONGEST_LABEL);
    shownTexts.set(english, sentence !== english ? sentence : mixed ? english : cells.map(partText).join(" · "));
  }
  return shownTexts.get(english);
}

/**
 * A stat's label as the talent data spells it ("Maximum energy shield", "Skill effect duration"): its own entry, else the panel's spelling of
 * it ("Max Energy Shield").
 */
export function statNameText(label) {
  const english = String(label ?? ""), text = calcText(english);
  if (text !== english) return text;
  const title = english.replace(/\b(?!and\b|on\b|at\b|of\b|by\b)[a-z]/g, (letter) => letter.toUpperCase()).replace(/^Maximum /, "Max "), shown = calcText(title);
  return shown !== title ? shown : english;
}

/** The same, line by line (a row's title lists one source per line). */
export const calcLines = (text) => String(text ?? "").split("\n").map(calcText).join("\n");
