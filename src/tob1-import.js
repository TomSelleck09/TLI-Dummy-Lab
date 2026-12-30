// Import a Torch of Building build (the JSON inside a "TOB1:" share code, src/tob1-code.js) as a planner state.
//
// Written from that planner's published format notes (docs/build-format.md, docs/share-code-format.md and
// docs/slate-placement.md, read 2026-12-06) and the decoded JSON as data. None of its code or tables is used: Torch of Building
// is GPL-3.0. The game objects are resolved with the planner's own tables, the same ones "Import from game" uses
// (src/game-log-import.js: the game id map, the craft families, the talent, slate and Nether King ids).
//
// One rule everywhere: a game id from the code (`reported.loadouts[active].ids`, codes from Torch of Building 0.12.1 on) is used
// when the planner's own table knows it AND it agrees with the code's name or line text; otherwise the name or the line text
// (rolls read against the planner's templates, in range); otherwise the item is listed in the report, never guessed. The
// `reported` DPS numbers are never read. The top-level fields are the code's shown loadout (format notes §13); other loadouts are
// listed in the report.
//
// The result goes through validatePlannerState and normalizePlannerState, as an "Import from game" state does.
import { blankPlannerState, fillTemplate, affixSignature, craftFamilyTier, talentFromId, netherKingNodeAffix, kismetRollsFromGame, memoryAffixLabel, slateTalentAffix, statSignature, craftedSlateIconPath } from "./game-log-import.js";
import { normalizePlannerState } from "./planner-state.js";
import { validatePlannerState } from "./state-validation.js";
import { rareBaseByGameId, rareBaseByName } from "./rare-base-lookup.js";
import { baseAffixTiersSs13 } from "./data/gear/base-affixes-ss13.generated.js";
import { craftAffixCatalog } from "./craft-affix-catalog.js";
import { corrodedLinesFor } from "./legendary-corroded-lines.js";
import { legendaryEntriesNamed, legendaryEntryForGameKey } from "./legendary-catalog.js";
import { legendaryAffixIdsSs14 } from "./data/gear/legendary-affix-ids-ss14.generated.js";
import { legendaryRolledRowIdsSs14 } from "./data/gear/legendary-rolled-slots-ss14.generated.js";
import { legendaryLineTemplates, rollValuesFromText } from "./legendary-editor-model.js";
import { placeholderPool } from "./legendary-placeholder-pools.js";
import { legendaryGameBaseLines } from "./legendary-base-lines.js";
import { legendaryGameBase } from "./first-aember.js";
import { corrosionPoolForItem, matchCorrosionEntry } from "./corrosion-implicit-options.js";
import { beltBlendsSs13 } from "./data/gear/belt-blends-ss13.generated.js";
import { equippedBaseTraitSlot, memoryFitsBaseTraitSlot } from "./data/heroes/memory-revival-ss13.js";
import { towerSequencesSs13 } from "./data/gear/tower-sequences-ss13.generated.js";
import { voraxCraftingSs13 } from "./data/gear/vorax-crafting-ss13.generated.js";
import { voraxLegendaryAffixPool } from "./vorax-legendary-pool.js";
import { equipmentSlots } from "./data/gear/crafting-catalog-ss13.js";
import { heroCatalogSs13 } from "./data/heroes/hero-catalog-ss13.js";
import { allHeroTraitsSs13 } from "./data/heroes/all-hero-traits-ss13.generated.js";
import { heroMemoryAffixesSs13 } from "./data/heroes/hero-memory-affixes-ss13.js";
import { sageScentIngredientsSs13 } from "./data/heroes/sage-scent-options-ss13.js";
import { memoryAffixTiersSs13 } from "./data/game-import-refdata-ss13.generated.js";
import { lunarPhaseRevivedAffixesSs13, normalizeRevivedAffix, regularRevivedAffixesSs13 } from "./data/heroes/memory-revival-ss13.js";
import { memoryBaseStatGameText, memoryBaseStatValue, memoryMaxEnhancementForRarity, memoryOwnHeroTraitLevel, memoryScaledBaseStat, memoryTraitLevel, slotTraitLevel, traitLevelBonusForEnhancement } from "./hero-memory-rules.js";
import { heroLevelKey, heroTraitTree, treeMaxCapacity, treeRules, TREE_ROW_LEVELS } from "./hero-trait-tree.js";
import { allProfessionTalentCatalogueSs13 } from "./data/talents/all-profession-trees-ss13.generated.js";
import { etherealPrismBases, inverseImageRolls, prismAffixes, prismBaseEffect, prismHasMutatedCore, prismHazeBaseAffixes, prismMutationAffix, prismMutationDownsides, prismTalentNodes } from "./prism-crafting.js";
import { refdataSkillCatalogSs13, refdataSupportCatalogSs13 } from "./data/catalogs/refdata-ss13.js";
import { selenaCompleteSkillLoadoutSs13 } from "./data/skills/selena-complete-skill-loadout-ss13.js";
import { ITEM_GRANTED_SKILL_NAMES } from "./data/skills/item-granted-skills-ss14.js";
import { itemSkillSupportsKey } from "./item-main-skill-replacement.js";
import { activationMediumAffixLines, isActivationMedium, progressionSupportHasStars, progressionSupportTierData, specialSupportTierData } from "./data/skills/special-support-tiers-ss13.js";
import { isModuleSkillName, moduleAffixOptions, normalizeModuleProtocols } from "./module-protocols.js";
import { divinitySlateAffixesSs13, divinitySlateTreeFamiliesSs13 } from "./data/divinity-slate-affixes-ss13.js";
import { netherKingNodesSs14 } from "./data/nether-king-nodes-ss14.generated.js";
import { pedigreeAffixPool, pedigreeAffixValue, isValidPedigreeAffix } from "./pedigree-slots.js";
import { craftedSlateShape, legendarySlateShapes } from "./slate-judgment.js";
import { canPlaceSlate, slateCells } from "./slate-board.js";
import { GAME_SLATE_NAME_ALIASES, plannerGodKey, plannerPlacementForCells } from "./slate-shape-ids.js";
import { NETHER_KING_GROWTH } from "./data/slates/nether-king-growth-ss14.js";
import { BANISHMENT_EFFECTS } from "./nether-king-authority.js";
import { pactspiritCatalogSs13 } from "./data/pacts/pactspirit-catalog-ss13.js";
import { pactspiritTreesSs13 } from "./data/pacts/pactspirit-trees-ss13.js";
import { kismetCatalogSs13 } from "./data/pacts/kismet-catalog-ss13.js";
import { orderedPactspiritNodes, pactspiritEffectsAtLevel } from "./pactspirit-levels.js";
import { followers, followerRarities, followerSkillEntryName, followerSkillSlots, normalizeFollowerState } from "./follower-model.js";
import { craftTierEligibility, isCorrodedTier, isGraftTier, memoryAffixSlots, memoryRarityTiers } from "./affix-tier-eligibility.js";
import { fateExtraSlots, fateSlotChoices } from "./fate-slot-unlocks.js";
import { tartarusAffixes, tartarusSkillAffixPools } from "./data/followers/tartarus-skill-affixes.generated.js";
import { TOB1_TOOL_KEY, restoreEmbeddedPlannerState } from "./tob1-embedded.js";
import { voraxFamilyMap, voraxPlannerFamily } from "./tob1-vorax.js";
import { splitStatSentences } from "./engine.js";

const SECTIONS = ["character", "hero", "gear", "skills", "talents", "slates", "pacts", "follower", "config"];
/** The counters the report keeps: how each kind of object was resolved (by game id, by name or line text) or reported. */
export const TOB1_RESOLVE_KINDS = ["hero", "traits", "memories", "memoryAffixes", "skills", "supports", "items", "itemLines", "talentNodes", "talentCores", "prisms", "slates", "slateTalents", "pacts", "fates", "follower", "followerSkills", "followerAffixes"];
function newReport() {
  const section = () => ({ imported: [], unresolved: [], missing: [], notes: [] });
  return { sections: Object.fromEntries(SECTIONS.map((name) => [name, section()])), notices: [], provisional: [], resolved: Object.fromEntries(TOB1_RESOLVE_KINDS.map((kind) => [kind, { id: 0, text: 0, reported: 0 }])) };
}
const add = (report, section, kind, item, reason) => report.sections[section][kind].push(reason ? { item, reason } : { item });
const tally = (report, kind, how) => { report.resolved[kind][how] += 1; };
const provisionalOnce = (report, text) => { if (!report.provisional.includes(text)) report.provisional.push(text); };

// ---------------------------------------------------------------- text helpers

const plain = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const sameName = (a, b) => Boolean(a) && Boolean(b) && plain(a) === plain(b);
// A code's line as the planner reads it: "+ 3" spacing, a Divinity Slate's "(Max Active Divinity: N)" tag (the planner keeps
// that rule apart) and " | " joints (the planner's " · ") are the format's spellings.
const MAX_ACTIVE = /\(Max Active Divinity: \d+\)/g;
const tobLine = (text) => String(text ?? "").replace(/^([+-]) (\d)/, "$1$2").replace(MAX_ACTIVE, "").replace(/\s+\|\s+/g, " · ").trim();
const RANGE = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g;
const NUMBER = /-?\d+(?:\.\d+)?/g;
const numbersOf = (text) => (String(text ?? "").match(NUMBER) || []).map(Number);
// The reference data the format's texts come from drops the "+" on some lines ("0.5% Critical Strike Damage per Fervor Rating",
// "3.5% chance to inflict Damaging Ailments"); the planner's tables keep it. Compared with the "+" before a number ignored.
const looseKey = (text) => affixSignature(tobLine(text)).replace(/\+(?=[\d.(])/g, "");
const finite = (values) => (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite);
const clamp = (value, min, max, fallback) => { const number = Math.round(Number(value)); return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback; };
/** The template with its ranges filled by `values` in order (or the template when it has no ranges). */
const fillInOrder = (template, values) => { let index = 0; return String(template).replace(RANGE, () => String(Math.round(Number(values[index++]) * 10000) / 10000)); };

// Roll values of a line read against a template (src/legendary-editor-model.js rollValuesFromText); a template with no ranges also
// matches with the spacing ignored ("Blur . Interval" in the planner's text, "Blur. Interval" in the code's).
const RANGE_TEST = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/;
function templateValues(template, text) {
  const values = rollValuesFromText(template, text);
  if (values) return values;
  // A "+" before a roll whose template range has no sign ("(-20–40) % Blur Effect" read against "+7% Blur Effect").
  const unsigned = /^\+(?=\d)/.test(String(text)) && /^\(/.test(String(template)) ? rollValuesFromText(template, String(text).slice(1)) : null;
  if (unsigned) return unsigned;
  return !RANGE_TEST.test(String(template)) && affixSignature(template) === affixSignature(text) ? [] : null;
}

/**
 * Matches templates against runs of the code's lines: at the first start (`prefer` positions, an id's hint, then line order) where an
 * unused run of 1 to `maxRun` lines (joined) is one of the templates with in-range rolls. A start takes its longest fitting run (a
 * catalog line the code writes on two rows is one template), then the first template in `templates`' order.
 * `test(template, text)` gives the rolls or null (default templateValues). Returns { start, length, template, values } or null.
 */
function matchRun(lines, used, templates, { prefer = [], maxRun = 3, test = templateValues } = {}) {
  const starts = [...new Set([...prefer, ...lines.map((_, index) => index)])].filter((index) => index >= 0 && index < lines.length);
  for (const start of starts) {
    for (let length = Math.min(maxRun, lines.length - start); length >= 1; length -= 1) {
      if (lines.slice(start, start + length).some((_, offset) => used.has(start + offset))) continue;
      const text = lines.slice(start, start + length).join("\n");
      for (const template of templates) {
        const values = test(template, text);
        if (values) return { start, length, template, values };
      }
    }
  }
  return null;
}
const takeRun = (used, match) => { for (let offset = 0; offset < match.length; offset += 1) used.add(match.start + offset); };

// ---------------------------------------------------------------- ids

/** The shown loadout's ids (format notes: "ids", codes from Torch of Building 0.12.1 on), or null. Never anything else in `reported`. */
function shownIds(build) {
  const reported = build?.reported;
  if (!reported || typeof reported !== "object" || !Array.isArray(reported.loadouts)) return null;
  const active = Number.isInteger(reported.active) ? reported.active : 0;
  const ids = reported.loadouts[active]?.ids;
  return ids && typeof ids === "object" ? ids : null;
}

// ---------------------------------------------------------------- character, config, loadouts

function resolveCharacter(build, report, state) {
  if (build.character_level != null) {
    const level = clamp(build.character_level, 1, 100, null);
    if (level != null) { state.hero.characterLevel = level; add(report, "character", "imported", `Level ${level}`); }
    else add(report, "character", "unresolved", `character_level ${build.character_level}`, "not a level from 1 to 100");
  } else add(report, "character", "missing", "Character level", "the code has no character_level; the planner's default applies");
  const loadouts = build.loadouts;
  if (loadouts && Array.isArray(loadouts.list) && loadouts.list.length > 1) {
    const shown = Number.isInteger(loadouts.active) ? loadouts.active : 0;
    const others = loadouts.list.map((entry, index) => (index === shown ? null : String(entry?.name || `Loadout ${index + 1}`))).filter(Boolean);
    add(report, "character", "notes", `Imported the shown loadout ("${loadouts.list[shown]?.name || "Default"}"); not imported: ${others.join(", ")}. Each loadout can be imported from a code of its own`);
  }
}

function resolveConfig(build, report) {
  const config = build.config || {};
  const enemy = config.enemy || {};
  const enemyDefaults = { resistance: 30, armor_physical: 50, armor_non_physical: 30 };
  for (const [key, value] of Object.entries(enemy)) if (enemyDefaults[key] !== undefined && Number(value) !== enemyDefaults[key]) add(report, "config", "unresolved", `Enemy ${key.replace(/_/g, " ")} ${value}`, "the planner's training dummy has fixed resistances and armor");
  for (const flag of config.flags || []) add(report, "config", "unresolved", `Condition "${flag}" on`, "the planner sets combat conditions itself (best case by default; Config tab to change them)");
  for (const flag of config.flags_off || []) add(report, "config", "unresolved", `Condition "${flag}" off`, "the planner sets combat conditions itself (best case by default; Config tab to change them)");
  for (const [name, value] of Object.entries(config.vars || {})) add(report, "config", "unresolved", `Value "${name}" = ${value}`, "the planner sets combat values itself (Config tab)");
  for (const line of build.extra_lines || []) add(report, "config", "unresolved", `Extra modifier line: ${line}`, "the planner has no free modifier lines");
  if (build.dummy_tests?.length) add(report, "config", "notes", `${build.dummy_tests.length} recorded dummy run(s) not imported`);
}

// ---------------------------------------------------------------- hero, traits, memories

export const HERO_SLOT_LEVELS = { Origin: 45, Discipline: 60, Progress: 75 };
export const MEMORY_TYPES = { Origin: "Memory of Origin", Discipline: "Memory of Discipline", Progress: "Memory of Progress" };
// Format notes §10: rarity 0-4 = Normal, Magic, Rare, Epic, Ultimate. The planner's stored keys for Rare and Epic are "epic" and
// "legendary" (src/affix-tier-eligibility.js MEMORY_RARITIES).
export const MEMORY_RARITY_KEYS = ["normal", "magic", "epic", "legendary", "ultimate"];

function resolveHero(build, ids, idMap, report, state) {
  const [, heroName = ""] = String(build.hero || "").split("|");
  const treeName = String(build.traits?.tree || "").replace(/_/g, " ");
  let hero = null;
  const purchase = ids?.hero != null ? idMap.heroPurchases?.[String(ids.hero)] : null;
  if (purchase) {
    const byId = heroCatalogSs13.find((entry) => sameName(entry.trait, purchase[1]) && plain(purchase[0]).includes(plain(entry.name)));
    if (byId && (!treeName || sameName(byId.trait, treeName))) { hero = byId; tally(report, "hero", "id"); }
    else if (byId) add(report, "hero", "notes", `Hero id ${ids.hero} is ${byId.name} · ${byId.trait}, the code's trait tree is ${treeName}; read by the tree`);
  }
  // By the trait tree (the format notes: "the engine goes by traits.tree"): the code's hero name can be Torch of Building's own
  // ("Escapist|Pin" for the planner's Bing · Blast Nova), so a tree only one hero has is read by the tree alone.
  if (!hero && treeName) {
    const byTree = heroCatalogSs13.filter((entry) => sameName(entry.trait, treeName));
    hero = byTree.find((entry) => !heroName || sameName(entry.name, heroName)) || (byTree.length === 1 ? byTree[0] : null);
    if (hero) tally(report, "hero", "text");
    if (hero && heroName && !sameName(hero.name, heroName)) add(report, "hero", "notes", `The code names the hero ${heroName}; the trait tree ${treeName} is ${hero.name}'s in the planner, read by the tree`);
  }
  if (!hero) { tally(report, "hero", "reported"); add(report, "hero", "unresolved", `Hero ${build.hero || "?"} (${treeName || "no trait tree"})`, "not in the planner's hero catalog"); return null; }
  state.hero.selectedHeroId = hero.id;
  add(report, "hero", "imported", `Hero ${hero.name} · ${hero.trait}`);
  return hero;
}

export const slotKeyFor = heroLevelKey;

function resolveTraits(build, ids, idMap, report, state, hero) {
  const traits = build.traits || {};
  const catalog = allHeroTraitsSs13[hero.id]?.traits || [];
  const nodes = Array.isArray(traits.nodes) ? traits.nodes : [];
  // Each node's id (format notes: one id per entry of traits.nodes, in its order) must name the node.
  (ids?.traits || []).forEach((id, index) => {
    const node = nodes[index]; if (!node || id == null) return;
    const name = idMap.heroTraits?.[String(id)];
    if (name && !sameName(name, node.name)) add(report, "hero", "notes", `Trait id ${id} is ${name}, the code's node is ${node.name}; read by name`);
  });
  const idNamed = new Set((ids?.traits || []).map((id) => idMap.heroTraits?.[String(id)]).filter(Boolean).map(plain));
  const count = (name) => tally(report, "traits", idNamed.has(plain(name)) ? "id" : "text");
  const find = (name, level) => catalog.find((trait) => sameName(trait.name, name) && (level ? trait.level === level : trait.level > 1));
  const picksB = Array.isArray(traits.picks_b) ? traits.picks_b : [];
  const base = catalog.find((trait) => trait.level === 1);
  if (base) { count(base.name); add(report, "hero", "imported", `Base trait ${base.name}`); }
  const tree = heroTraitTree(hero.id);
  // No `picks` (a writer that fills only `nodes`, format notes §4): the picks are the non-base nodes, by level (or in order on a trait path).
  let picks = Array.isArray(traits.picks) ? traits.picks : null;
  if (!picks) {
    const others = nodes.map((node) => node?.name).filter((name) => name && !sameName(name, base?.name));
    picks = tree ? others : TREE_ROW_LEVELS.map((level) => others.find((name) => find(name, level)) || "");
    if (others.length) add(report, "hero", "notes", "The code has no trait picks; they are read from its trait nodes");
  }
  if (tree) {
    const rows = [];
    picks.forEach((name, row) => {
      if (!name) return;
      const trait = find(name);
      if (!trait) { tally(report, "traits", "reported"); add(report, "hero", "unresolved", `Trait path pick ${name}`, `not a ${hero.trait} trait in the planner`); return; }
      rows[row] = trait.name; count(trait.name);
    });
    // A pick past the three memory rows (Youga's fourth row): a node that is neither the base trait nor a pick.
    const extra = nodes.map((node) => node?.name).filter((name) => name && !sameName(name, base?.name) && !picks.some((pick) => sameName(pick, name)) && !picksB.some((pick) => sameName(pick, name)));
    for (const name of extra) { const trait = find(name); if (trait && tree.extraPick && !rows[3]) { rows[3] = trait.name; count(trait.name); } else { tally(report, "traits", "reported"); add(report, "hero", "unresolved", `Trait node ${name}`, "not one of the code's picks, and no fourth trait row takes it"); } }
    const normalized = treeRules(tree, treeMaxCapacity(tree)).normalize(Array.from({ length: Math.max(rows.length, 0) }, (_, index) => rows[index] || ""));
    state.hero.treeTraits = { ...(state.hero.treeTraits || {}), [hero.id]: normalized };
    normalized.forEach((name, row) => { if (name) add(report, "hero", "imported", `Trait path row ${row + 1}: ${name}`); });
    rows.forEach((name, row) => {
      if (!name || normalized[row] === name) return;
      if (normalized.includes(name)) add(report, "hero", "notes", `${name}: moved to row ${normalized.indexOf(name) + 1} by the trait path's placement rule`);
      else add(report, "hero", "unresolved", `Trait path pick ${name}`, "the trait path's placement rule leaves it out (its parent trait is not picked, or no row is free)");
    });
    return;
  }
  // One pick per level (Creative Genius: two, `picks_b`; the upper group is the trait list's first run of 45 / 60 / 75 traits).
  const dual = hero.id === "bing-creative-genius";
  const secondFortyFive = catalog.filter((trait) => trait.level === 45)[1];
  const upper = new Set(dual && secondFortyFive ? catalog.slice(0, catalog.indexOf(secondFortyFive)).filter((trait) => trait.level > 1).map((trait) => trait.name) : []);
  if (dual) provisionalOnce(report, "Creative Genius: a pick's upper or lower trait row is read from the trait list's order (the first run of Lv45 / 60 / 75 traits is the upper row)");
  TREE_ROW_LEVELS.forEach((level, index) => {
    for (const name of [picks[index], picksB[index]].filter(Boolean)) {
      const trait = find(name, level);
      if (!trait) { tally(report, "traits", "reported"); add(report, "hero", "unresolved", `Lv${level} trait ${name}`, find(name) ? `a ${hero.trait} trait of another level in the planner` : `not a ${hero.trait} trait in the planner`); continue; }
      const key = slotKeyFor(hero.id, level);
      const stateKey = dual ? `${key}:${upper.has(trait.name) ? "upper" : "lower"}` : key;
      if (state.hero.selectedTraits[stateKey]) { tally(report, "traits", "reported"); add(report, "hero", "unresolved", `Lv${level} trait ${trait.name}`, `the ${dual ? `${upper.has(trait.name) ? "upper" : "lower"} ` : ""}Lv${level} pick is already ${state.hero.selectedTraits[stateKey]}`); continue; }
      state.hero.selectedTraits[stateKey] = trait.name; count(trait.name);
      add(report, "hero", "imported", `Lv${level} trait ${trait.name}`);
    }
  });
}

function resolveMemoryBaseStat(type, line, enhancement, rarity) {
  const options = heroMemoryAffixesSs13.filter((option) => option.type === type && option.kind === "Base Stats");
  const same = options.filter((option) => statSignature(memoryBaseStatGameText(option.effect)) === statSignature(line));
  if (!same.length) return null;
  const value = numbersOf(line)[0];
  const planned = (option) => numbersOf(memoryScaledBaseStat(option.effect, type, enhancement, false, rarity))[0];
  const best = same.slice().sort((a, b) => Math.abs(planned(a) - value) - Math.abs(planned(b) - value))[0];
  return { effect: best.effect, planned: planned(best), value };
}

function resolveMemoryAffix(type, kind, entry, line) {
  const label = memoryAffixLabel(type, kind, String(entry?.family || ""));
  if (!label) return { reason: `"${entry?.family}" is not a planner ${kind.toLowerCase()} for ${type}` };
  const tier = Number(entry?.tier);
  if (!Number.isInteger(tier) || tier < 0 || tier > 3) return { reason: `tier ${entry?.tier} is not T0-T3` };
  const row = memoryAffixTiersSs13.find((item) => item.type === type && item.kind === kind && item.tier === tier && statSignature(item.text) === statSignature(label));
  if (!row) return { reason: `the planner's ${type} ${kind.toLowerCase()} table has no T${tier} "${label}"` };
  let roll = finite(entry?.values)[0];
  if (!Number.isFinite(roll)) roll = row.ranges?.length ? numbersOf(line)[0] : numbersOf(row.text)[0];
  const range = row.ranges?.[0];
  if (range && !(roll >= range.min - 1e-6 && roll <= range.max + 1e-6)) return { reason: `roll ${roll} is outside T${tier} (${range.min}–${range.max})` };
  return { label, tier, roll: Number.isFinite(roll) ? Math.round(roll) : null };
}

// A revived affix: the format writes it as "[Name] effect | effect …"; the planner stores the name (a Lunar Phase affix), or a regular
// affix's name and tier (its effect lines read against the planner's tiers), or the Wax and Wane / Rising Moon revival flags.
function resolveRevival(revival) {
  const text = tobLine(revival?.text || "");
  if (!text) return null;
  const bracket = text.match(/^\[([^\]]+)\]/)?.[1] || "";
  const lunar = lunarPhaseRevivedAffixesSs13.find((name) => [bracket, text].some((candidate) => candidate && (sameName(name, candidate) || sameName(normalizeRevivedAffix(name), candidate))));
  if (lunar) return { affix: lunar };
  if (/Wax and Wane|Increases Base Stat/i.test(text)) return { affix: "", waxAndWane: true };
  if (/Rising Moon|Fixed Affixes? Upgraded|tiers of Fixed Affixes/i.test(text)) return { affix: "", risingMoon: true };
  const values = finite(revival?.values);
  // A tiered affix keeps its range in the text and its roll in `values` (a missing value is the range's top).
  let at = 0;
  const effect = text.replace(/^\[[^\]]+\]\s*/, "").replace(/ · /g, "\n").replace(RANGE, (_, low, high) => String(values[at++] ?? Math.max(Number(low), Number(high))));
  for (const entry of regularRevivedAffixesSs13) {
    if (bracket && !sameName(entry.name, bracket)) continue;
    const rolls = templateValues(entry.effect, effect);
    if (rolls) return { affix: entry.name, tier: entry.tier, roll: rolls.find((value, index) => Number.isFinite(value) && index === rolls.length - 1) ?? values[0] ?? null };
  }
  const named = regularRevivedAffixesSs13.find((entry) => sameName(entry.name, bracket || text));
  return named ? { affix: named.name, tier: named.tier, roll: values[0] ?? null } : null;
}

