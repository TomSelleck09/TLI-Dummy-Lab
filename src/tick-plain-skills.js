// Plain player-cast skills on the tick loop (session 3 of research/tick-engine-investigation-2026-10-30.md §7.5; status and the reference
// runs: research/tick-engine-prototype-2026-10-31.md). Read-only and pure, like src/tick-ledger.js, its only importer. Rates, per-use
// damage and counts are the planner's; this module only places them on ticks, so with every reading at its default a skill's whole-run
// damage is the planner's, and a difference comes from time.
//
// Use models, read from hit.rate (src/skill-hit-model.js):
// - cast (Spells and attacks alike): one use per interval through the same phases; attack speed is in the effective use time. A cooldown
//   or an area longer than the use time waits from the press (user decision 2026-10-22: 1 s use, 3 s cooldown: uses at 1 s and 4 s).
// - area (Terra, Sentry): the use lands the area; its ticks fall every N s over its life, read from the component's hitsDetail. The
//   planner's count is fractional (Flame Jet: 8.5714 ticks), so the whole ticks deal their real value and the part of a tick left over
//   lands as the area ends (reading `areaTicks`, default "planner"; "whole" drops it, "fromCast" starts the ticks at the cast). A part
//   that deals one hit lands at the use, or at the area's end when its note says so (Flame Jet's eruption).
// - channel: one event per hit at hit.rate.hitsPerSecond, because the blades of Ring of Blades do not follow Cast Speed (run 2026-10-11).
// - combo cycle: one step per attack with its own attack time, each step dealing its own components (the planner's rate.cycleSteps: its
//   later Finishers and step speed lines; the press share stretches the steps, Multistrike scales their hits). Rehan's Seething Spirit
//   casts of it are their own action.
// Demolisher Charge runs live on a cast skill and on a single-trigger static stream (an Activation Medium's Groundshaker): the charge restores
// only while none is held, from the cast that spent the last one, and is held to the next hit, which reads the skill's bonus in full and spends it.
// The ledger's average line is taken out, as a Youga layer does. The opening charge is banked (it restores over time; provisional).
//
// Skill DoTs with one strongest application go on the loop too, through the ailment program (src/tick-ailments.js): the recount's own values,
// Affliction live. A DoT's Reap is a series of its own there.

import { usesPerPlacement, buffStacks, TICKS_PER_SECOND } from "./tick-engine.js";
import { scheduleLevelAt } from "./timed-effects.js";

const TICK_DETAIL = /^([\d.]+) ticks \(every ([\d.]+) s over ([\d.]+) s\)/;
const ENDS_THE_AREA = /\bwhen the .* ends\b/i;
const SHARE_OF_USES = /× [\d.]+ share of (?:cycles|uses)/;

export const AREA_TICK_READINGS = Object.freeze(["planner", "whole", "fromCast"]);

