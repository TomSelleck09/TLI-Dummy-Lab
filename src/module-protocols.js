import { MODULE_AFFIXES, MODULE_ITEMS, MODULE_POOL_SLOTS } from "./data/skills/module-affixes-ss14.generated.js";
import { auraValuesAtLevel } from "./data/skills/aura-scaling-ss13.js";
import { minionStatReaders } from "./minion-sentry-batch6.js";
import { orbitSpeedMoves, ringLands } from "./orbit-hits.js";

// Module skill affixes (2026-10-28, user report "I don't have the affix selectors for module skills"; the in-game Module: Ratlin
// Stormer Captain tooltip lists "Resistance Protocol" and "Haste Protocol" as orange-diamond lines).
//
// Source: the game tables (scripts/build-module-affixes.mjs → src/data/skills/module-affixes-ss14.generated.js). Every Module skill
// item comes in three item bases (config_item_base, e.g. Ratlin Stormer Captain 7328 / 7240 / 7306) whose affix pool is 9001 / 9002 /
// 9003; reference data's SS14 Module pages show 1 / 2 "<Random Module-Related Affix>" and 3 "<Random Module-Related Ultimate Affix>" on them.
// The affixes are config_modifier kind 8 rows 772000001–772000079: 10 Programs and 17 Protocols roll on every module item; 10 Aura
// Overwrites and 9 Source Codes only on the Ultimate (pool 9003) item. Each row is its own group and every value is fixed (min =
// max), so a module carries up to 3 different affixes and has no roll to set.
//
// Recipes (affix catalog 2026-10-15): node 111 routes the affix's rows to the Minions summoned by this skill (tag 5000002); a write
// with targets [1] / filter 3 is on that Minion ("… for Minions summoned by this skill"); node 374 grants a buff (limit 1 stack) to
// targets [9] (you and allies) and [1] (the Minion itself) ("Minions summoned by this skill grant … to you and allies"); node 301
// with filter 101 puts a debuff on the enemy hit (the Infiltrations).
//
// Readings (each part's badge; provisional ones carry open question `module-protocols`):
//   Minion part: the planner's Minion-line wording, read by src/minion-damage-model.js for this module's Minions only.
//   Ally buff: the buff's lines join the build's lines (origin "buff") once per buff id while the module's Minion is modeled and
//     active: your stat lines, and "… for Minions" copies where the buff changes every Minion's damage (Agile Protocol's Attack and
//     Cast Speed: you and allies, every Minion included; best case: every ally in range). Area Protocol's Skill Area and Projectile
//     Protocol's Projectile Speed (records 4285693, 209093: buffs 11590 / 11580 on targets [9, 1], the Minion itself among them) are such
//     copies, read by the Punisher and Ichi Storm modules (2026-12-14, research/build-6t-punisher-audit-2026-12-14.md F2).
//   Enemy debuff: Cold / Fire / Lightning Protocol inflict that Infiltration (game buffs 3451 / 3441 / 3461: +13% additional <type>
//     Damage taken) when this module's Minions deal that damage type (after the module's conversion); read through the existing
//     "When Minions deal damage, inflicts X Infiltration" rule (src/combat-states.js; uptime 1, one Infiltration whoever inflicts it).
//   Ailment Protocol: +3% additional damage per type of Ailment on the dummy (one write per ailment state, multiplies): (1.03)^types.
//   Elemental Protocol (2026-12-01): gained random-element parts on the module's Physical rows and the module's own Ignite / Frostbite /
//     Numbed chance (moduleElementalProtocol below; src/minion-damage-model.js, src/minion-ailment-types.js, src/minion-frostbite.js).
//   Aura Overwrite (2026-11-09, 25 T gap 6): "Minions summoned by this skill grant a Lv. N <Aura> to you and allies" puts the Aura's own
//     buff (Weapon Amplification 15023, Charged Flames 15153, …; to [allies, minion]) on you and every Minion while the module's Minion
//     is out. Its typed "+X% additional <Type> Damage" (Weapon Amplification affix 200000399: attr 5002 mod 4, "p0 scale *") is read at
//     the Aura record's Lv. N value (src/data/skills/aura-scaling-ss13.js; Lv1 21%) as an ally-buff line, not scaled by your Aura Effect.
//     Client (SS14, static; research/build-25t-open-items-2026-11-09.md Q6): a buff's scale is the caster's attr 3401 for the buff's tags ×
//     the holder's attr 3410 (0x141d22dd0); node 374 without sourceAsAffixSource makes the module's Minion the caster, and a module Minion
//     reads only its own attributes (config_minion link field 0), so your Aura Effect lines never reach it; no line writes either attribute
//     here (two links inferred: the request's caster field, the context's holder id). The same Aura active on your board is the same buff
//     (15023: one key for every caster, cap 1, the higher level kept): one buff, the board copy kept. Its other stats
//     (2026-12-30: Armor, Evasion, Max Energy Shield, Elemental Resistance with its damage taken and ailment avoidance, Movement Speed) are the same
//     record values as plain stat lines on you (auraOverwrite STAT_LINES); the Minions' copy of them is not read.

