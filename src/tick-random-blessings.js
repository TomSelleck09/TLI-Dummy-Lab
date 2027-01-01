// The Blessings a random pick builds, on the tick loop (src/random-blessings.js; Dual Kismet: Unholy Grail, record 11275053; F5 of
// research/build-30t-serpent-beam-audit-2-2026-12-22.md). The planner holds every reader of these stacks at the steady stacks, so the loop puts a
// correction beside it: the mean, over the joint levels held on this frame, of the factor the reader's lines take at those levels over the steady one.
// - a hit part: its increased and additional damage lines and the flat damage added per stack, on this frame;
// - a damage over time (an ailment's or a skill's): the same lines, the attacker's own, fixed at each application;
// - Critical Strike Damage per stack and Agility's own Attack and Cast Speed: the mean stacks;
// - a Reap's recovery (Reaping Recovery Speed per stack): the mean speed, and for a Reap that fires at its recovery the mean of speed × value over
//   the product of the two means, as one state sets both.
// Not read, held at the steady stacks: Resistance Penetration per stack, Scorching Beam's own hits, your Minions' lines, Energy Shield and Armor.
import { RANDOM_BLESSINGS, randomBlessingWalk } from "./random-blessings.js";
import { parseBlessingRecovery } from "./blessing-gear-effects.js";
import { miraculousBlessingWalk } from "./miraculous-gain.js";
import { reapRecoveryFrames } from "./tick-frames.js";

const TICKS = 30, EPS = 1e-9;
// What the picks have built when the fight starts: nothing, or what they always hold where the casts go on out of combat (src/gain-start.js).
const START = ["from 0 at engagement", "as the casts before the fight left them"];
const NAMES = RANDOM_BLESSINGS.join("|");
const CONDITIONS = new Set(["blessingPerStack", "blessingActive", "blessingAtMax", "blessingAtLeast", "anyBlessingAtLeast"]);
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const sum = (values) => values.reduce((total, value) => total + value, 0);
// Lines held at a share of the time (the resolver's), not at a stack count.
const STATE_CONDITIONS = new Set(["blessingActive", "blessingAtMax", "blessingAtLeast", "anyBlessingAtLeast"]);

/** The Blessings built by random picks alone: every timed gain one, nothing that spends the stacks, none held from elsewhere. */
export function randomBlessingEntries(planner) {
  const entries = planner?.blessings?.entries || [];
  return entries.filter((entry) => entry.stacks > 0 && entry.layers?.reading === "periodic" && entry.layers.streams?.length > 0 && entry.layers.streams.every((stream) => stream.random)
    && !entry.ownStacks && !entry.consumptionCycle && !entry.consumedBy && !entry.miraculousGain && !entry.convertedTo && !entries.some((item) => item.convertedTo === entry.name));
}

// Every line that reads the stacks: { matches (a ledger line), at (its value at some stacks) }, its value's shape only (the caller divides by the steady).
function readersOf(planner, entries) {
  const readers = [], all = (stacks) => sum(Object.values(stacks)), maxOf = Object.fromEntries(entries.map((entry) => [entry.name, entry.maxStacks]));
  // The Blessing's own damage ("Focus Blessing", "Focus Blessing (blessing model)", with Divine Grace too).
  for (const { name } of entries) { const own = new RegExp(`^${name} Blessing(?: \\(Divine Grace\\))?(?: \\(blessing model\\))?$`); readers.push({ matches: (line) => own.test(String(line.source)), at: (stacks) => stacks[name] }); }
  // "+X% damage per stack of any / <name> Blessing" (src/blessing-model.js perStackLines).
  for (const item of [...(planner.blessings.damageSources || []), ...(planner.blessings.increasedSources || [])]) {
    const label = String(item.source).match(/: (-?[\d.]+)% × [\d.]+ Blessing stacks( \(multiplies\))?$/);
    if (!label) continue;
    const named = clean(item.text).match(new RegExp(`stack of (${NAMES}) Blessing`))?.[1] ?? null, each = Number(label[1]) / 100;
    const count = (stacks) => named ? stacks[named] ?? 0 : all(stacks);
    readers.push({ matches: (line) => String(line.source).replace(/ \(blessing model\)$/, "") === item.source, at: label[2] ? (stacks) => (1 + each) ** count(stacks) - 1 : count });
  }
  // The lines conditioned on the stacks (src/line-conditions.js), each body where a ledger holds it.
  for (const line of planner.lineEffects?.lines || []) {
    if (!line.active || !CONDITIONS.has(line.condition)) continue;
    const name = line.params?.name, least = Number(line.params?.stacks) || 0, cap = Number(line.params?.cap) || Infinity;
    const at = line.condition === "blessingPerStack" ? (stacks) => Math.min(cap, stacks[name]) : line.condition === "blessingActive" ? (stacks) => stacks[name] > EPS ? 1 : 0
      : line.condition === "blessingAtMax" ? (stacks) => stacks[name] >= maxOf[name] - EPS ? 1 : 0 : line.condition === "blessingAtLeast" ? (stacks) => stacks[name] >= least - EPS ? 1 : 0
        : (stacks) => Object.values(stacks).some((value) => value >= least - EPS) ? 1 : 0;
    for (const { derivedText } of line.bodies || []) if (derivedText) readers.push({ matches: (item) => item.source === line.source && clean(item.text) === clean(derivedText), at, ...(STATE_CONDITIONS.has(line.condition) ? { state: true } : {}) });
  }
  return readers;
}

