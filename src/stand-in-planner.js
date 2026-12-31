// The planner every view reads while the planner Web Worker calculates a newer state (2026-12-22; src/app.js renderInstantViews and
// currentPlanner). The last calculated result with its structure replaced by the new state's: what the user edited (the equipped items, the
// skill board with its supports, levels and Energy, the slates, the hero memories, the Config choices) is read from the state, and every
// calculated figure, badge input and level bonus stays the last result's. So an edit shows at once and nothing it shows is made up:
//   - a level bonus is the last result's for the same skill or support; a skill or support the last result does not know carries
//     `pendingLevel` and no bonus;
//   - `standIn.pending` names what has no calculated reading yet (keys as src/app.js asks: "item:<slot>", "setup:<key>",
//     "support:<setup key>:<name>", …), so a badge is left out instead of guessed;
//   - `standIn.boardExact`: whether the board's grants (a hero trait's skills, an item's Main Skill and supports) can only be the last
//     result's: nothing that can grant a skill or a support differs. An edit of the board may then read these setups as the planner's
//     (tests/stand-in-planner.test.js compares both on the fixtures); otherwise it waits for the result.
// The stand-in is never kept in the planner cache and never handed to a calculation. It repeats the structural part of src/planner.js
// calculatePlannerOnce (the setups and their supports); the test compares the two on every fixture and on edits.
import { selenaScorchingBeamGearSs13 as gear } from "./data/gear/selena-scorching-beam-ss13.js";
import { selenaScorchingBeamSlatesSs13 as slates } from "./data/slates/selena-scorching-beam-ss13.js";
import { selenaCompleteSkillLoadoutSs13 as skills } from "./data/skills/selena-complete-skill-loadout-ss13.js";
import { refdataSkillCatalogSs13, refdataSupportCatalogSs13 } from "./data/catalogs/refdata-ss13.js";
import { ITEM_GRANTED_SKILLS_SS14 } from "./data/skills/item-granted-skills-ss14.js";
import { defaultConfigurableSupportConfig, normalizeProgressionSupportConfig, progressionSupportText, progressionSupportTierData, specialSupportStarBonusFor } from "./data/skills/special-support-tiers-ss13.js";
import { allocateSkillEnergy, applyEquipmentOverrides, energyCostForSupportPositions } from "./engine.js";
import { requestedCombatConditions } from "./combat-condition-mode.js";
import { resolveSlateCandidate } from "./candidate-sources.js";
import { artificialMoonGate } from "./hero-memory-rules.js";
import { calculateHeroMemories } from "./hero-memory-model.js";
import { heroTraitStatLines } from "./character-stats.js";
import { prophecyOfRevelationInLines } from "./prophecy-of-revelation.js";
import { grantedMainSkillSupports } from "./gear-unique-modules.js";
import { supportRotation, turnGrants, turnText } from "./rotating-supports.js";
import { applyItemMainSkillReplacement } from "./item-main-skill-replacement.js";
import { applyTraitBoardGrants, traitBoardGrantLines } from "./trait-board-grants.js";
import { activeSlotLevelFlag, applyMagusActiveSlotRule, focusActiveSlotSource, isFocusSlotLine, setupBoardTab } from "./magus-active-slot.js";
import { boardMainSkill, skillBoardRows } from "./skill-board-slots.js";
import { savedModuleAffixes } from "./module-protocols.js";
import { clampBaseLevel } from "./skill-level-input.js";
import { supportEffectsAtLevel } from "./skill-effect-progression.js";
import { installedSupportRejected, supportAddedTagNames, supportRemovedTagNames } from "./support-compatibility.js";
import { mainSkillTriggerLines, notCastByYouKeys, PRESS_SWITCH } from "./press-schedule.js";
import { saltPreparedTags } from "./sage-traits.js";
import { CORE_DESCRIPTIONS, withExpandedBareSlateCores } from "./granted-core-lines.js";
import { normalizePlannerState } from "./planner-state.js";
import { voraxGraftsOff, withoutInactiveGrafts } from "./vorax-graft-rule.js";
import { eternityStackRows } from "./eternity-stacks.js";
import { disabledSlotsInEffect, extraVoraxFacts } from "./one-vorax.js";

