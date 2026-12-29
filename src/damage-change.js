// What an item, an affix, a memory, a Divinity Slate, a support, a skill, a core talent, a hero trait or a talent point would change: the candidate states and the change itself (2026-12-27).
// Pure: every builder returns a new state that shares what it does not change (src/state-patch.js), never edits its input, and gives the state the
// app's own edit would (src/app.js; the functions named below), or null where the app refuses the edit. src/damage-change-client.js calculates them.
//
// Ids: a new item, memory or skill has none yet, so it gets a fixed one (CANDIDATE_IDS). The app's random ids would make every look at the same candidate
// a new state, which the result cache could not recognise.
import { canDropGearInSlot } from "./gear-drag.js";
import { isTwoHandedItem } from "./weapon-damage-model.js";
import { isVoraxItem, takeOffOtherVorax } from "./one-vorax.js";
import { applyEquipmentOverrides } from "./engine.js";
import { selenaScorchingBeamGearSs13 as capturedGear } from "./data/gear/selena-scorching-beam-ss13.js";
import { selenaScorchingBeamSlatesSs13 as capturedSlates } from "./data/slates/selena-scorching-beam-ss13.js";
import { clampMemoryEnhancement, traitLevelBonusForEnhancement } from "./hero-memory-rules.js";
import { equippedBaseTraitSlot, memoryFitsBaseTraitSlot } from "./data/heroes/memory-revival-ss13.js";
import { lunarPhaseConflict } from "./hero-exclusive-revivals.js";
import { editedSlatePlace, isCopySlate } from "./slate-board.js";
import { craftedSlateShape } from "./slate-judgment.js";
import { supportFitsSlot, userInstalledSupports } from "./support-slot-transfer.js";
import { refdataSupportCatalogSs13 } from "./data/catalogs/refdata-ss13.js";
import { assignSkillBoardSlot, skillBoardRows } from "./skill-board-slots.js";
import { defaultConfigurableSupportConfig, specialSupportTierData } from "./data/skills/special-support-tiers-ss13.js";
import { normalizeModuleProtocols } from "./module-protocols.js";
import { allHeroTraitsSs13 } from "./data/heroes/all-hero-traits-ss13.generated.js";
import { heroTraitKeys, heroTraitTree, heroTreeRules, heroTreeSelections } from "./hero-trait-tree.js";
import { allocateTalentWithPrerequisites, canAllocateTalent } from "./talent-rules.js";
import { talentRuleArgs } from "./talent-layouts.js";

export const CANDIDATE_IDS = { item: "candidate-item", memory: "candidate-memory", slate: "candidate-slate", skill: "candidate-skill" };

// ---------- the change ----------
/** The relative change of a figure: 0.387 for +38.7%. Null when there is nothing to compare with (no damage before, or an unknown figure). */
export function relativeChange(before, after) {
  return before > 0 && Number.isFinite(before) && Number.isFinite(after) && after !== null ? after / before - 1 : null;
}

const NO_CHANGE = 0.0005; // under 0.05% reads as none
/** A change for display, unsigned: { text: "38.7%", direction: "up" | "down" | "none" }. One decimal, none from 100% on; text "" for null. */
export function formatDamageChange(fraction) {
  if (fraction === null || !Number.isFinite(fraction)) return { text: "", direction: "none" };
  if (Math.abs(fraction) < NO_CHANGE) return { text: "0%", direction: "none" };
  const percent = Math.abs(fraction) * 100, short = percent.toFixed(1);
  return { text: `${Number(short) >= 100 ? Math.round(percent) : short}%`, direction: fraction > 0 ? "up" : "down" };
}

// ---------- gear ----------
const without = (record, key) => { const { [key]: _gone, ...rest } = record || {}; return rest; };
const defined = (record) => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
const wornItems = (state) => { const off = new Set(state.disabledEquipmentSlots); return applyEquipmentOverrides(capturedGear.items, state.equipmentOverrides || {}).filter((item) => !off.has(item.slot)); };