// The last walk is kept: the recount runs the loop a second time for the span from the first damage, and an edit elsewhere leaves the casts as they are.
let kept = null;
function walkOf(input, draw) {
  if (draw) return randomBlessingWalk({ ...input, draw });
  const key = JSON.stringify(input);
  if (kept?.key !== key) kept = { key, walk: randomBlessingWalk(input) };
  return kept.walk;
}

/**
 * The loop's reading of a build's random Blessings, or null when it has none. `held(name)`: a Blessing the loop reads another way (a use the trigger
 * bus renews, a skill that spends it) stays out. `draw`: one run of dice, for the tests (src/random-blessings.js).
 * @returns {{ names: Set<string>, entries: object[], meanStacks, hitCorrections, dotCorrection, reapSpeed, reapShare, text }|null}
 */
export function randomBlessingProgram(planner, { seconds = 60, held = () => false, draw = null } = {}) {
  const entries = randomBlessingEntries(planner).filter((entry) => !held(entry.name));
  if (!entries.length) return null;
  const { streams } = entries[0].layers, casts = streams.flatMap((stream) => stream.random.casts);
  if (!casts.length) return null;
  const walk = walkOf({ casts, stacks: streams[0].stacks, outcomes: streams[0].random.outcomes, frames: Math.ceil((seconds + 5) / 10) * 10 * TICKS, ticksPerSecond: TICKS,
    types: entries.map((entry) => ({ name: entry.name, maxStacks: entry.maxStacks, durationFrames: Math.ceil(entry.layers.durationSeconds * TICKS - EPS) })) }, draw);
  const before = Number(casts.some((cast) => cast.outOfCombat));
  const perSecond = Math.round(sum(casts.map((cast) => cast.perSecond)) * 1e4) / 1e4, names = new Set(entries.map((entry) => entry.name));
  return { names, ...stackReaders(planner, entries, walk, { label: "Random Blessings", how: `at the Blessings a random pick has built by now, ${START[before]}` }),
    text: `${[...names].join(", ")} ${START[before]}: each of ${perSecond} casts a second${before ? "" : " (the first at engagement)"} gives ${streams[0].stacks} stacks of one Blessing out of ${streams[0].random.outcomes} at random, in expectation over what the picks can have built together (game record 11275053; open question elixir-random-blessing-gain)`
  };
}

/** The Blessings only Miraculous Gain fills (src/miraculous-gain.js). One your own gains hold as well keeps their reading (its extra stack at the average). */
export function miraculousBlessingEntries(planner) {
  const all = planner?.blessings?.entries || [];
  return planner?.miraculousGain?.blessings ? all.filter((entry) => entry.stacks > 0 && entry.miraculousGain?.from === 0 && !entry.ownStacks && !entry.consumptionCycle && !entry.consumedBy && !entry.convertedTo && !all.some((item) => item.convertedTo === entry.name)) : [];
}

/** The loop's reading of them, or null. */
export function miraculousBlessingProgram(planner) {
  const entries = miraculousBlessingEntries(planner);
  if (!entries.length) return null;
  const { casts, blessings: { seconds } } = planner.miraculousGain, before = Number(casts.some((cast) => cast.outOfCombat));
  const walk = miraculousBlessingWalk(casts, entries.map((entry) => ({ name: entry.name, maxStacks: entry.maxStacks, seconds: seconds[entry.name], extra: entry.miraculousGain.plus > 0 ? 1 : 0 })));
  const names = new Set(entries.map((entry) => entry.name));
  return { names, ...stackReaders(planner, entries, walk, { label: "Miraculous Gain", how: `at the Blessings its picks have filled by now, ${START[before]}`, cycle: true }),
    text: `${[...names].join(", ")} ${START[before]}: filled to the max by 1 in 13 Elixir casts, in expectation (game record 34363844; open question miraculous-gain-uniform)` };
}