const THEA_WISDOM = "thea-wisdom-of-the-gods";
const skillsByName = new Map([...refdataSkillCatalogSs13.map((entry) => [entry.name, entry]), ...Object.values(ITEM_GRANTED_SKILLS_SS14).map((entry) => [entry.name, entry])]);
const supportsByName = new Map(refdataSupportCatalogSs13.map((entry) => [entry.name, entry]));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const keyOf = (setup) => setup?.setupKey || setup?.instanceId || setup?.name || "";
const levelTotal = (sources) => (sources || []).reduce((sum, entry) => sum + (Number(entry?.levels) || 0), 0);

// The level bonuses the last result holds: per skill (its key, else its name) and per support (a support's bonus follows its name alone).
function lastLevelBonuses(shown) {
  const byKey = new Map(), byName = new Map(), supports = new Map();
  for (const setup of shown.activation?.setups || []) {
    const entry = { total: setup.itemGranted ? Number(setup.addedLevels) || 0 : levelTotal(setup.levelBonusSources), sources: setup.levelBonusSources || [] };
    if (!setup.traitGranted) { byKey.set(`${keyOf(setup)}|${setup.name}`, entry); if (!byName.has(setup.name)) byName.set(setup.name, entry); }
    for (const support of setup.supports || []) if (!support.traitGranted && !supports.has(support.name)) supports.set(support.name, { total: Number(support.addedLevels) || 0, sources: support.levelBonusSources || [] });
  }
  return { skill: (key, name) => byKey.get(`${key}|${name}`) || byName.get(name) || null, support: (name) => supports.get(name) || null };
}

