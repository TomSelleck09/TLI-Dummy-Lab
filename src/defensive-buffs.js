// Defensive Skills' own buffs on you (user rule 2026-11-15: "model any skills that have a build up time or don't have permanent
// uptime"; the user asked for Delayed Pain and the other Defensive skills). Before, a Defensive skill on the board counted as held
// while it was on the board (best case, no uptime model).
//
//   duration = the Split's add-buff duration (struct 428666, or 678530 on Frost Shield and Aegis of Fire; chunk 9: config_char_buff
//              holds no duration of its own) × (1 + the support Duration clauses + "Empower and Defensive Skill Effect Duration" +
//              general Skill Effect Duration) × Π additional: every Defensive buff record in the table carries tag 5100310, the tag
//              general Skill Effect Duration (attr 3402) is read on (src/empower-buffs.js buffTiming, the Empower rule);
//   cooldown = the Split header's cooldown (src/data/skills/skill-timing-ss13.generated.js) ÷ (1 + Σ Cooldown Recovery Speed) ÷ Π;
//   interval = its trigger: an Activation Medium on an interval (Preparation every N s, Rhythm), a Boss / Elite medium, Energy
//              Shield "whenever ready" at Max Energy Shield 0 (interval 0.1 s, esZero), Multistrike (Max Multistrike Count
//              events), an event medium (src/activation-medium-events.js amEventInterval: Spell Burst, Demolisher, …); else the
//              press rotation's interval when it is pressed (src/press-schedule.js: on its cooldown); else on its cooldown;
//   uptime   = min(1, duration ÷ max(interval, effective cooldown)) (the shared rule, user-confirmed 2026-10-12 for Activation
//              Medium: Boss).
// A trigger the planner has no rate for (a player-state, movement or unknown event) keeps the old reading, held (best case). The
// Sentry Defensive skill (Safeguard Ring) keeps the Sentry model's deployed share and the item-triggered copies (Dual Kismet: Twin
// Cities' alternation, "trigger Frost Shield and Delayed Pain on hit") keep their own readings (src/bing-traits.js heldDefensiveBuffs,
// src/empower-buffs.js item entries). Readers: Multi-Coupling Equation's Defensive count (src/unit-buff-set.js empowerTagShares) and
// the attribute pool's held-buff writes (src/unit-buff-writes.js, at the share), through the unit buff set's stage "defensive".
// Provisional: open question `defensive-buff-uptime` (the 678530 struct read as an add-buff, the timers independent of the Empower ones).
import { buffTiming } from "./empower-buffs.js";
import { amEventInterval } from "./activation-medium-events.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";
import { setupBoardTab } from "./magus-active-slot.js";
import { normalizePercentageText } from "./percentage-text.js";

// Name → { buff, seconds, split, struct }: the buff each Defensive skill's Split adds and for how long (game files, gamedata-2026-10-31
// SkillEditor/Split; scripts/skill-split-lib.mjs; tests/defensive-buffs.test.js re-reads them when the Splits are present).
export const DEFENSIVE_BUFF_SPLITS = Object.freeze({
  "Stoneskin": { buff: 10080, seconds: 6, split: 429792, struct: 428666 },
  "Frost Shield": { buff: 10140, seconds: 5, split: 771257, struct: 678530 },
  "Obscure": { buff: 10030, seconds: 6, split: 874092, struct: 428666 },
  "Forced Start": { buff: 10280, seconds: 5, split: 260350, struct: 428666 },
  "Aegis of Fire": { buff: 10310, seconds: 5, split: 367580, struct: 678530 },
  "Delayed Pain": { buff: 10430, seconds: 5, split: 586324, struct: 428666 },
  "Defensive Buffer": { buff: 10300, seconds: 5, split: 639252, struct: 428666 },
  "Brisk Wind": { buff: 10290, seconds: 5, split: 811743, struct: 428666 },
  // Prayer's Split searches an area for units tagged Synthetic Troop (struct 265239, tag 6000320) and adds the buff to them, where the others add
  // theirs to the caster: your Minions hold it, not you ("Synthetic Troop Minions restore …"; 2026-12-13).
  "Prayer": { buff: 10560, seconds: 6, split: 451765, struct: 428666, holder: "minions" },
  "Reform": { buff: 16140, seconds: 6, split: 507248, struct: 428666 }
});

const round = (value) => Math.round(value * 10000) / 10000;
const seconds = (value) => `${round(value)} s`;
const RATE_KINDS = new Set(["interval", "target", "maxMultistrike"]);

