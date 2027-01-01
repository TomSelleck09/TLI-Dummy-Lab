// Badges: does a "±X% (additional) Cooldown Recovery Speed" line change how often one of the build's shortened cooldowns opens, and does that cooldown set a
// figure (src/cooldown-gates.js; user decision 2026-12-31)? Read from the finished planner result.
import { normalizePercentageText } from "./percentage-text.js";
import { cooldownRecoveryFactor, gateFrames, scaledGateRecord } from "./cooldown-gates.js";
import { burstRecoveryLineMoves } from "./rehan-traits.js";
import { empowerBuffReaches } from "./skill-coverage.js";

const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
const PRINTED = /(?:Cooldown|Interval)[^:]*: ?([\d.]+) ?s\b/i;
const LINE = /^([+-][\d.]+)% (additional )?Cooldown Recovery Speed$/i;
// A skill the line casts that hits, or whose buff something reads.
const cast = (planner, line) => (planner.itemTriggeredSkills || []).some((item) => ["hit", "dot"].includes(item.kind) && clean(item.text) === clean(line.text))
  || (planner.empowerEffects?.entries || []).some((entry) => entry.active && !entry.superseded && entry.item && clean(entry.item.text) === clean(line.text) && empowerBuffReaches(planner, entry));
// The line records whose cooldown sets a figure of yours, and when it does. The other line records are held or read by nothing on the dummy
// (tests/cooldown-gates.test.js); a support's gate is its skill's cooldown, which the skill's own badge rules follow, but for Cataclysm's below.
const SETS_A_FIGURE = {
  607440: cast, 933011: cast, 723410752: cast, 11486053: cast,
  738426: (planner) => planner.conditions?.moving !== false && (planner.skillHits || []).some((hit) => hit.modeled && hit.setupKey === planner.mainSkill?.setupKey && hit.rate?.usesBySource?.triggered > 0),
  608081: (planner) => (planner.lineEffects?.combat?.timedEffects || []).some((effect) => effect.id === "witchAntelope" && effect.active && effect.parts?.length > 0),
  978270: (planner) => Boolean(planner.lineEffects?.state?.felineFigure?.retriggers),
  420087264: (planner) => Boolean(planner.heartOfTheStorm?.active),
  243324064: (planner) => planner.lineEffects?.state?.thea?.deem?.share < 1 && planner.lineEffects.state.thea.deem.readers > 0
};

/** Cataclysm (599597): 8 Affliction every "Effect Cooldown", at the supported skill's speed (its supports' own lines beside the general ones). */
function cataclysmMoves(planner, before, after) {
  return Object.values(planner.supportEffects || {}).some((entry) => {
    const clause = (entry.clauses || []).find((item) => item.support === "Cataclysm" && item.family === "affliction" && item.status === "In calc" && PRINTED.test(item.text || ""));
    if (!clause) return false;
    const printed = Number(clause.text.match(PRINTED)[1]), own = (entry.cooldown || []).filter((line) => Number.isFinite(line.value)), increased = own.filter((line) => !line.additional).reduce((sum, line) => sum + line.value, 0);
    const frames = (facts) => gateFrames(printed / cooldownRecoveryFactor({ ...facts, cooldownRecoverySpeedPercent: (facts.cooldownRecoverySpeedPercent || 0) + increased }, own.filter((line) => line.additional).map((line) => line.value)));
    return frames(before) !== frames(after);
  });
}

/** Whether the line moves a cooldown of the build: taken out where the build carries it, put in for a preview. `afflictionPinned`: no Affliction rate moves a figure. */
export function cooldownRecoveryLineMoves(text, planner, { afflictionPinned = false } = {}) {
  const match = clean(text).match(LINE), state = planner?.lineEffects?.state;
  if (!match || !state || !Number(match[1])) return false;
  const carried = (planner.modifierTexts || []).some((line) => clean(line.text) === clean(text)), additional = Boolean(match[2]);
  if (state.rehan?.burst && burstRecoveryLineMoves(state.rehan, Number(match[1]), { additional, carried })) return true;
  const key = additional ? "additionalCooldownRecoverySpeedPercent" : "cooldownRecoverySpeedPercent";
  const before = { cooldownRecoverySpeedPercent: state.cooldownRecoverySpeedPercent, additionalCooldownRecoverySpeedPercent: state.additionalCooldownRecoverySpeedPercent };
  const after = { ...before, [key]: (state[key] || 0) + (carried ? -1 : 1) * Number(match[1]) }, now = cooldownRecoveryFactor(before), then = cooldownRecoveryFactor(after);
  if (!afflictionPinned && cataclysmMoves(planner, before, after)) return true;
  return (planner.modifierTexts || []).some((line) => {
    if (line.origin === "derived" || line.lineEffect) return false;
    const printed = Number(clean(line.text).match(PRINTED)?.[1]);
    if (!(printed > 0) || gateFrames(printed / now) === gateFrames(printed / then)) return false;
    return Boolean(SETS_A_FIGURE[scaledGateRecord(line)]?.(planner, line));
  });
}