const FAMILY_ORDER = ["Program", "Protocol", "Aura Overwrite", "Source Code"];
export const MODULE_AFFIX_SLOT_COUNT = Math.max(...Object.values(MODULE_POOL_SLOTS));
export const MODULE_OPEN_QUESTION = "module-protocols";
const ULTIMATE_POOL = 9003;
const round = (value) => Math.round(value * 10000) / 10000;

const MODULE_NAMES = new Set(Object.values(MODULE_ITEMS).map((item) => item.name));
/** Whether a skill name is a Module skill (a "Module: …" item base of the game). */
export const isModuleSkillName = (name) => MODULE_NAMES.has(String(name || ""));
/** The module's item bases: [{ item, pool, slots }] (1, 2 and 3 affix slots). */
export function moduleItemVariants(name) {
  return Object.entries(MODULE_ITEMS).filter(([, item]) => item.name === name).map(([id, item]) => ({ item: Number(id), pool: item.pool, slots: MODULE_POOL_SLOTS[item.pool] ?? 0 })).sort((a, b) => a.slots - b.slots);
}

const RECORDS = Object.entries(MODULE_AFFIXES).map(([id, row]) => Object.freeze({ id: Number(id), ...row, ultimateOnly: row.pool === ULTIMATE_POOL }));
const BY_ID = new Map(RECORDS.map((record) => [record.id, record]));
/** One module affix row by its config_modifier id, or null. */
export const moduleAffixById = (id) => BY_ID.get(Number(id)) || null;
/**
 * A row as the planner stores it: a rollable row as is; a weight-0 row as its rollable twin with the same affix and pool, if any. The
 * client's module pool table lists both Aura Overwrite: Frigid Domain rows on the Ultimate item (772000064 weight 3, 772000069 weight 0,
 * the same affix 15920997 and value; encrypted-scripts full pass 2026-11-03, finding 14), so a logged 772000069 is Frigid Domain, kept
 * as 772000064. Other weight-0 rows have no twin and stay unrollable.
 */
export function rollableModuleAffix(record) {
  if (!record) return null;
  if (record.weight > 0) return record;
  return RECORDS.find((other) => other.weight > 0 && other.affix === record.affix && other.pool === record.pool) || null;
}
/** The rollable module affixes (weight > 0), Programs, Protocols, then the Ultimate-only families. */
export function moduleAffixOptions() {
  return RECORDS.filter((record) => record.weight > 0).sort((a, b) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) || a.id - b.id);
}

/**
 * Saved module affixes (`skills.moduleProtocols`): { setupKey: [{ id } | null, …] } with up to 3 slots. Unknown or unrollable ids
 * and a second copy of the same affix become empty slots; trailing empty slots and empty setups are dropped. Returns null when
 * nothing is left (the field is then left out of the state).
 */
export function normalizeModuleProtocols(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = {};
  for (const [key, list] of Object.entries(value)) {
    if (!Array.isArray(list) || ["__proto__", "constructor", "prototype"].includes(key)) continue;
    const seen = new Set();
    const slots = list.slice(0, MODULE_AFFIX_SLOT_COUNT).map((entry) => {
      const record = rollableModuleAffix(entry && typeof entry === "object" ? moduleAffixById(entry.id) : null);
      if (!record || seen.has(record.affix)) return null;
      seen.add(record.affix);
      return { id: record.id };
    });
    while (slots.length && !slots[slots.length - 1]) slots.pop();
    if (slots.length) out[key] = slots;
  }
  return Object.keys(out).length ? out : null;
}

/** A setup's saved module affix records, in slot order (empty slots left out). */
export function savedModuleAffixes(moduleProtocols, setupKey, skillName) {
  if (!isModuleSkillName(skillName)) return [];
  return (moduleProtocols?.[setupKey] || []).map((entry) => (entry ? moduleAffixById(entry.id) : null)).filter(Boolean);
}

const typeWord = (word) => word[0].toUpperCase() + word.slice(1).toLowerCase();
const part = (text, status, reason, extra = {}) => ({ text, status, reason, ...extra });
const buffValue = (record, affix) => record.buffs.flatMap((buff) => buff.affixes).find(([id]) => id === affix)?.[1]?.[0];

/**
 * How the planner reads one module affix: minion lines (this module's Minions; Minion-model wording), player lines (ally buffs;
 * plain stat wording), all-Minion lines (an ally buff that changes every Minion), an Infiltration type, and each part's badge.
 * `context`: { types: the module Minions' damage types after conversion, tags: their skill tags }.
 */
