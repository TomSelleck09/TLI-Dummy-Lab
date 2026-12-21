// The craft affix catalog the editors and importers read (2026-12-08): the craft catalog (src/data/gear/craft-affixes-ss13.generated.js,
// reference data's Craft tables, T0+ … T7) with each family's drop-only tiers after its T7 (src/data/gear/craft-drop-tiers-ss14.generated.js,
// scripts/build-craft-drop-tiers.mjs: the game's T8 and T9 rows, dropWeight > 0 and no craft weight). A drop tier carries
// `dropOnly: true`, `weight: 0`, `level` (its drop level: src/affix-tier-eligibility.js reads it as the item level the tier needs) and
// `gameId` (family × 100 + tier).
//
// Built once from new family objects; the generated catalog is never changed. The duplicate families (CRAFT_FAMILY_DUPLICATES below,
// 2026-12-21) are merged into their twins first. Craft-only readers take the catalog without drop tiers: the crafting cost
// (src/crafting-cost.js, its odds and solver: craftAffixCatalogCraftable); the chunk 11 craft audit (scripts/audit-gear-game-data.mjs)
// reads the generated file raw. The Rare crafter's affix
// side panel strips drop tiers from the families it is fed (src/app.js panelFamily), so its row summary stays the craftable tier.
import { craftAffixesSs13 } from "./data/gear/craft-affixes-ss13.generated.js";
import { craftDropTiersSs14 } from "./data/gear/craft-drop-tiers-ss14.generated.js";

/**
 * Duplicate craft families (user decision 2026-12-21, "if they are the same combine them and give the tier options together like
 * everything else"): the craft tables list a few affixes twice on one item type and side, once as a family with every tier and once as
 * a family with only T0+ / T0. Game evidence (config_modifier, gamedata-2026-10-31, read with scripts/audit-gear-game-data.mjs
 * readGearTables; tests/craft-duplicate-families.test.js re-reads it when the tables are present):
 * - Boots "+#% Attack and Cast Speed / +#% Minion Attack and Cast Speed" (affixes 200000020 + 200000425): groups 1405010 / 1405110 /
 *   1405210 (STR / DEX / INT, type codes 50 / 51 / 52) hold T0–T7 and T0+ with craft weight 0 and drop weight 0 on every row, the
 *   same description strings and values as 1405011 / 1405111 / 1405211, whose T1–T7 craft (T0 / T0+ by Affix Upgrade). Nothing rolls
 *   the first group: it is a duplicate of the second.
 * - Chest "+#% Life Regain and Energy Shield Regain" (affix 200000174): 1409038 / 1409039 / 1409044 (STR / DEX / INT Chest, 60 / 61 /
 *   62), T0–T3 and T0+ at weight 0 everywhere, duplicates of 1409035 / 1409036 / 1409037.
 * - DEX Chest Ultimate "+#% chance to avoid Elemental Ailments" (affix 579241344): one game family, group 1406114, numbered in two
 *   blocks (T0–T2 as 140601400–02, T0+ as 140611480); reference data split its T0+ into its own entry, suffix-1406114. Its T0+ joins
 *   suffix-1406014 (game row 140611480, `duplicateCraftRows`).
 * Not merged: Ring's Ultimate "+#% additional damage against Frozen enemies" (suffix-1402111, group 1402111: T0–T2 and T0+, every row
 * weight 0 in both pools) has no twin on Ring. It is retired as a craft affix (RETIRED_CRAFT_FAMILIES below).
 * Saved items holding a duplicate id read as its twin with the same tier and line (src/changed-item-migrations.js); the importers'
 * craftFamilyTier maps them too (src/game-log-import.js). The generated catalog is not changed (the chunk 11 audit reads it raw).
 */
export const CRAFT_FAMILY_DUPLICATES = Object.freeze({
  "STR Boots": Object.freeze({ "suffix-1405010": "suffix-1405011" }),
  "DEX Boots": Object.freeze({ "suffix-1405110": "suffix-1405111" }),
  "INT Boots": Object.freeze({ "suffix-1405210": "suffix-1405211" }),
  "STR Chest Armor": Object.freeze({ "suffix-1409038": "suffix-1409035" }),
  "DEX Chest Armor": Object.freeze({ "suffix-1409039": "suffix-1409036", "suffix-1406114": "suffix-1406014" }),
  "INT Chest Armor": Object.freeze({ "suffix-1409044": "suffix-1409037" })
});

/**
 * Retired craft families (user report 2026-12-21: "the additional damage against frozen was removed as an affix"): Ring's Ultimate
 * "+#% additional damage against Frozen enemies" (suffix-1402111). Its game rows (config_modifier group 1402111, T0–T2 and T0+) all have
 * weight 0 in the craft pool and the drop pool, so nothing rolls it (tests/craft-duplicate-families.test.js re-reads them). The crafters
 * and the crafting cost no longer offer it; a saved or imported item that carries it still reads it (craftAffixCatalog keeps the family,
 * with its stored tier and line; the calculation reads the line as before). The same line on Vorax Ultimate, Divinity Slates and belt
 * blends is another catalog and stays.
 */
