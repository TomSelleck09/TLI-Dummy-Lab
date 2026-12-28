// Per-cast consumption cores (core audit batch B3, research/core-talents-audit-2026-10-18.md §5 / §6 Q5, Q14): a core that
// consumes a stack or a state when the Main Skill is cast.
//
//   Thunderclap      (Assassin; game talent 24001400, node 623 + node 624 on attr 51081): a Main Skill cast that finds an
//                    Agility Blessing stack consumes 1 and deals +35% additional Lightning Damage.
//   Stab In The Back (Lich; talent 54001400, node 302 removes buff 220): a Main Skill cast while Blur is active ends Blur and
//                    deals +30% additional damage.
//   Waiting Attack   (Bladerunner; talent 22001100, node 623, cooldown 8 s): every 8 s all Agility stacks are consumed;
//                    +5% additional damage per stack consumed for the next 8 s.
//
// Readings (user-confirmed 2026-10-18, "use your recommendations"):
//   Q5  the share of Main Skill casts that find a stack = min(1, stack gain rate ÷ Main Skill cast rate);
//   Q14 Waiting Attack: the consumed Agility's own effect is lost while it is consumed (the held stacks rebuild from 0 after
//       each consumption, so their time average is what Agility's own effect and the per-stack lines see).
// Thunderclap follows Q5 on both sides too: when the gain rate keeps up with the casts the stacks stay at max. Otherwise (chunk 4,
// 2026-11-01; game record 343729984: node 623 runs only on the cast, trigger 1000069 on the Main Skill) a gained stack is held until the
// next cast, half a cast interval on average: gain ÷ (2 × casts) stacks held. This replaces "none held".
// Stab In The Back (game record 112064: node 302 removes buff 220 on the same trigger): Blur is gone from each Main Skill cast until the
// next gain, so its own effects hold blurHeldShare of the time. Blur's damage sources take that share (src/planner.js).
// A Mobility Skill's Agility: the skill used on cooldown (the Mobility best case, user rule 2026-10-14), each use one gain.
//
// Gain rates come from the existing models; a source whose rate is not modeled is named, never guessed. Pure module.

import { gainNeedsDummy, periodicGainStream } from "./blessing-layers.js";
import { stabBlurCycle } from "./stab-blur-cycle.js";

const round = (value) => Math.round(value * 10000) / 10000;
const num = (value) => Number(String(value).replace(/[()]/g, ""));
export const WAITING_ATTACK_SECONDS = 8;

/**
 * Stab In The Back: the share of the time Blur is held when every Main Skill cast ends it. Gains keeping up: Blur is back half a gain
 * interval after each cast (1 − casts ÷ (2 × gains)); gains behind the casts: each Blur lasts half a cast interval (gains ÷ (2 × casts)).
 * Even gain and cast spacing is read (provisional); the tick engine replaces this average.
 */
export function blurHeldShare(gainPerSecond, castsPerSecond) {
  if (!(castsPerSecond > 0) || !Number.isFinite(gainPerSecond)) return 1;
  if (!(gainPerSecond > 0)) return 0;
  return gainPerSecond >= castsPerSecond ? 1 - castsPerSecond / (2 * gainPerSecond) : gainPerSecond / (2 * castsPerSecond);
}

/** Q5: the share of casts that find a stack (user-confirmed 2026-10-18). Null when the gain rate is unknown. */
export function consumptionShare(gainPerSecond, castsPerSecond) {
  if (gainPerSecond == null || !Number.isFinite(castsPerSecond)) return null;
  if (!(castsPerSecond > 0)) return 0;
  return Math.max(0, Math.min(1, gainPerSecond / castsPerSecond));
}

