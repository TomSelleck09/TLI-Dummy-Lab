// Activation Medium: Rhythm's "The next skill triggered by the supported skill +X% additional damage for every 1 m of movement made during the
// trigger interval, up to +Y%" (record 861659584; F2, user-approved 2026-12-22, research/build-30t-serpent-beam-audit-2-2026-12-22.md).
//
// Record: row 1, node 612 on data type 10000100 (distance moved), value 100 = 1 m, runs row 2 with active times = the whole metres in its total; a
// collector keeps what is left over (src/resource-consumption.js, the same node), so half a metre is not lost at a use. Row 2 adds p0 × those
// metres to a local value held at p1 at most. Row 3, trigger 1000060 (a triggered use of this skill), writes the value on that cast (node 624) and
// sets it back to 0. So a use counts the whole metres since the last triggered use: floor(d) or floor(d) + 1 for d metres between two uses, d on
// average, each capped on its own. The time between two uses is the trigger's own (its interval, or the skill's cooldown or Terra life where that
// is longer), other triggers of the same skill counted as evenly between them. Pure: no imports.

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

/** The bonus of a use after `metres` of movement, averaged over the leftover distance: { value, low, highShare } (low + 1 metres on highShare of the uses). */
export function wholeMetreBonus({ percent = 0, cap = Infinity, metres = 0 } = {}) {
  if (!(metres > 0) || !(percent > 0)) return { value: 0, low: 0, highShare: 0 };
  if (!Number.isFinite(metres)) return { value: cap, low: Infinity, highShare: 0 };
  const low = Math.floor(metres + 1e-9), highShare = Math.max(0, metres - low);
  const at = (count) => Math.min(cap, percent * count);
  return { value: at(low) + highShare * (at(low + 1) - at(low)), low, highShare };
}

/**
 * The clause on uses `seconds` apart: `perMetre` = { percent, cap, metersPerSecond, speedText }. Returns { value, text, metres, seconds, underCap },
 * or null without a spacing (the reader then keeps the cap).
 */
export function perMetreUse(perMetre, seconds) {
  if (!perMetre || !(seconds > 0)) return null;
  const metres = perMetre.metersPerSecond * seconds, bonus = wholeMetreBonus({ percent: perMetre.percent, cap: perMetre.cap, metres });
  const underCap = bonus.value < perMetre.cap - 1e-9;
  const counts = bonus.highShare > 1e-9 ? `${bonus.low} or ${bonus.low + 1} whole metres, ${round(metres)} on average` : `${bonus.low} whole metres`;
  const text = underCap ? `${round(perMetre.metersPerSecond)} m/s × ${round(seconds, 3)} s between two triggered uses: ${counts} × ${perMetre.percent}% = +${round(bonus.value)}% (cap +${perMetre.cap}%)`
    : `${round(perMetre.metersPerSecond)} m/s × ${round(seconds, 3)} s between two triggered uses = ${round(metres)} m: the +${perMetre.cap}% cap`;
  return { value: bonus.value, text, metres, seconds, underCap };
}

/**
 * The clause's own value and text once the time between its skill's triggered uses is known (the badge and tooltips; the readers above take theirs):
 * `secondsFor(setupKey)` gives it, null where the skill is not triggered.
 */
export function settlePerMetreClauses(setups = [], secondsFor = () => null) {
  for (const setup of setups) for (const clause of setup?.supportEffects?.clauses || []) {
    const use = clause.perMetre ? perMetreUse(clause.perMetre, secondsFor(setup.setupKey)) : null;
    if (!use) continue;
    const text = `${clause.conditionText}; ${use.text}`;
    if (clause.reason === clause.conditionText) clause.reason = text;
    Object.assign(clause, { appliedValue: use.value, conditionText: text, perMetre: { ...clause.perMetre, seconds: use.seconds, underCap: use.underCap } });
  }
}

/** Whether another movement speed (m/s) changes a per-metre bonus of the build (the clauses settled above). */
export function perMetreReads(planner, metersPerSecond) {
  return Object.values(planner?.supportEffects || {}).some((effects) => (effects?.clauses || []).some((clause) => clause.perMetre?.seconds > 0
    && Math.abs(perMetreUse({ ...clause.perMetre, metersPerSecond }, clause.perMetre.seconds).value - perMetreUse(clause.perMetre, clause.perMetre.seconds).value) > 1e-9));
}