export function moduleAffixReading(record, context = {}) {
  // `types`: the damage the Minions deal (after their conversion); `scaling`: those and the types they convert from (converted damage
  // keeps the modifiers of the type it came from: the Minion model applies a typed line to a converted row of either type).
  const types = new Set(context.types || []), scaling = new Set([...(context.types || []), ...(context.baseTypes || [])]), tags = new Set(context.tags || []);
  // Every Minion skill on a cooldown (only the Nether Bulwark's Aember Rain, 2 s, since the Splits are read: chunk 10): speed shortens each use, not the cadence.
  const speedNote = context.cooldownBound ? "; every Minion skill of this module waits on its cooldown in the model, so speed shortens each use but not the cadence" : "";
  const [v1, v2] = record.values;
  const reading = { minion: [], player: [], allMinions: [], infiltration: null, parts: [], provisional: false };
  const minion = (text, extra = {}) => reading.minion.push({ text, ...extra });
  const player = (text, buff) => reading.player.push({ text, buff });
  const tagged = (tag, text) => tags.has(tag) ? [part(text, "In calc", `the module's Minion skills carry the ${tag} tag`)] : [part(text, "Inactive", `no ${tag} skill among the module's Minion skills`)];
  // An ally buff's Minion stat that a module on the board turns into damage (`context.minionStatReaders`).
  // Or a skill of yours that reads the same stat (`context.playerStatReaders`: Rampage / Ignition Point read your Skill Area; 6 T claim audit
  // B2, 2026-12-21): the buff is on you too.
  const minionStat = (text, stat, label) => context.minionStatReaders?.has(stat) ? part(text, "In calc", `game buff ${record.buffs[0]?.buff} on you and allies, the Minions among them: a module on the board reads its Minions' ${label} (src/minion-sentry-batch6.js; provisional: every ally in range)`, { provisional: true })
    : context.playerStatReaders?.has(stat) ? part(text, "In calc", `game buff ${record.buffs[0]?.buff} on you and allies: a skill of yours reads your ${label} (a Skill Area support: Rampage, Ignition Point)`) : part(text, "No DPS effect", label);
  switch (record.link) {
    case 2001: case 2002: case 2003: case 2004: case 2005: {
      const type = record.name.split(": ")[1];
      minion(`+${v1}% additional ${type} Damage for Minions`);
      reading.parts.push(scaling.has(type) ? part(record.text[0], "In calc", `game affix ${record.affix}: additional ${type} Damage on this module's Minions${types.has(type) ? "" : ` (their ${type} Damage is converted, and keeps its ${type} modifiers)`}`) : part(record.text[0], "Inactive", `this module's Minions deal no ${type} Damage`));
      break;
    }
    case 2006:
      minion(`+${v1}% Critical Strike Rating for Minions`); minion(`+${v2}% Critical Strike Damage for Minions`);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: attr 4802 increased, 4803 flat on this module's Minions`));
      break;
    case 2007:
      minion(`${v1}% additional Min Damage for Minions`); minion(`+${v2}% additional Max Damage for Minions`);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: attrs 5812 / 5806 additional on this module's Minions`));
      break;
    case 2008:
      reading.parts.push(part(record.text[0], "Not on dummy", "the dummy never attacks, so the Minions are never at Low Life (provisional)", { provisional: true }));
      break;
    case 2009:
      if (tags.has("Spell")) minion(`+${v2}% additional Spell Damage for Minions`);
      reading.parts.push(...tagged("Spell", `+${v2}% additional Spell Damage for Minions summoned by this skill`), part(`+${v1} Max Spell Burst for Minions summoned by this skill`, "Not modeled", "Minion Spell Burst is not modeled"));
      break;
    case 2010:
      if (tags.has("Melee")) minion(`+${v1}% additional Melee Damage for Minions`);
      reading.parts.push(...tagged("Melee", `+${v1}% additional Melee Damage for Minions summoned by this skill`), part(`+${v2}% Melee Skill Area for Minions summoned by this skill`, "No DPS effect", "skill area"));
      break;
    case 2011: case 2012: case 2013: {
      const type = typeWord(record.name.split(" ")[0]);
      const debuff = record.buffs.find((buff) => buff.to.includes("enemy"));
      const taken = debuff?.affixes?.[0]?.[1]?.[0] ?? 13;
      if (types.has(type)) reading.infiltration = type;
      reading.parts.push(types.has(type)
        ? part(record.text[0], "In calc", `this module's Minions deal ${type} Damage: ${type} Infiltration held on the dummy (game buff ${debuff?.buff}: +${taken}% additional ${type} Damage taken; uptime 1, provisional)`, { provisional: true })
        : part(record.text[0], "Inactive", `this module's Minions deal no ${type} Damage`));
      break;
    }
    case 2014:
      reading.parts.push(part(record.text[0], "Not modeled", "Minion ailments (Deterioration) are not modeled"));
      break;
    case 2015:
      minion(`+${v1}% Armor DMG Mitigation Penetration for Minions`);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: char field 2006247 on this module's Minions`));
      break;
    case 2016: case 2017: case 2025: case 2023: {
      // The ally buff's stat line (game buffs 11550 / 11560 / 11620: affixes 101010520 / 101010379 / 101010171); Block Protocol's
      // taunt is an enemy debuff with no stat.
      const stat = { 2016: [101010520, (value) => `+${value}% additional Max Life`], 2017: [101010379, (value) => `+${value}% additional Max Energy Shield`], 2025: [101010171, (value) => `Regenerates ${value}% Life per second`] }[record.link];
      const value = stat ? buffValue(record, stat[0]) : undefined;
      if (value !== undefined) player(stat[1](value), record.buffs[0].buff);
      // Life Protocol's Max Life on you moves damage where Max Life feeds the Life consumes (settleModuleMaxLifeParts, after the line resolver).
      reading.parts.push(...record.text.map((text) => part(text, "No DPS effect", record.link === 2023 ? "block and taunt: the dummy never attacks" : "defence / recovery (stat lines counted)", record.link === 2016 ? { playerStat: "maxLife" } : {})));
      break;
    }
    case 2018: {
      minion(`+${v1}% Attack and Cast Speed for Minions`);
      const movement = buffValue(record, 200000402);
      if (movement) player(`+${movement}% Movement Speed`, record.buffs[0].buff);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: attrs 6001 / 6002 increased on this module's Minions (Movement Speed: no DPS effect)${speedNote}`), part(record.text[1], "No DPS effect", "Movement Speed"));
      break;
    }
    case 2019: {
      const speed = buffValue(record, 101010065);
      if (speed) { player(`+${speed}% Projectile Speed`, record.buffs[0].buff); reading.allMinions.push({ text: `+${speed}% Projectile Speed for Minions`, buff: record.buffs[0].buff }); }
      reading.parts.push(part(record.text[0], "Not on dummy", "one dummy: extra projectiles and pierces do not hit it again (the Minion skills' hits per use are their profile's; provisional)", { provisional: true }), { ...minionStat(record.text[1], "projectileSpeed", "Projectile Speed"), playerStat: "projectileSpeed" });
      break;
    }
    case 2020: {
      if (tags.has("Area")) minion(`+${v1}% additional Area Damage for Minions`);
      const area = buffValue(record, 101010005);
      if (area) { player(`+${area}% Skill Area`, record.buffs[0].buff); reading.allMinions.push({ text: `+${area}% Skill Area for Minions`, buff: record.buffs[0].buff }); }
      reading.parts.push(...tagged("Area", record.text[0]), minionStat(record.text[1], "skillArea", "Skill Area"));
      break;
    }
    case 2021: {
      minion(`+${v1}% additional Elemental Damage for Minions`);
      const resistance = buffValue(record, 560655);
      if (resistance) player(`+${resistance}% Elemental Resistance`, record.buffs[0].buff);
      const elemental = ["Fire", "Cold", "Lightning"].some((type) => scaling.has(type));
      reading.parts.push(elemental ? part(record.text[0], "In calc", `game affix ${record.affix}: attr 5727 additional on this module's Minions`) : part(record.text[0], "Inactive", "this module's Minions deal no Elemental Damage"), { ...part(record.text[1], "No DPS effect", "resistance (stat line counted)"), playerStat: "elementalResistance" });
      break;
    }
    case 2022: {
      minion("", { ailmentTypes: v1 });
      const ailment = buffValue(record, 363414400);
      if (ailment) player(`+${ailment}% additional Ailment Damage`, record.buffs[0].buff);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: one +${v1}% additional write per ailment state on the enemy (Frostbitten, Frozen, Shocked, Ignited, Wilted, Traumatized, Numbed): (1 + ${v1}%)^types on the dummy`),
        part(record.text[1], "In calc", "your ailments (Ignite, Trauma, Wilt) take it; the Minions' own ailments are not modeled"));
      break;
    }
    case 2024:
      reading.parts.push(part(record.text[0], "Not on dummy", "the training dummy is read as never knocked back, so no Paralysis (provisional)", { provisional: true }));
      break;
    case 2026: {
      const speed = buffValue(record, 200000020);
      if (speed) { player(`+${speed}% Attack and Cast Speed`, record.buffs[0].buff); reading.allMinions.push({ text: `+${speed}% Attack and Cast Speed for Minions`, buff: record.buffs[0].buff }); }
      reading.parts.push(part(record.text[0], "In calc", `game buff ${record.buffs[0]?.buff} (affix 200000020) on you and allies: your Attack and Cast Speed, every Minion's and your follower's (best case: all in range; provisional)${speedNote}`, { provisional: true }));
      break;
    }
    case 2027: {
      // Elemental Protocol (G1 of research/build-5t-iris-erosion-magus-audit-2026-12-01.md; see moduleElementalProtocol below).
      const physical = scaling.has("Physical");
      reading.parts.push(physical
        ? part(record.text[0], "In calc", `game affix ${record.affix}: every hit of a Physical row of this module's Minions gains ${v1}% of its Physical Damage as one random element (attr 5126; uniform Lightning, Cold or Fire per hit, client 0x141e1a8b0), and their Ignite, Frostbite and Numbed chance is +${v2}% (fields 2006480 / 2006490 / 2006530): Frostbite on a hit carrying Cold, Numbed on one carrying Lightning, Ignite with a Minion base; held on the dummy where no other unit holds the type (provisional: a Minion hit runs the player's random-element pass, inferred)`, { provisional: true })
        : part(record.text[0], "Inactive", "this module's Minions deal no Physical Damage (attr 5126 adds a share of Physical)"));
      break;
    }
    case 2047: {
      minion("", { cooldownAdditional: v1 });
      // A1 (2026-11-22, research/remediation-plumbing-2026-11-21.md): the buff's "+X% Cooldown Recovery Speed" goes to you and allies (the record's
      // `to`), so every Minion takes it, this module's own included (beside its attr 6007 additional above); "allies" as the holder's friendly
      // units is inferred (open question filter-target-allies).
      for (const [affix, list] of record.buffs.find((buff) => buff.to.includes("allies"))?.affixes || []) if (affix === 101010070) { player(`+${list[0]}% Cooldown Recovery Speed`, record.buffs[0].buff); reading.allMinions.push({ text: `+${list[0]}% Cooldown Recovery Speed for Minions`, buff: record.buffs[0].buff }); }
      const injury = buffValue(record, 15723109);
      if (injury) player(`+${injury}% Injury Buffer`, record.buffs[0].buff);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: attr 6007 additional on this module's Minions`), part(record.text[1], "In calc", "your Cooldown Recovery Speed, your other Minions' and your follower's (Injury Buffer: counted in stats, a defence)"));
      break;
    }
    case 2039: case 2040: case 2041: {
      // Source Code: Tenacity / Agility / Focus Pulse (records 6848693, 1994013, 12214541: row 2 runs on this module's Minions, trigger 1000033, their
      // hits, gate 188 at P1%, node 301 adds one stack of the Blessing's buff to their allies, you among them, at any range): a gain of yours at their hit rate.
      const blessing = record.name.match(/(Tenacity|Agility|Focus) Pulse$/)[1];
      reading.blessingGain = { blessing, chancePercent: v1 };
      reading.parts.push(part(record.text[0], "Counted in stats", `each hit of this module's Minions gives you a stack of ${blessing} Blessing ${v1}% of the time (the Blessing model, at their hit rate)`, { blessingGain: blessing }));
      break;
    }
    case 2042: {
      // Source Code: Condensation (record 12435317): row 1 gives the summoner (target 4) buff 11640 (field 2007015 +30) while the Minion is out; its other
      // rows write the Minions' own field 2007015 -10 and add yours (node 126), as the Frost Magus summon's 11905909 does (moduleFrostbiteShare below).
      const rating = buffValue(record, 13154149);
      if (rating) player(`+${rating} to Max Frostbite Rating`, record.buffs[0].buff);
      reading.parts.push(part(record.text[0], "In calc", `game affix ${record.affix}: a Frostbite these Minions inflict (Elemental Protocol's) takes your Frostbite Rating`), part(record.text[1], "In calc", `game buff ${record.buffs[0]?.buff} on you: field 2007015 +${rating}`));
      if (!context.inflictsFrostbite) reading.parts[0] = part(record.text[0], "Inactive", "this module's Minions inflict no Frostbite (only Elemental Protocol gives a module the chance)");
      break;
    }
    case 2044: {
      // Source Code: Power Surge (record 5641341): row 2 runs on the Minion behind node 610 (the distance it moved, data type 10000100, in the last 4 s
      // is 10 m or more) and puts buff 11670 (affix 919705: attr 5108 mod 4) on its allies and itself for 4 s. The Minions' own +500% Movement Speed
      // is row 3. Best case: they reposition with you (the "Moved recently" switch, src/line-conditions.js movedRecently).
      const value = buffValue(record, 919705), gate = "if this module's Minions have recently moved more than 10 m";
      if (value) { player(`+${value}% additional Lightning Damage ${gate}`, record.buffs[0].buff); reading.allMinions.push({ text: `+${value}% additional Lightning Damage for Minions ${gate}`, buff: record.buffs[0].buff }); }
      reading.parts.push(part(record.text[0], "No DPS effect", "Movement Speed"), part(record.text[1], "In calc", `game buff ${record.buffs[0]?.buff} on you and allies while these Minions moved 10 m in the last 4 s (best case, the "Moved recently" switch; provisional)`, { provisional: true }));
      break;
    }
    case 2043: case 2045:
      reading.parts.push(part(record.text[0], "Not on dummy", "the training dummy is never defeated"));
      break;
    default: {
      const overwrite = record.family === "Aura Overwrite" ? auraOverwrite(record, context) : null;
      if (overwrite) {
        for (const line of overwrite.player) player(line.text, line.buff);
        reading.allMinions.push(...overwrite.allMinions);
        reading.parts.push(overwrite.part);
        break;
      }
      reading.parts.push(...record.text.map((text) => part(text, "Not modeled", record.family === "Aura Overwrite" ? "an Aura granted by a Minion is not modeled" : `${record.family} affixes are not modeled`)));
    }
  }
  reading.provisional = reading.parts.some((entry) => entry.provisional);
  reading.status = moduleAffixStatus(reading.parts);
  reading.reason = reading.parts.map((entry) => `${entry.status}: ${entry.reason}`).join(" · ");
  return reading;
}