/**
 * The Defensive skills on the board and each one's buff uptime.
 * @param {object} p { setups, activeNames, modifierTexts, pressInputs (hitRateFacts.pressInputs.skills), amEvents (hitRateFacts.amEvents),
 *   multistrikeEventsPerSecond }
 * An entry with `holder` "minions" is a buff your Synthetic Troop Minions hold: it never joins your own buffs (src/unit-buff-set.js, Multi-Coupling
 * Equation's Defensive count) or your Effective HP.
 * @returns {Array<{ name, setupKey, buff, uptime, held, holder?, durationSeconds, cooldownSeconds, intervalSeconds, periodSeconds, cadence, reason, trigger }>}
 */
export function resolveDefensiveBuffs({ setups = [], activeNames = new Set(), modifierTexts = [], pressInputs = [], amEvents = null, multistrikeEventsPerSecond = null } = {}) {
  const out = [];
  const presses = new Map((pressInputs || []).filter((item) => item?.key).map((item) => [item.key, item]));
  for (const setup of setups) {
    if (!setup || setup.enabled === false || !activeNames.has(setup.name) || setup.role === "support" || !(setup.tags || []).includes("Defensive")) continue;
    if (String(setup.setupKey || "").startsWith("item-trigger") || setupBoardTab(setup) !== "skills") continue;
    const split = DEFENSIVE_BUFF_SPLITS[setup.name];
    if (!split || out.some((item) => item.name === setup.name)) continue;
    const clauses = setup.supportEffects?.clauses || [];
    const trigger = clauses.find((clause) => clause.family === "trigger" && clause.kind && clause.kind !== "eventSource" && clause.kind !== "eventDetail") || null;
    const base = { name: setup.name, setupKey: setup.setupKey, buff: split.buff, split: split.split, ...(split.holder ? { holder: split.holder } : {}) };
    const cooldownSeconds = Number(skillTimingSs13[setup.name]?.cooldown) || 0;
    // Unknown trigger kinds (a player state, movement, an unparsed event): no rate, so the old reading stays (held, best case).
    if (trigger && !RATE_KINDS.has(trigger.kind) && trigger.kind !== "amEvent") {
      out.push({ ...base, uptime: 1, held: true, cadence: "held (best case)", reason: `triggered by ${trigger.support || "its Activation Medium"} on an event the planner has no rate for: held while on the board (best case, no uptime model)` });
      continue;
    }
    let timing;
    if (trigger?.kind === "amEvent") {
      const plain = buffTiming({ name: setup.name, clauses: clauses.filter((clause) => clause.family !== "trigger"), modifierTexts, durationSeconds: split.seconds, cooldownSeconds });
      const event = amEventInterval(trigger, amEvents, setup.setupKey);
      if (event === undefined) { out.push({ ...base, uptime: 1, held: true, durationSeconds: plain.durationSeconds, cooldownSeconds: plain.cooldownSeconds, cadence: "held (best case)", reason: `triggered by ${trigger.support || "its Activation Medium"}: its event rate is not measured, so held (best case)` }); continue; }
      const period = event.intervalSeconds == null ? null : Math.max(event.intervalSeconds, plain.cooldownSeconds || 0);
      const uptime = period == null ? 0 : period > 0 ? Math.min(1, plain.durationSeconds / period) : 1;
      out.push({ ...base, uptime: round(uptime), uptimeExact: uptime, held: false, durationSeconds: plain.durationSeconds, cooldownSeconds: plain.cooldownSeconds, intervalSeconds: event.intervalSeconds == null ? null : round(event.intervalSeconds), periodSeconds: period == null ? null : round(period),
        trigger: trigger.support || null, cadence: period == null ? "not triggered" : `${seconds(plain.durationSeconds)} buff, triggered every ${seconds(period)}`,
        reason: period == null ? `triggered by ${trigger.support || "its Activation Medium"}: ${event.text}` : `uptime min(1, ${seconds(plain.durationSeconds)} ÷ max(${seconds(event.intervalSeconds)}, cooldown ${seconds(plain.cooldownSeconds || 0)})); ${trigger.support || "its Activation Medium"}: ${event.text}` });
      continue;
    }
    if (trigger) {
      timing = buffTiming({ name: setup.name, clauses, modifierTexts, durationSeconds: split.seconds, cooldownSeconds, multistrikeEventsPerSecond });
      const source = trigger.support || "its Activation Medium";
      const how = trigger.esZero ? `${source}: whenever ready at Max Energy Shield 0, every max(${trigger.interval} s, cooldown)` : `${source}: ${timing.cadence}`;
      out.push({ ...base, uptime: timing.uptime, uptimeExact: timing.uptimeExact, held: false, durationSeconds: timing.durationSeconds, cooldownSeconds: timing.cooldownSeconds, intervalSeconds: timing.triggerIntervalSeconds, periodSeconds: timing.periodSeconds, trigger: source,
        cadence: `${seconds(timing.durationSeconds)} buff, triggered every ${seconds(timing.periodSeconds)}`, reason: `uptime min(1, ${seconds(timing.durationSeconds)} ÷ ${seconds(timing.periodSeconds)}); ${how}` });
      continue;
    }
    timing = buffTiming({ name: setup.name, clauses, modifierTexts, durationSeconds: split.seconds, cooldownSeconds });
    const press = presses.get(setup.setupKey);
    if (press?.kind === "triggered") {
      // Triggered by something with no Activation Medium clause (a Tangle, Clockwork Core, a hit model's trigger): no rate here.
      out.push({ ...base, uptime: 1, held: true, durationSeconds: timing.durationSeconds, cooldownSeconds: timing.cooldownSeconds, cadence: "held (best case)", reason: `${press.reason}; no rate for that trigger, so held (best case)` });
      continue;
    }
    const pressed = press?.kind === "pressed" && press.intervalSeconds > 0 ? press.intervalSeconds : null;
    const period = Math.max(pressed ?? 0, timing.cooldownSeconds ?? 0) || timing.durationSeconds;
    const uptime = period > 0 ? Math.min(1, timing.durationSeconds / period) : 1;
    out.push({ ...base, uptime: round(uptime), uptimeExact: uptime, held: false, durationSeconds: timing.durationSeconds, cooldownSeconds: timing.cooldownSeconds, intervalSeconds: pressed == null ? null : round(pressed), periodSeconds: round(period),
      cadence: `${seconds(timing.durationSeconds)} buff, cast every ${seconds(period)}`,
      reason: `uptime min(1, ${seconds(timing.durationSeconds)} ÷ ${seconds(period)}); ${pressed != null ? `pressed every ${seconds(pressed)} (${press.reason})` : `cast whenever its ${seconds(timing.cooldownSeconds || 0)} cooldown is ready (best case)`}` });
  }
  return out;
}

