// Conditions supplied by the build are assumed active in normal combat.
// The dummy profile (src/dummy-target.js) settles two target circumstances:
// it counts as a Boss (so an Elite) and the player stands within 10 m, so
// "Elite within 10 m" is automatic too. Other target circumstances stay manual.
export const automaticCombatConditionIds = Object.freeze([
  "blockedRecently", "blur", "tideContact", "onTheTide", "waveAria", "idyll",
  "fireInfiltration", "entangledPain", "scorch", "affliction", "aim", "nearbyElite",
  // User rule (2026-10-10): moving is constant, so movement-driven stacks (Kismet: Civet) are full.
  "moving"
]);

// Config tab "Set all to best case" (user 2026-10-30): the Best case switch on, every condition and assumption switch at its
// default (choice pins and stored "off"s gone), and the Advanced values back to the planner's defaults (Aim uptime Auto, the
// derived Scorch stacks and Well-Fought Battle stacks).
const BEST_CASE_VALUE_KEYS = Object.freeze(["afflictionAverage", "afflictionPeak", "targetFireResistancePercent", "aimUptimePercent", "auraAffectedAllies", "idyllStacks", "extraMaxChanneledStacks", "extraInitialChanneledStacks", "firesAllureScorchStacks", "aimBattleStacks", "projectileHits", "skillUse", "eternityStacks"]);
// Config fields removed from the Advanced section (user-approved cleanup 2026-11-12): their keys stay valid in saves and codes, but
// the calculation reads the default, so a value saved before the cleanup cannot keep applying with no way to reset it. Peak
// Affliction (read by nothing that reaches a figure), Target Fire Resistance (the Lv.85 dummy's 30%), manual Aim uptime (the derived
// uptime; the tick engine schedules Aim itself), Well-Fought Battle stacks (3, the best case) and Idyll stacks (15: user-confirmed,
// they persist while the Tide is up).
const REMOVED_COMBAT_VALUE_DEFAULTS = Object.freeze({ afflictionPeak: 100, targetFireResistancePercent: 30, aimUptimePercent: 85.71 /* AIM_UPTIME_AUTO_SENTINEL (src/aim-model.js): auto */, idyllStacks: 15 });
export function withRemovedCombatDefaults(combat = {}) {
  const changed = Object.entries(REMOVED_COMBAT_VALUE_DEFAULTS).some(([key, value]) => combat[key] !== value) || "aimBattleStacks" in combat;
  if (!changed) return combat;
  const next = { ...combat, ...REMOVED_COMBAT_VALUE_DEFAULTS };
  delete next.aimBattleStacks;
  return next;
}

export function bestCaseCombat(combat = {}, defaults = {}) {
  const next = { ...combat, conditionMode: "auto", conditions: { ...(defaults.conditions || {}) }, bestCaseOverrides: {} };
  for (const key of BEST_CASE_VALUE_KEYS) { if (key in defaults) next[key] = defaults[key]; else delete next[key]; }
  return next;
}

export function requestedCombatConditions(combat = {}) {
  const conditions = { ...(combat.conditions || {}) };
  // "Own buffs built before the fight" is gone (user rule 2026-12-17: skill-built buffs start at 0, buffs built over time start full; no switch).
  // A saved conditions.prebuiltSelfBuffs or combat.bestCaseOverrides.prebuiltSelfBuffs stays valid and is ignored.
  delete conditions.prebuiltSelfBuffs;
  if (combat.conditionMode !== "manual") {
    for (const id of automaticCombatConditionIds) conditions[id] = true;
  }
  // Best-case assumption switches (Config tab "Best-case assumptions" list; src/planner.js bestCaseAssumptions): a stored
  // switch wins in both modes, so Hit or blocked recently (automatic above) can still be turned off. "Set all to best case"
  // clears them.
  for (const [id, on] of Object.entries(combat.bestCaseOverrides || {})) if (typeof on === "boolean" && id !== "prebuiltSelfBuffs") conditions[id] = on;
  return conditions;
}