export const RETIRED_CRAFT_FAMILIES = Object.freeze({ Ring: Object.freeze(["suffix-1402111"]) });
/** Whether family `id` of item type `type` is retired (still read on saved items, never offered). */
export const isRetiredCraftFamily = (type, id) => Boolean(RETIRED_CRAFT_FAMILIES[type]?.includes(id));
/** The catalog without the retired families. */
export function withoutRetiredCraftFamilies(catalog, retired = RETIRED_CRAFT_FAMILIES) {
  return Object.fromEntries(Object.entries(catalog).map(([type, sides]) => [type, retired[type] ? Object.fromEntries(Object.entries(sides).map(([side, families]) => [side, families.filter((family) => !retired[type].includes(family.id))])) : sides]));
}

/** The family a saved or logged family id reads as on item type `type` (its twin for a duplicate, else itself). */
export const canonicalCraftFamilyId = (type, id) => CRAFT_FAMILY_DUPLICATES[type]?.[id] || id;

const tierRank = (tier) => (String(tier) === "0+" ? -1 : Number(tier));

/**
 * The catalog with each duplicate dropped and any tier its twin lacks moved onto the twin (tagged `gameId`, the duplicate's game row),
 * best tier first. A twin missing from its list leaves the duplicate in place.
 */
export function mergeDuplicateCraftFamilies(catalog = craftAffixesSs13, duplicates = CRAFT_FAMILY_DUPLICATES) {
  return Object.fromEntries(Object.entries(catalog).map(([type, sides]) => {
    const map = duplicates[type];
    if (!map) return [type, sides];
    return [type, Object.fromEntries(Object.entries(sides).map(([side, families]) => {
      const byId = new Map(families.map((family) => [family.id, family]));
      const extra = new Map();
      for (const [duplicate, twin] of Object.entries(map)) {
        const from = byId.get(duplicate), to = byId.get(twin);
        if (!from || !to) continue;
        const own = new Set(to.tiers.map((tier) => String(tier.tier)));
        const added = from.tiers.filter((tier) => !own.has(String(tier.tier))).map((tier) => ({ ...tier, gameId: `${duplicate.split("-")[1]}${String(tier.tier) === "0+" ? "80" : String(tier.tier).padStart(2, "0")}` }));
        extra.set(twin, [...(extra.get(twin) || []), ...added]);
        extra.set(duplicate, null);
      }
      if (!extra.size) return [side, families];
      const out = families.filter((family) => extra.get(family.id) !== null).map((family) => {
        const added = extra.get(family.id);
        return added?.length ? { ...family, tiers: [...family.tiers, ...added].sort((a, b) => tierRank(a.tier) - tierRank(b.tier)) } : family;
      });
      return [side, out];
    }))];
  }));
}

/** Craft rows a merge moved off their own family's id block: row id → [twin family id, tier] (the T0+ of avoid Elemental Ailments). */
export const duplicateCraftRows = Object.freeze({ "140611480": Object.freeze(["suffix-1406014", "0+"]) });

const mergedCraftCatalog = mergeDuplicateCraftFamilies();
/** The craft catalog without the duplicate families, the retired ones and drop tiers: what the crafting cost reads. */
export const craftAffixCatalogCraftable = withoutRetiredCraftFamilies(mergedCraftCatalog);

/** A family with its drop-only tiers of item type `type` after its own (the same object when it has none). */
export function withDropTiers(family, type, dropTiers = craftDropTiersSs14) {
  const extra = family && dropTiers?.[type]?.[family.id];
  if (!extra?.length) return family;
  const own = new Set(family.tiers.map((tier) => String(tier.tier)));
  const added = extra.filter((tier) => !own.has(String(tier.tier)));
  return added.length ? { ...family, tiers: [...family.tiers, ...added] } : family;
}

/** The catalog with every family's drop tiers merged in (item type → { prefix, suffix } → families). */
export function mergeCraftDropTiers(catalog = craftAffixCatalogCraftable, dropTiers = craftDropTiersSs14) {
  return Object.fromEntries(Object.entries(catalog).map(([type, sides]) => [type, Object.fromEntries(Object.entries(sides).map(([side, families]) => [side, families.map((family) => withDropTiers(family, type, dropTiers))]))]));
}

/** Every family with its drop tiers, the retired ones included (saved and imported items read them; the pickers leave them out). */
export const craftAffixCatalog = mergeCraftDropTiers(mergedCraftCatalog);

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
