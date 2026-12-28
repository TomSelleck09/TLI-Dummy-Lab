// Terrain of Malice: a curse cast as an area (user decision 2026-12-07, research/vulnerability-terrain-uptime-2026-12-07.md, its client
// trace). Records (proven): Terrain of Malice's affix 135380 (node 232 mode 2) makes the supported curse use Split slot 2 of its own stone
// (Vulnerability 254417, Timid 513730, Ominous 990565, Scorch 656062, Entangled Pain 706353, Biting Cold 715445, Electrocute 690890,
// Corruption 842011, Blind 271034): a header cooldown of 8 s and a buff area (struct 984206) lasting 5 s × the calculator 634254 (attr 3402
// on [this skill, 5100310 Skill Effect, 5100301 Curse]) that holds the curse buff with duration −1 (no timer of its own) on enemies inside,
// removed when they leave. The SS14 client's teardown (0x141d4fc20, reached from every entity destruction through 0x141d6a4a0 and the
// buff-area queue 0x141d69b60 → 0x141eda280) removes the layers the area recorded, so the curse is on the dummy only while the area lives,
// with no linger (reason 1, 0x141d6c0a0). Inferred, open question terrain-curse-area-end: I-1 the area entity is destroyed when its
// duration ends; I-2 the component is still alive when the buff-area system drains its queue (else the curse would stay: today's held
// reading).
//
//   D = 5 s × (1 + Σ increased Duration that reaches the area) × Π (1 + additional): the setup's support Duration clauses (Extended Duration,
//       record 101010466: attr 3402 mod 3 on [this skill, 5100310]), general Skill Effect Duration (attr 3402, no tag; "Additional" the mod 4
//       form) and Curse Duration (record 101010077: attr 3402 on the Curse tag). "Empower and Defensive Skill Effect Duration" does not reach a
//       curse (its tag is not in the area's query);
//   cooldown = 8 s ÷ (1 + Σ Cooldown Recovery Speed) ÷ Π additional (the setup's cooldown clauses and the plain lines);
//   P = max(the trigger's interval, the cooldown): Preparation's node 206 (record 80629904, 8 s from Lv20, no Cooldown Recovery flag),
//       Activation Medium: Preparation its rolled interval, an event medium its event interval (src/activation-medium-events.js), a trigger
//       the planner has no rate for whenever the cooldown is ready (best case); with no trigger it is pressed every max(cooldown, D)
//       (src/press-schedule.js);
//   uptime u = min(1, D ÷ P). Skills start ready (user decision 2026-10-22): the first cast at engagement (Preparation and the "Always
//       attempts" mediums), else one trigger interval in.
// Readers: src/planner.js (the curse's own value × u in the sustained figure, a periodic timed part for the windows and the 60 s recount;
// the Cursed state's share), src/tick-layers.js curseLayer (the area on the loop), src/skill-uptime.js and src/skill-coverage.js (displays).
import { buffTiming } from "./empower-buffs.js";
import { amEventInterval } from "./activation-medium-events.js";
import { normalizePercentageText } from "./percentage-text.js";
import { setupBoardTab } from "./magus-active-slot.js";

export const TERRAIN_SUPPORT = "Terrain of Malice";
export const TERRAIN_AREA_SECONDS = 5;
export const TERRAIN_COOLDOWN_SECONDS = 8;
// Name → the slot-2 Split and the curse buff its area holds (gamedata-2026-10-31 SkillEditor/Split; every header cd 8, the area 5 s).
export const TERRAIN_CURSE_SPLITS = Object.freeze({
  "Vulnerability": { split: 254417, buff: 16060 },
  "Timid": { split: 513730, buff: null },
  "Ominous": { split: 990565, buff: null },
  "Scorch": { split: 656062, buff: 16080 },
  "Entangled Pain": { split: 706353, buff: 16110 },
  "Biting Cold": { split: 715445, buff: 16090 },
  "Electrocute": { split: 690890, buff: 16070 },
  "Corruption": { split: 842011, buff: 16100 },
  "Blind": { split: 271034, buff: 16120 }
});

