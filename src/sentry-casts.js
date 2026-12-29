// Heat Up: "+X% additional Sentry Damage if Sentry Skill has been cast recently" (record 178625: trigger 1000069 on the Sentry tag 6000360, node 306 mode 2,
// a 4 s buff on you, attr 57191 on the Sentry tag). Every cast instance of a Sentry-tagged skill of yours raises 1000069, a triggered one too, so the line
// holds for the time those casts keep the 4 s up: min(1, 4 s × casts a second) for one skill cast at even intervals (user-approved 2026-12-28; it was
// held all the time). The rates are the planner's own (the hit pass's uses, an Empower or Defensive skill's cast period). An Activation Medium casts a
// Sentry again when it runs out, 8 s (user decision; open question sentry-recast-heat-up). One you cast yourself you cast again before the 4 s end (user
// statement 2026-12-28), where that is worth the time it takes (src/press-schedule.js recastForSentryCast; the planner's choice "How often a Sentry is cast").
//
// Several Sentry skills: the union of their casts' 4 s, on the casts' own times (two skills one trigger casts together add nothing to each other). The
// 5 s / 20 s windows and the 60 s run follow the same casts from engagement: 0 until the first one.
//
// This module is pure: it imports nothing and never mutates its inputs.

export const SENTRY_CAST_LINE = /\bif Sentry Skill has been cast recently$/i;
export const SENTRY_CAST_SECONDS = 4;
const HORIZON_SECONDS = 120, LONG_RUN_SECONDS = 1200, EPS = 1e-9;

/**
 * The casts of your Sentry-tagged skills: [{ name, setupKey, perSecond, firstSeconds }].
 * @param {object} p
 * @param {object[]} p.skillHits        the hit pass's hits (their casts: your presses and the triggered ones; Spell Burst's automatic casts and Multistrike
 *                                      repeats come with the cast that starts them, so they start no 4 s of their own)
 * @param {object[]} p.setups           the board's setups, enabled ones
 * @param {object[]} p.itemCasts        casts an item makes of its own: { name, perSecond, firstSeconds }
 * @param {object[]} p.buffs            cast periods of skills with no modeled hit: { setupKey, skill or name, periodSeconds, firstUseSeconds }
 */
export function sentryCasts({ skillHits = [], setups = [], buffs = [], itemCasts = [] } = {}) {
  const out = [], byKey = new Map(setups.map((setup) => [setup.setupKey, setup]));
  const isSentry = (tags) => (tags || []).includes("Sentry");
  for (const hit of skillHits) {
    if (!hit?.modeled || !isSentry(byKey.get(hit.setupKey)?.tags || hit.profile?.tags)) continue;
    const by = hit.rate?.usesBySource, uses = by ? (Number(by.manual) || 0) + (Number(by.triggered) || 0) : Number(hit.rate?.usesPerSecond) || 0;
    if (uses > 0) out.push({ name: hit.name, setupKey: hit.setupKey, perSecond: uses, firstSeconds: Math.max(0, Number(hit.rate?.firstUseSeconds) || 0) });
  }
  const seen = new Set(out.map((item) => item.setupKey));
  for (const buff of buffs) {
    const period = Number(buff?.periodSeconds);
    if (!(period > 0) || seen.has(buff.setupKey) || !isSentry(byKey.get(buff.setupKey)?.tags)) continue;
    seen.add(buff.setupKey);
    out.push({ name: buff.skill || buff.name, setupKey: buff.setupKey, perSecond: 1 / period, firstSeconds: Math.max(0, Number(buff.firstUseSeconds) || 0) });
  }
  return [...out, ...itemCasts.filter((cast) => cast.perSecond > 0).map((cast) => ({ setupKey: null, ...cast }))];
}

/**
 * How long casts keep a buff of `seconds` up that each one renews.
 * @returns {{ share: number, points: [number, number][] }} the long-run share of the time, and the level (1 up, 0 not) from engagement: [seconds, level]
 */
export function castHold(casts, seconds) {
  const streams = (casts || []).filter((cast) => cast.perSecond > 0);
  if (!streams.length) return { share: 0, points: [] };
  // The times it is up, merged, until `end`; a stream that renews it in time is one stretch from its first cast.
  const stretches = (end) => {
    const list = streams.flatMap(({ perSecond, firstSeconds = 0 }) => {
      if (perSecond * seconds >= 1 - EPS) return [[firstSeconds, Infinity]];
      const spans = [];
      for (let index = 0, at = firstSeconds; at < end; index += 1, at = firstSeconds + index / perSecond) spans.push([at, at + seconds]);
      return spans;
    }).sort((left, right) => left[0] - right[0]);
    const merged = [];
    for (const span of list) { const last = merged.at(-1); if (last && span[0] <= last[1] + EPS) last[1] = Math.max(last[1], span[1]); else merged.push([...span]); }
    return merged;
  };
  const from = Math.max(...streams.map((cast) => cast.firstSeconds || 0)) + seconds, to = from + LONG_RUN_SECONDS;
  const share = streams.length === 1 ? Math.min(1, streams[0].perSecond * seconds)
    : Math.min(1, stretches(to).reduce((sum, [start, end]) => sum + Math.max(0, Math.min(to, end) - Math.max(from, start)), 0) / LONG_RUN_SECONDS);
  return { share: share >= 1 - EPS ? 1 : share, points: stretches(HORIZON_SECONDS).flatMap(([start, end]) => end < HORIZON_SECONDS ? [[start, 1], [end, 0]] : [[start, 1]]) };
}