// One gain source's rate (stacks per second), or { unmodeled } with the reason. `facts` is the planner's measured hit pass
// (null on the measuring pass: a hit-driven rate is then held at its interval cap, as the other rate-driven effects are).
// A source the planner bound to its game record (`source.record`, src/blessing-gain-records.js, 2026-12-10) is read from the record's
// rows: the trigger names the event whose rate counts, gate 188 the chance, gate 206 the interval, the once-per-frame flag caps the events
// at one a frame (30 a second) on the dummy, node 301's `num` the stacks; numbers the recipe table leaves unbound read the line's text.
// Without a record (the browser before the table loads, a planner-made line) the text reading below stays.
const FRAMES_PER_SECOND = 30;
const textChance = (text) => { const match = text.match(/([\d.]+) ?% (?:chance|for)/i); return match ? num(match[1]) : null; };
const textInterval = (text) => { const match = text.match(/Interval: ?([\d.]+) ?s/i); return match ? num(match[1]) : null; };
const textStacks = (text) => Number(text.match(/(\d+) stacks?(?:\(s\))? of/i)?.[1]) || 1;
// Triggers with no event the planner rates on the dummy, with the reason (src/recipe-interpreter.js TRIGGERS).
const UNRATED_TRIGGERS = Object.freeze({
  1000010: { reason: "on defeat: no enemy is defeated on the training dummy", notOnDummy: true },
  1000036: { reason: "on Evasion: the training dummy never attacks", notOnDummy: true },
  1000110: { reason: "when a Blessing is gained: the rate of the other Blessing gains is not read here" },
  1000111: { reason: "when any Blessing is gained: the rate of the other Blessing gains is not read here" }
});
function recordRowRate(row, text, facts, maxStacks, sourceRate = null) {
  const stacks = row.stacks === "max" ? maxStacks : row.stacksUnbound ? textStacks(text) : row.stacks;
  const chancePercent = row.chancePercent ?? (row.chanceUnbound ? textChance(text) : 100);
  const chance = chancePercent === null ? NaN : chancePercent / 100;
  const interval = row.cooldownSeconds ?? (row.cooldownUnbound ? textInterval(text) : null);
  if (row.minion) return { unmodeled: "a gain on your Minions' damage: the Minions' event rate is not read here" };
  if (UNRATED_TRIGGERS[row.trigger]) return { unmodeled: UNRATED_TRIGGERS[row.trigger].reason, ...(UNRATED_TRIGGERS[row.trigger].notOnDummy ? { notOnDummy: true } : {}) };
  // A gate this reader does not name, or a target tag on the trigger, is never rated in full: the row stays unmodeled with it named. Gate 290
  // on 1000303 (the Spell Burst charge, resource 11) is that trigger's own condition.
  const unread = (row.unknownGates || []).filter((gate) => !(gate === 290 && row.trigger === 1000303));
  if (unread.length) return { unmodeled: `gate ${unread.join(", ")} on its row is not read here` };
  if ((row.others || []).length) return { unmodeled: `the trigger's target tags ${row.others.join(", ")} are not read here` };
  if (!Number.isFinite(chance) || !(stacks > 0)) return { unmodeled: "its chance or stacks could not be read" };
  const share = row.share ?? 1, per = stacks * share;
  const shareText = share < 1 ? `, one of ${round(1 / share)} Blessings at random (bAverage)` : "";
  if (row.trigger === null) {
    // A distance collector (node 612, data type 10000100) runs the row every N m moved: the source is available only while moving (the
    // Movement group), at the player's movement speed (src/dummy-target.js playerMoveSpeed: the measuring pass's combat figure).
    const metres = row.perMetres ?? (row.perMetresUnbound ? num(text.match(/per ([\d.]+) ?m\b/i)?.[1]) : null);
    if (row.perMetresUnbound && !(metres > 0)) return { unmodeled: "Agility per metre moved: the distance could not be read" };
    if (metres > 0) return Number(facts?.moveSpeed) > 0 ? { rate: chance * facts.moveSpeed / metres * per, how: `${round(chance * 100)}% per ${metres} m moved at ${round(facts.moveSpeed)} m/s (moving all the time: the Movement group's best case)` } : { unmodeled: "Agility per metre moved: no movement speed" };
    const every = row.periodicSeconds ?? (row.periodicUnbound ? num(text.match(/per ([\d.]+) ?s\b/i)?.[1]) : null);
    if (row.periodicUnbound && !(every > 0)) return { unmodeled: "a periodic gain whose interval could not be read" };
    if (every > 0) return { rate: per / every, how: `${round(per)} per ${every} s${row.movingGate ? " while moving (the Movement group's best case)" : ""}` };
    // A timer at Full Life (671712384): the Blessing model has settled the state; its share of the time is on the source's rate.
    if (row.fullLifeGate && interval > 0) { const seconds = Math.ceil(interval * FRAMES_PER_SECOND - 1e-9) / FRAMES_PER_SECOND; return Number(sourceRate) > 0 ? { rate: per * Number(sourceRate), how: `${round(per * Number(sourceRate))} a second at Full Life part of the time` } : { rate: per / seconds, how: `${round(per)} per ${round(seconds)} s at Full Life` }; }
    if (row.inTurn?.waitSeconds > 0) return { rate: per / (row.inTurn.waitSeconds * row.inTurn.cycle), how: `${round(per)} every ${row.inTurn.waitSeconds * row.inTurn.cycle} s (one of ${row.inTurn.cycle} Blessings in turn, ${row.inTurn.waitSeconds} s apart)` };
    return { unmodeled: "a row with no trigger this reader rates" };
  }
  if (row.trigger === 1000074 || row.trigger === 1000069) {
    if (row.tagNames?.includes("Mobility")) return facts?.mobilityUsesPerSecond > 0 ? { rate: per * facts.mobilityUsesPerSecond, how: `${round(per)} per Mobility Skill use, ${round(facts.mobilityUsesPerSecond)} uses/s ${facts.mobilityUsesNote ? `(${facts.mobilityUsesNote})` : "on cooldown (best case)"}` } : { unmodeled: "Agility from using Mobility Skills (no Mobility Skill with a cooldown on the board)" };
    // An Elixir cast (tag 6000420: Unholy Grail's random Blessing 11275053, "all Blessings" 7550597): the Blessing model's rate on the source, the
    // Elixir casts × the line's share for a random Blessing (src/blessing-model.js).
    if (row.tagNames?.includes("Elixir") && Number(sourceRate) > 0) return { rate: chance * stacks * Number(sourceRate), how: `${round(stacks)} per Elixir cast that picks this Blessing, ${round(Number(sourceRate))}/s${shareText}` };
    return { unmodeled: `uses of ${row.tagNames?.join(" ") || "a"} skill: their rate is not read here` };
  }
  if (row.trigger === 1000071) {
    // Node 307 toMaxLimit: fills the Blessing to its max at each Max Multistrike Count event (read as max stacks gained per event: an upper
    // bound, provisional; the stacks it actually adds depend on those held).
    const events = facts?.multistrikeEventsPerSecond;
    if (events === undefined || events === null) return facts && !facts.pending ? { unmodeled: "Max Multistrike Count events not measured" } : { rate: Infinity, how: "per Max Multistrike Count event (rate measured by the hit pass)" };
    return { rate: per * chance * Math.min(FRAMES_PER_SECOND, events), how: `${row.stacks === "max" ? `max stacks (${maxStacks})` : round(per)} per Max Multistrike Count event, ${round(events)}/s (filling to max read as ${maxStacks} gained: provisional)` };
  }
  if (row.trigger === 1001200 || row.trigger === 1001210) {
    const pool = facts?.regainPools?.[row.trigger === 1001200 ? "life" : "energyShield"];
    if (!facts || facts.pending) return { rate: Infinity, how: "per Regain (rate measured by the hit pass)" };
    const events = Number(facts.hitEventsPerSecond) > 0 ? Number(facts.hitEventsPerSecond) : Number(facts.hitsPerSecond) || 0;
    const rate = pool?.active ? Number(pool.ratePerSecond) || 0 : 0;
    const regains = rate > 0 && events > 0 ? events / Math.max(1, Math.ceil(events / rate - 1e-9)) : 0;
    return { rate: chance * per * regains, how: `${round(per)} per ${row.trigger === 1001200 ? "Life" : "Energy Shield"} Regain, ${round(regains)}/s` };
  }
  if (row.trigger === 1000303) {
    // Raised when a Spell Burst component consumes its charge (record 816003904's trigger): one gain per activation, the Blessing model's
    // measured activations (`ratePerSecond` on the source, src/blessing-model.js).
    const activations = Number(sourceRate);
    if (!(activations > 0)) return { unmodeled: "when consuming Spell Burst: the activations' rate is not read for this line" };
    return { rate: chance * per * activations, how: `${round(per)} per Spell Burst activation, ${round(activations)}/s${shareText}` };
  }
  if (row.trigger === 1000033 || row.trigger === 1000030) {
    if (row.notWithinMeters > 0 && facts?.nearTarget !== false) return { rate: 0, how: `needs the target beyond ${row.notWithinMeters} m (gate 189): the Distance group stands close` };
    const measured = facts && !facts.pending;
    let events = null, what;
    if (row.crit === "crit") { events = measured ? Number(facts.critHitsPerSecond) || 0 : null; what = "crit hits"; }
    else if (row.crit === "nonCrit") { events = measured && Number.isFinite(facts.critEventsPerSecond) ? Math.max(0, facts.critEventsPerSecond - (Number(facts.critHitsPerSecond) || 0)) : null; what = "non-crit hits"; if (measured && events === null) return { unmodeled: "non-crit hit events not measured" }; }
    else if (row.tagNames?.length) {
      const byTag = facts?.hitsByTag;
      if (measured && !byTag) return { unmodeled: `hits of ${row.tagNames.join(" ")} skills: not measured by tag` };
      events = measured ? Math.min(...row.tagNames.map((name) => Number(byTag[name]) || 0)) : null; what = `${row.tagNames.join(" ")} hits`;
    }
    else { events = measured ? (Number(facts.hitsPerSecond) || 0) + (row.trigger === 1000030 ? Number(facts.dotTicksPerSecond) || 0 : 0) : null; what = row.trigger === 1000030 ? "damage events (your hits and each server tick your damage over time ticks)" : "hits"; }
    const cap = interval > 0 ? 1 / interval : Infinity;
    if (events === null) return { rate: Number.isFinite(cap) ? cap * per : Infinity, how: `${round(chance * 100)}% of ${what}${interval ? `, at most 1 per ${interval} s` : ""} (rate measured by the hit pass)` };
    const counted = row.once ? Math.min(FRAMES_PER_SECOND, events) : events;
    return { rate: Math.min(cap, chance * counted) * per, how: `${round(chance * 100)}% of ${what} (${round(counted)}/s${row.once ? ", once a frame" : ""})${interval ? `, at most 1 per ${interval} s` : ""}${row.targetBuff ? " on a Numbed target (held on the dummy)" : ""}${shareText}` };
  }
  return { unmodeled: `trigger ${row.trigger}: its event rate is not read here` };
}