/** The slot Equip puts an item in without a target (compatibleEquipmentSlot): `selectedSlot` is the slot the user has open, for rings and one-handed weapons. */
export function slotForItem(state, item, selectedSlot = null) {
  if (item.slot !== "leftRing" && item.slot !== "mainHand") return item.slot;
  const worn = wornItems(state), off = new Set(state.disabledEquipmentSlots), wearing = (slot) => worn.some((entry) => entry.slot === slot);
  if (item.slot === "leftRing") return selectedSlot === "rightRing" || wearing("leftRing") && !wearing("rightRing") ? "rightRing" : "leftRing";
  if (isTwoHandedItem(item) || isTwoHandedItem(worn.find((entry) => entry.slot === "mainHand"))) return "mainHand";
  return selectedSlot === "secondaryHand" || !off.has("mainHand") && off.has("secondaryHand") ? "secondaryHand" : "mainHand";
}

/**
 * The state wearing `item` (an inventory item, or a crafter's item in the same shape) in `slot` (equipInventoryItem). It leaves the slot it was worn in, and a
 * two-handed weapon empties Weapon 2; a Vorax item takes the other worn one off (src/one-vorax.js), unless it is the worn item itself, edited in place.
 * Null where the item cannot go in the slot.
 */
export function withItem(state, item, slot = slotForItem(state, item)) {
  const worn = wornItems(state), mainHandItem = worn.find((entry) => entry.slot === "mainHand") || null;
  if (!canDropGearInSlot(item, slot, { mainHandItem })) return null;
  const { id = CANDIDATE_IDS.item, source: _source, slot: _slot, remoteIcon: _icon, ...override } = item;
  const before = Object.entries(state.equipmentOverrides || {}), off = new Set(state.disabledEquipmentSlots);
  // (A captured item of the default build has no override: it is known by its name.)
  const previousSlot = before.find(([key, entry]) => entry.sourceInventoryId === id && !off.has(key))?.[0]
    || String(id).startsWith("captured-") && worn.find((entry) => entry.name === item.name && entry.slot === item.slot)?.slot || null;
  if (previousSlot && previousSlot !== slot) off.add(previousSlot);
  if (slot === "mainHand" && isTwoHandedItem(item)) off.add("secondaryHand");
  off.delete(slot);
  const equipmentOverrides = Object.fromEntries(before.filter(([key, entry]) => key === slot || entry.sourceInventoryId !== id));
  equipmentOverrides[slot] = { ...defined(override), sourceInventoryId: id };
  const editedVorax = previousSlot === slot && isVoraxItem(worn.find((entry) => entry.slot === slot));
  const { disabledEquipmentSlots, equipmentInventory = state.equipmentInventory } = editedVorax ? { disabledEquipmentSlots: [...off] } : takeOffOtherVorax({ ...state, disabledEquipmentSlots: [...off] }, item, slot, worn);
  return { ...state, equipmentOverrides, disabledEquipmentSlots, ...(equipmentInventory !== state.equipmentInventory ? { equipmentInventory } : {}) };
}

/** The state with nothing worn in `slot` (Unequip: the item stays stored). */
export const withoutItem = (state, slot) => ({ ...state, disabledEquipmentSlots: [...new Set([...(state.disabledEquipmentSlots || []), slot])] });

// ---------- hero memories ----------
const MEMORY_TIERS = { "Memory of Origin": "level45", "Memory of Discipline": "level60", "Memory of Progress": "level75" };
const isRevived = (memory) => Boolean(memory && (memory.revivalMethod && memory.revivalMethod !== "none" || memory.waxAndWane || memory.risingMoon || memory.revivedAffix));
/** The slot key of a memory type for the selected hero (heroMemoryTierForType). */
export function memoryTier(state, type) {
  const level = MEMORY_TIERS[type], heroId = state.hero?.selectedHeroId;
  return !level ? null : heroId && heroId !== "selena-sing-with-the-tide" ? `${heroId}:${level}` : level;
}
// The memory in the base trait slot goes when the slot closes or no longer takes it (clearInvalidBaseTraitMemory).
function withValidBaseMemory(hero) {
  if (!hero.baseTraitMemoryId) return hero;
  const memory = (hero.memoryInventory || []).find((entry) => entry.id === hero.baseTraitMemoryId);
  return !isRevived(memory) && memoryFitsBaseTraitSlot(memory, equippedBaseTraitSlot(hero), Object.values(hero.equippedMemoryIds || {})) ? hero : { ...hero, baseTraitMemoryId: "", baseTraitMemoryRoll: null };
}
const emptiedTier = (hero, tier) => ({ ...hero, memories: { ...hero.memories, [tier]: "" }, memoryTraitLevels: { ...hero.memoryTraitLevels, [tier]: 0 }, equippedMemoryIds: without(hero.equippedMemoryIds, tier) });

