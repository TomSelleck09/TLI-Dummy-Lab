// The craft affix catalog the editors and importers read (2026-12-08): the craft catalog (src/data/gear/craft-affixes-ss13.generated.js,
// reference data's Craft tables, T0+ … T7) with each family's drop-only tiers after its T7 (src/data/gear/craft-drop-tiers-ss14.generated.js,
// scripts/build-craft-drop-tiers.mjs: the game's T8 and T9 rows, dropWeight > 0 and no craft weight). A drop tier carries
// `dropOnly: true`, `weight: 0`, `level` (its drop level: src/affix-tier-eligibility.js reads it as the item level the tier needs) and
// `gameId` (family × 100 + tier).
//
// Built once from new family objects; the generated catalog is never changed. Craft-only readers keep the raw catalog: the crafting cost
// (src/crafting-cost.js, its odds and solver) and the chunk 11 craft audit (scripts/audit-gear-game-data.mjs). The Rare crafter's affix
// side panel strips drop tiers from the families it is fed (src/app.js panelFamily), so its row summary stays the craftable tier.
import { craftAffixesSs13 } from "./data/gear/craft-affixes-ss13.generated.js";
import { craftDropTiersSs14 } from "./data/gear/craft-drop-tiers-ss14.generated.js";

/** A family with its drop-only tiers of item type `type` after its own (the same object when it has none). */
export function withDropTiers(family, type, dropTiers = craftDropTiersSs14) {
  const extra = family && dropTiers?.[type]?.[family.id];
  if (!extra?.length) return family;
  const own = new Set(family.tiers.map((tier) => String(tier.tier)));
  const added = extra.filter((tier) => !own.has(String(tier.tier)));
  return added.length ? { ...family, tiers: [...family.tiers, ...added] } : family;
}

/** The catalog with every family's drop tiers merged in (item type → { prefix, suffix } → families). */
export function mergeCraftDropTiers(catalog = craftAffixesSs13, dropTiers = craftDropTiersSs14) {
  return Object.fromEntries(Object.entries(catalog).map(([type, sides]) => [type, Object.fromEntries(Object.entries(sides).map(([side, families]) => [side, families.map((family) => withDropTiers(family, type, dropTiers))]))]));
}

export const craftAffixCatalog = mergeCraftDropTiers();

/**
 * Drop rows the game numbers out of their family's id block (row id ≠ family × 100 + tier): row id → [catalog family id, tier], like
 * src/data/gear/gear-affix-game-ids-ss14.generated.js ss14CraftRowFamilies for craft rows (Pistol's Elemental Damage: 140261309 is T8,
 * 140261307 T9, beside 140261308 its T7). Read by src/game-log-import.js craftFamilyTier and src/tob1-export.js.
 */
export const dropTierRowFamilies = Object.freeze(Object.fromEntries(Object.values(craftDropTiersSs14).flatMap((families) => Object.entries(families).flatMap(([id, tiers]) => tiers
  .filter((tier) => String(tier.gameId) !== `${id.split("-")[1]}${String(tier.tier).padStart(2, "0")}`)
  .map((tier) => [String(tier.gameId), Object.freeze([id, tier.tier])])))));

/** Whether a tier is drop only (never crafted): a merged drop tier, or a stored tier above T7. */
export const isDropOnlyTier = (tier) => Boolean(tier?.dropOnly) || /^(?:[89]|1\d)$/.test(String(tier?.tier ?? tier ?? ""));

/** A family without its drop-only tiers (the same object when it has none): what a craft-only reader is fed. */
export function craftableTiersOnly(family) {
  if (!family?.tiers?.some((tier) => tier?.dropOnly)) return family;
  return { ...family, tiers: family.tiers.filter((tier) => !tier.dropOnly) };
}
