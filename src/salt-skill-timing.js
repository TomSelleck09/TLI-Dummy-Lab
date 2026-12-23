// The Empower and Curse Skills of Active slots 1–5 that Sage's Pungent Stimulant Salt can cast (src/salt-casts.js), each with the cooldown, buff
// duration, stored charges and own Activation Medium its own model reads: Aim (src/aim-model.js), the Empower buffs (src/empower-buffs.js
// buffTiming), a curse as a Terrain of Malice area (src/terrain-curse.js) or a plain one (src/press-schedule.js CURSE_SECONDS). A skill whose buff
// time no model reads keeps its last cast's buff until the next (`durationSeconds` null); it still takes its share of the picks.
import { calculateAim } from "./aim-model.js";
import { amEventInterval } from "./activation-medium-events.js";
import { buffTiming, EMPOWER_BUFF_SPECS } from "./empower-buffs.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";
import { setupBoardTab } from "./magus-active-slot.js";
import { maxChargeCount, setupTagsWithSupportChanges } from "./max-charges.js";
import { CURSE_SECONDS } from "./press-schedule.js";
import { TERRAIN_AREA_SECONDS, TERRAIN_COOLDOWN_SECONDS, hasTerrainOfMalice, terrainDurationFactor, terrainDurationLines } from "./terrain-curse.js";

const typeOf = (setup) => ["Empower", "Curse"].find((tag) => (setup.tags || []).includes(tag)) || null;

/**
 * @param {object} p { setups, activeNames, modifierTexts, amEvents (hitRateFacts.amEvents), multistrikeEventsPerSecond, notCastByYou (Map of setup keys) }
 * @returns {{ name, setupKey, type, aim?, cooldownSeconds, durationSeconds, charges, ownEverySeconds, castByYou }[]}
 */
export function saltSkillTimings({ setups = [], activeNames = null, modifierTexts = [], amEvents = null, multistrikeEventsPerSecond = null, notCastByYou = new Map() } = {}) {
  return setups.flatMap((setup) => {
    const type = setup ? typeOf(setup) : null;
    if (!type || setup.enabled === false || setup.role === "support" || (activeNames && !activeNames.has(setup.name))) return [];
    if (/^(?:item-trigger|trait:)/.test(String(setup.setupKey || "")) || setupBoardTab(setup) !== "skills") return [];
    const clauses = setup.supportEffects?.clauses || [];
    const base = { name: setup.name, setupKey: setup.setupKey, type, castByYou: !notCastByYou.has(setup.setupKey) };
    // An Activation Medium on events (a Demolisher Charge gained, …) casts it at the events' own rate; with none on this build it never does.
    const medium = clauses.find((clause) => clause.family === "trigger" && clause.kind === "amEvent");
    const eventSeconds = medium && amEvents ? amEventInterval(medium, amEvents, setup.setupKey)?.intervalSeconds ?? null : null;
    if (setup.name === "Aim") {
      const aim = calculateAim(setup, { modifierTexts });
      return [{ ...base, aim: true, cooldownSeconds: aim.cooldownSeconds, durationSeconds: aim.durationSeconds, charges: Math.max(1, aim.maxCharges || 1), ownEverySeconds: aim.trigger?.everySeconds ?? eventSeconds }];
    }
    const terrain = type === "Curse" && hasTerrainOfMalice(setup);
    const durationSeconds = terrain ? TERRAIN_AREA_SECONDS * terrainDurationFactor(terrainDurationLines(clauses, modifierTexts)) : type === "Curse" ? CURSE_SECONDS : EMPOWER_BUFF_SPECS[setup.name]?.durationSeconds ?? null;
    const timing = buffTiming({ name: setup.name, clauses: terrain ? clauses.filter((clause) => clause.family !== "duration") : clauses, modifierTexts, durationSeconds: durationSeconds ?? 1, cooldownSeconds: terrain ? TERRAIN_COOLDOWN_SECONDS : Number(skillTimingSs13[setup.name]?.cooldown) || null, multistrikeEventsPerSecond });
    const charges = maxChargeCount({ name: setup.name, tags: setupTagsWithSupportChanges(setup.tags || [], setup), clauses, modifierTexts });
    return [{ ...base, cooldownSeconds: timing.cooldownSeconds ?? 0, durationSeconds: durationSeconds == null ? null : terrain ? durationSeconds : timing.durationSeconds, charges: charges && !charges.chargingProgress ? Math.max(1, charges.total || 1) : 1, ownEverySeconds: timing.triggerIntervalSeconds ?? eventSeconds }];
  });
}
