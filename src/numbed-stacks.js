// Numbed held on the dummy from the build's own sources (user decision 2026-12-07, "yes change Numbed"; research/numbed-stacks-thunder-spike-2026-12-07.md).
//
// Buff 170 (config_char_buff "mabi"; proven): subtype 2 (layers on one instance, each with its own timer), one instance for every caster, cap 10,
// stack mode 1 (at the cap the oldest layer goes), default 2 s. Field 2006881 (Numbed base duration) 2.0; a layer lasts 2 s × (1 + Σ "+X% Numbed
// Duration", attr 3601 on tag 5100009, the attacker's).
//
// How layers reach the dummy (game records and client):
// - Node 347 (an affix that inflicts Numbed directly: Thunder Spike's True Body 413525792, the revived family 16227245, Thunder Focus: Tremor
//   867336064, Voltaic Ripple: Jolt 676191232) adds its buffCount layers through 0x141f4d020 → 0x141f4c9f0, which reads no Numbed state of the
//   target (proven given two identifications, research note §3.1): it adds layers on a Numbed dummy too, behind its own gates (True Body: gate 206,
//   1 s on whole frames, once a frame per target). Thunder Spike: Numb (Magnificent)'s affix 705160704 is the same node 347 (buffCount 1,
//   bUseAdditinal) on each hit of the supported skill's Shadows (trigger 1000033 on [this skill, 6020014], no once-a-frame flag, no gate 206)
//   behind a 10 m range gate (the dummy stands within 10 m) and a p0 chance (node 188): every Shadow landing rolls, a success adds its layers
//   (kind "direct"; Rosa bug report check 2026-12-07). Selves of All Realms on Thunderbolt Overload (record 2998709): node 347 on every hit of that
//   skill while the buff is on you, with no chance or gate and its bUseAdditinal off, so no "additional stack(s)" on it (kind "direct", 2026-12-23).
// - "Inflicts N additional stack(s) of Numbed" (record 173497728: node 343 on buff 170, layerNum p0, on the holder) adds N to each application of
//   yours (inferred: open question numbed-extra-stacks-on-numbed). Not to the follower's or your Minions' (another holder).
// - A Numbed chance (field 2006530: "+X% Numbed chance" 610248064, "Inflicts Numbed when dealing Hit Lightning Damage" 5729437, High Voltage
//   15846133 on its skill) rolls on a Lightning hit. The manual (rule 1002000720, keyword 762): "the first Lightning hit has a chance to inflict 1
//   stack"; "when hitting a Numbed enemy, Lightning Damage inflicts 1 stack of Numbed for every X% of the sum of Max Energy Shield and Life dealt".
//   So the roll inflicts only on a clean dummy, and on a Numbed one the hit only feeds the store (NUMBED_CHANCE_ON_NUMBED "store"; the hit-side
//   roll was not traced in the client: open question numbed-chance-on-numbed). The follower's storm and your Minions' chance are the same path.
// - The per-attacker store (client 0x141ef1180, proven): while the target is Numbed, each attacker's Lightning damage dealt by hits fills its own
//   store; every whole θ × (Max Life + Max Energy Shield) in it adds a stack, the rest carries. θ = field 2006882 (10%, + the "-X% to the Max Life
//   and Energy Shield thresholds for inflicting Numbed" lines 34241764, floor 1%). The dummy's Max Life is template 103's 199,999,999,999,999
//   (src/dummy-target.js): one stack needs θ × 2 × 10¹⁴ of Lightning damage, so the store adds almost nothing below tens of T a second.
//
// Held stacks (steady state, closed form): Σ over node 347 sources of the mean layers held (a periodic group of k layers every P s, each lasting D:
// the floor / ceil count of groups alive, capped), the clean-only sources in the time no node 347 source covers, the store's conversions while
// the dummy is Numbed, all capped at 10. A source this file cannot rate (a node 347 skill with no measured rate, Tremor's Focus-scaled count,
// Jolt's Reaps, any other Numbed line) keeps the dummy at the cap, as every Numbed source did before (best case).

import { DUMMY_MAX_LIFE, DUMMY_MAX_ENERGY_SHIELD } from "./dummy-target.js";
import { normalizePercentageText } from "./percentage-text.js";