// A custom memory (format notes §10: an entry with `lines` and no `memory` object; its trait level is `trait_level_bonus`): its
// rarity and enhancement are read from its base stat line against the game's base-stat table (an exact value first, else the line
// rounded to a whole number), the candidates kept whose trait level (enhancement part + the memory's own "+N to Hero Trait Level")
// is the code's `trait_level_bonus`; its other lines against the memory's Fixed and Random Affix tiers the rarity rolls, at the best
// tier whose range holds the roll, the format's own line order (Fixed, then Random) tried first. A Base-slot memory's base stat and
// Random Affixes are read before its slot's 60% reduction. Of several candidates the lowest rarity (the planner's rule for a memory
// with no rarity), then the highest enhancement it reaches, is taken; the calculation reads the same base stat and trait level.
const BASE_SLOT_FACTOR = 0.4;
const RARITY_ORDER = ["normal", "magic", "epic", "legendary", "ultimate"];
const rarityName = (rarity) => (rarity === "epic" ? "Rare" : rarity === "legendary" ? "Epic" : rarity[0].toUpperCase() + rarity.slice(1));
function memoryRowFit(row, line, scale) {
  if (statSignature(row.text) !== statSignature(line)) return null;
  const value = numbersOf(line)[0];
  if (!Number.isFinite(value)) return row.ranges?.length ? null : { roll: numbersOf(row.text)[0] ?? null };
  const read = value / scale, tolerance = scale === 1 ? 1e-6 : 0.5 / scale;
  const range = row.ranges?.[0];
  if (range) return read >= range.min - tolerance && read <= range.max + tolerance ? { roll: Math.max(range.min, Math.min(range.max, Math.round(read))) } : null;
  const fixed = numbersOf(row.text)[0];
  return Number.isFinite(fixed) && Math.abs(read - fixed) <= tolerance ? { roll: fixed } : null;
}
function customMemoryAffixes(type, rarity, slot, lines) {
  const tiers = memoryRarityTiers(rarity, { risingMoon: true }), slots = memoryAffixSlots(rarity);
  const fitsOf = (line, kind) => {
    const group = kind === "Fixed Affix" ? "fixed" : "random";
    const scale = slot === "Base" && kind === "Random Affix" ? BASE_SLOT_FACTOR : 1;
    return memoryAffixTiersSs13.filter((row) => row.type === type && row.kind === kind && tiers[group].includes(row.tier))
      .map((row) => ({ row, fit: memoryRowFit(row, line, scale) })).filter((entry) => entry.fit)
      .sort((a, b) => a.row.tier - b.row.tier)[0] || null;
  };
  // A line no Fixed or Random tier of this rarity holds is left out (reported) and the rest read.
  const all = lines.map((line) => ({ line, fixed: fitsOf(line, "Fixed Affix"), random: fitsOf(line, "Random Affix") }));
  const unread = all.filter((entry) => !entry.fixed && !entry.random).map((entry) => entry.line);
  const options = all.filter((entry) => entry.fixed || entry.random);
  lines = options.map((entry) => entry.line);
  if (lines.length > slots.fixed + slots.random) return null;
  // Masks: bit set = Fixed. The format's order first (the first lines Fixed), then every other split.
  const count = lines.length, first = (1 << Math.min(count, slots.fixed)) - 1;
  const masks = [first, ...Array.from({ length: 1 << count }, (_, mask) => mask).filter((mask) => mask !== first)];
  for (const mask of masks) {
    const fixed = [], random = [];
    let ok = true;
    lines.forEach((_, index) => {
      const pick = mask & (1 << index) ? options[index].fixed : options[index].random;
      if (!pick) { ok = false; return; }
      (mask & (1 << index) ? fixed : random).push(pick);
    });
    if (!ok || fixed.length > slots.fixed || random.length > slots.random) continue;
    const entry = ({ row, fit }) => ({ label: memoryAffixLabel(type, row.kind, row.text), tier: row.tier, roll: fit.roll });
    const result = { fixed: fixed.map(entry), random: random.map(entry), formatOrder: mask === first, unread };
    if ([...result.fixed, ...result.random].some((affix) => !affix.label)) continue;
    return result;
  }
  return null;
}
function readCustomMemory(type, slot, lines, traitLevel) {
  const value = numbersOf(lines[0])[0];
  const options = heroMemoryAffixesSs13.filter((option) => option.type === type && option.kind === "Base Stats" && statSignature(memoryBaseStatGameText(option.effect)) === statSignature(lines[0] || ""));
  if (!options.length || !Number.isFinite(value)) return { reason: `its first line "${lines[0] || "(none)"}" is not a base stat of a ${type}` };
  const read = slot === "Base" ? value / BASE_SLOT_FACTOR : value;
  const all = [];
  for (const option of options) for (const rarity of RARITY_ORDER) for (let enhancement = memoryMaxEnhancementForRarity(rarity); enhancement >= 1; enhancement -= 1) {
    const table = memoryBaseStatValue(option.effect, type, enhancement, rarity);
    if (Number.isFinite(table)) all.push({ option, rarity, enhancement, gap: Math.abs(table - read) });
  }
  const tolerance = slot === "Base" ? 0.5 / BASE_SLOT_FACTOR : 0.5;
  const exact = all.filter((candidate) => candidate.gap < 1e-6);
  const byValue = exact.length ? exact : all.filter((candidate) => candidate.gap <= tolerance + 1e-9);
  if (!byValue.length) return { reason: `its base stat ${lines[0]} is no ${type} value of any rarity and enhancement in the game's table` };
  const rest = lines.slice(1);
  const withAffixes = byValue.map((candidate) => ({ ...candidate, affixes: customMemoryAffixes(type, candidate.rarity, slot, rest) })).filter((candidate) => candidate.affixes);
  // The candidates that read the most lines (stable: the lowest rarity first within them).
  const fewest = Math.min(...withAffixes.map((candidate) => candidate.affixes.unread.length));
  const fitted = withAffixes.filter((candidate) => candidate.affixes.unread.length === fewest);
  if (!fitted.length) return { reason: `its affix lines (${rest.join("; ")}) do not fit the Fixed / Random Affix tiers of the rarities its base stat allows (${[...new Set(byValue.map((candidate) => rarityName(candidate.rarity)))].join(", ")})` };
  const levelOf = (candidate) => {
    const own = memoryOwnHeroTraitLevel({ fixedAffixes: candidate.affixes.fixed.map((affix) => affix.label) }, { nonBase: slot !== "Base" });
    const part = slot === "Base" ? traitLevelBonusForEnhancement(candidate.enhancement) : memoryTraitLevel({ enhancementLevel: candidate.enhancement, rarity: candidate.rarity });
    return Math.min(5, part + own);
  };
  const wanted = Number(traitLevel);
  const byLevel = Number.isInteger(wanted) && wanted >= 1 ? fitted.filter((candidate) => levelOf(candidate) === wanted) : fitted;
  const pool = byLevel.length ? byLevel : fitted;
  const chosen = pool[0];
  const alternatives = [...new Set(pool.slice(1).map((candidate) => `${rarityName(candidate.rarity)} ${candidate.enhancement}`))].filter((text) => text !== `${rarityName(chosen.rarity)} ${chosen.enhancement}`);
  return { ...chosen, level: levelOf(chosen), levelMismatch: Number.isInteger(wanted) && wanted >= 1 && !byLevel.length ? wanted : null, alternatives, rounded: !exact.length };
}