/** The use model a hit runs on the loop, or null when it stays a static stream (triggers, bombs, release cycles, rate models). */
export function plainUseKind(hit) {
  const rate = hit?.rate;
  if (!(rate?.usesPerSecond > 0) || rate.rateComponents?.length || rate.trigger || rate.bombs) return null;
  if (rate.terraDurationSeconds > 0) return "area";
  const model = String(rate.useModel || "");
  if (model === "cast") return "cast";
  if (model === "combo cycle") return hit.profile?.cycle?.steps?.length ? "cycle" : null;
  return /^channel \(/.test(model) ? "channel" : null;
}

const firstUseField = (rate) => Number.isFinite(rate.firstUseSeconds) && rate.firstUseSeconds >= 0 ? { firstUseSeconds: rate.firstUseSeconds } : {};
export const timerField = (readings) => readings.castOvershoot && readings.castOvershoot !== "carry" ? { timer: readings.castOvershoot } : {};

// One use per planner interval: the use time, and a wait from the press when the interval is longer. With a live Cast Speed (src/tick-layers.js:
// Aim, Spell Aggression, Periodic Burst, Agility Blessing) the use time is read at each press: base × the planner's static factor ÷ the speed now,
// which at the steady amounts is the planner's own use time; a cooldown wait keeps the planner's period.
// A Main Skill that keeps only a share of its action time to the other pressed skills (rate.rotation, src/press-schedule.js) is no cooldown:
// its period is an action budget, use time ÷ share, run as one speed-scaled phase whose overshoot carries (CAST_OVERSHOOT_RULE), so the loop's
// long-run use rate is the planner's and a speed gain moves it (2026-11-05; before, the period was a cooldown ready only on whole ticks:
// Berserking Blade 0.1318 s → 4 ticks, 7.5 uses/s for 7.585). A real cooldown longer than the use time stays a cooldown beside it.
function useTiming(hit, speedKey = null) {
  const { rate } = hit, period = 1 / rate.usesPerSecond, use = rate.effectiveUseTimeSeconds;
  const waits = use > 0 && period > use * (1 + 1e-9);
  const ownInterval = Math.max(use || 0, rate.intervalSeconds || 0);
  const budget = waits && rate.rotation && !(rate.rotation.pressEverySeconds > 0) && period > ownInterval * (1 + 1e-9);
  const cooldownSeconds = budget ? (rate.intervalSeconds > use * (1 + 1e-9) ? rate.intervalSeconds : null) : waits ? period : null;
  const steady = budget ? period : waits ? use : period;
  // Faster than one use per frame: k uses per placed action (src/tick-engine.js usesPerPlacement), k × the interval apart.
  const batch = usesPerPlacement(steady), seconds = steady * batch;
  const useSeconds = speedKey ? { baseSeconds: seconds * rate.speedFactor, speed: speedKey } : seconds;
  // Max Charges (src/max-charges.js; user decision 2026-12-03): a skill whose wait is its own cooldown opens the fight with all its charges
  // stored and recovers them one at a time on the engine's recharge timer; a press cadence or an action budget is no cooldown and banks nothing.
  const ownCooldown = cooldownSeconds && !budget && rate.maxCharges > 1 && batch === 1 && !(rate.rotation?.pressEverySeconds > 0)
    && Math.abs(cooldownSeconds - (rate.effectiveCooldownSeconds || 0)) <= 1e-9 * Math.max(1, cooldownSeconds);
  return { useSeconds, batch, ...(cooldownSeconds ? { cooldown: { baseSeconds: cooldownSeconds * batch, ...(ownCooldown ? { maxCharges: rate.maxCharges } : {}) } } : {}), ...batchedFirstUse(rate, steady, batch) };
}

// The batch lands when its last use would: the first placed use at the first use + (k − 1) intervals.
function batchedFirstUse(rate, seconds, batch) {
  const field = firstUseField(rate);
  return batch > 1 && field.firstUseSeconds !== undefined ? { firstUseSeconds: field.firstUseSeconds + (batch - 1) * seconds } : field;
}
// Each use of a batch fires its own effects.
export const repeatEffects = (effects, batch) => batch > 1 ? Array.from({ length: batch }, () => effects).flat() : effects;

// The player's own per-use damage of a hit whose merged rate holds the Seething Spirit's casts (src/planner.js: rate.usesPerSecond and
// combat.perUse are the player's and the Spirit's together). On the loop the cycle places the Spirit's casts as their own action
// (compilePlainProgram below), so the player's cycle takes only its own per-use; src/tick-ledger.js compileParts reads it.
export const ownPerUse = (hit) => hit.rehanSpirit?.modeled && hit.rehanSpirit.playerUsesPerSecond > 0 ? (hit.combat.dps - hit.rehanSpirit.dps) / hit.rehanSpirit.playerUsesPerSecond : hit.combat.perUse;

const componentOf = (hit, part) => hit.components[Number(String(part.key).split("#")[1])] ?? null;
// A later Combo Finisher of the cycle (src/skill-hit-model.js finisherCharges: `<key>:chargeN`) lands with its Finisher step; an outcome of
// a Combo sequence shared with the Seething Spirit (`<key>:chargeN:gK`, K crit gains) too.
const baseKey = (key) => String(key).split(/[+>]/)[0].replace(/:charge\d+(?::(?:none|g\d+))?$/, "");

// A path over some of a skill's parts: the same series, its own events.
const subPath = (path, key, parts) => ({ ...path, key, source: path.key, parts, modifiers: (path.modifiers || []).filter((modifier) => !modifier.parts || modifier.parts.some((name) => parts.some((part) => part.key === name))) });

const later = (seconds, effect) => seconds > 0 ? { kind: "delay", seconds, effects: [effect] } : effect;
// The layers' on-hit events on an area's hits, wherever the delay puts them.
export const withOnHit = (effect, onHit) => effect.kind === "hit" ? { ...effect, onHit: [...(effect.onHit || []), ...onHit] } : effect.effects ? { ...effect, effects: effect.effects.map((inner) => withOnHit(inner, onHit)) } : effect;

// Tick times of one component of an area, each with its share of the planner's per-use count.
function tickTimes(detail, reading) {
  const every = Number(detail[2]), over = Number(detail[3]), total = over / every;
  if (reading === "fromCast") return Array.from({ length: Math.ceil(total - 1e-9) }, (_, index) => ({ seconds: index * every, share: 1 / total }));
  const whole = Math.floor(total + 1e-9), rest = total - whole;
  const ticks = Array.from({ length: whole }, (_, index) => ({ seconds: (index + 1) * every, share: 1 / total }));
  return reading === "planner" && rest > 1e-9 ? [...ticks, { seconds: over, share: rest / total }] : ticks;
}

// A skill whose profile states hits over a duration (Frost Shield: 20 hits, one every 0.25 s for 5 s; the component's `everySeconds`,
// src/skill-hit-profiles.js) lands them one by one from the use's end, as an area's ticks, whoever casts it (2026-12-31: a triggered Frost Shield
// landed its 20 hits, and their 20 Ignite attempts, on one frame every 5 s). A support that changes the count changes the duration (Lightning Storm's
// Duration lines); one that turns it into a tick spec states both (Sparkle). Returns the interval and the duration as TICK_DETAIL's match does.
function spreadHits(hit, component) {
  const own = component ? (hit.profile?.components || []).find((item) => item.key === baseKey(component.key)) : null;
  if (!(own?.everySeconds > 0)) return null;
  const spec = typeof own.perUse === "number" ? { intervalSeconds: own.everySeconds, durationSeconds: own.perUse * own.everySeconds } : own.perUse;
  return spec?.intervalSeconds > 0 && spec.durationSeconds > spec.intervalSeconds ? [null, null, spec.intervalSeconds, spec.durationSeconds] : null;
}
/** A component's own ticks { every, life } in seconds (an area's or a Sentry's, or hits its text spreads over a duration), or null; whether it lands as the area
 * ends; its profile's entry. For readers of the same timing off the loop (src/use-landings.js). */
export function areaTicksOf(hit, component) {
  const detail = String(component?.hitsDetail ?? "").match(TICK_DETAIL) || spreadHits(hit, component);
  return detail ? { every: Number(detail[2]), life: Number(detail[3]) } : null;
}
export const endsTheArea = (component) => ENDS_THE_AREA.test(component?.note ?? "");
export const profileComponentOf = (hit, component) => (hit.profile?.components || []).find((item) => item.key === baseKey(component.key)) || null;
export const landsOverTime = (hit) => !hit.rate?.rateComponents?.length && !hit.rate?.bombs && (hit.components || []).some((component) => spreadHits(hit, component));

// The parts that land on one schedule (the same tick interval and life, or one hit at the same moment) are one sub-path, so a tick is one hit
// record of the skill: its typed parts (one strike's damage types, conversions, added parts) and its strikes count once in the trigger bus's
// event (src/trigger-bus.js eventFor: one event per landing of each strike, the typed parts of a strike sharing it) and fire the layers' on-hit
// events once, as a cast skill's whole-path hit does. One sub-path per part made every typed part its own hit event (2026-12-16).
export function areaEffects(hit, path, reading, paths) {
  const effects = [], counts = [], groups = new Map();
  path.parts.forEach((part, index) => {
    const component = componentOf(hit, part);
    const detail = String(component?.hitsDetail ?? "").match(TICK_DETAIL) || spreadHits(hit, component);
    const at = detail ? null : ENDS_THE_AREA.test(component?.note ?? "") ? hit.rate.autoRecast?.lifeSeconds ?? hit.rate.terraDurationSeconds : 0;
    const schedule = detail ? `ticks:${detail[2]}:${detail[3]}` : `at:${at}`;
    if (!groups.has(schedule)) groups.set(schedule, { key: `${hit.key}:part${index}`, detail, at, parts: [], labels: [] });
    const group = groups.get(schedule);
    group.parts.push(part);
    if (component?.label && !group.labels.includes(component.label)) group.labels.push(component.label);
  });
  for (const group of groups.values()) {
    paths[group.key] = subPath(path, group.key, group.parts);
    if (group.detail) {
      const ticks = tickTimes(group.detail, reading);
      for (const tick of ticks) effects.push(later(tick.seconds, { kind: "hit", path: group.key, count: tick.share }));
      counts.push(`${group.labels.join(", ")}: ${ticks.length} events, every ${group.detail[2]} s over ${group.detail[3]} s`);
    } else effects.push(later(group.at, { kind: "hit", path: group.key }));
  }
  return { effects, text: counts.join("; ") };
}

// The cycle's steps: the planner's own list (rate.cycleSteps: Heart of Animitta's later Finishers, the Starter / Finisher speed lines) when
// the hit exposes it, else the profile's. A `<key>:chargeN` component lands on the N-th Finisher step. A Main Skill that keeps only a share
// of its action time (rate.rotation, an action budget as in useTiming) stretches every step ÷ that share, and the Multistrike rate factor
// (rate.multistrike.rateFactor: a repeated sequence counts as more of the same cycle) scales each step's hits, so the loop's long-run cycle
// rate × count is the planner's player use rate (research/spectral-slash-cycle-rate-2026-11-14.md).
const chargeOf = (key) => { const match = String(key).split(/[+>]/)[0].match(/:charge(\d+)(?::(?:none|g\d+))?$/); return match ? Number(match[1]) : null; };
function cycleSteps(hit, path, paths) {
  const { rate } = hit, scale = rate.intervalSeconds / rate.useTimeSeconds;
  const rotation = rate.rotation && !(rate.rotation.pressEverySeconds > 0) && rate.rotation.timeBound !== false ? Math.max(1e-9, Math.min(1, rate.rotation.share ?? 1)) : 1;
  const multistrike = rate.multistrike?.rateFactor > 0 ? rate.multistrike.rateFactor : 1;
  const source = rate.cycleSteps?.length ? rate.cycleSteps : hit.profile.cycle.steps;
  const mapped = new Set();
  const steps = source.map((step, index) => {
    const parts = path.parts.filter((part) => {
      const component = componentOf(hit, part);
      if (!component || !step.keys.includes(baseKey(component.key))) return false;
      return step.finisher === undefined || (chargeOf(component.key) ?? 1) === (step.finisher ?? 1);
    });
    parts.forEach((part) => mapped.add(part));
    return { index, step, parts };
  });
  return steps.map(({ index, step, parts }) => {
    // A part no step names (added flat damage) lands with the last step.
    const list = index === steps.length - 1 ? [...parts, ...path.parts.filter((part) => !mapped.has(part))] : parts;
    const key = `${hit.key}:step${index + 1}`;
    paths[key] = subPath(path, key, list);
    const count = (step.share ?? 1) * multistrike;
    return { useSeconds: step.seconds * scale / rotation, label: `${hit.name} step ${index + 1}`, effects: [{ kind: "hit", path: key, ...(step.share !== undefined || count !== 1 ? { count } : {}) }] };
  });
}

// Demolisher Charge: a line "… × 0.2222 share of cycles" comes out of the static product and goes back in full while a charge is held.
// The charge restores on the frames no charge is held (12 T Rosa Groundshaker audit F3, 2026-12-12; game text, client: src/demolisher-charge-walk.js;
// the engine's `gauges`), by rate.demolisherRestoration: (1 + Restoration Speed) ÷ (30 × base) a frame, a buff's share of the speed (Raging
// Warcry) only while the buff's own schedule has it up. Each Demolisher skill holds its own charge (buff key per skill: one skill's consume never
// spends another's). Was a charge every demolisherEverySeconds on a clock of its own.
// A static stream is placed as one even stream of uses: true of one rate, and of a bomb skill's throws (a throw is one use, one charge), not of several rate
// components in lockstep, nor of throws with casts something else triggers between them.
const oneEvenStream = (rate) => !rate?.rateComponents?.length && !(rate?.bombs && rate.usesPerSecond > rate.bombs.throwsPerSecond * (1 + 1e-9));
/** Whether a Demolisher skill's charge runs live on the loop (its gauge fires on each gain): a cast skill or one even stream whose charge restores, not a
 * proc pressed once per charge (the others keep the steady share). */
export function demolisherChargeOnLoop(hit) {
  const rate = hit?.rate;
  if (!hit?.modeled || hit.inactiveReason || !(rate?.demolisherRestoration?.baseSeconds > 0) || !(rate.demolisherShare > 0) || !oneEvenStream(rate)) return false;
  if (rate.rotation?.onCharge && rate.demolisherShare === 1) return false;
  const kind = plainUseKind(hit);
  return kind === "cast" || kind === null;
}
export const demolisherBuffKey = (hit) => `demolisher:${hit.setupKey ?? hit.key}`;
function demolisherLayer(planner, hit, path, reading, event = null) {
  const { demolisherRestoration: restoration, demolisherShare: share } = hit.rate;
  if (!(restoration?.baseSeconds > 0) || !(share > 0)) return null;
  // A proc pressed once per Charge waits for it (src/skill-hit-model.js demolisherOnPress): every press finds one, so nothing varies.
  if (hit.rate.rotation?.onCharge && share === 1) return null;
  const buff = demolisherBuffKey(hit);
  const parts = path.parts.map((part) => ({ ...part })), modifiers = [], lines = [];
  for (const part of parts) {
    const component = componentOf(hit, part);
    // The charge's covariance with the buff it casts (src/skill-hit-model.js chargeCovariance): both are live here, so the factor comes out.
    for (const line of component?.combatAdditional || []) if (line.chargeCovariance) {
      part.additionalFactor /= 1 + line.value / 100;
      modifiers.push({ source: line.source, text: line.text, layer: "additional", parts: [part.key], steadyAmount: line.value, amount: () => 0 });
    }
    // A part only a consuming use deals (`demolisher.gated`: Hammer of Ash's Explosions, Frost Impact's waves, Groundshaker's fissure): its
    // steady value holds the share; on the loop it deals 1 ÷ share of that while a charge is held, nothing without one.
    if (component?.demolisherGated || component?.demolisher?.gated) {
      modifiers.push({ source: `${hit.name}: Demolisher Charge`, text: `${component.label}: lands only on a use that consumes a charge (× 1 ÷ ${Math.round(share * 1e4) / 1e4} held, × 0 without)`, layer: "additional", parts: [part.key], steadyAmount: 0, amount: (world) => (buffStacks(world, buff) > 0 ? 1 / share - 1 : -1) * 100 });
      lines.push({ layer: "additional", source: `${hit.name}: Demolisher Charge`, text: `${component.label}: consuming uses only`, value: 0 });
      continue;
    }
    for (const line of [...(component?.additional || []), ...(component?.combatAdditional || [])]) {
      if (!SHARE_OF_USES.test(line.text)) continue;
      part.additionalFactor /= 1 + line.value / 100;
      modifiers.push({ source: line.source, text: line.text, buff, layer: "additional", parts: [part.key], percent: Number.isFinite(line.chargeFull) ? line.chargeFull : line.value / share, steadyAmount: line.value });
      lines.push({ layer: "additional", source: line.source, text: line.text, value: line.value });
    }
  }
  // With a skill cast on its gains (`event`) the charge runs even where nothing of this skill reads it.
  if (!modifiers.length && !event) return null;
  // Its Deterioration (one amount over every Erosion part of the use) splits the same way: hit.deterioration.charge, the amount of a use that
  // consumes a charge and of one that does not against the average; the re-activated hits' own part is a consuming use's only.
  const { charge } = hit.deterioration || {};
  for (const part of parts) {
    if (!/^deterioration(?::|$)/.test(part.key)) continue;
    const reactivated = part.key.startsWith("deterioration:reactivated");
    const held = reactivated ? charge?.reactivated ?? 1 / share : charge?.held, none = reactivated ? 0 : charge?.none;
    if (!Number.isFinite(held)) continue;
    modifiers.push({ source: `${hit.name}: Demolisher Charge`, text: "Deterioration of a use that consumes a charge, or of one that does not", layer: "additional", parts: [part.key], steadyAmount: 0, amount: (world) => ((buffStacks(world, buff) > 0 ? held : none) - 1) * 100 });
  }
  // The buff's own schedule, from its first timed line (every line of a Warcry's entry carries the same one): 1 / 0 while up / not, or with Hasty
  // Howl a steps schedule of each cast's value ÷ the mean (0.91 to 1.07 on the fixtures), so level × fullPercent is that cast's Restoration Speed.
  // A buff the charges themselves cast (Raging Warcry on Activation Medium: Demolisher) reads its live level instead (the engine's eventCasts).
  const timed = (restoration.timed || []).map((line) => { const entry = (planner.empowerEffects?.entries || []).find((item) => item?.active && item.skill === line.skill); return { ...line, schedule: entry?.timed?.[0]?.schedule ?? null, buff: entry?.eventCast?.buff ?? null }; });
  const perFrame = (world) => {
    const percent = timed.reduce((total, line) => total + line.fullPercent * (line.buff && world.eventCastBuffs?.has(line.buff) ? buffStacks(world, line.buff) : line.schedule ? scheduleLevelAt(line.schedule, world.frame / TICKS_PER_SECOND) : line.uptime), restoration.staticPercent);
    return Math.max(0, 1 + percent / 100) / (TICKS_PER_SECOND * restoration.baseSeconds);
  };
  // A Demolisher Charge restores over time while none is held (no skill use), so it is banked at engagement (skill-built buffs start at 0 only for a
  // skill-use gain, user rule 2026-12-17; video-supported, open question tick-demolisher-opening).
  const opening = reading ?? "banked";
  return {
    path: { ...path, parts, modifiers: [...(path.modifiers || []), ...modifiers] },
    buff,
    gauge: { key: `demolisher:${hit.setupKey ?? hit.key}`, actor: "player", label: `${hit.name}: Demolisher Charge`, buff, perFrame, initial: opening === "banked" ? 1 : 0, ...(event ? { event } : {}) },
    onHit: [{ kind: "consume", buff }],
    report: { key: "demolisher", label: "Demolisher Charge", lines, events: `restores only while none is held (${restoration.baseSeconds} s ÷ (1 + ${Math.round(restoration.staticPercent * 1e4) / 1e4}%${timed.map((line) => ` + ${Math.round(line.fullPercent * 1e4) / 1e4}% while ${line.skill} is up`).join("")}), whole frames)${opening === "banked" ? ", the first banked at engagement" : ", none banked"}, held to the next hit, which reads the bonus in full and spends it` }
  };
}

function dotProgram(dot) {
  const { steadyDps, uptime } = dot.combat;
  return {
    path: { label: dot.name, kind: "dot", parts: [{ key: "dot", type: dot.damageType, base: steadyDps / uptime, increasedPercent: 0, additionalFactor: 1 }], modifiers: [], working: { skill: dot.name, level: dot.level, activeDps: steadyDps / uptime, durationSeconds: dot.durationSeconds, stacking: dot.combat.stacking } },
    spec: { key: dot.key, path: dot.key },
    effect: { kind: "dot", dot: dot.key, seconds: dot.durationSeconds }
  };
}

// A strongest-application skill DoT: the loop can carry it. Its Affliction is live and its Reap is a series of its own (session 4).
export function plainDot(planner, dot) {
  const combat = dot?.combat;
  return Boolean(dot?.modeled && combat?.stacking === "strongest" && combat.uptime > 0 && dot.applicationsPerSecond > 0);
}

/**
 * The tick program of the build's plain skills. Writes nothing: `paths` is a copy the caller merges.
 * @param {object} planner calculatePlanner's result (read only)
 * @param {object[]} hits the modeled hits to place, each with a plainUseKind
 * @param {Record<string, object>} staticPaths the static path of each hit (src/tick-ledger.js hitPath)
 * @param {object} [readings] castOvershoot: "carry" | "drop"; areaTicks: AREA_TICK_READINGS; demolisherOpening: "banked" | "empty"
 * @param {object} [ailmentProgram] src/tick-ailments.js: a skill DoT it holds lands through its dotEffect
 * @param {Map} [layered] the general layers' path and events of each hit (src/tick-layers.js finishTarget)
 * @param {object} [bus] the trigger bus (src/trigger-bus.js, W10 step 3b): a DoT-only skill's cast raises its use event (dotUseEffect); null on the layers
 * @param {object[]} [streams] the modeled hits the caller keeps as static streams: their Demolisher Charge is compiled here (demolisherLayers)
 * @returns {{ paths, actions, periodics, gauges, eventCasts, dots, layers, assumptions, handsSplit, demolisherLayers }} gauges: the Demolisher Charges (engine
 *   `spec.gauges`); eventCasts: the skills cast on their gains (engine `spec.eventCasts`); demolisherLayers: hit key → { path, buff, onHit }; handsSplit: Map of a cast skill's action key to its hands split
 *   ({ hands, free, steep }; see the cast branch), read by src/tick-trigger-main.js
 */
// Entities a cast leaves that a later cast re-activates (Groundshaker: Collapse's lingering Frequent Quake fissures, src/support-hit-count-batch5.js;
// 2026-12-03): on the loop the dummy starts with none. Each use adds the gate's share of one entity a frame after its hit (the spread: it never
// counts for its own cast) for the area's life, each its own layer (with the charge live on the loop, `chargeBuff`: one whole entity on a use that
// finds a charge, none on another; 12 T audit F3); the re-activated part and its Deterioration read the entities held at the hit
// against the planner's steady count (the factor held ÷ steady). The hit-event count of the re-activations stays the steady one (provisional).
export function lingerReactivationLayer(hit, path, chargeBuff = null) {
  const flagged = hit.components.map((component, index) => component.lingerReactivation ? { component, key: `${component.key}#${index}` } : null).filter(Boolean);
  const share = hit.rate?.demolisherShare;
  if (!flagged.length || !(share > 0)) return null;
  const steady = flagged[0].component.hitsPerUse / share, seconds = flagged[0].component.lingerReactivation.lingerSeconds;
  const keys = path.parts.filter((part) => flagged.some((item) => item.key === part.key) || part.key === "deterioration:reactivated" || part.key.startsWith("deterioration:reactivated:tick")).map((part) => part.key);
  if (!(steady > 0) || !(seconds > 0) || !keys.length) return null;
  const buff = `lingering:${hit.setupKey ?? hit.key}`;
  const modifier = { source: flagged[0].component.lingerReactivation.source || hit.name, text: `re-activated entities held at the hit ÷ the steady ${Math.round(steady * 1e4) / 1e4}`, layer: "additional", parts: keys, steadyAmount: 0, amount: (world) => (buffStacks(world, buff) / steady - 1) * 100 };
  const joinFrames = hit.rate.lingerJoinFrames ?? 1, join = (stacks) => ({ kind: "delay", seconds: joinFrames / TICKS_PER_SECOND, effects: [{ kind: "buff", buff, seconds, stacks, maxStacks: Infinity, layered: true }] });
  return {
    path: { ...path, modifiers: [...(path.modifiers || []), modifier] },
    after: chargeBuff ? [] : [join(share)],
    onHit: chargeBuff ? [{ kind: "whenBuff", buff: chargeBuff, effects: [join(1)] }] : [],
    report: { key: "lingerReactivation", label: `${hit.name}: re-activated entities`, lines: [{ source: modifier.source, text: modifier.text, value: 0 }], events: `${chargeBuff ? "each use that consumes a charge adds one entity" : `each use adds ${Math.round(share * 1e4) / 1e4} entity`} ${joinFrames === 1 ? "a frame" : `${joinFrames} frames`} after its hit for ${Math.round(seconds * 1e4) / 1e4} s; the steady count ${Math.round(steady * 1e4) / 1e4}, none at engagement` }
  };
}

export function compilePlainProgram(planner, hits, staticPaths, readings = {}, ailmentProgram = null, layered = new Map(), bus = null, streams = []) {
  const paths = {}, actions = [], periodics = [], gauges = [], dots = [], layers = [], assumptions = [], handsSplit = new Map();
  const skillDots = (planner.skillDots || []).filter((dot) => plainDot(planner, dot));
  const dotFor = (setupKey) => skillDots.filter((dot) => dot.setupKey === setupKey);
  const placedDots = new Set();
  const placeDot = (dot) => {
    placedDots.add(dot);
    const effect = ailmentProgram?.dotEffect(dot);
    if (effect) return effect;
    const compiled = dotProgram(dot);
    paths[dot.key] = compiled.path;
    dots.push(compiled.spec);
    return compiled.effect;
  };
  // Demolisher Charges gained on your uses of a tagged skill (rate.demolisherChargeGains, src/demolisher-charge-gains.js; 10 T Hammer of Ash audit
  // G2): on a cast Demolisher skill whose charge runs live, each stream skill's use rolls the line's gate (record 168890: node 206, fixed interval)
  // and grants the charge (one held at most, a gain while one is held is lost). A stream skill this program does not place gains at its rate
  // from a periodic of its own (phase provisional).
  // One gate roll per stream use and gain line: a passing roll grants every live Demolisher skill its own charge (node 2230 addRank on
  // every skill with the Demolisher tag), so the effects of one line are one chance effect with a buff per skill.
  const demolisherLayers = new Map(), gainOnUse = new Map(), gainEffects = new Map();
  // The skills an Activation Medium: Demolisher casts on each charge gained (src/demolisher-events.js), where every charge of the build runs here.
  const listeners = planner.hitRateFacts?.demolisherEvents ? demolisherEventCasts(planner) : [];
  const castEvent = listeners.length ? "demolisher" : null;
  // The static streams (`streams`, placed by the caller: src/tick-ledger.js) with one rate of their own take it too, a bomb skill's throws among them.
  for (const hit of [...hits.filter((item) => plainUseKind(item) === "cast"), ...streams.filter((item) => oneEvenStream(item.rate))]) {
    const layer = demolisherLayer(planner, hit, layered.get(hit.key)?.path || staticPaths[hit.key], readings.demolisherOpening, castEvent && demolisherChargeOnLoop(hit) ? castEvent : null);
    if (!layer) continue;
    demolisherLayers.set(hit.key, layer);
    gauges.push(layer.gauge); layers.push(layer.report);
    const grant = { kind: "buff", buff: layer.buff, seconds: Infinity, stacks: 1, maxStacks: 1, ...(castEvent ? { event: castEvent } : {}) };
    for (const gain of hit.rate.demolisherChargeGains || []) {
      const gainKey = `demolisherGain:${gain.source}:${gain.text}`;
      const placed = (gain.streams || []).filter((stream) => hits.some((item) => item.setupKey === stream.setupKey && plainUseKind(item)));
      if (!gainEffects.has(gainKey)) {
        const effect = { kind: "chance", key: gainKey, probability: 1, gate: { fixedSeconds: gain.gateSeconds }, effects: [] };
        gainEffects.set(gainKey, effect);
        for (const stream of placed) gainOnUse.set(stream.setupKey, [...(gainOnUse.get(stream.setupKey) || []), effect]);
      }
      gainEffects.get(gainKey).effects.push(grant);
      const missing = (gain.streams || []).filter((stream) => !placed.includes(stream)).reduce((total, stream) => total + stream.usesPerSecond, 0);
      const share = gain.usesPerSecond > 0 ? missing / gain.usesPerSecond : 0;
      if (share > 0) periodics.push({ key: `demolisherGain:${hit.setupKey ?? hit.key}:${gain.source}`, actor: "player", label: `${hit.name}: Demolisher Charge from ${gain.source}`, intervalSeconds: 1 / (gain.chargesPerSecond * share), effects: [{ ...grant }] });
    }
  }
  const chargesOnLoop = new Set([...hits, ...streams].filter((hit) => demolisherLayers.has(hit.key)).map((hit) => hit.setupKey));
  const eventCasts = listeners.length && planner.hitRateFacts.demolisherEvents.skills.every((skill) => chargesOnLoop.has(skill.key)) ? listeners : [];
  if (eventCasts.length) layers.push({ key: "eventCasts", label: "Skills cast on a Demolisher Charge gained", lines: eventCasts.map((item) => ({ source: item.label, text: item.text, value: 0 })), events: "cast on the frame a charge is restored or gained, if a stored charge of the skill is ready (one timer, one back per cooldown; gate 0.1 s); each cast fixes its buff's level" });
  for (const hit of hits) {
    const kind = plainUseKind(hit), { rate } = hit;
    // The general layers' path (src/tick-layers.js): its parts and modifiers, and the events its uses and hits fire.
    const live = layered.get(hit.key) || null;
    let path = live?.path || staticPaths[hit.key];
    const demolisher = demolisherLayers.get(hit.key) || null;
    if (demolisher) path = demolisher.path;
    const lingering = lingerReactivationLayer(hit, path, demolisher?.buff);
    if (lingering) { path = lingering.path; layers.push(lingering.report); }
    paths[hit.key] = path;
    const onHit = [...(lingering?.onHit || []), ...(demolisher?.onHit || []), ...(live?.onHit || [])], onUse = [...(live?.onUse || []), ...(gainOnUse.get(hit.setupKey) || [])], after = [...(live?.after || []), ...(lingering?.after || [])];
    const strike = { kind: "hit", path: hit.key, ...(onHit.length ? { onHit } : {}) };
    const dotEffects = dotFor(hit.setupKey).filter((dot) => Math.abs(dot.applicationsPerSecond / rate.usesPerSecond - 1) < 1e-9).map(placeDot);
    const base = { key: `${hit.key}:use`, label: `${hit.name} uses`, actor: "player", ...timerField(readings) };
    const speedKey = live?.speedKey || null;
    if (kind === "cycle") {
      const steps = cycleSteps(hit, path, paths).map((step) => ({ ...step, ...(speedKey ? { useSeconds: { baseSeconds: step.useSeconds * rate.speedFactor, speed: speedKey } } : {}), effects: [...onUse, ...step.effects.map((effect) => effect.kind === "hit" && onHit.length ? { ...effect, onHit } : effect), ...after] }));
      actions.push({ ...base, steps });
      assumptions.push({ id: `tick:plain:${hit.setupKey}`, value: kind, text: `${hit.name}: a cycle of ${steps.length} attacks, each landing its own components at its end (the planner's step list and step times${rate.rotation ? ", stretched by its press share" : ""}${rate.multistrike?.rateFactor > 0 && rate.multistrike.rateFactor !== 1 ? `, hits × ${Math.round(rate.multistrike.rateFactor * 1e4) / 1e4} Multistrike` : ""}).` });
      // Rehan's Seething Spirit casts the Main Skill as its own actor: one full use of the Spirit's per-use damage on the skill's path, at
      // rehanSpirit.usesPerSecond. Like a cast kind with no firstUseSeconds, its first cast lands one interval in (1 ÷ its rate), then one
      // every interval (provisional: the Spirit's phase against your cycle is not traced). Its hits fire the layers' on-hit events; your own
      // use events (onUse) stay on your cycle, as the planner counts the Spirit's 1000074 uses apart (src/planner.js seethingSpiritUses).
      const spirit = hit.rehanSpirit;
      if (spirit?.modeled && spirit.usesPerSecond > 0) {
        const every = 1 / spirit.usesPerSecond, batch = usesPerPlacement(every);
        const count = spirit.perUse / ownPerUse(hit);
        actions.push({ key: `${hit.key}:spirit`, label: `Seething Spirit casts of ${hit.name}`, actor: "player", useSeconds: every * batch, ...timerField(readings), effects: repeatEffects([{ ...strike, count }], batch) });
        assumptions.push({ id: `tick:plain:${hit.setupKey}:spirit`, value: Math.round(spirit.usesPerSecond * 1e4) / 1e4, text: `${hit.name}: the Seething Spirit's ${Math.round(spirit.usesPerSecond * 1e4) / 1e4} casts/s as their own action, each ${Math.round(count * 1e4) / 1e4} × your cycle's damage, the first one interval in (phase provisional).` });
      }
    } else if (kind === "channel") {
      const count = 1 / rate.hitsPerUse, every = 1 / rate.hitsPerSecond, batch = usesPerPlacement(every);
      actions.push({ ...base, useSeconds: every * batch, ...batchedFirstUse(rate, every, batch), effects: repeatEffects([...onUse, { ...strike, ...(count !== 1 ? { count } : {}) }, ...after, ...dotEffects], batch) });
      assumptions.push({ id: `tick:plain:${hit.setupKey}`, value: kind, text: `${hit.name}: ${rate.hitsPerSecond} hits/s, one event per hit${rate.channelClimb ? "; its damage climbs with the channeled stacks from the start (src/channel-climb.js), its hit events keep the full channel's rate" : ""}.` });
    } else if (kind === "area") {
      const area = areaEffects(hit, path, readings.areaTicks ?? "planner", paths);
      const { batch, ...timing } = useTiming(hit, speedKey);
      actions.push({ ...base, ...timing, effects: repeatEffects([...onUse, ...(onHit.length ? area.effects.map((effect) => withOnHit(effect, onHit)) : area.effects), ...after, ...dotEffects], batch) });
      assumptions.push({ id: `tick:plain:${hit.setupKey}`, value: readings.areaTicks ?? "planner", text: `${hit.name}: the use lands a ${rate.autoRecast ? `${rate.autoRecast.lifeSeconds} s (recast replaces it) of a ${rate.terraDurationSeconds}` : rate.terraDurationSeconds} s area. ${area.text} (open question tick-area-ticks).` });
    } else {
      // Banishment's Steep Strike trigger (rate.steepRetrigger, src/skill-hit-model.js; 3 T Berserking audit G1): its triggered casts are their own
      // action, the first one Wait (0.2 s) after the skill's first use, each one triggered cast's damage (count = its per-use ÷ the path's), raising
      // the triggered use's events (1000069, 1000060); the skill's other uses keep the rest of its damage and their own use events. The triggered
      // casts keep a steady rate (the own casts' live Attack Speed does not move them on the loop; provisional).
      const retrigger = kind === "cast" && rate.steepRetrigger?.usesPerSecond > 0 && rate.steepRetrigger.perUse > 0 && hit.combat?.perUse > 0 && rate.usesPerSecond > rate.steepRetrigger.usesPerSecond ? rate.steepRetrigger : null;
      const own = retrigger ? { ...hit, rate: { ...rate, usesPerSecond: rate.usesPerSecond - retrigger.usesPerSecond } } : hit;
      const { batch, ...timing } = useTiming(own, speedKey);
      const spread = !retrigger && landsOverTime(hit) ? areaEffects(hit, path, readings.areaTicks ?? "planner", paths) : null;
      const strikes = spread ? spread.effects.map((effect) => onHit.length ? withOnHit(effect, onHit) : effect) : null;
      const ownCount = retrigger ? (hit.combat.dps - retrigger.usesPerSecond * retrigger.perUse) / (own.rate.usesPerSecond * hit.combat.perUse) : 1;
      // A use effect is the bus's (src/trigger-bus.js useEffectBySource): the other uses raise its other sources, the triggered casts its triggered one.
      // A layer's effect of your own uses (`ownUse`) is left out of the triggered casts.
      const bySource = (effect, triggered) => effect.kind === "use" && bus?.useEffectBySource ? bus.useEffectBySource(effect, triggered) : effect.ownUse && triggered ? null : effect;
      const ownOnUse = retrigger ? onUse.map((effect) => bySource(effect, false)).filter(Boolean) : onUse;
      const ownAction = { ...base, ...timing, effects: repeatEffects([...ownOnUse, ...(strikes || [retrigger ? { ...strike, count: ownCount } : strike]), ...after, ...dotEffects], batch) };
      actions.push(ownAction);
      const triggeredOnUse = onUse.map((effect) => bySource(effect, true)).filter(Boolean);
      // Banishment's triggered casts at `scale` of their rate (1 here; the hands split below scales them where the presses are queued).
      const steepAction = (scale) => {
        const every = 1 / (retrigger.usesPerSecond * scale), placed = usesPerPlacement(every), count = retrigger.perUse / hit.combat.perUse;
        return { key: `${hit.key}:steepRetrigger`, label: `${hit.name}: Banishment's triggered casts`, actor: "player", useSeconds: every * placed, ...(Number.isFinite(retrigger.firstUseSeconds) ? { firstUseSeconds: retrigger.firstUseSeconds + (placed - 1) * every } : {}), ...timerField(readings), effects: repeatEffects([...triggeredOnUse, { ...strike, count }, ...after], placed) };
      };
      if (retrigger) {
        actions.push(steepAction(1));
        assumptions.push({ id: `tick:plain:${hit.setupKey}:steepRetrigger`, value: Math.round(retrigger.usesPerSecond * 1e4) / 1e4, text: `${hit.name}: Banishment's Steep Strike trigger's ${Math.round(retrigger.usesPerSecond * 1e4) / 1e4} casts/s as their own action, each ${Math.round(retrigger.perUse / hit.combat.perUse * 1e4) / 1e4} × the path's per-use damage, the first ${retrigger.waitSeconds} s after the skill's first use (game affix ${retrigger.recipe}; provisional).` });
      }
      // The hands split (2026-11-24; read by src/tick-trigger-main.js, unused elsewhere): where a trigger-main skill (Vendetta) holds the
      // player's hands, only the uses that take them queue behind its casts. The uses that need no player time (rate.handsFree: outside
      // triggers on their own clocks) are their own actions, each from its own first use (the closed-form windows' schedule; the skill's
      // first use for one with none), raising the triggered use's events, on a path of their own on the skill's series (`handsFree`:
      // Leisurely Stroll's manual penalty skips it; the caller merges `paths`). Banishment's Steep Strike casts are rebuilt at a rate the caller sets (steepAt).
      const outside = (rate.handsFree?.parts || []).filter((part) => part.key === "outside" && part.usesPerSecond > 0);
      if (outside.length || retrigger) {
        let hands = ownAction;
        const free = [], freePaths = {};
        if (outside.length) {
          const outsideRate = outside.reduce((total, part) => total + part.usesPerSecond, 0), outsideDps = outside.reduce((total, part) => total + part.usesPerSecond * part.perUse, 0);
          const handsHit = { ...hit, rate: { ...rate, usesPerSecond: rate.usesPerSecond - (retrigger?.usesPerSecond || 0) - outsideRate } };
          const { batch: handsBatch, ...handsTiming } = useTiming(handsHit, speedKey);
          const handsCount = (hit.combat.dps - (retrigger ? retrigger.usesPerSecond * retrigger.perUse : 0) - outsideDps) / (handsHit.rate.usesPerSecond * hit.combat.perUse);
          const handsOnUse = onUse.map((effect) => bySource(effect, false)).filter(Boolean);
          hands = { ...base, ...handsTiming, effects: repeatEffects([...handsOnUse, Math.abs(handsCount - 1) > 1e-12 ? { ...strike, count: handsCount } : strike, ...after, ...dotEffects], handsBatch) };
          const freeKey = `${hit.key}:handsFree`;
          freePaths[freeKey] = { ...path, key: freeKey, source: path.source ?? path.key ?? hit.key, handsFree: true };
          outside.forEach((part, index) => {
            const every = 1 / part.usesPerSecond, placed = usesPerPlacement(every), count = part.perUse / hit.combat.perUse;
            const first = Number.isFinite(part.firstUseSeconds) && part.firstUseSeconds >= 0 ? part.firstUseSeconds : Number.isFinite(rate.firstUseSeconds) && rate.firstUseSeconds >= 0 ? rate.firstUseSeconds : null;
            free.push({ key: `${hit.key}:handsFree${index}`, label: `${hit.name}: ${part.source} (no player time)`, actor: "player", useSeconds: every * placed, ...(first !== null ? { firstUseSeconds: first + (placed - 1) * every } : {}), ...timerField(readings), effects: repeatEffects([...triggeredOnUse, { ...strike, path: freeKey, ...(Math.abs(count - 1) > 1e-12 ? { count } : {}) }, ...after, ...dotEffects], placed) });
          });
        }
        handsSplit.set(base.key, { hands, free, paths: freePaths, steep: retrigger ? { key: `${hit.key}:steepRetrigger`, freeShare: rate.handsFree?.steepFreeShare ?? 0, at: steepAction } : null });
      }
      assumptions.push({ id: `tick:plain:${hit.setupKey}`, value: kind, text: `${hit.name}: one use per ${Math.round(1e4 / rate.usesPerSecond) / 1e4} s, ${spread ? `its hits landing over their duration from the use's end (${spread.text})` : "the hit landing as the use ends"}${speedKey ? ", its use time read at the press from the live Cast Speed" : ""}${batch > 1 ? `; faster than one use per frame, so ${batch} uses land together every ${batch} intervals` : ""}.` });
    }
  }
  // A skill that only applies a DoT (Frost Terra): its casts, at the planner's rate.
  for (const dot of skillDots) {
    if (placedDots.has(dot) || hits.some((hit) => hit.setupKey === dot.setupKey) || staticPaths[`hit:${dot.setupKey}`]) continue;
    const effect = placeDot(dot), use = bus?.dotUseEffect ? bus.dotUseEffect(dot) : null;
    const every = 1 / dot.applicationsPerSecond, batch = usesPerPlacement(every);
    const first = Number.isFinite(dot.firstApplicationSeconds) ? { firstUseSeconds: dot.firstApplicationSeconds + (batch - 1) * every } : {};
    // Casts with uneven gaps (Gash, src/selena-dance.js gashCastPattern): a cycle of steps, each cast one gap after the one before it.
    if (dot.castPattern?.length) {
      const { castPattern } = dot, effects = use ? [use, effect] : [effect];
      actions.push({ key: `${dot.key}:use`, label: `${dot.name} casts`, actor: "player", useSeconds: castPattern.at(-1).gapSeconds, ...first, ...timerField(readings), effects, steps: castPattern.map((cast, index) => ({ useSeconds: castPattern.at(index - 1).gapSeconds, effects, label: `${dot.name} cast ${index + 1}` })) });
      continue;
    }
    actions.push({ key: `${dot.key}:use`, label: `${dot.name} casts`, actor: "player", useSeconds: every * batch, ...first, ...timerField(readings), effects: repeatEffects(use ? [use, effect] : [effect], batch) });
  }
  for (const dot of placedDots) assumptions.push({ id: `tick:plain:${dot.key}`, value: dot.durationSeconds, text: `${dot.name}: ${Math.round(dot.combat.steadyDps / dot.combat.uptime * 100) / 100} DPS while active, ${dot.areaLayers?.oneLayer ? `one ${dot.durationSeconds} s layer at a time, laid again by its Terra as soon as it ends for the ${Math.round(dot.areaLayers.areaSeconds * 100) / 100} s it stands (open question nether-grasp-area-layers)` : `${dot.durationSeconds} s from each application`}, first settling on the next tick.` });
  return { paths, actions, periodics, gauges, eventCasts, dots, layers, assumptions, handsSplit, demolisherLayers };
}

/** The engine's eventCasts of a planner result: each buff an Activation Medium: Demolisher casts (src/empower-buffs.js `eventCast`). */
function demolisherEventCasts(planner) {
  return (planner.empowerEffects?.entries || []).filter((entry) => entry?.active && entry.eventCast?.create && entry.euphoria?.onEvents).map(({ eventCast, skill }) => ({
    key: eventCast.buff, buff: eventCast.buff, event: eventCast.event, actor: "player", label: `${skill} (${eventCast.support})`, seconds: eventCast.durationSeconds, create: () => eventCast.create(eventCast.meanFactor ?? 1),
    text: `${eventCast.durationSeconds} s from each cast, ${eventCast.maxCharges} Max Charge${eventCast.maxCharges === 1 ? "" : "s"}, one back every ${eventCast.cooldownSeconds} s`
  }));
}