/**
 * Every reader of some Blessings' stacks on the loop, each as a correction beside the value the planner holds: the mean, over the joint levels `walk`
 * gives for a frame, of what its lines take at those levels over what they take in the planner. `label` / `how` name it. `more`: readers of the walk's
 * own states ({ matches, at }, a Devour's buffed casts); `cycle`: the walk repeats and the planner holds a line read as "N stacks or more" at its share
 * of the cycle; `whole`: the parts outside the ledger too (a hit's Deterioration), at the mean of the parts that make them.
 */
export function stackReaders(planner, entries, walk, { label, how, more = [], cycle = false, whole = false, steadyMore = {} }) {
  const all = (planner.blessings?.entries || []), steady = { ...Object.fromEntries(all.map((entry) => [entry.name, entry.stacks])), ...steadyMore };
  const at = (combo) => ({ ...steady, ...combo });
  // Each reader's value at a level over its steady value; one that does not move with these Blessings is no reader.
  const readers = [...readersOf(planner, all), ...more].map((reader) => { const full = cycle && reader.state ? walk.cycleMean((combo) => reader.at(at(combo))) : reader.at(steady); return { ...reader, ratio: full ? (combo) => reader.at(at(combo)) / full : () => 1 }; })
    .filter((reader) => walk.combos.some((combo) => Math.abs(reader.ratio(combo) - 1) > EPS));
  const readerOf = (line) => line && Number(line.value) ? readers.find((reader) => reader.matches(line)) ?? null : null;
  // Lines of a ledger that read the stacks, each once (a line can sit on two lists): [{ value, ratio }].
  const found = (lists) => { const seen = new Set(); return lists.flatMap((list) => list || []).map((line) => { const reader = readerOf(line), key = `${line?.source}\u0000${line?.text ?? ""}\u0000${line?.value}`; if (!reader || seen.has(key)) return null; seen.add(key); return { value: Number(line.value), ratio: reader.ratio, source: line.source }; }).filter(Boolean); };
  // The factor a path takes at a level over the steady one: its increased pool, its additional lines, the flat damage per stack in its base.
  const factorOf = ({ increased = [], pool = 100, additional = [], added = [], base = 0 }) => (combo) =>
    (pool > 0 ? (pool + sum(increased.map((line) => line.value * (line.ratio(combo) - 1)))) / pool : 1)
    * additional.reduce((factor, line) => factor * (1 + line.value * line.ratio(combo) / 100) / (1 + line.value / 100), 1)
    * (base > 0 ? (base + sum(added.map((line) => line.value * (line.ratio(combo) - 1)))) / base : 1);
  const modifier = (factor, lines, extra = {}) => { const mean = walk.mean(factor); return { source: label, text: `${[...new Set(lines.map((line) => line.source))].join(", ")} ${how}${extra.attacker ? ", fixed at each application" : ""}`, liveKey: "blessings", layer: "additional", steadyAmount: 0, amount: (world) => (mean(world.frame) - 1) * 100, ...extra }; };
  const corrected = (reads) => { const lines = [...reads.increased, ...reads.additional, ...(reads.added || [])]; return lines.length ? { factor: factorOf(reads), lines } : null; };

  const hitReads = (component) => {
    const roll = component.roll ? (Number(component.roll.min) + Number(component.roll.max)) / 2 : 0;
    return corrected({ increased: found([component.increased]), pool: 100 * (Number(component.increasedFactor) || 1), additional: found([component.additional, component.combatAdditional]), added: found([component.addedSources]).map((line) => ({ ...line, value: line.value * (Number(component.effectiveness) || 100) / 100 })), base: roll });
  };
  const dotReads = (key) => {
    const dot = (planner.skillDots || []).find((item) => item?.key === key && item.modeled), ailment = planner.ailments?.[key], ledger = dot?.ledger ?? ailment?.shared?.ledger;
    if (dot) return corrected({ increased: found([ledger?.increased]), pool: 100 + sum((ledger?.increased || []).map((line) => Number(line.value) || 0)), additional: found([ledger?.additional, ledger?.combatAdditional]) });
    if (ledger) return corrected({ increased: found([ledger.increased]), pool: 100 + (ailment.sources?.increasedPercent ?? sum((ledger.increased || []).map((line) => Number(line.value) || 0))), additional: found([ledger.additional, ledger.extraTown, ledger.combatOutgoing, ledger.extraCombat, ailment.sources?.typed?.additional]) });
    // Scorching Beam's Ignite (src/theoretical-sources.js): its recipe lists.
    const lists = key === "ignite" ? planner.theoretical?.recipeLists : null;
    return lists ? corrected({ increased: found([lists.increased]), pool: 100 + (planner.theoretical?.calculation?.factors?.increasedDamagePercent ?? sum((lists.increased || []).map((line) => Number(line.value) || 0))), additional: found([lists.additional, (lists.combat || []).filter((line) => /^Additional/.test(String(line.category || "")))]) }) : null;
  };
  // Reaping Recovery Speed per stack: the pool the Reaps read (none where a line fixes the speed).
  const multi = planner.damagePaths?.sustained?.reaping, ignite = planner.theoretical?.combat?.reaping;
  const recovery = multi ? { percent: multi.recoveryPercent, lines: multi.modifiers?.recovery || [] } : ignite ? { percent: ignite.recoverySpeedPercent, lines: ignite.recoverySources || [] } : { percent: 0, lines: [] };
  const free = Math.abs(sum(recovery.lines.map((line) => Number(line.value) || 0)) - recovery.percent) < 1e-6;
  const speedLines = free ? recovery.lines.map((line) => {
    const own = parseBlessingRecovery(line.text), value = Number(line.value) || 0;
    if (own) { const total = Math.min(own.cap, sum(Object.values(steady))); return total > 0 ? { value, ratio: (combo) => Math.min(own.cap, sum(Object.values(at(combo)))) / total } : null; }
    const reader = readerOf(line);
    return reader ? { value, ratio: reader.ratio } : null;
  }).filter(Boolean) : [];
  const speedOf = speedLines.length ? factorOf({ increased: speedLines, pool: 100 + recovery.percent }) : null, meanSpeed = speedOf ? walk.mean(speedOf) : null;
  const stackMeans = Object.fromEntries(entries.map(({ name }) => [name, walk.mean((combo) => combo[name])]));
  // What the ledger does not split (a hit's Deterioration): the Erosion parts' factor, else every part's, by the damage each deals.
  const wholeOf = (parts, componentOf) => {
    const held = parts.filter((part) => componentOf(part)), erosion = held.filter((part) => componentOf(part).type === "Erosion"), makers = (erosion.length ? erosion : held).map((part) => ({ part, reads: hitReads(componentOf(part)), weight: Number(part.perUse) || 0 })), total = sum(makers.map((item) => item.weight));
    return total > 0 && makers.some((item) => item.reads) ? { factor: (combo) => sum(makers.map((item) => item.weight * (item.reads ? item.reads.factor(combo) : 1))) / total, lines: makers.flatMap((item) => item.reads?.lines || []) } : null;
  };
  return {
    entries, walk, meanStacks: (name, frame) => stackMeans[name](frame),
    /** The parts of one hit that read the stacks: one modifier each. `componentOf(part)` its ledger. */
    hitCorrections: (parts, componentOf) => parts.map((part) => { const reads = componentOf(part) ? hitReads(componentOf(part)) : whole ? wholeOf(parts, componentOf) : null; return reads ? modifier(reads.factor, reads.lines, { parts: [part.key] }) : null; }).filter(Boolean),
    /** What one hit's parts, and one damage over time, take over a whole cycle against the planner's averages: 1 but for lines that rise and fall together. */
    hitCycleFactor: (parts, componentOf) => { const total = sum(parts.map((part) => Number(part.perUse) || 0)); return total > 0 ? sum(parts.map((part) => { const reads = componentOf(part) ? hitReads(componentOf(part)) : whole ? wholeOf(parts, componentOf) : null; return (Number(part.perUse) || 0) * (reads ? walk.cycleMean(reads.factor) : 1); })) / total : 1; },
    dotCycleFactor: (key) => { const reads = dotReads(key); return reads ? walk.cycleMean(reads.factor) : 1; },
    /** One damage over time's modifier (the attacker's own, fixed at each application), or null. */
    dotCorrection: (key) => { const reads = dotReads(key); return reads ? modifier(reads.factor, reads.lines, { attacker: true }) : null; },
    /** A Reap's recovery speed over the steady one on this frame, or null when no stack is in it. */
    reapSpeed: meanSpeed ? (world) => meanSpeed(world.frame) : null,
    /**
     * For a Reap of this damage over time that fires at its recovery (`timing`: its base time and steady speed): the mean of rate × value over the
     * value's mean × the rate at the mean speed, the one the loop's gate takes, or null. The rate is 30 ÷ whole frames (src/tick-frames.js).
     */
    reapShare: (key, { baseSeconds = 1, speedFactor = 1 } = {}) => {
      const reads = speedOf ? dotReads(key) : null;
      if (!reads) return null;
      const rate = (speed) => 1 / reapRecoveryFrames(baseSeconds, speedFactor * speed);
      const value = walk.mean(reads.factor), both = walk.mean((combo) => reads.factor(combo) * rate(speedOf(combo)));
      return (world) => both(world.frame) / (value(world.frame) * rate(meanSpeed(world.frame)));
    }
  };
}