export const NUMBED_BUFF = Object.freeze({ id: 170, cap: 10, baseSeconds: 2, defaultThresholdPercent: 10, minThresholdPercent: 1 });
// The reading of a Numbed chance roll on an already-Numbed target: "store" (the manual: it only feeds the store) or "layer" (it adds its layers).
export const NUMBED_CHANCE_ON_NUMBED = "store";
const FRAME_SECONDS = 1 / 30;
const round = (value) => Math.round(value * 10000) / 10000;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

export const NUMBED_LINES = Object.freeze({
  duration: /^([+-]\d+(?:\.\d+)?)% Numbed Duration$/i,
  extra: /^Inflicts (\d+(?:\.\d+)?) additional stack\(s\) of Numbed$/i,
  threshold: /^([+-]\d+(?:\.\d+)?)% to the Max Life and Energy Shield thresholds for inflicting Numbed$/i,
  trueBody: /^When the skill's Shadow Strike True Body hits an enemy, it inflicts (\d+) stack of Numbed on enemies within [\d.]+ ?m of the enemy hit\. Interval: ([\d.]+) ?s$/im,
  revived: /^Every (\d+) time\(s\) Lightning Damage is dealt, inflicts (\d+) stack\(s\) of Numbed on enemies within [\d.]+ ?m nearby\. Interval: ([\d.]+) ?s$/i,
  // Thunder Spike: Numb (Magnificent) (affix 705160704), inside the support's joined text: a chance per Shadow hit.
  shadowChance: /(\d+(?:\.\d+)?)% chance to inflict (\d+) stack of Numbed on enemies within a [\d.]+ ?m radius when the supported skill's Shadows hit an enemy/i
});

const sumLines = (lines, pattern) => (lines || []).reduce((total, line) => {
  if (line?.origin === "derived") return total;
  const match = clean(line?.text).match(pattern);
  return match ? total + Number(match[1]) * (Number(line.multiplier ?? 1) || 1) : total;
}, 0);

/** A layer of your Numbed: 2 s (field 2006881) × (1 + Σ Numbed Duration, attr 3601 on 5100009). */
export function numbedDurationSeconds(lines = []) {
  return NUMBED_BUFF.baseSeconds * Math.max(0, 1 + sumLines(lines, NUMBED_LINES.duration) / 100);
}
/** "Inflicts N additional stack(s) of Numbed" (record 173497728) summed: N more layers on each of your applications. */
export function numbedExtraLayers(lines = []) { return sumLines(lines, NUMBED_LINES.extra); }
/** Field 2006882: 10% + the threshold lines (34241764), at least 1% (the field record's lower bound, inferred). */
export function numbedThresholdPercent(lines = []) {
  return Math.max(NUMBED_BUFF.minThresholdPercent, NUMBED_BUFF.defaultThresholdPercent + sumLines(lines, NUMBED_LINES.threshold));
}
/** Lightning damage per store stack on the dummy: θ × (Max Life + Max Energy Shield). */
export function numbedStoreThreshold(thresholdPercent) {
  return thresholdPercent / 100 * (DUMMY_MAX_LIFE + DUMMY_MAX_ENERGY_SHIELD);
}
/** A fixed node 206 gate on whole frames (nearest frame, at least one), in seconds. */
export const gateSeconds = (seconds) => Math.max(1, Math.round(Number(seconds) * 30)) * FRAME_SECONDS;

// A periodic group of `layers` every `period` s, each layer `duration` s: the count alternates between ⌊D ÷ P⌋ and ⌈D ÷ P⌉ groups alive.
function periodicMean(layers, period, duration, cap) {
  if (!(period > 0) || !(layers > 0) || !(duration > 0)) return { mean: 0, coverage: 0 };
  const ratio = duration / period, whole = Math.floor(ratio), part = ratio - whole;
  const at = (groups) => Math.min(cap, layers * groups);
  return { mean: (1 - part) * at(whole) + part * at(whole + 1), coverage: Math.min(1, ratio) };
}

