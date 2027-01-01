import { normalizePercentageText } from "./percentage-text.js";
import { MAX_RESISTANCE_DEFAULT_PERCENT } from "./game-attribute-defaults.js";

// Sun's Embrace: "Additionally increases Ignited enemies' Fire Resistance by X%" (affix 11868477; research/residual-batch-2026-10-12.md
// run 18, R-SUNS). Game data: an enemy-side row (node 111 → targets 8, then node 101) writes attr 5101 (target Fire Resistance)
// with mod 4, the "additional" operation, gated on the enemy's own state 4000130 (Ignited). Scorch buff 131 carries 4000130 too
// (config_char_buff), so the line holds under Fire's Allure.
//
// The order (SS14 client 0x141fc1950 for hits, 0x141fc2bf0 for damage over time; proven, research/reap-size-2026-12-31.md):
// - Fire Resistance (attr 5101) and Elemental Resistance (5741) are worked out apart, each as (Σ flat) × (1 + Σ increased) × Π(1 + additional)
//   (manual 1000000320), then added. This line is the only multiplier on an enemy's 5101, and it never touches 5741.
// - On 5101, so multiplied: Scorch's −20 (167394032), Fire's Allure's −10 a stack (6775109), "−X% All Resistance when the enemy has max
//   Affliction" (371197), the follower's Synergy Shift (3385901).
// - On 5741, so added afterwards: the training dummy's own 30% (its level buff 55303, record 560655), the follower's Ill Will (101010096) and
//   Weakened Elements (1033360277). Until 2026-12-31 the dummy's 30% was read inside the multiplied sum.
// - Map monsters and bosses hold their 30% on 5101 (their level row), so there it is multiplied too: `innate` "typed" (`monster` in the result; the
//   kill times read it, src/kill-time.js).
// - The sum is capped at the Max Resistance (manual 1000010424; 5127, default 60), then Resistance Penetration is subtracted, never multiplied.
//   No lower limit (research/scorch-salt-client-trace-2026-12-22.md §4). Hits and damage over time alike; a Reap settles the finished DoT.
// Likely, not read: that the dummy takes its scene's level row (no resistance) beside the buff; the 30% measured in game says so.

export const IGNITED_FIRE_RESISTANCE_LINE = /^Additionally increases Ignited enemies' Fire Resistance by (\d+(?:\.\d+)?) ?%$/i;

// Readings of the line, for comparing against the dummy references (research/residual-batch-2026-10-12.md run 18):
// - afterReductions: the client's order above, (Scorch + Allure + max-Affliction) × multiplier + the dummy's own 30%, then the cap;
// - typedInnate: the reading until 2026-12-31 and a map monster's, the dummy's own 30% multiplied with the reductions;
// - beforeReductions: only the dummy's base is multiplied, the reductions follow (base × m + Σ flat);
// - nonNegative: as afterReductions, but a resistance at or below 0 is left as is (the line only raises resistance);
// - hitsOnly: as afterReductions on hits; Ignite and its Reaps keep the unmultiplied resistance;
// - floor: as afterReductions, but the multiplied resistance does not go below a floor (no floor is sourced; comparison only);
// - off: the line is recognized but not applied.
export const IGNITED_FIRE_RESISTANCE_READINGS = Object.freeze(["afterReductions", "typedInnate", "beforeReductions", "nonNegative", "hitsOnly", "floor", "off"]);
export const DUMMY_MAX_FIRE_RESISTANCE_PERCENT = MAX_RESISTANCE_DEFAULT_PERCENT;

let activeReading = "afterReductions";
let activeFloorPercent = -Infinity;
/** The reading the planner applies (see IGNITED_FIRE_RESISTANCE_READINGS). */
export function ignitedFireResistanceReading() { return activeReading; }
/** Selects the reading (tests and comparison scripts); returns the previous one. */
export function setIgnitedFireResistanceReading(reading, { floorPercent = -Infinity } = {}) {
  if (!IGNITED_FIRE_RESISTANCE_READINGS.includes(reading)) throw new RangeError(`Unknown Ignited Fire Resistance reading: ${reading}`);
  const previous = activeReading;
  activeReading = reading;
  activeFloorPercent = floorPercent;
  return previous;
}

