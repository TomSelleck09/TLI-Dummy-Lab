// "Copy Torch of Building code" (user request 2026-12-06): the open build as a Torch of Building "TOB1:" share code.
//
// Written from that planner's published format notes (docs/build-format.md, docs/share-code-format.md, read 2026-12-06); none of
// its code or tables is used (Torch of Building is GPL-3.0). The code holds two things:
//   - the format's build JSON, best effort: names and in-game line texts for the character level, hero and traits, skills and
//     supports, worn gear, talents, pacts, hero memories, slates and the follower (§3 to §12), read from the planner state and the
//     planner's own result (resolved skill board, item lines, pact and memory lines). What the format cannot hold, or what this
//     export does not write yet, is listed in `skipped`. Untested in Torch of Building itself.
//   - this planner's own build under one top-level key named after this tool (§14: "put it under one top-level key named after
//     your tool"; Torch of Building keeps unknown top-level keys): src/tob1-embedded.js TOB1_TOOL_KEY, { version, code }, the
//     build's compact code. Importing the code here restores exactly that build (src/tob1-import.js importTob1BuildAsync).
// No `reported` block (the format's DPS and ids are written by Torch of Building itself and dropped when it opens a code).
import { TOB1_TOOL_KEY, embeddedPlannerBlock } from "./tob1-embedded.js";
import { encodeTob1Build } from "./tob1-code.js";
import { GOD_SHAPE_INDEX, HERO_SLOT_LEVELS, MEMORY_RARITY_KEYS, SPARKS, TOB_SLOTS, TYPE_LABELS, formatCells, slotKeyFor } from "./tob1-import.js";
import { calculatePlanner } from "./planner.js";
import { corrosionRemovesBaseAffixes, missingBaseStatImplicits } from "./gear-base-stats.js";
import { splitJoinedLegendaryLines } from "./legendary-joined-lines.js";
import { splitStatSentences } from "./engine.js";
import { normalizePlannerState } from "./planner-state.js";
import { skillBoardRows } from "./skill-board-slots.js";
import { heroCatalogSs13 } from "./data/heroes/hero-catalog-ss13.js";
import { allHeroTraitsSs13 } from "./data/heroes/all-hero-traits-ss13.generated.js";
import { heroTraitTree, TREE_ROW_LEVELS } from "./hero-trait-tree.js";
import { slotTraitLevel } from "./hero-memory-rules.js";
import { activationMediumAffixLines, activationMediumLineConfigs, defaultProgressionSupportConfig, defaultSpecialSupportConfig, isActivationMedium, progressionSupportHasStars, progressionSupportText, progressionSupportTierData, specialSupportTierData } from "./data/skills/special-support-tiers-ss13.js";
import { orderedPactspiritNodes, pactspiritEffectsAtLevel, pactspiritLevel } from "./pactspirit-levels.js";
import { pactspiritTreesSs13 } from "./data/pacts/pactspirit-trees-ss13.js";
import { selenaScorchingBeamPactsSs13 } from "./data/pacts/selena-scorching-beam-ss13.js";
import { followers, followerRarities } from "./follower-model.js";
import { tartarusAffixes } from "./data/followers/tartarus-skill-affixes.generated.js";
import { craftedSlateShape, legendarySlateShapes } from "./slate-judgment.js";
import { slateCells } from "./slate-board.js";
import { GAME_SLATE_NAME_ALIASES } from "./slate-shape-ids.js";
import { NETHER_KING_GROWTH } from "./data/slates/nether-king-growth-ss14.js";
import { NEW_GOD } from "./data/slates/new-god-talents-ss14.js";
import { prismBaseEffect, prismHasMutatedCore, prismMutationCoreEffects } from "./prism-crafting.js";
import { rollValuesFromText, legendaryLineTemplates } from "./legendary-editor-model.js";
import { legendaryEntriesNamed, legendaryEntryForItem } from "./legendary-catalog.js";
import { corrodedLinesFor } from "./legendary-corroded-lines.js";
import { placeholderOptionForText, placeholderPool } from "./legendary-placeholder-pools.js";
import { corrosionPoolForItem, matchCorrosionEntry } from "./corrosion-implicit-options.js";
import { baseAffixTiersSs13 } from "./data/gear/base-affixes-ss13.generated.js";
import { canonicalCraftFamilyId, craftAffixCatalog, dropTierRowFamilies, duplicateCraftRows } from "./craft-affix-catalog.js";
import { ss14CraftRowFamilies } from "./data/gear/gear-affix-game-ids-ss14.generated.js";
import { towerSequencesSs13 } from "./data/gear/tower-sequences-ss13.generated.js";
import { beltBlendsSs13 } from "./data/gear/belt-blends-ss13.generated.js";
import { heroMemoryAffixesSs13 } from "./data/heroes/hero-memory-affixes-ss13.js";
import { memoryAffixTiersSs13 } from "./data/game-import-refdata-ss13.generated.js";
import { memoryScaledBaseStat } from "./hero-memory-rules.js";
import { statSignature } from "./game-log-import.js";
import { voraxCraftingSs13 } from "./data/gear/vorax-crafting-ss13.generated.js";
import { voraxLegendaryAffixPool } from "./vorax-legendary-pool.js";
import { isCorrodedTier, isGraftTier } from "./affix-tier-eligibility.js";
import { voraxFamilyMap, voraxGameFamily } from "./tob1-vorax.js";
import { supportProgressionSs13 } from "./data/skills/support-progression-ss13.generated.js";
import { kismetCatalogSs13 } from "./data/pacts/kismet-catalog-ss13.js";
import { lunarPhaseRevivedAffixDetailsSs13 } from "./data/heroes/memory-revival-details-ss13.js";
import { normalizeRevivedAffix, revivedAffixForMemoryType, revivedAffixTiers } from "./data/heroes/memory-revival-ss13.js";
import { exclusiveRevivalState, revivedAffixCounts } from "./hero-exclusive-revivals.js";
import { activeKismetSlotKeys, dualKismetCopies, kismetSlotApplies, kismetSlotTexts } from "./kismet-effects.js";
import { fateExtraSlots, fateSlotChoice } from "./fate-slot-unlocks.js";
import { isMaxActiveDivinityAffix } from "./candidate-sources.js";
import { JUDGMENT_OWN_BRAND_EFFECT_PERCENT, isActiveJudgment, scaleJudgmentAffix } from "./slate-judgment.js";

export { TOB1_TOOL_KEY };

const RANGE = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g;
const SLOT_NAMES = Object.fromEntries(Object.entries(TOB_SLOTS).map(([tob, ours]) => [ours, tob]));
const MEMORY_SLOT_BY_LEVEL = Object.fromEntries(Object.entries(HERO_SLOT_LEVELS).map(([slot, level]) => [level, slot]));
const KIND_BY_TYPE_LABEL = Object.fromEntries(Object.entries(TYPE_LABELS).map(([kind, label]) => [label, kind]));
const SHAPE_BY_GOD_INDEX = { 0: "S", 1: "L", 2: "Box", 3: "T" };
const DIVINITY_ALIASES = Object.fromEntries(Object.entries(GAME_SLATE_NAME_ALIASES).map(([game, ours]) => [ours, game]));
const DEFAULT_CONFIG = () => ({ flags: [], vars: {} });
const TALENT_SLOT_LABELS = ["main", "sub", "advanced", "advanced"];

// The format's line spelling: one modifier per line, " | " between the parts of one talent (the planner writes " · ").
// The planner's tables space a few lines ("+40 % …", "Blur . Interval"); the format writes the game's own spelling.
const tobLines = (text) => String(text ?? "").split("\n").map((line) => line.replace(/\s+·\s+/g, " | ").replace(/(\d) %/g, "$1%").replace(/\s+\.(?=\s|$)/g, ".").trim()).filter(Boolean);
const slug = (name) => String(name || "").trim().replace(/\s+/g, "_");
const keyOf = (setup) => setup?.setupKey || setup?.instanceId || setup?.name || "";
// "+(24–32)% Reaping Recovery Speed" / "+16% Cast Speed" → the format's family spelling "+#% Reaping Recovery Speed".
const familyOf = (label) => String(label || "").replace(RANGE, "#").replace(/-?\d+(?:\.\d+)?/g, "#");
const hasRange = (text) => new RegExp(RANGE.source).test(String(text || ""));
const roundValue = (value) => Math.round(Number(value) * 10000) / 10000;

function plannerFor(state, planner, skipped) {
  if (planner) return planner;
  try { return calculatePlanner(state); }
  catch (error) { skipped.push({ part: "build", item: "Skills, gear, pact and memory lines", reason: `the planner could not calculate the build (${error?.message || error}); only the parts the state holds directly were written` }); return null; }
}

// ---------------------------------------------------------------- hero, traits, memories

