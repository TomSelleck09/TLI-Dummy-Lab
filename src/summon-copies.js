// Two or more equipped copies of one Synthetic Troop or module summon (2026-12-14; finding F6 of research/build-6t-punisher-audit-2026-12-14.md,
// research/activation-mediums-on-summons-2026-12-14.md §D).
//
// Manual (1001011824 / 1001011825): the Max Summonable Minions of skills that summon the same Minion "is the highest number among these skills", and
// all of them together never pass it. A Minion is handed the supports and the module affixes of the skill that summoned it (the client copies that
// skill's stones onto it: proven), never the other copy's. So with both copies casting (src/summon-casts.js), a place holds a Minion of one of them:
// shown is the better one (best case), compared as one of the choices that can't both hold (src/planner.js exclusiveConditionGroups, flippable), and
// the other copy rests: its Minion lines count for nothing, its Activation Medium still casts. With several places all of them are read as that
// copy's. What a resting copy's supports write on you (the caster) stays: Mechanical Modification's halving, Resonance's Command Return Speed.
// A Spirit Magus's copies are not split (the board takes one of each).
import { isActivationMedium } from "./summon-support-minion.js";
import { summonProfileOf } from "./summon-casts.js";

/** How many summons with copies, and copies after the first of each, the planner compares. */
export const COPY_GROUPS = 2, COPY_ALTERNATIVES = 3;
/** The condition that puts copy `index` (1 = the second) of the `group`-th doubled summon out. */
export const copyCondition = (group, index) => `summonCopy${group}_${index}`;

const countLevelOf = (setup) => setup.effectiveLevel ?? 20;
const supportNames = (setup) => (setup.supports || []).filter((support) => support && support.enabled !== false).map((support) => support.name);
// A copy's name: its place, level and what it alone has (supports and module affixes the other copies lack).
function copyLabel(setup, index, others) {
  const own = [...supportNames(setup), ...(setup.moduleAffixes || []).map((record) => record.name)];
  const shared = new Set(others.flatMap((other) => [...supportNames(other), ...(other.moduleAffixes || []).map((record) => record.name)]));
  const only = own.filter((name) => !shared.has(name));
  return `copy ${index + 1} (Lv.${countLevelOf(setup)}${only.length ? `, ${only.join(", ")}` : ""})`;
}

/**
 * The summons equipped more than once: { groups: [{ summon, minionKey, chosen, setupKeys, labels }], restingReason(setupKey), countLevel(setupKey, level) }.
 * @param {object} p { setups, activeNames, conditions (the copy conditions) }
 */
export function summonCopies({ setups = [], activeNames = new Set(), conditions = {} } = {}) {
  const bySummon = new Map();
  for (const setup of setups) {
    if (!setup || setup.enabled === false || !activeNames.has(setup.name)) continue;
    const profile = summonProfileOf(setup);
    if (profile) bySummon.set(profile.key, [...(bySummon.get(profile.key) || []), { setup, profile }]);
  }
  const groups = [...bySummon.values()].filter((copies) => copies.length > 1).slice(0, COPY_GROUPS).map((copies, group) => {
    const chosen = Math.max(0, copies.findIndex((_, index) => index > 0 && conditions[copyCondition(group, index)] === true));
    const list = copies.map((item) => item.setup);
    return { summon: copies[0].profile.summon, minionKey: copies[0].profile.key, chosen, setupKeys: list.map((setup) => setup.setupKey), labels: list.map((setup, index) => copyLabel(setup, index, list.filter((other) => other !== setup))), countLevel: Math.max(...list.map(countLevelOf)) };
  });
  const groupOf = (setupKey) => groups.find((group) => group.setupKeys.includes(setupKey)) || null;
  return {
    groups,
    restingReason: (setupKey) => { const group = groupOf(setupKey); return group && group.setupKeys[group.chosen] !== setupKey ? `${group.summon} is equipped ${group.setupKeys.length} times and its Minions out are read as ${group.labels[group.chosen]}'s: this copy only casts` : null; },
    countLevel: (setupKey, level) => groupOf(setupKey)?.countLevel ?? level
  };
}

/** A resting copy's clauses that would reach its Minions read Inactive; its Activation Medium and what it writes on you keep their reading. */
export function restCopyClauses(setup, reason) {
  for (const clause of setup?.supportEffects?.clauses || []) {
    const onYou = clause.kind === "troopHalve" || /Command Return Speed per second/i.test(String(clause.text ?? ""));
    const onMinions = !isActivationMedium(clause) || (clause.family === "minion" && clause.kind !== "replenish");
    if (onMinions && !onYou) Object.assign(clause, { status: "Inactive", reason, consumers: [] });
  }
}
