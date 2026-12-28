// What lets you press a Mobility skill for a damage line (F1 of research/build-howling-gale-audit-2026-12-27.md, user-approved 2026-12-27):
//
// 1. Charges from channelling. "Mobility Skills gain 1 Charge for every 6 time(s) you channel" (record 801995904, Elegy of Immortality): node 613 counts
//    data type 1000072, one per channel loop step, and runs row 1 once per P1 of them, the rest carried; node 320 (curPercent 0, second 0, useTime 1)
//    puts one charge back on every equipped skill with the row's tag, up to its Max Charges (SS14 client 0x141c3b680, static). A stored charge has no
//    wait between two casts (0x141e06fa0). So such a skill can be pressed 1 ÷ its cooldown + the charges gained a second.
// 2. An Activation Medium whose event cannot happen on the build (Multistrike with nothing that Multistrikes, an event none of your skills raises). The
//    support only adds a trigger, so nothing triggers the skill and you press it yourself. Marked on the support (`idleTrigger`, the reason), which
//    src/press-schedule.js triggerOf passes over, so every reader of "triggered" agrees.
import { affixRecipe, tagName } from "./recipe-interpreter.js";
import { lineTriggerRows } from "./trigger-rows.js";
import { normalizePercentageText } from "./percentage-text.js";
import { amEventInterval } from "./activation-medium-events.js";
import { activationMediumUsesSkill } from "./activation-medium-use.js";

const CHANNEL_STEP = 1000072;
const round = (value) => Math.round(value * 10000) / 10000;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

// The number a recipe parameter ("p0") takes in a line, from the record's own text ("… every $P1$ time(s) …"), or null.
function parameterValue(template, text, name) {
  const names = [];
  const pattern = String(template ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\$\\?\+?-?P(\d+)\\\$/g, (_, index) => { names.push(`p${Number(index) - 1}`); return "([\\d.]+)"; });
  const match = clean(text).match(new RegExp(`^${pattern}$`, "i"));
  const at = names.indexOf(name);
  return match && at >= 0 ? Number(match[at + 1]) : null;
}

/** The lines that put charges back on your skills as you channel: [{ source, text, steps, charges, tag, record }]. */
export function channelChargeLines(modifierTexts = []) {
  return modifierTexts.flatMap((line) => {
    if (!line || line.origin === "derived" || line.lineEffect || !/\bCharge/i.test(String(line.text ?? ""))) return [];
    const record = lineTriggerRows(line)?.id, recipe = record ? affixRecipe(record) : null;
    const gate = (recipe?.r || []).flatMap((row) => row.g || []).find((item) => item.n === 320 && item.p?.curPercent === 0 && item.p?.second === 0 && Number(item.p?.useTime) > 0);
    const counter = (recipe?.r || []).flatMap((row) => row.e || []).find((item) => item.n === 613 && Number(item.p?.dataType) === CHANNEL_STEP);
    if (!gate || !counter) return [];
    const steps = typeof counter.p.value === "string" ? parameterValue(recipe.t, line.text, counter.p.value) : Number(counter.p.value);
    const tag = (gate.c || []).find((item) => item.n === 208)?.p?.tag;
    return steps > 0 ? [{ source: line.source, text: line.text, steps, charges: Number(gate.p.useTime), tag: tag ? tagName(tag) : null, record }] : [];
  });
}

/**
 * The charges a second those lines give a skill, at `stepsPerSecond` channel steps of yours: { perSecond, text, lines } or null. `tags` the skill's
 * tag names after its supports' changes.
 */
export function channelChargeGain(lines = [], tags = new Set(), stepsPerSecond = 0) {
  const own = lines.filter((line) => !line.tag || tags.has(line.tag));
  const perSecond = own.reduce((sum, line) => sum + stepsPerSecond * line.charges / line.steps, 0);
  if (!(perSecond > 0)) return null;
  return { perSecond, lines: own, text: `${round(perSecond)} charges a second from channelling (${own.map((line) => `${line.source}: ${line.charges} per ${line.steps} steps`).join(", ")}; ${round(stepsPerSecond)} steps/s)` };
}

/**
 * Why a setup's Activation Medium never fires on this build, from the hit pass's measured events: { support, reason } or null. `events`:
 * { multistrikeEventsPerSecond, amEvents() } (the second a function: measured only when a trigger asks for it). An event the build raises at a rate the
 * planner does not read, a timer, a Boss / Elite medium and one that needs your own state (hit, Life, movement) are never idle.
 */
export function idleTriggerOf(setup, { multistrikeEventsPerSecond = null, amEvents = () => null } = {}) {
  const support = (setup?.supports || []).find((item) => item.enabled !== false && /^Activation Medium:/.test(item.name || ""));
  if (!support || activationMediumUsesSkill(support.name)) return null;
  const triggers = (setup.supportEffects?.clauses || []).filter((clause) => clause.family === "trigger" && clause.support === support.name && clause.kind !== "eventSource" && clause.kind !== "eventDetail");
  const trigger = triggers[0];
  if (triggers.length !== 1) return null;
  if (trigger.kind === "maxMultistrike") return multistrikeEventsPerSecond === 0 ? { support: support.name, reason: "none of your skills Multistrikes, so it never triggers the skill: you press it yourself" } : null;
  if (trigger.kind !== "amEvent" || trigger.event === "burstFull") return null;
  const facts = amEvents(), read = amEventInterval(trigger, facts, setup.setupKey);
  if (!read || read.intervalSeconds !== null || facts?.unrated?.[trigger.event]?.length) return null;
  return { support: support.name, reason: `${read.text}, so it never triggers the skill: you press it yourself` };
}

/** Mark the idle triggers ({ setupKey: { support, reason } }) on the setups' supports, in place of each support object. */
export function markIdleTriggers(setups = [], idle = null) {
  if (!idle) return;
  for (const setup of setups) {
    const entry = idle[setup?.setupKey];
    if (entry) setup.supports = (setup.supports || []).map((support) => support.name === entry.support ? { ...support, idleTrigger: entry.reason } : support);
  }
}

/** The badges of an idle trigger's clauses: the trigger Inactive with its reason; the medium's cooldown line by whether it sets the presses. */
export function settleIdleTriggerBadges(setups = [], pressSkills = [], { multistrikeEventsPerSecond = null } = {}) {
  for (const setup of setups) {
    const support = (setup?.supports || []).find((item) => item.idleTrigger);
    if (!support) {
      // Activation Medium: Multistrike on a skill you do not press for a damage window: nothing Multistrikes, so its trigger is as idle (badge only, 2026-12-28).
      const idle = setup?.enabled !== false ? idleTriggerOf(setup, { multistrikeEventsPerSecond }) : null;
      for (const clause of idle ? setup.supportEffects?.clauses || [] : []) if (clause.support === idle.support && clause.family === "trigger") Object.assign(clause, { status: "Inactive", reason: "none of your skills Multistrikes, so it never triggers the skill", consumers: [] });
      continue;
    }
    const press = (pressSkills || []).find((item) => item.key === setup.setupKey);
    for (const clause of setup.supportEffects?.clauses || []) {
      if (clause.support !== support.name) continue;
      if (clause.family === "trigger") Object.assign(clause, { status: "Inactive", reason: support.idleTrigger, consumers: [] });
      else if (clause.family === "cooldown" && press?.kind === "pressed" && clause.status === "Not modeled") Object.assign(clause, press.cooldownBound ? { status: "Provisional", reason: "sets how often you can press it" } : { status: "No DPS effect", reason: "its cooldown does not set how often it is pressed here" });
    }
  }
}