/** The board's setups of `state` as src/planner.js builds them, with the last result's level bonuses and grant lines. */
function boardSetups(state, shown) {
  const bonuses = lastLevelBonuses(shown), modifierTexts = shown.modifierTexts || [], profile = shown.activation.profile, heroId = state.hero?.selectedHeroId, focusSlotSource = focusActiveSlotSource(modifierTexts);
  const sources = [...skills.setups, ...(state.skills.customSetups || [])];
  const requested = requestedCombatConditions(state.combat);
  const rotation = supportRotation(modifierTexts, { isSupport: (name) => supportsByName.has(name) });
  const itemGrants = turnGrants(grantedMainSkillSupports(modifierTexts, shown.equipment, state.disabledEquipmentSlots), rotation, rotation ? requested.rotatingSupportTurn ?? 0 : 0);
  const socketedCopyStands = (grant, own) => own.some((support) => support.name === grant.name && (grant.offTurn || (support.level ?? 1) >= grant.level));
  const enabledIn = (item) => state.skills.setupEnabled?.[item.instanceId || item.name] !== false;
  const order = state.skills.setupOrder || sources.map((item) => item.name);
  const orderIndex = (item) => { const at = order.indexOf(item.instanceId || item.name); return at >= 0 ? at : order.indexOf(item.name) < 0 ? 999 : order.indexOf(item.name); };
  const early = sources.map((item) => ({ ...(skillsByName.get(item.name) || {}), ...item, setupKey: item.instanceId || item.name, enabled: enabledIn(item) })).sort((a, b) => orderIndex(a) - orderIndex(b));
  // An item's Main Skill replacement holds Active slot 1 itself: no user setup is the Main Skill then.
  const itemMain = (shown.activation.setups || []).some((setup) => setup.itemGranted);
  const mainKey = itemMain ? null : boardMainSkill(applyMagusActiveSlotRule(early, heroId, focusSlotSource), state.skills.boardSlots)?.setupKey ?? null;
  const passiveRows = skillBoardRows(sources.filter(enabledIn).map((item) => ({ ...item, setupKey: item.instanceId || item.name, enabled: true })), state.skills.boardSlots, "auras");

  function resolveSupports(setup, setupKey, own, grants = [], capturedSlots = null) {
    const supports = [...own.filter((support) => !grants.some((grant) => grant.name === support.name)), ...grants.map((grant) => ({ name: grant.name, level: grant.level, granted: true, grantSource: grant.rotating ? turnText(grant.rotating) : grant.source, grantText: grant.text, ...(grant.fixedLevel ? { fixedLevel: true } : {}), ...(grant.rotating ? { rotating: grant.rotating } : {}), ...(grant.offTurn ? { offTurn: true } : {}) }))].map((support) => {
      const key = `${setupKey}:${support.name}`;
      const defaultConfig = defaultConfigurableSupportConfig(support.name, support.effects);
      const savedConfig = normalizeProgressionSupportConfig(support.name, state.skills.specialSupportConfigs[key]);
      const specialConfig = defaultConfig ? { ...defaultConfig, ...(Number.isFinite(support.stars) ? { stars: support.stars } : {}), ...(savedConfig || {}) } : savedConfig;
      const baseLevel = support.granted ? support.level : clampBaseLevel(state.skills.supportLevels[key] ?? support.level ?? 1);
      const bonus = support.fixedLevel ? { total: 0, sources: [] } : bonuses.support(support.name);
      const leveled = { ...support, level: baseLevel, baseLevel, addedLevels: bonus?.total ?? 0, effectiveLevel: baseLevel + (bonus?.total ?? 0), ...(bonus ? {} : { pendingLevel: true }) };
      const effects = supportEffectsAtLevel(leveled, supportsByName.get(support.name));
      if (progressionSupportTierData(support.name) && specialConfig) effects.push(`Configured T${specialConfig.tier} affix: ${progressionSupportText(support.name, specialConfig)}`);
      return { ...leveled, effects, levelBonusSources: bonus?.sources ?? [], enabled: support.granted ? !support.offTurn : state.skills.supportEnabled[key] ?? true, ...(specialConfig ? { specialConfig, tier: specialConfig.tier, roll: specialConfig.roll, ...(Number.isFinite(specialConfig.stars) ? { stars: specialConfig.stars, starAdditionalDamagePercent: specialSupportStarBonusFor(support.name, specialConfig.stars) } : {}) } : {}) };
    });
    const catalogSkill = skillsByName.get(setup.name);
    supports.forEach((support, index) => {
      if ((support.granted && !support.rotating) || !catalogSkill || !installedSupportRejected(supportsByName.get(support.name), catalogSkill, supports)) return;
      supports[index] = { ...support, enabled: false, incompatible: true, savedEnabled: support.enabled };
    });
    const explicit = Object.hasOwn(state.skills.supportOrder, setupKey), supportOrder = state.skills.supportOrder[setupKey] || [];
    supports.sort((a, b) => { const ai = supportOrder.indexOf(a.name), bi = supportOrder.indexOf(b.name); return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi); });
    const enabled = supports.filter((support) => support.enabled && !support.granted);
    const occupiedSlots = Array.from({ length: 5 }, () => false);
    if (explicit) {
      const names = new Set(enabled.map((support) => support.name));
      supportOrder.slice(0, 5).forEach((name, slot) => { if (names.delete(name)) occupiedSlots[slot] = true; });
    } else occupiedSlots.fill(true, 0, Math.max(0, Math.min(5, capturedSlots ?? setup.enabledSupportSlots ?? enabled.length)));
    return { supports, occupiedSlots };
  }

  let setups = sources.map((saved, index) => {
    const setup = { ...(skillsByName.get(saved.name) || {}), ...saved };
    const setupKey = setup.instanceId || setup.name, levels = state.skills.skillLevels[setupKey] || {};
    const own = [...setup.supports, ...(state.skills.customSupports[setupKey] || [])];
    const fits = (grant) => grant.active && supportsByName.has(grant.name) && !(grant.name === "Cataclysm" && setup.name === "Scorching Beam") && !socketedCopyStands(grant, own);
    const row = passiveRows.findIndex((item) => item && (item.instanceId || item.name) === setupKey);
    const rowFits = (grant) => !grant.rows || (grant.rows.first != null ? row >= 0 && row < grant.rows.first : grant.rows.last != null ? row >= 4 - grant.rows.last : true);
    const aura = setupBoardTab(setup) === "auras";
    const grants = [...(setupKey === mainKey ? itemGrants.filter((grant) => !["passive", "tag"].includes(grant.target) && fits(grant)) : []),
      ...(aura ? itemGrants.filter((grant) => grant.target === "passive" && fits(grant) && rowFits(grant)) : itemGrants.filter((grant) => grant.target === "tag" && (setup.tags || []).includes(grant.tag) && fits(grant)))];
    const { supports, occupiedSlots } = resolveSupports(setup, setupKey, own, grants, profile.enabledSupportSlotsBySetup[index]);
    const catalogSkill = skillsByName.get(setup.name), tagged = catalogSkill ? { ...catalogSkill, tags: setup.tags || [] } : null;
    const added = tagged ? supportAddedTagNames(tagged, supports) : [], removed = tagged ? supportRemovedTagNames(tagged, supports) : [];
    const tags = added.length || removed.length ? { tags: [...(setup.tags || []), ...added].filter((tag) => !removed.includes(tag)), supportAddedTags: added, ...(removed.length ? { supportRemovedTags: removed } : {}) } : {};
    const baseLevel = clampBaseLevel(levels.baseLevel ?? setup.baseLevel), bonus = bonuses.skill(setupKey, setup.name);
    const manual = !(levels.addedLevels === 0 && !levels.manualAddedLevels) && levels.addedLevels != null;
    const addedLevels = manual ? levels.addedLevels : bonus?.total ?? 0;
    const moduleAffixes = savedModuleAffixes(state.skills.moduleProtocols, setupKey, setup.name);
    return { ...setup, ...tags, setupKey, baseLevel, addedLevels, ...(!manual && !bonus ? { pendingLevel: true } : {}), ...activeSlotLevelFlag(setup, heroId, focusSlotSource), ...(moduleAffixes.length ? { moduleAffixes } : {}), levelBonusSources: bonus?.sources ?? [], effectiveLevel: baseLevel + addedLevels, supports, enabled: state.skills.setupEnabled[setupKey] !== false, enabledSupportSlots: occupiedSlots.filter(Boolean).length, occupiedSupportSlots: occupiedSlots, energyCost: energyCostForSupportPositions(setup.role, occupiedSlots, profile) };
  });
  setups = applyMagusActiveSlotRule(setups, heroId, focusSlotSource);
  const sorted = state.skills.setupOrder || setups.map((setup) => setup.name);
  const at = (setup) => sorted.indexOf(setup.setupKey) < 0 ? sorted.indexOf(setup.name) < 0 ? 999 : sorted.indexOf(setup.name) : sorted.indexOf(setup.setupKey);
  setups.sort((a, b) => at(a) - at(b));
  const itemReplacement = applyItemMainSkillReplacement({ setups, boardSlots: state.skills.boardSlots, modifierTexts, profile,
    resolveGrantedSupports: (granted, supportsKey, replaced) => {
      const saved = replaced ? sources.find((item) => (item.instanceId || item.name) === supportsKey) : null;
      const raw = saved ? { ...(skillsByName.get(saved.name) || {}), ...saved } : null;
      const own = [...(raw?.supports || []), ...(state.skills.customSupports[supportsKey] || [])];
      return resolveSupports(granted, supportsKey, own, itemGrants.filter((grant) => !["passive", "tag"].includes(grant.target) && grant.active && supportsByName.has(grant.name) && !socketedCopyStands(grant, own)), replaced?.enabledSupportSlots ?? null);
    },
    resolveLevel: (granted) => { const bonus = bonuses.skill(keyOf(granted), granted?.name); return { total: bonus?.total ?? 0, contributions: bonus?.sources ?? [] }; } });
  if (itemReplacement.summary?.grant) setups = itemReplacement.setups;
  const traitBoard = applyTraitBoardGrants({ setups, boardSlots: state.skills.boardSlots, supportOrder: state.skills.supportOrder, modifierTexts, catalogSkillsByName: skillsByName, profile,
    resolveGrantedSupports: (setup) => resolveSupports(setup, setup.setupKey, [...(state.skills.customSupports[setup.setupKey] || [])]) });
  if (traitBoard.summary) setups = traitBoard.setups;
  return { setups, traitBoard: traitBoard.summary, itemMainSkill: itemReplacement.summary };
}

