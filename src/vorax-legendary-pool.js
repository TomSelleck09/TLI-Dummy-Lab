// The Legendary affixes a Vorax limb can take by Grafting (the Vorax crafter's "L" slot toggle and the game-log import).
//
// Game manual (system_help 45, "Graft"): "Use Core Organs and Sutures to add Legendary affixes to Vorax Gear … affix options
// will be provided based on the number of affixes on the corresponding Legendary gear … The Legendary affixes of a Vorax Gear
// must come from the same Legendary gear." An organ grafts "affixes related to [<Legendary>]" (item_base|description2 of each
// "Organ: <Legendary>" item), i.e. the lines of that legendary's config_item_gold slots, and a slot that rolls one of several
// groups offers each of them: the user's in-game Lv.89 Vorax Limb: Neck (2026-11-09) holds "Law of Greed: +72% damage per stack
// of Max Spell Burst, up to +320%" and "Law of Greed: +47% Projectile Speed per stack of Max Spell Burst, up to +200%", two
// groups (5152843, 5152845) of Law of Greed's one rolled slot (config_modifier 51528431 / 51528451, the normal tier).
//
// Corroded forms (2026-12-14, replacing "a Vorax item cannot be corroded", a misreading of Func_S13_Equip_Forge_IllegalTips1, which says
// "Grafting cannot be performed on a Corroded Gear": the graft comes first, the corrosion last). The game manual (2002040127): "Vorax
// Corrosion can be performed on Vorax Gear", and its outcomes raise 1 or 2 random affixes, all pre-fixes or all suffixes by 1–2 tiers.
// The user's in-game Lv.89 Vorax Limb: Legs shows a grafted line raised too: Wriggling Tango's "Every 10 s …" with Lv. 34 and Lv. 26,
// in the legendary's corroded range (20–35), past the normal (15–25). So a line whose corroded form differs carries it as a second
// tier, "LC", after "L": the rolled slot's own game row where the slot rolls (its option's corrodedTemplate), else the legendary's
// corroded line. Royal Cycle's three per-stat lines corrode to one of two stats (two game rows of one normal text): "LC" and "LC2".
//
// The donor lists (src/data/gear/vorax-crafting-ss13.generated.js) are reference data's Vorax pages, which print a rolled slot's first
// roll only and a "<Random …>" placeholder as text, so the crafter offered one roll of each such slot. Each slot now offers the
// rolls the legendary crafter offers (src/legendary-placeholder-pools.js: the game's rolled slots of config_item_gold, chunk 12,
// and the placeholder pools), the normal template of each. Ids: a line already offered keeps `${donor.id}-mod-${index}`, so
// saved items stay valid; another roll of the same slot is `${donor.id}-mod-${index}-${option.id}`.
import { voraxCraftingSs13 } from "./data/gear/vorax-crafting-ss13.generated.js";
import { legendaryGearSs13 } from "./data/gear/legendary-gear-ss13.generated.js";
import { placeholderPool } from "./legendary-placeholder-pools.js";
import { folkloreRingOptions } from "./legendary-ring-options.js";
import { corrodedLinesFor } from "./legendary-corroded-lines.js";
import { normalizePercentageText } from "./percentage-text.js";