/**
 * The state with `memory` (a stored one, or the memory crafter's draft) in its slot: the one of its type, or the base trait slot with `tier` "base"
 * (equipHeroMemory, equipBaseTraitMemory; a draft or an edited copy is saved first, as Save does). Null where the app refuses: another hero's Lunar Phase,
 * a second revived memory, a base trait slot that does not take it.
 */
export function withMemory(state, memory, tier = memoryTier(state, memory?.type)) {
  if (!memory || !tier) return null;
  const enhancementLevel = clampMemoryEnhancement(memory.enhancementLevel, memory.rarity), traitLevelBonus = traitLevelBonusForEnhancement(enhancementLevel);
  const saved = { ...memory, id: memory.id || CANDIDATE_IDS.memory, name: memory.type, enhancementLevel, traitLevelBonus };
  const stored = state.hero.memoryInventory || [];
  let hero = { ...state.hero, memoryInventory: stored.some((entry) => entry.id === saved.id) ? stored.map((entry) => entry.id === saved.id ? saved : entry) : [...stored, saved] };
  // An edited memory of another type leaves the slot it was in.
  for (const [key, id] of Object.entries(hero.equippedMemoryIds || {})) if (id === saved.id && key !== tier && MEMORY_TIERS[saved.type] !== key.split(":").pop()) hero = emptiedTier(hero, key);
  if (tier === "base") {
    const slot = equippedBaseTraitSlot(hero);
    return isRevived(saved) || !memoryFitsBaseTraitSlot(saved, slot, Object.values(hero.equippedMemoryIds || {})) ? null : { ...state, hero: { ...hero, baseTraitMemoryId: saved.id, baseTraitMemoryRoll: slot.reduction } };
  }
  if (tier !== memoryTier(state, saved.type) || lunarPhaseConflict(saved, hero.selectedHeroId)) return null;
  const others = [...Object.entries(hero.equippedMemoryIds || {}).filter(([key]) => key !== tier).map(([, id]) => id), hero.baseTraitMemoryId];
  if (isRevived(saved) && others.some((id) => id && id !== saved.id && isRevived(hero.memoryInventory.find((entry) => entry.id === id)))) return null;
  hero = { ...hero, equippedMemoryIds: { ...hero.equippedMemoryIds, [tier]: saved.id }, memories: { ...hero.memories, [tier]: saved.name }, memoryTraitLevels: { ...hero.memoryTraitLevels, [tier]: traitLevelBonus } };
  return { ...state, hero: withValidBaseMemory(hero) };
}

/** The state with the memory slot `tier` ("base": the base trait slot) empty (unequipHeroMemory). */
export function withoutMemory(state, tier) {
  if (tier === "base") return { ...state, hero: { ...state.hero, baseTraitMemoryId: "", baseTraitMemoryRoll: null } };
  return { ...state, hero: withValidBaseMemory(emptiedTier(state.hero, tier)) };
}

// ---------- Divinity Slates ----------
const boardSlates = (inventory) => [...capturedSlates.slates, ...inventory.map((slate) => ({ ...slate, shape: craftedSlateShape(slate.shape, slate.template || slate.name, slate.god) }))];
const slateBoard = (state) => ({ equipped: state.equippedSlateIds ?? capturedSlates.slates.map((slate) => slate.id), placements: state.slates?.placements || capturedSlates.capturedPlacements });