const AURA_OVERWRITE = /grant a Lv\. (\d+) (.+?) to you and allies$/;
const TYPED_AURA_STAT = /^additional(Physical|Fire|Cold|Lightning|Erosion)DamagePercent$/;
// The Aura records' other stats (src/data/skills/aura-scaling-ss13.js keys) as the plain stat lines their writes are: 101010015 / 101010326 Armor flat and
// additional (4001 mod 1 / 4), 183600 / 101010327 Evasion (4002), 13978 / 101010379 Max Energy Shield (1601), 5830 Elemental Resistance (5741 mod 1),
// 6800890 additional Elemental Damage taken (5123 mod 4), 579241344 the ailment avoidance, 200000402 Movement Speed (attr 4 mod 3).
const signed = (value) => `${value >= 0 ? "+" : ""}${value}`;
const STAT_LINES = Object.freeze({
  armor: (v) => `${signed(v)} Armor`, additionalArmorPercent: (v) => `${signed(v)}% additional Armor`,
  evasion: (v) => `${signed(v)} Evasion`, additionalEvasionPercent: (v) => `${signed(v)}% additional Evasion`,
  maxEnergyShield: (v) => `${signed(v)} Max Energy Shield`, additionalMaxEnergyShieldPercent: (v) => `${signed(v)}% additional Max Energy Shield`,
  elementalResistancePercent: (v) => `${signed(v)}% Elemental Resistance`, additionalElementalDamageTakenPercent: (v) => `${signed(v)}% additional Elemental Damage taken`,
  elementalAilmentAvoidancePercent: (v) => `${signed(v)}% chance to avoid Elemental Ailments`, movementSpeedPercent: (v) => `${signed(v)}% Movement Speed`
});
/** An Aura Overwrite's lines on you and every Minion (see the header), or null when none of its Aura's stats is read. */
function auraOverwrite(record, context = {}) {
  const match = String(record.text?.[0] || "").match(AURA_OVERWRITE);
  if (!match) return null;
  const [, level, aura] = match;
  const values = Object.entries(auraValuesAtLevel(aura, Number(level)) || {}).filter(([, value]) => Number(value));
  const lines = values.map(([stat, value]) => ({ type: stat.match(TYPED_AURA_STAT)?.[1], value: round(value) })).filter((line) => line.type);
  const stats = values.filter(([stat]) => STAT_LINES[stat]).map(([stat, value]) => STAT_LINES[stat](round(value)));
  if (!lines.length && !stats.length) return null;
  const buff = record.buffs.find((item) => item.to.includes("allies") && item.affixes.length)?.buff ?? null;
  if (new Set(context.boardAuras || []).has(aura)) return { player: [], allMinions: [], part: part(record.text[0], "Inactive", `${aura} is active on your skill board: the same buff (${buff}), one buff, the board copy kept`) };
  const typed = lines.map((line) => `+${line.value}% additional ${line.type} Damage`);
  return {
    player: [...typed, ...stats].map((text) => ({ text, buff })),
    allMinions: typed.map((text) => ({ text: `${text} for Minions`, buff })),
    // (A stat on you alone is In calc only where the build turns it into damage: settleModuleStatParts.)
    part: part(record.text[0], typed.length ? "In calc" : "Counted in stats", `game buff ${buff} on you and allies: ${[...typed, ...stats].join(", ")} (Lv. ${level} ${aura}, its record's value; not scaled by your Aura Effect: client, the caster's attr 3401, the Minion's)`, stats.length ? { statLines: stats } : {})
  };
}