function heroPart(state, planner, idMap, build, skipped) {
  const hero = heroCatalogSs13.find((entry) => entry.id === state.hero?.selectedHeroId);
  if (!hero) { if (state.hero?.selectedHeroId) skipped.push({ part: "hero", item: state.hero.selectedHeroId, reason: "not in the hero catalog" }); return null; }
  // "Title|Name" (format notes §3): the title from the game's hero purchase names ("Berserker Rehan | Anger") when the id map is given.
  const purchase = idMap ? Object.values(idMap.heroPurchases || {}).find(([label, trait]) => String(trait).toLowerCase() === String(hero.trait).toLowerCase() && String(label).includes(hero.name)) : null;
  // The game's label can carry punctuation before the name ("Tide Whisper: Selena | Dance of the Deep"); the title is the words alone
  // (Torch of Building's own codes write "Tide Whisper|Selena").
  const title = purchase ? String(purchase[0]).split(/\s*\|\s*/)[0].replace(new RegExp(`\\s*${hero.name}$`), "").replace(/[\s:;,.\-–—]+$/u, "").trim() : "";
  build.hero = `${title}|${hero.name}`;
  const catalog = allHeroTraitsSs13[hero.id]?.traits || [];
  const base = catalog.find((trait) => trait.level === 1);
  const tree = heroTraitTree(hero.id);
  const levelAt = (level) => slotTraitLevel(state.hero, [slotKeyFor(hero.id, level), `level${level}`], 0, {});
  let picks = ["", "", ""], picksB = ["", "", ""], extra = [];
  if (tree) {
    const rows = state.hero.treeTraits?.[hero.id] || [];
    picks = TREE_ROW_LEVELS.map((_, index) => rows[index] || "");
    extra = rows.slice(3).filter(Boolean);
  } else {
    const dual = hero.id === "bing-creative-genius";
    TREE_ROW_LEVELS.forEach((level, index) => {
      const key = slotKeyFor(hero.id, level);
      if (dual) { picks[index] = state.hero.selectedTraits?.[`${key}:upper`] || ""; picksB[index] = state.hero.selectedTraits?.[`${key}:lower`] || ""; }
      else picks[index] = state.hero.selectedTraits?.[key] || "";
    });
  }
  const baseLevel = Number(planner?.heroMemories?.baseTraitLevel) || 1;
  const nodes = [];
  if (base) nodes.push({ name: base.name, level: baseLevel });
  picksB.forEach((name, index) => { if (name) nodes.push({ name, level: levelAt(TREE_ROW_LEVELS[index]) }); });
  picks.forEach((name, index) => { if (name) nodes.push({ name, level: levelAt(TREE_ROW_LEVELS[index]) }); });
  for (const name of extra) nodes.push({ name, level: 5 });
  if (extra.length) skipped.push({ part: "hero", item: `Fourth trait row: ${extra.join(", ")}`, reason: "written as a trait node at LV.5 (the format has no fourth pick)" });
  build.traits = { tree: slug(hero.trait), picks, picks_b: picksB, nodes };
  skipped.push({ part: "hero", item: "Trait levels from gear \"+N Hero Trait Level\" lines", reason: "trait node levels are the memory-derived levels; Torch of Building adds its own level lines" });
  return hero;
}

const MEMORY_LEVEL_CAPS = [10, 20, 30, 40, 50];
function memoryRarityIndex(memory) {
  const stored = MEMORY_RARITY_KEYS.indexOf(memory.rarity);
  if (stored >= 0) return stored;
  const level = Number(memory.enhancementLevel) || 1;
  const fit = MEMORY_LEVEL_CAPS.findIndex((cap) => cap >= level);
  return fit >= 0 ? fit : MEMORY_LEVEL_CAPS.length - 1;
}

function memoryLines(memory) {
  const out = [];
  if (memory.baseStat) out.push(memoryScaledBaseStat(memory.baseStat, memory.type, memory.enhancementLevel, memory.waxAndWane, memory.rarity));
  for (const [group, kind] of [["fixed", "Fixed Affix"], ["random", "Random Affix"]]) {
    (memory[`${group}Affixes`] || []).forEach((label, index) => {
      if (!label) return;
      const tier = memory[`${group}Tiers`]?.[index];
      const row = memoryAffixTiersSs13.find((item) => item.type === memory.type && item.kind === kind && item.tier === tier && statSignature(item.text) === statSignature(label));
      const roll = memory[`${group}Rolls`]?.[index];
      out.push(String(row?.text || label).replace(RANGE, (_, low, high) => String(Number.isFinite(Number(roll)) && roll !== null ? roll : Math.max(Number(low), Number(high)))));
    });
  }
  return out.flatMap(tobLines);
}

/**
 * A memory's revived affix as the format writes it: `text` is the affix's own text (a tiered affix's template with its range, a Lunar Phase
 * affix's "[Name] effect"), its lines joined by " | ", and `values` the roll. `lines` are the effect lines the engine reads, at the roll; none
 * for a revival that does not count here (another hero's, or a second revived memory). null for no affix text of its own.
 */
function revivalOf(memory, heroState) {
  if (!memory.revivedAffix) return null;
  const name = normalizeRevivedAffix(memory.revivedAffix), tiers = revivedAffixTiers(name), roll = memory.revivedRoll;
  const joined = (text) => tobLines(String(text).replace(/\s*\|\s*/g, " | ")).join(" | ");
  const template = tiers.length ? (tiers.find((entry) => entry.tier === memory.revivedTier) || tiers[0]).effect : lunarPhaseRevivedAffixDetailsSs13[name];
  if (!template) return null;
  const rolled = tiers.length && hasRange(template), value = rolled && roll !== null && roll !== undefined && Number.isFinite(Number(roll)) ? Number(roll) : null;
  const applies = revivedAffixCounts(heroState, memory) && exclusiveRevivalState(heroState, memory)?.applies !== false;
  const effect = tiers.length ? revivedAffixForMemoryType(name, memory.type, memory.revivedTier, value ?? Math.max(...[...template.matchAll(RANGE)].flatMap((match) => [Number(match[1]), Number(match[2])]))) : template;
  return { text: `${tiers.length ? "" : `[${name}] `}${joined(template)}`, values: value === null ? [] : [value], lines: applies ? tobLines(effect).filter((line) => !/^Hero Trait Exclusive:/i.test(line)) : [] };
}

const baseIndex = (memory) => heroMemoryAffixesSs13.filter((option) => option.type === memory.type && option.kind === "Base Stats").findIndex((option) => option.effect === memory.baseStat);
function memoryPart(state, planner, hero, build, skipped) {
  const heroState = state.hero || {};
  const inventory = heroState.memoryInventory || [];
  const lines = planner?.heroMemories?.lines || [];
  const entries = [];
  const slotted = [];
  for (const level of TREE_ROW_LEVELS) {
    const id = [slotKeyFor(hero?.id, level), `level${level}`].map((key) => heroState.equippedMemoryIds?.[key]).find(Boolean);
    if (id) slotted.push([MEMORY_SLOT_BY_LEVEL[level], id, level]);
  }
  if (heroState.baseTraitMemoryId) slotted.push(["Base", heroState.baseTraitMemoryId, null]);
  for (const [slot, id, level] of slotted) {
    const memory = inventory.find((item) => item.id === id);
    if (!memory) continue;
    const ownLines = memoryLines(memory);
    if (!planner) skipped.push({ part: "hero", item: `${memory.type} (${slot})`, reason: "its lines need the planner's result; written without lines" });
    const affixes = (group) => (memory[`${group}Affixes`] || []).map((label, index) => (label ? { family: familyOf(label), tier: String(memory[`${group}Tiers`]?.[index] ?? ""), values: hasRange(label) && Number.isFinite(Number(memory[`${group}Rolls`]?.[index])) ? [Number(memory[`${group}Rolls`][index])] : [] } : null)).filter(Boolean);
    const entry = {
      slot, name: memory.type || memory.name, lines: ownLines,
      trait_level_bonus: level ? slotTraitLevel(heroState, [slotKeyFor(hero?.id, level), `level${level}`], 0, {}) : 1,
      // `base`: the base stat's place in the memory type's list (the planner's list is the game's order: Origin Intelligence 2,
      // Discipline Max Energy Shield 4, Progress Movement Speed 2, as the user's own code has them).
      memory: { rarity: memoryRarityIndex(memory), level: Number(memory.enhancementLevel) || 1, ...(baseIndex(memory) >= 0 ? { base: baseIndex(memory) } : {}), fixed: affixes("fixed"), random: affixes("random") }
    };
    const revival = revivalOf(memory, heroState);
    if (revival) {
      entry.revival = { text: revival.text, values: revival.values };
      entry.lines = [...ownLines, ...revival.lines];
    }
    const revived = revival ? "" : memory.revivedAffix || (memory.waxAndWane ? "Wax and Wane" : memory.risingMoon ? "Rising Moon" : "");
    if (revived) {
      entry.revival = { text: `[${revived}]`, values: Number.isFinite(Number(memory.revivedRoll)) && memory.revivedRoll !== null ? [Number(memory.revivedRoll)] : [] };
      skipped.push({ part: "hero", item: `${entry.name}: revived affix ${revived}`, reason: "written by name only (its effect text is not written)" });
    }
    entries.push(entry);
  }
  if (entries.length) {
    build.hero_memories = entries;
    // The memory editor's inventory (format notes §10): each worn memory with an id, and the slot → id map.
    build.memory_inventory = entries.map(({ slot, ...rest }, index) => ({ id: index + 1, ...rest }));
    build.memory_equipped = Object.fromEntries(entries.map((entry, index) => [entry.slot, index + 1]));
  }
  const extra = inventory.length - slotted.length;
  if (extra > 0) skipped.push({ part: "hero", item: `${extra} memory(ies) in the memory inventory`, reason: "only worn memories are written" });
}