const round = (value) => Math.round(value * 10000) / 10000;
const seconds = (value) => `${round(value)} s`;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
const SKILL_EFFECT_DURATION = /^(Additional )?([+-]?[\d.]+)% Skill Effect Duration$/i;
const CURSE_DURATION = /^(Additional )?([+-]?[\d.]+)% (additional )?Curse (?:Skill )?Duration$/i;
const DURATION_TEXT = /Duration$/i;
const RATE_KINDS = new Set(["interval", "target", "maxMultistrike"]);

const enabledSupports = (setup) => (setup?.supports || []).filter((support) => support && support.enabled !== false);
/** A curse setup whose enabled supports include Terrain of Malice. */
export const hasTerrainOfMalice = (setup) => enabledSupports(setup).some((support) => support.name === TERRAIN_SUPPORT);

/** The lines that reach the area's duration: { source, text, value, additional }. */
export function terrainDurationLines(clauses = [], modifierTexts = []) {
  const lines = clauses.filter((clause) => clause.family === "duration" && Number.isFinite(clause.value)).map((clause) => ({ source: clause.source || clause.support, text: clause.text, value: clause.value, additional: Boolean(clause.additional) }));
  for (const line of modifierTexts) {
    const text = clean(line.text);
    const general = text.match(SKILL_EFFECT_DURATION);
    if (general) { lines.push({ source: line.source, text: line.text, value: Number(general[2]) * (line.multiplier ?? 1), additional: Boolean(general[1]) }); continue; }
    const curse = text.match(CURSE_DURATION);
    if (curse) lines.push({ source: line.source, text: line.text, value: Number(curse[2]) * (line.multiplier ?? 1), additional: Boolean(curse[1] || curse[3]) });
  }
  return lines;
}

/** The area's duration factor from its lines: (1 + Σ increased) × Π (1 + additional). */
export const terrainDurationFactor = (lines) => Math.max(0, 1 + lines.filter((line) => !line.additional).reduce((sum, line) => sum + line.value, 0) / 100)
  * lines.filter((line) => line.additional).reduce((product, line) => product * (1 + line.value / 100), 1);
const durationOf = (lines) => TERRAIN_AREA_SECONDS * terrainDurationFactor(lines);

/** Whether a "+X% Curse Duration" line moves a Terrain curse's share of the time: up part of it, or up all of it only with the line. Null: not such a line. */
export function curseDurationMoves(text, terrainCurses = []) {
  if (!CURSE_DURATION.test(clean(text))) return null;
  return terrainCurses.some((entry) => {
    const at = entry.durationLines.findIndex((line) => clean(line.text) === clean(text));
    if (at < 0 || !(entry.durationLines[at].value !== 0)) return false;
    return entry.uptimeExact < 1 || entry.durationSeconds * terrainDurationFactor(entry.durationLines.filter((_, index) => index !== at)) / terrainDurationFactor(entry.durationLines) < Math.max(entry.intervalSeconds ?? 0, entry.cooldownSeconds) - 1e-9;
  });
}

/**
 * Every enabled board curse supported by Terrain of Malice, with its area's uptime on the dummy.
 * @param {object} p { setups, activeNames, modifierTexts, pressInputs (hitRateFacts.pressInputs.skills), amEvents (hitRateFacts.amEvents),
 *   multistrikeEventsPerSecond }
 * @returns {Array<{ name, setupKey, split, buff, durationSeconds, cooldownSeconds, intervalSeconds, periodSeconds, uptime, uptimeExact,
 *   firstSeconds, trigger, cadence, reason, durationLines }>}
 */
