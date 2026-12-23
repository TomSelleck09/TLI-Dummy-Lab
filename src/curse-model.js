import { curseGameValue } from "./curse-effects.js";
import { skillBuffValue } from "./game-skill-data.js";

// Scorch and Entangled Pain at the setup's level. Game mode (default; research/recipe-interpreter-step1-2026-10-25.md §17): the curse's
// debuff record (config_char_buff 16080 Scorch "+X% additional Fire Damage taken" / 16110 Entangled Pain "+X% additional Damage Over
// Time taken", both {1: 20, 21: 40, 41: 50}), which reproduces the captured in-game values exactly (Scorch Lv31 45%, Entangled Pain
// Lv26 42.5%). (Scorch's chance for the cursed unit to be Ignited, 504868 [10], is curseAilmentChances below.) TLI_BUFF_PATH=text: the captured level
// endpoints (Lv.20 database value, linear to the captured level).
// Curse Effect: both debuffs write p0 × GetEffectScale (200000312, 101010425, 504868), as the other curses do, so a curse on the bar reads
// its level value × (1 + Curse Effect). Pass the build's total as `curseEffectPercent`. With no such setup the fallback stands unscaled.
const GAME_KEYS = { cursedEnemyAdditionalFireDamageTakenPercent: "Scorch", cursedEnemyAdditionalDamageOverTimeTakenPercent: "Entangled Pain" };
export function curseEffects(setups = [], curseEffectPercent = 0) {
  const scale = 1 + curseEffectPercent / 100;
  const atLevel = (setup, name, key, fallback) => {
    const game = GAME_KEYS[key] === name ? curseGameValue(name, setup.effectiveLevel ?? setup.baseLevel + setup.addedLevels) : null;
    if (game != null) return game;
    const at20 = setup.databaseLevel20?.[key];
    const captured = setup.observed?.[key];
    const level = setup.effectiveLevel ?? setup.baseLevel + setup.addedLevels;
    const capturedLevel = setup.baseLevel + setup.addedLevels;
    if (!Number.isFinite(at20)) return captured ?? fallback;
    if (!Number.isFinite(captured) || level <= 20 || !(capturedLevel > 20)) return at20;
    return at20 + (captured - at20) * (level - 20) / (capturedLevel - 20);
  };
  const effect = (name, key, fallback) => {
    const setup = setups.find(item => item.name === name);
    return setup ? atLevel(setup, name, key, fallback) * scale : fallback;
  };
  return {
    scorchDamagePercent: effect("Scorch", "cursedEnemyAdditionalFireDamageTakenPercent", 45),
    entangledPainDamagePercent: effect("Entangled Pain", "cursedEnemyAdditionalDamageOverTimeTakenPercent", 42.5)
  };
}

// The second effect of three curses (buff effects census item 13, 2026-12-13): node 108 writes a "chance to be …" field on the cursed unit, [10] at every
// level × GetEffectScale, untagged: Scorch 504868 field 2006810 (Ignited), Vulnerability 476333 field 2006840 (Traumatized), Corruption 297281 field
// 2006850 (Wilted). The client's chance routine (0x141daa080) sums the attacker's chance fields and the target's, then rolls once (read for Ignite:
// research/ailment-reap-trace-2026-10-06.md; the same routine with the ailment's own fields, inferred for Trauma and Wilt). The reference texts ("when
// you are hit by a Cursed enemy") read as a chance on you; the record writes it on the cursed unit, so the record stands. It is the enemy's field, not
// your chance: "for every +X% chance" lines, Fiery Fantasy and the character panel do not see it.
export const CURSE_AILMENT_CHANCE = Object.freeze({
  Scorch: Object.freeze({ ailment: "ignite", affix: 504868, field: 2006810 }),
  Vulnerability: Object.freeze({ ailment: "trauma", affix: 476333, field: 2006840 }),
  Corruption: Object.freeze({ ailment: "wilt", affix: 297281, field: 2006850 })
});
/**
 * @param {object} p { names: the curses on the dummy, effectPercent: Curse Effect, preparedFactor: a prepared cast's factor on a board curse (a number, or name → number), boardNames,
 *   terrain: Map name → { share, schedule } of a board curse up part of the time }
 * @returns {{ ignite?: object, trauma?: object, wilt?: object }} each { curse, percent, share, schedule? } for cursedChanceRoll
 */
export function curseAilmentChances({ names = [], effectPercent = 0, preparedFactor = 1, boardNames = new Set(), terrain = new Map() } = {}) {
  const out = {};
  for (const name of new Set(names)) {
    const spec = CURSE_AILMENT_CHANCE[name];
    if (!spec) continue;
    const percent = (skillBuffValue(name, spec.affix) ?? 10) * (1 + effectPercent / 100) * (boardNames.has(name) ? (typeof preparedFactor === "function" ? preparedFactor(name) : preparedFactor) : 1);
    const part = terrain.get(name) || null;
    out[spec.ailment] = { curse: name, percent, share: part ? part.share : 1, ...(part?.schedule ? { schedule: part.schedule } : {}) };
  }
  return out;
}