/**
 * The state with `slate` (a crafted slate, stored or the crafter's draft) on the board in place of the placed slate `replaces` (default: the copy of itself
 * it edits). It takes its own turn and flips at the old one's place; where it does not fit, the first place that takes it, as saving an edited slate does.
 * Null when `replaces` is not on the board or no place takes the slate. The rules past the board's cells (a Max Active count) are the calculation's.
 */
export function withSlate(state, slate, replaces = slate?.id) {
  const { equipped, placements } = slateBoard(state), at = placements?.[replaces];
  if (!slate || !at || !equipped.includes(replaces)) return null;
  const saved = { ...slate, id: slate.id || CANDIDATE_IDS.slate }, stored = state.slates.inventory || [];
  const inventory = stored.some((entry) => entry.id === saved.id) ? stored.map((entry) => entry.id === saved.id ? saved : entry) : [...stored, saved];
  const left = without(without(placements, replaces), saved.id), slates = boardSlates(inventory);
  const place = editedSlatePlace(slates.find((entry) => entry.id === saved.id), at, left, slates);
  if (!place) return null;
  // (The new slate stands where the old one stood in the list too: the order of equipped slates decides a Max Active count.)
  const equippedSlateIds = equipped.filter((id) => id === replaces || id !== saved.id).map((id) => id === replaces ? saved.id : id);
  return { ...state, equippedSlateIds, slates: { ...state.slates, inventory, placements: { ...left, [saved.id]: place }, parked: without(state.slates.parked, saved.id) } };
}

/**
 * The state with a slate that is not on the board counted on its own: its talents as if it sat there, with no slate beside it, no link, no copy and no space
 * needed (src/candidate-sources.js asSlateOnItsOwn; the `slateOnItsOwn` mark is calculateSustained's alone, no build can hold it). A Nether King's Divinity gives
 * its talents (a full Judgment's Brands at its own -30%, as anywhere on the board), its Authority nothing. Null for a copy slate, which does nothing on its own.
 */
export function withSlateOnItsOwn(state, slate) {
  if (!slate || isCopySlate(slate)) return null;
  const { equipped, placements } = slateBoard(state), saved = { ...slate, id: slate.id || CANDIDATE_IDS.slate }, stored = state.slates.inventory || [];
  // (A captured slate of the default build is not in the inventory.)
  const inventory = capturedSlates.slates.some((entry) => entry.id === saved.id) ? stored : stored.some((entry) => entry.id === saved.id) ? stored.map((entry) => entry.id === saved.id ? saved : entry) : [...stored, saved];
  return { ...state, slateOnItsOwn: saved.id, equippedSlateIds: [...equipped.filter((id) => id !== saved.id), saved.id],
    slates: { ...state.slates, inventory, placements: { ...placements, [saved.id]: { column: 1, row: 1, rotation: 0, flipX: 1, flipY: 1 } }, parked: without(state.slates.parked, saved.id) } };
}

/** The state with a slate taken off the board (it stays in the slate inventory). */
export function withoutSlate(state, id) {
  const { equipped, placements } = slateBoard(state);
  return { ...state, equippedSlateIds: equipped.filter((entry) => entry !== id), slates: { ...state.slates, placements: without(placements, id), parked: without(state.slates?.parked, id) } };
}

// ---------- supports and skills ----------
// `setup` / `setups` below are the planner result's resolved ones (planner.activation.setups), which the app's board reads too.
const setupKey = (setup) => setup.supportsKey || setup.setupKey || setup.instanceId || setup.name;
const supportOrder = (skills, setup) => { const order = [...(skills.supportOrder?.[setupKey(setup)] || userInstalledSupports(setup).map((support) => support.name))]; while (order.length < 5) order.push(""); return order; };
const clampLevel = (level) => Math.max(1, Math.min(40, Number(level) || 20));
// The support in a socket leaves it: a custom one is dropped, a captured one is switched off for this setup.
function clearedSocket(skills, setup, support) {
  const key = setupKey(setup);
  return support.custom ? { ...skills, customSupports: { ...skills.customSupports, [key]: (skills.customSupports?.[key] || []).filter((item) => item.name !== support.name) } } : { ...skills, supportEnabled: { ...skills.supportEnabled, [`${key}:${support.name}`]: false } };
}

