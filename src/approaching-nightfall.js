// Approaching Nightfall (lunar-phase revived memory affix, any hero; 2026-11-12, research/build-20t-mind-control-audit-2026-11-12.md G5).
// Game record 10140181 (SS14, gamedata-2026-10-31, read with tools/inspect-tli-affix-effect.mjs):
//   row 1: node 101 attr 3601 (Ailment Duration) mod 4 (additional), p0 × GetEffectScale: "-50% additional Ailment Duration", read by the ailment
//          models' additional duration (src/ailment-model.js);
//   row 2: trigger 1000032 (a Reap of yours, the holder's), then in parallel node 1015 { linkPercent: p1, limitFromSelf: true } ("settles p1% of
//          the remaining total Damage Over Time") and node 345 { removeRule 1, tags mine [5100309] } (the buffs tagged Damage Over Time), both on
//          filter 101 (the event's other unit: the Reaped dummy).
// Talent 110150001 carries the same row-2 clause on its own ("Additionally settles $P1$% …"): the reader is the clause's text, whatever carries it.
// Every DoT on the dummy carries 5100309: Ignite 130, Trauma 160, Wilt 150 and a skill's DoT buff (Mind Control's 10180 "s_shengmingjiqu_dot",
// tags [5100310, 5100309], damageId 251; config_char_buff). Mind Control's Split 513922 adds that buff (2 s) from its link component 167513 in the
// reactions of the channel's loop event, so a removed DoT is back at the next channel step (each paid step re-runs the link; research note G5).
//
// The tick engine runs it (src/tick-engine.js nightfallOnReap). The sustained figure stays the closed form (decision 6, 2026-11-04): this module's
// steady cycle walks the same rules on 1/30 s frames in expectation, with the planner's steady per-second figures, and returns what the DoTs, each
// Reap and the settlement deal per second once the fight has settled. Provisional where inferred: open question approaching-nightfall-settle.
// A DoT a persistent buff area holds (Frost Terra, Thornfield, the hit Terras: `areaReadd`, src/area-dot-layers.js) is added again
// by its area at the area's next check after the removal, while the area lives (user decision 2026-12-19, "yes apply F1";
// research/frost-terra-area-readd-2026-12-19.md, SS14 client: the check prunes its layer ids by membership in the target's buff list and adds
// limit − alive; inferred: the check's place in the frame, open question nightfall-area-readd).

import { nextAreaCheckFrame } from "./area-dot-layers.js";
import { reapGateReady, reapGateRestart } from "./tick-frames.js";

const FPS = 30;
const EPS = 1e-9;

/** "Additionally settles X% of the remaining total Damage Over Time when Reaping, then removes all Damage Over Time acting on the target". */
export const NIGHTFALL_SETTLE_LINE = /^Additionally settles ([\d.]+)% of the remaining total Damage Over Time when Reaping, then removes all Damage Over Time acting on the target$/i;
/** Row 1's clause as the revived text prints it. */
export const NIGHTFALL_DURATION_LINE = /^-(\d+(?:\.\d+)?)% additional Ailment Duration$/i;

/**
 * The build's Approaching Nightfall settlement line, or null. Two copies are two trigger rows: the first settles and removes every DoT, so the
 * second finds none; the largest percent is kept (provisional, the row order is not read).
 * @param {{ text: string, source?: string }[]} modifierTexts
 */
export function approachingNightfall(modifierTexts = []) {
  let found = null;
  for (const line of modifierTexts) {
    const match = String(line?.text ?? "").trim().match(NIGHTFALL_SETTLE_LINE);
    if (!match) continue;
    const percent = Number(match[1]);
    if (percent > 0 && (!found || percent > found.percent)) found = { percent, source: line.source || "Approaching Nightfall", text: String(line.text).trim(), label: "Approaching Nightfall" };
  }
  return found;
}

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
/**
 * A clause's badge and its reason, or null when the text is neither clause. The settlement: Provisional where the damage paths ran it (a Reap of
 * yours and a DoT), else Inactive with what is missing. The duration: In calc where an ailment (Ignite, Trauma, Wilt) is modeled, else Inactive.
 * @param {string} text the clause
 * @param {object} planner calculatePlanner's result
 */
