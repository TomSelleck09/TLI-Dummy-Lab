// The charges an Elixir opens the fight with when nothing on the dummy wins any back (user-approved 2026-12-25;
// research/build-wilting-beam-day1-2026-12-25/dot-trace.md §4). The dummy is never defeated, so an Elixir with no Charging Progress of its own recharges
// never: its cast rate is 0 and the sustained figure has no Elixir Effect. The stored charges (src/max-charges.js: 3, and what adds to them) are there all
// the same: you press them from engagement, each when the last Effect ends and never faster than the cooldown, then none are left. Elixirs are instant
// (src/data/skills/instant-skills-ss14.generated.js), so the presses take none of your time.
//
// Only an Elixir you press yourself (src/elixir-model.js `stored`): one a trigger casts, or one cast out of combat too, keeps its model, as does one that
// recharges. One not used by you is not cast at all (src/press-schedule.js notCastByYouKeys takes it off the active skills).
//
// The planner runs one more pass for each set of Elixirs up together (condition storedElixirsUp) and reads each source's value in it over the plain
// value: a timed part on the 5 s / 20 s windows and the 60 s recount (src/pass-mix.js), the attacker's own, so a damage over time holds what its
// application read. Every line an Elixir Effect changes is in that pass: pooled increased lines, Affliction Effect, rates, crit, "while an Elixir Skill is
// active" lines. Its Affliction lines are read at the build's steady rating (they matter less in the first seconds while the rating builds).
import { passPart, passScale } from "./pass-mix.js";

const EPS = 1e-9;
const round = (value) => Math.round(value * 1e9) / 1e9;
const seconds = (value) => `${Math.round(value * 100) / 100} s`;

/** The stored casts of one Elixir setup, seconds from engagement. */
export const storedCastSeconds = (stored) => Array.from({ length: Math.max(0, Math.floor(stored?.charges || 0)) }, (_, index) => round(index * stored.spacingSeconds));

/**
 * Which stored Elixirs are up together, from engagement until the last one ends.
 * @param {object|null} elixirs src/elixir-model.js resolveElixirs' result
 * @returns {null | { setups: object[], states: string[][], points: [number, number][] }} `states` the sets of names (the first: none); `points`
 *   [[seconds, state index], …]
 */
export function storedElixirTimeline(elixirs) {
  const setups = (elixirs?.setups || []).filter((setup) => setup.stored?.charges > 0 && setup.stored.activeSeconds > 0);
  if (!setups.length) return null;
  const spans = setups.flatMap((setup) => storedCastSeconds(setup.stored).map((from) => ({ name: setup.name, from, to: round(from + setup.stored.activeSeconds) })));
  const edges = [...new Set([0, ...spans.flatMap((span) => [span.from, span.to])])].sort((left, right) => left - right);
  const states = [[]], points = [];
  for (const edge of edges) {
    const up = [...new Set(spans.filter((span) => span.from <= edge + EPS && span.to > edge + EPS).map((span) => span.name))].sort(), key = up.join("|");
    let index = states.findIndex((state) => state.join("|") === key);
    if (index < 0) { index = states.length; states.push(up); }
    if (points.at(-1)?.[1] !== index) points.push([edge, index]);
  }
  return { setups, states, points };
}

/**
 * The timed parts of the opening. `sources`: [{ key, values }], a source's steady figure with none up (values[0], which the ledgers hold) and in each
 * other state's pass. A source that deals nothing without the Elixir has no ledger to scale and is left out.
 */
export function storedElixirParts(timeline, sources = []) {
  return sources.flatMap(({ key, values }) => {
    const base = Number(values[0]);
    if (!(base > 0)) return [];
    const ratios = values.map((value) => (Number(value) || 0) / base), scale = passScale(ratios);
    if (!scale) return [];
    const levels = ratios.map((ratio) => Math.round(scale.level(ratio) * 1e12) / 1e12);
    return [passPart(key, scale, timeline.points.map(([at, state]) => [at, levels[state]]), { source: "Elixirs' stored charges" })];
  });
}

/** A row's average over [0, span) relative to its value with none up (a row only the sums know: a trigger's net row, Mercury Baptism). */
export function storedElixirFactor(timeline, values, span) {
  const base = Number(values[0]);
  if (!(base > 0) || !(span > 0)) return 1;
  let total = 0;
  timeline.points.forEach(([at, state], index) => { const end = Math.min(span, timeline.points[index + 1]?.[0] ?? Infinity); if (end > at) total += (end - at) * (Number(values[state]) || 0); });
  return total / span / base;
}

/** "3 stored charges at the start, no recharge on the dummy: …" */
export const storedElixirText = (setup) => {
  const { charges, spacingSeconds, activeSeconds } = setup.stored, count = Math.floor(charges);
  return `${count} stored charge${count === 1 ? "" : "s"} at the start, no recharge on the dummy: used one after another${count > 1 ? ` every ${seconds(spacingSeconds)}` : ""}, ${setup.kind === "effect" ? "the Elixir Effect is up" : "it restores"} for the first ${seconds((count - 1) * spacingSeconds + activeSeconds)}${spacingSeconds > activeSeconds + EPS ? ` (${seconds(activeSeconds)} each)` : ""}, then none`;
};
