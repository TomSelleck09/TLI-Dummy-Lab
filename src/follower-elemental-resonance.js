// Origin Tartarus: Split Firebolt's Elemental Resonance (2026-12-30; research/follower-mystic-spread-2026-12-30.md §5.2). Pure: event times in, the time
// Elemental Infiltration is on the dummy out. src/follower-model.js finds the follower's events.
//
// Record 14070749 (on the follower, no "this skill" tag: any of its skills): inflicting Ignite, a Lightning Skill's crit and inflicting Cold Infiltration
// each give it one buff for 5 s (12070, 12071, 12072: cap 1, a new gain renews it). Record 6290197: while it holds all three, a hit of Split Firebolt puts
// buff 3462, Elemental Infiltration, on the target for 5 s (node 301's own duration, not the buff's 10 s). Buff 3462 holds one write, 101010607 [50]:
// +50% additional Elemental Damage taken (attr 5123 mod 4, no GetEffectScale: no Infiltration Effect, yours or the follower's, scales it).
const EPS = 1e-9;
export const ELEMENTAL_RESONANCE = Object.freeze({ skill: "Origin Tartarus: Split Firebolt", gainRecord: 14070749, applyRecord: 6290197, valueRecord: 101010607, buffs: { ignite: 12070, crit: 12071, cold: 12072 }, buffSeconds: 5, debuff: 3462, debuffSeconds: 5, percent: 50 });

export const COLD_INFILTRATION_LINE = /^Inflicts Cold Infiltration when this skill deals damage to enemies with (\d+) or more Frostbite Rating$/i;
export const ELEMENTAL_INFILTRATION_LINE = /^While having 3 types of Elemental Resonance, inflicts Elemental Infiltration when this skill hits$/i;
export const RESONANCE_GAIN_LINE = /^Gains a type of Elemental Resonance when inflicting Ignite/i;

/**
 * The chance that the dummy carries Elemental Infiltration at each moment.
 * @param {object} p
 * @param {number[]} p.hits          Split Firebolt's hits, in order
 * @param {{ from: number, to: number, chance: number }[][]} p.types  each Resonance's events in order: one roll at `chance` for a cast's events from its first
 *   to its last. An event counts from after it (a Firebolt's own Ignite does not serve that same hit).
 * @returns {{ share: number, points: number[][], first: number|null }} the long-run share, the level from engagement ([t, chance]) and the first moment
 *
 * Exact while at most one Resonance is uncertain: the hits of the last 5 s that find the sure ones up share the rolls of the third's last 5 s before each.
 * With two uncertain ones the two chances multiply (an upper bound: the rolls need not fall on the same hit).
 */
export function elementalInfiltrationTimeline({ hits, types, buffSeconds = ELEMENTAL_RESONANCE.buffSeconds, debuffSeconds = ELEMENTAL_RESONANCE.debuffSeconds, from = 100, to = 700, horizon = 120 }) {
  // Each hit's Resonances: true (sure), or the rolls that could have given it.
  const heads = types.map(() => 0);
  const served = hits.map((hit) => types.map((events, type) => {
    while (heads[type] < events.length && events[heads[type]].to + buffSeconds <= hit + EPS) heads[type] += 1;
    const rolls = [];
    for (let k = heads[type]; k < events.length && events[k].from < hit - EPS; k += 1) { if (events[k].to + buffSeconds <= hit + EPS) continue; if (events[k].chance >= 1 - EPS) return true; if (events[k].chance > EPS) rolls.push(k); }
    return rolls.length ? rolls : null;
  }));
  const usable = hits.map((at, index) => ({ at, served: served[index] })).filter((hit) => hit.served.every(Boolean));
  const chanceOf = (window) => !window.length ? 0 : types.reduce((product, events, type) => {
    if (window.some((hit) => hit.served[type] === true)) return product;
    return product * (1 - [...new Set(window.flatMap((hit) => hit.served[type]))].reduce((miss, k) => miss * (1 - events[k].chance), 1));
  }, 1);
  const edges = [...new Set([from, to, ...usable.flatMap((hit) => [hit.at, hit.at + debuffSeconds])].map((at) => Math.round(at * 1e9) / 1e9))].filter((at) => at <= to).sort((a, b) => a - b);
  const points = [];
  let head = 0, sum = 0;
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const [start, end] = [edges[i], edges[i + 1]], middle = (start + end) / 2;
    while (head < usable.length && usable[head].at + debuffSeconds <= middle) head += 1;
    const window = [];
    for (let k = head; k < usable.length && usable[k].at <= middle; k += 1) window.push(usable[k]);
    const chance = chanceOf(window);
    if (start < horizon && (points.length ? points.at(-1)[1] : 0) !== chance) points.push([start, chance]);
    if (start >= from - EPS) sum += (end - start) * chance;
  }
  return { share: sum / (to - from), points, first: usable[0]?.at ?? null };
}
