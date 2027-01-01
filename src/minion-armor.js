// Minion Armor (F4 of research/build-15t-rock-magus-audit-2026-12-21.md, 2026-12-22), read by Summon Rock Magus: Stone Refinement's "+1% additional
// damage … for every N Armor they have" (record 273384800: node 114 from the Minion's own final Armor, 40011 fromMod 5, into 57191 mod 4, linear,
// capped at p2). No other Minion damage line reads the Minion's Armor.
//
// Sourced:
// - Base Armor: config_minion_attr (gamedata-2026-10-31, the tenth value of a level row) holds one curve for every summon NPC, Spirit Magi and
//   Synthetic Troops alike, by the summon's level, 85,714 from Lv.30 on (it does not freeze at Lv.20 as Base Damage does). In game: the 10 T and 5 T
//   Iris panels and the 15 T Rock Magus panel (before its share) read 85,714.
// - "X% of the bonus and additional bonus to the Summoner's Armor is also applied to Minions summoned by the supported skill" (record 353892640: two
//   node 126 writes from your attr 4001 at mod 3 and mod 4, × p0 ÷ 100, into the Minion's own mod 3 and mod 4): your increased Armor percent and
//   your combined additional factor, at the share. The 15 T panel's Minion Armor 139,714 = 85,714 × 1.63 (your +63% Armor Bonus) is that line.
// The records hold no other Minion Armor line.
export const MINION_ARMOR_BY_LEVEL = Object.freeze([
  18750, 19533, 20339, 21170, 22028, 22913, 23827, 24771, 25746, 26755,
  27799, 28880, 30000, 31161, 32365, 33615, 34914, 36264, 37668, 39130,
  43649, 48768, 54617, 61364, 69231, 72152, 75244, 78523, 82007, 85714
]);
const round = (value) => Math.round(value * 100) / 100;

/** What your Minions' Armor takes as your allies: the Auras' (`aura`, { flat, additionalFactor }) and the follower's Fortify Line (record 2786517: attr
 * 40011 on its allies for 3 s a use), at the share of the time each is up (`buffs`, followerArmorBuffs). Null without either. */
export function minionAllyArmor(aura = null, buffs = []) {
  const flat = buffs.reduce((sum, buff) => sum + buff.armor * buff.uptime, 0);
  return !flat ? aura : { ...(aura || {}), flat: (Number(aura?.flat) || 0) + flat, additionalFactor: Number(aura?.additionalFactor) || 1, sources: [...(aura?.sources || []), ...buffs.map((buff) => buff.source)] };
}

/** A Minion's Armor from its summon's level. */
export const minionBaseArmor = (level) => MINION_ARMOR_BY_LEVEL[Math.min(MINION_ARMOR_BY_LEVEL.length, Math.max(1, Math.floor(level || 20))) - 1];

/**
 * One Minion's final Armor: (base + an ally Aura's flat Armor) × (1 + share × your increased Armor) × (1 + share × your additional Armor bonus) × the
 * Aura's additional factor.
 * @param {{ level: number, sharePercent?: number, summoner?: { increasedPercent: number, additionalFactor: number }|null,
 *   ally?: { flat: number, additionalFactor: number, sources: string[] }|null }} input
 */
export function minionArmor({ level = 20, sharePercent = 0, summoner = null, ally = null } = {}) {
  const base = minionBaseArmor(level), share = Math.max(0, Number(sharePercent) || 0) / 100;
  const increased = share * (Number(summoner?.increasedPercent) || 0), additional = 1 + share * ((Number(summoner?.additionalFactor) || 1) - 1);
  const flat = Number(ally?.flat) || 0, allyFactor = Number(ally?.additionalFactor) || 1;
  const value = (base + flat) * Math.max(0, 1 + increased / 100) * Math.max(0, additional) * allyFactor;
  const four = (number) => Math.round(number * 10000) / 10000;
  return { value, base, text: `${flat ? `(${base} (Lv.${Math.max(1, Math.floor(level || 20))}) + ${round(flat)})` : `${base} (Lv.${Math.max(1, Math.floor(level || 20))})`}${increased ? ` × (1 + ${round(increased)}% of your Armor bonus)` : ""}${additional !== 1 ? ` × ${four(additional)} of your additional Armor` : ""}${allyFactor !== 1 ? ` × ${four(allyFactor)}` : ""}${ally ? ` (${ally.sources.join(", ")} on the Minion)` : ""} = ${round(value)}` };
}