/**
 * The dummy's held Numbed stacks from the build's sources.
 * @param {object} p
 * @param {object[]} p.sources
 *   { kind: "gated", label, hitsPerSecond, gateSeconds, layers } (node 347 behind a gate: one group per gate, then the next qualifying hit) |
 *   { kind: "periodic", label, groupsPerSecond, layers } (node 347 at a measured rate: the revived family) |
 *   { kind: "direct", label, successesPerSecond, layers, how } (node 347 behind a chance on each qualifying hit, Numbed or not: Thunder Spike:
 *     Numb's Shadow hits; read like the periodic sources, a success's layers each on its own timer; `share`: the part of the time its buff is on you,
 *     Selves of All Realms on Thunderbolt Overload) |
 *   { kind: "chance", label, attemptsPerSecond, chancePercent | successesPerSecond, layers, durationSeconds, holder } (clean-only: yours, the follower's, your Minions';
 *     `held` / `coverage` given instead for a source with no measured rate) |
 *   { kind: "unrated", label, reason } (keeps the cap)
 * @param {number} p.durationSeconds your layers' duration
 * @param {object[]} [p.stores] { label, lightningDps, thresholdPercent, layers } per attacker group (your hits)
 * @returns {{ stacks, cap, durationSeconds, coverage, parts: object[], unrated: object[], reason }}
 */