function resolveMemories(build, report, state, hero) {
  const memories = Array.isArray(build.hero_memories) ? build.hero_memories : [];
  memories.forEach((source, position) => {
    const slot = String(source?.slot || "");
    const type = String(source?.name || "");
    const label = `${type || "Memory"} (${slot || "no slot"})`;
    const lines = (source?.lines || []).map(tobLine);
    const editor = source?.memory;
    if (!MEMORY_TYPES[slot] && slot !== "Base") { tally(report, "memories", "reported"); add(report, "hero", "unresolved", label, "not a memory slot (Origin, Discipline, Progress or Base)"); return; }
    if (!Object.values(MEMORY_TYPES).includes(type)) { tally(report, "memories", "reported"); add(report, "hero", "unresolved", label, "not a hero memory type the planner has"); return; }
    const custom = !editor || typeof editor !== "object";
    // A custom memory's lines without its revived affix's own lines (the format writes those into `lines` too).
    const revivalParts = new Set(String(source?.revival?.text || "").replace(/^\[[^\]]+\]\s*/, "").split(/\s+\|\s+/).map((part) => statSignature(tobLine(part))).filter(Boolean));
    const ownLines = custom ? lines.filter((line) => !revivalParts.has(statSignature(line))) : lines;
    const read = custom ? readCustomMemory(type, slot, ownLines, source?.trait_level_bonus) : null;
    if (custom && read.reason) {
      // Not readable from its lines: the slot still holds a memory of that type at the code's trait level (the trait stays active).
      tally(report, "memories", "reported");
      const level = clamp(source?.trait_level_bonus, 1, 5, 1);
      add(report, "hero", "unresolved", `${label}: its lines (${ownLines.join("; ")})`, `a custom memory (no memory data in the code) and ${read.reason}; the slot keeps a ${type} at trait level ${level} without its lines`);
      if (slot !== "Base") {
        const key = slotKeyFor(hero?.id, HERO_SLOT_LEVELS[slot]);
        state.hero.memories[key] = type;
        state.hero.memoryTraitLevels[key] = level;
      }
      return;
    }
    const rarity = custom ? read.rarity : MEMORY_RARITY_KEYS[Number(editor.rarity)];
    if (!rarity) { tally(report, "memories", "reported"); add(report, "hero", "unresolved", label, `rarity ${editor.rarity} is not 0-4`); return; }
    const enhancementLevel = custom ? read.enhancement : clamp(editor.level, 1, 50, 1);
    const memory = { id: `tob1-memory-${position + 1}`, name: type, type, rarity, baseStat: "", enhancementLevel, waxAndWane: false, risingMoon: false, revivedAffix: "", revivedTier: 1, revivedRoll: null, fixedAffixes: [], randomAffixes: [], fixedTiers: [], randomTiers: [], fixedRolls: [], randomRolls: [], traitLevelBonus: 0 };
    const revival = source?.revival ? resolveRevival(source.revival) : null;
    if (source?.revival && !revival) add(report, "hero", "unresolved", `${label}: revived affix "${source.revival.text}"`, "not a planner revived affix");
    if (revival) {
      if (revival.affix) memory.revivedAffix = revival.affix;
      if (revival.tier) memory.revivedTier = Math.max(1, Math.min(3, revival.tier));
      if (Number.isFinite(revival.roll)) memory.revivedRoll = Math.round(revival.roll);
      if (revival.waxAndWane) memory.waxAndWane = true;
      if (revival.risingMoon) memory.risingMoon = true;
      add(report, "hero", "imported", `${label}: revived ${revival.affix || (revival.waxAndWane ? "Wax and Wane" : "Rising Moon")}`);
    }
    // Base stat: the first line. When the first line is not one (a code whose lines leave the base stat out, as this planner's
    // export did before 2026-12-06), the editor's `base` index: the memory type's base stats in the planner's list order, which is
    // the order the export writes and equalled the user's own Torch of Building codes (Selena, the 10 T Hammer of Ash memories).
    if (custom) {
      memory.baseStat = read.option.effect;
      for (const group of ["fixed", "random"]) for (const affix of read.affixes[group]) {
        memory[`${group}Affixes`].push(affix.label); memory[`${group}Tiers`].push(affix.tier); memory[`${group}Rolls`].push(affix.roll);
        tally(report, "memoryAffixes", "text");
      }
      add(report, "hero", "notes", `${label}: a custom memory (no memory data in the code), read from its lines as ${rarityName(rarity)} ${enhancementLevel}: base stat ${ownLines[0]} from the game's base-stat table${read.rounded ? " (the line's whole number)" : ""}, ${read.affixes.fixed.length} Fixed and ${read.affixes.random.length} Random Affix${read.affixes.random.length === 1 ? "" : "es"}${read.affixes.formatOrder ? "" : " (not in the format's Fixed-then-Random line order)"}, trait level ${read.level}${read.alternatives.length ? `; its lines also fit ${read.alternatives.join(", ")}, which the calculation reads alike` : ""}`);
      for (const line of read.affixes.unread) { tally(report, "memoryAffixes", "reported"); add(report, "hero", "unresolved", `${label}: line "${line}"`, `not a Fixed or Random Affix of a ${rarityName(rarity)} ${type} in the planner's tables (with an in-range roll)`); }
      if (read.levelMismatch) add(report, "hero", "notes", `${label}: the code's trait_level_bonus is ${read.levelMismatch}; no rarity and enhancement its lines fit gives it (the planner derives ${read.level})`);
      provisionalOnce(report, "Custom hero memories (no memory data in the code) are read from their lines: rarity and enhancement from the base stat against the game's table (of the candidates whose trait level is the code's trait_level_bonus, the lowest rarity, then its highest enhancement), affixes at the best tier whose range holds the roll");
    }
    let base = custom ? null : lines[0] ? resolveMemoryBaseStat(type, lines[0], enhancementLevel, rarity) : null;
    let lineIndex = 1;
    if (custom) { /* read from its lines above */ } else if (!base && Number.isInteger(editor.base)) {
      const option = heroMemoryAffixesSs13.filter((entry) => entry.type === type && entry.kind === "Base Stats")[editor.base];
      if (option) { base = { effect: option.effect, planned: null, value: null }; lineIndex = 0; add(report, "hero", "notes", `${label}: base stat ${option.effect} from the code's base index (its lines have no base-stat line)`); }
    }
    if (base) {
      memory.baseStat = base.effect;
      // A Base-slot memory's base stat is reduced by its slot (the planner applies its own reduction), so only other slots are compared.
      if (slot !== "Base" && Number.isFinite(base.value) && Number.isFinite(base.planned) && Math.abs(base.value - base.planned) > 0.5) add(report, "hero", "notes", `${label}: the code shows ${lines[0]}; the planner's value for ${base.effect} at enhancement ${enhancementLevel} is ${base.planned}`);
    } else if (!custom) add(report, "hero", "unresolved", `${label}: base stat ${lines[0] || "(none)"}`, "not a planner base stat for this memory");
    for (const [group, kind, list] of custom ? [] : [["fixed", "Fixed Affix", editor.fixed], ["random", "Random Affix", editor.random]]) {
      for (const entry of Array.isArray(list) ? list.slice(0, 2) : []) {
        const resolved = resolveMemoryAffix(type, kind, entry, lines[lineIndex++] || "");
        if (!resolved.label) { tally(report, "memoryAffixes", "reported"); add(report, "hero", "unresolved", `${label}: ${kind.toLowerCase()} ${entry?.family} T${entry?.tier}${finite(entry?.values).length ? ` = ${finite(entry.values).join(", ")}` : ""}`, resolved.reason); continue; }
        memory[`${group}Affixes`].push(resolved.label); memory[`${group}Tiers`].push(resolved.tier); memory[`${group}Rolls`].push(resolved.roll);
        tally(report, "memoryAffixes", "text");
      }
    }
    memory.risingMoon = memory.risingMoon || memory.fixedTiers.includes(0);
    tally(report, "memories", "text");
    state.hero.memoryInventory.push(memory);
    if (slot === "Base") state.hero.baseTraitMemoryId = memory.id;
    else {
      if (MEMORY_TYPES[slot] !== type) add(report, "hero", "notes", `${label}: a ${type} in the ${slot} slot`);
      const key = slotKeyFor(hero?.id, HERO_SLOT_LEVELS[slot]);
      state.hero.equippedMemoryIds[key] = memory.id;
      state.hero.memories[key] = type;
    }
    add(report, "hero", "imported", `${label}: ${rarity === "epic" ? "Rare" : rarity === "legendary" ? "Epic" : rarity[0].toUpperCase() + rarity.slice(1)} ${enhancementLevel}, ${memory.fixedAffixes.length + memory.randomAffixes.length} affixes`);
  });
  // A Base-slot memory the slot's rules refuse (type, rarity, revived, no slot open) is kept as the code holds it, never dropped; the
  // calculation already leaves it out (memoryFitsBaseTraitSlot), and the dialog flags it "Kept as saved" (2026-12-16).
  const baseId = state.hero.baseTraitMemoryId;
  if (baseId) {
    const base = state.hero.memoryInventory.find((memory) => memory.id === baseId), slot = equippedBaseTraitSlot(state.hero);
    if (!memoryFitsBaseTraitSlot(base, slot, Object.values(state.hero.equippedMemoryIds || {}))) add(report, "hero", "notes", `${base?.type || "Memory"} (Base): ${slot ? `the base trait slot takes ${slot.memoryType}, ${slot.maxRarity === "ultimate" ? "any rarity" : `${slot.maxRarity === "legendary" ? "Epic" : "Rare"} or lower`}, without a revived affix` : "no equipped memory opens the base trait slot"}; kept as the code holds it, not counted`);
  }
}

/** The code's trait levels against the planner's (memory-derived; gear "+N Hero Trait Level" lines are added by the calculation). */
function compareTraitLevels(build, report, state, hero) {
  if (!hero) return;
  const nodes = Array.isArray(build.traits?.nodes) ? build.traits.nodes : [];
  const catalog = allHeroTraitsSs13[hero.id]?.traits || [];
  const tree = heroTraitTree(hero.id);
  // No `picks` on a trait path: the non-base nodes in their order are the picks (format notes §4; resolveTraits reads them so).
  const picks = Array.isArray(build.traits?.picks) ? build.traits.picks : nodes.map((node) => node?.name).filter((name) => name && !catalog.some((entry) => entry.level === 1 && sameName(entry.name, name)));
  for (const node of nodes) {
    const trait = catalog.find((entry) => sameName(entry.name, node?.name));
    if (!trait || trait.level === 1 || !Number.isFinite(Number(node.level))) continue;
    const row = tree ? picks.findIndex((pick) => sameName(pick, trait.name)) : TREE_ROW_LEVELS.indexOf(trait.level);
    if (row < 0 || row > 2) continue;
    const level = TREE_ROW_LEVELS[row];
    const ours = slotTraitLevel(state.hero, [slotKeyFor(hero.id, level), `level${level}`], 0, {});
    if (ours !== Number(node.level)) add(report, "hero", "notes", `${trait.name}: the code reads LV.${node.level}; the planner derives LV.${ours} from the Lv${level} memory (before any "+N Hero Trait Level" gear line)`);
  }
}

// ---------------------------------------------------------------- gear

export const TOB_SLOTS = { "Main Hand": "mainHand", "Off Hand": "secondaryHand", Helmet: "helmet", Chest: "chest", Gloves: "gloves", Boots: "boots", Belt: "belt", Amulet: "necklace", "Ring 1": "leftRing", "Ring 2": "rightRing" };
const slotLabel = (slot) => equipmentSlots.find(([key]) => key === slot)?.[1] || slot;
const energyOf = (item) => clamp(item?.energy ?? item?.craft?.energy ?? 0, 0, 1000, 0);

/** The worn items: `items`, else `equipped` over `inventory` (format notes §6). */
// With an `inventory`, `inventory` + `equipped` win and `items` is rewritten from them (format notes §6); a slot mapped to id 0 or to
// no inventory item is empty.
function wornItems(build) {
  if (build.equipped && typeof build.equipped === "object" && Array.isArray(build.inventory) && build.inventory.length) return Object.entries(build.equipped).map(([slot, id]) => { const item = build.inventory.find((entry) => entry?.id === id); return item ? { ...item, slot } : null; }).filter(Boolean);
  if (Array.isArray(build.items) && build.items.length) return build.items;
  return [];
}

/** Blend, TOWER and corrosion lines among an item's lines not taken yet: { modifiers, fields, corrosion }. */
// "(multiplies)" is the game's newer wording of a few lines the planner's tables print without it ("[Divine Grace] … damage taken").
const looseValues = (template, text) => templateValues(template, text) ?? (/\(multiplies\)/i.test(text) ? templateValues(template, String(text).replace(/\s*\(multiplies\)/gi, "")) : null);
function extraItemLines(lines, used, item, label, report, { corrosion: corrosionAllowed = true, tob = null } = {}) {
  const modifiers = [], fields = {}, corrosion = [];
  // A TOWER Sequence or blend can span two or three of the code's lines (the planner keeps it as one text).
  // TOWER Sequences roll on weapons and shields of their type only, blends on belts only.
  const ownTowers = towerSequencesSs13.filter((entry) => entry.weaponType === item.base);
  const tower = ownTowers.length ? matchRun(lines, used, ownTowers.map((entry) => entry.modifier), { test: looseValues }) : null;
  if (tower) {
    const entry = ownTowers.find((candidate) => candidate.modifier === tower.template);
    fields.towerSequenceId = entry.id; modifiers.push(fillInOrder(tower.template, tower.values)); takeRun(used, tower); tally(report, "itemLines", "text");
  }
  const blend = item.slot === "belt" || item.base === "Belt" ? matchRun(lines, used, beltBlendsSs13.map((entry) => entry.modifier), { test: looseValues }) : null;
  if (blend) {
    const entry = beltBlendsSs13.find((candidate) => candidate.modifier === blend.template);
    fields.beltBlendId = entry.id; modifiers.push(fillInOrder(blend.template, blend.values)); takeRun(used, blend); tally(report, "itemLines", "text");
  }
  // A belt's core blend named in `blend_core` (an older shape the format notes do not list: ["Bunch"], no blend line among the item's
  // lines): the planner's Core Talent blend of that name.
  const blendCores = Array.isArray(tob?.blend_core) ? tob.blend_core.filter((name) => typeof name === "string" && name.trim()) : [];
  if (blendCores.length && (item.slot === "belt" || item.base === "Belt")) {
    blendCores.forEach((name, index) => {
      const entry = beltBlendsSs13.find((candidate) => candidate.category === "Core Talent" && sameName(candidate.label, name));
      if (!entry) { tally(report, "itemLines", "reported"); add(report, "gear", "unresolved", `${label}: blend core "${name}"`, "not a Core Talent belt blend in the planner's tables"); return; }
      if (fields.beltBlendId || index > 0) { tally(report, "itemLines", "reported"); add(report, "gear", "unresolved", `${label}: blend core "${name}"`, `the belt already holds a blend (${beltBlendsSs13.find((candidate) => candidate.id === fields.beltBlendId)?.label || "one"}); a belt has one`); return; }
      fields.beltBlendId = entry.id; modifiers.push(entry.modifier); tally(report, "itemLines", "text");
      add(report, "gear", "notes", `${label}: core blend "${name}" from the code's blend_core field (its lines hold no blend line): ${entry.modifier.replace(/\n/g, " / ")}`);
      provisionalOnce(report, "A belt's `blend_core` names (a field the format notes do not list) are read as the planner's Core Talent belt blend of that name");
    });
  }
  // A corrosion base affix only on an item the craft data does not mark uncorroded ("corrosion": "none").
  const pool = corrosionAllowed ? corrosionPoolForItem(item) : [];
  // An entry can be two lines (Mutation's "Immune to Trauma" over "Immune to Wilt"): a run of the code's lines, longest first.
  lines.forEach((line, position) => {
    if (used.has(position) || !pool.length) return;
    for (const length of [3, 2, 1]) {
      const run = lines.slice(position, position + length);
      if (run.length !== length || run.some((_, offset) => used.has(position + offset))) continue;
      const text = run.join("\n");
      if (!matchCorrosionEntry(pool, text)) continue;
      corrosion.push(text); run.forEach((_, offset) => used.add(position + offset)); tally(report, "itemLines", "text");
      return;
    }
  });
  return { modifiers, fields, corrosion };
}

function reportLeftovers(lines, used, label, report) {
  lines.forEach((line, position) => { if (!used.has(position)) { tally(report, "itemLines", "reported"); add(report, "gear", "unresolved", `${label}: line "${line}"`, "not a line of this item in the planner's tables"); } });
}

function resolveLegendaryItem(tob, idsItem, idMap, report, label) {
  const lines = (tob.lines || []).map(tobLine);
  let source = null;
  if (idsItem?.legendary != null) {
    const byKey = legendaryEntryForGameKey(idsItem.legendary);
    const named = idMap.legendaries?.[String(idsItem.legendary)];
    const candidate = byKey || (named ? legendaryEntriesNamed(named)[0] : null);
    if (candidate && sameName(candidate.name, tob.name)) source = candidate;
    else if (candidate) add(report, "gear", "notes", `${label}: legendary id ${idsItem.legendary} is ${candidate.name}, the code names ${tob.name}; read by name`);
  }
  const how = source ? "id" : "text";
  if (!source) {
    const named = legendaryEntriesNamed(tob.name);
    // Several entries of one name (the Unholy Prayer rings): the one whose lines the code's lines fit most.
    const fits = (entry) => entry.modifiers.filter((_, index) => matchRun(lines, new Set(), legendaryLineTemplates(entry, index, corrodedLinesFor(entry)))).length;
    source = named.length > 1 ? named.slice().sort((a, b) => fits(b) - fits(a))[0] : named[0] || null;
  }
  if (!source) return null;
  tally(report, "items", how);
  const corrodedTemplates = corrodedLinesFor(source);
  // The craft block's `lines` hold the catalog's lines but the ring-slot and "<Random …>" lines, which are its `choices` (in catalog
  // order): each catalog line's entry by that split, as the export writes it.
  const craftRows = Array.isArray(tob.craft?.legendary?.lines) ? tob.craft.legendary.lines : [];
  const craftChoices = Array.isArray(tob.craft?.legendary?.choices) ? tob.craft.legendary.choices : [];
  const craftLines = [];
  let rowAt = 0, choiceAt = 0;
  source.modifiers.forEach((_, index) => {
    const templates = legendaryLineTemplates(source, index, corrodedTemplates);
    const choice = (templates.some((template) => /left Ring slot/.test(template)) && templates.some((template) => /right Ring slot/.test(template))) || Boolean(placeholderPool(source.id, index));
    craftLines[index] = choice ? craftChoices[choiceAt++] : craftRows[rowAt++];
  });
  // Each line id's catalog index (legendaryAffixIdsSs14: [entry, …, form, lines, option]): where to look first.
  const idHint = new Map();
  (idsItem?.lines || []).forEach((id, position) => {
    const hit = id == null ? null : legendaryAffixIdsSs14[id] ?? legendaryRolledRowIdsSs14[id];
    if (hit && hit[0] === source.id) for (const index of hit[3] || []) if (!idHint.has(index)) idHint.set(index, position);
  });
  const used = new Set(), byIndex = new Map(), idMatched = new Set();
  source.modifiers.forEach((_, index) => {
    const templates = legendaryLineTemplates(source, index, corrodedTemplates);
    // A "<Random …>" line's corroded forms are its pool options' corrodedTemplate (corrodedTemplates[index] is the placeholder itself):
    // Broken Sun Ring's "+67% additional Area Damage … consumed." fits only the option's corroded range (57–70).
    const poolOptions = placeholderPool(source.id, index)?.options || [];
    const corrodedForms = new Set([corrodedTemplates[index], ...poolOptions.map((option) => option.corrodedTemplate)].filter(Boolean));
    const normalForms = new Set([source.modifiers[index], ...poolOptions.map((option) => option.template)].filter(Boolean));
    // The craft block's corroded flag orders the normal / corroded forms (both are tried).
    if (craftLines[index]?.corroded && corrodedForms.size) templates.sort((a, b) => corrodedForms.has(b) - corrodedForms.has(a));
    // A line can span as many of the code's rows as its template has (Kaleidoscope's turns: four).
    const maxRun = Math.max(3, ...templates.map((template) => String(template).split("\n").length));
    // Where to look first: the line id's row, else (no ids) a row whose rolls are the craft block's values for this line, so a
    // legendary line is not taken from the base's line of the same stat (Boots of Devastation's "+1368 Gear Armor" beside its base's
    // "+1777 Gear Armor").
    const craftValues = finite(craftLines[index]?.values);
    const byValues = !idHint.has(index) && craftValues.length ? lines.map((_, start) => start).filter((start) => !used.has(start) && templates.some((template) => {
      const values = templateValues(template, lines[start]);
      return values && values.length === craftValues.length && values.every((value, at) => Math.abs(value - craftValues[at]) < 1e-9);
    })) : [];
    const match = matchRun(lines, used, templates, { prefer: idHint.has(index) ? [idHint.get(index)] : byValues, maxRun });
    if (!match) {
      // A "<Random …>" line the code writes as its option's name alone (Pantheon's Elegy's "Goddess of Knowledge's Dirge": the
      // name is the item's line, the effect lines are the engine's): that pool option's planner text, its normal or corroded form
      // by the craft block's flag, its ranges from the craft block's values (a missing value the top of its range, by analogy with format notes §5 / §8).
      const at = lines.findIndex((line, position) => !used.has(position) && poolOptions.some((option) => sameName(option.label, line)));
      if (at < 0) return;
      const option = poolOptions.find((candidate) => sameName(candidate.label, lines[at]));
      const corroded = Boolean(craftLines[index]?.corroded) && Boolean(option.corrodedTemplate) && option.corrodedTemplate !== option.template;
      const template = corroded ? option.corrodedTemplate : option.template;
      const tops = [...String(template).matchAll(RANGE)].map((range) => Math.max(Number(range[1]), Number(range[2])));
      const values = tops.map((top, position) => craftValues[position] ?? top);
      used.add(at);
      byIndex.set(index, { text: fillInOrder(template, values), corroded });
      tally(report, "itemLines", "text");
      provisionalOnce(report, "A legendary \"<Random …>\" line written by its option's name alone (a Dirge) is read as that option's planner text; its corroded form by the craft data's flag, a missing roll the top of its range");
      return;
    }
    for (let offset = 0; offset < match.length; offset += 1) used.add(match.start + offset);
    // A line whose normal and corroded forms are the same text (Broken Sun Ring's "Corona") follows the craft block's flag.
    // Also a pool option whose corroded and normal templates are the same text.
    const corroded = corrodedForms.has(match.template) && (!normalForms.has(match.template) || Boolean(craftLines[index]?.corroded));
    byIndex.set(index, { text: fillInOrder(match.template, match.values), corroded });
    if (idHint.get(index) === match.start) idMatched.add(index);
    tally(report, "itemLines", idHint.get(index) === match.start ? "id" : "text");
    if (craftLines[index] && Boolean(craftLines[index].corroded) !== corroded) add(report, "gear", "notes", `${label}: line ${index + 1} reads as ${corroded ? "corroded" : "normal"} by its text; the code's craft data says ${craftLines[index].corroded ? "corroded" : "normal"}`);
  });
  const missingLines = source.modifiers.map((_, index) => index).filter((index) => !byIndex.has(index));
  for (const index of missingLines) add(report, "gear", "unresolved", `${label}: ${source.name} line ${index + 1} (${source.modifiers[index].replace(/\n/g, " / ")})`, "no line of the code fits it with in-range rolls");
  const order = [...byIndex.keys()].sort((a, b) => a - b);
  const legendaryModifiers = order.map((index) => byIndex.get(index).text);
  const corrodedModifierIndices = order.map((index, position) => (byIndex.get(index).corroded ? position : -1)).filter((position) => position >= 0);
  // The base's own lines (src/legendary-base-lines.js), then corrosion (Mutation's base affix), TOWER, blend.
  const baseLines = legendaryGameBaseLines(source)?.lines || [];
  const implicitModifiers = [];
  lines.forEach((line, position) => {
    if (used.has(position)) return;
    const base = baseLines.find((text) => statSignature(text) === statSignature(line));
    if (!base) return;
    implicitModifiers.push(line); used.add(position); tally(report, "itemLines", "text");
    if (affixSignature(base) !== affixSignature(line)) add(report, "gear", "notes", `${label}: base line "${line}" (the base's table value is "${base}"); kept as the code has it`);
  });
  const base = (idsItem?.base != null ? idMap.itemBases?.[String(idsItem.base)]?.[1] : null) || legendaryGameBase(source)?.type || source.slot;
  const item = { name: source.name, base, slot: source.slot, rarity: "legendary" };
  const extra = extraItemLines(lines, used, item, label, report, { corrosion: tob.craft?.corrosion !== "none", tob });
  if (tob.craft?.corrosion === "mutation" && !extra.corrosion.length) add(report, "gear", "notes", `${label}: the code marks a Mutation corrosion, but no line of it is a corrosion base affix of this base`);
  reportLeftovers(lines, used, label, report);
  // First Aember provenance, by the game-log import's rule (src/first-aember.js): First Aember itself, or gloves with more than one
  // corrosion line (Aember base affixes); also the craft data's own "aember" corrosion.
  const aember = source.id === "First_Aember" || (source.slot === "gloves" && extra.corrosion.length > 1) || tob.craft?.corrosion === "aember";
  return {
    name: source.name, base, slot: source.slot, legendaryModifiers, corrodedModifierIndices,
    ...(implicitModifiers.length ? { implicitModifiers } : {}),
    ...(extra.corrosion.length ? { corrosionModifiers: extra.corrosion } : {}),
    ...(aember ? { aemberSource: "First_Aember" } : {}),
    ...extra.fields,
    level: source.level, energy: energyOf(tob), icon: source.icon,
    modifiers: [...legendaryModifiers, ...implicitModifiers, ...extra.modifiers], affixCount: legendaryModifiers.length, rarity: "legendary"
  };
}

