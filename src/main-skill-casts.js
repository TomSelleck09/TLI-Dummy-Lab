// The Main Skill's triggered casts when it has no modeled hit (F1 of research/build-sage-groundshaker-2026-12-23/audit.md, user-approved 2026-12-23).
//
// "When triggering a Main Skill" is trigger 1000060 with the Main Skill tag 6020000 (Kitty Express's Feline Stimulant, record 715628480): a triggered use of
// whatever sits in Active slot 1, with no hit asked for. The hit pass read such uses from the Main Skill's modeled hit only, so an Elixir, a curse, a buff
// or a summon as the Main Skill, cast by its Activation Medium, never counted.
//
// Only a triggered cast counts: node 2320 raises 1000060; a press of yours raises 1000074, and so do Motionless, Still Attack and Root Attack, which use the
// skill for you (src/press-schedule.js useTrigger). The rate is the skill's own model's:
//   - an Elixir: its casts a second (src/elixir-model.js: each charge cast at once);
//   - a module or Synthetic Troop summon: its Activation Medium's schedule (src/summon-casts.js);
//   - a skill that only deals damage over time: its applications, when its trigger recasts it;
//   - any other (a curse, an Empower, Defensive or Warcry skill): every max(the trigger's interval, its effective cooldown).
// They are regular casts, so what counts them reads them as regular (`stream`: src/random-blessings.js castFramesOf), not as random arrivals.
// A trigger with no rate on the dummy (a state of yours, starting or stopping to move) gives none, but for an Elixir, whose charges set its rate.
import { useTrigger } from "./press-schedule.js";
import { amEventInterval } from "./activation-medium-events.js";
import { buffTiming } from "./empower-buffs.js";
import { elixirCastStreams } from "./elixir-model.js";
import { castOutOfCombat } from "./gain-start.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";

/**
 * @param {object} p { setup (the Main Skill's, with supportEffects), elixirs (resolveElixirs' setups), summonCasts (summonMediumCasts), dot (its modeled
 *   damage over time, or null), dotTriggered (whether a trigger recasts it), modifierTexts, amEvents, multistrikeEventsPerSecond, tangleKeys, mobility }
 * @returns {{ perSecond, firstSeconds, source, kind, stream }|null}
 */
export function triggeredCastsWithoutHit({ setup = null, elixirs = [], summonCasts = [], dot = null, dotTriggered = false, modifierTexts = [], amEvents = null, multistrikeEventsPerSecond = null, tangleKeys = new Set(), mobility = false } = {}) {
  if (!setup || setup.enabled === false) return null;
  const source = useTrigger(setup, tangleKeys);
  if (!source) return null;
  const casts = (perSecond, firstSeconds, kind) => ({ perSecond, firstSeconds, source, kind, stream: { perSecond, firstSeconds, ...(castOutOfCombat(setup) ? { outOfCombat: true } : {}) } });
  const clauses = setup.supportEffects?.clauses || [];
  const trigger = clauses.find((clause) => clause.family === "trigger" && clause.kind && clause.kind !== "eventSource" && clause.kind !== "eventDetail") || null;
  const firstOf = (periodSeconds) => (trigger?.startsReady ? 0 : periodSeconds);
  // (By name: Sage's Scent Bottles hold the Elixir of their slot under a key of their own, src/sage-traits.js.)
  const elixir = elixirs.find((item) => item.name === setup.name);
  if (elixir) return elixir.castsPerSecond > 0 ? { ...casts(elixir.castsPerSecond, 0, "elixir"), stream: elixirCastStreams({ setups: [elixir] })[0] } : null;
  const summon = summonCasts.find((item) => item.setupKey === setup.setupKey);
  if (summon) return summon.uses === "triggered" && summon.castsPerSecond > 0 ? casts(summon.castsPerSecond, summon.firstSeconds ?? 0, "summon") : null;
  if (dot) return dotTriggered && dot.applicationsPerSecond > 0 ? casts(dot.applicationsPerSecond, dot.firstApplicationSeconds ?? 1 / dot.applicationsPerSecond, "dot") : null;
  let interval = null;
  if (["interval", "target"].includes(trigger?.kind) && trigger.interval > 0) interval = trigger.interval;
  else if (trigger?.kind === "maxMultistrike") interval = multistrikeEventsPerSecond > 0 ? Math.max(trigger.interval, 1 / multistrikeEventsPerSecond) : null;
  else if (trigger?.kind === "amEvent") interval = amEventInterval(trigger, amEvents, setup.setupKey)?.intervalSeconds ?? null;
  if (!(interval > 0)) return null;
  const cooldown = buffTiming({ name: setup.name, clauses: clauses.filter((clause) => clause.family !== "trigger"), modifierTexts, cooldownSeconds: Number(skillTimingSs13[setup.name]?.cooldown) || 0, mobility }).cooldownSeconds || 0;
  const periodSeconds = Math.max(interval, cooldown);
  return casts(1 / periodSeconds, firstOf(interval), "buff");
}