export function numbedHeldStacks({ sources = [], durationSeconds = NUMBED_BUFF.baseSeconds, stores = [], chanceOnNumbed = NUMBED_CHANCE_ON_NUMBED } = {}) {
  const cap = NUMBED_BUFF.cap, D = durationSeconds;
  const parts = [], unrated = sources.filter((source) => source.kind === "unrated");
  let mean = 0, uncovered = 1;
  const layered = (source, groupsPerSecond, how) => {
    const share = source.share ?? 1, whole = periodicMean(source.layers, 1 / groupsPerSecond, D, cap);
    const held = whole.mean * share, coverage = whole.coverage * share;
    mean += held; uncovered *= 1 - coverage;
    parts.push({ kind: source.kind, label: source.label, groupsPerSecond: round(groupsPerSecond), layers: source.layers, stacks: round(held), coverage: round(coverage), periodic: true, ...(share < 1 ? { share } : {}), ...(source.ownEffectPercent ? { ownEffectPercent: source.ownEffectPercent } : {}), ...(source.noExtras ? { noExtras: true } : {}), how });
  };
  for (const source of sources) {
    if (source.kind === "gated") {
      const hits = Number(source.hitsPerSecond) || 0;
      if (!(hits > 0)) { parts.push({ kind: "gated", label: source.label, groupsPerSecond: 0, layers: source.layers, stacks: 0, coverage: 0, how: "no qualifying hit lands" }); continue; }
      // The gate opens every gate s; the next qualifying hit fires it: on average half a hit interval later (hits on whole frames, so less one frame).
      const wait = Math.max(0, (1 / Math.min(30, hits) - FRAME_SECONDS) / 2);
      const period = source.gateSeconds + wait;
      layered(source, 1 / period, `${source.layers} layer(s) every ${round(period)} s (gate ${round(source.gateSeconds)} s + ${round(wait)} s for the next hit)`);
    } else if (source.kind === "periodic") {
      if (!(source.groupsPerSecond > 0)) continue;
      layered(source, source.groupsPerSecond, `${source.layers} layer(s) × ${round(source.groupsPerSecond)} a second`);
    } else if (source.kind === "direct") {
      if (!(source.successesPerSecond > 0)) { parts.push({ kind: "direct", label: source.label, groupsPerSecond: 0, layers: source.layers, stacks: 0, coverage: 0, how: source.how || "no qualifying hit lands" }); continue; }
      layered(source, source.successesPerSecond, `${source.layers} layer(s) per success, ${round(source.successesPerSecond)} a second (${source.how})`);
    } else if (source.kind === "chance" && chanceOnNumbed === "layer" && source.attemptsPerSecond > 0) {
      // The alternative reading: every successful roll adds its layers, Numbed or not (once a frame per target).
      const p = Number.isFinite(source.successesPerSecond) ? Math.min(1, source.successesPerSecond / source.attemptsPerSecond) : Math.min(1, Math.floor(Math.max(0, source.chancePercent)) / 100);
      layered({ ...source }, Math.min(30, source.attemptsPerSecond) * p, `${source.layers} layer(s) per success (alternative reading: rolls on a Numbed dummy)`);
    }
  }
  const covered347 = 1 - uncovered;
  // The stores: while the dummy is Numbed each attacker's Lightning damage converts at λ = DPS ÷ (θ × Life) a second, each conversion `layers`
  // layers for D s. The store fills continuously and converts at each whole threshold, so its conversions are periodic (every 1 ÷ λ s): alone it
  // holds the dummy Numbed min(1, λD) of the time once something has Numbed it, its layers the floor / ceil count of conversions alive.
  const storeParts = stores.map((store) => {
    const threshold = numbedStoreThreshold(store.thresholdPercent);
    const conversions = threshold > 0 ? (Number(store.lightningDps) || 0) / threshold : 0;
    return { store, threshold, conversions, layersPerSecond: conversions * store.layers, coverage: Math.min(1, conversions * D), periodic: conversions > 0 ? periodicMean(store.layers, 1 / conversions, D, cap).mean : 0 };
  });
  const storeUncovered = storeParts.reduce((rest, part) => rest * (1 - part.coverage), 1);
  // Clean-only sources (the "store" reading): one inflicts its layers when the dummy holds no Numbed, then waits for the layers to end. They fill the
  // time no node 347 source and no store covers; the dummy holds the best of them there.
  let clean = null;
  const gap = uncovered * storeUncovered;
  if (chanceOnNumbed !== "layer") for (const source of sources.filter((item) => item.kind === "chance")) {
    let held, ownCoverage;
    if (Number.isFinite(source.held)) { held = source.held; ownCoverage = Number.isFinite(source.coverage) ? source.coverage : 1; }
    else {
      const attempts = Math.min(30, Number(source.attemptsPerSecond) || 0);
      const p = Number.isFinite(source.successesPerSecond) ? (attempts > 0 ? Math.min(1, source.successesPerSecond / Math.min(30, Number(source.attemptsPerSecond))) : 0) : Math.min(1, Math.floor(Math.max(0, Number(source.chancePercent) || 0)) / 100);
      if (!(attempts > 0) || !(p > 0)) continue;
      const layerSeconds = source.durationSeconds ?? D;
      // From the last layer's end to the next success: half an attempt interval, then a geometric run of misses.
      const wait = (1 / attempts) * (1 / p - 0.5);
      ownCoverage = layerSeconds / (layerSeconds + wait);
      held = Math.min(cap, source.layers) * ownCoverage;
    }
    const entry = { kind: "chance", label: source.label, holder: source.holder ?? "you", layers: source.layers, stacks: round(held * gap), coverage: round(ownCoverage), how: Number.isFinite(source.held) ? source.how ?? "held" : `${source.layers} layer(s) per success on a clean dummy, up ${round(ownCoverage * 100)}% of the time` };
    parts.push(entry);
    if (!clean || held > clean.held) clean = { held, coverage: ownCoverage, entry };
  }
  if (clean) mean += clean.held * gap;
  // Numbed by anything: the node 347 sources, the clean-only one in its gaps, then the stores (which need the dummy Numbed to start).
  const numbedOther = 1 - uncovered * (clean ? 1 - clean.coverage : 1);
  let coverage = numbedOther > 0 ? 1 - gap * (clean ? 1 - clean.coverage : 1) : 0;
  let storeHeld = 0;
  for (const part of storeParts) {
    const held = numbedOther > 0 ? Math.min(cap, part.periodic * coverage) : 0;
    storeHeld += held;
    parts.push({ kind: "store", label: part.store.label, lightningDps: part.store.lightningDps, thresholdPercent: round(part.store.thresholdPercent), threshold: part.threshold, layersPerSecond: part.layersPerSecond, stacks: round(held), coverage: round(part.coverage), sustains: part.conversions * D >= 1,
      how: `${round(part.store.thresholdPercent)}% × ${DUMMY_MAX_LIFE.toLocaleString("en-US")} Max Life = ${part.threshold.toExponential(3)} Lightning damage a stack (client 0x141ef1180); ${(Number(part.store.lightningDps) || 0).toExponential(3)} a second gives ${part.conversions.toExponential(3)} conversions (× ${part.store.layers} layers) a second while Numbed` });
  }
  if (!(numbedOther > 0)) coverage = 0;
  mean += storeHeld;
  const stacks = unrated.length ? cap : Math.min(cap, mean);
  const reason = unrated.length ? `held at ${cap} (best case): ${unrated.map((item) => `${item.label} (${item.reason})`).join("; ")}`
    : `${round(stacks)} stacks held (buff 170: cap ${cap}, each layer its own ${round(D)} s): ${parts.filter((part) => part.stacks > 0 || part.kind !== "store").map((part) => `${part.label} ${part.stacks}`).join(", ") || "no source"}`;
  // The share of time at each stack count (for "at least N stacks" lines): each periodic source two counts (its floor / ceil groups alive), the
  // clean-only source its layers in its share of the gaps, each store its two counts while the dummy is Numbed; read as independent, capped.
  let distribution = [1];
  const convolve = (pairs) => {
    const next = Array(cap + 1).fill(0);
    distribution.forEach((p, count) => { if (p > 0) for (const [layers, q] of pairs) if (q > 0) next[Math.min(cap, count + layers)] += p * q; });
    distribution = next;
  };
  const twoPoint = (layers, ratio, weight = 1) => { const whole = Math.floor(ratio), part = ratio - whole; return [[0, 1 - weight], [layers * whole, weight * (1 - part)], [layers * (whole + 1), weight * part]]; };
  if (unrated.length) distribution = [...Array(cap).fill(0), 1];
  else {
    for (const part of parts) if (part.periodic && part.groupsPerSecond > 0) convolve(twoPoint(part.layers, D * part.groupsPerSecond, part.share ?? 1));
    if (clean) { const q = Math.min(1, clean.coverage * gap); convolve([[0, 1 - q], [Math.min(cap, clean.entry.layers), q]]); }
    if (numbedOther > 0) for (const part of storeParts) if (part.conversions > 0) convolve(twoPoint(part.store.layers, D * part.conversions, coverage));
  }
  return { stacks: round(stacks), rawStacks: mean, cap, durationSeconds: round(D), coverage: round(unrated.length ? 1 : coverage), parts, unrated, reason, chanceOnNumbed, distribution };
}