function resolveRareItem(tob, idsItem, report, label) {
  const craft = tob.craft || {};
  const lines = (tob.lines || []).map(tobLine);
  const byGameId = idsItem?.base != null ? rareBaseByGameId(idsItem.base) : null;
  let base = byGameId && sameName(byGameId.name, craft.base || tob.name) ? byGameId : null;
  const how = base ? "id" : "text";
  if (!base) base = rareBaseByName(craft.base || tob.name, craft.type || null) || rareBaseByName(craft.base || tob.name);
  if (!base || !craftAffixCatalog[base.type]) return null;
  tally(report, "items", how);
  const used = new Set();
  const take = (text) => {
    const signature = affixSignature(text);
    const parts = String(text).split("\n").flatMap((part) => splitStatSentences(part)).map(affixSignature);
    // One line, or a two-stat line the code writes on two rows.
    const at = lines.findIndex((line, position) => !used.has(position) && affixSignature(line) === signature);
    if (at >= 0) { used.add(at); return true; }
    const positions = parts.map((part) => lines.findIndex((line, position) => !used.has(position) && affixSignature(line) === part));
    if (parts.length > 1 && positions.every((position) => position >= 0)) { positions.forEach((position) => used.add(position)); return true; }
    return false;
  };
  const implicitModifiers = [];
  // The base's own lines by value first (Long Night Sorcerer's Robe's "+170 gear Energy Shield", not a crafted "+331 gear Energy
  // Shield" of the same stat); a line of the same stat that nothing else reads is taken as the base's line after the affixes (below).
  for (const text of base.modifiers || []) {
    const at = lines.findIndex((line, position) => !used.has(position) && (affixSignature(line) === affixSignature(text) || (RANGE_TEST.test(text) && templateValues(text, line))));
    if (at < 0) continue;
    // The base's own text when it is the same line (the planner's spacing), else the code's.
    used.add(at); implicitModifiers.push(affixSignature(text) === affixSignature(lines[at]) ? text : lines[at]); tally(report, "itemLines", "text");
  }
  const baseAffixModifiers = [], baseAffixTierIds = [];
  for (const entry of craft.base_affixes || []) {
    let values = finite(entry?.values);
    const tiers = baseAffixTiersSs13[base.type] || {};
    const tierKey = Object.keys(tiers).find((template) => affixSignature(template) === affixSignature(entry?.text || ""));
    // A two-line base affix ("Main Skill is supported by Lv. 10 Quick Return | Main Skill is supported by Lv. 10 Critical Strike
    // Damage Increase"): Torch of Building's own codes join its lines with " | ", the planner's table with "\n". Read by the planner's
    // template (the code's text with its joints as line breaks when the table has none), its rolls from the item's own lines against
    // that template (the code's `values` order for two ranged lines is not known), so both forms give the same item.
    const joined = /\s+\|\s+|\n/.test(String(entry?.text || ""));
    const template = joined ? (tierKey || String(entry?.text || "").replace(/\s+\|\s+/g, "\n")) : entry?.text || "";
    if (joined && RANGE_TEST.test(template)) {
      const match = matchRun(lines, used, [template], { maxRun: template.split("\n").length });
      if (match) values = match.values;
    }
    const filled = fillTemplate(template, values);
    if (!filled.ok || !take(filled.text)) { tally(report, "itemLines", "reported"); add(report, "gear", "unresolved", `${label}: base affix ${entry?.text}${values.length ? ` = ${values.join(", ")}` : ""}`, filled.ok ? "not among the item's lines" : filled.reason); continue; }
    baseAffixModifiers.push(filled.text); baseAffixTierIds.push(tierKey ? String(tiers[tierKey]) : ""); tally(report, "itemLines", "text");
  }
  const families = [], tiers = [], prefixModifiers = [], suffixModifiers = [];
  // No craft data (the format's simplest writer form: worn items with their lines only): each line left is read against the base's
  // TOWER Sequences, base affixes and craft affix families (a two-stat line may be on two rows), at the best tier of a family whose
  // ranges hold its rolls. A line that fits several is read as the first of TOWER, base affix (while there is room for two), prefix,
  // suffix, and the others are noted: the line, and so the calculation, is the same.
  let towerFromText = null;
  if (!Array.isArray(craft.prefixes) && !Array.isArray(craft.suffixes) && !Array.isArray(craft.base_affixes)) {
    const tierTable = baseAffixTiersSs13[base.type] || {};
    const tierRank = (tier) => (tier === "0+" ? -1 : Number(tier));
    const options = [
      ...towerSequencesSs13.filter((entry) => entry.weaponType === base.type).map((entry) => ({ group: "tower", key: `tower|${entry.id}`, template: entry.modifier, entry })),
      ...Object.keys(tierTable).map((template) => ({ group: "base", key: `base|${template}`, template, tier: String(tierTable[template]) })),
      ...["prefix", "suffix"].flatMap((group) => (craftAffixCatalog[base.type]?.[group] || []).flatMap((family) => family.tiers.slice().sort((a, b) => tierRank(a.tier) - tierRank(b.tier)).map((tier) => ({ group, key: `${group}|${family.id}`, family, template: tier.template, tier: tier.tier }))))
    ];
    lines.forEach((_, start) => {
      for (const length of [3, 2, 1]) {
        if (start + length > lines.length || lines.slice(start, start + length).some((__, offset) => used.has(start + offset))) continue;
        const text = lines.slice(start, start + length).join("\n");
        const fits = options.filter((option) => !(option.group === "base" && baseAffixModifiers.length >= 2) && !(option.group === "tower" && towerFromText))
          .map((option) => ({ option, values: templateValues(option.template, text) })).filter((fit) => fit.values);
        if (!fits.length) continue;
        const byFamily = [...new Map(fits.map((fit) => [fit.option.key, fit])).values()];
        for (let offset = 0; offset < length; offset += 1) used.add(start + offset);
        const { option, values } = byFamily[0];
        const filled = fillInOrder(option.template, values);
        if (option.group === "tower") towerFromText = { id: option.entry.id, text: filled };
        else if (option.group === "base") { baseAffixModifiers.push(filled); baseAffixTierIds.push(option.tier); }
        else { (option.group === "prefix" ? prefixModifiers : suffixModifiers).push(filled); families.push(option.family.id); tiers.push(option.tier); }
        if (byFamily.length > 1) add(report, "gear", "notes", `${label}: line "${text.replace(/\n/g, " / ")}" read as ${option.group === "base" ? "a base affix" : option.group === "tower" ? "a TOWER Sequence" : `a ${option.group}`}; it also fits ${byFamily.slice(1).map((fit) => (fit.option.group === "base" ? "a base affix" : fit.option.group === "tower" ? "a TOWER Sequence" : `${fit.option.group} ${fit.option.family.id}`)).join(", ")} (the code has no craft data to tell them apart; the line is the same)`);
        tally(report, "itemLines", "text");
        provisionalOnce(report, "Crafted gear with no craft data is read from its lines: each line is read as a TOWER Sequence, base affix or craft affix of its base (best tier whose ranges hold the rolls)");
        return;
      }
    });
  }
  while (baseAffixTierIds.length < 2) baseAffixTierIds.push("");
  for (const [group, list, idList] of [["prefix", craft.prefixes, idsItem?.prefixes], ["suffix", craft.suffixes, idsItem?.suffixes]]) {
    (Array.isArray(list) ? list : []).forEach((entry, position) => {
      // A crafted affix's game id is its family × 100 + tier, T0+ as 80 (format notes), the id craftFamilyTier reads.
      const tierNumber = entry?.tier === "0+" ? 80 : Number(entry?.tier);
      const id = Number.isFinite(Number(entry?.family)) && Number.isFinite(tierNumber) ? String(Number(entry.family) * 100 + tierNumber) : null;
      const fromIds = idList?.[position] != null ? String(idList[position]) : null;
      if (fromIds && id && fromIds !== id) add(report, "gear", "notes", `${label}: ${group} ${position + 1} has id ${fromIds} in the code's ids and ${id} from its craft data; read by the craft data`);
      let values = finite(entry?.values);
      let resolved = id && /^\d{9}$/.test(id) ? craftFamilyTier(base.type, group, id, values) : null;
      // No rolls in the code (a fixed-value tier, or a top-of-range default): read them from the item's line.
      if (resolved?.entry && !resolved.filled?.ok) {
        const match = matchRun(lines, used, [resolved.entry.template], { maxRun: 2 });
        if (match) { values = match.values; resolved = craftFamilyTier(base.type, group, id, values); }
      }
      const text = resolved?.filled?.ok ? resolved.filled.text : null;
      if (!text || !take(text)) {
        tally(report, "itemLines", "reported");
        add(report, "gear", "unresolved", `${label}: ${group} family ${entry?.family} T${entry?.tier}${values.length ? ` = ${values.join(", ")}` : ""}`, !resolved?.family ? "not a craft affix family of this base" : text ? `its text "${text}" is not among the item's lines` : resolved.filled?.reason || `tier ${resolved.tier} not in the craft table`);
        return;
      }
      if (resolved.offTable) add(report, "gear", "notes", `${label}: ${group} ${id} is tier ${resolved.tier}, which the planner's craft table does not list; read with the family's T${resolved.entry.tier} text`);
      (group === "prefix" ? prefixModifiers : suffixModifiers).push(text);
      families.push(resolved.family.id); tiers.push(resolved.offTable ? resolved.tier : resolved.entry.tier);
      tally(report, "itemLines", fromIds && fromIds === id ? "id" : "text");
    });
  }
  const item = { name: base.name, base: base.type, slot: base.slot, rarity: "rare" };
  const extra = extraItemLines(lines, used, item, label, report, { corrosion: tob.craft?.corrosion !== "none", tob });
  if (towerFromText && !extra.fields.towerSequenceId) { extra.fields.towerSequenceId = towerFromText.id; extra.modifiers.push(towerFromText.text); }
  for (const text of base.modifiers || []) {
    if (implicitModifiers.some((line) => statSignature(line) === statSignature(text))) continue;
    const at = lines.findIndex((line, position) => !used.has(position) && statSignature(line) === statSignature(text));
    if (at >= 0) {
      used.add(at); implicitModifiers.push(lines[at]); tally(report, "itemLines", "text");
      add(report, "gear", "notes", `${label}: base line "${lines[at]}" (the base's table value is "${text}"); kept as the code has it`);
    } else add(report, "gear", "notes", `${label}: the base's own line "${text}" is not among the code's lines; left out, as the code has it`);
  }
  reportLeftovers(lines, used, label, report);
  if (craft.organ) add(report, "gear", "notes", `${label}: the code's craft data has an organ part; not read`);
  return {
    name: base.name, base: base.type, baseId: base.id, slot: base.slot, implicitModifiers, baseAffixModifiers, baseAffixTierIds,
    ...(extra.corrosion.length ? { corrosionModifiers: extra.corrosion } : {}),
    ...extra.fields,
    prefixModifiers, suffixModifiers, craftAffixFamilyIds: families, craftAffixTierIds: tiers, craftAffixLegendary: families.map(() => false),
    level: base.level, itemLevel: clamp(craft.ilvl ?? 100, 1, 100, 100), energy: energyOf(tob), icon: base.icon,
    modifiers: [...implicitModifiers, ...baseAffixModifiers, ...prefixModifiers, ...suffixModifiers, ...extra.modifiers],
    affixCount: baseAffixModifiers.length + prefixModifiers.length + suffixModifiers.length + extra.modifiers.length, defenses: {}, rarity: "rare"
  };
}

// A Vorax item's craft block (kind "vorax", read from a code the user made in Torch of Building): base_affixes { text, values },
// prefixes / suffixes by the game's family numbers (src/tob1-vorax.js maps them to the planner's families), and the organ's grafted
// legendary lines, each in its row: `side` and `at`, the row on that side. Null when any part does not read (the lines are read then).
function voraxFromCraft(tob, base, craft, idMap, report, label) {
  if (!voraxFamilyMap(base.name, idMap)) return null;
  const lines = (tob.lines || []).map(tobLine);
  const used = new Set();
  // A text the planner keeps as one ("+2 to Max Channeled Stacks" over "-2% additional damage") is a run of the code's lines.
  const take = (text) => {
    const parts = String(text).split("\n").map(tobLine);
    const at = lines.findIndex((_, start) => parts.every((part, offset) => start + offset < lines.length && !used.has(start + offset) && looseKey(lines[start + offset]) === looseKey(part)));
    if (at >= 0) parts.forEach((_, offset) => used.add(at + offset));
    return at >= 0;
  };
  const baseOptions = voraxCraftingSs13.baseAffixes[base.name] || [];
  const baseAffixModifiers = [], baseAffixTierIds = [];
  for (const affix of craft.base_affixes || []) {
    const option = baseOptions.find((candidate) => affixSignature(candidate.modifier) === affixSignature(tobLine(affix?.text || "")));
    if (!option) return null;
    let values = finite(affix?.values);
    if (!values.length && RANGE_TEST.test(option.modifier)) { const match = matchRun(lines, used, [option.modifier], { maxRun: 2 }); values = match?.values || []; }
    const text = fillInOrder(option.modifier, values);
    if (!take(text)) return null;
    baseAffixModifiers.push(text); baseAffixTierIds.push(String(option.tier));
  }
  while (baseAffixTierIds.length < 2) baseAffixTierIds.push("");
  const rows = { prefix: [], suffix: [] };
  const donors = voraxLegendaryAffixPool(base.name).filter((family) => !craft.organ?.legendary || sameName(family.donor, craft.organ.legendary));
  // The organ's rows first (their lines are taken after the crafted affixes', the format's line order: a single organ line such as
  // "+1 to Max Tenacity Blessing Stacks" would otherwise take the first line of a crafted two-line run). A grafted line the planner
  // keeps as two lines can be one joined line in `text`.
  const organRows = [], unplaced = [];
  for (const line of craft.organ?.lines || []) {
    const side = line?.side === "prefix" ? "prefix" : "suffix";
    // The organ line's `text` can be its template with "(lo–hi)" ranges and its rolls in `values` (Tyrant's Iron Fist's "+5% … for
    // every (880–900) Mana consumed recently" with [888]): filled in order, a missing value the top of its range (by analogy with
    // format notes §5 / §8).
    const rawText = tobLine(line?.text || "");
    const organValues = finite(line?.values);
    const text = new RegExp(RANGE.source).test(rawText) ? fillInOrder(rawText, [...rawText.matchAll(RANGE)].map((range, position) => organValues[position] ?? Math.max(Number(range[1]), Number(range[2])))) : rawText;
    // `corroded` (a field of the codes' organ lines) picks the form tried first: the two forms' ranges can overlap.
    const graftLines = donors.flatMap((family) => family.tiers.map((tier) => ({ family, tier }))), firstForm = line?.corroded === true;
    const fit = [...graftLines.filter(({ tier }) => isCorrodedTier(tier) === firstForm), ...graftLines.filter(({ tier }) => isCorrodedTier(tier) !== firstForm)]
      .map(({ family, tier }) => ({ family, tier, values: templateValues(tier.template, text) ?? templateValues(tier.template.replace(/\n/g, " "), text) })).find((candidate) => candidate.values);
    if (!fit) return null;
    const filled = fillInOrder(fit.tier.template, fit.values);
    // An organ line with no `side` / `at` (an older shape: `{ text, values, corroded }`) takes a free row after the crafted affixes
    // (below), prefixes first, as the line reading does.
    if (!Number.isInteger(line?.at)) { unplaced.push({ id: fit.family.id, tier: fit.tier.tier, legendary: true, text: filled }); organRows.push(filled); continue; }
    if (rows[side][line.at]) return null;
    rows[side][line.at] = { id: fit.family.id, tier: fit.tier.tier, legendary: true, text: filled };
    organRows.push(filled);
  }
  for (const side of ["prefix", "suffix"]) {
    for (const entry of craft[`${side}es`] || []) {
      const found = voraxPlannerFamily(base.name, entry?.family, entry?.tier, idMap);
      if (!found) return null;
      let values = finite(entry?.values);
      if (!values.length && RANGE_TEST.test(found.entry.template)) { const match = matchRun(lines, used, [found.entry.template], { maxRun: 2 }); values = match?.values || []; }
      const text = fillInOrder(found.entry.template, values);
      if (!take(text)) return null;
      const free = rows[side].findIndex((row) => !row);
      rows[side][free >= 0 ? free : rows[side].length] = { id: found.family.id, tier: found.entry.tier, legendary: false, text };
    }
  }
  for (const row of unplaced) {
    const side = Array.from(rows.prefix).filter(Boolean).length < 3 ? "prefix" : "suffix";
    const free = Array.from(rows[side]).findIndex((entry) => !entry);
    rows[side][free >= 0 ? free : rows[side].length] = row;
  }
  if (unplaced.length) provisionalOnce(report, "A Vorax organ line with no row (`side` / `at`) takes a free affix row after the crafted affixes, prefixes first");
  // Array.from: a row left empty is a hole, which some() would skip.
  for (const side of ["prefix", "suffix"]) if (Array.from(rows[side]).some((row) => !row) || rows[side].length > 3) return null;
  if (organRows.some((text) => !take(text))) return null;
  const blend = voraxBlend(base, lines, used);
  const implicitModifiers = [];
  lines.forEach((line, position) => { if (!used.has(position) && /gear (?:Armor|Evasion|Energy Shield)/i.test(line)) { used.add(position); implicitModifiers.push(line); } });
  if (lines.some((_, position) => !used.has(position))) return null;
  const all = [...rows.prefix, ...rows.suffix];
  tally(report, "items", "text");
  for (let count = 0; count < lines.length; count += 1) tally(report, "itemLines", "text");
  add(report, "gear", "notes", `${label}: read from its Vorax craft data (game family numbers, the organ's rows)`);
  const level = clamp(craft.ilvl ?? 100, 1, 100, 100);
  return {
    name: base.name, base: base.name, baseId: base.id, slot: base.slot, implicitModifiers, baseAffixModifiers, baseAffixTierIds,
    prefixModifiers: rows.prefix.map((row) => row.text), suffixModifiers: rows.suffix.map((row) => row.text),
    craftAffixFamilyIds: all.map((row) => row.id), craftAffixTierIds: all.map((row) => row.tier), craftAffixLegendary: all.map((row) => row.legendary),
    level, itemLevel: level, energy: energyOf(tob), icon: base.icon,
    modifiers: [...implicitModifiers, ...baseAffixModifiers, ...rows.prefix.map((row) => row.text), ...rows.suffix.map((row) => row.text), ...(blend ? [blend.text] : [])],
    affixCount: baseAffixModifiers.length + all.length, defenses: {}, rarity: "vorax", ...(blend ? { beltBlendId: blend.id } : {})
  };
}