function agilitySourceRate(source, facts, maxStacks = 0) {
  const text = String(source?.text || "").replace(/\s+/g, " ").trim();
  const rows = source?.record?.rows || [];
  if (rows.length) {
    const read = rows.map((row) => recordRowRate(row, text, facts, maxStacks, source.ratePerSecond ?? null));
    const rated = read.filter((item) => item.rate !== undefined);
    const record = `game record ${source.record.id}`;
    if (rated.length) return { rate: rated.reduce((sum, item) => sum + item.rate, 0), how: `${rated.map((item) => item.how).join(" + ")} (${record})`, recordId: source.record.id };
    const first = read.find((item) => item.unmodeled) || {};
    return { unmodeled: `${first.unmodeled} (${record})`, ...(first.notOnDummy ? { notOnDummy: true } : {}), recordId: source.record.id };
  }
  return agilityTextRate(text, facts);
}

function agilityTextRate(clean, facts) {
  const stacks = Number(clean.match(/gain (\d+) stacks?(?:\(s\))? of Agility/i)?.[1]) || 1;
  if (/Mobility Skill/i.test(clean)) return facts?.mobilityUsesPerSecond > 0 ? { rate: stacks * facts.mobilityUsesPerSecond, how: `${stacks} per Mobility Skill use, ${round(facts.mobilityUsesPerSecond)} uses/s ${facts.mobilityUsesNote ? `(${facts.mobilityUsesNote})` : "on cooldown (best case)"}` } : { unmodeled: "Agility from using Mobility Skills (no Mobility Skill with a cooldown on the board)" };
  if (/upon reaching Max Multistrike|max stacks of Agility/i.test(clean)) return { unmodeled: "max-stack Agility grants (their event rate is not modeled)" };
  let match = clean.match(/upon inflicting damage\. Interval: ([\d.]+) ?s/i);
  if (match) { const cap = 1 / num(match[1]); return { rate: facts?.hitsPerSecond != null ? Math.min(cap, facts.hitsPerSecond) : cap, how: `1 per ${num(match[1])} s while hitting` }; }
  match = clean.match(/([\d.()–-]+)% chance to gain (?:\d+ stacks? of )?Agility Blessing on Critical Strike(?:\. Interval: ([\d.]+) ?s)?/i);
  if (match) {
    const chance = num(match[1]) / 100, cap = match[2] ? 1 / num(match[2]) : Infinity;
    if (!Number.isFinite(chance)) return { unmodeled: "a rolled chance range" };
    const rate = facts?.critHitsPerSecond != null ? Math.min(cap, chance * facts.critHitsPerSecond) * stacks : (Number.isFinite(cap) ? cap * stacks : Infinity);
    return { rate, how: `${round(chance * 100)}% of crit hits${facts?.critHitsPerSecond != null ? ` (${round(facts.critHitsPerSecond)}/s)` : ""}${match[2] ? `, at most 1 per ${num(match[2])} s` : ""}` };
  }
  match = clean.match(/([\d.]+)% chance to gain \d+ stacks? of Agility Blessing on hit/i);
  if (match) { const chance = num(match[1]) / 100; return { rate: facts?.hitsPerSecond != null ? chance * facts.hitsPerSecond * stacks : Infinity, how: `${round(chance * 100)}% of hits${facts?.hitsPerSecond != null ? ` (${round(facts.hitsPerSecond)}/s)` : ""}` }; }
  match = clean.match(/(?:per|every) ([\d.]+) ?s\b/i);
  if (match && num(match[1]) > 0) return { rate: stacks / num(match[1]), how: `${stacks} per ${num(match[1])} s` };
  return { unmodeled: "its gain rate is not modeled" };
}

/**
 * One available Blessing gain as gain events (Repentance, src/repentance.js: trigger 1000112 fires once per gain, however many stacks it adds):
 * { ratePerSecond, chance (1: evenly spaced), how }, ratePerSecond null with the reason when no event rate is read here. A "random Blessing" or "in
 * turn" row keeps its share, so the three Blessings' events add up to the line's. Reaps read `facts.ownReapsPerSecond`; an unmeasured rate is Infinity.
 */
export function blessingSourceEvents(source, facts) {
  const text = String(source?.text || "").replace(/\s+/g, " ").trim();
  const stream = periodicGainStream(source), chance = textChance(text);
  if (stream) return { ratePerSecond: 1 / stream.intervalSeconds, chance: Number.isFinite(chance) ? Math.min(1, chance / 100) : 1, how: `one every ${round(stream.intervalSeconds)} s` };
  if (/Mobility Skill/i.test(text)) return facts?.mobilityUsesPerSecond > 0 ? { ratePerSecond: facts.mobilityUsesPerSecond, chance: 1, how: `${round(facts.mobilityUsesPerSecond)} Mobility Skill uses/s` } : { ratePerSecond: null, how: "using Mobility Skills (held)" };
  const read = (source?.record?.rows || []).map((row) => {
    if (row.trigger === 1000032) return { rate: Number.isFinite(facts?.ownReapsPerSecond) ? facts.ownReapsPerSecond * (row.chancePercent ?? 100) / 100 : Infinity, sure: (row.chancePercent ?? 100) >= 100, how: `your Reaps, ${round(facts?.ownReapsPerSecond ?? 0)}/s` };
    // (A target state the row needs, "to a Frostbitten enemy", is on the dummy where the Blessing model holds the gain available.)
    const item = recordRowRate({ ...row, others: [], stacks: 1, stacksUnbound: false }, text, facts, 1, source.ratePerSecond ?? null);
    const interval = row.cooldownSeconds ?? (row.cooldownUnbound ? textInterval(text) : null);
    // At its interval's cap the gain is evenly spaced, else at random.
    return { ...item, sure: interval > 0 && item.rate >= (row.share ?? 1) / interval - 1e-9 };
  });
  const rated = read.filter((item) => item.rate !== undefined);
  if (!rated.length) return { ratePerSecond: null, how: `${text} (held: ${read.find((item) => item.unmodeled)?.unmodeled || "its event rate is not read here"})` };
  return { ratePerSecond: rated.reduce((sum, item) => sum + item.rate, 0), ...(rated.length === 1 && rated[0].sure ? { chance: 1 } : {}), how: rated.map((item) => item.how).join(" + ") };
}

