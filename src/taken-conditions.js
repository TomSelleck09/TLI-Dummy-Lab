// The conditions of "X% additional damage taken / Damage Over Time taken" lines on you, settled for the Effective HP view from the finished planner
// result: the planner's own held states and uptimes (the line resolver's, the Elixir model's, the hits' uses). A state held part of the time is a time
// average, 1 + share × value. Only src/effective-hp.js effectiveHpModel hands these in: the build's own self-damage (src/self-damage.js, read inside a
// planner pass before these states settle) keeps its readers without them. Records: 994811 Full Life, 1033360270 Life not full, 272012 Elite Nearby,
// 8911405 after Mobility Skills, 551408384 after Combo Skills, 101010532 Full Energy Shield, 9936213 Low Energy Shield, 1221 Energy Shield active,
// 447523424 Elixir active, 235756 standing still, 227393424 and 623004864 Tenacity Blessing, 317727104 per Focus stack, 979918848 All Stats.
import { splitCondition, resolveLineCondition } from "./line-conditions.js";
import { anyElixirShare } from "./elixir-model.js";

const clampShare = (value) => Math.max(0, Math.min(1, Number(value) || 0));
const percentText = (share) => `${Math.round(share * 10000) / 100}%`;
const held = (share, what) => share >= 1 - 1e-9 ? { active: true, assumption: what } : share > 1e-9 ? { active: true, share, assumption: `${what}: ${percentText(share)} of the time (time-averaged)` } : { active: false, assumption: what };
// The line resolver's conditions with the same gate for a damage line, by its own keys.
const RESOLVED = new Set(["nearTarget", "mobility", "standingStill", "fullLife", "blessingMaxNotLower", "blessingAtMax", "blessingPerStack"]);

/** Your own uses a second of Combo Skills (trigger 1000074 on the Combo tag 6000410: presses, automatic Spell Burst casts, Multistrike repeats; each Combo step is one). */
function comboUsesPerSecond(planner) {
  return (planner?.skillHits || []).filter((hit) => hit.modeled).reduce((sum, hit) => {
    const setup = (planner.activation?.setups || []).find((item) => item.setupKey === hit.setupKey);
    if (!(setup?.tags || hit.profile?.tags || []).includes("Combo")) return sum;
    const source = hit.rate?.usesBySource, uses = source ? (Number(source.manual) || 0) + (Number(source.multistrikeRepeat) || 0) + (Number(source.spellBurstAuto) || 0) : Number(hit.rate?.pressedUsesPerSecond ?? hit.rate?.playerUsesPerSecond) || 0;
    const steps = hit.rate?.useModel === "combo cycle" ? Math.max(1, (hit.profile?.cycle?.steps?.length || 1) - 1 + (Number(hit.combo?.finishersPerCycle) || 1)) : 1;
    return sum + uses * steps;
  }, 0);
}

/** The share of the time an Elixir Skill is active on you (game state 4000910), none with Banishment: Provision (your Minions have them). */
export function elixirActiveShare(planner) {
  const elixir = planner?.lineEffects?.combat?.elixir;
  return elixir?.setups?.length && !elixir.toMinions ? clampShare(anyElixirShare(elixir.setups, (setup) => setup.activeShare ?? setup.uptime ?? 0)) : 0;
}

/**
 * A reader (condition text) → { active, share?, power?, assumption } | null (not settled here). `maxEnergyShield` and `allStats` are the view's own.
 * @param {object} planner the finished planner result
 */
export function takenConditionStates(planner, { maxEnergyShield = 0, allStats = null } = {}) {
  const state = planner?.lineEffects?.state;
  if (!state) return () => null;
  const drained = (state.regain?.drains || []).some((drain) => drain.active && drain.pools?.includes("energyShield"));
  return (text) => {
    const condition = String(text || "").replace(/\s*\.\s*$/, "").trim();
    let match;
    if (/^while Life is not full$/i.test(condition)) return fromResolved(resolveLineCondition({ key: "notFullLife", params: {} }, state));
    if (/^at Full Energy Shield$/i.test(condition)) return !(maxEnergyShield > 0) ? { active: false, assumption: "no Max Energy Shield" } : drained ? { active: false, assumption: "a line of the build drains the Energy Shield" } : { active: true, assumption: "Full Energy Shield: the dummy never attacks (best case)" };
    if (/^at Low Energy Shield$/i.test(condition)) return { active: false, assumption: "Energy Shield not low: the dummy never attacks" };
    if (/^while Energy Shield is active$/i.test(condition)) return { active: maxEnergyShield > 0, assumption: maxEnergyShield > 0 ? "Energy Shield above 0" : "no Max Energy Shield" };
    if (/^when an Elixir Skill is active$/i.test(condition)) return held(elixirActiveShare(planner), "an Elixir Skill is active");
    if ((match = condition.match(/^for ([\d.]+) ?s after using Combo Skills$/i))) {
      const uses = comboUsesPerSecond(planner);
      return held(clampShare(Number(match[1]) * uses), `within ${match[1]} s of a Combo Skill (${Math.round(uses * 1000) / 1000} uses of yours a second, evenly spaced)`);
    }
    if ((match = condition.match(/^when the sum of All Stats is ([\d.]+) or less$/i))) return Number.isFinite(allStats) ? { active: allStats <= Number(match[1]), assumption: `All Stats ${Math.round(allStats * 100) / 100} vs at most ${match[1]}` } : null;
    if (/^when without Deflection$/i.test(condition) && state.carino?.deflection) return { active: !state.carino.deflection.held, assumption: state.carino.deflection.held ? "Deflection held" : "no Deflection held" };
    const split = splitCondition(`+1% additional damage ${condition.replace(/^(when|while) (?=at )/i, "")}`);
    return split?.condition && RESOLVED.has(split.condition.key) ? fromResolved(resolveLineCondition(split.condition, state), split.condition) : null;
  };
}

function fromResolved(result, condition = null) {
  if (!result) return null;
  if (!result.active) return { active: false, assumption: result.conditionText };
  // Per Blessing stack ("(multiplies)": GetExponential over the stacks): one factor each.
  if (condition?.key === "blessingPerStack") return { active: true, power: Number(result.factor) || 0, assumption: result.conditionText };
  const share = result.factor === undefined ? 1 : clampShare(result.factor);
  return share < 1 ? { active: share > 0, share, assumption: result.conditionText } : { active: true, assumption: result.conditionText };
}