/**
 * A source's own Numbed Effect ("+X% Numbed Effect inflicted by this skill", attr 3401 on [this skill, Numbed]) over all the stacks held: its layers'
 * share of them. The sources with layers of their own share the cap by what they offer (at the cap the oldest layer goes, so the faster source holds
 * more); a clean-only chance keeps its stacks; the store's are left to the skill whose hits fill it. Returns [{ label, percent, share }].
 */
export function numbedOwnEffects(held) {
  const parts = held?.parts || [];
  if (!parts.some((part) => part.ownEffectPercent)) return [];
  const offered = (part) => part.periodic ? part.layers * part.groupsPerSecond * held.durationSeconds * (part.share ?? 1) : 0;
  const layered = parts.reduce((total, part) => total + offered(part), 0), scale = layered > held.cap ? held.cap / layered : 1;
  const clean = Math.max(0, ...parts.filter((part) => part.kind === "chance" && !part.periodic).map((part) => part.stacks));
  const all = layered * scale + clean;
  return parts.filter((part) => part.ownEffectPercent && offered(part) > 0).map((part) => { const share = offered(part) * scale / all; return { label: part.label, share, percent: part.ownEffectPercent * share }; });
}

/** The share of time the dummy holds at least `n` stacks, from a held result's distribution (the cap when not rated). */
export function numbedShareAtLeast(held, n) {
  const distribution = held?.distribution;
  if (!Array.isArray(distribution)) return 1;
  return Math.min(1, distribution.reduce((total, p, count) => total + (count >= n ? p : 0), 0));
}

/**
 * Thundercloud: Thunderous Blow in a support's text: { stacks, intervalSeconds } or null. Its Split 590939 holds buff 10091 on every unit in the cloud, whose affix
 * 502121024 is node 347 on each of the holder's hits (trigger 1000033 with no tag: any skill of yours, once a frame), behind node 6, a 1 s cooldown (no Cooldown
 * Recovery Speed: calcIncress false, ready at once), 3 layers (buffCount 3, bUseAdditinal: plus your "additional stack(s)" lines), Numbed or not.
 */
export function areaNumbed(text) {
  const match = clean(text).match(/All units within the supported skill's area gains a buff: Inflicts (\d+) stacks of Numbed on hit\. The effect has a ([\d.]+) ?s Interval for each/i);
  return match ? { stacks: Number(match[1]), intervalSeconds: Number(match[2]) } : null;
}
/** Thunder Spike: Numb's chance in a support's text (record 705160704): { chancePercent, stacks } or null. */
export function shadowNumbedChance(text) {
  const match = clean(text).match(NUMBED_LINES.shadowChance);
  return match ? { chancePercent: Number(match[1]), stacks: Number(match[2]) } : null;
}