/** The stacks one gain event of a source adds ("max": fills the Blessing), and whether every event gives them (no chance, crit or random Blessing in it). */
export function blessingSourceStacks(source, maxStacks) {
  const text = String(source?.text || "").replace(/\s+/g, " ").trim(), rows = source?.record?.rows || [];
  return rows.length ? Math.max(...rows.map((row) => row.stacks === "max" ? maxStacks : (row.stacksUnbound ? textStacks(text) : row.stacks) || 1)) : periodicGainStream(source)?.stacks ?? textStacks(text);
}
export function blessingSourceCertain(source) {
  const text = String(source?.text || "").replace(/\s+/g, " ").trim(), rows = source?.record?.rows || [];
  return rows.length ? rows.every((row) => (row.chancePercent ?? (row.chanceUnbound ? textChance(text) : 100)) >= 100 && !row.crit && (row.share ?? 1) === 1) : !(textChance(text) < 100);
}

/** Every gain event of the Blessings on this build (src/blessing-model.js entries, each source bound to its record by the caller). */
export function blessingGainEvents(entries = [], facts = null) {
  return entries.filter((entry) => entry.stacks > 0 || entry.heldBeforeConsumption > 0 || entry.convertedTo || entry.consumptionCycle).flatMap((entry) =>
    (entry.gainSources || []).filter((source) => source.available).map((source) => ({ source: source.source, text: source.text, ...(source.outOfCombat ? { outOfCombat: true } : {}), blessing: entry.name, needsDummy: gainNeedsDummy(source.text), ...blessingSourceEvents(source, facts) })))
    .filter((gain) => gain.ratePerSecond === null || gain.ratePerSecond > 0);
}

/** The extra facts the available Agility gains' records read: "nonCrit", "tags", "dot", "regain". */
export function agilityRecordNeeds(entry) {
  const needs = new Set();
  for (const source of (entry?.gainSources || []).filter((item) => item.available)) for (const row of source.record?.rows || []) {
    if (row.minion) continue;
    if (row.trigger === 1001200 || row.trigger === 1001210) needs.add("regain");
    if (row.trigger !== 1000033 && row.trigger !== 1000030) continue;
    if (row.crit === "nonCrit") needs.add("nonCrit");
    else if (!row.crit && row.tagNames?.length) needs.add("tags");
    else if (!row.crit && row.trigger === 1000030) needs.add("dot");
  }
  return [...needs];
}

/** Agility Blessing gain rate from the Blessing model's available gain sources. */
export function agilityGainRate(entry, facts = null) {
  const sources = (entry?.gainSources || []).filter((source) => source.available);
  const read = sources.map((source) => ({ source: source.source, text: source.text, ...agilitySourceRate(source, facts, entry?.maxStacks ?? 0) }));
  const modeled = read.filter((item) => item.rate != null), unmodeled = read.filter((item) => item.unmodeled);
  return { perSecond: modeled.reduce((sum, item) => sum + item.rate, 0), modeled, unmodeled, any: sources.length > 0 };
}

// "X% chance to gain Blur when inflicting crowd control effects" (record 192205584); its events: src/crowd-control-inflictions.js.
export const BLUR_ON_CROWD_CONTROL_LINE = /([\d.]+)% chance to gain Blur when inflicting crowd control effects$/i;
/** Blur gain rate from the Blur model's available sources (src/blur-sources.js). */
export function blurGainRate(sources = [], facts = null) {
  const read = sources.filter((source) => source.available).map((source) => {
    const text = String(source.text || "");
    const chanceMatch = text.match(/([\d.]+)% chance to (?:gain|regain) Blur/i);
    const chance = chanceMatch ? Number(chanceMatch[1]) / 100 : 1;
    if (source.trigger === "Reaping") return facts?.reapsPerSecond != null ? { ...source, rate: chance * facts.reapsPerSecond, events: facts.reapsPerSecond, chance, how: `${round(chance * 100)}% of Reaps (${round(facts.reapsPerSecond)}/s)` } : { ...source, rate: Infinity, how: "per Reap (rate measured by the hit pass)" };
    // Phantom Trace (recipe 309615840, trigger 1000030 once per frame on the supported skill's DoT; 8 T Thornfield audit G7, 2026-11-13):
    // one gain per server tick while the DoT ticks (src/support-buff-effects.js phantomTraceBlurSources `ticksPerSecond`).
    if (source.trigger === "Dealing Damage Over Time" && Number.isFinite(source.ticksPerSecond)) return { ...source, rate: chance * source.ticksPerSecond, events: source.ticksPerSecond, chance, how: `${source.ticksHow || "one gain per server tick while the DoT ticks"}: ${round(chance * source.ticksPerSecond)}/s (trigger 1000030, once per frame; game recipe 309615840)` };
    // "X% chance to gain Blur when inflicting crowd control effects" (record 192205584): a roll on each crowd control you inflict, a renewal of a held one
    // included (src/crowd-control-inflictions.js; the hit pass measures them).
    if (BLUR_ON_CROWD_CONTROL_LINE.test(text)) {
      const events = facts?.crowdControlInflictions;
      if (!events) return { ...source, rate: Infinity, how: "per crowd control inflicted (rate measured by the hit pass)" };
      const total = events.reduce((sum, item) => sum + item.perSecond * item.chance, 0), byType = new Map();
      for (const item of events) byType.set(item.type, (byType.get(item.type) || 0) + item.perSecond * item.chance);
      return { ...source, rate: chance * total, events: total, chance, rolls: events.map((item) => ({ events: item.perSecond, chance: item.chance * chance })),
        how: total > 0 ? `${round(chance * 100)}% of the crowd control you inflict (${round(total)} a second: ${[...byType].map(([type, rate]) => `${type} ${round(rate)}`).join(", ")})` : "no crowd control you inflict on the dummy" };
    }
    const wilt = text.match(/per (\d+) stacks of Wilt inflicted/i);
    if (wilt) return facts?.wiltSuccessesPerSecond != null ? { ...source, rate: facts.wiltSuccessesPerSecond / Number(wilt[1]), events: facts.wiltSuccessesPerSecond / Number(wilt[1]), chance: 1, how: `1 per ${wilt[1]} Wilt stacks (${round(facts.wiltSuccessesPerSecond)} stacks/s)` } : { ...source, rate: Infinity, how: "per Wilt stacks (rate measured by the hit pass)" };
    return { ...source, unmodeled: `${source.trigger}: its Blur gain rate is not modeled` };
  });
  const modeled = read.filter((item) => item.rate != null), unmodeled = read.filter((item) => item.unmodeled);
  return { perSecond: modeled.reduce((sum, item) => sum + item.rate, 0), modeled, unmodeled, any: read.length > 0 };
}