// What the calculation adds to a setup or a support later (its `supportEffects`, a trait's ailment lines, …) stays the last result's; the
// marks the board's own rules set are the new board's alone.
const BOARD_MARKS = new Set(["traitReplaced", "itemReplaced", "traitGranted", "itemGranted", "slotInactive", "savedEnabled", "supportAddedTags", "supportRemovedTags", "moduleAffixes", "activeSlotMagus", "activeSlotFocus", "pendingLevel", "incompatible", "custom", "specialConfig", "tier", "roll", "stars", "starAdditionalDamagePercent", "rotating", "offTurn", "fixedLevel", "instanceId", "boardTab"]);
const withCalculated = (next, old) => old ? { ...next, ...Object.fromEntries(Object.entries(old).filter(([key]) => !(key in next) && !BOARD_MARKS.has(key))) } : next;
// A support the calculation itself switched off (Activation Medium: Terra switches the Main Skill's other Activation Mediums off): off in the
// last result with nothing in the state or on the board saying so. It stays off while the Main Skill is the same.
const offByCalculation = (setup, support, state) => support.enabled === false && !support.granted && !support.incompatible && !support.traitReplaced && state?.skills?.supportEnabled?.[`${setup.supportsKey || keyOf(setup)}:${support.name}`] !== false;
function withLastFields(setups, lastSetups, lastState, sameMain) {
  const before = new Map((lastSetups || []).map((setup) => [`${keyOf(setup)}|${setup.name}`, setup]));
  return setups.map((setup) => {
    const old = before.get(`${keyOf(setup)}|${setup.name}`);
    if (!old) return setup;
    const supports = new Map((old.supports || []).map((support) => [support.name, support]));
    return withCalculated({ ...setup, supports: (setup.supports || []).map((support) => {
      const last = supports.get(support.name), next = withCalculated(support, last);
      return sameMain && last && support.enabled !== false && offByCalculation(old, last, lastState) ? { ...next, enabled: false } : next;
    }) }, old);
  });
}

