// The later Volcano on/off test contradicts the proposed duration immunity.
// Use ordinary duration scaling provisionally; exact Scorch timing is pending.
export function firesAllureDurationSources(sources) {
  return sources;
}

// `fixedResistance`: false, true (fixed at 0: Fueling) or the fixed value (Ice to Blaze's Frostbitten line, hero trait audit B2).
// `active`: the Fire's Allure core (its per-stack line, its stacks and its 10 m condition). `label`: label 3001435 from a line (src/scorch-label.js:
// Mask of Infernal Iron's corroded line, the Tenacity-gated Warlord talent): your Ignite becomes Scorch (buff 131) and Scorch's own −20 holds, but
// none of Fire's Allure's lines (P1 of the Death's Touch audit, 2026-12-21; the coordinator's note and a user-approved Google AI Mode answer agree).
export function calculateFiresAllure({ active, label = null, limit, canApply, nearby = true, stacks, baseResistance, fixedResistance = false }) {
  const fixedValue = fixedResistance === true ? 0 : Number.isFinite(fixedResistance) ? fixedResistance : null;
  const activeStacks = active && canApply ? Math.max(0, Math.min(limit, Number.isFinite(stacks) ? stacks : limit)) : 0;
  // The label from a line: Scorch on the dummy whenever your Ignite lands (the stacks input is Fire's Allure's, never read here; a core and a line
  // together still give one Scorch, one −20).
  const labelScorch = Boolean(label?.sources?.some((item) => !item.core && item.held)) && Boolean(canApply);
  const scorched = activeStacks > 0 || labelScorch;
  // Scorch, the Ignite status (buff 131, second effect list, record 167394032), writes -20 on Fire, Cold, Lightning and Erosion Resistance (5101, 5102,
  // 5103, 5401 mod 1, untagged) at ordinary effect scale: `scorchOtherResistanceReductionPercent` is the other three (census item 19, 2026-12-13);
  // a fixed Fire Resistance leaves them standing.
  // Fire's Allure separately applies -10 Fire Resistance per stack within 10m.
  const scorchBaseResistanceReductionPercent = scorched && fixedValue == null ? 20 : 0;
  const allureFireResistanceReductionPercent = activeStacks > 0 && nearby && fixedValue == null ? activeStacks * 10 : 0;
  const scorchOtherResistanceReductionPercent = scorched ? 20 : 0;
  const reduction = scorchBaseResistanceReductionPercent + allureFireResistanceReductionPercent;
  return { active, activeStacks, nearby, scorchBaseResistanceReductionPercent, ...(scorchOtherResistanceReductionPercent ? { scorchOtherResistanceReductionPercent } : {}), allureFireResistanceReductionPercent, resistanceReductionPercent: reduction,
    effectiveResistancePercent: fixedValue != null ? fixedValue : baseResistance - reduction,
    stackAssumption: Number.isFinite(stacks) ? "Configured active Scorch stacks" : "Maximum Scorch stacks · best case",
    durationAssumption: "4-second base; duration scaling provisional pending timing test",
    ...(label?.sources?.some((item) => !item.core) ? { scorch: { onDummy: scorched, fromLines: labelScorch, canApply: Boolean(canApply), sources: label.sources } } : {}) };
}
