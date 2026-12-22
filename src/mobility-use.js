// "Mobility Skill used recently" set by the user's own Skill use choice (user decision 2026-12-21): a Mobility skill you hold down, or use every
// N s with N no longer than the shortest window its lines need, is really used that often, so the condition mobilitySkillUsed is true whatever
// is saved. The saved value is never rewritten: it is ignored while the choice holds and applies again when the choice changes. One fact,
// settled once per pass in src/planner.js (planner.mobilityUseSet), which every reader of the condition and the Config row take.
import { splitCondition } from "./line-conditions.js";
import { BASE_BLESSING_SECONDS } from "./blessing-layers.js";
import { normalizePercentageText } from "./percentage-text.js";

// The game's "recently": 4 s (hyperlink 103).
export const RECENTLY_SECONDS = 4;
const BLESSING = /\b(Tenacity|Focus|Agility) Blessing\b/i;

/**
 * The shortest window (seconds) the build's lines on a Mobility use need: an "after using Mobility Skills" line its own N s ("recently" 4 s), a
 * Blessing gained on the use its duration (`blessingSeconds` by name). 4 s when the build has none of them.
 */
export function shortestMobilityWindow(modifierTexts = [], blessingSeconds = {}) {
  let shortest = Infinity;
  for (const line of modifierTexts) {
    if (!line || line.origin === "derived" || !/Mobility Skill/i.test(String(line.text ?? ""))) continue;
    for (const part of String(line.text).split(/\s*\|\s*|\s+·\s+|\r?\n/)) {
      const text = normalizePercentageText(part).replace(/\s+/g, " ").trim();
      if (!/Mobility Skill/i.test(text)) continue;
      if (splitCondition(text)?.condition?.key === "mobility") shortest = Math.min(shortest, Number(text.match(/(\d+(?:\.\d+)?)\s*s\b/)?.[1]) || RECENTLY_SECONDS);
      else if (/\bBlessing\b/i.test(text) && /\bgains?\b/i.test(text)) {
        const name = text.match(BLESSING)?.[1];
        const seconds = name ? [blessingSeconds[name[0].toUpperCase() + name.slice(1).toLowerCase()]] : Object.values(blessingSeconds);
        shortest = Math.min(shortest, ...seconds.map((value) => Number(value) > 0 ? Number(value) : BASE_BLESSING_SECONDS));
      }
    }
  }
  return Number.isFinite(shortest) ? shortest : RECENTLY_SECONDS;
}

/**
 * The Mobility skill the user's Skill use choice keeps in use, or null: `skillUse` is resolveSkillUse's result (src/press-schedule.js: one Hold at
 * most, disabled, triggered and never-used skills already out), `isActive(name)` the skill is on the active board, `tangleKeys` the Tangle-cast
 * setups (no press of yours). Hold always counts; every N s when its real interval (N, or the skill's longer cooldown) is within `windowSeconds()`.
 * @returns {{ setupKey: string, skill: string, mode: "hold" }|{ setupKey: string, skill: string, mode: "every", seconds: number }|null}
 */
export function mobilityUseSet(skillUse, { isActive = () => true, tangleKeys = new Set(), windowSeconds = () => RECENTLY_SECONDS } = {}) {
  const set = [...(skillUse?.every || [])].map(([key, seconds]) => ({ key, seconds, choice: skillUse.byKey.get(key) }))
    .filter((item) => item.choice?.mobility && isActive(item.choice.name) && !tangleKeys.has(item.key));
  if (!set.length) return null;
  const held = set.find((item) => item.choice.mode === "hold");
  if (held) return { setupKey: held.key, skill: held.choice.name, mode: "hold" };
  const fastest = set.reduce((best, item) => item.seconds < best.seconds ? item : best);
  return fastest.seconds <= windowSeconds() + 1e-9 ? { setupKey: fastest.key, skill: fastest.choice.name, mode: "every", seconds: fastest.seconds } : null;
}
