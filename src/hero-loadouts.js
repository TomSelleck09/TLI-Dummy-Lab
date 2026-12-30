import { allHeroTraitsSs13 } from "./data/heroes/all-hero-traits-ss13.generated.js";
import { BARE_KEY_HERO_ID, TREE_ROW_LEVELS, heroLevelKey, heroTraitKeys, heroTraitTree, treeMaxCapacity, treeRules } from "./hero-trait-tree.js";

const profileFields = [
  "selectedTraits", "memories", "memoryTraitLevels", "equippedMemoryIds",
  "baseTraitMemoryId", "baseTraitMemoryRoll", "sageScent",
  "carinoSpecialAmmoSupports", "heroTraitSupports", "heroTraitSupportLevels",
  "heroTraitSupportConfigs"
];
// Trait-tree picks (hero.treeTraits) are keyed by hero id, so they stay put across hero switches (src/hero-trait-tree.js).

const copy = (value) => structuredClone(value);

const SELENA_TRAITS = new Set(allHeroTraitsSs13[BARE_KEY_HERO_ID].traits.filter((trait) => trait.level > 1).map((trait) => trait.name));
/**
 * Hero fields (the build's hero, or one of its heroLoadouts) with every trait and memory under `heroId`'s own keys. "Import from game" wrote them
 * under "level45" / "level60" / "level75" alone until 2026-12-30, the keys of Selena – Sing with the Tide: another hero's Hero tab showed the slots
 * empty while the calculation read them. Read-time and idempotent; the same object when there is nothing to move.
 * - Never for Selena – Sing with the Tide or with no hero; nor where the bare keys are hers (one of her traits, or a memory name of hers, left by a
 *   build older than heroLoadouts).
 * - A trait moves only when it is this hero's at that level, to the place of its group (Bing – Creative Genius) or the trait path (`treeTraits`, only
 *   while that is empty). An own key that is filled is never overwritten: the same trait there drops the bare copy, another one leaves it stored.
 * - A memory moves with its name and level. Beside a filled own slot only its bare slot goes: the memory is still in the inventory, and it would
 *   otherwise count as worn in a slot no view shows.
 */
export function withOwnHeroKeys(source, heroId, { loadout = false } = {}) {
  if (!source || !heroId || heroId === BARE_KEY_HERO_ID || !allHeroTraitsSs13[heroId]) return source;
  const bare = TREE_ROW_LEVELS.map((level) => [`level${level}`, level]), held = (field) => bare.filter(([key]) => source[field]?.[key]);
  if (held("selectedTraits").some(([key]) => SELENA_TRAITS.has(source.selectedTraits[key])) || held("memories").some(([key]) => !/^Memory of /.test(source.memories[key]) && !source.equippedMemoryIds?.[key])) return source;
  if (!["selectedTraits", "equippedMemoryIds", "memories", "memoryTraitLevels"].some((field) => held(field).length)) return source;
  const next = { ...source };
  for (const field of ["selectedTraits", "equippedMemoryIds", "memories", "memoryTraitLevels"]) next[field] = { ...(source[field] || {}) };
  const picks = held("selectedTraits").map(([key, level]) => [key, allHeroTraitsSs13[heroId].traits.find((trait) => trait.name === source.selectedTraits[key] && trait.level === level)]).filter(([, trait]) => trait);
  const tree = heroTraitTree(heroId);
  if (tree && !loadout) {
    const rules = treeRules(tree, treeMaxCapacity(tree)), stored = rules.normalize(source.treeTraits?.[heroId]), rows = stored.length ? stored : rules.normalize(TREE_ROW_LEVELS.map((level) => picks.find(([, trait]) => trait.level === level)?.[1].name || ""));
    if (!stored.length && rows.length) next.treeTraits = { ...(source.treeTraits || {}), [heroId]: rows };
    for (const [key, trait] of picks) if (rows.includes(trait.name)) delete next.selectedTraits[key];
  } else if (!tree) for (const [key, trait] of picks) {
    const [own] = heroTraitKeys(heroId, trait);
    next.selectedTraits[own] ||= trait.name;
    if (next.selectedTraits[own] === trait.name) delete next.selectedTraits[key];
  }
  for (const [key, level] of bare) {
    // An own slot with a memory's name alone (a build older than the crafted memories) takes the worn one: the calculation read that one.
    const own = heroLevelKey(heroId, level), worn = next.equippedMemoryIds[key], taken = Boolean(next.equippedMemoryIds[own] || (!worn && next.memories[own]));
    if (!worn && (taken || !(next.memories[key] || next.memoryTraitLevels[key]))) continue;
    if (!taken) for (const field of ["equippedMemoryIds", "memories", "memoryTraitLevels"]) if (next[field][key]) next[field][own] = next[field][key];
    for (const field of ["equippedMemoryIds", "memories", "memoryTraitLevels"]) delete next[field][key];
  }
  return next;
}

export function captureHeroLoadout(hero) {
  return Object.fromEntries(profileFields.map((field) => [field, copy(hero[field])]));
}

export function emptyHeroLoadout() {
  return {
    selectedTraits: {}, memories: {}, memoryTraitLevels: {}, equippedMemoryIds: {},
    baseTraitMemoryId: "", baseTraitMemoryRoll: null,
    sageScent: { elixir: "", damage: "", defense: "", functional: "" },
    carinoSpecialAmmoSupports: ["", "", ""], heroTraitSupports: {},
    heroTraitSupportLevels: {}, heroTraitSupportConfigs: {}
  };
}

export function switchHeroLoadout(hero, nextHeroId) {
  if (hero.selectedHeroId === nextHeroId) return hero;
  const loadouts = { ...(hero.heroLoadouts || {}) };
  if (hero.selectedHeroId) loadouts[hero.selectedHeroId] = captureHeroLoadout(hero);
  const legacyTraits = Object.fromEntries(Object.entries(hero.selectedTraits || {}).filter(([key]) => key.startsWith(`${nextHeroId}:`)));
  const next = copy(loadouts[nextHeroId] || { ...emptyHeroLoadout(), selectedTraits: legacyTraits });
  const inventoryIds = new Set((hero.memoryInventory || []).map((memory) => memory.id));
  for (const [tier, id] of Object.entries(next.equippedMemoryIds || {})) {
    if (inventoryIds.has(id)) continue;
    delete next.equippedMemoryIds[tier];
    delete next.memories[tier];
    delete next.memoryTraitLevels[tier];
  }
  if (next.baseTraitMemoryId && !inventoryIds.has(next.baseTraitMemoryId)) {
    next.baseTraitMemoryId = "";
    next.baseTraitMemoryRoll = null;
  }
  return { ...hero, ...next, selectedHeroId: nextHeroId, heroLoadouts: loadouts };
}