// Stab In The Back's Blur cycle (src/stab-blur-cycle.js; user request 2026-12-20): each available Blur gain read as the cycle reads it.
//   "Gains Blur for N s after losing Blur" (979125312: on 1000120 a Wait of p0 s, then node 301 adds Blur): Blur back N s after each loss;
//   "X% chance to gain Blur per N m you move" (361675: node 612 on the distance moved, gate 188): a roll every N ÷ speed s while moving;
//   "Gains Blur when Energy Shield starts to Charge": no event on the dummy (it never hits you, so Energy Shield never starts to charge);
//   a gain the planner rates (blurGainRate: Reaps, Phantom Trace's DoT ticks, Wilt stacks): its events as an even stream (one every 30 ÷ events
//   frames, phase averaged against the casts), each at its chance, so a stream of sure gains slower than the casts reads Q5's share (gains ÷ casts).
// Any other available gain is unread (the cycle is then not run: Stab In The Back stays on the Q5 reading below).
export const BLUR_AFTER_LOSS_LINE = /^Gains Blur for ([\d.]+) ?s after losing Blur$/i;
export const BLUR_PER_METRE_LINE = /^([\d.]+)% chance to gain Blur per ([\d.]+) ?m you move$/i;
const FRAME_RATE = 30;
export function stabBlurCycleInputs(sources = [], facts = null) {
  const out = { waitSeconds: null, rolls: [], perFrame: [], parts: [], none: [], unread: [], movement: false };
  for (const source of (sources || []).filter((item) => item.available)) {
    const text = String(source.text || "").replace(/\s+/g, " ").trim();
    const wait = text.match(BLUR_AFTER_LOSS_LINE);
    if (wait) {
      const seconds = Number(wait[1]);
      out.waitSeconds = out.waitSeconds === null ? seconds : Math.min(out.waitSeconds, seconds);
      out.parts.push(`${source.source}: back ${seconds} s after each loss (game record 979125312: on losing Blur, a Wait of ${seconds} s, then Blur)`);
      continue;
    }
    const metre = text.match(BLUR_PER_METRE_LINE);
    if (metre) {
      out.movement = true;
      const chance = Number(metre[1]) / 100, metres = Number(metre[2]), speed = Number(facts?.moveSpeed) || 0;
      if (facts?.moving === false) { out.none.push(`${source.source}: standing still (no distance moved)`); continue; }
      if (!(speed > 0) || !(metres > 0)) { out.unread.push(`${source.source}: no movement speed for its per-metre roll`); continue; }
      out.rolls.push({ periodFrames: FRAME_RATE * metres / speed, chance: Math.min(1, chance) });
      out.parts.push(`${source.source}: a ${Math.round(chance * 10000) / 100}% roll every ${Math.round(metres / speed * 10000) / 10000} s while moving at ${Math.round(speed * 100) / 100} m/s (game record 361675: one roll per ${metres} m)`);
      continue;
    }
    if (source.trigger === "Energy Shield starts charging") { out.none.push(`${source.source}: the training dummy never hits you, so Energy Shield never starts to charge`); continue; }
    const rated = blurGainRate([source], facts);
    const item = rated.modeled[0];
    if (item && Number.isFinite(item.rate)) {
      const events = Number.isFinite(item.events) ? item.events : item.rate, chance = Number.isFinite(item.chance) ? Math.min(1, item.chance) : 1;
      if (item.rolls?.length) { for (const roll of item.rolls) out.rolls.push({ periodFrames: FRAME_RATE / roll.events, chance: roll.chance }); out.parts.push(`${source.source}: ${item.how}`); }
      else if (item.rate > 0 && events > 0) { out.rolls.push({ periodFrames: FRAME_RATE / events, chance }); out.parts.push(`${source.source}: ${item.how} (an even stream, ${Math.round(events * 10000) / 10000} a second at ${Math.round(chance * 10000) / 100}%)`); }
      else out.none.push(`${source.source}: ${item.how}`);
      continue;
    }
    out.unread.push(`${source.source}: ${item ? "its rate is measured by the hit pass" : rated.unmodeled[0]?.unmodeled || "its Blur gain is not read"}`);
  }
  return out;
}