export function nightfallLineStatus(text, planner) {
  const clause = String(text || "").trim();
  if (NIGHTFALL_SETTLE_LINE.test(clause)) {
    const sustained = planner?.damagePaths?.sustained, settle = sustained?.reaping?.nightfall;
    if (settle) {
      const linked = new Set((planner.skillDots || []).filter((item) => item.profile?.linked).map((item) => item.key));
      const areas = new Map((planner.skillDots || []).filter((item) => item.areaReadd).map((item) => [item.key, item.areaReadd]));
      const back = (key) => linked.has(key) ? ", its link adding it back the next frame" : areas.has(key) ? `, its area adding it back at its next check (every ${areas.get(key).checkIntervalSeconds} s while the area lives)` : "";
      const dot = (sustained.dots || []).filter((item) => Number.isFinite(item.heldShare)).map((item) => `${item.name} deals on ${round(item.heldShare * 100, 1)}% of the ticks${back(item.key)}`).join("; ");
      return { status: "Provisional", reason: `Each Reap of yours (${round(settle.removalsPerSecond)}/s) settles ${settle.percent}% of what your DoTs still hold, then removes every DoT until its next application${areas.size ? " or its area's next check" : ""}${dot ? ` (${dot})` : ""}. Provisional: how soon a linked DoT comes back${areas.size ? ", the frame an area's check re-adds it (open question nightfall-area-readd)" : ""} and whether the settlement is recorded as Reap damage (open question approaching-nightfall-settle).` };
    }
    const reaps = (sustained?.reaping?.sources || []).some((source) => (source.withoutNightfall?.reapsPerSecond ?? source.reapsPerSecond) > 0 && !source.follower);
    return { status: "Inactive", reason: !sustained ? "no damage over time on the dummy" : reaps ? "no damage over time on the dummy" : "no Reap of yours triggers" };
  }
  if (/^[+-]?\d+(?:\.\d+)?% additional (?:Damaging )?Ailment Duration$/i.test(clause)) {
    // An ailment the dummy carries: a modeled Ignite, Trauma or Wilt that deals damage (an ailment the build cannot inflict reads 0), or the beam's Ignite.
    const ailment = ["ignite", "trauma", "wilt"].some((key) => planner?.ailments?.[key]?.modeled && !planner.ailments[key].skillDot && planner.ailments[key].combat?.steadyDps > 0)
      || (planner?.activation?.activeNames?.has?.("Scorching Beam") && planner?.theoretical?.combat?.expectedActiveIgnite?.expectedDps > 0);
    return ailment ? { status: "In calc", reason: "" } : { status: "Inactive", reason: "no Ignite, Trauma or Wilt on the dummy; a skill's own DoT is no ailment" };
  }
  return null;
}

/** The revived affix's text as intake lines: its two clauses (one per record row), so each has its own reader and badge. */
export const nightfallIntakeText = (text) => String(text || "").replace(/\.\s+(?=Additionally settles)/i, "\n");

