// The Devour (src/devour.js) on the tick loop and in the sustained rows: one walk of the cycle for both, so they read the same stacks.
//
// The planner's lines hold the cycle's averages. On the loop every reader of a devoured Blessing takes the stacks of its frame instead (the readers of
// src/tick-random-blessings.js: hit parts and their Deterioration, damage over time at each application, Reaps, Agility's Attack and Cast Speed), and so
// do Dying Dragon's and Broken Dream's lines on the Main Skill: the chance that a cast on this frame is one of the first after the Devour. The two move
// against each other (the buffed casts meet the Blessings just lost), so the sustained row takes what a whole cycle gives over the product of the
// averages (`devourCycleFactors`), which is what the loop's own cycles add up to.
// Held at their averages on the loop: a Blessing something else spends too, and what src/tick-random-blessings.js does not read.
import { BROKEN_DREAM, BROKEN_DREAM_SOURCE, DEVOUR, DYING_DRAGON, DYING_DRAGON_SOURCE, ratingAt, refilledShare, walkOf, walkedBlessings } from "./devour.js";
import { stackReaders } from "./tick-random-blessings.js";

const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
let kept = null; // the last walk: the recount runs the loop again for the span from the first damage
function walkFor(devour) {
  const key = JSON.stringify([devour.blessings.map(({ name, maxStacks, ownStacks, gains, spentBy }) => [name, maxStacks, ownStacks, Boolean(spentBy), gains.map((gain) => [String(gain.perSecond), gain.stacks, gain.random, gain.startSeconds ?? null])]), [devour.dragon, devour.dream].map((item) => item?.active ? [item.castsPerSecond, item.castsPerStack] : null)]);
  if (kept?.key !== key) kept = { key, walk: walkOf(devour) };
  return kept.walk;
}

// The Main Skill's lines that hold on the buffed casts: the talent's own, and a support that turns Skill Area into damage (Rampage) through its +X%.
function buffedLines(planner) {
  const { devour } = planner, out = [];
  if (devour.dragon?.active) {
    const { share, skillAreaPercent } = devour.dragon;
    out.push({ matches: (line) => line.source === DYING_DRAGON_SOURCE, at: (state) => state[DYING_DRAGON] });
    for (const clause of (planner.supportEffects?.[devour.mainKey]?.clauses || []).filter((item) => item.active && item.skillArea?.buffedCasts && item.skillArea.increasedRow)) {
      const { sharePercent, increasedRow } = clause.skillArea;
      out.push({ matches: (line) => line.source === `Support: ${clause.support}` && near(Number(line.value), increasedRow), at: (state) => increasedRow + sharePercent / 100 * skillAreaPercent * (state[DYING_DRAGON] - share) });
    }
  }
  if (devour.dream?.active) out.push({ matches: (line) => line.source === BROKEN_DREAM_SOURCE, at: (state) => state[BROKEN_DREAM] });
  return out;
}

/** The loop's reading of the devoured Blessings and the buffed casts, or null without one to read. The shape of randomBlessingProgram's result. */
export function devourProgram(planner) {
  const { devour } = planner;
  if (!devour?.blessings.length) return null;
  const walked = new Set(walkedBlessings(devour).map((item) => item.name)), entries = (planner.blessings?.entries || []).filter((entry) => walked.has(entry.name) && entry.stacks > 0);
  if (!entries.length) return null;
  const steadyMore = { [DYING_DRAGON]: devour.dragon?.active ? devour.dragon.share : 0, [BROKEN_DREAM]: devour.dream?.active ? devour.dream.share : 0 };
  const program = stackReaders(planner, entries, walkFor(devour), { label: "Devour", how: `at what the Devour every ${DEVOUR.seconds} s leaves on this frame`, more: buffedLines(planner), cycle: true, whole: true, steadyMore });
  // (Every devoured Blessing is taken off the loop's own gains: a spent one stays at its average.)
  return { ...program, names: new Set(devour.blessings.map((item) => item.name)),
    text: `${devour.blessings.map((item) => item.name).join(", ")} from 0 every ${DEVOUR.seconds} s (the Devour), back by ${devour.blessings.map((item) => item.how).join("; ")}, in expectation (open question new-god-devour)` };
}

/**
 * Each sustained row's factor for what rises and falls together over the cycle, by row key: { [key]: factor } (a row at 1 left out).
 * @param {object} planner the planner's parts the readers use: devour, blessings, lineEffects, supportEffects, skillDots, ailments, theoretical
 * @param {{ key: string, name: string, parts: object[], components: object[] }[]} hits the modeled hits' parts (src/tick-ledger.js compileParts)
 * @param {string[]} dots the damage over time rows
 */
export function devourCycleFactors(planner, hits = [], dots = []) {
  const program = devourProgram(planner), out = {};
  const keep = (key, factor) => { if (Math.abs(factor - 1) > 1e-9) out[key] = (out[key] ?? 1) * factor; };
  for (const hit of hits) keep(hit.key, refilledShare(planner.devour, hit.name));
  if (!program) return out;
  for (const hit of hits) keep(hit.key, program.hitCycleFactor(hit.parts, (part) => hit.components[Number(String(part.key).split("#")[1])]));
  for (const key of dots) keep(key, program.dotCycleFactor(key));
  return out;
}

/** The Fervor Rating now over the planner's average of it, for the loop's Fervor readers; null without a Devour that takes it. */
export function devourRatingShare(planner) {
  const fervor = planner.lineEffects?.combat?.buffs?.devourFervor;
  return fervor?.rating > 0 && fervor.builds ? (frame) => ratingAt(fervor, frame % DEVOUR.frames) / fervor.rating : null;
}

/** The casts of a skill that spends its Blessings on every cast and grants them back (True Flame Immolation) that find none, the first after each Devour: their share from the first Devour on (the phases of the two even). */
export function devourMissedCasts(planner, skill) {
  const missed = 1 - refilledShare(planner.devour, skill);
  return missed > 0 ? { source: planner.devour.source, text: `the Devour every ${DEVOUR.seconds} s leaves one cast without a stack (${Math.round(missed * 1000) / 10}% of them)`, percentAt: (frame) => (frame >= DEVOUR.frames ? -missed * 100 : 0) } : null;
}