// A Vorax Waist can hold a belt blend (a two- or three-line run of the code's lines), as a crafted belt does.
function voraxBlend(base, lines, used) {
  if (base.slot !== "belt") return null;
  const match = matchRun(lines, used, beltBlendsSs13.map((entry) => entry.modifier), { test: looseValues });
  if (!match) return null;
  const entry = beltBlendsSs13.find((candidate) => candidate.modifier === match.template);
  takeRun(used, match);
  return { id: entry.id, text: fillInOrder(match.template, match.values) };
}

function resolveVoraxItem(tob, report, label, idMap = null) {
  const baseName = tob.craft?.type || tob.craft?.base || tob.name;
  const base = voraxCraftingSs13.bases.find((entry) => sameName(entry.name, baseName)) || voraxCraftingSs13.bases.find((entry) => sameName(entry.name, tob.name));
  if (!base) return null;
  if (tob.craft?.kind === "vorax") {
    const viaCraft = voraxFromCraft(tob, base, tob.craft, idMap, report, label);
    if (viaCraft) return viaCraft;
    add(report, "gear", "notes", `${label}: its Vorax craft data did not read against the planner's tables; read from its lines`);
  }
  tally(report, "items", "text");
  const lines = (tob.lines || []).map(tobLine);
  const used = new Set();
  const craft = tob.craft || {};
  // Base affixes first (at most 2; the craft data's count when it has one), then the base's craft families (a family's text can span
  // two or three of the code's lines), then the organ's grafted Legendary lines (the donor the code names, else any donor of the base).
  const baseOptions = voraxCraftingSs13.baseAffixes[base.name] || [];
  const baseAffixModifiers = [], baseAffixTierIds = [];
  const baseCount = Array.isArray(craft.base_affixes) ? Math.min(2, craft.base_affixes.length) : 2;
  while (baseAffixModifiers.length < baseCount) {
    const match = matchRun(lines, used, baseOptions.map((option) => option.modifier), { maxRun: 2 });
    if (!match) break;
    const option = baseOptions.find((candidate) => candidate.modifier === match.template);
    takeRun(used, match); baseAffixModifiers.push(fillInOrder(option.modifier, match.values)); baseAffixTierIds.push(String(option.tier)); tally(report, "itemLines", "text");
  }
  while (baseAffixTierIds.length < 2) baseAffixTierIds.push("");
  const families = [], tiers = [], legendary = [], prefixModifiers = [], suffixModifiers = [];
  const tierRank = (tier) => (tier === "0+" ? -1 : Number(tier));
  const familyOptions = ["prefix", "suffix"].flatMap((group) => (voraxCraftingSs13.affixes[base.name]?.[group] || []).flatMap((family) => family.tiers.slice().sort((a, b) => tierRank(a.tier) - tierRank(b.tier)).map((tier) => ({ group, family, tier: tier.tier, template: tier.template }))));
  const takeOption = (option, match, legendaryLine) => {
    takeRun(used, match);
    (option.group === "prefix" ? prefixModifiers : suffixModifiers).push(fillInOrder(option.template, match.values));
    families.push(option.family.id); tiers.push(option.tier); legendary.push(legendaryLine); tally(report, "itemLines", "text");
  };
  for (;;) {
    const match = matchRun(lines, used, familyOptions.map((option) => option.template));
    if (!match) break;
    const fits = familyOptions.filter((option) => option.template === match.template || (templateValues(option.template, lines.slice(match.start, match.start + match.length).join("\n"))));
    const option = fits.find((candidate) => candidate.template === match.template);
    const others = [...new Set(fits.map((candidate) => candidate.family.id))].filter((id) => id !== option.family.id);
    if (others.length) add(report, "gear", "notes", `${label}: line "${lines[match.start]}" read as ${option.family.label || option.family.id}; it also fits ${others.join(", ")} (the line is the same)`);
    takeOption(option, match, false);
  }
  const organ = craft.organ;
  const donors = voraxLegendaryAffixPool(base.name);
  const organDonors = organ?.legendary ? donors.filter((family) => sameName(family.donor, organ.legendary)) : [];
  if (organ?.legendary && !organDonors.length) add(report, "gear", "unresolved", `${label}: organ ${organ.legendary}`, "not a Legendary this Vorax base can graft in the planner's tables");
  // Each line as a normal graft line where one holds it, else as a corroded one.
  const graftForms = (pool) => { const all = pool.flatMap((family) => family.tiers.map((tier) => ({ family, tier }))); return [...all.filter(({ tier }) => !isCorrodedTier(tier)), ...all.filter(({ tier }) => isCorrodedTier(tier))]; };
  for (const pool of [graftForms(organDonors), graftForms(donors)]) {
    for (;;) {
      const match = pool.length ? matchRun(lines, used, pool.map(({ tier }) => tier.template)) : null;
      if (!match) break;
      const { family, tier } = pool.find((candidate) => candidate.tier.template === match.template);
      // A grafted line takes a free affix row: prefixes first (the code does not say which row).
      takeOption({ group: prefixModifiers.length < 3 ? "prefix" : "suffix", family, tier: tier.tier, template: match.template }, match, true);
    }
  }
  const blend = voraxBlend(base, lines, used);
  if (blend) tally(report, "itemLines", "text");
  const implicitModifiers = [];
  lines.forEach((line, position) => { if (!used.has(position) && /gear (?:Armor|Evasion|Energy Shield)/i.test(line)) { used.add(position); implicitModifiers.push(line); tally(report, "itemLines", "text"); } });
  reportLeftovers(lines, used, label, report);
  provisionalOnce(report, "Vorax gear is read from its lines against the planner's Vorax tables (base affixes, craft families, the organ's grafted Legendary lines, each in a free affix row, prefixes first); the code's Vorax family ids are not read");
  return {
    name: base.name, base: base.name, baseId: base.id, slot: base.slot, implicitModifiers, baseAffixModifiers, baseAffixTierIds,
    prefixModifiers, suffixModifiers, craftAffixFamilyIds: families, craftAffixTierIds: tiers, craftAffixLegendary: legendary,
    level: clamp(tob.craft?.ilvl ?? 100, 1, 100, 100), itemLevel: clamp(tob.craft?.ilvl ?? 100, 1, 100, 100), energy: energyOf(tob), icon: base.icon,
    modifiers: [...implicitModifiers, ...baseAffixModifiers, ...prefixModifiers, ...suffixModifiers, ...(blend ? [blend.text] : [])],
    affixCount: baseAffixModifiers.length + prefixModifiers.length + suffixModifiers.length, defenses: {}, rarity: "vorax", ...(blend ? { beltBlendId: blend.id } : {})
  };
}

// A crafted or Vorax item whose craft tiers its item level does not allow (src/affix-tier-eligibility.js, the game's craft levels and
// Vorax item level bands: a Vorax T0 or Ultimate tier needs item level 89): kept as the code has it (the gear editor flags those
// affixes "Kept as saved"), and noted, since the code's item level and tiers disagree. Grafted legendary rows ("L", "LC") have no tier level.
function craftTierLevelNote(item, label, report) {
  if (item.rarity !== "rare" && item.rarity !== "vorax") return;
  const mode = item.rarity === "vorax" ? "vorax" : "rare";
  const groups = mode === "vorax" ? voraxCraftingSs13.affixes[item.base] : craftAffixCatalog[item.base];
  const families = [...(groups?.prefix || []), ...(groups?.suffix || [])];
  const out = [];
  (item.craftAffixFamilyIds || []).forEach((familyId, index) => {
    const tierId = String(item.craftAffixTierIds?.[index] ?? "");
    if (!tierId || isGraftTier(tierId) || item.craftAffixLegendary?.[index]) return;
    const family = families.find((entry) => entry.id === familyId);
    const tier = family?.tiers.find((entry) => String(entry.tier) === tierId);
    if (!tier) return;
    const check = craftTierEligibility(family, tier, item.itemLevel, { mode });
    if (check.allowed) return;
    const side = (groups?.prefix || []).includes(family) ? "prefix" : "suffix";
    const name = String(tier.template || family.id).replace(new RegExp(RANGE_TEST.source, "g"), "#").replace(/\n/g, " / ");
    out.push(`${side} "${name}" T${tierId}: ${check.flag}`);
  });
  if (out.length) add(report, "gear", "notes", `${label}: item level ${item.itemLevel} in the code is below what its tiers need (${out.join("; ")}); kept as the code has it (the gear editor flags these "Kept as saved")`);
}

function resolveGear(build, ids, idMap, report, state) {
  const items = wornItems(build);
  const idsItems = Array.isArray(ids?.items) ? ids.items : [];
  for (const tob of items) {
    const slot = TOB_SLOTS[tob?.slot];
    if (!slot) { tally(report, "items", "reported"); add(report, "gear", "unresolved", `${tob?.slot || "?"}: ${tob?.name || "?"}`, "not a gear slot"); continue; }
    if (state.equipmentOverrides[slot]) { tally(report, "items", "reported"); add(report, "gear", "unresolved", `${slotLabel(slot)}: ${tob.name}`, "a second item in this slot"); continue; }
    const label = slotLabel(slot);
    const idsItem = idsItems.find((entry) => entry?.slot === tob.slot) || null;
    const kind = tob.craft?.kind;
    const isLegendary = kind === "legendary" || idsItem?.legendary != null || (!kind && legendaryEntriesNamed(tob.name).length > 0);
    const built = kind === "vorax" || /^Vorax\b/i.test(tob.craft?.base || tob.name || "") ? resolveVoraxItem(tob, report, label, idMap)
      : isLegendary ? resolveLegendaryItem(tob, idsItem, idMap, report, label)
      : resolveRareItem(tob, idsItem, report, label);
    if (!built) { tally(report, "items", "reported"); add(report, "gear", "unresolved", `${label}: ${tob.name}`, "item not in the planner's gear catalogs"); continue; }
    const id = `gear-tob1-${slot}`;
    const inventoryItem = { id, ...built, source: "tob1" };
    state.equipmentInventory.push(inventoryItem);
    const { id: ignored, source, slot: itemSlot, ...override } = inventoryItem;
    state.equipmentOverrides[slot] = { ...override, source: "tob1", sourceInventoryId: id };
    add(report, "gear", "imported", `${label}: ${built.name} (${built.modifiers.length + (built.corrosionModifiers?.length || 0)} lines)`);
    craftTierLevelNote(built, label, report);
  }
  state.disabledEquipmentSlots = state.disabledEquipmentSlots.filter((slot) => !state.equipmentOverrides[slot]);
}

// ---------------------------------------------------------------- skills

const skillByName = new Map(refdataSkillCatalogSs13.map((entry) => [plain(entry.name), entry]));
const supportByName = new Map(refdataSupportCatalogSs13.map((entry) => [plain(entry.name), entry]));
const capturedSetups = new Map(selenaCompleteSkillLoadoutSs13.setups.map((setup) => [setup.name, setup]));

/** A Noble / Magnificent / progression / Activation Medium support's config from the code's tier, values and stars (format notes §5). */
function supportConfig(name, entry, report, label) {
  const values = finite(entry?.values);
  if (isActivationMedium(name)) {
    const lines = activationMediumAffixLines(name);
    if (!lines) return null;
    // The format's line groups: each distinct line shape in card order, a cooldown / duration choice one group; the planner's lines
    // group the same way (src/data/skills/special-support-tiers-ss13.js), its choice lines sharing a choiceGroup.
    const groups = [];
    lines.forEach((line, index) => { const last = groups[groups.length - 1]; if (line.choiceGroup && last && lines[last[0]].choiceGroup === line.choiceGroup) last.push(index); else groups.push([index]); });
    const tiers = Array.isArray(entry?.line_tiers) ? entry.line_tiers : [];
    const bonus = entry?.bonus === "duration" ? "duration" : "cooldown";
    // `cardTier`: one tier for the whole card (an older shape: `tier` beside `values`, no `line_tiers`); a line the card has no row
    // for at that tier is not on the card (Preparation's T0 has no "every N s" line).
    const read = (cardTier) => {
      let valueIndex = 0;
      const configs = lines.map(() => ({ tier: null, rolls: [] }));
      const notes = [];
      let outside = false;
      groups.forEach((group, groupIndex) => {
        const pick = group.length > 1 ? group.find((index) => (bonus === "duration" ? /Duration/i : /Cooldown/i).test(lines[index].options[0]?.text || "")) ?? group[0] : group[0];
        const wanted = tiers[groupIndex] != null ? Number(tiers[groupIndex]) : cardTier ?? Math.min(...lines[pick].options.map((option) => option.tier));
        const option = lines[pick].options.find((candidate) => candidate.tier === wanted);
        if (!option) { if (cardTier == null || tiers[groupIndex] != null) notes.push(`${label}: ${name} line ${groupIndex + 1} has no tier ${wanted} in the planner's table; left at its default`); return; }
        const rolls = option.ranges.map((range) => {
          const value = values[valueIndex++];
          if (!Number.isFinite(value)) return range.max;
          if (value < range.min || value > range.max) { outside = true; notes.push(`${label}: ${name} line ${groupIndex + 1} value ${value} is outside its T${option.tier} range (${range.min}–${range.max}); kept within it`); }
          return Math.max(range.min, Math.min(range.max, value));
        });
        configs[pick] = { tier: option.tier, rolls };
      });
      return { configs, notes, outside: outside || valueIndex < values.length };
    };
    const cardTier = !Array.isArray(entry?.line_tiers) && entry?.tier != null && Number.isInteger(Number(entry.tier)) ? Number(entry.tier) : null;
    let result = read(null);
    if (cardTier != null) {
      const byCard = read(cardTier);
      if (!byCard.outside) {
        result = byCard;
        add(report, "skills", "notes", `${label}: ${name} has one tier for the card (\`tier\` "${entry.tier}", no \`line_tiers\`); read as T${cardTier} on every line, where its values fit`);
        provisionalOnce(report, "An Activation Medium written with one card `tier` and no `line_tiers` (an older shape) is read at that tier on every line group when its values fall inside that tier's ranges");
      } else result.notes.push(`${label}: ${name} card tier "${entry.tier}" does not hold its values; read as the format reads a Medium with no line_tiers (best tiers)`);
    }
    for (const note of result.notes) add(report, "skills", "notes", note);
    provisionalOnce(report, "Activation Medium tiers: the format's line groups are read in the planner's line order, its values one per range of the chosen lines; a missing tier is the best, a missing value the top of its range (format notes §5)");
    return { lines: result.configs };
  }
  const special = specialSupportTierData(name), progression = progressionSupportTierData(name);
  if (!special && !progression) return null;
  const stars = Number.isFinite(Number(entry?.stars)) ? Math.max(1, Math.min(5, Math.round(Number(entry.stars)))) : null;
  if (stars == null) { add(report, "skills", "notes", `${label}: ${name} has no stars in the code, so the format reads it as an ordinary support; the planner's default tier and stars are kept`); return null; }
  const textValues = (entry?.lines || []).flatMap((line) => numbersOf(line));
  const gap = (value, min, max) => (value < min ? min - value : value > max ? value - max : 0);
  const starPart = !special && !progressionSupportHasStars(name) ? {} : { stars, starScaleVersion: 2 };
  if (special) {
    const roll = values[0] ?? textValues.find((value) => special.some((tier) => gap(value, tier.min, tier.max) === 0));
    const fit = Number.isFinite(roll) ? special.filter((tier) => gap(roll, tier.min, tier.max) === 0) : [];
    const tier = fit.find((candidate) => String(candidate.tier) === String(entry?.tier)) || fit[0] || special.find((candidate) => String(candidate.tier) === String(entry?.tier));
    if (!tier) { add(report, "skills", "notes", `${label}: ${name} tier ${entry?.tier} / roll ${roll ?? "none"} not in the planner's table; default tier kept`); return starPart; }
    if (entry?.tier != null && String(entry.tier) !== String(tier.tier)) add(report, "skills", "notes", `${label}: ${name} roll ${roll} is tier ${tier.tier} by the planner's table; the code says tier ${entry.tier}`);
    return { tier: tier.tier, roll: Number.isFinite(roll) ? Math.max(tier.min, Math.min(tier.max, roll)) : tier.max, ...starPart };
  }
  // The code's tier, else the tier whose card text its lines are, else the tier whose ranges hold its values.
  const codeLines = (entry?.lines || []).map(tobLine);
  const byLines = codeLines.length ? progression.map((candidate) => ({ candidate, rolls: templateValues(candidate.text, codeLines.join(" | ")) })).find((fit) => fit.rolls) : null;
  const holds = (candidate) => values.length >= candidate.ranges.length && candidate.ranges.every((range, index) => gap(values[index], range.min, range.max) === 0);
  const tier = progression.find((candidate) => entry?.tier != null && String(candidate.tier) === String(entry.tier)) || byLines?.candidate || progression.find(holds) || null;
  if (!tier) { add(report, "skills", "notes", `${label}: ${name} tier ${entry?.tier ?? "none"} / values ${values.join(", ") || "none"} not in the planner's table; default tier kept`); return starPart.stars ? starPart : null; }
  const tierValues = !values.length && byLines?.candidate === tier ? byLines.rolls : values;
  const rolls = tier.ranges.map((range, index) => { const value = tierValues[index]; return Number.isFinite(value) ? Math.max(range.min, Math.min(range.max, value)) : range.max; });
  return { tier: tier.tier, rolls, ...starPart };
}