/**
 * The state with the support `entry` (its catalog entry) in socket `slot` (0–4) of a setup, as the picker's Confirm writes it. Level and tier rolls (`config`)
 * default to what the picker opens with: the installed copy's, the saved ones, else the support's own. Null in a socket the support does not go in.
 */
export function withSupport(state, setup, slot, entry, { level, config } = {}) {
  if (!setup || !entry || !supportFitsSlot(entry, slot)) return null;
  const key = setupKey(setup), id = `${key}:${entry.name}`, order = supportOrder(state.skills, setup);
  const installed = (setup.supports || []).find((support) => support.enabled && support.name === order[slot]) || null, same = installed?.name === entry.name ? installed : null;
  let skills = installed && !same ? clearedSocket(state.skills, setup, installed) : state.skills;
  const supportLevel = clampLevel(level ?? same?.level ?? entry.level);
  const specialConfig = config ?? { ...defaultConfigurableSupportConfig(entry.name, same ? same.effects : entry.effects), ...skills.specialSupportConfigs?.[id] };
  const custom = skills.customSupports?.[key] || [];
  skills = { ...skills, customSupports: { ...skills.customSupports, [key]: custom }, supportEnabled: { ...skills.supportEnabled, [id]: true }, specialSupportConfigs: { ...skills.specialSupportConfigs, [id]: { ...specialConfig } } };
  if ((setup.supports || []).some((support) => support.name === entry.name && !support.custom)) skills.supportLevels = { ...skills.supportLevels, [id]: supportLevel };
  else skills.customSupports[key] = custom.some((support) => support.name === entry.name) ? custom.map((support) => support.name === entry.name ? { ...support, level: supportLevel } : support)
    : [...custom, { name: entry.name, level: supportLevel, manaCostMultiplierPercent: specialSupportTierData(entry.name) ? 110 : entry.manaCostMultiplierPercent, effects: entry.effects, custom: true }];
  order[slot] = entry.name;
  return { ...state, skills: { ...skills, supportOrder: { ...skills.supportOrder, [key]: order.slice(0, 5) } } };
}

/** The state with socket `slot` of a setup empty (removeBoardSupport); null when it is empty already. */
export function withoutSupport(state, setup, slot) {
  const order = supportOrder(state.skills, setup), support = (setup.supports || []).find((item) => item.enabled && item.name === order[slot]);
  if (!support) return null;
  order[slot] = "";
  return { ...state, skills: { ...clearedSocket(state.skills, setup, support), supportOrder: { ...state.skills.supportOrder, [setupKey(setup)]: order.slice(0, 5) } } };
}

const isCustomSetup = (skills, key) => (skills.customSetups || []).some((setup) => (setup.instanceId || setup.name) === key);
// A setup leaves the board: a custom one is dropped, a captured one is switched off. Its supports stay stored, as the picker leaves them.
const withoutSetup = (skills, key) => isCustomSetup(skills, key) ? { ...skills, customSetups: skills.customSetups.filter((setup) => (setup.instanceId || setup.name) !== key) } : { ...skills, setupEnabled: { ...skills.setupEnabled, [key]: false } };
function withModuleAffixes(skills, map) {
  const moduleProtocols = normalizeModuleProtocols(map), rest = without(skills, "moduleProtocols");
  return moduleProtocols ? { ...rest, moduleProtocols } : rest;
}

/**
 * The state with the skill `entry` (its catalog entry) in row `row` of the skill board (`tab` "skills" or "auras"), as the picker's Confirm writes it: a new
 * skill comes with empty sockets. `keepSupports`: with the replaced skill's own supports put back by hand, each in its socket at its level, tier and rolls
 * (one the new skill cannot take does nothing, as anywhere). The picker's badges read that (user decision 2026-12-27), the click does not do it.
 * `moduleAffixes`: a module's affix ids.
 */