/** The build's carried "Additionally increases Ignited enemies' Fire Resistance by X%" lines. */
export function ignitedFireResistanceLines(modifierTexts = []) {
  const lines = [];
  for (const line of modifierTexts) {
    if (line.origin === "derived") continue;
    const match = normalizePercentageText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(IGNITED_FIRE_RESISTANCE_LINE);
    if (match) lines.push({ source: line.source, text: line.text, value: Number(match[1]) * (line.multiplier ?? 1) });
  }
  return lines;
}

/**
 * What a map monster meets in place of the dummy's resistance (src/monster-resistance.js): its hit and damage over time resistance, and the change of
 * both targets' at max Affliction (`reduction`: "−X% All Resistance when the enemy has max Affliction").
 */
export function monsterFireReading(reading, reduction = 0) {
  const { monster } = reading, change = (target) => ({ hit: target.hitFlatChange(reduction), dot: target.dotFlatChange(reduction) });
  return { hitPercent: monster.hitPercent, dotPercent: monster.dotPercent, ...(reduction ? { atMaxAffliction: { monster: change(monster), dummy: change(reading) } } : {}) };
}

/** The order in words for the damage path, from planner.ignitedFireResistance; "" where the line is not in force. */
export function ignitedFireResistanceText(reading, format = String) {
  if (!reading?.applies || reading.reading !== "afterReductions") return "";
  const own = `the dummy's own ${format(reading.basePercent)}% (Elemental Resistance)`, name = reading.source || "The item line";
  if (!reading.typedPercent) return `${name} multiplies Fire Resistance reductions only, never ${own}; ${reading.changes ? "the one here comes at max Affliction" : "there are none here, so it changes nothing"}`;
  return `${name} multiplies the reductions: ${format(reading.typedPercent)}% × ${format(reading.multiplier)} = ${format(reading.typedPercent * reading.multiplier)}%; ${own} is added after that, and penetration comes last`;
}

/**
 * The dummy's Fire Resistance while it is Ignited, before penetration.
 * @param {object} p
 * @param {object[]} p.modifierTexts the build's lines
 * @param {boolean} p.ignited the build keeps the dummy Ignited (Ignite or Scorch)
 * @param {number} p.basePercent the target's own resistance (30)
 * @param {"elemental"|"typed"} [p.innate] where that own resistance sits: Elemental Resistance (the training dummy), never multiplied, or Fire
 *   Resistance (map monsters and bosses), multiplied with the rest
 * @param {number} p.reductionPercent flat reductions held while Ignited (Scorch −20, Fire's Allure −10 per stack), as a positive number
 * @param {number} [p.penetrationRead] further flat reductions of its Fire Resistance (a Spell hit's "-15% Fire … Resistance for the target") that the
 *   planner already holds as an equal penetration: only what the line adds to them is taken here
 * @param {boolean|number} p.fixed "Fire Resistance … is fixed at 0" (Fueling: true) or at a value (Ice to Blaze while Frostbitten,
 *   hero trait audit B2): the line has nothing to scale
 * @param {string} [p.reading] defaults to the active reading
 * @param {{ percent: number, uptime: number }|null} [p.elementalRaise] Elemental Resistance (5741) on the dummy for `uptime` of the time (the
 *   follower's Ill Will, src/follower-model.js): added to the Fire stat after Sun's Embrace's multiplier and capped at `maxPercent` (the Fire
 *   target trace adds 5741 to 5101; manual 1000010424 caps, then penetration), time-averaged; none on a fixed Fire Resistance (record
 *   556657600 sets 5101 to the fixed value − 5741, so the total stays fixed)
 * @param {number} [p.elementalExtra] a time-averaged Elemental Resistance (5741) change on the dummy held beside the raise (the follower's
 *   Weakened Elements, record 1033360277: −5 × its uptime), in the same 5741 sum before the cap; none on a fixed Fire Resistance
 * @returns {{ lines, multiplier, reading, applies, typedPercent, unmultipliedPercent, hitPercent, dotPercent, capped, maxPercent, dotFlatChange, elementalRaise, transformsFlat, withoutRaise, monster }}
 *   typedPercent: the flat 5101 sum the line multiplies (0: it changes nothing); monster: the same reading for a target whose own
 *   resistance is typed, where the line applies.
 *   dotFlatChange(r): the change of the DoT resistance when one more flat 5101 write r (e.g. −8 at max Affliction) holds; hitFlatChange(r) the hits'.
 */