function resolveSkills(build, ids, idMap, report, state) {
  const skills = state.skills;
  const code = build.skills || {};
  const used = new Set();
  const idSkills = ids?.skills || {};
  const setupFor = (tob, board, slotIndex) => {
    if (!tob) return "";
    const label = `${board === "auras" ? "Passive" : "Skill"} ${slotIndex + 1}`;
    const idEntry = idSkills[board === "auras" ? "passive" : "active"]?.[slotIndex];
    const idName = idEntry?.id != null ? idMap.itemBases?.[String(idEntry.id)]?.[0] : null;
    // An item's Main Skill replacement (Immolating World's True Flame Immolation, Necklace of Firebird's Barrier Burst): the planner
    // grants it from the item into Active slot 1 and reads the slot's supports from `item:<skill>` (src/item-main-skill-replacement.js).
    const granted = ITEM_GRANTED_SKILL_NAMES.find((name) => sameName(name, tob.name));
    if (granted) {
      tally(report, "skills", "text");
      if (board !== "skills" || slotIndex !== 0) { add(report, "skills", "unresolved", `${label}: ${granted}`, "an item's Main Skill replacement takes Active slot 1 in the planner"); return ""; }
      add(report, "skills", "imported", `${label}: ${granted}${tob.granted_by ? ` (granted by ${tob.granted_by}; the planner grants it from the item and keeps these supports for it)` : ""}`);
      addSupports(itemSkillSupportsKey(granted), granted, tob, idEntry);
      return "";
    }
    const catalog = skillByName.get(plain(tob.name));
    if (!catalog) { tally(report, "skills", "reported"); add(report, "skills", "unresolved", `${label}: ${tob.name}`, "not in the planner's skill catalog"); return ""; }
    tally(report, "skills", idName && sameName(idName, catalog.name) ? "id" : "text");
    if (idName && !sameName(idName, catalog.name)) add(report, "skills", "notes", `${label}: skill id ${idEntry.id} is ${idName}, the code names ${tob.name}; read by name`);
    if (tob.granted_by) { add(report, "skills", "notes", `${label}: ${catalog.name} is granted by ${tob.granted_by}; the planner grants it itself`); return ""; }
    const level = clamp(tob.level ?? 20, 1, 40, 20);
    const name = catalog.name;
    let key;
    if (capturedSetups.has(name) && !used.has(name)) {
      key = name; used.add(name);
      skills.setupEnabled[key] = tob.enabled !== false;
      skills.skillLevels[key] = { baseLevel: level };
      for (const support of capturedSetups.get(name).supports) skills.supportEnabled[`${key}:${support.name}`] = false;
    } else {
      key = `tob1-skill-${board}-${slotIndex + 1}`;
      skills.customSetups.push({ instanceId: key, role: catalog.role, name, baseLevel: level, addedLevels: 0, supports: [], enabledSupportSlots: 0, ...(Number.isFinite(catalog.sealedManaPercent) ? { sealedManaPercent: catalog.sealedManaPercent } : {}), source: catalog.source || "tob1", custom: true, ...(board === "skills" && catalog.role === "aura" ? { boardTab: "skills" } : {}) });
      if (tob.enabled === false) skills.setupEnabled[key] = false;
    }
    add(report, "skills", "imported", `${label}: ${name} Lv ${level}${tob.level_guessed ? " (the code marks this level as guessed)" : ""}`);
    if (tob.fixed_level) add(report, "skills", "notes", `${label}: ${name} has a fixed level in the code; the planner adds the build's level lines`);
    if (tob.hand_cast === false) add(report, "skills", "unresolved", `${label}: ${name} "Hand Cast" off`, "the planner decides which skills are pressed (Config tab: Skill use)");
    if (tob.rotation_casts != null) add(report, "skills", "unresolved", `${label}: ${name} rotation ${tob.rotation_casts} casts`, "the planner decides which skills are pressed (Config tab: Skill use)");
    if (Array.isArray(tob.module_affixes) && tob.module_affixes.length && isModuleSkillName(name)) {
      const options = moduleAffixOptions();
      const slots = tob.module_affixes.map((affixName) => { const record = options.find((option) => sameName(option.name, affixName)); if (!record) add(report, "skills", "unresolved", `${label}: ${name} affix ${affixName}`, "not a module affix the planner has"); return record ? { id: record.id } : null; });
      const normalized = normalizeModuleProtocols({ [key]: slots });
      if (normalized) skills.moduleProtocols = { ...(skills.moduleProtocols || {}), ...normalized };
    }
    addSupports(key, name, tob, idEntry);
    if (Array.isArray(tob.ingredients) && tob.ingredients.some(Boolean)) readIngredients(tob.ingredients, name, catalog.role, label);
    return key;
  };
  // Sage's Scent Bottle Ingredients on an Elixir skill (`ingredients`, a field the format notes do not list): each name by its
  // category in the planner's Ingredient lists (Damage / Defense / Functional for the Basic bottle, the Special list for Licorice
  // Tincture Blend's Special bottle, where a Functional name is that bottle's Functional slot), the skill as that bottle's Elixir.
  function readIngredients(names, elixir, role, label) {
    const scent = state.hero.sageScent ||= { elixir: "", damage: "", defense: "", functional: "" };
    if (!String(state.hero.selectedHeroId || "").startsWith("sage-")) { names.filter(Boolean).forEach((name) => add(report, "skills", "unresolved", `${label}: ${elixir} Ingredient ${name}`, "Scent Bottle Ingredients are Sage's; the hero is not Sage")); return; }
    if (role !== "elixir") { names.filter(Boolean).forEach((name) => add(report, "skills", "unresolved", `${label}: ${elixir} Ingredient ${name}`, "not an Elixir Skill")); return; }
    const categoryOf = (name) => ["damage", "defense", "functional", "special"].find((category) => sageScentIngredientsSs13[category].some((entry) => sameName(entry.name, name)));
    const found = names.filter(Boolean).map((name) => ({ name, category: categoryOf(name) }));
    const special = found.some((entry) => entry.category === "special");
    for (const { name, category } of found) {
      const canonical = category ? sageScentIngredientsSs13[category].find((entry) => sameName(entry.name, name)).name : null;
      const field = !category ? null : category === "special" ? "special" : special && category === "functional" ? "specialFunctional" : special ? null : category;
      if (!field) { add(report, "skills", "unresolved", `${label}: ${elixir} Ingredient ${name}`, category ? "a Basic bottle Ingredient beside the Special bottle's" : "not a Scent Bottle Ingredient in the planner's lists"); continue; }
      if (scent[field] && scent[field] !== canonical) { add(report, "skills", "unresolved", `${label}: ${elixir} Ingredient ${name}`, `the ${field} slot already holds ${scent[field]}`); continue; }
      scent[field] = canonical;
      scent[special ? "specialElixir" : "elixir"] = elixir;
      add(report, "skills", "imported", `${label}: ${elixir} Ingredient ${canonical} (${special ? "Special" : "Basic"} Scent Bottle, ${field})`);
    }
    provisionalOnce(report, "Sage's Scent Bottle Ingredients are read from an Elixir skill's `ingredients` (a field the format notes do not list), each by its category in the planner's Ingredient lists");
  }
  function addSupports(key, name, tob, idEntry) {
    const order = ["", "", "", "", ""];
    (tob.supports || []).slice(0, 5).forEach((support, position) => {
      if (!support) return;
      const supportName = typeof support === "string" ? support : support.name;
      const supportCatalog = supportByName.get(plain(supportName));
      const supportId = idEntry?.supports?.[position];
      const idSupport = supportId != null ? idMap.itemBases?.[String(supportId)]?.[0] : null;
      const supportLabel = `${name} support ${position + 1}`;
      // Clockwork Core is Youga – The Ultimate One's trait support: the planner applies it from the trait (locked, its socket costs Energy).
      if (!supportCatalog && sameName(supportName, "Clockwork Core")) { add(report, "skills", "notes", `${supportLabel}: Clockwork Core is applied by the planner from Youga's base trait`); return; }
      if (!supportCatalog) { tally(report, "supports", "reported"); add(report, "skills", "unresolved", `${supportLabel}: ${supportName}`, "not in the planner's support catalog"); return; }
      tally(report, "supports", idSupport && sameName(idSupport, supportCatalog.name) ? "id" : "text");
      if (idSupport && !sameName(idSupport, supportCatalog.name)) add(report, "skills", "notes", `${supportLabel}: support id ${supportId} is ${idSupport}, the code names ${supportName}; read by name`);
      const config = typeof support === "object" ? supportConfig(supportCatalog.name, support, report, supportLabel) : null;
      const starSupport = Boolean(specialSupportTierData(supportCatalog.name) || (progressionSupportTierData(supportCatalog.name) && progressionSupportHasStars(supportCatalog.name)));
      const supportLevel = starSupport ? (supportCatalog.level || 20) : clamp(support?.level ?? 20, 1, 40, 20);
      const stateKey = `${key}:${supportCatalog.name}`;
      const captured = capturedSetups.get(key)?.supports.find((entry) => entry.name === supportCatalog.name);
      skills.supportEnabled[stateKey] = true;
      if (captured) skills.supportLevels[stateKey] = supportLevel;
      else (skills.customSupports[key] ||= []).push({ name: supportCatalog.name, level: supportLevel, manaCostMultiplierPercent: specialSupportTierData(supportCatalog.name) ? 110 : supportCatalog.manaCostMultiplierPercent ?? 100, effects: structuredClone(supportCatalog.effects || []), custom: true });
      if (config) skills.specialSupportConfigs[stateKey] = config;
      order[position] = supportCatalog.name;
      const configText = config?.stars ? `, ${config.stars}★${config.tier != null ? ` T${config.tier}` : ""}` : config?.lines ? `, ${config.lines.filter((line) => line.tier != null).map((line) => `T${line.tier}`).join(" / ")}` : "";
      add(report, "skills", "imported", `${supportLabel}: ${supportCatalog.name}${starSupport ? "" : ` Lv ${supportLevel}`}${configText}${support?.level_guessed ? " (the code marks this level as guessed)" : ""}`);
    });
    skills.supportOrder[key] = order;
  }
  const active = Array.isArray(code.active) ? code.active : [];
  const passive = Array.isArray(code.passive) ? code.passive : [];
  skills.boardSlots.skills = Array.from({ length: 5 }, (_, index) => setupFor(active[index], "skills", index));
  skills.boardSlots.auras = Array.from({ length: 4 }, (_, index) => setupFor(passive[index], "auras", index));
  if (code.main && !sameName(active[0]?.name, code.main)) add(report, "skills", "notes", `The code's main skill is ${code.main}; the planner's Main Skill is the skill in Active slot 1 (${active[0]?.name || "empty"}), as in game`);
}

// ---------------------------------------------------------------- talents

export const TYPE_LABELS = { micro: "Micro Talent", medium: "Medium Talent", legendary: "Legendary Medium Talent" };

// An Ethereal Prism's base: its name ("Ethereal Prism: Fiery Fantasy"), its `core`, or its base line (format notes §7, prisms.md:
// "Replaces the Core Talent … with <base>", Haze's "Adds an additional effect …", Phantasmagoria's "+75% to the effects of Random Affixes").
function prismBaseOf(prism) {
  const fromName = String(prism?.name || "").replace(/^Ethereal Prism:?\s*/i, "").trim();
  const named = etherealPrismBases.find((base) => sameName(base, fromName) || sameName(base, prism?.core));
  if (named) return named;
  const text = tobLine(prism?.base_text || "");
  const replaced = text.match(/\bwith ([^.]+?)\.?$/)?.[1];
  const byText = etherealPrismBases.find((base) => sameName(base, replaced));
  if (byText) return byText;
  if (/^Adds an additional effect/i.test(text)) return "Haze";
  return etherealPrismBases.find((base) => looseKey(prismBaseEffect("ethereal", base)).replace(/\.$/, "") === looseKey(text).replace(/\.$/, "")) || null;
}

function resolveInverseImage(inverse, treeName, report, state) {
  const slot = Array.isArray(inverse?.slot) ? inverse.slot : null;
  if (!slot) { tally(report, "prisms", "reported"); add(report, "talents", "unresolved", `${treeName}: Inverse Image`, "no slot"); return null; }
  const rolls = {};
  for (const [kind, range] of Object.entries(inverseImageRolls)) {
    const value = Number(inverse?.[kind]);
    if (Number.isFinite(value) && value >= range.min && value <= range.max) rolls[kind] = Math.round(value);
    else { rolls[kind] = range.min; add(report, "talents", "notes", `${treeName}: Inverse Image ${range.label} ${inverse?.[kind] ?? "missing"} is not in ${range.min}…${range.max}; set to ${range.min}`); }
  }
  const id = `tob1-prism-${state.talents.prismInventory.length + 1}`;
  const crafted = { id, type: "inverse", base: "Inverse Image", radiusAffix: "", rareAffix: "", legendaryAffix: "", inverseRolls: rolls };
  state.talents.prismInventory.push(crafted);
  state.talents.installedPrisms[treeName] = id;
  state.talents.installedPrismNodes[treeName] = `${slot[0]},${slot[1]}`;
  tally(report, "prisms", "text");
  add(report, "talents", "imported", `${treeName}: Inverse Image at ${slot[0]},${slot[1]} (Micro ${rolls.micro}, Medium ${rolls.medium}, Legendary Medium ${rolls.legendary})`);
  return crafted;
}

function resolvePrism(prism, treeName, report, state) {
  const name = String(prism?.name || "");
  if (/Inverse Image/i.test(name)) return resolveInverseImage(prism, treeName, report, state);
  const base = prismBaseOf(prism);
  const slot = Array.isArray(prism?.slot) ? prism.slot : null;
  if (!base || !slot) { tally(report, "prisms", "reported"); add(report, "talents", "unresolved", `${treeName}: prism ${name || "?"}`, !slot ? "no slot" : "not an Ethereal Prism base the planner has"); return null; }
  const id = `tob1-prism-${state.talents.prismInventory.length + 1}`;
  const crafted = { id, type: "ethereal", base, radiusAffix: "", rareAffix: "", legendaryAffix: "" };
  // The planner's affix lists hold each value as offered (Phantasmagoria's ×1.75 rolls are options of their own); "+" ignored.
  const pick = (list, text) => list.find((option) => looseKey(option) === looseKey(text));
  if (prism.area) {
    const area = String(prism.area).toLowerCase().replace(/\s+/g, "");
    const option = prismAffixes.radius.find((text) => text.toLowerCase().includes(` ${area} `));
    if (option) crafted.radiusAffix = option; else add(report, "talents", "unresolved", `${treeName}: prism area ${prism.area}`, "not a planner prism area");
  }
  if (prism.slot2) {
    const option = pick(prismAffixes.rare, prism.slot2);
    if (option) crafted.rareAffix = option; else add(report, "talents", "unresolved", `${treeName}: prism line ${prism.slot2}`, "not a planner prism affix");
  }
  if (prism.slot3) {
    // A mutated core ("<downside> | Mutated Core Talents no longer replace …") is the planner's mutation affix of this base.
    const option = pick([...prismAffixes.legendary, ...prismMutationDownsides.map((downside) => prismMutationAffix(base, downside))], prism.slot3);
    if (option) crafted.legendaryAffix = option; else add(report, "talents", "unresolved", `${treeName}: prism line ${prism.slot3}`, "not a planner prism affix");
  }
  const coreLines = (prism.core_add || []).map(tobLine).filter(Boolean);
  if (coreLines.length && base === "Haze") {
    const option = pick(prismHazeBaseAffixes, coreLines.join(" · "));
    if (option) crafted.baseAffix = option; else add(report, "talents", "unresolved", `${treeName}: Haze core line ${coreLines.join(" / ")}`, "not a planner Haze base affix");
  } else if (coreLines.length && !prismHasMutatedCore(crafted)) add(report, "talents", "notes", `${treeName}: the prism's core lines are the planner's own for ${base}`);
  for (const line of prism.lines || []) add(report, "talents", "unresolved", `${treeName}: prism line ${line}`, "a free prism line; the planner reads prisms from their base and affixes");
  state.talents.prismInventory.push(crafted);
  state.talents.installedPrisms[treeName] = id;
  state.talents.installedPrismNodes[treeName] = `${slot[0]},${slot[1]}`;
  tally(report, "prisms", "text");
  add(report, "talents", "imported", `${treeName}: Ethereal Prism ${base} at ${slot[0]},${slot[1]}${crafted.radiusAffix ? `, ${crafted.radiusAffix}` : ""}`);
  return crafted;
}

function resolveTalents(build, ids, idMap, report, state) {
  const pages = Array.isArray(build.talents) ? build.talents : [];
  const selectedTrees = ["", "", "", ""];
  pages.slice(0, 4).forEach((page, slot) => {
    const board = String(page?.board || "");
    if (!board) return;
    const idPage = ids?.talents?.[slot];
    const byId = idPage?.board != null ? idMap.professions?.[String(idPage.board)] : null;
    const treeName = Object.keys(allProfessionTalentCatalogueSs13).find((name) => sameName(name, board.replace(/_/g, " "))) || null;
    if (!treeName) { add(report, "talents", "unresolved", `Talent page ${slot + 1}: ${board}`, "not a planner talent tree"); return; }
    if (byId && !sameName(byId, treeName)) add(report, "talents", "notes", `Talent page ${slot + 1}: board id ${idPage.board} is ${byId}, the code names ${board}; read by name`);
    selectedTrees[slot] = treeName;
    const catalogue = allProfessionTalentCatalogueSs13[treeName];
    const idNodes = new Map((idPage?.nodes || []).map(([column, row, id]) => [`${column},${row}`, id]));
    // The prism (or Inverse Image) first: an Inverse Image's mirrored cells hold its copies (src/prism-crafting.js prismTalentNodes).
    if (page.prism && page.inverse) add(report, "talents", "unresolved", `${treeName}: Inverse Image`, "the page also has a prism; one per page in the planner");
    const prism = page.prism ? resolvePrism(page.prism, treeName, report, state) : page.inverse ? resolveInverseImage(page.inverse, treeName, report, state) : null;
    const prismBase = prism?.type === "ethereal" ? prism.base : null;
    const nodes = prism ? prismTalentNodes(catalogue.nodes, prism, state.talents.installedPrismNodes[treeName]) : catalogue.nodes;
    let points = 0, allocated = 0;
    for (const node of page.nodes || []) {
      const [column, row, rank] = Array.isArray(node) ? node.map(Number) : [];
      const label = `${treeName} node ${column},${row}`;
      const entry = nodes.find((candidate) => candidate.coordinate[0] === column && candidate.coordinate[1] === row);
      if (!entry || !(rank > 0)) { tally(report, "talentNodes", "reported"); add(report, "talents", "unresolved", `${label} (rank ${rank})`, entry ? "no points" : "no planner node at that position"); continue; }
      const id = idNodes.get(`${column},${row}`);
      const found = id != null ? talentFromId(id, idMap) : null;
      tally(report, "talentNodes", found && found.tree === treeName && found.coordinate === `${column},${row}` ? "id" : "text");
      if (rank > 6) add(report, "talents", "notes", `${label}: rank ${rank} kept at 6, the planner's limit`);
      state.talentRanks[`${treeName}:${column},${row}`] = Math.min(6, rank);
      points += rank; allocated += 1;
    }
    add(report, "talents", "imported", `${treeName}: ${allocated} nodes, ${points} points`);
    const idCores = new Set((idPage?.core || []).filter((id) => id != null).map((id) => talentFromId(id, idMap)?.core?.name).filter(Boolean));
    for (const coreName of page.core || []) {
      const core = catalogue.coreTalents?.find((entry) => sameName(entry.name, coreName));
      if (!core && prismBase && sameName(prismBase, coreName)) { add(report, "talents", "notes", `${treeName}: core ${coreName} comes from the installed prism`); continue; }
      if (!core) { tally(report, "talentCores", "reported"); add(report, "talents", "unresolved", `${treeName}: core ${coreName}`, "not a core of this tree in the planner"); continue; }
      tally(report, "talentCores", idCores.has(core.name) ? "id" : "text");
      state.talents.coreSelections[`${treeName}:${core.unlockPoints}`] = core.name;
      add(report, "talents", "imported", `${treeName}: core ${core.name}`);
    }
  });
  state.talents.selectedTrees = selectedTrees;
}

