// The casts an Activation Medium makes of a module or Synthetic Troop summon: one shared fact (2026-12-14,
// research/activation-mediums-on-summons-2026-12-14.md §A and §F) for everything that hears a Summon cast: "recently summoned" Minions, Rising
// Edge's stacks, the Blessings gained on a Summon cast, the Minions' first summon and the refill of a place a dead Minion left.
//
// Game records and client:
//   - a medium's trigger row (183660384 Instruction and Rhythm, Boss, Elite, Perpetual Motion, Spell Burst, …) casts the supported skill by node
//     2320 with the cooldown checked: one cast every max(its gate, the summon's cooldown) (proven; the user-confirmed rule of 2026-10-12);
//   - at the Max Minion Quantity the cast happens all the same, spends the cooldown and raises its events, and summons nothing (proven);
//   - a triggered cast raises 1000069 (any cast) and 1000060 (triggered), never 1000074 (a use of yours). Motionless and Still Attack use the
//     skill for you (nodes 2321 / 2322, tag 6000084): 1000069 and 1000074;
//   - the summon's cooldown: its Split's (4 s on every module), cut to 0.1 s by "The cooldown of Modularization Skills is reduced to 0.1s" (4233837:
//     field 2006030 -3.9 s on the module tag), ÷ the build's plain Cooldown Recovery Speed and the summon's own supports', the medium's included;
//   - whole frames: the gate to the nearest (node 206), a cooldown or an event's interval up.
// First cast (inferred): 0 s for the mediums that start ready, and for Instruction and Rhythm, whose gate carries the flag pair (inCdOnCreating and
// noCdOnPlayerInit true) already read as ready at engagement on Fuel War with War, Wind Rhythm and Permafrost; one interval in for an event.
// Not read: Wind Rhythm's share of your Cast Speed (its interval and the cooldown as written, so a lower bound) and a medium whose event has no
// rate on the dummy (moving, stopping, Life or Energy Shield thresholds).
import { amEventInterval } from "./activation-medium-events.js";
import { castOutOfCombat } from "./gain-start.js";
import { buffTiming } from "./empower-buffs.js";
import { fixedIntervalSeconds, framesFor } from "./frame-snapping.js";
import { inferDamageProfile } from "./skill-damage-profiles.js";
import { MINION_PROFILES } from "./minion-profiles.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";
import { normalizePercentageText } from "./percentage-text.js";

const round = (value) => Math.round(value * 10000) / 10000;
const MODULE_COOLDOWN = /^The cooldown of Modularization Skills is reduced to ([\d.]+) ?s$/i;
const SUMMON_FAMILIES = new Set(["module", "synthetic-troop"]);
const FRAMES_PER_SECOND = 30;

/** The module or Synthetic Troop profile a setup summons, or null (a Minion's own skill saved as a setup is not its summon). */
export function summonProfileOf(setup) {
  const inferred = inferDamageProfile(setup);
  const profile = inferred?.engine === "minion" ? MINION_PROFILES[inferred.minionKey] : null;
  return profile && SUMMON_FAMILIES.has(profile.family) && profile.summon === setup.name ? profile : null;
}

/** A summon's own effective cooldown: its Split's, a module's cut by the "Modularization Skills" line, ÷ the plain and the setup's Cooldown Recovery Speed. */
export function summonCooldownSeconds(profile, { modifierTexts = [], clauses = [] } = {}) {
  const isModule = profile.family === "module";
  const reduced = isModule ? modifierTexts.flatMap((line) => { const match = normalizePercentageText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(MODULE_COOLDOWN); return match ? [Number(match[1])] : []; }) : [];
  const own = Math.min(isModule ? profile.summonCooldownSeconds || 0 : skillTimingSs13[profile.summon]?.cooldown || 0, ...reduced);
  return own > 0 ? buffTiming({ name: profile.summon, clauses: clauses.filter((clause) => clause.family === "cooldown"), modifierTexts, cooldownSeconds: own }).cooldownSeconds : 0;
}

/**
 * One entry per enabled summon setup with an Activation Medium: { setupKey, name, minionKey, medium, uses: "triggered" | "own" | null,
 * periodSeconds, castsPerSecond, firstSeconds, intervalSeconds, cooldownSeconds, cooldownBound, text }. `periodSeconds` is null where the medium
 * casts on no schedule the dummy run has (`text` says why); an "upon entering the stage" medium only sets `firstSeconds` 0.
 * @param {object} p { setups (with supportEffects), activeNames, modifierTexts, amEvents (the hit pass's events), multistrikeEventsPerSecond, standingStill }
 */
