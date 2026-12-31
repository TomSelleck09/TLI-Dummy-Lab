// Several skills Igniting beside Scorching Beam: each inflicting skill is its own stream of applications, with its own attempt rate, chance (a curse's and
// the not-Ignited one included), stacks a success and strength, as Trauma, Wilt and the generic Ignite read theirs (src/ailment-model.js). Until
// 2026-12-31 the other skills' attempts were folded into the beam's stream at the beam's own damage, so a weak second igniter (a Frost Shield at 4% of
// the beam's Ignite) read as more beam Ignites and raised the figure where it lowers it.
//
// The beam's Ignite ledger (src/theoretical-sources.js) stays the reference: its damage per base is the beam's, and every other stream's strength is
// relative to it. A skill's `scale` (src/ailment-applications.js) is relative to the layers all skills share (src/ailment-shared.js), which leave the
// beam's own lines out: Bard's -20%, Elegy of Immortality's Channeled line, Disintegrate's per-stack line, Fiery Fantasy at the beam's chance, its
// Cataclysm. Those come off here (`otherIgniteStreams`). The beam's supports, level, Tendonslicer and Max Channeled Stacks are already in `scale`.
//
// Pure. The rules are the existing ones: the one-rank held store (src/held-ailment-store.js), Scorch's store (src/scorch-store.js) and, at a limit that
// holds several applications, the run's strongest stacks. A beam that is the only igniter never comes here.
import { strongestStacksEvaluator } from "./ailment-model.js";
import { beamIgniteOnlyLine, comparedAilmentLine } from "./ailment-shared.js";
import { heldStoreLevels, heldStoreRun } from "./held-ailment-store.js";
import { scorchStoreRun } from "./scorch-store.js";
import { wholePercentRoll } from "./whole-percent-roll.js";

const product = (lines) => lines.reduce((factor, line) => factor * (1 + (Number(line.value) || 0) / 100), 1);

/** The additional Ignite stacks every skill of yours inflicts: the ledger's without its "Support: …" lines, which are the beam's own. */
export const buildWideIgniteStacksOf = (ledger) => Math.max(0, ledger.filter((line) => line.category === "Additional Ignite stacks inflicted" && !/^Support: /.test(line.source || "")).reduce((sum, line) => sum + (Number(line.value) || 0), 0));

/**
 * The other skills' streams, relative to the beam's Ignite ledger.
 * @param {object} p
 * @param {object[]} p.ledger the beam's Ignite ledger (theoretical.ledger)
 * @param {object|null} p.beam the beam's applier; `p.others` the other attempting appliers (src/ailment-applications.js)
 * @param {number} [p.baseScale] what "additional Base Ailment Damage" leaves of the base lines
 * @param {number} [p.buildWideStacks] the additional Ignite stacks every skill of yours inflicts
 * @param {number} [p.fieryFantasyPercent] Fiery Fantasy at the build-wide chance, what a skill other than the beam reads (src/ailment-model.js)
 * @param {(applier: object|null) => number} [p.afflictionFactor] Affliction damage taken with a skill's own Cataclysm (null: the beam's)
 * @param {number} [p.othersIgniteShare] the share of the time another unit holds Ignite on the dummy, which shuts the not-Ignited chance
 * @returns {{ key, name, setupKey, applicationsPerSecond, chancePercent, notActiveChancePercent, stacks, scale, compared, baseExtra }[]} `scale` the
 *   stream's whole strength over the beam's, `compared` the part of it Scorch compares (attribute 3604), `baseExtra` its base beside the ledger's
 */
export function otherIgniteStreams({ ledger = [], beam = null, others = [], baseScale = 1, buildWideStacks = 0, fieryFantasyPercent = 0, afflictionFactor = () => 1, othersIgniteShare = 0 }) {
  const beamLines = ledger.filter(beamIgniteOnlyLine), beamOnly = product(beamLines), beamCompared = product(beamLines.filter(comparedAilmentLine));
  const extra = (applier, end) => Number(applier?.baseExtra?.[end]) || 0;
  return others.map((applier) => {
    const roll = (percent) => applier.cursedChance ? percent : wholePercentRoll(percent);
    const chancePercent = roll(applier.chancePercent ?? 0), fresh = applier.notActiveChancePercent > chancePercent ? roll(applier.notActiveChancePercent) : chancePercent;
    return {
      key: applier.key, name: applier.name, setupKey: applier.setupKey ?? null, applicationsPerSecond: applier.applicationsPerSecond, chancePercent,
      notActiveChancePercent: chancePercent + (fresh - chancePercent) * (1 - Math.max(0, Math.min(1, othersIgniteShare))),
      stacks: 1 + buildWideStacks + (applier.extraStacks || 0),
      scale: (applier.scale ?? 1) * (1 + fieryFantasyPercent / 100) * afflictionFactor(applier) / (beamOnly * afflictionFactor(null)),
      compared: (applier.scorchScale || 1) / beamCompared,
      baseExtra: { min: baseScale * (extra(applier, "min") - extra(beam, "min")), max: baseScale * (extra(applier, "max") - extra(beam, "max")) }
    };
  });
}

