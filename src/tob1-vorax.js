// Vorax affix families between the planner's Vorax tables (src/data/gear/vorax-crafting-ss13.generated.js: "vorax-digits-prefix-30")
// and the game's family numbers the Torch of Building format writes (2511821: family × 100 + tier is the game's config_modifier row id,
// T0+ 80, as for crafted gear). The numbers come from src/data/gear/vorax-game-families-ss14.generated.js
// (scripts/build-vorax-game-families.mjs: the chunk 11 gear audit's pairing of every planner tier with its live category-41 row), all 799
// planner families. A base draws its families from several game codes (Hands' "You can cast 1 additional Curses" is 2513411), so no one
// code per base holds them all. The shape of the format's Vorax craft block was read from a code the user made in Torch of Building
// (data only). The `idMap` parameters are kept for the callers and not read.
import { voraxCraftingSs13 } from "./data/gear/vorax-crafting-ss13.generated.js";
import { voraxGameFamiliesSs14, voraxGameFamilyAliasesSs14 } from "./data/gear/vorax-game-families-ss14.generated.js";

const tierNumber = (tier) => (tier === "0+" ? 80 : Number(tier));
const tierOf = (number) => (number === 80 ? "0+" : String(number));
const cache = new Map();

/** For one Vorax base: { toGame: Map(planner family id → game family number), fromGame: Map(game family number → [planner families]) }, or null.
 * One game family can be several planner families split by tier (Hands' "You can cast 1 additional Curses": T0+ / T0, T1, T2). */
export function voraxFamilyMap(baseName, _idMap = null) {
  if (cache.has(baseName)) return cache.get(baseName);
  const numbers = voraxGameFamiliesSs14[baseName];
  const groups = voraxCraftingSs13.affixes[baseName] || {};
  const families = [...(groups.prefix || []), ...(groups.suffix || [])];
  let result = null;
  if (numbers) {
    const toGame = new Map(Object.entries(numbers));
    const fromGame = new Map();
    const put = (number, family) => fromGame.set(number, [...(fromGame.get(number) || []), family]);
    for (const family of families) if (toGame.has(family.id)) put(toGame.get(family.id), family);
    for (const [number, id] of Object.entries(voraxGameFamilyAliasesSs14[baseName] || {})) { const family = families.find((entry) => entry.id === id); if (family) put(Number(number), family); }
    result = { toGame, fromGame };
  }
  cache.set(baseName, result);
  return result;
}

/** The format's { family, tier } for a planner Vorax family and tier (T0+ as "80", the row number, as a crafted affix writes it), or null. */
export function voraxGameFamily(baseName, familyId, tier, idMap = null) {
  const number = voraxFamilyMap(baseName, idMap)?.toGame.get(familyId);
  return number ? { family: number, tier: String(tierNumber(String(tier))) } : null;
}

/** The planner family and tier entry for a game family number and tier string, or null. */
export function voraxPlannerFamily(baseName, familyNumber, tier, idMap = null) {
  const wanted = tierOf(tierNumber(String(tier)));
  for (const family of voraxFamilyMap(baseName, idMap)?.fromGame.get(Number(familyNumber)) || []) {
    const entry = family.tiers.find((candidate) => candidate.tier === wanted);
    if (entry) return { family, entry };
  }
  return null;
}