// ---------------------------------------------------------------- skills

function mediumFields(name, config) {
  const lines = activationMediumAffixLines(name);
  if (!lines) return null;
  const configs = activationMediumLineConfigs(name, config || {});
  const groups = [];
  lines.forEach((line, index) => { const last = groups[groups.length - 1]; if (line.choiceGroup && last && lines[last[0]].choiceGroup === line.choiceGroup) last.push(index); else groups.push([index]); });
  const lineTiers = [], values = [];
  let bonus = null;
  for (const group of groups) {
    const pick = group.find((index) => configs[index]?.tier != null);
    if (pick == null) { lineTiers.push("0"); continue; }
    lineTiers.push(String(configs[pick].tier));
    values.push(...(configs[pick].rolls || []).map(roundValue));
    if (group.length > 1) bonus = /Duration/i.test(lines[pick].options.find((option) => option.tier === configs[pick].tier)?.text || "") && !/Cooldown/i.test(lines[pick].options.find((option) => option.tier === configs[pick].tier)?.text || "") ? "duration" : "cooldown";
  }
  return { line_tiers: lineTiers, values, ...(bonus ? { bonus } : {}) };
}

// A gem level the format holds (1-21, notes §5: "the app allows 1-21").
function formatLevel(level, label, skipped) {
  const clamped = Math.max(1, Math.min(21, Math.round(level)));
  if (clamped !== level) skipped.push({ part: "skills", item: `${label} level ${level}`, reason: `written as ${clamped}: the format's levels are 1-21` });
  return clamped;
}

function supportCardLines(name) {
  const card = String(supportProgressionSs13[name]?.baseEffect || "").split("\n").map((line) => line.trim()).filter(Boolean);
  return card.filter((line) => !/^Supports\b/.test(line) && !/^This skill can only be installed/.test(line) && !/^\+\d+(?:\.\d+)?% additional damage for the supported skill$/.test(line));
}

function supportEntry(support, config, skipped, label) {
  const name = support.name;
  const entry = { name };
  if (isActivationMedium(name)) {
    const fields = mediumFields(name, config);
    if (fields) Object.assign(entry, fields);
    if (Number.isFinite(Number(support.baseLevel ?? support.level)) && Number(support.baseLevel ?? support.level) !== 20) entry.level = formatLevel(Number(support.baseLevel ?? support.level), `${label}: ${name}`, skipped);
    return entry;
  }
  const special = specialSupportTierData(name), progression = progressionSupportTierData(name);
  if ((special || (progression && progressionSupportHasStars(name))) && (config?.tier == null)) {
    const own = support.tier != null ? { tier: support.tier, stars: support.stars, roll: support.roll, rolls: support.rolls } : null;
    config = { ...(special ? defaultSpecialSupportConfig(name) : defaultProgressionSupportConfig(name)), ...(config || {}), ...(own || {}) };
    if (config.tier == null) config = { ...config, tier: special ? (special.find((entry) => entry.tier === 0) || special[0]).tier : progression?.[0]?.tier };
  }
  if (special || (progression && progressionSupportHasStars(name))) {
    const stars = Math.max(1, Math.min(5, Math.round(Number(config?.stars) || 1)));
    entry.stars = stars;
    if (config?.tier != null) entry.tier = String(config.tier);
    if (special) {
      const tier = special.find((candidate) => candidate.tier === config?.tier) || special.find((candidate) => candidate.tier === 0) || special[0];
      const roll = Number.isFinite(Number(config?.roll)) ? Number(config.roll) : tier.max;
      entry.values = [roundValue(roll)];
      // "additional damage for every channeled stack" → "+5.5% additional damage for the supported skill for every channeled stack".
      const effect = /for the supported skill/.test(tier.effect) ? tier.effect : /\s(for every|for each)\s/.test(tier.effect) ? tier.effect.replace(/\s(for every|for each)\s/, " for the supported skill $1 ") : `${tier.effect} for the supported skill`;
      entry.lines = [...supportCardLines(name), `+${roundValue(roll)}% ${effect}`].flatMap(tobLines);
    } else {
      const text = progressionSupportText(name, config || {});
      entry.values = (config?.rolls || []).map(roundValue);
      entry.lines = [...supportCardLines(name), ...(text ? text.split(" | ").map((line) => line.trim()).filter(Boolean) : [])].flatMap(tobLines);
    }
    skipped.push({ part: "skills", item: `${label}: ${name} lines`, reason: "written from the planner's tier tables; their wording is untested in Torch of Building" });
    return entry;
  }
  const level = Number(support.baseLevel ?? support.level);
  if (Number.isFinite(level) && level !== 20) entry.level = formatLevel(level, `${label}: ${entry.name}`, skipped);
  return entry;
}

function supportSlots(setup, state, skipped, label) {
  const key = setup.itemGranted?.supportsKey || setup.supportsKey || keyOf(setup);
  const supports = (setup.supports || []).filter((support) => support?.name && !support.granted && support.enabled !== false);
  const order = state.skills?.supportOrder?.[key] || [];
  const slots = [null, null, null, null, null];
  const placed = new Set();
  // The saved socket order first (supportOrder: names by socket), then the rest into the free sockets in list order.
  supports.forEach((support, index) => { const at = order.indexOf(support.name); if (at >= 0 && at < 5 && !slots[at]) { slots[at] = support; placed.add(index); } });
  supports.forEach((support, index) => { if (placed.has(index)) return; const at = slots.indexOf(null); if (at >= 0) { slots[at] = support; placed.add(index); } else skipped.push({ part: "skills", item: `${label}: ${support.name}`, reason: "more than 5 supports on the skill" }); });
  const granted = (setup.supports || []).filter((support) => support?.granted);
  if (granted.length) skipped.push({ part: "skills", item: `${label}: granted supports ${granted.map((support) => support.name).join(", ")}`, reason: "an item or trait grants them; Torch of Building reads them from the item or trait lines" });
  return slots.map((support) => (support ? supportEntry(support, state.skills?.specialSupportConfigs?.[`${key}:${support.name}`], skipped, label) : null));
}

function skillsPart(state, planner, build, skipped) {
  if (!planner?.activation?.setups) { skipped.push({ part: "skills", item: "Skills", reason: "they need the planner's resolved skill board" }); build.skills = { main: "", active: [null, null, null, null, null], passive: [null, null, null, null] }; return; }
  const setups = planner.activation.setups;
  const row = (shown, own, tab, index) => {
    const label = `${tab === "auras" ? "Passive" : "Skill"} ${index + 1}`;
    // A hero trait's skill over the row (Youga's Selves of All Realms) is written as the board shows it, with its own supports (this
    // planner moves a hand-placed copy's supports to the trait on import: src/trait-granted-skills.js); the row's replaced skill is not.
    if (shown?.traitGranted && own && own !== shown) skipped.push({ part: "skills", item: `${label}: ${own.name}`, reason: `replaced on the board by ${shown.name} (hero trait ${shown.traitGranted.trait || ""})`.trim() });
    const setup = shown;
    if (!setup) return null;
    const entry = { name: setup.name };
    if (setup.itemGranted?.item) entry.granted_by = setup.itemGranted.item;
    const level = Number(setup.itemGranted?.level ?? setup.baseLevel);
    if (Number.isFinite(level) && level !== 20) entry.level = formatLevel(level, `${label}: ${entry.name}`, skipped);
    if (tab === "auras") entry.enabled = setup.enabled !== false;
    entry.supports = supportSlots(setup, state, skipped, label);
    return entry;
  };
  const rows = (tab) => { const own = skillBoardRows(setups, state.skills?.boardSlots, tab); return skillBoardRows(setups, state.skills?.boardSlots, tab, { traitGrants: true }).map((setup, index) => row(setup, own[index], tab, index)); };
  const active = rows("skills");
  const passive = rows("auras");
  build.skills = { main: active[0]?.name || planner.mainSkill?.name || "", active, passive };
}

// ---------------------------------------------------------------- gear