/** One badge for several parts: In calc if any part is, Partly modeled when another part is Not modeled, else the most relevant. */
export function moduleAffixStatus(parts = []) {
  const statuses = new Set(parts.map((entry) => entry.status));
  if (statuses.has("In calc")) return statuses.has("Not modeled") ? "Partly modeled" : "In calc";
  for (const status of ["Not modeled", "Inactive", "Not on dummy", "Counted in stats", "No DPS effect"]) if (statuses.has(status)) return status;
  return "Not modeled";
}

/** The module Minion's damage types (after its conversion) and skill tags, from its profile (src/minion-profiles.js). */
export function moduleMinionContext(profile) {
  const skills = profile?.skills || [];
  return { types: [...new Set(skills.map((skill) => skill.type).filter(Boolean))], baseTypes: [...new Set(skills.map((skill) => skill.baseType).filter(Boolean))], tags: [...new Set(skills.flatMap((skill) => skill.tags || []))], cooldownBound: skills.length > 0 && skills.every((skill) => (skill.timing?.cooldown || 0) > 0) };
}

/** Source Code: Condensation's "+N Max Frostbite Rating for these Minions per +M of yours" as src/minion-frostbite.js summonFrostbiteShare's shape, or null. */
export function moduleFrostbiteShare(setups = []) {
  for (const setup of setups) for (const record of setup?.moduleAffixes || []) if (record?.link === 2042) return { per: record.values[0], value: record.values[1], source: `${setup.name}: ${record.name} (game affix ${record.affix}: the Minion's field 2007015 -10, then node 126 adds yours)` };
  return null;
}