/**
 * The Defensive skills an effect casts at random (Miraculous Gain's Frost Shield and Aegis of Fire, src/miraculous-gain.js) join the list at the share of the
 * time their buff is up, with no cooldown, press or support of their own. The buff is one: with a copy on the board it is up when either is (read as
 * independent; the board copy's level is kept). `up(seconds)` the share for a buff of that duration, `levelOf(name)` the cast's level.
 */
export function addRandomDefensiveBuffs(entries, { names = [], source, up, levelOf, modifierTexts = [] }) {
  for (const name of names) {
    const split = DEFENSIVE_BUFF_SPLITS[name];
    if (!split) continue;
    const { durationSeconds } = buffTiming({ name, modifierTexts, durationSeconds: split.seconds, item: { intervalSeconds: 1, source } });
    const share = up(durationSeconds), board = entries.find((entry) => entry.name === name);
    if (board) {
      const uptime = 1 - (1 - (Number(board.uptimeExact ?? board.uptime) || 0)) * (1 - share);
      Object.assign(board, { uptime: round(uptime), uptimeExact: uptime, reason: `${board.reason}; also cast by ${source} (up ${round(share * 100)}% of the time by itself)` });
      continue;
    }
    entries.push({ name, setupKey: `item-trigger-random:${name}`, buff: split.buff, split: split.split, uptime: round(share), uptimeExact: share, held: false, level: levelOf(name), durationSeconds, cooldownSeconds: null, cadence: `${seconds(durationSeconds)} buff, cast at random by ${source}`, reason: `cast at random by ${source}: up ${round(share * 100)}% of the time (provisional)` });
  }
  return entries;
}

/**
 * The Defensive skills an item casts on its own clock (Scutum Flash, src/constellation-flash.js): every `everySeconds` from the first frame, no cooldown,
 * press or support of their own. One buff with a copy on the board, as above. `casts`: [{ name, level }].
 */