function boardActivation(state, shown) {
  const last = shown.activation, board = boardSetups(state, shown);
  const sameMain = (boardMainSkill(board.setups, state.skills.boardSlots)?.setupKey ?? null) === (shown.mainSkill?.setupKey ?? null);
  board.setups = withLastFields(board.setups, last.setups, shown.state, sameMain);
  const boardMain = boardMainSkill(board.setups, state.skills.boardSlots);
  const allocation = allocateSkillEnergy(board.setups, last.energy.available, { priorityIndex: boardMain ? board.setups.indexOf(boardMain) : null });
  // The names in play: every enabled setup, but one the last result left out by a rule (an item that bars Empower Skills, a skill nobody
  // casts) stays out while it is still the same board skill; an item's granted Aura stays in.
  const lastBoard = new Set(last.setups.filter((setup) => setup.enabled !== false).map((setup) => setup.name));
  const activeNames = new Set(allocation.allocations.filter((entry) => entry.counted && !(lastBoard.has(entry.name) && !last.activeNames?.has(entry.name))).map((entry) => entry.name));
  for (const name of last.activeNames || []) if (!lastBoard.has(name)) activeNames.add(name);
  // Which supports the calculation switches off on another Main Skill is not known here.
  const exact = sameMain || !last.setups.some((setup) => (setup.supports || []).some((support) => offByCalculation(setup, support, shown.state)));
  return { activation: { ...last, ...board, allocation, activeNames }, boardMain, exact };
}

// The equipped items with the last result's own object where the item did not change (it carries the inactive core lines).
function equippedItems(state, shown) {
  const before = new Map(applyEquipmentOverrides(gear.items, shown.state?.equipmentOverrides).map((item) => [item.slot, item]));
  const calculated = new Map((shown.equipment?.allItems || []).map((item) => [item.slot, item])), changed = new Set();
  const off = (list, slot) => (list || []).includes(slot);
  const equipped = applyEquipmentOverrides(gear.items, state.equipmentOverrides);
  // The slots that count for nothing, as src/planner.js reads them (a blocked Weapon 2, a second Vorax item); the last result's state has its own.
  const { slots: disabled, extra } = disabledSlotsInEffect(equipped, state.disabledEquipmentSlots);
  const items = equipped.map((item) => {
    const unchanged = calculated.has(item.slot) && same(before.get(item.slot), item);
    if (!unchanged || off(shown.state?.disabledEquipmentSlots, item.slot) !== off(disabled, item.slot)) changed.add(item.slot);
    return unchanged ? calculated.get(item.slot) : item;
  });
  // A Vorax item's grafts go off and on with their Legendary (src/vorax-graft-rule.js): the Vorax item then reads differently too.
  const grafts = voraxGraftsOff(items, disabled), rowsOf = (list, slot) => (list || []).filter((graft) => graft.slot === slot).map((graft) => graft.index);
  for (const { slot } of items) if (!same(rowsOf(grafts.inactive, slot), rowsOf(shown.equipment?.inactiveGrafts, slot))) changed.add(slot);
  return { items, changed, grafts, disabled, extra };
}