// Node 623 on a Regain (W10 step 4a; game record 16750813 "Upon Regaining, consumes 1 stack of Agility Blessing to inflict Paralysis, Weaken,
// Slow, and Taunt", one row per pool: 1001200 Life, 1001210 Shield; gate 184 on buff 320, then node 623 num 1): each Regain that finds an
// Agility stack spends one. The held stacks are a cycle per spending Regain (T = 1 ÷ its rate), as True Flame Immolation's consumption cycle:
// G = Agility gained per cycle, G_on the part gained on the Regain's own hit (a Regain lands on a hit of yours after that hit's gains: the tick
// engine's order, src/tick-engine.js damage stage then the trigger bus; inferred), G_between the rest, spread over the cycle; s the stacks a Regain
// spends.
// - G ≤ s, the gains do not keep up: every stack is spent at the next Regain (one gained on its own hit at once, one gained between after half a
//   cycle on average): held = G_between ÷ 2; the Regains that find a stack open the gate G ÷ s of the time.
// - G > s: the stacks sit at max; each Regain takes s and the gains between Regains refill them: deficit s² ÷ (2 G_between) when they refill
//   within the cycle (G_between ≥ s), else s − G_between ÷ 2; held = max − deficit, and every Regain finds a stack.
// At G = s the drift is nil and the level is set by the opening: a Blessing gained only from the dummy starts at 0 (user decision 2026-11-02),
// so the spent branch. Regains/s per pool: a Regain lands on the first hit event of yours (a use's hits land together, the tick engine's hit
// record) at or after its Regain Interval: e ÷ ⌈interval × e⌉ for e hit events a second. Provisional (open question regain-agility-spend): the
// event order on one hit, evenly spaced hit events, gains spread evenly between Regains, the 10 s duration not counted (a stack held across a
// whole duration would lapse).
const HIT_DRIVEN_GAIN = /on hit|Critical Strike|upon inflicting damage/i;
export function regainAgilitySpend({ agility = null, spends = [], facts = null } = {}) {
  const rows = (spends || []).filter((item) => item.buff === 320 && item.stacks > 0);
  if (!rows.length) return null;
  const maxStacks = agility?.maxStacks ?? 0;
  if (!agility || !(maxStacks > 0) || !(agility.gainSources || []).some((source) => source.available)) return { active: false, rows, reason: "no Agility Blessing source in the build: the Regain finds no stack (gate 184 closed)" };
  // Before the hit pass measures the rates (its first pass) nothing is settled: the stacks stay the Blessing model's.
  if (!facts || facts.pending || !facts.regainPools) return { active: null, rows, reason: "rates not measured yet (held for this pass)" };
  // A Regain lands on a hit event of yours (a use's hits land together) once its interval has run: with events at e a second, one every
  // ⌈interval × e⌉ events (the interval itself when hits are far more frequent).
  const events = Number(facts.hitEventsPerSecond) > 0 ? Number(facts.hitEventsPerSecond) : Number(facts.hitsPerSecond) || 0;
  const regainRate = (pool) => { const rate = pool?.active ? Number(pool.ratePerSecond) || 0 : 0; return rate > 0 && events > 0 ? events / Math.max(1, Math.ceil(events / rate - 1e-9)) : 0; };
  const spendRows = rows.map((item) => ({ ...item, regainsPerSecond: regainRate(facts.regainPools[item.pool]) }));
  const regains = spendRows.reduce((sum, item) => sum + item.regainsPerSecond, 0);
  if (!(regains > 0)) return { active: false, rows: spendRows, reason: "no Regain of a pool the row hears (the pool does not Regain, or no hit of yours)" };
  const spend = spendRows.reduce((sum, item) => sum + item.regainsPerSecond * item.stacks, 0) / regains;
  const gain = agilityGainRate(agility, facts);
  if (gain.unmodeled.length && !(gain.perSecond >= regains * spend)) return { active: null, rows: spendRows, reason: `Agility gain rate not modeled (${gain.unmodeled.map((item) => `${item.source}: ${item.unmodeled}`).join("; ")})` };
  const onHitRate = gain.modeled.filter((item) => HIT_DRIVEN_GAIN.test(item.text || "")).reduce((sum, item) => sum + item.rate, 0);
  const G = gain.perSecond / regains;
  // The hit-driven gains on the Regain's own hit event (gains per event; two pools Regaining on one event share its gains).
  const onRegain = events > 0 ? Math.min(G, onHitRate / events * Math.min(events, regains) / regains) : 0;
  const between = Math.max(0, G - onRegain);
  const keepsUp = G > spend + 1e-12;
  const deficit = !keepsUp ? null : between >= spend ? spend * spend / (2 * between) : spend - between / 2;
  const held = round(keepsUp ? Math.max(0, maxStacks - deficit) : Math.min(maxStacks, between / 2));
  const findShare = keepsUp ? 1 : Math.max(0, Math.min(1, G / spend));
  const parts = gain.modeled.map((item) => `${item.source}: ${item.how}`).join("; ");
  const reason = `${spendRows.map((item) => `${item.source} (game record ${item.recipeId}, ${item.pool === "life" ? "Life" : "Energy Shield"} Regain ${round(item.regainsPerSecond)}/s)`).join(", ")} spends ${round(spend)} Agility per Regain that finds one; gains ${round(gain.perSecond)}/s (${parts}): ${round(G)} per Regain, ${round(onRegain)} of them on the Regain's own hit. `
    + (keepsUp ? `The gains keep up: the stacks stay at ${maxStacks} but for the Regain's take, refilled between Regains: ${held} held on average` : `The gains do not keep up: each stack is spent at the next Regain, ${held} held on average; ${round(findShare * 100)}% of the Regains find one`) + " (provisional: open question regain-agility-spend)";
  return { active: true, rows: spendRows, regainsPerSecond: round(regains), spendPerRegain: round(spend), gainPerSecond: round(gain.perSecond), perRegain: round(G), onRegainHit: round(onRegain), between: round(between), keepsUp, held, findShare: round(findShare), maxStacks, reason };
}

// Q5 against a gain-rate reading: a lower bound that already keeps up settles the share at 1 even with unmodeled sources.
function settle(gain, castsPerSecond, what) {
  const casts = castsPerSecond > 0 ? castsPerSecond : 0;
  const parts = gain.modeled.map((item) => `${item.source}: ${item.how}`);
  const unread = gain.unmodeled.map((item) => `${item.source}: ${item.unmodeled}`);
  if (!gain.any) return { active: false, reason: `no ${what} source in the build` };
  if (!(casts > 0)) return { active: false, reason: "no active Main Skill" };
  if (gain.perSecond >= casts) return { active: true, share: 1, gainPerSecond: gain.perSecond, castsPerSecond: casts, reason: `${what} gain ${Number.isFinite(gain.perSecond) ? `${round(gain.perSecond)}/s` : "held (rate measured by the hit pass)"} ≥ ${round(casts)} Main Skill casts/s: every cast finds one (${parts.join("; ")})` };
  if (unread.length) return { active: null, reason: `${what} gain rate not modeled (${unread.join("; ")})${parts.length ? `; the modeled part (${round(gain.perSecond)}/s) is below ${round(casts)} casts/s` : ""}` };
  const share = consumptionShare(gain.perSecond, casts);
  return { active: share > 0, share, gainPerSecond: gain.perSecond, castsPerSecond: casts, reason: `${what} gain ${round(gain.perSecond)}/s ÷ ${round(casts)} Main Skill casts/s: ${round(share * 100)}% of casts find one (${parts.join("; ")})` };
}

/**
 * Resolve the consumption cores against the early models.
 * @param {object} p
 * @param {object[]} p.texts            normalized modifier texts (strings) of the build
 * @param {object} p.agility            the early Blessing model's Agility entry (gainSources, maxStacks, stacks)
 * @param {object[]} p.blurSources      src/blur-sources.js entries
 * @param {boolean} p.blurActive        the Blur condition
 * @param {object|null} p.channel       a channelled Main Skill's starts (channelStab), null for any other
 * @param {number} p.castsPerSecond     Main Skill casts per second (the hit pass's measured rate, else the early estimate)
 * @param {object|null} p.facts         measured rates (hitsPerSecond, critHitsPerSecond, reapsPerSecond, wiltSuccessesPerSecond)
 */
/**
 * Banquet (End Night Banquet, record 263589; buff effects census item 4, 2026-12-13): "Loses P stack(s) of Agility Blessing and gains Banquet when Agility Blessing
 * reaches max stacks". Trigger 1000110, a layer of an Agility-tagged buff added, behind node 227, buff 320 at its max: node 304 takes P layers off and node 301
 * gives buff 35078 for 2 s (one at a time, renewed: refresh rule 1). So it fires again each time P layers have come back; Agility never rests at its max, so no
 * gain at the cap is ever seen. While it is up: field 2006247 +30 (492264), both Regain Intervals x0.7 (200000241: attrs 1320 / 1610 mod 4 = -30) and Armor
 * fixed at 0 (33479: node 336 on attr 4001).
 */