export function resolveTerrainCurses({ setups = [], activeNames = null, modifierTexts = [], amEvents = null, multistrikeEventsPerSecond = null } = {}) {
  const out = [];
  for (const setup of setups) {
    if (!setup || setup.enabled === false || setup.role === "support" || !(setup.role === "curse" || (setup.tags || []).includes("Curse"))) continue;
    if (activeNames && !activeNames.has(setup.name)) continue;
    if (String(setup.setupKey || "").startsWith("item-trigger") || setupBoardTab(setup) !== "skills") continue;
    if (!hasTerrainOfMalice(setup) || out.some((item) => item.name === setup.name)) continue;
    const record = TERRAIN_CURSE_SPLITS[setup.name] || null;
    const clauses = setup.supportEffects?.clauses || [];
    const durationLines = terrainDurationLines(clauses, modifierTexts);
    const durationSeconds = durationOf(durationLines);
    // The cooldown and the trigger from the shared buff timing (src/empower-buffs.js), its own duration lines left out (read above).
    const timing = buffTiming({ name: setup.name, clauses: clauses.filter((clause) => clause.family !== "duration"), modifierTexts: modifierTexts.filter((line) => !DURATION_TEXT.test(clean(line.text))),
      durationSeconds, cooldownSeconds: TERRAIN_COOLDOWN_SECONDS, multistrikeEventsPerSecond });
    const cooldownSeconds = timing.cooldownSeconds ?? TERRAIN_COOLDOWN_SECONDS;
    const trigger = clauses.find((clause) => clause.family === "trigger" && clause.kind && clause.kind !== "eventSource" && clause.kind !== "eventDetail") || null;
    const base = { name: setup.name, setupKey: setup.setupKey, split: record?.split ?? null, buff: record?.buff ?? null, durationSeconds: round(durationSeconds), cooldownSeconds: round(cooldownSeconds), durationLines,
      ...(record ? {} : { note: `${setup.name}'s slot-2 Split is not in the table: read as the other curses' (8 s cooldown, 5 s area)` }) };
    let intervalSeconds = null, periodSeconds, firstSeconds, how;
    if (trigger?.kind === "amEvent") {
      const event = amEventInterval(trigger, amEvents, setup.setupKey);
      if (event?.intervalSeconds > 0) {
        intervalSeconds = event.intervalSeconds;
        periodSeconds = Math.max(intervalSeconds, cooldownSeconds);
        firstSeconds = intervalSeconds;
        how = `${trigger.support || "its Activation Medium"}: ${event.text}`;
      } else {
        periodSeconds = cooldownSeconds;
        firstSeconds = 0;
        how = `${trigger.support || "its Activation Medium"}: ${event?.text || "no event rate measured"}, so cast whenever its cooldown is ready, the first at engagement (best case)`;
      }
    } else if (trigger && RATE_KINDS.has(trigger.kind) && timing.triggerIntervalSeconds > 0) {
      intervalSeconds = timing.triggerIntervalSeconds;
      periodSeconds = Math.max(intervalSeconds, cooldownSeconds);
      firstSeconds = trigger.startsReady ? 0 : intervalSeconds;
      how = `${trigger.support || "its Activation Medium"} every ${seconds(intervalSeconds)}${trigger.support === "Preparation" ? " (node 206, no Cooldown Recovery flag)" : ""}`;
    } else if (trigger) {
      // A trigger the planner has no rate for (a player state, stopping): cast whenever its cooldown is ready (best case).
      periodSeconds = cooldownSeconds;
      firstSeconds = 0;
      how = `${trigger.support || "its Activation Medium"} on an event the planner has no rate for: cast whenever its cooldown is ready, the first at engagement (best case)`;
    } else {
      // No trigger: pressed when the curse lapses and the cooldown is ready (src/press-schedule.js), the first press at engagement.
      periodSeconds = Math.max(cooldownSeconds, durationSeconds);
      firstSeconds = 0;
      how = `pressed every max(cooldown ${seconds(cooldownSeconds)}, area ${seconds(durationSeconds)})`;
    }
    const uptimeExact = periodSeconds > 0 ? Math.min(1, durationSeconds / periodSeconds) : 1;
    out.push({ ...base, intervalSeconds: intervalSeconds == null ? null : round(intervalSeconds), periodSeconds: round(periodSeconds), uptime: round(uptimeExact), uptimeExact, firstSeconds: round(firstSeconds),
      trigger: trigger?.support || null, startsReady: firstSeconds === 0,
      cadence: `a ${seconds(durationSeconds)} area every ${seconds(periodSeconds)}`,
      reason: `Terrain of Malice: the curse holds while its area lives, uptime min(1, ${seconds(durationSeconds)} ÷ max(${intervalSeconds == null ? "" : `${seconds(intervalSeconds)}, `}cooldown ${seconds(cooldownSeconds)})) = ${round(uptimeExact * 100)}%; ${how} (provisional, open question terrain-curse-area-end)` });
  }
  return out;
}

