// Realm Beyond Reach's constellation line, one of three (a random affix of the necklace, and its corroded forms):
//   "Gains 1 stack of Scutum | Aquarius | Hercules for each Corrosion affix on equipped Legendary Gear. Gains <it> Flash when having at least N stack(s) of <it>"
// (N is a roll, 6 to 8; the corroded line has 5 and "+20% Skill Effect Duration" beside it, its own line for every reader). Records 3317237 (Scutum),
// 6828069 (Aquarius), 15791893 (Hercules), all four rows read raw (config_affix_effect; the rows sit behind node 300 on GetEquipmentsTierCount(1, [0])):
//   row 1 / 2, up to 10 stacks (row 2 holds the value at 10 for more): each stack
//     Scutum    +10% Duration (attr 3402 mod 3 on the Defensive tag 5100304) and +1 level (field 2006400 on Defensive 6000210);
//     Hercules  +10% Duration (on the Empower tag 5100311) and -2 levels (field 2006400 on Empower 6001230);
//     Aquarius  +10% Elixir Duration (attr 3630 mod 3) and -7% Elixir Skill Effect (attr 3631 mod 4, one additional write of -7% x stacks).
//   They reach your own such skills as well as the ones the Flash casts.
//   row 3, at N stacks or more: node 206 every T s (inCdOnCreating true, noCdOnPlayerInit true: ready when you enter, the flags of every other "every N s"
//     item), no trigger and no enemy asked for, then one node 2320 a skill at level 20 with checkCD false (no cooldown wait): all of them together.
//     So they are cast before a fight as in it (src/gain-start.js itemCastOutOfCombat) and land on the first frame.
// A Corrosion affix (SS14 client, static: the count's writer 0x141d76e00 and reader 0x141ae5740, proven): a line of a Legendary item's own affixes
// (config_modifier type 6, an item with a config_item_gold row that is not a Vorax limb) in its corroded form (tier 0), the necklace's own lines
// included. A corrosion base affix, First Aember's Aember lines, a Vorax graft and anything on a non-Legendary item are other rows and do not count.
// The planner names those lines `corrodedModifierIndices`.
//
// The casts are read as an item's "Triggers Lv. 20 <Skill> every T s" (the same node): the planner adds one such line a skill, marked `flash`, so the
// skill level lines raise them (user decision 2026-11-16), no support reaches them and they take none of your time.
import { normalizePercentageText } from "./percentage-text.js";

export const FLASH_STACK_CAP = 10;
export const FLASH_SKILL_LEVEL = 20;
/** The three constellations. `skills` in the record's cast order. */
export const CONSTELLATIONS = Object.freeze({
  Scutum: Object.freeze({ record: 3317237, tag: "Defensive", everySeconds: 10, durationPercent: 10, levels: 1,
    skills: Object.freeze(["Stoneskin", "Frost Shield", "Obscure", "Forced Start", "Aegis of Fire", "Delayed Pain", "Defensive Buffer", "Brisk Wind", "Prayer", "Reform", "Safeguard Ring"]) }),
  Hercules: Object.freeze({ record: 15791893, tag: "Empower", everySeconds: 12, durationPercent: 10, levels: -2,
    skills: Object.freeze(["Bull's Rage", "Mana Boil", "Burst of Anger", "Fixate", "Secret Origin Unleash", "Aim", "Black Hole", "Elemental Shock", "Machine Army", "Dark Gate", "Thunderlight Bond", "Arcane Circle", "Ice Bond", "Archery Bond", "Nourishment of Life", "Dazzling Bloom", "Star Stalker", "Rising Edge"]) }),
  Aquarius: Object.freeze({ record: 6828069, tag: "Elixir", everySeconds: 6, durationPercent: 10, effectPercent: -7,
    skills: Object.freeze(["Swiftness Dew", "Thirst Dew", "Resistance Dew", "Steadfast Dew", "Nimbleness Dew", "Tenacity Dew", "Agony Dew"]) })
});
/** The Flash's skills with hits of their own (src/planner.js itemTriggerSources). */
export const FLASH_HIT_SKILLS = Object.freeze(["Frost Shield", "Ice Bond"]);