/**
 * The steady cycle under Approaching Nightfall, in expectation on 1/30 s frames, in the tick engine's order (src/tick-engine.js): the uses apply
 * the DoTs (a shared-timer DoT: the held share at the chance, the absent share at the chance while nothing is held, a success restarting the one
 * timer; independent stacks: each attempt an expected stack on its own timer, the oldest going at the limit; what lands first settles on the next
 * frame), a full-Affliction Reap fires in the buff stage before the DoT pass (it reads a fresh application), the DoT pass, then the other Reaps
 * (a "dealing damage over time" Reap needs a DoT dealt this frame), then the Affliction gain while any DoT record of yours is held. Every Reap of
 * yours settles its seconds of what is held (its steady per-DoT damage × what is held now ÷ the steady held DoT), then the percent of what the DoTs
 * still hold, then removes them (in the share of it that fired).
 *
 * @param {object} p
 * @param {{ key, unitDps, reapDps, applicationsPerSecond, chance?, notActiveChance?, durationSeconds, independent?, limit?, stacksPerApplication?, skillDot?, relink? }[]} p.dots
 *   relink: a linked skill DoT added again the frame after a removal (src/skill-damage-profiles.js `linked`); areaReadd: a persistent buff area's
 *   schedule { checks, lifeFrames } (src/area-dot-layers.js areaReaddSchedule): after a removal the area adds a fresh application at its first check
 *   after it, counted from the DoT's last application (the area's creation), while the area lives; a new application replaces the area (and drops a
 *   re-add still waiting); firstApplicationSeconds: the first use (the
 *   phase of the uses against the Reaps' timers, as the engine places it), else the first frame
 *   unitDps: the DoT per second of one held application (shared) or one stack (independent); reapDps: the steady held DoT a Reap's damage was built on
 *   areaHeld: the area also lays its layer again each time it ends (Nether Grasp, one layer at a time)
 *   blurRecords: { values, base } (Stab In The Back's Blur cycle, src/stab-blur-cycle.js, src/planner.js stabBlurRecordDot; a shared-timer DoT):
 *   each application's record reads Blur as it stands o frames after the DoT's last cast, so it deals values[o] ÷ base of unitDps (the ledger holds
 *   base), the attacker's own value fixed for the record (R4)
 * @param {object[]} p.sources src/reaping-model.js calculateMultiSourceReaping's `sources` (trigger, recoverySeconds, intervalSeconds, perDot,
 *   afflictionRemovedPercent, usesPerSecond, usesPerTrigger, follower)
 * @param {number} p.percent the settled share (35 on the affix)
 * @param {number} [p.afflictionPerSecond] the build's Affliction per second (a full-Affliction Reap waits for the rating)
 * @param {number} [p.seconds] the run; the average is over its last `measureSeconds`
 * @param {string} [p.emptyReap] "fires" (default, the tick engine's rule: a full-Affliction Reap at its recovery fires, and spends it, with no DoT
 *   to settle) | "waits" (it waits for a DoT; the open question's alternative)
 * @returns {{ dots: { [key]: { dps, heldShare } }, sources: { reapsPerSecond, reapingDps }[], settleDps, removalsPerSecond, afflictionRating }}
 */