const RANGE = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g;
const shape = (text) => String(text || "").replace(/&#0?39;/g, "'").replace(/\s+%/g, "%").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim().toLowerCase().replace(RANGE, "#").replace(/-?\d+(?:\.\d+)?/g, "#");
const isPlaceholder = (text) => /^<[^>]+>$/.test(String(text || "").trim());

/** The crafter's "+#" label of a template (numbers and ranges blanked), as the craft families show. */
export function voraxModifierLabel(template) {
  return String(template).replace(/\((-?\d+(?:\.\d+)?)\s*–\s*(-?\d+(?:\.\d+)?)\)/g, (_, minimum, maximum) => Number(minimum) < 0 && Number(maximum) < 0 ? "-#" : "#").replace(/(-?)\d+(?:\.\d+)?/g, "$1#");
}

const sameText = (text) => normalizePercentageText(text).replace(/&#0?39;/g, "'").replace(/\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g, "($1–$2)").replace(/\s+/g, "").toLowerCase();
const legendariesByName = new Map();
for (const entry of legendaryGearSs13) legendariesByName.set(entry.name.toLowerCase(), [...(legendariesByName.get(entry.name.toLowerCase()) || []), entry]);
/** A donor's catalog legendary: the entry of its name with its lines (the three Unholy Prayer rings share one name), else the name's last. */
export function voraxDonorEntry(donor) {
  const entries = legendariesByName.get(String(donor?.name || "").toLowerCase()) || [];
  return entries.find((entry) => (donor.modifiers || []).every((line, index) => sameText(line) === sameText(entry.modifiers[index]))) || entries.at(-1) || null;
}
/** A graft line's tiers: "L" its normal form, then "LC", "LC2" … each corroded form whose text differs from it (a "<Random …>" text has none). */
function graftTiers(donor, template, corrodedForms) {
  const level = donor.level || 1, seen = new Set([sameText(template)]), forms = [];
  for (const text of corrodedForms) {
    if (!text || isPlaceholder(text) || seen.has(sameText(text))) continue;
    seen.add(sameText(text)); forms.push(normalizePercentageText(text));
  }
  return [{ tier: "L", level, template }, ...forms.map((text, index) => ({ tier: index ? `LC${index + 1}` : "LC", level, template: text }))];
}
const family = (donor, id, template, corrodedForms, extra = {}) => ({ id, label: `[${donor.name}] ${voraxModifierLabel(template)}`, library: "Legendary", donor: donor.name, tiers: graftTiers(donor, template, corrodedForms), ...extra });

/** Every graftable donor line of one donor: its catalog lines, and each other roll of a rolled or placeholder slot. */
export function voraxDonorFamilies(donor) {
  const legendary = voraxDonorEntry(donor), corrodedLines = corrodedLinesFor(legendary);
  return (donor?.modifiers || []).flatMap((template, index) => {
    const pool = legendary ? placeholderPool(legendary.id, index) : null;
    // A rolled slot's line by its own roll's row: the reference list of corroded lines is not in the same order (Royal Cycle, Imperious Verdict).
    const ownRolls = pool ? pool.options.filter((option) => option.template && sameText(option.template) === sameText(template)) : [];
    const own = family(donor, `${donor.id}-mod-${index}`, template, ownRolls.length ? ownRolls.map((option) => option.corrodedTemplate) : [corrodedLines[index]], { slotIndex: index });
    // Folklore of Locking Fingers' rolled slot holds its left and its right Ring line (config_item_gold 113131: groups 5151314 and 5151315).
    if (legendary?.id === "Folklore_of_Locking_Fingers" && index === 2) return [own, family(donor, `${donor.id}-mod-${index}-right`, folkloreRingOptions.right.normal, [folkloreRingOptions.right.corroded], { slotIndex: index, roll: "right" })];
    if (!pool) return [own];
    const ownShape = shape(template);
    const rolls = pool.options.filter((option) => option.template && (isPlaceholder(template) || shape(option.template) !== ownShape));
    return [own, ...rolls.map((option) => family(donor, `${donor.id}-mod-${index}-${option.id}`, option.template, [option.corrodedTemplate], { slotIndex: index, roll: option.id }))];
  });
}

const pools = new Map();
/** The Legendary affix families of a Vorax base (its reference data donors, every roll of each donor's rolled slots). */
export function voraxLegendaryAffixPool(baseName) {
  if (!pools.has(baseName)) pools.set(baseName, Object.freeze((voraxCraftingSs13.legendaryDonors[baseName] || []).flatMap(voraxDonorFamilies)));
  return pools.get(baseName);
}
