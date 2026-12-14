// Debuffs a skill's ground area holds on the dummy standing in it, which every source reads (buff effects census item 16, 2026-12-13): the record writes
// "damage taken" on the enemy with no tag, so it belongs to the dummy, not to the skill that laid the area. Records (game data 2026-10-31):
// - Nether Grasp: Extermination (Noble): label 3100581 makes Nether Grasp's Splits 606837 / 699508 lay a 6 s area in the centre of the Nether Terra (struct
//   984206, a constant 6 s, checked every 0.1 s) holding buff 11782: affix 279946304 [20], attr 5720 mod 4, untagged: +20% additional damage taken.
// - Frost Terra: Winter's Bite (Noble): label 3100212 makes the Frost Terra's area (6 s × Skill Effect Duration) hold buff 10203: affix 465133 [13], attr 5121
//   mod 4, untagged: +13% additional Cold Damage taken × GetEffectScale, which the cast's Terra Charges raise (118137152; src/terra-supports.js).
// Your skills, the beam, ailments, damage over time, Reaps and your Minions read it; the follower's own damage reads no damage-taken line in this planner
// (src/follower-model.js followerDamageSources: resistance alone), so it does not read this one either, though the record would reach it.
// The debuff is up while an area stands: its life of every recast, from the first area on (the dummy starts clean). Best case: the dummy stands in the
// centre. The planner reads the recast and the first cast from its measuring pass (facts.areaDebuffs) and puts one line on the dummy.
// Pure module.
const round = (value, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;
export const EXTERMINATION_RECORD = 2809405;
export const EXTERMINATION_AREA_SECONDS = 6;

/** The share of the time one area's debuff is on the dummy and its level over time: an area of `lifeSeconds` every `intervalSeconds` from `firstSeconds` on. */
export function areaDebuffHold({ lifeSeconds, intervalSeconds, firstSeconds = 0 }) {
  const first = Math.max(0, Number(firstSeconds) || 0);
  if (!(intervalSeconds > lifeSeconds * (1 + 1e-9))) return { share: 1, schedule: { kind: "steps", points: first > 0 ? [[0, 0], [first, 1]] : [[0, 1]], sustained: 1 } };
  return { share: lifeSeconds / intervalSeconds, schedule: { kind: "periodic", durationSeconds: lifeSeconds, periodSeconds: intervalSeconds, startSeconds: first } };
}

/**
 * The dummy's area debuffs from the measured casts.
 * @param {object[]} facts { setupKey, name, support, percent, type (null: all damage), lifeSeconds, intervalSeconds, firstSeconds }
 * @returns {object[]} { line (a modifier line at the steady share), timed (a timed effect for the windows and the recount), share }
 */
export function areaDebuffLines(facts = []) {
  return (facts || []).filter((item) => item && item.percent > 0 && item.intervalSeconds > 0).map((item) => {
    const { share, schedule } = areaDebuffHold(item);
    const source = `${item.name}: ${item.support} (on the dummy in its area, ${round(Math.min(item.lifeSeconds, item.intervalSeconds))} s of every ${round(item.intervalSeconds)} s)`;
    const what = item.type ? `${item.type} Damage taken` : "damage taken";
    return { share, source,
      line: { text: `+${round(item.percent * share, 8)}% additional ${what}`, source, origin: "derived", multiplier: 1, ...(item.type ? {} : { allDamageTaken: true, takenCondition: `the dummy in ${item.name}'s area (${item.support})` }) },
      timed: { id: `areaDebuff:${item.setupKey}:${item.support}`, label: source, source, text: `+${round(item.percent)}% additional ${what}`, target: "enemy", toggle: false, enabled: true, active: true, provisional: true, parts: [{ type: item.type || null, reach: "all", percent: item.percent, schedule }] } };
  });
}
