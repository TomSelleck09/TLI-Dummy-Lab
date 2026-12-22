// Display-only data for the Config tab's switch rows (redesign 2026-12-17, user-approved mockup): each best-case switch
// (src/planner.js bestCaseAssumptions) carries a `category`, a `source` the UI finds a picture for, a short `effect` chip, an
// `uptime` where the producer knows one, `notOnDummy` and `providedBy`. Plain English data, never read by a calculation.

export const CONFIG_CATEGORIES = ["choice", "derived", "assumed"];
export const CONFIG_SOURCE_KINDS = ["skill", "follower", "followerSkill", "hero", "trait", "kismet", "pact", "aura", "talent", "gear", "core", "other"];

const roundTo = (value, digits = 1) => { const scale = 10 ** digits; return Math.round(value * scale) / scale; };
/** A figure for a chip or a source line: at most 2 decimals. */
export const roundForChip = (value) => roundTo(Number(value) || 0, 2);
const SHORT = [
  [/\bAttack Critical Strike Rating\b/i, "Attack crit rating"], [/\bSpell Critical Strike Rating\b/i, "Spell crit rating"],
  [/\bCritical Strike Rating\b/i, "crit rating"], [/\bCritical Strike Damage\b/i, "crit damage"],
  [/\bCritical Strike\b/i, "crit"], [/\bDamage taken\b/i, "damage taken"]
];
const MAX_CHIP = 25;

/**
 * A short effect chip from a modifier text ("+160% Attack Critical Strike Rating" → "+160% Attack crit rating"; "+27.6% additional
 * Attack Damage" → "+27.6% Attack Damage"). Returns null when the text cannot be put in 25 characters.
 */
export function effectChip(text) {
  let chip = String(text || "").trim().replace(/\.$/, "");
  if (!chip) return null;
  chip = chip.replace(/(\d+\.\d{2,})/g, (number) => String(roundTo(Number(number), 1)));
  // The approved mockup reads "+27.6% Attack Damage" for "+27.6% additional Attack Damage": the row's hover keeps the whole text.
  chip = chip.replace(/^([+-]\d+(?:\.\d+)?%) additional /i, "$1 ");
  for (const [pattern, short] of SHORT) if (chip.length > MAX_CHIP) chip = chip.replace(pattern, short);
  return chip.length <= MAX_CHIP ? chip : null;
}

/** Clamp an uptime to 0..1 (null when unknown). */
export const uptimeShare = (value) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : null;

/**
 * The display fields of one switch row: { category, source, effect?, uptime?, notOnDummy?, providedBy?, sourceText? }.
 * Unknown categories and source kinds fall back to "assumed" and "other".
 */
export function configFields({ category = "assumed", source = null, effect = null, uptime = null, notOnDummy = false, providedBy = null, sourceText = null } = {}) {
  const kind = CONFIG_SOURCE_KINDS.includes(source?.kind) ? source.kind : "other";
  const fields = { category: CONFIG_CATEGORIES.includes(category) ? category : "assumed", source: { kind, name: String(source?.name || "") } };
  if (source?.follower) fields.source.follower = String(source.follower);
  const chip = effect ? effectChip(effect) : null;
  if (chip) fields.effect = chip;
  const share = uptimeShare(uptime);
  if (share !== null) fields.uptime = roundTo(share, 4);
  if (notOnDummy) fields.notOnDummy = true;
  if (providedBy) fields.providedBy = providedBy;
  if (sourceText) fields.sourceText = String(sourceText);
  return fields;
}

/** "Hero trait: Vendetta's Sting (Lv 1)" → "Vendetta's Sting": the trait name in a hero trait line's source (src/character-stats.js heroTraitStatLines). */
export const traitNameOfSource = (source) => String(source || "").replace(/^Hero trait:\s*/, "").replace(/\s*\(Lv[^)]*\)\s*$/, "").trim();

/** A modifier line's origin to a source kind (src/modifier-texts.js origins). */
export function sourceKindOfOrigin(origin) {
  switch (origin) {
    case "kismet": return "kismet";
    case "pact": case "pacts": case "pactDestiny": return "pact";
    case "trait": return "trait";
    case "talent": case "slate": case "prism": return "talent";
    case "memory": return "hero";
    case "core": return "core";
    case "gear": case "legendary": case "vorax": return "gear";
    default: return "other";
  }
}

const interpolate = (key, params) => key.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
/** At most three names, then "and N more". A name is a string, or { name, meters } shown with its distance. `translate` is src/i18n.js t. */
export function nameList(names, { translate = interpolate, name = (text) => text } = {}) {
  const shown = names.slice(0, 3).map((item) => typeof item === "string" ? name(item) : `${name(item.name)}${item.meters > 0 ? ` (${item.meters} m)` : ""}`).join(", ");
  return names.length > 3 ? translate("{names} and {count} more", { names: shown, count: names.length - 3 }) : shown;
}
/** A row's note from { key, params, names? }: the English note, or with `translate` / `name` the shown language's (src/configuration-panel.js). */
export function noteFrom({ key, params = {}, names = null }, { translate = interpolate, name = (text) => text } = {}) {
  return translate(key, { ...params, ...(params.skill ? { skill: name(params.skill) } : {}), ...(names ? { names: nameList(names, { translate, name }) } : {}) });
}

/**
 * A line's source as a short name for a note: a core or trait by its own name ("Bladerunner core: Hare's Agility (Ethereal Prism)" → "Hare's
 * Agility", "Hero trait: Lightning Shadow (Lv 2)" → "Lightning Shadow"), a pact's kismet by the kismet's ("Swaying Bonnie · Kismet: Civet" →
 * "Civet"), anything else as it stands (an item's name, "Bladerunner · talent (6,2)").
 */
export function shortSourceName(source) {
  const text = String(source || "").replace(/\s+/g, " ").trim();
  const core = text.match(/\bcore: (.+?)(?: \([^()]*\))?$/i);
  if (core) return core[1];
  const kismet = text.match(/\bKismet: (.+)$/);
  if (kismet) return kismet[1];
  if (/^Hero trait:/.test(text)) return traitNameOfSource(text);
  return text.replace(/^(?:Hero memory|Support): /, "") || "a line";
}
