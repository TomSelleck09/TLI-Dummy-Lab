// The Boss dummy counts as BOSS_ENEMY_COUNT (5) enemies for the records whose node 700 (count of enemies, "for each enemy within N m")
// or count gate ("when there are at least N enemies within M m", gate 4 `count`) carries `calcCountByRarity` (the game's Enemy Count text:
// "each Boss counts as 5 monsters"). Ten records carry it in the extraction: the revived Affliction Effect family 1393437, Nether Grasp:
// Devour 10990381, Double Thrusts: Restless 164098032, Precise: Domain Expansion's buff affixes 263618880 / 495834240 / 687124224, Blazing
// Scorch 357258688, Reckless Aggression 370519520, Thunder Core: Electric Field 455061504, Spectral Slash: Legion 506057920
// (research/support-revived-review-2026-11-13.md §3 G1). Per-enemy records without the flag (14773965, 137974192) count the dummy as 1.
import { AFFIX_RECIPES } from "./data/game/affix-recipes.generated.js";
import { BOSS_ENEMY_COUNT } from "./dummy-target.js";

export { BOSS_ENEMY_COUNT };

// The enemies the area of a Warcry of yours or of Fixate finds (2026-12-30; research/open-questions-client-2026-12-30.md §5, client, proven):
// the area's event counts a Rare as 2, a Boss as 5 and any other as 1, holds the sum between the Split's floor and limit, and the buff's value is
// multiplied by it, one term. The dummy is a Boss there. `near` false: no enemy in range (the town, a cast made before the fight): the floor.
export const affectedEnemies = ({ floor = 0, limit = Infinity, near = true } = {}) => Math.min(limit, Math.max(floor, near ? BOSS_ENEMY_COUNT : 0));
/** The count as a buff's source writes it: "× 5 enemies affected (1 in town)". */
export const enemyCountText = (count, town) => `${count} ${count === 1 ? "enemy" : "enemies"} affected (${town} in town)`;
const COUNTED = /× (\d+(?:\.\d+)?) enem(?:y|ies) affected \((\d+(?:\.\d+)?) in town\)/;
/** A ledger entry's value with no enemy near: that of such a buff at its floor, any other's own. */
export function townValueOf(entry) {
  const match = String(entry?.source ?? "").match(COUNTED);
  return match && Number(match[1]) > 0 ? entry.value * Number(match[2]) / Number(match[1]) : entry?.value;
}

const flagged = new Map();
/** True when the game record counts a Boss as BOSS_ENEMY_COUNT enemies (`calcCountByRarity` on one of its nodes). */
export function recordCountsBossAsFive(id) {
  const key = String(id);
  if (!flagged.has(key)) flagged.set(key, JSON.stringify(AFFIX_RECIPES[key] ?? null).includes("\"calcCountByRarity\":true"));
  return flagged.get(key);
}

let templates = null;
const NUMBER = "[+-]?\\d+(?:\\.\\d+)?";
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The flagged records' text templates as patterns ($P1$ / $+P1$ a number with an optional sign), for lines read by wording. */
function flaggedTemplates() {
  if (templates) return templates;
  templates = [];
  for (const [id, recipe] of Object.entries(AFFIX_RECIPES)) {
    if (!recipe?.t || !recordCountsBossAsFive(id)) continue;
    const parts = String(recipe.t).split(/\$\+?P\d\$/);
    const body = parts.map((part) => escape(part.replace(/\s+/g, " ")).replace(/ /g, "\\s*")).join(NUMBER);
    templates.push({ id: Number(id), pattern: new RegExp(`^\\s*${body}\\s*$`, "i") });
  }
  return templates;
}

/** The flagged record a line's wording renders (its numbers filled in), or null. */
export function bossCountedRecordFor(text) {
  const clean = String(text ?? "").replace(/[−–]/g, "-").replace(/\s+/g, " ").trim();
  return flaggedTemplates().find((item) => item.pattern.test(clean))?.id ?? null;
}