const LINE = /^Gains 1 stack of (Scutum|Aquarius|Hercules) for each Corrosion affix on equipped Legendary Gear\. Gains (\w+) Flash when having at least (\d+) stack\(s\) of \w+$/i;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

/** { kind, threshold } of the line (its first line, where "+20% Skill Effect Duration" is joined to it), or null. */
export function parseConstellationLine(text) {
  const match = String(text ?? "").split(/\r?\n/).map((part) => clean(part).match(LINE)).find(Boolean) || clean(text).replace(/ \+\d+% Skill Effect Duration$/i, "").match(LINE);
  if (!match) return null;
  const kind = Object.keys(CONSTELLATIONS).find((name) => name.toLowerCase() === match[1].toLowerCase());
  return kind && kind.toLowerCase() === match[2].toLowerCase() ? { kind, threshold: Number(match[3]) } : null;
}

/** The Corrosion affixes on the equipped Legendary gear: { count, items: [{ name, slot, count }] }. */
export function corrosionAffixes(items = [], disabledSlots = []) {
  const counted = (items || []).filter((item) => item && (item.rarity ?? "legendary") === "legendary" && !/^Vorax/i.test(`${item.name || ""}`) && !disabledSlots.includes(item.slot)).map((item) => {
    const own = (item.legendaryModifiers || item.modifiers || []).length;
    return { name: item.name, slot: item.slot, count: new Set((item.corrodedModifierIndices || []).filter((index) => index >= 0 && index < own)).size };
  }).filter((item) => item.count > 0);
  return { count: counted.reduce((sum, item) => sum + item.count, 0), items: counted };
}

/**
 * The line's state on this build, or null without one. `lines`: the build's modifier lines; `items`: the equipped gear.
 * @returns {null | { kind, tag, record, count, stacks, threshold, active, everySeconds, skills, durationPercent, levels, effectPercent, items, line: { text, source } }}
 */
export function constellationFlash({ lines = [], items = [], disabledSlots = [] } = {}) {
  const found = lines.map((line) => ({ line, read: line.origin === "gear" ? parseConstellationLine(line.text) : null })).find((item) => item.read);
  if (!found) return null;
  const { kind, threshold } = found.read, spec = CONSTELLATIONS[kind], { count, items: counted } = corrosionAffixes(items, disabledSlots);
  const stacks = Math.min(FLASH_STACK_CAP, count);
  return { kind, tag: spec.tag, record: spec.record, count, stacks, threshold, active: count >= threshold, everySeconds: spec.everySeconds, skills: count >= threshold ? [...spec.skills] : [],
    durationPercent: spec.durationPercent * stacks, levels: (spec.levels || 0) * stacks, effectPercent: (spec.effectPercent || 0) * stacks, items: counted, line: { text: found.line.text, source: found.line.source } };
}

/** The skill level source its stacks are (src/planner.js levelSources.gatedLevels), or none. */
export const flashLevelSources = (flash) => flash?.levels ? [{ name: flash.line.source, text: `${flash.levels > 0 ? "+" : ""}${flash.levels} ${flash.tag} Skill Level`, levels: flash.levels, tag: flash.tag, note: `${flash.stacks} ${flash.kind} (game record ${flash.record})` }] : [];

/** The build lines the stacks and the Flash are, in the wordings the duration, Elixir and item-trigger readers take. `levelOf(skill)`: a cast's level. */
export function flashLines(flash, levelOf = null) {
  if (!flash) return [];
  const line = (text, extra) => ({ text, source: flash.line.source, origin: "gear", multiplier: 1, flash: { kind: flash.kind, ...extra } });
  return [
    ...(flash.stacks ? [line(`+${flash.durationPercent}% ${flash.tag} Skill Effect Duration`)] : []),
    ...(flash.effectPercent ? [line(`${flash.effectPercent}% additional Elixir Skill Effect`)] : []),
    ...flash.skills.map((skill) => line(`Triggers Lv. ${FLASH_SKILL_LEVEL} ${skill} every ${flash.everySeconds} s`, { skill, everySeconds: flash.everySeconds, ...(levelOf ? { level: levelOf(skill) } : {}) }))
  ];
}