/** A stream's base roll in the beam's units, before its strength: the ledger's base with the skill's own scoped base in place of the beam's. */
export const streamBase = (range, stream) => ({ min: Math.max(0, range.min + (stream.baseExtra?.min || 0)), max: Math.max(0, range.max + (stream.baseExtra?.max || 0)) });

/** The stacks one success brings, over the streams by their success rates: the strongest-stacks chain's ranks hold one number (as src/ailment-model.js pooledAilmentStacksPerSuccess). */
export function pooledStreamStacks(streams) {
  const rate = (stream) => stream.applicationsPerSecond * stream.chancePercent, total = streams.reduce((sum, stream) => sum + rate(stream), 0);
  return total > 0 ? streams.reduce((sum, stream) => sum + rate(stream) * stream.stacks, 0) / total : streams[0]?.stacks ?? 1;
}

/** The one-rank test and Scorch's: every stream fills the limit; Scorch's own store unless it is then the held store's rule (the same other layers on every stream). */
export function igniteStreamRule(streams, limit, scorch) {
  const oneRank = streams.every((stream) => stream.stacks >= limit - 1e-9), rest = streams.map((stream) => stream.scale / stream.compared);
  if (scorch && !(oneRank && rest.every((value) => Math.abs(value - rest[0]) <= 1e-9 * Math.abs(rest[0])))) return "scorch";
  return oneRank ? "held" : "chain";
}

/**
 * The Ignite held by the beam and the other streams together, in the beam ledger's base units, on each stream's regular schedule.
 * @param {object} p
 * @param {{ min: number, max: number }} p.baseRange the ledger's base
 * @param {number} p.limit the Ignite limit
 * @param {object[]} p.streams the beam's stream first, then otherIgniteStreams'
 * @param {number} p.durationSeconds
 * @param {boolean} p.scorch your Ignite is Scorch (src/scorch-label.js)
 * @param {number} p.runSeconds the sustained run the strongest-stacks chain counts
 * @returns {{ rule, settled, held, landed, share, stacks, windows }} settled: the average settled a tick; held: what a Reap reads; landed: the applications a
 *   second that land; share: the time any stack is held; stacks: the stacks held on average; windows: the 5 s / 20 s averages from a clean dummy
 */
export function runIgniteStreams({ baseRange, limit, streams, durationSeconds, scorch = false, runSeconds = 20 }) {
  const live = streams.filter((stream) => stream.applicationsPerSecond > 0 && (stream.chancePercent > 0 || stream.notActiveChancePercent > 0));
  const none = { rule: "held", settled: 0, held: 0, landed: 0, share: 0, stacks: 0, windows: { 5: 0, 20: 0 } };
  if (!live.length || !(durationSeconds > 0) || !live.some((stream) => streamBase(baseRange, stream).max > 0)) return none;
  const rule = igniteStreamRule(live, limit, scorch);
  if (rule !== "chain") {
    const options = { streams: live.map((stream, kind) => ({ kind, rate: stream.applicationsPerSecond, chance: stream.chancePercent / 100, notActiveChance: stream.notActiveChancePercent / 100 })), durationSeconds, windows: [5, 20] };
    const run = rule === "scorch" ? scorchStoreRun(live.map((stream) => ({ ...streamBase(baseRange, stream), factor: stream.compared, damage: stream.scale / stream.compared, stacks: stream.stacks })), { limit, ...options })
      : heldStoreRun(heldStoreLevels(live.map((stream) => ({ ...streamBase(baseRange, stream), factor: stream.scale, weight: limit }))), options);
    return { rule, settled: run.steadyBase, held: run.heldBase, landed: run.landedPerSecond, share: run.steadyHeld, stacks: run.steadyStacks ?? run.steadyHeld * limit, windows: run.windows };
  }
  const evaluator = (rolls) => strongestStacksEvaluator({ stackLimit: limit, stacksPerApplication: pooledStreamStacks(live), rolls });
  const rolls = evaluator(live.map((stream) => { const base = streamBase(baseRange, stream); return { min: base.min * stream.scale, max: base.max * stream.scale, chancePercent: stream.chancePercent }; }));
  const at = (seconds) => rolls(live.map((stream) => stream.applicationsPerSecond * seconds));
  const window = (seconds) => { let total = 0; for (let slice = 0; slice < 80; slice += 1) total += at(seconds * (slice + 0.5) / 80); return total / 80; };
  const settled = at(runSeconds);
  return {
    rule, settled, held: settled, landed: live.reduce((sum, stream) => sum + stream.applicationsPerSecond * stream.chancePercent / 100, 0),
    share: 1 - live.reduce((miss, stream) => miss * (1 - Math.min(1, stream.chancePercent / 100)) ** (stream.applicationsPerSecond * durationSeconds), 1),
    stacks: evaluator(live.map((stream) => ({ min: 1, max: 1, chancePercent: stream.chancePercent })))(live.map((stream) => stream.applicationsPerSecond * runSeconds)),
    windows: { 5: window(5), 20: window(20) }
  };
}