export const BANQUET = Object.freeze({ record: 263589, buff: 35078, seconds: 2, armorPenetration: 30, regainInterval: -30 });
export const BANQUET_LINE = /^Loses (\d+(?:\.\d+)?) stack\(s\) of Agility Blessing and gains Banquet when Agility Blessing reaches max stacks$/i;
// Seconds of every fire interval with a fire in the last `window`: an even stream of layers fires every P ÷ rate; a random one after P of them (Erlang).
const firedWithin = (rate, layers, window, even) => {
  if (even) return Math.min(1, window * rate / layers);
  // E[min(X, w)] ÷ E[X], X the sum of `layers` exponential waits: ∫₀ʷ P(N(t) < layers) dt × rate ÷ layers.
  const steps = 400, dt = window / steps; let sum = 0;
  for (let step = 0; step < steps; step++) { const mean = rate * (step + 0.5) * dt; let term = Math.exp(-mean), below = 0; for (let k = 0; k < layers; k++) { below += term; term *= mean / (k + 1); } sum += below * dt; }
  return Math.min(1, sum * rate / layers);
};
/** Banquet's share of the time and the Agility it leaves, from Agility's gain rate less what the build's other cores spend of it (`spent`, layers a second). */
export function banquetState({ stacks, agility = null, facts = null, spentPerSecond = 0, resetSeconds = null } = {}) {
  const maxStacks = agility?.maxStacks ?? 0;
  if (!(maxStacks > 0) || !(agility?.gainSources || []).some((source) => source.available)) return { active: false, reason: "no Agility Blessing source in the build" };
  if (!agility.stacks) return { active: false, reason: "Agility Blessing cannot be gained" };
  const gain = agilityGainRate(agility, facts), layers = Math.max(1, Math.min(maxStacks, Math.round(stacks)));
  if (!gain.modeled.length) return { active: null, reason: `Agility gain rate not modeled (${gain.unmodeled.map((item) => `${item.source}: ${item.unmodeled}`).join("; ")})` };
  if (!Number.isFinite(gain.perSecond)) return { active: null, reason: "the Agility gain rate is not measured yet" };
  const rate = gain.perSecond - spentPerSecond;
  if (!(rate > 1e-9)) return { active: false, reason: `Agility never reaches its max: ${round(gain.perSecond)} gained a second, ${round(spentPerSecond)} spent by another line` };
  const even = gain.modeled.length === 1 && Boolean(periodicGainStream((agility.gainSources || []).find((source) => source.available && source.source === gain.modeled[0].source && source.text === gain.modeled[0].text)));
  // Waiting Attack takes every layer each 8 s: Banquet fires only once Agility has climbed back.
  const climbed = resetSeconds > 0 ? Math.max(0, 1 - maxStacks / rate / resetSeconds) : 1;
  const uptime = firedWithin(rate, layers, BANQUET.seconds, even) * climbed, held = Math.max(0, maxStacks - (layers + 1) / 2);
  // Gained from the dummy alone, Agility starts at 0 there: Banquet's first fire is its first climb to the max.
  const startSeconds = (agility.gainSources || []).filter((source) => source.available).every((source) => gainNeedsDummy(source.text)) ? maxStacks / rate : 0;
  return { active: uptime > 0, uptime: round(uptime), ...(startSeconds > 0 ? { startSeconds: round(startSeconds) } : {}), held, layers, maxStacks, gainPerSecond: round(rate),
    reason: `Agility reaches its max of ${maxStacks} each time ${layers} layer(s) come back (${round(rate)} a second: ${gain.modeled.map((item) => `${item.source}: ${item.how}`).join("; ")}): Banquet's 2 s up ${round(uptime * 100)}% of the time, ${round(held)} Agility stacks held` };
}

/**
 * Stab In The Back on a channelled Main Skill (F2 of research/build-howling-gale-audit-2026-12-27.md; open question stab-in-the-back-channel). Trigger 1000069 is
 * raised once, when the channel's cast is made; its steps raise others. So one cast is one channel start: the first, then one after each press that stops the
 * channel, and the +P1% stays on that whole cast instance. A channel that is never stopped has its first start alone, which finds Blur only when something
 * other than the dummy gives it (`channel.prebuilt`).
 * @param {{ startsPerSecond: number|null, prebuilt: boolean, how: string }} channel  the restarts a second (null: not measured yet)
 */
function channelStab({ blurSources, blurActive, channel, facts }) {
  const gain = blurGainRate(blurSources, facts), rule = "one cast is one channel start (game record 112064: trigger 1000069, raised once a channel)";
  if (!blurActive) return { active: false, reason: gain.any ? "Blur is off (condition 'Blur')" : "no Blur source in the build" };
  if (channel.startsPerSecond === null) return { active: null, reason: "the channel's restarts are not measured yet (held for this pass)" };
  const first = channel.prebuilt ? 1 : 0;
  if (!(channel.startsPerSecond > 0)) return { active: first > 0, share: first, castsPerSecond: 0, channel: { ...channel, firstShare: first }, reason: `${rule}; nothing stops the channel, and its first start ${first ? "finds the Blur you walked up with" : "comes before any Blur"}` };
  const inputs = stabBlurCycleInputs(blurSources, facts);
  if (inputs.unread.length) return settle(gain, channel.startsPerSecond, "Blur");
  const cycle = stabBlurCycle({ castsPerSecond: channel.startsPerSecond, waitSeconds: inputs.waitSeconds, rolls: inputs.rolls, perFrame: inputs.perFrame });
  const percent = (value) => Math.round(value * 1000) / 10;
  return { active: cycle.findShare > 0, share: cycle.findShare, castsPerSecond: channel.startsPerSecond, channel: { ...channel, firstShare: first },
    cycle: { ...cycle, movement: inputs.movement, parts: inputs.parts, none: inputs.none },
    reason: `${rule}; ${channel.how}; Blur comes back by ${[...inputs.parts, ...inputs.none].join("; ") || "no gain on the dummy"}: ${percent(cycle.findShare)}% of the restarts find it (provisional: open question stab-in-the-back-channel)` };
}

