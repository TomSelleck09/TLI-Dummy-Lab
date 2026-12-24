// The Calculations and Damage path views' labels in the current language: row and stage titles, short values and the sources behind a figure
// ("Aeterna Martyr: +25% Reaping Recovery Speed", "Lich talent (4,3)", "Thunder Slash hits"). The models write them in plain English (sources
// are also keys: data-damage-source, the recount's toggles), so they are translated where they are shown. The long working sentences
// (rules, notes, assumptions of a reading) have no entry here and stay English.
import { currentLanguage, displayGameLine, displayGameText, displayTextVersion, hasTranslation, labelColon, t, tParts } from "./i18n.js";
import { followerNameText, tForm, textForms } from "./i18n-forms.js";
import { CONFIG_LABELS } from "./config-text.js";

// Most specific first.
const NAMED = textForms(
  "Steady-state {name} DPS to the Lv.85 dummy", "sustained {name} DPS to the Lv.85 dummy", "{name} hit DPS to the Lv.85 dummy", "{name} Minion damage calculation", "{name} (skill damage over time)",
  "{name} DPS to the Lv.85 dummy", "{name} mutated core downside", "{name} damage calculation", "Added flat {name} damage", "{name} damage per second", "{name} (blessing model)", "{name} damage over time",
  "{name} hit calculation", "{name} (Divine Grace)", "{name} (True Damage)", "Added {name} damage", "{name} calculation", "{name} damage path", "additional {name}", "{name} (follower)", "{name} resistance", "{name} spell hits",
  "Minion of {name}", "Strongest {name}", "{name} (Shadows)", "{name} spell hit", "{name} talent ({node})", "{name} (Minion)", "{name} support", "{name} Damage", "{name} damage", "{name} level {level}", "{name} talent",
  "Added {name}", "{name} curse", "{name} Buff", "{name} core", "{name} hits", "{name} node", "{name} Lv.{level}", "{name} hit");
const PLAIN = textForms(
  "{percent}% damage taken per stack",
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

const complete = (text) => !/[a-z]{3}/.test(text.replace(/\bLv\b/g, ""));
// A name inside a form, translated by itself; null when it stays (partly) English, so "… 12 damage" is not read as a name.
const nameText = (value) => {
  if (value.includes(": ") && !hasTranslation(value) && displayGameText("name", value) === value) return null;
  const text = partText(value);
  return text !== value && complete(text) ? text : null;
};
const formValue = (value, name) => (name === "name" ? nameText(value) : name === "skill" ? displayGameText("skill", value) : name === "level" && !/^[\d.]+$/.test(value) ? null : value);
// A Synthetic Troop Minion ("Lean Phantom") has no row of its own: its module's name without the "Module:" word.
const moduleMinion = (name) => {
  const shown = displayGameText("name", `Module: ${name}`), mark = labelColon().trim();
  return shown.startsWith("Module") || !shown.includes(mark) ? name : shown.slice(shown.indexOf(mark) + mark.length).trim();
};

function partText(part) {
  if (hasTranslation(part)) return t(part);
  const option = tForm(part, CONFIG_LABELS);
  if (option !== part) return option;
  const line = displayGameLine("affix", part);
  if (line !== part && complete(line)) return line;
  const plain = tForm(part, PLAIN, formValue);
  if (plain !== part) return plain;
  // "Precise: Thunder Focus hits" is a name in a form, not a "Precise:" label.
  const named = tForm(part, NAMED, formValue);
  if (named !== part) return named;
  const colon = part.indexOf(": "), whole = colon < 0 || displayGameText("name", part) !== part ? tParts(part) : part;
  if (whole !== part) return whole;
  for (const joiner of [" / ", " + ", " → "]) {
    const joined = part.split(joiner);
    if (joined.length > 1 && joined.some((item) => partText(item) !== item)) return joined.map(partText).join(joiner);
  }
  // The longest known name before a colon is the source ("Module: Lean Phantom: …"); the rest is its line.
  for (let at = part.lastIndexOf(": "); at > 0; at = part.lastIndexOf(": ", at - 1)) {
    const head = part.slice(0, at), tail = part.slice(at + 2), headText = partText(head), tailText = partText(tail);
    // A label before a long English sentence stays with it.
    if (tailText === tail && tail.split(" ").length > 6) continue;
    if ((headText !== head && (complete(headText) || at === colon)) || (tailText !== tail && at === colon)) return `${headText}${labelColon()}${tailText}`;
  }
  const follower = followerNameText(part);
  if (follower !== part) return follower;
  const bracket = /^(.+?) \((.+)\)$/.exec(part);
  if (bracket) {
    const head = partText(bracket[1]);
    if (head !== bracket[1]) return `${head} (${partText(bracket[2])})`;
  }
  // An Aura's value names come from its field names ("additional Cold Damage", "movement Speed").
  if (/^[a-z]+ [A-Z]/.test(part)) { const label = `${part[0].toUpperCase()}${part.slice(1)}`, shown = partText(label); if (shown !== label) return shown; }
  return line !== part ? line : /^[A-Z][\w' ]+$/.test(part) ? moduleMinion(part) : part;
}

const shownTexts = new Map(); // For one displayTextVersion.
let shownFor = "";
/** A label, source or short value of a calculation view (plain text: escape it after). */
export function calcText(text) {
  const english = String(text ?? "");
  if (currentLanguage() === "en" || !/[A-Za-z]{2}/.test(english)) return english;
  if (displayTextVersion() !== shownFor) { shownTexts.clear(); shownFor = displayTextVersion(); }
  if (!shownTexts.has(english)) {
    if (shownTexts.size > 20000) shownTexts.clear();
    shownTexts.set(english, hasTranslation(english) ? t(english) : english.split(" · ").map(partText).join(" · "));
  }
  return shownTexts.get(english);
}

/** The same, line by line (a row's title lists one source per line). */
export const calcLines = (text) => String(text ?? "").split("\n").map(calcText).join("\n");