// Worn gear (format notes §6): `inventory` (integer ids, the item type's slot: "Ring" for both rings) + `equipped` (slot → id), and
// `items` the same entries with their worn slot. Each item carries its `craft` block, the editor data that makes Torch of Building show
// a real item rather than a custom one: crafted items { kind "crafted", base, type, ilvl, corrosion, base_affixes, prefixes, suffixes,
// tower, blending }, legendaries { kind "legendary", corrosion, legendary { name, lines, choices, mutation } }. Ids, tiers and templates
// come from the planner's own tables (the inverse of src/tob1-import.js); the user's real code was read as a shape reference only.
const ITEM_ORDER = ["helmet", "mainHand", "secondaryHand", "chest", "necklace", "leftRing", "rightRing", "belt", "gloves", "boots"];
const INVENTORY_SLOT = { leftRing: "Ring", rightRing: "Ring" };
// The values a line holds in its template's ranges, in order (none for a template without ranges); null when the line is not it.
const valuesFor = (template, text) => {
  if (!template || text == null) return null;
  // The line as stored, "N%" / "N %" either way, and without a "+" that a range with no sign does not carry ("(-20–40) % Blur Effect").
  const forms = [text, String(text).replace(/(\d)%/g, "$1 %"), String(text).replace(/(\d) %/g, "$1%")];
  if (/^\(/.test(String(template))) forms.push(...forms.map((form) => String(form).replace(/^\+(?=\d)/, "")));
  for (const candidate of forms) { const values = rollValuesFromText(template, candidate); if (values) return values.map(roundValue); }
  return null;
};
// The format's craft affix id: family × 100 + tier, T0+ as 80 (share-code notes), read back by the importer's craftFamilyTier. A
// planner family named by the game's row table (ss14CraftRowFamilies) takes its row's family and number.
export function formatFamily(familyId, tier) {
  const row = [...Object.entries(ss14CraftRowFamilies), ...Object.entries(dropTierRowFamilies), ...Object.entries(duplicateCraftRows)].find(([, [family, rowTier]]) => family === familyId && String(rowTier) === String(tier));
  if (row) return { family: Number(row[0].slice(0, 7)), tier: String(Number(row[0].slice(7))) };
  const match = String(familyId).match(/^(?:prefix|suffix)-(\d{7})$/);
  return match ? { family: Number(match[1]), tier: tier === "0+" ? "80" : String(tier) } : null;
}
// A line of `lines` (or two joined) that fills `template`: { values, at } or null.
function lineFill(template, lines) {
  for (let at = 0; at < lines.length; at += 1) {
    for (const text of [lines[at], `${lines[at]}\n${lines[at + 1] ?? ""}`]) { const values = valuesFor(template, text); if (values) return { values, at }; }
  }
  return null;
}

function craftedCraft(item, label, skipped) {
  const craft = { kind: "crafted", base: item.name, type: item.base, ilvl: Number(item.itemLevel ?? item.level) || 100 };
  if (item.corrosionModifiers?.length) skipped.push({ part: "gear", item: `${label}: corrosion line ${item.corrosionModifiers.join(" / ")}`, reason: "the format's craft block for a crafted item's corrosion is not described; the line is in the item's lines" });
  else craft.corrosion = "none";
  // Base affixes: the base type's template of that tier whose ranges hold the line.
  const tiers = baseAffixTiersSs13[item.base] || {};
  craft.base_affixes = (item.baseAffixModifiers || []).map((text, index) => {
    const tierId = String(item.baseAffixTierIds?.[index] ?? "");
    const templates = Object.keys(tiers).filter((template) => !tierId || String(tiers[template]) === tierId);
    const hit = templates.map((template) => ({ template, values: valuesFor(template, text) })).find((fit) => fit.values);
    if (!hit) { skipped.push({ part: "gear", item: `${label}: base affix ${text}`, reason: "no base affix template of its tier holds it; written with its text" }); return { text, values: [] }; }
    // A two-line base affix joined with " | ", the form Torch of Building's own codes write ("Main Skill is supported by Lv. 10 Quick
    // Return | Main Skill is supported by Lv. 10 Critical Strike Damage Increase"); the importer reads both forms.
    return { text: hit.template.replace(/\n/g, " | "), values: hit.values };
  });
  const prefixes = [], suffixes = [];
  let prefixAt = 0, suffixAt = 0;
  (item.craftAffixFamilyIds || []).forEach((stored, index) => {
    const familyId = canonicalCraftFamilyId(item.base, stored);
    const group = String(familyId).startsWith("suffix-") ? "suffix" : "prefix";
    const text = group === "prefix" ? item.prefixModifiers?.[prefixAt++] : item.suffixModifiers?.[suffixAt++];
    const tier = String(item.craftAffixTierIds?.[index] ?? "");
    const family = (craftAffixCatalog[item.base]?.[group] || []).find((entry) => entry.id === familyId);
    const template = family?.tiers.find((entry) => entry.tier === tier)?.template;
    const id = formatFamily(familyId, tier);
    if (!id) { skipped.push({ part: "gear", item: `${label}: ${group} ${familyId}`, reason: "no game family id for it" }); return; }
    const values = valuesFor(template, text);
    if (!values) skipped.push({ part: "gear", item: `${label}: ${group} "${text}"`, reason: `its rolls could not be read against the T${tier} template; written without values` });
    (group === "prefix" ? prefixes : suffixes).push({ family: id.family, tier: id.tier, upgrade: 0, values: values || [] });
  });
  craft.prefixes = prefixes; craft.suffixes = suffixes;
  const lines = item.modifiers || [];
  const tower = item.towerSequenceId ? towerSequencesSs13.find((entry) => entry.id === item.towerSequenceId) : null;
  if (tower) craft.tower = { text: tower.modifier, values: lineFill(tower.modifier, lines)?.values || [] };
  const blend = item.beltBlendId ? beltBlendsSs13.find((entry) => entry.id === item.beltBlendId) : null;
  if (blend) { craft.blending = { text: blend.modifier, values: lineFill(blend.modifier, lines)?.values || [] }; skipped.push({ part: "gear", item: `${label}: blend`, reason: "written as { text, values } like the TOWER Sequence; the format's blend shape is not described (untested)" }); }
  return craft;
}

// A legendary's craft block: one entry per catalog line in catalog order ({ corroded, values }), the ring-slot line and "<Random …>"
// lines as `choices` ({ corroded, group, index, values }), corrosion "arrogance" (one corroded line) / "desecration" (two) /
// "mutation" (a base affix, `mutation` { text, values }) / "none".
function legendaryCraft(item, label, skipped) {
  const source = legendaryEntryForItem(item) || legendaryEntriesNamed(item.name)[0];
  if (!source) { skipped.push({ part: "gear", item: label, reason: "not in the legendary catalog; written as lines only" }); return null; }
  const corroded = corrodedLinesFor(source);
  const ours = item.legendaryModifiers || [];
  const corrodedPositions = new Set(item.corrodedModifierIndices || []);
  const used = new Set();
  const lines = [], choices = [], rewrite = new Map();
  source.modifiers.forEach((catalogLine, index) => {
    const templates = legendaryLineTemplates(source, index, corroded);
    let hit = null;
    for (let position = 0; position < ours.length && !hit; position += 1) {
      if (used.has(position)) continue;
      for (const template of templates) { const values = valuesFor(template, ours[position]); if (values) { hit = { position, template, values }; break; } }
    }
    if (hit) {
      used.add(hit.position);
      // The line as the game writes it: the template filled with its rolls (a range with no sign keeps none: "7% Blur Effect"), and a
      // line the planner's catalog joins split where the corroded form of the same line breaks it ("[Stealth Stab] …" / "+25% …").
      const filled = fillTemplateValues(hit.template, hit.values);
      rewrite.set(ours[hit.position], splitJoinedLine(filled, corroded[index], source.modifiers[index]));
    }
    const isCorroded = hit ? corrodedPositions.has(hit.position) : false;
    const values = hit?.values || [];
    // The ring-slot line (Folklore of Locking Fingers): a choice of the left (0) or right (1) Ring slot form.
    if (templates.some((template) => /left Ring slot/.test(template)) && templates.some((template) => /right Ring slot/.test(template))) {
      choices.push({ corroded: isCorroded, group: "<Ring Slot Line>", index: hit && /right Ring slot/.test(hit.template) ? 1 : 0, values });
      return;
    }
    const pool = placeholderPool(source.id, index);
    if (pool) {
      const option = hit ? placeholderOptionForText(source.id, index, ours[hit.position], isCorroded) : null;
      choices.push({ corroded: isCorroded, group: catalogLine, index: option ? pool.options.indexOf(option.option) : 0, values });
      skipped.push({ part: "gear", item: `${label}: ${catalogLine}`, reason: "written as a choice by the planner's pool order; untested in Torch of Building" });
      return;
    }
    if (!hit) skipped.push({ part: "gear", item: `${label}: line ${index + 1}`, reason: "no line of the item fits it; written with no values" });
    lines.push({ corroded: isCorroded, values });
  });
  const legendary = { name: source.name, lines, ...(choices.length ? { choices } : {}) };
  let corrosion = corrodedPositions.size >= 2 ? "desecration" : corrodedPositions.size === 1 ? "arrogance" : "none";
  if (corrodedPositions.size >= 2) skipped.push({ part: "gear", item: `${label}: corrosion`, reason: "two corroded lines written as \"desecration\" (the format's word for it is not documented)" });
  if (item.corrosionModifiers?.length) {
    const pool = corrosionPoolForItem(item);
    const match = matchCorrosionEntry(pool, item.corrosionModifiers[0]);
    if (match) { corrosion = "mutation"; legendary.mutation = { text: pool[match.index].label, values: match.values.map(roundValue) }; }
    else skipped.push({ part: "gear", item: `${label}: corrosion line ${item.corrosionModifiers[0]}`, reason: "not in the base's corrosion pool; written in the item's lines only" });
  }
  return { craft: { corrosion, kind: "legendary", legendary }, rewrite };
}

const fillTemplateValues = (template, values) => { let at = 0; return String(template).replace(RANGE, () => String(values[at++] ?? "")); };
const lineShape = (text) => String(text).replace(RANGE, "#").replace(/[+-]?\d+(?:\.\d+)?/g, "#").replace(/\s*%/g, "%").replace(/\s+/g, " ").trim().toLowerCase();
// A filled catalog line the planner keeps joined with spaces is split before each part the corroded form puts on a line of its own,
// when the parts cover the whole line; otherwise it stays as it is.
function splitJoinedLine(filled, corrodedTemplate, normalTemplate) {
  if (String(filled).includes("\n") || !corrodedTemplate || !String(corrodedTemplate).includes("\n") || String(normalTemplate).includes("\n")) return [filled];
  const words = String(filled).split(" ");
  const pieces = [];
  let start = 0;
  for (const part of String(corrodedTemplate).split("\n")) {
    if (start >= words.length) break;
    const want = lineShape(part);
    let end = -1;
    for (let stop = start + 1; stop <= words.length; stop += 1) if (lineShape(words.slice(start, stop).join(" ")) === want) { end = stop; break; }
    if (end < 0) break;
    pieces.push(words.slice(start, end).join(" "));
    start = end;
  }
  return pieces.length >= 2 && start === words.length ? pieces : [filled];
}

function itemTexts(item) {
  const modifiers = [...(item.modifiers || [])];
  if (corrosionRemovesBaseAffixes(item)) for (const line of item.baseAffixModifiers || []) { const at = modifiers.indexOf(line); if (at >= 0) modifiers.splice(at, 1); }
  return [...modifiers, ...missingBaseStatImplicits(item), ...(item.legendaryBaseLines || []), ...(item.corrosionModifiers || [])];
}

function voraxCraft(item, label, skipped, idMap) {
  const base = voraxCraftingSs13.bases.find((entry) => entry.id === item.baseId || entry.name === item.name || entry.name === item.base);
  if (!base) { skipped.push({ part: "gear", item: label, reason: "not a Vorax base of the planner's tables; written as lines only" }); return null; }
  if (!voraxFamilyMap(base.name, idMap)) { skipped.push({ part: "gear", item: label, reason: "no game family numbers for its Vorax base; written as lines only" }); return null; }
  const craft = { kind: "vorax", type: base.name, base: "", ilvl: Number(item.itemLevel ?? item.level) || 100, corrosion: "none" };
  craft.base_affixes = (item.baseAffixModifiers || []).map((text, index) => {
    const tierId = String(item.baseAffixTierIds?.[index] ?? "");
    const options = (voraxCraftingSs13.baseAffixes[base.name] || []).filter((option) => !tierId || String(option.tier) === tierId);
    const hit = options.map((option) => ({ option, values: valuesFor(option.modifier, text) })).find((fit) => fit.values);
    if (!hit) skipped.push({ part: "gear", item: `${label}: base affix ${text}`, reason: "no Vorax base affix of its tier holds it; written with its text" });
    return hit ? { text: hit.option.modifier, values: hit.values } : { text, values: [] };
  });
  const prefixCount = (item.prefixModifiers || []).length;
  const prefixes = [], suffixes = [], organLines = [], organTexts = [], craftLines = { prefix: [], suffix: [] };
  const donors = voraxLegendaryAffixPool(base.name);
  let donorName = null, unwritten = 0;
  (item.craftAffixFamilyIds || []).forEach((familyId, index) => {
    const side = index < prefixCount ? "prefix" : "suffix";
    const at = side === "prefix" ? index : index - prefixCount;
    const text = (side === "prefix" ? item.prefixModifiers : item.suffixModifiers)?.[at];
    const tier = String(item.craftAffixTierIds?.[index] ?? "");
    const donor = item.craftAffixLegendary?.[index] || isGraftTier(tier) ? donors.find((family) => family.id === familyId) : null;
    if (donor) {
      if (donorName && donorName !== donor.donor) skipped.push({ part: "gear", item: `${label}: ${text}`, reason: `a second donor (${donor.donor}) beside ${donorName}; the format's organ names one legendary` });
      donorName = donorName || donor.donor;
      const line = tobLines(text).join(" ");
      const form = donor.tiers.find((entry) => entry.tier === tier) || donor.tiers[0];
      organLines.push({ at, side, corroded: isCorrodedTier(form), text: line, resolved: [line], values: valuesFor(form.template, text) || [] });
      organTexts.push(text);
      return;
    }
    const game = voraxGameFamily(base.name, familyId, tier, idMap);
    if (!game) { unwritten += 1; skipped.push({ part: "gear", item: `${label}: ${side} ${familyId}`, reason: "no game family number for it; the item is written as lines only" }); return; }
    const family = (voraxCraftingSs13.affixes[base.name]?.[side] || []).find((entry) => entry.id === familyId);
    const values = valuesFor(family?.tiers.find((entry) => entry.tier === tier)?.template, text);
    (side === "prefix" ? prefixes : suffixes).push({ family: game.family, tier: game.tier, upgrade: 0, values: values || [] });
    craftLines[side].push(text);
  });
  // A craft block missing an affix would leave its row empty: then the item is written as lines only.
  if (unwritten) return null;
  craft.prefixes = prefixes; craft.suffixes = suffixes;
  if (organLines.length) craft.organ = { legendary: donorName, lines: organLines };
  // A corroded Vorax item: the corroded affixes are written (a T0+ as tier "80", an organ line's `corroded`), but the format notes give no
  // value of `corrosion` for Vorax Corrosion and no code seen has one, so the field keeps the "none" every code's Vorax item carries.
  if ((item.craftAffixTierIds || []).some((tier) => isCorrodedTier(tier))) { skipped.push({ part: "gear", item: `${label}: Vorax Corrosion`, reason: "the format's name for a Vorax item's corrosion is not described; its corroded affixes are written with their tiers" }); }
  // A Vorax Waist can hold a belt blend: written as on a crafted belt and kept in the lines (it was left out of both).
  const blend = item.beltBlendId ? beltBlendsSs13.find((entry) => entry.id === item.beltBlendId) : null;
  const blendText = blend ? (item.modifiers || []).find((text) => valuesFor(blend.modifier, text)) || blend.modifier : null;
  if (blend) { craft.blending = { text: blend.modifier, values: valuesFor(blend.modifier, blendText) || [] }; skipped.push({ part: "gear", item: `${label}: blend`, reason: "written as { text, values } like the TOWER Sequence; the format's blend shape is not described (untested)" }); }
  const order = [...(item.implicitModifiers || []), ...(item.baseAffixModifiers || []), ...craftLines.prefix, ...craftLines.suffix, ...organTexts, ...(blendText ? [blendText] : [])];
  // The organ entry is one line per row; the item's `lines` split a two-line grafted affix like every other line.
  return { craft, order };
}

function gearPart(state, planner, build, skipped, idMap = null) {
  const disabled = new Set(state.disabledEquipmentSlots || []);
  // The worn items as they are: candidateItems lack a Vorax item's grafts that are off (src/vorax-graft-rule.js), which are still on the item.
  const whole = new Map((planner?.equipment?.inactiveGrafts ? planner.equipment.allItems : []).map((item) => [item.slot, item]));
  // A second worn Vorax item counts for nothing (src/one-vorax.js) but is still worn in the build: it is written too.
  const extra = new Set((planner?.extraVorax || []).map((entry) => entry.slot));
  const candidates = planner?.equipment?.candidateItems?.map((item) => whole.get(item.slot) || item).concat(planner.equipment.allItems.filter((item) => extra.has(item.slot))) || Object.entries(state.equipmentOverrides || {}).map(([slot, item]) => ({ ...item, slot }));
  const bySlot = new Map(candidates.filter((item) => item?.name && !disabled.has(item.slot)).map((item) => [item.slot, item]));
  const inventory = [], equipped = {}, items = [];
  for (const slotKey of [...ITEM_ORDER, ...[...bySlot.keys()].filter((key) => !ITEM_ORDER.includes(key))]) {
    const item = bySlot.get(slotKey);
    if (!item) continue;
    const slot = SLOT_NAMES[slotKey];
    if (!slot) { skipped.push({ part: "gear", item: `${item.name} (${slotKey})`, reason: "not a gear slot of the format" }); continue; }
    // The stored item (craft fields) where the state has it, the planner's candidate for its lines.
    const stored = { ...item, ...(state.equipmentOverrides?.[slotKey] || {}), slot: slotKey };
    const label = `${slot}: ${item.name}`;
    let craft = null, rewrite = new Map(), voraxOrder = null;
    try {
      if (stored.rarity === "legendary" || Array.isArray(stored.legendaryModifiers)) ({ craft, rewrite } = legendaryCraft(stored, label, skipped) || { craft: null, rewrite: new Map() });
      else if (stored.rarity === "vorax" || /^Vorax\b/.test(stored.name)) { const vorax = voraxCraft(stored, label, skipped, idMap); if (vorax) { craft = vorax.craft; voraxOrder = vorax.order; } }
      else if (Array.isArray(stored.craftAffixFamilyIds) && craftAffixCatalog[stored.base]) craft = craftedCraft(stored, label, skipped);
      else skipped.push({ part: "gear", item: label, reason: "no craft data in the planner for it; written as lines only" });
    } catch (error) { craft = null; skipped.push({ part: "gear", item: label, reason: `its craft data could not be written (${error?.message || error}); written as lines only` }); }
    const id = inventory.length + 1;
    // The base's own lines first, as Torch of Building lists an item (the planner keeps a legendary's implicits after its lines).
    const own = itemTexts(item);
    const implicit = new Set(stored.implicitModifiers || []);
    const lines = (voraxOrder || [...own.filter((text) => implicit.has(text)), ...own.filter((text) => !implicit.has(text))]).flatMap((text) => (rewrite.get(text) || [splitJoinedLegendaryLines(text)]).flatMap(tobLines).flatMap(splitStatSentences));
    const entry = { id, slot: INVENTORY_SLOT[slotKey] || slot, name: item.name, lines, ...(craft ? { craft } : {}), ...(Number(stored.energy) > 0 ? { energy: Number(stored.energy) } : {}) };
    inventory.push(entry);
    equipped[slot] = id;
    items.push({ ...entry, slot });
  }
  build.inventory = inventory;
  build.equipped = equipped;
  // `items` in worn-slot name order, as Torch of Building writes them (its `equipped` keys sorted).
  build.items = items.sort((a, b) => (a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0));
  const spare = (state.equipmentInventory || []).length - inventory.length;
  if (spare > 0) skipped.push({ part: "gear", item: `${spare} unworn item(s) in the inventory`, reason: "only worn items are written" });
}

// ---------------------------------------------------------------- talents

function talentPart(state, planner, build, skipped) {
  const talents = state.talents || {};
  const trees = talents.selectedTrees || [];
  const captured = talents.useCapturedRanks || !Object.keys(state.talentRanks || {}).length;
  // The planner's own talent lines carry each allocated node's coordinate and rank ("<Tree> talent (c,r)", multiplier = rank).
  const fromLines = new Map();
  if (captured) for (const line of planner?.modifierTexts || []) {
    const match = line.origin === "talent" && !line.reflectedFrom ? String(line.source).match(/^(.*) talent \((\d+),(\d+)\)$/) : null;
    if (match) fromLines.set(`${match[1]}:${match[2]},${match[3]}`, Number(line.multiplier) || 1);
  }
  const ranks = captured ? Object.fromEntries(fromLines) : state.talentRanks || {};
  build.talents = [0, 1, 2, 3].map((index) => {
    const tree = trees[index];
    if (!tree) return { board: "", core: [], nodes: [], slot: TALENT_SLOT_LABELS[index] };
    const nodes = Object.entries(ranks).filter(([key, rank]) => key.startsWith(`${tree}:`) && Number(rank) > 0).map(([key, rank]) => {
      const [column, row] = key.slice(tree.length + 1).split(",").map(Number);
      return [column, row, Number(rank)];
    }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const core = Object.entries(talents.coreSelections || {}).filter(([key]) => key.startsWith(`${tree}:`)).sort(([a], [b]) => Number(a.split(":").pop()) - Number(b.split(":").pop())).map(([, name]) => name).filter(Boolean);
    const page = { board: slug(tree), core, nodes, slot: TALENT_SLOT_LABELS[index] };
    const prism = (talents.prismInventory || []).find((item) => item.id === talents.installedPrisms?.[tree]);
    const at = String(talents.installedPrismNodes?.[tree] || "").split(",").map(Number);
    if (prism && at.length === 2 && at.every(Number.isFinite)) {
      if (prism.type === "inverse") page.inverse = { name: "Inverse Image", slot: at, ...Object.fromEntries(Object.entries(prism.inverseRolls || {}).filter(([, value]) => Number.isFinite(Number(value))).map(([kind, value]) => [kind, Number(value)])) };
      else {
        // An Ethereal Prism (format notes §7): `core` and `core_replace` / `core_add` (the core's lines), `area` ("CxR"), `slot2` /
        // `slot3` (the rare and legendary affix texts). Haze's base affix is its `core_add`.
        const coreBase = prism.base && !["Haze", "Phantasmagoria"].includes(prism.base) ? prism.base : null;
        const mutated = prismHasMutatedCore(prism);
        const coreLines = prism.base === "Haze" ? String(prism.baseAffix || "").split(/;\s*|\s·\s/).map((line) => line.trim()).filter(Boolean)
          : coreBase ? String(prismMutationCoreEffects.get(coreBase) || "").split(/;\s*/).map((line) => line.trim()).filter(Boolean) : [];
        const area = String(prism.radiusAffix || "").match(/(\d+)\s*x\s*(\d+)/i);
        page.prism = {
          // `rarity` legendary with a legendary affix, else rare (the user's own code: a base Ethereal Prism is "rare"; provisional).
          name: `Ethereal Prism: ${prism.base}`, rarity: prism.legendaryAffix ? "legendary" : "rare", slot: at, base_text: prismBaseEffect(prism.type, prism.base, prism.legendaryAffix, prism.baseAffix), base_values: [], lines: [],
          ...(coreBase ? { core: coreBase } : {}), ...(coreLines.length ? { [mutated || prism.base === "Haze" ? "core_add" : "core_replace"]: coreLines } : {}),
          ...(area ? { area: `${area[1]}x${area[2]}` } : {}), ...(prism.rareAffix ? { slot2: prism.rareAffix } : {}), ...(prism.legendaryAffix ? { slot3: prism.legendaryAffix } : {})
        };
        if (coreBase && !page.core.includes(coreBase)) page.core.push(coreBase);
      }
      skipped.push({ part: "talents", item: `${tree}: ${prism.type === "inverse" ? "Inverse Image" : `Ethereal Prism ${prism.base}`} lines`, reason: "written in the planner's own wording (area, affix texts, rolls); untested in Torch of Building" });
    }
    return page;
  });
  if (captured) skipped.push({ part: "talents", item: "Talent ranks", reason: "the build reads captured talent ranks; the nodes were read from the planner's talent lines" });
}

// ---------------------------------------------------------------- pacts

// Torch of Building reads a pact's `lines` as written, so they hold what applies: a Dual Kismet's pair once and a lone copy never, without its
// "2 of this Kismet" header, and a Star Trail inside the values of the Micro Fates it boosts.
const FATE_NOTE_LINE = /of this Kismet on the same pact page|for the effects of Micro Fates in the same Pact Branch$/i;

/** A kismet slot as the format writes a Fate: { name, values }, with no values when every roll is its range's top. */
function fateEntry(fate) {
  const kismet = kismetCatalogSs13.find((entry) => entry.name === fate.name);
  const tops = (kismet?.affixes || []).flatMap((text) => [...String(text).matchAll(RANGE)].map((match) => Math.max(Number(match[1]), Number(match[2]))));
  const rolls = (fate.rolls || []).map(roundValue);
  return { name: fate.name, values: tops.length && rolls.length === tops.length && rolls.every((roll, at) => roll === tops[at]) ? [] : rolls };
}

/** The Undetermined Fate as the format writes it (Medium slots first, null for an empty one), or null when it is not on. */
function undeterminedFate(name, pacts, nodes) {
  const choice = fateSlotChoice(pacts.fateUnlocks?.[name]), destiny = nodes.findIndex((node) => node.ring === "destiny");
  if (!choice || pacts.nativeNodeQuantities?.[`${name}:${destiny}`] !== 1) return null;
  const slots = ["medium", "micro"].flatMap((kind) => fateExtraSlots(name, choice.id).filter((slot) => slot.kind === kind));
  const variant = [[choice.medium, "Medium"], [choice.micro, "Micro"]].filter(([count]) => count).map(([count, kind]) => `${count} ${kind}`).join(" + ");
  return { keys: slots.map((slot) => slot.key), entry: { variant, slots: slots.map((slot) => (pacts.kismetSlots?.[slot.key]?.name ? fateEntry(pacts.kismetSlots[slot.key]) : null)) } };
}

function pactLines(name, pacts, nodes, inner, middle) {
  const live = new Set(activeKismetSlotKeys(pacts, name)), copies = dualKismetCopies(pacts);
  const fateLines = (key) => (live.has(key) && kismetSlotApplies(pacts, key, copies) ? kismetSlotTexts(pacts, key).filter((text) => !FATE_NOTE_LINE.test(text)) : []);
  const on = (index) => pacts.nativeNodeQuantities?.[`${name}:${index}`] === 1;
  const out = [];
  const outer = nodes.findIndex((node) => node.ring === "outer");
  if (outer < 0 || on(outer)) out.push(...pactspiritEffectsAtLevel(name, pactspiritLevel(name, pacts.spiritLevels)).flatMap((text) => String(text).split(/\n|;\s*(?=[+-]?\d)/)));
  for (const index of [...inner, ...middle]) {
    const fate = pacts.kismetSlots?.[`${name}:${index}`];
    if (fate?.name) out.push(...fateLines(`${name}:${index}`));
    else if (on(index) && nodes[index].effect) out.push(...String(nodes[index].effect).split("\n"));
  }
  const destiny = nodes.findIndex((node) => node.ring === "destiny");
  if (destiny >= 0 && on(destiny) && !pacts.fateUnlocks?.[name]) out.push("+6% damage", "+6% Minion Damage");
  for (const key of undeterminedFate(name, pacts, nodes)?.keys || []) out.push(...fateLines(key));
  return out;
}

function pactPart(state, planner, build, skipped) {
  const pacts = state.pacts || {};
  const slotMode = Boolean(pacts.kismetSlotMode);
  const names = slotMode ? (pacts.selectedSpirits || []) : selenaScorchingBeamPactsSs13.pactspirits.map((spirit) => spirit.name).filter((name) => pacts.activeSpirits?.[name] !== false).slice(0, 3);
  const lines = planner?.modifierTexts || [];
  build.pactspirits = names.slice(0, 3).map((name) => {
    if (!name || pacts.activeSpirits?.[name] === false) return null;
    if (!pactspiritTreesSs13[name]) { skipped.push({ part: "pacts", item: name, reason: "not in the pact tree data" }); return null; }
    const nodes = orderedPactspiritNodes(pactspiritTreesSs13[name]);
    const inner = nodes.map((node, index) => (node.ring === "inner" ? index : -1)).filter((index) => index >= 0);
    const middle = nodes.map((node, index) => (node.ring === "mid" ? index : -1)).filter((index) => index >= 0);
    const fates = {};
    if (slotMode) for (const [key, fate] of Object.entries(pacts.kismetSlots || {})) {
      if (!key.startsWith(`${name}:`) || key.startsWith(`${name}:extra:`) || !fate?.name) continue;
      const index = Number(key.slice(name.length + 1));
      const position = inner.indexOf(index) >= 0 ? inner.indexOf(index) : middle.indexOf(index) >= 0 ? 6 + middle.indexOf(index) : -1;
      if (position < 0) { skipped.push({ part: "pacts", item: `${name}: ${fate.name}`, reason: "not on an inner or middle node" }); continue; }
      fates[String(position)] = fateEntry(fate);
    }
    const own = slotMode ? pactLines(name, pacts, nodes, inner, middle) : lines.filter((line) => (line.origin === "pact" && (line.source === name || line.source === `${name} node`)) || (line.origin === "kismet" && String(line.source).startsWith(`${name} · `))).map((line) => line.text);
    if (!planner && !slotMode) skipped.push({ part: "pacts", item: `${name} lines`, reason: "they need the planner's result; written without lines" });
    const open = slotMode ? undeterminedFate(name, pacts, nodes) : null;
    if (!open && pacts.fateUnlocks?.[name]) skipped.push({ part: "pacts", item: `${name}: Undetermined Fate`, reason: slotMode ? "its node is not allocated" : "the build uses the captured pact page" });
    return { kind: "pact", name, level: pactspiritLevel(name, pacts.spiritLevels), fates, ...(open ? { undetermined: open.entry } : {}), lines: own.flatMap(tobLines) };
  });
  while (build.pactspirits.length < 3) build.pactspirits.push(null);
  if (!slotMode) skipped.push({ part: "pacts", item: "Captured pact page (Kismets and fates)", reason: "the build uses the captured pact page; its lines are written, its fate slots are not" });
}

// ---------------------------------------------------------------- slates

const affixEffect = (value) => { const text = String(value || ""); const core = text.match(/Core Talent: ([^—]+?) — /); if (core) return null; const parts = text.split(": "); return parts.length >= 3 ? parts.slice(2).join(": ") : text; };
const affixTree = (value) => String(value || "").split(": ")[0];
const affixType = (value) => String(value || "").split(": ")[1] || "";
const sameCells = (a, b) => a.length === b.length && a.every(([c, r]) => b.some(([c2, r2]) => c === c2 && r === r2));

// The format's placement for a slate's board cells (slate-placement.md): `cell` the top left of the cells' bounding box; `rotation`
// 0-3 tried in that order, each with `flip` false then true, the first pose whose cells are these; the same search the format's own
// game-log reader uses, so a pose that several placements share (a Box, a T or Corner flipped) comes out as Torch of Building writes it.
// `cells` are the planner's (1-based), the format's are 0-based (src/tob1-import.js formatCells adds the 1).
export function formatPlacement(shapeName, cells, { rotations = [0, 1, 2, 3], flips = [false, true] } = {}) {
  const column = Math.min(...cells.map(([c]) => c)) - 1, row = Math.min(...cells.map(([, r]) => r)) - 1;
  for (const rotation of rotations) for (const flip of flips) if (sameCells(formatCells(shapeName, [column, row], rotation, flip), cells)) return { cell: [column, row], rotation, flip };
  return null;
}

// A Nether King's Divinity (slate-placement.md): `cell` the Source, Offspring at fixed offsets turned `rotation` quarter turns clockwise,
// one Offspring per Brand after the first; a Source on one of its divinity's four anchor cells takes that anchor's turn. The Source and
// turn are searched so the format's cells equal the planner's grown cells (0-based). Restated from the notes, not copied.
export const NETHER_KING_FORMAT = { Judgment: { offsets: [[0, -3], [3, -3]], anchor: [1, 4] }, Banishment: { offsets: [[1, -1], [2, -2]], anchor: [3, 5] }, Contamination: { offsets: [[0, 1], [0, -1]], anchor: null } };
const turnOffset = ([c, r], turns) => { let point = [c, r]; for (let index = 0; index < turns; index += 1) point = [-point[1], point[0]]; return point; };
export const turnCell = ([c, r], turns) => { let point = [c, r]; for (let index = 0; index < turns; index += 1) point = [5 - point[1], point[0]]; return point; };
export function netherKingFormatCells(divinity, source, rotation, brands) {
  const rule = NETHER_KING_FORMAT[divinity];
  const turns = rule.anchor ? rotation : 0;
  return [source, ...rule.offsets.slice(0, Math.max(0, Math.min(2, brands - 1))).map((offset) => { const [c, r] = turnOffset(offset, turns); return [source[0] + c, source[1] + r]; })];
}
export function netherKingPlacement(divinity, cells, brands) {
  const rule = NETHER_KING_FORMAT[divinity];
  if (!rule) return null;
  const zeroBased = cells.map(([c, r]) => [c - 1, r - 1]);
  const fits = [];
  for (const source of zeroBased) {
    for (const rotation of rule.anchor ? [0, 1, 2, 3] : [0]) {
      if (!sameCells(netherKingFormatCells(divinity, source, rotation, brands), zeroBased)) continue;
      // A Source on an anchor cell takes that anchor's turn in the format; elsewhere the slate keeps the turn it is given.
      const anchored = rule.anchor ? [0, 1, 2, 3].find((turn) => sameCells([turnCell(rule.anchor, turn)], [source])) : undefined;
      if (anchored !== undefined && anchored !== rotation) continue;
      fits.push({ cell: source, rotation, anchored: anchored !== undefined });
    }
  }
  // A Source on an anchor first: the game's Sources are its anchor cells (a full three-cell drawing also fits from its far end).
  const pick = fits.find((fit) => fit.anchored) || fits[0];
  return pick ? { cell: pick.cell, rotation: pick.rotation } : null;
}

const slateText = (value) => `${tobLines(affixEffect(value)).join(" | ")}${isMaxActiveDivinityAffix(value) ? "(Max Active Divinity: 1)" : ""}`;

function slatePart(state, idMap, build, skipped) {
  const slates = state.slates || {};
  const equipped = new Set(state.equippedSlateIds || []);
  const out = [];
  for (const slate of slates.inventory || []) {
    try { const entry = slateEntry(slate, slates, equipped, idMap, skipped); if (entry) out.push(entry); }
    catch (error) { skipped.push({ part: "slates", item: slate?.name || "Slate", reason: `it could not be written (${error?.message || error})` }); }
  }
  if (out.length) build.slates = out;
}

function slateEntry(slate, slates, equipped, idMap, skipped) {
  {
    const placement = equipped.has(slate.id) ? slates.placements?.[slate.id] : null;
    const label = slate.name || "Slate";
    let entry = null, formatShape = null, plannerShape = null, rotations, flips, ownBrandLines = null;
    const affixes = slate.affixes || [];
    if (slate.god === "Nether King") {
      const gameName = DIVINITY_ALIASES[slate.name] || slate.name;
      entry = { kind: "netherking", name: "Nether King's Divinity", slate: "Nether King's Divinity", shape: "Nether King", divinity: String(gameName).split(": ").pop(), fixed: (slate.affixGroups?.fixed || []).filter(Boolean).map(slateText), branded: (slate.affixGroups?.brand || slate.affixGroups?.random || []).filter(Boolean).map(slateText) };
      if (isActiveJudgment(slate)) ownBrandLines = (slate.affixGroups?.brand || []).filter(Boolean).map((value) => slateText(scaleJudgmentAffix(value, 0, JUDGMENT_OWN_BRAND_EFFECT_PERCENT)));
      if (slate.authorityEffect) entry.effect = slate.authorityEffect;
      plannerShape = legendarySlateShapes[slate.name];
    } else if (/-\d$/.test(String(slate.shape || "")) && slate.affixGroups) {
      formatShape = SHAPE_BY_GOD_INDEX[Number(String(slate.shape).split("-").pop())];
      entry = { kind: "god", god: slate.god, name: `${slate.god}'s Divinity (${formatShape})`, shape: formatShape, fixed: (slate.affixGroups.fixed || []).filter(Boolean).map(slateText), branded: (slate.affixGroups.random || []).filter(Boolean).map(slateText) };
      plannerShape = craftedSlateShape(slate.shape, slate.god, slate.god);
    } else if (slate.copyRule) {
      const side = Object.entries(SPARKS).find(([, [name, rule]]) => name === (slate.template || slate.name) && idMap && JSON.stringify(idMap.slateInfluences?.[rule]) === JSON.stringify(slate.copyRule))?.[0];
      if (!side) { skipped.push({ part: "slates", item: label, reason: "its copy side could not be worked out" }); return null; }
      formatShape = /Space Rift|Residence/.test(slate.template || slate.name) ? (slate.template || slate.name) : "1x1";
      entry = { kind: "sparks", name: slate.template || slate.name, slate: slate.template || slate.name, side, shape: formatShape };
      plannerShape = legendarySlateShapes[entry.name];
      if (entry.name === "Space Rift") rotations = [0];
    } else if (legendarySlateShapes[slate.template || slate.name]) {
      const name = slate.template || slate.name;
      // A New God talent belongs to no profession tree and the format's notes name no such talent: left out and said so (this planner's own build
      // inside the code keeps it).
      const newGod = affixes.filter((value) => affixTree(value) === NEW_GOD);
      for (const value of newGod) skipped.push({ part: "slates", item: `${label}: ${String(value).match(/Core Talent: ([^—]+?) — /)?.[1]?.trim() ?? value}`, reason: "a New God talent, which the format has no place for" });
      const cores = affixes.filter((value) => !newGod.includes(value)).map((value) => String(value).match(/Core Talent: ([^—]+?) — /)?.[1]?.trim()).filter(Boolean);
      entry = { kind: "legendary", name, slate: name, side: "", shape: name, mods: affixes.filter((value) => value && affixEffect(value) !== null).map((value) => ({ god: affixTree(value), kind: KIND_BY_TYPE_LABEL[affixType(value)] || "", name: "", text: slateText(value) })) };
      if (cores.length) { entry.core_talents = cores; entry.core_count = cores.length; }
      formatShape = name;
      plannerShape = legendarySlateShapes[name];
      if (name === "Space Rift") rotations = [0];
    } else { skipped.push({ part: "slates", item: label, reason: "not a slate kind the format holds" }); return null; }
    entry.lines = [...(entry.fixed || []), ...(ownBrandLines || entry.branded || []), ...(entry.mods || []).map((mod) => mod.text)].flatMap((text) => text.split(" | "));
    if (placement && plannerShape) {
      const cells = slateCells({ ...slate, shape: plannerShape }, placement).map((cell) => [cell.column, cell.row]);
      let place = null;
      if (entry.kind === "netherking") {
        place = netherKingPlacement(entry.divinity, cells, entry.branded.length);
        if (!place) {
          // The planner's own growth table's Source (src/data/slates/nether-king-growth-ss14.js), with no turn the format reproduces.
          const sources = NETHER_KING_GROWTH[slate.name]?.sources || {};
          const key = Object.keys(sources).find((source) => cells.some(([c, r]) => `${c},${r}` === source) && cells.every(([c, r]) => sources[source].some(([c2, r2]) => c === c2 && r === r2)));
          if (key) { const [c, r] = key.split(",").map(Number); place = { cell: [c - 1, r - 1] }; skipped.push({ part: "slates", item: `${label} rotation`, reason: "its cells match no Source and turn of the format's rule; written by its Source cell only" }); }
        }
      } else if (cells.length) place = formatPlacement(formatShape, cells, { rotations, flips });
      if (place) Object.assign(entry, place);
      else skipped.push({ part: "slates", item: `${label} placement`, reason: "its board cells could not be written in the format; written unplaced (inactive in Torch of Building)" });
    }
    return entry;
  }
}

// ---------------------------------------------------------------- follower

function followerPart(state, planner, build, skipped) {
  const saved = state.followers || {};
  const follower = followers.find((entry) => entry.id === saved.followerId);
  if (!follower) return;
  const rarity = followerRarities.find((entry) => entry.id === saved.rarity);
  // A species letter is "<species> Follower" ("Witch Rat Follower"); a ULT letter is the named follower's own name with its title, no
  // suffix (Torch of Building's own codes: "Selene Blade of the Silver Moon"), which is the planner's displayName.
  const ult = saved.rarity === "ult" || (follower.rarities || []).every((id) => id === "ult");
  const name = ult ? (follower.displayName || [follower.name, follower.title].filter(Boolean).join(" ")) : `${follower.displayName || follower.name} Follower`;
  const skill = (entry) => entry && entry.name ? { name: `${entry.name}${entry.tier ? ` ${entry.tier}` : ""}`, supports: (entry.affixes || []).filter(Boolean).map((affix) => tartarusAffixes.find((record) => record.id === affix.id)?.name).filter(Boolean) } : null;
  const skills = (saved.skills || []).map(skill);
  const ailments = [...new Set((planner?.follower?.lines || []).flatMap((line) => [...(line.markerTexts || []), line.text]).map((text) => String(text || "").match(/(?:^Inflicts|The Follower inflicts) (Ignite|Frostbite|Numbed|Trauma|Wilt|Freeze|Shock)\b/)?.[1]).filter(Boolean))].sort();
  build.follower = { name, ...(ailments.length ? { ailments } : {}), letter: { title: name, rarity: rarity?.name || "", slots: Math.max(0, skills.length - 1) }, innate: skills[0] || null, skills: skills.slice(1).filter(Boolean), custom_lines: [] };
  skipped.push({ part: "follower", item: "Follower lines on you (player_lines)", reason: "Torch of Building works them out from the letter and skills" });
}

// ---------------------------------------------------------------- export

/**
 * The format's build JSON for a planner state, plus this planner's own build under TOB1_TOOL_KEY. `planner` is the planner's result for
 * the state (calculated here when null); `idMap` (src/game-log-import.js loadGameIdMap) gives the hero title and the Sparks copy sides.
 * Returns { build, skipped: [{ part, item, reason }] }.
 */
/** The format's `slates` for a planner state alone (no planner result needed): { slates, skipped }. */
export function tob1SlatesForState(state, idMap = null) {
  const build = {}, skipped = [];
  slatePart(normalizePlannerState(state), idMap, build, skipped);
  return { slates: build.slates || [], skipped };
}

export async function exportTob1BuildWithReport(state, planner = null, { idMap = null } = {}) {
  const normalized = normalizePlannerState(state);
  const skipped = [];
  const result = plannerFor(normalized, planner, skipped);
  const build = { schema: 1 };
  if (Number.isFinite(Number(normalized.hero?.characterLevel))) build.character_level = Number(normalized.hero.characterLevel);
  else { build.character_level = 100; skipped.push({ part: "character", item: "Character level", reason: "the build stores none; written as 100, the level the planner reads it at" }); }
  // Each format part is best effort: one that fails is listed and left out, and the planner's own block below is always written.
  const guard = (part, fn) => { try { return fn(); } catch (error) { skipped.push({ part, item: `The ${part} part`, reason: `it could not be written (${error?.message || error})` }); return null; } };
  const hero = guard("hero", () => heroPart(normalized, result, idMap, build, skipped));
  guard("skills", () => skillsPart(normalized, result, build, skipped));
  guard("gear", () => gearPart(normalized, result, build, skipped, idMap));
  guard("talents", () => talentPart(normalized, result, build, skipped));
  guard("pacts", () => pactPart(normalized, result, build, skipped));
  guard("hero", () => memoryPart(normalized, result, hero, build, skipped));
  guard("slates", () => slatePart(normalized, idMap, build, skipped));
  guard("follower", () => followerPart(normalized, result, build, skipped));
  // Captured parts (the default Selena state's slates and memories) are not in the state's own lists, so they are not written.
  if (!build.slates?.length && (result?.modifierTexts || []).some((line) => line.origin === "slate" || line.coreCarrier === "slate")) skipped.push({ part: "slates", item: "Captured slates", reason: "the build reads captured slates, which the state does not hold as slates; not written" });
  if (!build.hero_memories?.length && (result?.heroMemories?.lines || []).length) skipped.push({ part: "hero", item: "Captured hero memories", reason: "the build reads captured memories, which the state does not hold as memories; not written" });
  build.config = DEFAULT_CONFIG();
  if (!build.prism_inventory) build.prism_inventory = [];
  skipped.push({ part: "config", item: "Combat conditions", reason: "the planner sets them itself (best case); Torch of Building's defaults are written" });
  // The block holds a hash of the format part written above, so a code changed in Torch of Building afterwards is read from that part.
  build[TOB1_TOOL_KEY] = await embeddedPlannerBlock(state, build);
  return { build, skipped };
}

/** The format's build JSON (see exportTob1BuildWithReport). */
export async function exportTob1Build(state, planner = null, options = {}) {
  return (await exportTob1BuildWithReport(state, planner, options)).build;
}

/** The "TOB1:" share code for a planner state: { code, build, skipped }. */
export async function exportTob1Code(state, planner = null, options = {}) {
  const { build, skipped } = await exportTob1BuildWithReport(state, planner, options);
  return { code: await encodeTob1Build(build), build, skipped };
}