export function withSkill(state, setups, { tab = "skills", row }, entry, { level = 20, moduleAffixes = null, keepSupports = false } = {}) {
  if (!entry) return null;
  const board = skillBoardRows(setups, state.skills.boardSlots, tab), replaced = board[row] || null, replacedKey = replaced && setupKey(replaced), baseLevel = clampLevel(level);
  let skills = state.skills, key = replacedKey;
  const moduleMap = { ...skills.moduleProtocols };
  if (replaced?.name === entry.name) skills = { ...skills, skillLevels: { ...skills.skillLevels, [key]: { baseLevel } } };
  else {
    if (replaced) skills = withoutSetup(skills, replacedKey);
    const inActiveSlot = tab !== "auras" && entry.role === "aura"; // a Spirit Magus in an active slot
    const off = inActiveSlot || setups.some((setup) => setup.name === entry.name && setup.enabled) ? null : setups.find((setup) => setup.name === entry.name && !setup.enabled && !setup.slotInactive);
    if (off) {
      key = setupKey(off);
      skills = { ...skills, setupEnabled: { ...skills.setupEnabled, [key]: true }, skillLevels: { ...skills.skillLevels, [key]: { baseLevel } }, supportEnabled: { ...skills.supportEnabled, ...Object.fromEntries((off.supports || []).map((support) => [`${key}:${support.name}`, false])) } };
    } else {
      key = CANDIDATE_IDS.skill;
      while (isCustomSetup(skills, key)) key += "-2";
      skills = { ...skills, customSetups: [...(skills.customSetups || []), { instanceId: key, role: entry.role, name: entry.name, baseLevel, addedLevels: 0, supports: [], enabledSupportSlots: 0, ...(Number.isFinite(entry.sealedManaPercent) ? { sealedManaPercent: entry.sealedManaPercent } : {}), ...(inActiveSlot ? { boardTab: "skills" } : {}), source: entry.source, custom: true }] };
    }
    skills = { ...skills, supportOrder: { ...skills.supportOrder, [key]: ["", "", "", "", ""] } };
    if (keepSupports && replaced) skills = withSupportsOf(skills, state.skills, replaced, { setupKey: key, supports: (off?.supports || []).map((support) => ({ ...support, enabled: false })) });
    if (replacedKey) delete moduleMap[replacedKey];
  }
  if (moduleAffixes?.some(Boolean)) moduleMap[key] = moduleAffixes.map((id) => id ? { id } : null);
  else if (moduleAffixes || replaced?.name !== entry.name) delete moduleMap[key];
  return { ...state, skills: withModuleAffixes({ ...skills, boardSlots: assignSkillBoardSlot(skills.boardSlots, tab, board, row, key) }, moduleMap) };
}
// The supports in `from`'s sockets put in `to`'s, as the picker writes each. `saved`: the skills they are read from.
function withSupportsOf(skills, saved, from, to) {
  const installed = new Map(userInstalledSupports(from).map((support) => [support.name, support]));
  supportOrder(saved, from).slice(0, 5).forEach((name, slot) => {
    const support = installed.get(name), entry = support && refdataSupportCatalogSs13.find((item) => item.name === name);
    if (entry) skills = withSupport({ skills }, to, slot, entry, { level: support.level, config: support.specialConfig || {} })?.skills || skills;
  });
  return skills;
}

/** The state with row `row` of the skill board empty (removeBoardSkill: the skill's supports and levels go with it); null when it is empty already. */
export function withoutSkill(state, setups, { tab = "skills", row }) {
  const board = skillBoardRows(setups, state.skills.boardSlots, tab), setup = board[row];
  if (!setup) return null;
  const key = setupKey(setup), skills = withoutSetup(state.skills, key);
  return { ...state, skills: { ...skills, boardSlots: assignSkillBoardSlot(skills.boardSlots, tab, board, row, ""), customSupports: without(skills.customSupports, key), supportOrder: without(skills.supportOrder, key), skillLevels: without(skills.skillLevels, key) } };
}