export function nightfallSteadyCycle({ dots = [], sources = [], percent = 0, afflictionPerSecond = 0, seconds = 40, measureSeconds = 30, emptyReap = "fires" }) {
  const frames = Math.round(seconds * FPS), from = frames - Math.round(Math.min(seconds, measureSeconds) * FPS);
  const live = dots.filter((dot) => dot.unitDps > 0 && dot.applicationsPerSecond > 0 && dot.durationSeconds > 0);
  const state = live.map((dot) => ({
    dot, independent: Boolean(dot.independent), limit: Math.max(1, dot.limit ?? 1), perApplication: Math.max(0, dot.stacksPerApplication ?? 1),
    mass: 0, fresh: 0, expiry: 0, stacks: [], weighted: 0, weightedFresh: 0, castFrame: null, first: Math.max(1, Math.ceil((dot.firstApplicationSeconds ?? 0) * FPS - EPS)), uses: 0, dealt: 0, heldTicks: 0, relinkAt: Infinity, areaStart: null, readdAt: Infinity,
    life: Math.max(1, Math.ceil(dot.durationSeconds * FPS - EPS)), interval: FPS / dot.applicationsPerSecond,
    chance: Math.max(0, Math.min(1, dot.chance ?? 1)), notActive: Math.max(0, Math.min(1, dot.notActiveChance ?? dot.chance ?? 1))
  }));
  for (const item of state) item.next = item.first;
  // A record's own factor (blurRecords): 1 without one.
  const recordFactor = (item, frame) => {
    const records = item.dot.blurRecords;
    if (!records || item.castFrame === null) return 1;
    const table = records.values || [], index = Math.max(0, Math.min(table.length - 1, frame - item.castFrame));
    return records.base > 0 ? (table[index] ?? records.base) / records.base : 1;
  };
  // What a shared timer holds weighted by each record's factor (the mass alone without blurRecords).
  const weighted = (item) => item.dot.blurRecords ? item.weighted : item.mass;
  // What a DoT holds now (a shared timer's held share; the expected stacks), what of it settles on this frame's pass, and what it still holds.
  const held = (item) => item.independent ? item.stacks.reduce((sum, stack) => sum + stack.weight, 0) : item.mass;
  const settling = (item, frame) => item.independent ? item.stacks.reduce((sum, stack) => sum + (stack.frame < frame ? stack.weight : 0), 0) : Math.max(0, item.mass - item.fresh);
  const settlingWeighted = (item, frame) => item.independent || !item.dot.blurRecords ? settling(item, frame) : Math.max(0, item.weighted - item.weightedFresh);
  const heldWeighted = (item) => item.independent ? held(item) : weighted(item);
  const remaining = (item, frame, beforePass) => {
    const left = (expiry, fresh) => Math.max(0, expiry - frame + (beforePass && !fresh ? 1 : 0)) / FPS;
    return item.independent ? item.stacks.reduce((sum, stack) => sum + stack.weight * left(stack.expiry, stack.frame === frame), 0) : weighted(item) * left(item.expiry, item.fresh > 0 && item.mass - item.fresh <= EPS);
  };
  const reaps = sources.map((source) => ({
    source, last: null, fires: 0, damage: 0, uses: 0, ready: 1, nextUse: 1,
    // A Reap's own recovery is continuous, ready on the first frame at or after it with the remainder carried (src/tick-frames.js reapGateReady /
    // reapGateRestart, the tick engine's rule; user decision 2026-12-20); the source's recoverySeconds are whole frames for a full-Affliction Reap
    // that removes Affliction (user decision 2026-12-31), so nothing is carried there; a Reap with no recovery of its own (a skill use, a cast on your Reaps)
    // keeps its use interval on whole frames.
    carry: source.trigger !== "skill use" && source.trigger !== "Reaping",
    gate: source.trigger !== "skill use" && source.trigger !== "Reaping" ? Math.max(0, source.recoverySeconds ?? source.intervalSeconds ?? 0) * FPS : Math.max(1, Math.ceil(((source.recoverySeconds ?? source.intervalSeconds ?? 0) * FPS) - EPS)),
    mine: !source.follower && source.holder !== "follower",
    kind: source.trigger === "full Affliction" ? "affliction" : source.trigger === "dealing damage over time" ? "dot" : /^inflicting /.test(source.trigger) ? "success" : source.trigger === "max channeled stacks" || source.trigger === "skill use" || source.trigger === "Reaping" ? "uses" : null
  })).filter((reap) => reap.kind && Number.isFinite(reap.source.intervalSeconds) && reap.source.intervalSeconds > 0);
  // Per DoT key, the damage one Reap settles on the steady held DoT (the planner's perDot: per-second × seconds × scope × its settle scale).
  const perDot = (reap, key) => (reap.source.perDot || []).find((item) => item.key === key)?.damage || 0;
  const removal = (reap) => reap.kind === "affliction" ? Math.max(0, Math.min(100, reap.source.afflictionRemovedPercent ?? 0)) : 0;
  let rating = 100, settled = 0, removals = 0, ratingSum = 0;
  const ready = (reap, frame) => reap.carry ? reapGateReady(reap.last, frame, reap.gate) : reap.last === null || frame - reap.last >= reap.gate;
  const fire = (reap, frame, mass, beforePass) => {
    reap.last = reap.carry ? reapGateRestart(reap.last, frame, reap.gate) : frame;
    if (!(mass > 0)) return;
    let damage = 0, left = 0;
    for (const item of state) {
      const now = heldWeighted(item) * item.dot.unitDps;
      if (!(now > 0)) continue;
      damage += perDot(reap, item.dot.key) * now / Math.max(EPS, item.dot.reapDps);
      left += remaining(item, frame, beforePass) * item.dot.unitDps;
    }
    const measured = frame > from;
    if (measured) { reap.fires += mass; reap.damage += damage * mass; }
    if (!reap.mine) return;
    if (measured) { settled += left * percent / 100 * mass; removals += mass; }
    const keep = Math.max(0, 1 - mass);
    for (const item of state) {
      // A linked DoT (Mind Control) is added again on the link's next update: the next frame's Skill stage.
      if (item.dot.relink && held(item) > EPS) item.relinkAt = frame + 1;
      // A persistent buff area's DoT: its area adds a fresh layer at its first check after the removal (a Reap fired before the DoT pass is answered
      // by that frame's check, which runs after the pass), while the area lives.
      else if (item.dot.areaReadd && !item.independent && held(item) > EPS) {
        const at = nextAreaCheckFrame(item.dot.areaReadd, item.areaStart, beforePass ? frame - 1 : frame);
        if (at !== null && at < item.readdAt) item.readdAt = at;
      }
      item.mass *= keep;
      item.fresh *= keep;
      item.weighted *= keep;
      item.weightedFresh *= keep;
      for (const stack of item.stacks) stack.weight *= keep;
      if (!(keep > 0)) item.stacks.length = 0;
    }
    rating = Math.max(0, rating - removal(reap));
  };
  const anyHeld = () => state.some((item) => held(item) > EPS);
  for (let frame = 1; frame <= frames; frame += 1) {
    // Skill stage: the applications (the k-th at ceil(k × interval), the carry rule), and the uses a use-driven Reap counts.
    const successes = new Map();
    for (const item of state) {
      item.fresh = 0;
      item.weightedFresh = 0;
      if (item.relinkAt <= frame && !item.independent) {
        item.relinkAt = Infinity;
        const back = 1 - item.mass;
        item.fresh = back;
        item.mass = 1;
        item.weighted += back * recordFactor(item, frame);
        item.weightedFresh = back * recordFactor(item, frame);
        item.expiry = frame + item.life;
      }
      while (item.next <= frame + EPS) {
        let landed;
        if (item.independent) {
          landed = item.chance;
          item.stacks.push({ weight: item.chance * item.perApplication, expiry: frame + item.life, frame });
          let over = held(item) - item.limit;
          for (const stack of item.stacks) { if (!(over > 1e-12)) break; const cut = Math.min(stack.weight, over); stack.weight -= cut; over -= cut; }
          item.stacks = item.stacks.filter((stack) => stack.weight > 1e-15);
        } else {
          const before = item.mass, fresh = (1 - before) * item.notActive;
          item.mass = before + fresh;
          item.fresh += fresh;
          item.expiry = frame + item.life;
          // A cast: its records read their factor from this frame (a new area holds the whole layer as this cast's).
          if (item.dot.blurRecords) { item.castFrame = frame; item.weighted = item.mass * recordFactor(item, frame); item.weightedFresh = Math.min(item.weighted, item.weightedFresh + fresh * recordFactor(item, frame)); }
          landed = before * item.chance + fresh;
        }
        // The cast's new area replaces the old one: its re-add (if one was waiting) goes with it.
        if (item.dot.areaReadd) { item.areaStart = frame; item.readdAt = Infinity; }
        // A skill's own DoT is no ailment for an "inflicting" Reap (wiring audit W2 gap 2).
        if (!item.dot.skillDot) successes.set(item.dot.key, (successes.get(item.dot.key) || 0) + landed);
        item.uses += 1;
        item.next = item.first + Math.ceil(item.uses * item.interval - EPS);
      }
    }
    for (const reap of reaps) {
      if (reap.kind !== "uses" || !(reap.source.usesPerSecond > 0)) continue;
      while (reap.nextUse <= frame + EPS) { reap.uses += 1; reap.nextUse = Math.ceil((reap.uses + 1) * FPS / reap.source.usesPerSecond - EPS); reap.ready += 1; }
    }
    // Buff stage: a full-Affliction Reap at its recovery while the rating is full.
    for (const reap of reaps) if (reap.kind === "affliction" && rating >= 100 - EPS && ready(reap, frame) && (emptyReap !== "waits" || anyHeld())) fire(reap, frame, 1, true);
    // DoT pass, then each DoT's expiry on this frame.
    let dealt = false;
    for (const item of state) {
      const now = settling(item, frame);
      if (now > 0) { dealt = true; if (frame > from) { item.dealt += settlingWeighted(item, frame) * item.dot.unitDps / FPS; item.heldTicks += item.independent ? Math.min(1, now) : now; } }
      if (item.independent) item.stacks = item.stacks.filter((stack) => frame < stack.expiry);
      else if (frame >= item.expiry && item.fresh <= 0) {
        // (Its area lays the next one at its first check from this frame on, after the expiry.)
        if (item.dot.areaHeld && item.mass > EPS) item.readdAt = Math.min(item.readdAt, nextAreaCheckFrame(item.dot.areaReadd, item.areaStart, frame - 1) ?? Infinity);
        item.mass = 0; item.weighted = 0;
      }
    }
    // A persistent buff area's check after this pass and its expiries: the share of its layer that is gone comes back, a fresh application (it
    // settles from the next frame) on the DoT's duration.
    for (const item of state) {
      if (!(item.readdAt <= frame)) continue;
      item.readdAt = Infinity;
      const missing = 1 - item.mass;
      if (!(missing > EPS)) continue;
      item.fresh += missing;
      item.mass = 1;
      item.weighted += missing * recordFactor(item, frame);
      item.weightedFresh += missing * recordFactor(item, frame);
      item.expiry = frame + item.life;
    }
    // Reap flush, in the sources' order: a DoT Reap needs a DoT dealt and one still held; a success Reap the share that landed; a use Reap its count.
    for (const reap of reaps) {
      if (!ready(reap, frame)) continue;
      if (reap.kind === "dot") { if (dealt && anyHeld()) fire(reap, frame, 1, false); continue; }
      if (reap.kind === "success") {
        const named = String(reap.source.trigger).match(/^inflicting (Ignite|Trauma|Wilt)$/)?.[1]?.toLowerCase();
        const share = named ? successes.get(named) || 0 : Math.max(0, ...successes.values());
        if (share > 0) fire(reap, frame, Math.min(1, share), false);
        continue;
      }
      if (reap.kind === "uses" && reap.ready >= (reap.source.usesPerTrigger || 1) && anyHeld()) { reap.ready = 0; fire(reap, frame, 1, false); }
    }
    // Affliction: the engine gains while any record of yours is on the dummy after the pass (src/tick-engine.js ownDotHeld), a held share counting whole.
    if (afflictionPerSecond > 0 && anyHeld()) rating = Math.min(100, rating + afflictionPerSecond / FPS);
    if (frame > from) ratingSum += rating;
  }
  const span = (frames - from) / FPS;
  return {
    dots: Object.fromEntries(state.map((item) => [item.dot.key, { dps: item.dealt / span, heldShare: item.heldTicks / (frames - from) }])),
    sources: sources.map((source) => { const reap = reaps.find((item) => item.source === source); return reap ? { reapsPerSecond: reap.fires / span, reapingDps: reap.damage / span } : { reapsPerSecond: 0, reapingDps: 0 }; }),
    settleDps: settled / span,
    removalsPerSecond: removals / span,
    afflictionRating: ratingSum / (frames - from)
  };
}