export function summonMediumCasts({ setups = [], activeNames = new Set(), modifierTexts = [], amEvents = null, multistrikeEventsPerSecond = null, standingStill = false } = {}) {
  const out = [];
  for (const setup of setups) {
    if (!setup || setup.enabled === false || !activeNames.has(setup.name)) continue;
    const clauses = setup.supportEffects?.clauses || [];
    const trigger = clauses.find((clause) => /^Activation Medium:/i.test(String(clause.support ?? "")) && (clause.family === "trigger" && clause.kind && clause.kind !== "eventSource" && clause.kind !== "eventDetail" || clause.family === "minion" && clause.kind === "replenish"));
    const profile = trigger ? summonProfileOf(setup) : null;
    if (!profile) continue;
    const base = { setupKey: setup.setupKey, name: setup.name, minionKey: profile.key, medium: trigger.support, ...(castOutOfCombat(setup, clauses) ? { outOfCombat: true } : {}) };
    const none = (text, firstSeconds = null) => out.push({ ...base, uses: null, periodSeconds: null, castsPerSecond: 0, firstSeconds, text });
    if (trigger.kind === "replenish" || trigger.kind === "summon") { none("casts the summon once, upon entering the stage", 0); continue; }
    const cooldownSeconds = summonCooldownSeconds(profile, { modifierTexts, clauses });
    let intervalSeconds = null, firstSeconds = 0, uses = "triggered", how;
    if (["interval", "target"].includes(trigger.kind) && trigger.interval > 0) { intervalSeconds = fixedIntervalSeconds(trigger.interval); how = `its gate ${trigger.interval} s`; }
    else if (trigger.kind === "maxMultistrike") {
      const events = Number(multistrikeEventsPerSecond) || 0;
      if (!(events > 0)) { none(multistrikeEventsPerSecond == null ? "the Max Multistrike Count events are not measured yet" : "no skill of yours reaches the max Multistrike Count"); continue; }
      intervalSeconds = Math.max(fixedIntervalSeconds(trigger.interval), 1 / events); firstSeconds = intervalSeconds; how = `on ${round(events)} Max Multistrike Count events/s`;
    } else if (trigger.kind === "amEvent") {
      const event = trigger.event === "burstFull" ? null : amEventInterval(trigger, amEvents, setup.setupKey);
      if (!(event?.intervalSeconds > 0)) { none(event ? event.text : "its event's rate is not measured"); continue; }
      intervalSeconds = event.intervalSeconds; firstSeconds = intervalSeconds; how = event.text;
    } else if (trigger.kind === "autoUse") {
      if (!standingStill) { none("uses the summon only while you stand still (the Movement choice)"); continue; }
      intervalSeconds = profile.summonCastSeconds || 1; uses = "own"; how = "used again and again while you stand still";
    } else { none(trigger.kind === "movementEvent" ? "casts the summon when you start or stop moving, which the dummy run does not time" : "its trigger has no rate on the dummy"); continue; }
    const frames = Math.max(framesFor(intervalSeconds), cooldownSeconds > 0 ? framesFor(cooldownSeconds) : 1);
    const periodSeconds = frames / FRAMES_PER_SECOND;
    out.push({ ...base, uses, periodSeconds, castsPerSecond: 1 / periodSeconds, firstSeconds: framesFor(firstSeconds) / FRAMES_PER_SECOND || 0, intervalSeconds, cooldownSeconds, cooldownBound: cooldownSeconds > 0 && framesFor(cooldownSeconds) > framesFor(intervalSeconds),
      text: `${trigger.support} casts ${setup.name} every ${round(periodSeconds)} s (${how}${cooldownSeconds > 0 ? `; the summon's cooldown ${round(cooldownSeconds)} s` : ""})` });
  }
  return out;
}

/** The casts with a schedule. */
export const scheduledSummonCasts = (casts = []) => (casts || []).filter((cast) => cast.periodSeconds > 0);

// ---- Blessings gained on a Summon cast ----------------------------------------------------------------------------------------------------------
// "+100% chance to gain 1 stack of Focus Blessing when casting a Summon Skill. Interval: 1 s" (975707264) and Tenacity's "… when casting a skill"
// (818720064): trigger 1000069 on the Summon tag 6000180, the text's chance behind a fixed gate. Each scheduled cast raises it, one that summons
// nothing included. Without such a cast the line stays unread: a summon is cast once, before engaging.
const SUMMON_TAGS = new Set([6000180, 6000340]);
/** (text) => the gain's availability and rate for src/blessing-model.js ({ available, everySeconds, text }), or null when it is not such a line. */
export function summonCastGains({ casts = [], rowsOf = () => [] } = {}) {
  const scheduled = scheduledSummonCasts(casts);
  return (text) => {
    if (!scheduled.length || !/\bwhen casting a (?:Summon )?skill\b/i.test(String(text ?? ""))) return null;
    if (!rowsOf(text).some((row) => row.trigger === 1000069 && (row.mine || []).some((tag) => SUMMON_TAGS.has(tag)))) return null;
    const gate = Number(String(text).match(/Interval: ?([\d.]+) ?s/i)?.[1]) || 0, chance = Math.min(1, (Number(String(text).match(/([\d.]+)% chance/i)?.[1]) || 100) / 100);
    const best = scheduled.map((cast) => ({ cast, everySeconds: Math.max(1, Math.ceil(fixedIntervalSeconds(gate) / cast.periodSeconds - 1e-9)) * cast.periodSeconds / chance })).sort((a, b) => a.everySeconds - b.everySeconds)[0];
    return { available: chance > 0, everySeconds: best.everySeconds, ...(best.cast.outOfCombat ? { outOfCombat: true } : {}), text: `${best.cast.text}: one gain every ${round(best.everySeconds)} s` };
  };
}