export function ignitedFireResistance({ modifierTexts = [], ignited = false, ignitedShare = 1, basePercent = 30, innate = "elemental", reductionPercent = 0, penetrationRead = 0, fixed = false, reading = activeReading, maxPercent = DUMMY_MAX_FIRE_RESISTANCE_PERCENT, floorPercent = activeFloorPercent, elementalRaise = null, elementalExtra = 0 } = {}) {
  const lines = ignitedFireResistanceLines(modifierTexts);
  // (`ignitedShare`: Ignited part of the time, by the follower or your Minions alone; the multiplied part at that share, exact below the cap.)
  const whole = lines.reduce((factor, line) => factor * (1 + line.value / 100), 1), multiplier = ignitedShare < 1 ? 1 + (whole - 1) * Math.max(0, ignitedShare) : whole;
  const fixedValue = fixed === true ? 0 : Number.isFinite(fixed) ? fixed : null;
  const flat = fixedValue != null ? fixedValue : basePercent - reductionPercent;
  const applies = lines.length > 0 && ignited && fixedValue == null && reading !== "off" && multiplier !== 1;
  // The part of the target's own resistance the line never multiplies.
  const unscaled = innate === "typed" || reading === "typedInnate" ? 0 : basePercent;
  // The resistance (before penetration) for a flat sum x (the target's own included), under the reading; `dot` false = hits. Not capped here: what
  // else the dummy holds on 5741 (Ill Will, Weakened Elements) joins it first and the cap applies to the total.
  const multiplied = applies && reading !== "beforeReductions";
  const at = (x, dot) => {
    if (!applies || (dot && reading === "hitsOnly")) return x;
    if (reading === "beforeReductions") return Math.min(basePercent * multiplier, maxPercent) + (x - basePercent);
    if (reading === "nonNegative" && !(x - unscaled > 0)) return x;
    const value = (x - unscaled) * multiplier + unscaled - penetrationRead * (multiplier - 1);
    return reading === "floor" ? Math.max(floorPercent, value) : value;
  };
  const capped = (value, dot) => multiplied && !(dot && reading === "hitsOnly") ? Math.min(value, maxPercent) : value;
  // Elemental Resistance on top (Ill Will), up to the cap; a stat already above it is left as it is.
  const raise = elementalRaise && elementalRaise.percent > 0 && elementalRaise.uptime > 0 && fixedValue == null ? { percent: elementalRaise.percent, uptime: Math.min(1, elementalRaise.uptime) } : null;
  // A held 5741 change (Weakened Elements) joins the sum: min(x + extra, max(x, cap)), a stat already above the cap kept as the raise keeps it.
  const extra = fixedValue == null ? Number(elementalExtra) || 0 : 0;
  const withExtra = (value) => extra ? Math.min(value + extra, Math.max(value, maxPercent)) : value;
  const raised = (input) => { const value = withExtra(input); return raise ? raise.uptime * Math.max(value, Math.min(value + raise.percent, maxPercent)) + (1 - raise.uptime) * value : value; };
  const monster = applies && unscaled ? ignitedFireResistance({ modifierTexts, ignited, ignitedShare, basePercent, innate: "typed", reductionPercent, penetrationRead, fixed, reading, maxPercent, floorPercent, elementalRaise, elementalExtra }) : null;
  return {
    lines, multiplier, reading, applies, ignited, basePercent, reductionPercent, maxPercent, typedPercent: fixedValue != null ? 0 : flat - unscaled - penetrationRead,
    unmultipliedPercent: flat, hitPercent: capped(raised(at(flat, false)), false), dotPercent: capped(raised(at(flat, true)), true),
    capped: applies && reading !== "beforeReductions" && at(flat, false) > maxPercent,
    dotFlatChange: (change) => capped(raised(at(flat + change, true)), true) - capped(raised(at(flat, true)), true),
    hitFlatChange: (change) => capped(raised(at(flat + change, false)), false) - capped(raised(at(flat, false)), false),
    // Whether a flat change (the max-Affliction reduction) reaches the resistance through dotFlatChange rather than as it is.
    transformsFlat: applies || Boolean(raise) || Boolean(extra), elementalRaise: raise,
    ...(extra ? { elementalExtra: extra } : {}),
    withoutRaise: { hitPercent: capped(withExtra(at(flat, false)), false), dotPercent: capped(withExtra(at(flat, true)), true) },
    ...(monster ? { monster } : {})
  };
}