export function addItemDefensiveBuffs(entries, { casts = [], source, everySeconds, modifierTexts = [] }) {
  for (const { name, level } of casts) {
    const split = DEFENSIVE_BUFF_SPLITS[name];
    if (!split) continue;
    const { durationSeconds } = buffTiming({ name, modifierTexts, durationSeconds: split.seconds, item: { intervalSeconds: everySeconds, source } });
    const share = Math.min(1, durationSeconds / everySeconds), board = entries.find((entry) => entry.name === name);
    if (board) {
      const uptime = 1 - (1 - (Number(board.uptimeExact ?? board.uptime) || 0)) * (1 - share);
      Object.assign(board, { uptime: round(uptime), uptimeExact: uptime, reason: `${board.reason}; also cast by ${source} every ${everySeconds} s (up ${round(share * 100)}% of the time by itself)` });
      continue;
    }
    entries.push({ name, setupKey: `item-trigger:flash:${name}`, buff: split.buff, split: split.split, ...(split.holder ? { holder: split.holder } : {}), uptime: round(share), uptimeExact: share, held: false, level, durationSeconds, cooldownSeconds: null, intervalSeconds: everySeconds, periodSeconds: everySeconds, cadence: `${seconds(durationSeconds)} buff, cast by ${source} every ${seconds(everySeconds)}`, reason: `uptime min(1, ${seconds(durationSeconds)} ÷ ${seconds(everySeconds)}); cast by ${source}` });
  }
  return entries;
}

/** "Every N s, alternate between gaining Lv. L <A> and <B> for D s" (Dual Kismet: Twin Cities). */
export const ALTERNATING_BUFFS_LINE = /^Every ([\d.]+) ?s, alternate between gaining Lv\. (\d+) (.+?) and (.+?) for ([\d.]+) ?s\.?$/i;
/**
 * The Defensive Skill buffs an item alternates on you, for Effective HP alone (2026-12-30): one is gained every N s, so each comes every 2 N s and
 * lasts the printed D s, at the printed level (no level or duration line of yours). They stay out of planner.defensiveBuffs: Multi-Coupling
 * Equation counts them by itself (src/bing-traits.js heldDefensiveBuffs), and the unit buff set would count them a second time.
 * @returns {Array<{ name, buff, level, uptime, source, cadence }>}
 */
export function alternatingDefensiveBuffs(modifierTexts = []) {
  const out = [];
  for (const line of modifierTexts) {
    const match = line?.origin === "derived" ? null : normalizePercentageText(String(line?.text ?? "")).replace(/\s+/g, " ").trim().match(ALTERNATING_BUFFS_LINE);
    if (!match) continue;
    const period = 2 * Number(match[1]), duration = Number(match[5]);
    if (!(period > 0) || !(duration > 0)) continue;
    for (const name of [match[3], match[4]]) {
      const split = DEFENSIVE_BUFF_SPLITS[name];
      if (split && !split.holder) out.push({ name, buff: split.buff, level: Number(match[2]), uptime: Math.min(1, duration / period), source: line.source, cadence: `${seconds(duration)} buff, gained every ${seconds(period)}` });
    }
  }
  return out;
}

/**
 * Badges (Rosa bug report check 2026-12-07): a support's Duration clause on a Defensive skill whose buff this module times (its duration read by
 * buffTiming: Extended Duration, an Activation Medium's "+X% additional Duration") sets that buff's uptime, which Effective HP
 * (src/effective-hp.js defensiveBuffDefence) and the Defensive buff counters read: In calc there. A buff held with no rate keeps its badge.
 * Mutates the setups' clause statuses in place (after resolveDefensiveBuffs, from src/planner.js).
 */
export function settleDefensiveDurationBadges(entries = [], setups = []) {
  for (const entry of entries || []) {
    // Aegis of Fire keeps its badge: Effective HP holds it up best case (src/aegis-of-fire.js), not at this uptime.
    if (entry.held !== false || !Number.isFinite(entry.durationSeconds) || entry.name === "Aegis of Fire") continue;
    const setup = (setups || []).find((item) => item?.setupKey === entry.setupKey);
    for (const clause of setup?.supportEffects?.clauses || []) {
      if (clause.family !== "duration" || !Number.isFinite(clause.value) || clause.status === "In calc") continue;
      if (entry.holder) { Object.assign(clause, { status: "No DPS effect", reason: `${entry.name}'s buff lasts ${seconds(entry.durationSeconds)} (${entry.cadence}) on your Synthetic Troop Minions: it restores their Life, which is not modeled` }); continue; }
      Object.assign(clause, { status: "In calc", reason: `read by src/defensive-buffs.js: ${entry.name}'s buff lasts ${seconds(entry.durationSeconds)} (${entry.cadence}), uptime ${round(entry.uptime * 100)}%; Effective HP reads it`, consumers: [...new Set([...(clause.consumers || []), "defensive-buffs"])] });
    }
  }
}