export const ELEMENTAL_PROTOCOL_LINK = 2027;
const ELEMENTAL_PROTOCOL_AILMENTS = Object.freeze(["Ignite", "Frostbite", "Numbed"]);
/**
 * Elemental Protocol on a Minion's summon setups (G1 of research/build-5t-iris-erosion-magus-audit-2026-12-01.md, 2026-12-01; provisional,
 * open question module-protocols): game affix 7638693 (config_modifier 772000027). Row 1 hands rows 2 and 3 to the Minions summoned by this
 * skill (node 111, tag 5000002); row 2 writes attr 5126 "Physical Damage will be added as a random Elemental Damage" mod 1 = p0 (5); row 3
 * writes the chance fields 2006480 (Ignite), 2006490 (Frostbite) and 2006530 (Numbed) +p1 (100) on those Minions. Client (chunk 0 §1,
 * 0x141e1a8b0): per hit a uniform 1–3 picks Lightning, Cold or Fire and writes the amount on that element's gain attr, so the hit gains p0%
 * of its Physical record as that element before the conversion pass (a gained record carries Physical's and the element's masks). Read for
 * the module's Minions only. Inferred: that a Minion's hit runs the same random-element pass. Returns { gainPercent, chancePercent, chances,
 * affix, source } for the first copy, or null.
 */
