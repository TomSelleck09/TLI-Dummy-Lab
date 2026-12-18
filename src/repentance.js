// Repentance (pact Portrait of a Fallen Saintess; census item 1, research/buff-effects-census-2026-12-13.md, user-approved 2026-12-13).
//
// Records (game data 2026-10-31, read with scripts/buff-effects-census.mjs and tools/inspect-tli-affix-effect.mjs):
// - 905911424 "Gains 1 stack of Repentance when gaining any Blessing": trigger 1000112 (a buff is gained) on the Blessing tag 5100213, which the three
//   Blessings carry (320, 340, 380), node 374 one stack of buff 11210 on you. The client raises 1000112 in the buff add before its cap check (the Blur
//   trace, research/stealth-stab-blur-refresh-2026-12-07.md), so a gain while the Blessing is at its max counts too (inferred for the Blessings).
// - buff 11210: cap 4, 8 s, refresh rule 1 (a gain renews every stack: src/blessing-layers.js), tags [5200058], one affix 319376192 [4] in the
//   first list: attr 5402 (Erosion Damage) mod 4, p0 × GetEffectScale, no tag, on the holder: you, not your Minions or the follower. The game
//   glossary (2000009) says the stacks multiply: 1.04 ^ stacks. No line in the catalogs scales an Effect on 5200058, so the scale is 1.
// - 547013760 "+N Max Repentance Stacks": attr 3442 on 5200058. 352122560 "+N% Erosion Resistance per stack of Repentance": node 116 per stack.
//
// Held stacks: the refresh-all rule on the Blessings' own gain events (src/consumption-procs.js blessingGainEvents). A gain with no event rate here (a use,
// being hit, …) holds the cap, as it holds its Blessing at the max (src/blessing-model.js). With a gain that needs no target it is built before engaging;
// gained only from the dummy it starts at 0 (user decision 2026-11-02, the Blessings' rule). Pure module.
import { mergedRefreshStats, refreshLayerStats } from "./blessing-layers.js";
import { anyGainStartsFull } from "./gain-start.js";

export const REPENTANCE = Object.freeze({ buff: 11210, affix: 319376192, cap: 4, seconds: 8, damagePerStack: 4, tags: [5200058] });
export const REPENTANCE_SOURCE = "Repentance (game buff 11210)";
export const REPENTANCE_PATTERNS = Object.freeze({
  gain: /^Gains? (\d+) stacks? of Repentance when gaining any Blessing$/i,
  max: /^\+(\d+) Max Repentance Stacks?$/i,
  erosionResistance: /^\+?(\d+(?:\.\d+)?)% Erosion Resistance (?:per|for each|for every) stack of Repentance$/i
});
const round = (value) => Math.round(value * 10000) / 10000;
export const repentanceFactor = (stacks) => (1 + REPENTANCE.damagePerStack / 100) ** stacks;

/**
 * Repentance on this build.
 * @param {object} p
 * @param {string[]} p.texts the build's lines
 * @param {object[]} p.gains blessingGainEvents: { source, text, blessing, ratePerSecond (null: no rate here), chance (1: evenly spaced), needsDummy, how }
 * @param {number|null} p.firstSeconds your first damage event on the dummy
 * @returns {null|object} { cap, stacks, factorPercent, shares, fromZero, ratePerSecond, firstSeconds, reason }
 */
export function resolveRepentance({ texts = [], gains = [], firstSeconds = null } = {}) {
  const read = (pattern) => texts.map((text) => String(text).match(pattern)).filter(Boolean).map((match) => Number(match[1]));
  const perGain = read(REPENTANCE_PATTERNS.gain).reduce((sum, value) => sum + value, 0);
  if (!(perGain > 0)) return null;
  const cap = REPENTANCE.cap + read(REPENTANCE_PATTERNS.max).reduce((sum, value) => sum + value, 0);
  const none = { cap, stacks: 0, factorPercent: 0, shares: { 0: 1 }, fromZero: false, ratePerSecond: 0, firstSeconds };
  if (!gains.length) return { ...none, reason: "no Blessing gained on this build" };
  const unrated = gains.filter((gain) => gain.ratePerSecond === null);
  const held = unrated.length ? { mean: cap, shares: { [cap]: 1 }, factor: repentanceFactor(cap) } : (() => {
    const sources = gains.map((gain) => ({ ratePerSecond: gain.ratePerSecond, ...(gain.chance === undefined ? {} : { chance: gain.chance }) }));
    // Every gain evenly spaced: the merged streams exactly; else the chance that no gain comes for 8 s.
    const timed = gains.every((gain) => gain.chance === 1 && Number.isFinite(gain.ratePerSecond));
    const stats = (f) => timed ? refreshLayerStats(gains.map((gain) => ({ intervalSeconds: 1 / gain.ratePerSecond, stacks: perGain })), REPENTANCE.seconds, cap, f) : mergedRefreshStats(sources, REPENTANCE.seconds, cap, perGain, f);
    const held = stats();
    return { mean: held.mean, shares: held.shares, factor: stats(repentanceFactor).mean };
  })();
  // From 0 unless a Blessing gain needs no skill use and no dummy event (a timer, moving, …): skill-built buffs start at 0 (user rule 2026-12-17).
  const fromZero = !anyGainStartsFull(gains);
  // The opening's rate: the gains with one (a gain without adds to it, so the build-up reads late by at most that).
  const rate = unrated.length === gains.length ? null : gains.reduce((sum, gain) => sum + (gain.ratePerSecond ?? 0) * (gain.chance ?? 1), 0);
  const list = gains.map((gain) => `${gain.blessing}: ${gain.how}`).join("; ");
  return { cap, perGain, stacks: round(held.mean), factorPercent: round((held.factor - 1) * 100), shares: held.shares, fromZero, ratePerSecond: rate, firstSeconds,
    reason: `${round(held.mean)} of ${cap} stacks held: every Blessing gain adds one and renews them all for ${REPENTANCE.seconds} s, a gain at the Blessing's own max included (${list})${fromZero ? "; from 0 at engagement" : "; built before engaging (a gain that needs no target)"}` };
}

/** The stacks' level from 0 at engagement (src/timed-effects.js steps), as a share of the held bonus: gains at random at the summed rate from the first
 *  damage event, every gain so far (the first 8 s lose nothing). Null when the rate is not known. */
export function repentanceOpening(state, cappedShares) {
  if (!state?.fromZero || !(state.factorPercent > 0) || !(state.ratePerSecond > 0) || !Number.isFinite(state.ratePerSecond)) return null;
  const first = Number.isFinite(state.firstSeconds) ? Math.max(0, state.firstSeconds) : 0, held = state.factorPercent / 100, perGain = state.perGain || 1;
  const levelAt = (time) => Math.min(1, (cappedShares(state.ratePerSecond * Math.max(0, time - first), Math.ceil(state.cap / perGain)).reduce((total, share, gains) => total + share * repentanceFactor(Math.min(state.cap, gains * perGain)), 0) - 1) / held);
  const points = [];
  for (let frame = 0; !points.length || (points.at(-1)[1] < 1 - 1e-9 && frame < 120 * 30); frame++) points.push([frame / 30, levelAt(frame / 30)]);
  points.push([points.at(-1)[0] + 1 / 30, 1]);
  return { kind: "steps", points, sustained: 1 };
}