// The Config tab's calculated lists with the state's own choices in them: a pinned option, a switch.
function configChoices(state, shown) {
  const pins = { ...(state.combat.conditions?.nearTarget === false ? { nearTarget: false } : {}), ...Object.fromEntries(Object.entries(state.combat.bestCaseOverrides || {}).filter(([, value]) => typeof value === "boolean")) };
  const assumptions = (shown.assumptions || []).map((group) => {
    const compared = group.compared || [], keys = new Set(compared.flatMap((option) => Object.keys(option.overrides || {})));
    if (![...keys].some((key) => typeof pins[key] === "boolean")) return { ...group, chosen: group.best ?? group.chosen, pinned: false };
    // As src/planner.js reads a pin: the alternative it matches with the most keys, else the group's first option.
    const pinned = compared.slice(1).filter((option) => Object.entries(option.overrides || {}).every(([key, value]) => pins[key] === value)).sort((a, b) => Object.keys(b.overrides).length - Object.keys(a.overrides).length)[0] || compared[0];
    return { ...group, chosen: pinned?.label ?? group.chosen, pinned: true };
  });
  const requested = requestedCombatConditions(state.combat), before = requestedCombatConditions(shown.state?.combat || {});
  const bestCaseAssumptions = (shown.bestCaseAssumptions || []).map((item) => {
    if (!item?.toggle || item.fixed) return item;
    const on = requested[item.toggle] !== false, was = before[item.toggle] !== false;
    // A switch the last result reads by another (Lost Life recently follows Hit or blocked recently) keeps its value until it is set itself.
    return on === was || on === (item.on !== false) ? item : { ...item, on, pendingNote: true };
  });
  // With "Cast other active skills" off nothing is pressed beside the Main Skill: no press rotation (the Config tab's time bar).
  return { assumptions, bestCaseAssumptions, ...(requested[PRESS_SWITCH] === false ? { pressRotation: null } : {}) };
}

/** What differs between the last result's state and `state`, as `pending` keys: these have no calculated reading yet. */
function pendingKeys(state, shown, setups, changedItems) {
  const pending = new Set([...changedItems].map((slot) => `item:${slot}`)), last = shown.state || {};
  const lastSetups = new Map((shown.activation?.setups || []).map((setup) => [keyOf(setup), setup]));
  for (const setup of setups) {
    const key = keyOf(setup), before = lastSetups.get(key);
    if (!before || before.name !== setup.name || (before.enabled !== false) !== (setup.enabled !== false) || before.baseLevel !== setup.baseLevel) pending.add(`setup:${key}`);
    const supports = new Map((before?.supports || []).map((support) => [support.name, support]));
    for (const support of setup.supports || []) {
      const old = supports.get(support.name);
      if (pending.has(`setup:${key}`) || !old || (old.enabled !== false) !== (support.enabled !== false) || old.baseLevel !== support.baseLevel || !same(old.specialConfig, support.specialConfig)) pending.add(`support:${key}:${support.name}`);
    }
  }
  const slateOf = (source, id) => [(source.equippedSlateIds || []).includes(id), source.slates?.placements?.[id], source.slates?.affixOverrides?.[id], (source.slates?.inventory || []).find((slate) => slate.id === id)];
  if (!same(state.slates, last.slates) || !same(state.equippedSlateIds, last.equippedSlateIds)) for (const id of new Set([...(state.equippedSlateIds || []), ...(last.equippedSlateIds || [])])) if (!same(slateOf(state, id), slateOf(last, id))) pending.add(`slate:${id}`);
  for (const key of new Set([...Object.keys(state.talentRanks || {}), ...Object.keys(last.talentRanks || {})])) if ((state.talentRanks?.[key] || 0) !== (last.talentRanks?.[key] || 0)) pending.add(`talent:${key}`);
  if (!same(state.talents, last.talents)) pending.add("cores");
  const pacts = state.pacts || {}, lastPacts = last.pacts || {};
  for (const map of ["nativeNodeQuantities", "kismetSlots"]) for (const key of new Set([...Object.keys(pacts[map] || {}), ...Object.keys(lastPacts[map] || {})])) if (!same(pacts[map]?.[key], lastPacts[map]?.[key])) pending.add(`pact:${key}`);
  for (const name of pacts.selectedSpirits || []) if (name && (!(lastPacts.selectedSpirits || []).includes(name) || !same(pacts.spiritLevels?.[name], lastPacts.spiritLevels?.[name]) || !same(pacts.fateUnlocks?.[name], lastPacts.fateUnlocks?.[name]))) pending.add(`spirit:${name}`);
  if (!same(state.hero, last.hero)) pending.add("hero");
  if (!same(state.followers, last.followers)) pending.add("follower");
  return pending;
}