export function moduleElementalProtocol(setups = []) {
  for (const setup of setups) for (const record of setup?.moduleAffixes || []) {
    if (record?.link !== ELEMENTAL_PROTOCOL_LINK) continue;
    const [gainPercent, chancePercent] = record.values;
    return { gainPercent, chancePercent, chances: Object.fromEntries(ELEMENTAL_PROTOCOL_AILMENTS.map((name) => [name, chancePercent])), randomShare: 1 / 3,
      affix: record.affix, id: record.id, source: `${setup.name}: ${record.name}` };
  }
  return null;
}

/**
 * Resolves every active module setup's affixes: { modules: [{ setupKey, name, affixes: [{ id, name, family, text, status, reason,
 * parts, provisional }] }], playerLines (modifier lines, once per buff), infiltrationLines, allyBuffs (each buff to your allies once, for the follower:
 * src/follower-ally-buffs.js), blessingGains (the Pulses, for src/blessing-model.js) }. `setups` carry `moduleAffixes` (the
 * planner sets them); `isActive(setup)` says whether the module's Minion is out; `profileOf(setup)` its Minion profile.
 */
export function resolveModuleProtocols({ setups = [], isActive = () => true, profileOf = () => null, boardAuras = [], playerStatReaders = new Set() } = {}) {
  const modules = [], playerLines = [], infiltrationLines = [], allyBuffs = [], blessingGains = [], buffsSeen = new Set(), infiltrationSeen = new Set();
  const readers = minionStatReaders(setups.filter((setup) => setup.enabled !== false && isActive(setup)).map((setup) => setup.name));
  for (const setup of setups) {
    const records = setup.moduleAffixes || [];
    if (!records.length) continue;
    const active = setup.enabled !== false && isActive(setup);
    const base = moduleMinionContext(profileOf(setup));
    const context = { ...base, boardAuras, minionStatReaders: readers, playerStatReaders, inflictsFrostbite: records.some((record) => record.link === ELEMENTAL_PROTOCOL_LINK) && (base.baseTypes.includes("Physical") || base.types.includes("Physical")) };
    const affixes = records.map((record) => {
      const reading = moduleAffixReading(record, context);
      const parts = active ? reading.parts : reading.parts.map((entry) => ({ ...entry, status: "Inactive", reason: "the module is not on the skill board, switched off or its Minion is not modeled" }));
      if (active) {
        const source = `${setup.name}: ${record.name}`;
        for (const line of [...reading.player, ...reading.allMinions]) {
          const key = `${line.buff}|${line.text}`;
          if (buffsSeen.has(key)) continue;
          buffsSeen.add(key);
          playerLines.push({ text: line.text, source, origin: "buff", multiplier: 1, moduleProtocol: record.id });
        }
        for (const buff of record.buffs || []) if ((buff.to || []).includes("allies") && !allyBuffs.some((item) => item.buff === buff.buff)) allyBuffs.push({ ...buff, source });
        if (reading.blessingGain) blessingGains.push({ ...reading.blessingGain, setupKey: setup.setupKey, source, text: `+${reading.blessingGain.chancePercent}% chance to gain 1 stack of ${reading.blessingGain.blessing} Blessing when Minions deal damage` });
        if (reading.infiltration && !infiltrationSeen.has(reading.infiltration)) {
          infiltrationSeen.add(reading.infiltration);
          infiltrationLines.push({ text: `When Minions deal damage, inflicts ${reading.infiltration} Infiltration`, source, origin: "buff", multiplier: 1, moduleProtocol: record.id });
        }
      }
      return { id: record.id, name: record.name, family: record.family, text: record.text, ultimateOnly: record.ultimateOnly, parts, status: moduleAffixStatus(parts), reason: parts.map((entry) => `${entry.status}: ${entry.reason}`).join(" · "), provisional: active && reading.provisional };
    });
    modules.push({ setupKey: setup.setupKey, name: setup.name, active, affixes });
  }
  return { modules, playerLines, infiltrationLines, ...(allyBuffs.length ? { allyBuffs } : {}), ...(blessingGains.length ? { blessingGains } : {}) };
}

/**
 * Life Protocol's "+X% additional Max Life to you and allies" on an active module: In calc where Max Life feeds the build's Life consumes
 * (src/line-coverage.js maxLifeFeedsConsumeReader; 6 T claim audit B2, 2026-12-21). Rewrites the part, the affix's status and reason in place.
 */
export function settleModuleMaxLifeParts(modules = [], { maxLifeFeeds = false, reason = "" } = {}) {
  return maxLifeFeeds ? settlePlayerStatParts(modules, "maxLife", `Max Life on you feeds the Life consumes: ${reason}`) : modules;
}
/** Resistance Protocol's "+X% Elemental Resistance to you and allies" on an active module: In calc where a line reads your resistance (`reason`). */
export const settleModuleResistanceParts = (modules = [], { reads = false, reason = "" } = {}) => reads ? settlePlayerStatParts(modules, "elementalResistance", reason) : modules;
function settlePlayerStatParts(modules, stat, reason) {
  for (const module of modules) {
    if (!module.active) continue;
    for (const affix of module.affixes || []) {
      if (!affix.parts?.some((entry) => entry.playerStat === stat)) continue;
      affix.parts = affix.parts.map((entry) => entry.playerStat === stat ? { ...entry, status: "In calc", reason } : entry);
      affix.status = moduleAffixStatus(affix.parts);
      affix.reason = affix.parts.map((entry) => `${entry.status}: ${entry.reason}`).join(" · ");
    }
  }
  return modules;
}