export function resolveConsumption({ texts = [], agility = null, blurSources = [], blurActive = false, castsPerSecond = 0, facts = null, regainSpends = [], channel = null } = {}) {
  const has = (pattern) => texts.some((text) => pattern.test(text));
  const thunderclap = has(/^If you have Agility Blessing stacks when casting the Main Skill, consumes \d+ stack/i);
  const waiting = has(/^Consumes all Agility Blessing every \d+ ?s\. For each stack consumed/i);
  const stab = has(/^While Blur is active, loses Blur after casting a Main Skill/i);
  const result = { measured: Boolean(facts) && !facts.pending, castsPerSecond: round(castsPerSecond || 0), agility: null, blur: null, waitingAttack: null, agilityHeld: null, regainSpend: null };
  // The facts an available Agility gain's record reads beside the hit pass's totals (src/planner.js adds them only when listed here).
  const needs = agilityRecordNeeds(agility);
  if (needs.length) result.agilityNeeds = needs;
  // Node 623 on a Regain (W10 step 4a, regainAgilitySpend): its held stacks, the lower of it and a consumption core's when both spend Agility.
  result.regainSpend = regainAgilitySpend({ agility, spends: regainSpends, facts });
  const regainHeld = result.regainSpend?.active ? { stacks: result.regainSpend.held, reason: `Regains spend Agility (node 623): ${result.regainSpend.reason}`, regain: true } : null;
  const banquetLine = texts.map((text) => text.match(BANQUET_LINE)).filter(Boolean);
  // Banquet reads what the other cores below leave of the gains, and caps the held stacks under the max.
  const withBanquet = () => {
    if (!banquetLine.length) return result;
    const spent = (result.agility?.active ? Math.min(result.agility.gainPerSecond, castsPerSecond) : 0) + (result.regainSpend?.active ? result.regainSpend.regainsPerSecond * result.regainSpend.spendPerRegain * result.regainSpend.findShare : 0);
    result.banquet = !facts || facts.pending ? { active: null, reason: "rates not measured yet (held for this pass)" } : banquetState({ stacks: Math.max(...banquetLine.map((match) => Number(match[1]))), agility, facts, spentPerSecond: spent, resetSeconds: result.waitingAttack?.active ? WAITING_ATTACK_SECONDS : null });
    if (result.banquet.active && (!result.agilityHeld || result.banquet.held < result.agilityHeld.stacks)) result.agilityHeld = { stacks: round(result.banquet.held), cap: true, reason: `End Night Banquet takes ${result.banquet.layers} stack(s) each time Agility reaches its max (game record ${BANQUET.record}): ${result.banquet.reason}` };
    return result;
  };
  if (!thunderclap && !waiting && !stab) { result.agilityHeld = regainHeld; return withBanquet(); }
  const maxStacks = agility?.maxStacks ?? 0;
  const cannotGain = agility && agility.gainSources?.some((source) => source.available) && !agility.stacks;
  if (thunderclap) {
    const gain = agilityGainRate(agility, facts);
    result.agility = cannotGain ? { active: false, reason: "Agility Blessing cannot be gained" } : settle(gain, castsPerSecond, "Agility Blessing");
  }
  if (waiting) {
    const gain = agilityGainRate(agility, facts);
    const T = WAITING_ATTACK_SECONDS;
    if (!gain.any || cannotGain || !(maxStacks > 0)) result.waitingAttack = { active: false, reason: cannotGain ? "Agility Blessing cannot be gained" : "no Agility Blessing source in the build" };
    else if (gain.unmodeled.length && !(gain.perSecond * T >= maxStacks)) result.waitingAttack = { active: null, reason: `Agility gain rate not modeled (${gain.unmodeled.map((item) => `${item.source}: ${item.unmodeled}`).join("; ")})` };
    else {
      // Stacks consumed every 8 s: the stacks rebuilt since the last consumption (from 0), capped at max. The buff lasts 8 s and
      // the timer is 8 s, so it is always up (uptime 1). Agility's own effect sees the rebuilding stacks' time average.
      const rate = gain.perSecond;
      const consumed = Math.min(maxStacks, rate * T);
      const fill = rate > 0 ? maxStacks / rate : Infinity;
      const held = fill <= T ? maxStacks * (1 - fill / (2 * T)) : rate * T / 2;
      result.waitingAttack = { active: consumed > 0, stacksConsumed: round(consumed), heldAverage: round(held), maxStacks, gainPerSecond: Number.isFinite(rate) ? round(rate) : null,
        reason: `every ${T} s all Agility stacks are consumed: ${round(consumed)} stacks (gain ${Number.isFinite(rate) ? `${round(rate)}/s` : "held"}, max ${maxStacks}; ${gain.modeled.map((item) => `${item.source}: ${item.how}`).join("; ")}) → +${T} s buff, always up; the consumed Agility's own effect is lost, the rebuilding stacks average ${round(held)} of ${maxStacks} (Q5 / Q14, user-confirmed 2026-10-18)` };
      result.agilityHeld = { stacks: round(held), reason: `Waiting Attack consumes all Agility every ${T} s: ${round(held)} of ${maxStacks} stacks held on average (Q14, user-confirmed 2026-10-18)` };
    }
  }
  if (thunderclap && result.agility?.active && !result.agilityHeld) {
    const keeps = result.agility.share >= 1 && result.agility.gainPerSecond >= castsPerSecond;
    if (!keeps) { const held = round(result.agility.gainPerSecond / (2 * castsPerSecond)); result.agilityHeld = { stacks: held, reason: `Thunderclap spends each Agility stack on the next Main Skill cast (gain ${round(result.agility.gainPerSecond)}/s < ${round(castsPerSecond)} casts/s): a stack waits half a cast interval, ${held} held on average (game record 343729984)` }; }
  }
  if (stab && channel) result.blur = channelStab({ blurSources, blurActive, channel, facts });
  else if (stab) {
    const gain = blurGainRate(blurSources, facts);
    // The cycle (src/stab-blur-cycle.js) when every available gain is read: each cast that finds Blur removes it, the gains bring it back frame by
    // frame. Else the Q5 reading (share = min(1, gain rate ÷ casts), user-confirmed 2026-10-18), which leaves an unread gain Not modeled.
    const inputs = blurActive ? stabBlurCycleInputs(blurSources, facts) : null;
    const cycle = inputs && !inputs.unread.length && castsPerSecond > 0 ? stabBlurCycle({ castsPerSecond, waitSeconds: inputs.waitSeconds, rolls: inputs.rolls, perFrame: inputs.perFrame }) : null;
    if (cycle) {
      const parts = [...inputs.parts, ...inputs.none].join("; ") || "no gain of Blur on the dummy";
      const r4 = (value) => Math.round(value * 10000) / 10000;
      const reason = `each Main Skill cast that finds Blur removes it (game record 112064: trigger 1000069, node 302); it comes back by ${parts}: ${r4(cycle.findShare * 100)}% of ${r4(castsPerSecond)} Main Skill casts/s find it, Blur held ${r4(cycle.heldShare * 100)}% of the time (the frame-by-frame cycle, src/stab-blur-cycle.js; provisional: open question stab-in-the-back-blur-cycle)`;
      result.blur = { active: cycle.findShare > 0, share: cycle.findShare, castsPerSecond, cycle: { ...cycle, movement: inputs.movement, parts: inputs.parts, none: inputs.none }, reason: cycle.findShare > 0 ? reason : `${reason}: no cast finds Blur` };
    } else result.blur = !blurActive ? { active: false, reason: gain.any ? "Blur is off (condition 'Blur')" : "no Blur source in the build" } : settle(gain, castsPerSecond, "Blur");
  }
  if (regainHeld && (!result.agilityHeld || regainHeld.stacks < result.agilityHeld.stacks)) result.agilityHeld = regainHeld;
  return withBanquet();
}