/**
 * Whether what an element shows (its data-* attributes, as src/app.js's tooltips read them) changed since the last result, so its calculated
 * status is not known yet. `panel`: the open talent tree.
 */
export function pendingSubject(planner, data, { panel = "" } = {}) {
  const pending = planner?.standIn?.pending;
  if (!pending?.size || !data) return false;
  const setupsNamed = (name) => (planner.activation?.setups || []).filter((setup) => setup.name === name).map(keyOf);
  if (data.equipInventory) return (planner.equipment?.allItems || []).some((item) => item.sourceInventoryId === data.equipInventory && pending.has(`item:${item.slot}`));
  if (data.equipmentSlot) return pending.has(`item:${data.equipmentSlot}`);
  if (data.supportTooltip) return setupsNamed(data.parentSkill).some((key) => pending.has(`support:${key}:${data.supportTooltip}`)) || (Boolean(data.heroTraitSupportId || data.carinoSupportSlot) && pending.has("hero"));
  if (data.skillTooltip) return setupsNamed(data.skillTooltip).some((key) => pending.has(`setup:${key}`));
  if (data.slateId || data.craftedSlateInventory) return pending.has(`slate:${data.slateId || data.craftedSlateInventory}`);
  if (data.coreSlot || data.corePanel) return pending.has("cores");
  if (data.coordinate) return pending.has(`talent:${panel}:${data.coordinate}`) || pending.has("cores");
  if (data.pactNodeAllocate || data.kismetNode) return [data.pactNodeAllocate, data.kismetNode].some((key) => key && pending.has(`pact:${key}`)) || [...pending].some((key) => key.startsWith("spirit:") && (data.pactNodeAllocate || data.kismetNode).startsWith(`${key.slice(7)}:`));
  if (data.pactspiritName) return pending.has(`spirit:${data.pactspiritName}`);
  if (data.heroTraitTooltip || data.memoryTier || data.memoryInventoryId || data.sageScentTooltip) return pending.has("hero");
  if (data.followerTooltip || data.followerSkillTooltip) return pending.has("follower");
  return false;
}

// Whether the board's grants are the last result's. Talents, slates and pacts carry no line that grants a skill or a support (the test reads
// their catalogs), but a core talent can let Focus Skills into the Active slots (focusSlotCarried); an item does where its text says so, a hero by its traits' lines or a memory's; a follower's affixes may (always waits).
const BOARD_KEYS = new Set(["skills", "combat", "equipmentInventory", "talents", "talentRanks", "slates", "equippedSlateIds", "pacts"]);
const GRANT_TEXT = /supported by|replaces the main skill|main skill/i;
export const boardGrantText = (text) => GRANT_TEXT.test(String(text ?? ""));
const RINGS = ["leftRing", "rightRing"];
const traitLines = (state, memories) => heroTraitStatLines(state, memories.baseTraitLevel, { all: 0, nonBase: 0 }, { artificialMoon: memories.artificialMoon });
const heroGrants = (state, memories) => { const lines = traitLines(state, memories); return [state.hero?.characterLevel ?? null, traitBoardGrantLines(lines), lines.map((line) => line.text).filter(boardGrantText), (state.hero?.memoryInventory || []).filter((memory) => boardGrantText(JSON.stringify(memory)))]; };
// Whether the state holds the line "Focus Skills can be equipped to Active Skill slots" anywhere (a chosen core, a slate): then a change to the talents or
// the slates may give or take the permission, so a board edit waits for the result.
const FOCUS_SLOT_CORES = new Set([...CORE_DESCRIPTIONS].filter(([, text]) => text.split(/\s*\|\s*|\n/).some(isFocusSlotLine)).map(([name]) => name));
const focusSlotCarried = (state) => Object.values(state.talents?.coreSelections || {}).some((name) => FOCUS_SLOT_CORES.has(name)) || /Focus Skills can be equipped to Active Skill slots/i.test(JSON.stringify(state.slates ?? null));
const PERMISSION_KEYS = ["talents", "talentRanks", "slates", "equippedSlateIds"];
function grantsKept(state, last, memories, { items, changedItems, lastItems }) {
  if (PERMISSION_KEYS.some((key) => !same(state[key], last[key])) && (focusSlotCarried(state) || focusSlotCarried(last))) return false;
  for (const key of new Set([...Object.keys(state), ...Object.keys(last)])) {
    if (BOARD_KEYS.has(key) || same(state[key], last[key])) continue;
    if (key === "hero") { if (state.hero?.selectedHeroId !== last.hero?.selectedHeroId || !same(heroGrants(state, memories), heroGrants(last, heroMemoriesOf(last)))) return false; continue; }
    if (key !== "equipmentOverrides" && key !== "disabledEquipmentSlots") return false;
    // A ring's grant may ask for a single Ring, so any ring change reads both.
    const read = new Set([...changedItems, ...(RINGS.some((slot) => changedItems.has(slot)) ? RINGS : [])]);
    if ([...items, ...lastItems].some((item) => read.has(item.slot) && boardGrantText(JSON.stringify(item)))) return false;
  }
  return true;
}
function heroMemoriesOf(state) {
  const memories = calculateHeroMemories(state.hero);
  memories.artificialMoonGate = artificialMoonGate(state.hero);
  memories.artificialMoon = memories.artificialMoonGate.active;
  return memories;
}