// ---------- core talents, hero traits, talent points ----------
const withCores = (state, coreSelections) => ({ ...state, talents: { ...state.talents, coreSelections } });
/** The state with the core talent `name` in a tree's slot (`threshold`: 12 or 24 points), as a click in the core talent picker writes it. */
export const withCoreTalent = (state, panel, threshold, name) => withCores(state, { ...state.talents.coreSelections, [`${panel}:${threshold}`]: name });
/** The state with that slot empty (a right-click on it); null when it is empty already. */
export const withoutCoreTalent = (state, panel, threshold) => state.talents.coreSelections?.[`${panel}:${threshold}`] ? withCores(state, without(state.talents.coreSelections, `${panel}:${threshold}`)) : null;

// A trait of the selected hero, how it is picked and whether it is: { tree, rows, rules } on a trait path, else { keys }. Null for the base trait, which is always there.
function heroTraitPlace({ hero }, name) {
  const heroId = hero?.selectedHeroId, trait = allHeroTraitsSs13[heroId]?.traits.find((entry) => entry.name === name && entry.level > 1);
  if (!trait) return null;
  if (heroTraitTree(heroId)) { const rows = heroTreeSelections(hero, heroId); return { heroId, tree: true, rows, rules: heroTreeRules(hero, heroId), picked: rows.includes(name) }; }
  const keys = heroTraitKeys(heroId, trait), picks = hero.selectedTraits || {};
  return { heroId, keys, picked: (picks[keys[0]] || picks[keys.at(-1)]) === name };
}
function toggledTrait(state, { heroId, rules, rows }, name) {
  const result = rules.toggle(rows, name);
  return result.error ? null : { ...state, hero: { ...state.hero, treeTraits: { ...state.hero.treeTraits, [heroId]: result.rows } } };
}
/**
 * The state with a hero trait picked, as a click on it leaves the build: in place of the other one of its level (of its group, Bing – Creative Genius), or on a
 * trait path in the first row that takes it. Null for one that is picked, for the base trait and where the click is refused.
 */
export function withHeroTrait(state, name) {
  const place = heroTraitPlace(state, name);
  if (!place || place.picked) return null;
  return place.tree ? toggledTrait(state, place, name) : { ...state, hero: { ...state.hero, selectedTraits: { ...state.hero.selectedTraits, [place.keys[0]]: name } } };
}
/** The state without a picked hero trait, as a right-click on it leaves the build: on a trait path the picks that need it go too. Null for one that is not picked. */
export function withoutHeroTrait(state, name) {
  const place = heroTraitPlace(state, name);
  if (!place?.picked) return null;
  if (place.tree) return toggledTrait(state, place, name);
  return { ...state, hero: { ...state.hero, selectedTraits: Object.fromEntries(Object.entries(state.hero.selectedTraits).filter(([key, pick]) => !(place.keys.includes(key) && pick === name))) } };
}

/**
 * The state with one more point in a talent (`coordinate` "column,row"), as a click on it leaves the build. Null where it takes none now (its column is not
 * open, nothing before it is allocated, it is full, no points are left, a prism covers it) and where the click would fill the talents before it as well.
 */
export function withTalentPoint(state, panel, coordinate) {
  const args = talentRuleArgs(state.talents, panel), node = args.graph?.nodes.find((entry) => entry.coordinate.join(",") === coordinate), key = `${panel}:${coordinate}`;
  const click = node && { ...args, node, ranks: state.talentRanks };
  if (!click || !canAllocateTalent(click).allowed) return null;
  const { allowed, ranks, added } = allocateTalentWithPrerequisites(click);
  return allowed && added.length === 1 && added[0] === key ? { ...state, talentRanks: ranks } : null;
}
/**
 * The state with a talent's points at 0 and nothing else changed: the talents after it stay, and its points still count for the tree's core talents (the
 * `talentPointsHeld` mark, src/candidate-sources.js withTalentPointsHeld, is calculateSustained's alone, no build can hold it). Null without points in it.
 */
export function withoutTalentNode(state, panel, coordinate) {
  const key = `${panel}:${coordinate}`, points = state.talentRanks[key] || 0;
  return points > 0 ? { ...state, talentRanks: { ...state.talentRanks, [key]: 0 }, talentPointsHeld: { panel, points } } : null;
}