// ---------------------------------------------------------------- slates

// Placement (format notes, slate-placement.md): `cell` is [column, row] from the top left, 0-based, of the shape's bounding box after
// `flip` (a left-right mirror, first) and `rotation` (quarter turns clockwise, rows growing down); the board is 6 × 6 with rows of
// 2, 4, 6, 6, 4, 2 cells, centred, so it is the planner's board with column and row one lower. A shape's unturned cells, restated
// from the notes' "Shapes" section because the fields mean nothing without them (the planner's own drawings of the same game shapes are
// src/slate-judgment.js); a Nether King's Divinity's `cell` is its Source and its cells are the planner's own growth table's.
export const SHAPE_CELLS = {
  L: [[0, 0], [0, 1], [0, 2], [1, 2]], T: [[0, 0], [1, 0], [2, 0], [1, 1]], Box: [[0, 0], [1, 0], [0, 1], [1, 1]], S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  "1x1": [[0, 0]], "Fallen Starlight": [[0, 0], [0, 1]], "A Corner of Divinity": [[0, 0], [0, 1], [1, 1]],
  "Space Rift": [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5]], "Pedigree of Gods": [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]],
  "Residence of Stars": [[2, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2], [3, 2], [1, 3]]
};
// The planner draws one Z / L / O / T per god (craftedSlateShape index 0-3); the format's S (Z when flipped), L, Box, T.
export const GOD_SHAPE_INDEX = { S: 0, Z: 0, L: 1, Box: 2, T: 3 };
// Read as the format's own reader does (its MIT conformance set, tests/fixtures/tob1-conformance/slates.json): `shape: "Z"` is S with
// `flip` toggled, and a Space Rift is at rotation 0 whatever is stored.
export function formatCells(shape, cell, rotation, flip) {
  if (shape === "Z") { shape = "S"; flip = !flip; }
  if (shape === "Space Rift") rotation = 0;
  let points = (SHAPE_CELLS[shape] || []).map(([column, row]) => [flip ? -column : column, row]);
  for (let turn = 0; turn < ((Number(rotation) || 0) % 4 + 4) % 4; turn += 1) points = points.map(([column, row]) => [-row, column]);
  const minColumn = Math.min(...points.map(([column]) => column)), minRow = Math.min(...points.map(([, row]) => row));
  return points.map(([column, row]) => [column - minColumn + cell[0] + 1, row - minRow + cell[1] + 1]);
}

/** A slate talent text -> the planner's "Tree: Type: effect" value. Several trees with the same text: the first, noted. */
function slateTalentByText(text, { trees = null, tree = null, kind = null } = {}) {
  const want = looseKey(text);
  const pool = Object.values(divinitySlateAffixesSs13).flat().filter((entry) => (!trees || trees.includes(entry.tree)) && (!tree || sameName(entry.tree, tree)) && (!kind || entry.name === TYPE_LABELS[kind]) && looseKey(entry.effect) === want);
  if (!pool.length) return null;
  return { value: `${pool[0].tree}: ${pool[0].name}: ${pool[0].effect}`, others: [...new Set(pool.slice(1).map((entry) => entry.tree))].filter((name) => name !== pool[0].tree) };
}

function netherNodeByText(text) {
  const want = looseKey(text);
  const nodes = netherKingNodesSs14.filter((node) => looseKey(node.effect) === want);
  return nodes.length ? `Nether King: ${nodes[0].name}: ${nodes[0].effect}` : null;
}

// A Nether King's fixed slot holds its own nodes, its Brand slots any talent: by text, the fixed slot looks at the Nether King nodes
// first, a Brand slot at the trees first.
function resolveSlateTalents(slate, list, idList, idMap, report, label, { trees = null, nether = null, pedigreeOffset = null } = {}) {
  return (list || []).map((text, index) => {
    const id = idList?.[index];
    const pedigreeSlot = pedigreeOffset == null ? null : pedigreeOffset + index;
    if (id != null) {
      const byId = (nether ? netherKingNodeAffix(id) : null) || slateTalentAffix(id, idMap, pedigreeSlot);
      const effect = byId ? byId.replace(/^[^:]+: [^:]+: /, "").replace(/^.* — /, "") : null;
      if (byId && looseKey(effect) === looseKey(text)) { tally(report, "slateTalents", "id"); return byId; }
    }
    const netherValue = nether ? netherNodeByText(text) : null;
    const found = nether === "fixed" && netherValue ? null : slateTalentByText(text, { trees }) || (nether ? null : slateTalentByText(text));
    const value = found?.value || netherValue;
    if (!value) { tally(report, "slateTalents", "reported"); add(report, "slates", "unresolved", `${label}: talent "${tobLine(text)}"`, "not a planner slate talent"); return ""; }
    if (found?.others?.length) add(report, "slates", "notes", `${label}: "${tobLine(text)}" is the same talent in ${[value.split(":")[0], ...found.others].join(", ")}; read as ${value.split(":")[0]}'s (the line is the same)`);
    tally(report, "slateTalents", "text");
    return value;
  });
}

function legendarySlateTalents(slate, idList, idMap, report, label, name) {
  const affixes = [];
  (slate.mods || []).forEach((mod, index) => {
    const id = idList?.[index];
    const pedigreeSlot = name === "Pedigree of Gods" ? index : null;
    const byId = id != null ? slateTalentAffix(id, idMap, pedigreeSlot) : null;
    if (byId && looseKey(byId.replace(/^[^:]+: [^:]+: /, "")) === looseKey(mod?.text)) { tally(report, "slateTalents", "id"); affixes.push(byId); return; }
    const found = slateTalentByText(mod?.text, { tree: mod?.god, kind: mod?.kind }) || slateTalentByText(mod?.text, { tree: mod?.god }) || slateTalentByText(mod?.text);
    if (!found || (pedigreeSlot != null && !isValidPedigreeAffix(pedigreeSlot, found.value))) { tally(report, "slateTalents", "reported"); add(report, "slates", "unresolved", `${label}: talent "${tobLine(mod?.text)}" (${mod?.god || "?"} ${mod?.kind || ""})`, found ? "not valid in that Pedigree slot" : "not a planner slate talent"); affixes.push(""); return; }
    tally(report, "slateTalents", "text"); affixes.push(found.value);
  });
  (slate.core_talents || []).forEach((coreName, offset) => {
    const slotIndex = affixes.length;
    const id = idList?.[(slate.mods || []).length + offset];
    const byId = id != null ? slateTalentAffix(id, idMap, slotIndex) : null;
    if (byId && byId.includes(`${coreName} — `)) { tally(report, "slateTalents", "id"); affixes.push(byId); return; }
    const value = pedigreeAffixPool.filter((entry) => entry.talentName && sameName(entry.talentName, coreName)).map(pedigreeAffixValue).find((candidate) => isValidPedigreeAffix(slotIndex, candidate));
    if (!value) { tally(report, "slateTalents", "reported"); add(report, "slates", "unresolved", `${label}: core ${coreName}`, "not a Pedigree core the planner has for that slot"); return; }
    tally(report, "slateTalents", "text"); affixes.push(value);
  });
  return affixes;
}

export const SPARKS = {
  Up: ["Sparks of Moth Fire", "1001"], Left: ["Sparks of Moth Fire", "1002"], Down: ["Sparks of Moth Fire", "1003"], Right: ["Sparks of Moth Fire", "1004"],
  All: ["When Sparks Set the Prairie Ablaze", "9001"], RiftLeft: ["Space Rift", "7001"], RiftRight: ["Space Rift", "7002"], Residence: ["Residence of Stars", "8001"]
};

function resolveSlates(build, ids, idMap, report, state) {
  const slates = Array.isArray(build.slates) ? build.slates : [];
  const idSlates = Array.isArray(ids?.slates) ? ids.slates : [];
  const records = [];
  slates.forEach((slate, position) => {
    const id = `tob1-slate-${position + 1}`;
    const kind = slate?.kind;
    const idList = idSlates[position]?.talents || null;
    let crafted = null, plannerShape = null, cells = null, title = "";
    if (kind === "god") {
      const god = slate.god, godKey = plannerGodKey(god), index = GOD_SHAPE_INDEX[slate.shape];
      title = `${god || "?"} slate (${slate.shape || "?"})`;
      if (!godKey || index == null) { tally(report, "slates", "reported"); add(report, "slates", "unresolved", title, !godKey ? "the planner has no crafted slates for this god" : "not a god slate shape"); return; }
      const trees = divinitySlateTreeFamiliesSs13[god] || null;
      const fixed = resolveSlateTalents(slate, (slate.fixed || []).slice(0, 2), idList, idMap, report, title, { trees });
      const random = resolveSlateTalents(slate, (slate.branded || []).slice(0, 3), idList?.slice((slate.fixed || []).length), idMap, report, title, { trees });
      while (fixed.length < 2) fixed.push("");
      while (random.length < 3) random.push("");
      const shape = `${godKey}-${index}`;
      crafted = { id, name: god, god, shape, rotation: 0, flipX: 1, flipY: 1, affixes: [...fixed, ...random].filter(Boolean), affixGroups: { fixed, random }, rarity: "magic", icon: craftedSlateIconPath(godKey, index) };
      plannerShape = craftedSlateShape(shape, god, god);
      if (Array.isArray(slate.cell)) cells = formatCells(slate.shape, slate.cell, slate.rotation, slate.flip);
    } else if (kind === "netherking") {
      const gameName = `Nether King's Divinity: ${slate.divinity}`;
      const name = GAME_SLATE_NAME_ALIASES[gameName] || gameName;
      title = gameName;
      if (!legendarySlateShapes[name]) { tally(report, "slates", "reported"); add(report, "slates", "unresolved", title, "not a Nether King's Divinity the planner has"); return; }
      const fixed = resolveSlateTalents(slate, (slate.fixed || []).slice(0, 2), idList, idMap, report, title, { nether: "fixed" });
      const brand = resolveSlateTalents(slate, (slate.branded || []).slice(0, 3), idList?.slice((slate.fixed || []).length), idMap, report, title, { nether: "brand" });
      while (fixed.length < 2) fixed.push("");
      while (brand.length < 3) brand.push("");
      crafted = { id, name, god: "Nether King", shape: "authority", rotation: 0, flipX: 1, flipY: 1, affixes: [...fixed, ...brand].filter(Boolean), affixGroups: { fixed, brand }, rarity: "legendary", icon: "" };
      if (slate.effect) {
        const effect = Object.keys(BANISHMENT_EFFECTS).find((entry) => sameName(entry, slate.effect));
        if (slate.divinity === "Banishment" && effect) crafted.authorityEffect = effect;
        else add(report, "slates", "unresolved", `${title}: effect ${slate.effect}`, "not a Banishment effect the planner has");
      }
      plannerShape = legendarySlateShapes[name];
      // The Source and its grown cells from the planner's own growth table (src/data/slates/nether-king-growth-ss14.js).
      if (Array.isArray(slate.cell)) cells = NETHER_KING_GROWTH[name]?.sources?.[`${slate.cell[0] + 1},${slate.cell[1] + 1}`] || null;
      if (Array.isArray(slate.cell) && !cells) add(report, "slates", "notes", `${title}: its Source cell ${slate.cell[0]},${slate.cell[1]} is not one the game allows for this type`);
    } else if (kind === "legendary" || kind === "sparks") {
      const [sparkName, rule] = kind === "sparks" ? SPARKS[slate.side] || [] : [];
      // The legendary slate's template name (its `name` can carry the item level, "Fallen Starlight (Lv89)").
      const name = kind === "sparks" ? sparkName : String(slate.slate || slate.name || "").replace(/ [(]Lv[0-9]+[)]$/, "");
      title = name || slate.name || "Legendary slate";
      if (!name || !legendarySlateShapes[name]) { tally(report, "slates", "reported"); add(report, "slates", "unresolved", title, kind === "sparks" ? `copy side ${slate.side} is not one the planner has` : "not a legendary slate the planner has"); return; }
      const copyRule = rule ? idMap.slateInfluences?.[rule] : null;
      // A copy slate keeps its rule text among its affixes too, as the game-log import and the slate crafter store it (a "Copies …"
      // rule; the slate tooltip lists it); the copy itself reads `copyRule`.
      const affixes = copyRule ? (typeof copyRule === "string" && /^Copies/.test(copyRule) ? [copyRule] : []) : legendarySlateTalents(slate, idList, idMap, report, title, name);
      if (name === "Pedigree of Gods") while (affixes.length < 4) affixes.splice(Math.max(0, affixes.length - 1), 0, "");
      crafted = { id, name, template: name, god: "Goddess of Deception", shape: kind === "sparks" && !/Space Rift|Residence/.test(name) ? "single" : "legendary", rotation: 0, flipX: 1, flipY: 1, affixes, ...(copyRule ? { copyRule } : {}), rarity: "legendary", icon: "" };
      plannerShape = legendarySlateShapes[name];
      const formatShape = kind === "sparks" ? (/Space Rift|Residence/.test(name) ? name : "1x1") : slate.shape || name;
      if (Array.isArray(slate.cell)) cells = formatCells(formatShape, slate.cell, slate.rotation, slate.flip);
    } else {
      tally(report, "slates", "reported"); add(report, "slates", "unresolved", `Slate ${position + 1} (${kind || "no kind"})`, "not a slate kind of the format"); return;
    }
    tally(report, "slates", "text");
    state.slates.inventory.push(crafted);
    records.push({ id, crafted, plannerShape, cells, title, position, placed: Array.isArray(slate.cell) });
  });
  // Placement: the planner's drawing turned / flipped onto the code's cells; nothing is placed over another slate.
  const placements = {}, placed = [];
  for (const record of records) {
    const boardSlate = { ...record.crafted, shape: record.plannerShape };
    const placement = record.cells ? plannerPlacementForCells(boardSlate, record.plannerShape, record.cells) : null;
    const fits = placement && canPlaceSlate(boardSlate, placement, placements, placed);
    // A Nether King's Divinity occupies its grown cells only, which the planner computes from the placement (one per filled Brand).
    if (placement && fits) {
      const { column, row, rotation, flipX, flipY } = placement;
      placements[record.id] = { column, row, rotation, flipX, flipY };
      Object.assign(record.crafted, { rotation, flipX, flipY });
      placed.push(boardSlate);
      state.equippedSlateIds.push(record.id);
      add(report, "slates", "imported", `${record.title} at column ${column}, row ${row}${rotation ? `, rotated ${rotation}°` : ""}${placement.mirrored ? ", mirrored" : ""}${record.crafted.copyRule ? "" : record.crafted.affixes.length ? `: ${record.crafted.affixes.filter(Boolean).length} talents` : ""}`);
      continue;
    }
    state.slates.parked[record.id] = { x: 2, y: Math.min(90, 4 + record.position * 10), rotation: 0, flipX: 1, flipY: 1 };
    const reason = !record.placed ? "not placed in the code (in its inventory); parked beside the board"
      : !record.cells ? "its cells could not be worked out; parked beside the board"
      : !placement ? "the planner cannot turn its drawing onto the code's cells; parked beside the board"
      : "it does not fit the board there (off the board or over another slate); parked beside the board";
    add(report, "slates", record.placed ? "unresolved" : "notes", `${record.title} placement`, reason);
  }
  state.slates.placements = placements;
  // A Nether King's Divinity with fewer Brands grows fewer cells: the planner's occupied cells are a subset of the drawing.
  for (const record of records) if (record.crafted.god === "Nether King" && placements[record.id]) {
    const grown = slateCells({ ...record.crafted, shape: record.plannerShape }, placements[record.id]).length;
    if (grown < record.plannerShape.length) add(report, "slates", "notes", `${record.title}: ${grown} of ${record.plannerShape.length} cells grown (one per filled Brand)`);
  }
}

// ---------------------------------------------------------------- pacts

const fateByName = new Map(kismetCatalogSs13.map((entry) => [plain(entry.name), entry]));

// A kismet's rolls from a fate entry's `values`; a missing value is the top of its range (format notes §8).
// A fate with no values: its rolls from the pact's own lines (the engine's, format notes §8) when a run of them is the fate's text with
// in-range rolls (each line read once), else the top of each range (the notes' default).
function fateRolls(catalog, fate, pool = null) {
  const values = finite(fate?.values);
  if (values.length) return kismetRollsFromGame(catalog, values);
  const ranged = catalog.affixes.some((text) => RANGE_TEST.test(String(text)));
  if (ranged && pool) {
    const positions = [], rolls = [];
    for (const text of catalog.affixes) {
      const at = pool.lines.findIndex((line, position) => !pool.used.has(position) && !positions.includes(position) && templateValues(text, line));
      if (at < 0) { positions.length = 0; break; }
      positions.push(at); rolls.push(...templateValues(text, pool.lines[at]));
    }
    if (positions.length === catalog.affixes.length) {
      positions.forEach((position) => pool.used.add(position));
      if (pool.report) provisionalOnce(pool.report, "A fate with no values reads its rolls from the pact's own lines (the first unread run with in-range rolls, after the lines of the fates whose values the code gives); a node line of the same wording could be read instead");
      return { rolls, fromLines: true };
    }
  }
  return { rolls: catalog.affixes.flatMap((text) => [...String(text).matchAll(RANGE)].map((match) => Math.max(Number(match[1]), Number(match[2])))) };
}

