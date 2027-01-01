// When the hits of one use land, for the rows that hear each hit on its own frame (Rehan – Anger's Burst, record 102360002; 2027-01-01,
// research/rehan-burst-chain-2026-12-31.md §8). The timing is what the planner's own hit holds, the tick loop's reading of it (src/tick-plain-skills.js):
// - an area's or a Sentry's ticks ("N ticks (every X s over Y s)"), and a part that lands as the area ends;
// - hits a skill's text spreads over a duration (`everySeconds`: Lightning Storm, Sparkle, Frost Shield), a held projectile's over its life
//   (`heldProjectile`: Whirlwind Blade), a part N frames after the cast's last landing (`afterLastLanding`: Psionic Missile: Emission's pulse);
// - entities that follow you and hit on a timer of their own (`heldEntities`: Lightning Beam's Thunderbolts), and a channel's hits on a timer that is not its
//   step (Howling Gale, Thundercloud, Ring of Blades).
// What lands on one frame (a fan, a strike's types, a Pummel and its Explosions) is one landing. Hits in sequence whose spacing the planner does not hold
// (Blizzard's waves, Spiral Strike's dash, a Combo step's several hits, Groundshaker's fissure and its pulses) land with the use, as before.
import { critCacheFor } from "./crit-cache.js";
import { landingsPerUse } from "./skill-hit-model.js";
import { areaTicksOf, endsTheArea, profileComponentOf } from "./tick-plain-skills.js";
import { TICKS_PER_SECOND } from "./tick-frames.js";

const EPS = 1e-9;
const TIMED = /^[\d.]+ ticks \(every ([\d.]+) s over (?:a )?([\d.]+) s\b/;
const chanceOf = (crit, checks) => 1 - (1 - crit) ** Math.max(1, checks);

/**
 * The landings of a use of `hit` (src/skill-hit-model.js), or null where all its hits land together with the use:
 * - `landings`: [{ at, every?, life?, share, crit }] seconds from the use's own hit: one landing at `at`, or one every `every` s over `life` s; `share` the
 *   share of uses that have it, `crit` the chance that it holds a Critical Strike;
 * - `hitsPerSecond` and `crit`: a channel whose hits run on their own timer, not on its steps;
 * - `held`: [{ perSecond, crit }], entities hitting on timers of their own beside the uses.
 */
export function useLandings(hit) {
  const rate = hit?.rate, uses = Number(rate?.usesPerSecond) || 0;
  if (!(uses > 0) || rate.useModel === "combo cycle" || rate.rateComponents?.length || rate.bombs) return null;
  const cached = critCacheFor(hit.profile?.name ?? hit.name).cached, crit = Math.max(0, Math.min(100, hit.crit?.chancePercent || 0)) / 100;
  const channel = /^channel \(/.test(String(rate.useModel || "")), strikes = new Map();
  for (const component of hit.components || []) {
    if (!component || component.addedOnly || component.splitPart) continue;
    const count = landingsPerUse(component), key = component.strikeKey ?? component.key, known = strikes.get(key);
    if (count > EPS && !(known?.count >= count)) strikes.set(key, { component, count });
  }
  // (A launch of several entities, more Sentries than one, rolls a determination for each.)
  const rolls = [...strikes.values()].reduce((sum, { count }) => sum + Math.min(1, count), 0), entities = cached && rolls > 0 ? Math.max(1, (Number(rate.critChecksPerUse) || 0) / rolls) : 1;
  const groups = new Map(), timers = [], held = [];
  const land = (at, ticks, count) => {
    const key = `${at}:${ticks?.every}:${ticks?.life}`, perLanding = count / (ticks ? ticks.life / ticks.every : 1);
    const group = groups.get(key) || { at, ...ticks, count: 0, checks: 0 };
    group.count += perLanding; group.checks += cached ? Math.min(1, perLanding) * entities : perLanding;
    groups.set(key, group);
  };
  for (const { component, count } of strikes.values()) {
    const spec = profileComponentOf(hit, component)?.perUse, fan = component.shotgun?.reached > 0 ? component.shotgun.reached : 1;
    if (spec?.heldEntities) {
      const { intervalSeconds, cap = Infinity } = spec.heldEntities;
      // (As many as the uses keep up, never more than the skill holds.)
      for (let left = Math.min(cap, count * uses * intervalSeconds); left > 1e-6; left -= 1) held.push({ perSecond: Math.min(1, left) / intervalSeconds, crit: chanceOf(crit, 1) });
      continue;
    }
    if (channel && (spec?.orbit || spec?.intervalSeconds || spec?.intervalAtStacks)) { timers.push({ perSecond: count / (fan * (spec.perTick > 1 ? spec.perTick : 1)) * uses, crit: chanceOf(crit, cached ? 1 : fan) }); continue; }
    const own = String(component.hitsDetail ?? "").match(TIMED), area = own ? { every: Number(own[1]), life: Number(own[2]) } : areaTicksOf(hit, component);
    if (area && area.life > area.every) land(0, area, count);
    else if (hit.profile?.heldProjectile?.seconds > 0 && count > 1) land(0, { every: hit.profile.heldProjectile.seconds / count, life: hit.profile.heldProjectile.seconds }, count);
    else land(rate.terraDurationSeconds > 0 && endsTheArea(component) ? rate.autoRecast?.lifeSeconds ?? rate.terraDurationSeconds : (Number(component.afterLastLanding) || 0) / TICKS_PER_SECOND, null, count);
  }
  const list = [...groups.values()], together = !list.length || (list.length === 1 && !list[0].every && !list[0].at);
  // (One timer alone is the channel's; beside hits of the steps, or several, each runs for itself.)
  const own = timers.length === 1 && !list.length ? timers[0] : null;
  if (!own) held.push(...timers);
  if (together && !own && !held.length) return null;
  return {
    ...(list.length && !together ? { landings: list.map(({ at, every, life, count, checks }) => ({ at, ...(every ? { every, life } : {}), share: Math.min(1, count), crit: chanceOf(crit, checks / Math.min(1, count)) })) } : {}),
    ...(own ? { hitsPerSecond: own.perSecond, crit: own.crit } : {}), ...(held.length ? { held } : {})
  };
}