/**
 * An Aura Overwrite's stat lines and a Pulse's Blessing on you: In calc where the build turns one into damage. `statusOf(text)` the badge a plain line of
 * yours takes; `blessingMoves(blessing)` whether the Blessing's stacks move damage.
 */
export function settleModuleStatParts(modules = [], { statusOf = () => null, blessingMoves = () => false } = {}) {
  for (const affix of modules.filter((module) => module.active).flatMap((module) => module.affixes || [])) {
    const moves = (entry) => entry.status === "Counted in stats" && Boolean(entry.statLines?.some((text) => statusOf(text) === "In calc") || (entry.blessingGain && blessingMoves(entry.blessingGain)));
    if (!affix.parts?.some(moves)) continue;
    affix.parts = affix.parts.map((entry) => moves(entry) ? { ...entry, status: "In calc" } : entry);
    affix.status = moduleAffixStatus(affix.parts);
    affix.reason = affix.parts.map((entry) => `${entry.status}: ${entry.reason}`).join(" · ");
  }
  return modules;
}

/**
 * Projectile Protocol's "+X% Projectile Speed to you and allies" on an active module: In calc where a hit of yours takes the line through
 * a Gale-type conversion (src/skill-hit-model.js `projectileSpeed`, the test src/line-coverage.js gives a plain "+X% Projectile Speed"
 * line; user report 2026-12-22: Chromatic Shot's Gale read the +45% while the badge said Not on dummy). Rewrites it in place.
 */
export function settleModuleProjectileSpeedParts(modules = [], skillHits = []) {
  const readers = skillHits.filter((hit) => hit.modeled && (hit.projectileSpeed?.lines?.length || ringLands(hit)));
  for (const module of modules) {
    if (!module.active) continue;
    for (const affix of module.affixes || []) {
      const speed = affix.parts?.find((entry) => entry.playerStat === "projectileSpeed" && entry.status !== "In calc");
      const line = speed && String(speed.text).match(/\+\d+(?:\.\d+)?% Projectile Speed/)?.[0];
      // Blades that circle you read it as how fast they turn (src/orbit-hits.js), a conversion as damage.
      const ring = line && readers.find((hit) => ringLands(hit) && orbitSpeedMoves(hit.orbit, line));
      const reader = line && (readers.find((hit) => hit.projectileSpeed?.lines?.length && hit.projectileSpeed.sources?.some((source) => String(source.text).trim() === line)) || ring);
      if (!reader) continue;
      affix.parts = affix.parts.map((entry) => entry === speed ? { ...entry, status: "In calc", reason: reader === ring ? `Projectile Speed on you sets how fast the blades of ${reader.name || "your skill"} circle` : `Projectile Speed on you adds damage to ${reader.name || reader.skill || "a hit of yours"} through ${reader.projectileSpeed.lines[0].source || "a Projectile Speed conversion"}` } : entry);
      affix.status = moduleAffixStatus(affix.parts);
      affix.reason = affix.parts.map((entry) => `${entry.status}: ${entry.reason}`).join(" · ");
    }
  }
  return modules;
}

/**
 * The Minion-model entries of the module affixes on a Minion's summon setups ({ kind, value, … } like src/minion-damage-model.js
 * lines): parsed with its classifier (`classify`), Ailment Protocol's (1 + X%)^types and Overclock Composition's additional
 * Cooldown Recovery Speed built here. One copy per affix id across the Minion's setups.
 */
export function moduleMinionEntries(setups = [], { classify, enemyAilments = [], profile = null } = {}) {
  const out = [], seen = new Set();
  const context = moduleMinionContext(profile);
  for (const setup of setups) for (const record of setup.moduleAffixes || []) {
    if (seen.has(record.affix)) continue;
    seen.add(record.affix);
    const reading = moduleAffixReading(record, context);
    const source = `${setup.name}: ${record.name}`;
    for (const line of reading.minion) {
      if (line.ailmentTypes) {
        const types = [...new Set(enemyAilments)];
        const value = round(((1 + line.ailmentTypes / 100) ** types.length - 1) * 100);
        if (value) out.push({ kind: "additional", value, source, origin: "skill", text: `+${value}% additional damage (${record.name}: +${line.ailmentTypes}% per Ailment type on the dummy, multiplies; ${types.length}: ${types.join(", ")})` });
        continue;
      }
      if (line.cooldownAdditional) { out.push({ kind: "cooldownRecovery", value: line.cooldownAdditional, additional: true, source, origin: "skill", text: `+${line.cooldownAdditional}% additional Cooldown Recovery Speed for Minions (${record.name})` }); continue; }
      const parsed = classify ? classify(line.text) : null;
      if (parsed) out.push({ ...parsed, source, origin: "skill", text: `${line.text} (${record.name})` });
    }
  }
  return out;
}