function resolvePacts(build, ids, report, state) {
  const spirits = Array.isArray(build.pactspirits) ? build.pactspirits : [];
  spirits.slice(0, 3).forEach((spirit, slot) => {
    if (!spirit) return;
    if (spirit.kind && spirit.kind !== "pact") { add(report, "pacts", "unresolved", `Pact slot ${slot + 1}: ${spirit.name || "?"}`, `kind "${spirit.kind}" is not a pact entry`); return; }
    const entry = pactspiritCatalogSs13.find((candidate) => sameName(candidate.name, spirit.name));
    if (!entry || !pactspiritTreesSs13[entry.name]) { tally(report, "pacts", "reported"); add(report, "pacts", "unresolved", `Pact slot ${slot + 1}: ${spirit.name || "?"}`, "not in the planner's pactspirit catalog"); return; }
    const name = entry.name;
    tally(report, "pacts", "text");
    state.pacts.selectedSpirits[slot] = name;
    state.pacts.activeSpirits[name] = true;
    const level = clamp(spirit.level ?? 1, 1, 6, 1);
    state.pacts.spiritLevels[name] = level;
    add(report, "pacts", "imported", `${name}: level ${level}`);
    const nodes = orderedPactspiritNodes(pactspiritTreesSs13[name]);
    // Fates (format notes §8): keys "0"-"5" the 6 inner (Micro) nodes, "6"-"8" the 3 middle (Medium) nodes, in the game's point order.
    // The planner orders the same nodes (src/pactspirit-levels.js); the k-th inner / middle node of its list is key k / 6 + k.
    const inner = nodes.map((node, index) => (node.ring === "inner" ? index : -1)).filter((index) => index >= 0);
    const middle = nodes.map((node, index) => (node.ring === "mid" ? index : -1)).filter((index) => index >= 0);
    const fateNodes = new Set();
    // The pact's lines for fates with no values: first the lines of the fates whose values the code gives, so none is read twice.
    const pool = { lines: (spirit.lines || []).map(tobLine), used: new Set(), report };
    for (const fate of [...Object.values(spirit.fates || {}), ...(Array.isArray(spirit.undetermined?.slots) ? spirit.undetermined.slots : [])]) {
      const catalog = fate ? fateByName.get(plain(fate.name)) : null;
      const values = finite(fate?.values);
      if (!catalog || !values.length) continue;
      const filled = kismetRollsFromGame(catalog, values).rolls;
      if (!filled) continue;
      let offset = 0;
      for (const text of catalog.affixes) {
        const count = [...String(text).matchAll(RANGE)].length;
        const want = filled.slice(offset, offset + count); offset += count;
        const at = pool.lines.findIndex((line, position) => { if (pool.used.has(position)) return false; const rolls = templateValues(text, line); return rolls && rolls.length === want.length && rolls.every((value, index) => Math.abs(value - want[index]) < 1e-6); });
        if (at >= 0) pool.used.add(at);
      }
    }
    for (const [key, fate] of Object.entries(spirit.fates || {})) {
      const number = Number(key);
      const nodeIndex = number < 6 ? inner[number] : middle[number - 6];
      const label = `${name}: ${fate?.name || "?"} on point ${key}`;
      const catalog = fateByName.get(plain(fate?.name));
      if (nodeIndex == null) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, "no planner node for that point"); continue; }
      if (!catalog) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, "not in the planner's kismet catalog"); continue; }
      const ring = nodes[nodeIndex].ring;
      if ((catalog.kind === "micro" && ring !== "inner") || (catalog.kind === "medium" && ring !== "mid")) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, `a ${catalog.kind} kismet on a ${ring} node`); continue; }
      const values = finite(fate.values);
      const rolls = fateRolls(catalog, fate, pool);
      if (!rolls?.rolls) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, rolls?.reason || "its values do not fit"); continue; }
      state.pacts.kismetSlots[`${name}:${nodeIndex}`] = { name: catalog.name, rolls: rolls.rolls };
      fateNodes.add(nodeIndex);
      tally(report, "fates", "text");
      add(report, "pacts", "imported", `${catalog.name} on ${name} node ${nodeIndex + 1}${rolls.rolls.length ? ` (${rolls.rolls.join(", ")})` : ""}${values.length || !rolls.rolls.length ? "" : rolls.fromLines ? " (no value in the code: read from the pact's lines)" : " (top of range: no value in the code)"}`);
    }
    // The Undetermined Fate (format notes §8): `variant` names its Micro / Medium slot counts ("1 Medium", "1 Medium + 2 Micro"), its
    // `slots` hold the kismets, Medium slots first. The planner's fate-slot choice with the same counts (src/fate-slot-unlocks.js) and
    // its extra slots ("<spirit>:extra:medium:0"), each kismet of the slot's kind, rolls as on a node.
    if (spirit.undetermined) {
      const variant = String(spirit.undetermined.variant || "");
      const count = (kind) => [...variant.matchAll(new RegExp(`(\\d+)\\s*${kind}`, "gi"))].reduce((sum, match) => sum + Number(match[1]), 0);
      const choice = fateSlotChoices.find((entry) => entry.micro === count("Micro") && entry.medium === count("Medium") && entry.micro + entry.medium > 0);
      if (!choice) add(report, "pacts", "unresolved", `${name}: Undetermined Fate (${variant || "?"})`, "not a fate-slot choice the planner has");
      else {
        state.pacts.fateUnlocks[name] = choice.id;
        add(report, "pacts", "imported", `${name}: Undetermined Fate, ${choice.label}`);
        const extra = fateExtraSlots(name, choice.id);
        const ordered = [...extra.filter((slot) => slot.kind === "medium"), ...extra.filter((slot) => slot.kind === "micro")];
        (Array.isArray(spirit.undetermined.slots) ? spirit.undetermined.slots : []).forEach((fate, position) => {
          if (!fate) return;
          const slot = ordered[position];
          const label = `${name}: ${fate?.name || "?"} in Undetermined Fate slot ${position + 1}`;
          const catalog = fateByName.get(plain(fate?.name));
          if (!slot) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, `the ${choice.label} choice has ${ordered.length} slot(s)`); return; }
          if (!catalog) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, "not in the planner's kismet catalog"); return; }
          if (catalog.kind !== slot.kind) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, `a ${catalog.kind} kismet in a ${slot.kind} slot`); return; }
          const rolls = fateRolls(catalog, fate, pool);
          if (!rolls?.rolls) { tally(report, "fates", "reported"); add(report, "pacts", "unresolved", label, rolls?.reason || "its values do not fit"); return; }
          state.pacts.kismetSlots[slot.key] = { name: catalog.name, rolls: rolls.rolls };
          tally(report, "fates", "text");
          add(report, "pacts", "imported", `${catalog.name} in ${name}'s Undetermined Fate ${slot.kind} slot ${slot.index}${rolls.rolls.length ? ` (${rolls.rolls.join(", ")})` : ""}`);
        });
      }
    }
    // Which nodes are on: the format's `active` counts chain steps, but the lines are what its engine reads (format notes §8), so each
    // node is on when its line is among them (a node holding a fate is on). Inferred from the lines (the code may have no `active`).
    const lines = (spirit.lines || []).map(tobLine);
    const left = [...lines];
    const takeLine = (text) => { const at = left.findIndex((line) => looseKey(line) === looseKey(text)); if (at < 0) return false; left.splice(at, 1); return true; };
    const on = [];
    nodes.forEach((node, index) => {
      let active = fateNodes.has(index);
      if (!active && node.ring === "destiny") {
        active = Boolean(spirit.undetermined) || (takeLine("+6% damage") && takeLine("+6% Minion Damage"));
        if (active && !spirit.undetermined) provisionalOnce(report, "Pact Undetermined Fate Slots node: on when the code's lines hold its empty slot's +6% damage and +6% Minion Damage (the format gives these lines to every pact with no Undetermined Fate, so the node reads as allocated)");
      }
      // The outer (major) node: the format writes it at the pact's level (format notes §8), so its first line at that level, else the
      // tree's own (level 1) wording. Before 2026-12-06 only the level-1 wording was read, so a pact above level 1 lost its outer node.
      else if (!active && node.ring === "outer") {
        const atLevel = String(pactspiritEffectsAtLevel(name, level)[0] || "").split(/\n|;\s*(?=[+-]\d)/)[0];
        active = (atLevel && takeLine(atLevel)) || takeLine(String(node.effect).split("\n")[0]);
      }
      else if (!active) active = takeLine(node.effect);
      if (active) { state.pacts.nativeNodeQuantities[`${name}:${index}`] = 1; on.push(index + 1); }
    });
    provisionalOnce(report, "Pact nodes: a node is on when its line is in the code's pact lines, or it holds a fate (the format's chain-step count `active` is not read)");
    add(report, "pacts", "imported", `${name} board: ${on.length} of ${nodes.length} nodes on`);
    if (spirit.active != null && Number(spirit.active) !== on.filter((index) => nodes[index - 1].ring !== "outer").length) add(report, "pacts", "notes", `${name}: the code's active chain steps are ${spirit.active}; the lines turn on ${on.length} nodes`);
  });
}

// ---------------------------------------------------------------- follower

function followerSkill(entry, follower, slotIndex, report) {
  const raw = String(typeof entry === "string" ? entry : entry?.name || "").trim();
  const tier = raw.match(/\s(I{1,3})$/)?.[1] || null;
  const name = tier ? raw.slice(0, -tier.length - 1) : raw;
  const pool = tartarusSkillAffixPools[name];
  if (!pool) { tally(report, "followerSkills", "reported"); add(report, "follower", "unresolved", `Follower skill ${raw}`, "not a Tartarus skill the planner has"); return null; }
  tally(report, "followerSkills", "text");
  const ids = new Set([...(pool.drop || []), ...(pool.forge || [])]);
  const affixes = (entry?.supports || []).map((support) => {
    const affixName = String(typeof support === "string" ? support : support?.name || "");
    const inPool = tartarusAffixes.filter((affix) => ids.has(affix.id));
    const exact = inPool.filter((affix) => sameName(affix.name, affixName));
    const candidates = exact.length ? exact : inPool.filter((affix) => plain(affix.name).startsWith(plain(affixName)));
    if (candidates.length !== 1) { tally(report, "followerAffixes", "reported"); add(report, "follower", "unresolved", `${raw}: affix ${affixName}`, candidates.length ? "several affixes of this skill's pool have that name" : "not in this skill's affix pool"); return null; }
    tally(report, "followerAffixes", "text");
    return { id: candidates[0].id };
  });
  if (!follower.skillPool?.includes(name) && slotIndex === 0) add(report, "follower", "notes", `${raw}: not in ${follower.name}'s initial skill pool`);
  return { name, tier: tier || "III", affixes };
}

function resolveFollower(build, report, state) {
  const code = build.follower;
  if (!code || (!code.name && !code.letter)) { add(report, "follower", "notes", "No follower in the code"); return; }
  const title = String(code.letter?.title || code.name || "").replace(/\s+Follower$/i, "");
  const follower = followers.find((entry) => sameName(entry.name, title) || sameName(entry.displayName, title) || sameName(entry.title, title));
  if (!follower) { tally(report, "follower", "reported"); add(report, "follower", "unresolved", `Follower ${code.name || code.letter?.title}`, "not a follower the planner has"); return; }
  const rarity = followerRarities.find((entry) => sameName(entry.name, code.letter?.rarity));
  if (!rarity || !follower.rarities.includes(rarity.id)) add(report, "follower", "notes", `${follower.name}: rarity ${code.letter?.rarity || "none"} ${rarity ? "is not one this follower comes in" : "is not a letter rarity"}; its highest is used`);
  const rarityId = rarity && follower.rarities.includes(rarity.id) ? rarity.id : follower.rarities.at(-1);
  tally(report, "follower", "text");
  const codeSkills = [code.innate, ...(code.skills || [])];
  const skills = codeSkills.map((entry, index) => (entry ? followerSkill(entry, follower, index, report) : null));
  state.followers = { followerId: follower.id, rarity: rarityId, skills, rarityScheme: "letter" };
  // The planner's follower state holds a skill once, slot 1 from the letter's initial pool, and only the rarity's slots
  // (normalizeFollowerState): a skill it would leave out is reported, not dropped silently, and its tallies move to "reported".
  const kept = normalizeFollowerState(state.followers).skills;
  const slots = followerSkillSlots(follower, rarityId);
  skills.forEach((skill, index) => {
    if (!skill || followerSkillEntryName(kept[index]) === skill.name) return;
    const earlier = skills.findIndex((other, position) => position < index && other?.name === skill.name);
    const reason = earlier >= 0 ? `the same Tartarus skill as slot ${earlier + 1}; the planner holds each Tartarus skill once per follower`
      : index >= slots ? `the ${rarityId} letter has ${slots} skill slots in the planner`
      : `not a skill the planner's follower slot ${index + 1} can hold`;
    add(report, "follower", "unresolved", `Follower skill ${index + 1}: ${String(codeSkills[index]?.name ?? codeSkills[index])}`, reason);
    report.resolved.followerSkills.text -= 1; report.resolved.followerSkills.reported += 1;
    const affixes = (skill.affixes || []).filter(Boolean).length;
    report.resolved.followerAffixes.text -= affixes; report.resolved.followerAffixes.reported += affixes;
    skills[index] = null;
  });
  add(report, "follower", "imported", `${follower.name} (${rarityId}), ${skills.filter(Boolean).length} skills`);
  if (code.custom_lines?.length) add(report, "follower", "unresolved", `${code.custom_lines.length} custom follower line(s)`, "the planner reads the follower from its letter and skills");
}

// ---------------------------------------------------------------- import

/**
 * Builds a planner state from a decoded Torch of Building build. `idMap` is the game id map (src/game-log-import.js loadGameIdMap()).
 * Returns { state, report }: report.sections (character, hero, gear, skills, talents, slates, pacts, follower, config: imported /
 * unresolved / missing / notes), report.resolved (per kind: { id, text, reported }), report.provisional, report.source.
 */
export function importTob1Build(build, idMap) {
  if (!idMap) throw new Error("The game id map is required (loadGameIdMap())");
  if (!build || typeof build !== "object" || Array.isArray(build)) throw new TypeError("A Torch of Building build is a JSON object");
  const report = newReport();
  const ids = shownIds(build);
  const state = blankPlannerState();
  resolveCharacter(build, report, state);
  const hero = build.traits || build.hero ? resolveHero(build, ids, idMap, report, state) : null;
  if (hero) resolveTraits(build, ids, idMap, report, state, hero);
  resolveMemories(build, report, state, hero);
  compareTraitLevels(build, report, state, hero);
  resolveGear(build, ids, idMap, report, state);
  resolveTalents(build, ids, idMap, report, state);
  resolveSkills(build, ids, idMap, report, state);
  resolveSlates(build, ids, idMap, report, state);
  resolvePacts(build, ids, report, state);
  resolveFollower(build, report, state);
  resolveConfig(build, report);
  if (build.reported) report.notices.push("Torch of Building's own DPS numbers in the code are not read: the planner computes its own.");
  if (!ids) report.notices.push("The code has no game ids (made before Torch of Building 0.12.1 or by another tool): everything was read by name and line text.");
  validatePlannerState(state);
  const normalized = normalizePlannerState(state);
  validatePlannerState(normalized);
  const heroLabel = hero ? `${hero.name} · ${hero.trait}` : String(build.hero || "").replace("|", " · ");
  report.source = { app: build.reported?.app || null, hero: heroLabel || null, level: state.hero.characterLevel ?? null, ids: Boolean(ids), name: typeof build.name === "string" ? build.name : null };
  report.counts = Object.fromEntries(Object.entries(report.sections).map(([section, value]) => [section, { imported: value.imported.length, unresolved: value.unresolved.length, missing: value.missing.length }]));
  return { state: normalized, report };
}

// A code made by this planner's "Copy Torch of Building code" (src/tob1-export.js) carries the build itself under TOB1_TOOL_KEY
// (src/tob1-embedded.js): it is restored exactly and the Torch of Building part is not read. The report keeps importTob1Build's shape.
function restoredTob1Report(build, state) {
  const report = newReport();
  report.restored = true;
  const hero = heroCatalogSs13.find((entry) => entry.id === state.hero?.selectedHeroId);
  add(report, "character", "imported", "This planner's own build, restored exactly from its data in the code");
  report.notices.push(`The code was made by this planner (Copy Torch of Building code) and carries the planner's own build (key "${TOB1_TOOL_KEY}"): its Torch of Building part is unchanged since the export, so the build was restored exactly and that part was not read.`);
  report.source = { app: null, hero: hero ? `${hero.name} · ${hero.trait}` : null, level: state.hero?.characterLevel ?? null, ids: false, restored: true, name: typeof build.name === "string" ? build.name : null };
  report.counts = Object.fromEntries(Object.entries(report.sections).map(([section, value]) => [section, { imported: value.imported.length, unresolved: value.unresolved.length, missing: value.missing.length }]));
  return report;
}

/**
 * importTob1Build after this planner's own build data in the code (src/tob1-embedded.js): when that data reads, its state exactly
 * ({ restored: true }); otherwise the Torch of Building part, with a notice when the data is there but does not read. A bad data
 * block never throws.
 */
export async function importTob1BuildAsync(build, idMap) {
  const embedded = await restoreEmbeddedPlannerState(build);
  if (embedded?.state) return { state: embedded.state, report: restoredTob1Report(build, embedded.state), restored: true };
  const result = importTob1Build(build, idMap);
  if (embedded?.changed) result.report.notices.unshift("This code was changed in Torch of Building after it was exported here, so its Torch of Building data was read; the embedded copy from this planner was not used.");
  if (embedded?.error) result.report.notices.unshift(`The code carries this planner's own build data (key "${TOB1_TOOL_KEY}"), but ${embedded.error}; the Torch of Building part was read instead.`);
  return { ...result, restored: false };
}

/** Plain-text summary for the build notes (kept under the 10,000-character notes limit). */
export function tob1ReportText(report) {
  if (report?.restored) return "Imported from a Torch of Building share code made by this planner: the build was restored exactly from the planner's own data in the code (its Torch of Building part was unchanged since the export).";
  const lines = [`Imported from a Torch of Building share code${report.source?.app ? ` (made by ${report.source.app})` : ""}${report.source?.ids ? ", read by its game ids where the planner's tables agree, else by name and line text" : ", read by name and line text"}.`];
  for (const [section, value] of Object.entries(report.sections)) {
    if (!value.unresolved.length && !value.missing.length && !value.notes.length) continue;
    lines.push("", `${section[0].toUpperCase()}${section.slice(1)}: ${value.imported.length} imported`);
    for (const entry of value.unresolved) lines.push(`- not imported: ${entry.item}${entry.reason ? ` (${entry.reason})` : ""}`);
    for (const entry of value.missing) lines.push(`- missing: ${entry.item}${entry.reason ? ` (${entry.reason})` : ""}`);
    for (const entry of value.notes) lines.push(`- note: ${entry.item}`);
  }
  for (const notice of report.notices || []) lines.push("", notice);
  if (report.provisional.length) lines.push("", "Provisional:", ...report.provisional.map((text) => `- ${text}`));
  const text = lines.join("\n");
  return text.length > 9500 ? `${text.slice(0, 9480)}\n… (report cut)` : text;
}

/** "<Hero> · Torch of Building" (or the code's own build name). */
export function tob1BuildName(report) {
  return report?.source?.name ? `${report.source.name} · Torch of Building` : `${report?.source?.hero || "Unknown hero"} · Torch of Building`;
}