/** The reason of a Terrain curse something else casts than its own support or your key (Sage's Pungent Stimulant Salt, src/salt-casts.js): same area, same period. */
export const terrainCastBy = (entry, caster) => { entry.reason = entry.reason.replace(/%; .* \(provisional, open question terrain-curse-area-end\)$/, `%; cast by ${caster} (provisional, open question terrain-curse-area-end)`); return entry; };

/** The tick of a Terrain curse's first cast on the loop: a trigger fires on the first tick it is ready (tick 1 at engagement; src/tick-engine.js). */
export const terrainCastFrame = (entry) => Math.max(1, Math.ceil((entry?.firstSeconds || 0) * 30 - 1e-9));
/** The schedule of a Terrain curse on the dummy for src/timed-effects.js: periodic, D of every P, from its first cast's tick (so the windows and
 * the 60 s recount see the area on the frames the loop's state buff holds it: D × 30 frames, the last partial frame rounded up). */
export const terrainCurseSchedule = (entry, delaySeconds = 0) => ({ kind: "periodic", durationSeconds: Math.max(0, entry.durationSeconds - delaySeconds), periodSeconds: entry.periodSeconds, startSeconds: terrainCastFrame(entry) / 30 + delaySeconds });

/** How long each number of these Terrain curses is up at once (index: how many; `of`: the whole), read on 1/30 s frames over 600 s. */
function terrainCounts(live) {
  if (live.length === 1) return { counts: [1 - live[0].uptimeExact, live[0].uptimeExact], of: 1 };
  const frames = 30 * 600, counts = new Array(live.length + 1).fill(0);
  for (let frame = 0; frame < frames; frame++) {
    const time = frame / 30;
    counts[live.filter((entry) => { const start = entry.firstSeconds || 0; if (time < start) return false; const phase = (time - start) % entry.periodSeconds; return phase < entry.durationSeconds; }).length] += 1;
  }
  return { counts, of: frames };
}

/** The share of time the dummy is Cursed by the Terrain curses alone (their union). */
export function terrainUnionShare(entries = []) {
  const live = entries.filter((entry) => entry && entry.durationSeconds > 0);
  if (!live.length) return 0;
  if (live.some((entry) => entry.uptimeExact >= 1)) return 1;
  const { counts, of } = terrainCounts(live);
  return counts.slice(1).reduce((sum, count) => sum + count, 0) / of;
}

/**
 * The curses on the dummy over the time it is Cursed, as [count, share of that time] (a line that multiplies per curse needs each count on its own): `held`
 * curses that stay, and the Terrain curses up part of the time. `always`: something else keeps it Cursed for good, so no curse of these up counts too.
 */
export function curseCounts(held, entries = [], always = false) {
  const live = entries.filter((entry) => entry && entry.durationSeconds > 0 && entry.uptimeExact < 1);
  if (!live.length) return [[held, 1]];
  const counts = terrainCounts(live).counts.map((time, count) => [held + count, time]).filter(([count, time]) => time > 0 && (always || count > 0));
  const total = counts.reduce((sum, [, time]) => sum + time, 0);
  return counts.map(([count, time]) => [count, time / total]);
}
