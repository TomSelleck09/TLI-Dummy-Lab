// What choosing one option of a "can't both hold" choice turns off (Config tab; user request 2026-12-21; display only): the lines, Blessings and
// support clauses in force on another option's comparison pass and not on this one's, by short source name. Read from the passes
// src/planner.js compareExclusiveGroup already ran.
import { shortSourceName } from "./config-chips.js";
import { parseItemTrigger } from "./item-triggered-skills.js";
import { skillGameTagsSs13 } from "./data/skills/support-eligibility-ss13.generated.js";

const IN_FORCE = /^(?:In calc|Provisional|Partly)/;
const DEFENSIVE_TAG = 6000210, HIT_TAG = 6001060;
const MOVEMENT_TRIGGER = /\b(?:moving|standing still)\b/i;

/** What is in force on a pass: Map of an identity to its short name; a Blessing's movement gain carries the stacks held. */
function inForce(planner) {
  const lines = new Map(), blessings = new Map();
  for (const line of planner.lineEffects?.lines || []) if (line.active) lines.set(`${line.source}\n${line.text}`, shortSourceName(line.source));
  for (const [setupKey, effects] of Object.entries(planner.supportEffects || {})) for (const clause of effects?.clauses || []) if (clause.support && IN_FORCE.test(clause.status || "")) lines.set(`support\n${setupKey}\n${clause.support}\n${clause.text}`, clause.support);
  // An item's "Triggers Lv. N … while standing still / when moving" (src/item-triggered-skills.js).
  const moving = planner.conditions?.moving !== false;
  for (const line of planner.modifierTexts || []) {
    if (line.origin === "derived" || !MOVEMENT_TRIGGER.test(String(line.text ?? ""))) continue;
    const { event, name } = parseItemTrigger(line.text) || {}, tags = skillGameTagsSs13[name]?.tags || [];
    // A Defensive Skill that deals no hit (Stoneskin) moves no damage, so its trigger is not listed.
    if (tags.includes(DEFENSIVE_TAG) && !tags.includes(HIT_TAG)) continue;
    if ((event === "moving" && moving) || (event === "standingStill" && !moving)) lines.set(`trigger\n${line.source}\n${line.text}`, shortSourceName(line.source));
  }
  for (const entry of planner.blessings?.entries || []) blessings.set(entry.name, { stacks: Number(entry.stacks) || 0, sources: (entry.gainSources || []).filter((source) => source.available !== false).map((source) => source.source) });
  return { lines, blessings };
}

/** For each pass of `planners` (one per option), the short names of what the other options have in force and it does not. */
export function turnedOffByOption(planners) {
  const states = planners.map(inForce);
  return states.map((here, index) => {
    const names = new Set();
    for (const [other, there] of states.entries()) {
      if (other === index) continue;
      for (const [key, name] of there.lines) if (!here.lines.has(key)) names.add(name);
      for (const [name, blessing] of there.blessings) {
        const mine = here.blessings.get(name);
        // Only a Blessing that holds fewer stacks here: named by the gains it lost.
        if (mine && mine.stacks < blessing.stacks) for (const source of blessing.sources) if (!mine.sources.includes(source)) names.add(shortSourceName(source));
      }
    }
    return [...names];
  });
}