/**
 * The stand-in for `state` (the planner's captured state) over `shown`, the last calculated result (left untouched).
 * It has every field of the result plus `standIn: { boardExact, pending }`.
 */
export function standInPlanner(capturedState, shown) {
  const stored = normalizePlannerState(capturedState), last = shown.state || {};
  const { items, changed, grafts, disabled, extra } = equippedItems(stored, shown);
  const state = disabled === stored.disabledEquipmentSlots ? stored : { ...stored, disabledEquipmentSlots: disabled };
  const { activation, boardMain, exact } = boardActivation(state, shown);
  const heroMemories = heroMemoriesOf(state);
  const slatesSame = same(state.slates, last.slates) && same(state.equippedSlateIds, last.equippedSlateIds);
  const resolvedSlates = slatesSame ? shown.resolvedSlates : withExpandedBareSlateCores(resolveSlateCandidate(slates, state.equippedSlateIds ?? slates.slates.map((slate) => slate.id), state.slates).setup.slates);
  const prophecyOfRevelation = state.hero?.selectedHeroId === THEA_WISDOM && prophecyOfRevelationInLines(traitLines(state, heroMemories));
  const notCast = state.combat?.skillUse ? notCastByYouKeys(state.combat.skillUse, activation.setups, { mainKey: boardMain?.setupKey ?? null, mainTriggers: mainSkillTriggerLines(shown.modifierTexts || []), saltTags: saltPreparedTags(shown.modifierTexts || []) }) : new Map();
  const eternityRows = eternityStackRows(items.filter((item) => !(disabled || []).includes(item.slot)).map((item) => withoutInactiveGrafts(item, grafts.inactive)), state.combat?.eternityStacks);
  const fields = {
    state, activation, heroMemories, resolvedSlates, prophecyOfRevelation,
    equipment: { ...shown.equipment, allItems: items, inactiveGrafts: grafts.inactive, uncertainGrafts: grafts.uncertain },
    extraVorax: extra.length ? extraVoraxFacts(extra) : undefined,
    mainSkill: boardMain && shown.mainSkill?.setupKey === boardMain.setupKey ? { ...shown.mainSkill, ...boardMain } : boardMain,
    notCastByYou: notCast.size ? [...notCast].map(([setupKey, entry]) => ({ setupKey, name: entry.name, castBy: entry.castBy, ...(entry.heldOff ? { heldOff: entry.heldOff } : {}) })) : undefined,
    // The Config tab's Eternity rows (src/eternity-stacks.js): the shown items' grants and the counts just set.
    eternityStacks: eternityRows,
    ...configChoices(state, shown),
    standIn: { boardExact: exact && grantsKept(state, last, heroMemories, { items, changedItems: changed, lastItems: shown.equipment?.allItems || [] }), pending: pendingKeys(state, shown, activation.setups, changed), lastSkillUse: last.combat?.skillUse || null }
  };
  const result = Object.create(Object.getPrototypeOf(shown), Object.getOwnPropertyDescriptors(shown));
  for (const [key, value] of Object.entries(fields)) Object.defineProperty(result, key, { value, enumerable: true, writable: true, configurable: true });
  return result;
}
