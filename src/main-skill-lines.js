// The lines that belong to the Main Skill's own casts: "+X% … for the next Main Skill (used) every P s" (src/line-conditions.js nextMainSkill) and
// Thunderclap's "If you have Agility Blessing stacks when casting the Main Skill, … make that cast deal +X% additional Lightning Damage"
// (consumeAgilityPerCast).
//
// Records Momentum 15921, Ronin (5,2) 581225024, Cohesion 760979 and Thunderclap 343729984 (and 973723, "additional Fire Damage dealt by the next Main Skill", which no
// catalog line carries): trigger 1000069 with the Main tag 6020000, then node 624 with bOnlyNextLoopAction, which writes on that cast's own
// skill instance (SS14 client 0x141c4f270; research/next-loop-action-rows-2026-12-03.md §3). So the write reaches the Main Skill's own
// damage and nothing else: no other skill, item-triggered skill, Minion or follower (user-approved 2026-12-23; it was a build-wide line until
// then). Stab In The Back (112064) and the Devour's casts have the same shape and their own readers (src/planner.js stabInTheBackLines,
// devourCastLines). No body of these lines reaches an ailment (Attack, Melee, Lightning, crit rating). The derived line stays in the planner's list for the Main Skill; every other reader takes the list without it.
const KEYS = new Set(["nextMainSkill", "consumeAgilityPerCast"]);
/** The wordings, for a build that carries one. */
export const MAIN_SKILL_CAST_LINE = /for the next Main Skill|when casting the Main Skill, consumes \d+ stack\(s\) of Agility Blessing/i;
export const isMainSkillOnlyLine = (line) => KEYS.has(line?.lineEffect?.key);

/** `lines` without the Main Skill's own cast lines; the same array when it holds none (readers compare the list by identity). */
export const withoutMainSkillLines = (lines = []) => (lines.some(isMainSkillOnlyLine) ? lines.filter((line) => !isMainSkillOnlyLine(line)) : lines);

/** The lines a setup's own damage reads: all of them for the Main Skill's setup, else the list without its cast lines. */
// A line on every cast of yours but one kind of skill's (`exceptTag`: the follower's Bond of Archery, record 150487, trigger 1000069 with the Sentry tag in
// `notMine`): left out for a setup with that tag.
export const withoutExceptedLines = (lines, tags = []) => (lines.some((line) => line.exceptTag && tags.includes(line.exceptTag)) ? lines.filter((line) => !(line.exceptTag && tags.includes(line.exceptTag))) : lines);
export const linesForSetup = (lines, setupKey, mainSetupKey) => (setupKey && setupKey === mainSetupKey ? lines : withoutMainSkillLines(lines));

/**
 * What the Main Skill's own casts deal, for the badge and the reason of such a line (src/line-conditions.js nextMainSkill).
 * @param {{ main: object|null, source: object|null, tags: Iterable<string> }} p the Main Skill's setup, its damage source
 *   (src/skill-damage-profiles.js collectSkillDamageSources; null for a skill with no damage) and its tags with its supports' changes
 * @param {string[]|null} p.types the damage types its hits deal, once measured (null: not known)
 * @returns {{ name, tags: string[], types: string[]|null, hits: boolean, reason: string }|null} `reason`: why its casts deal nothing, "" when they do
 */
export function mainSkillDamage({ main = null, source = null, tags = [], types = null } = {}) {
  if (!main?.name) return null;
  const engine = source?.profile?.engine ?? null, own = `your Main Skill, ${main.name},`;
  const reason = !source ? `${own} deals no damage`
    : source.status === "inactive" ? `${own} is not active (${source.reason})`
    : source.status !== "modeled" ? `${own} has no damage model yet`
    : engine === "minion" ? `${own} deals its damage through its Minions, which this bonus does not reach`
    : engine === "trigger-main" ? `${own} deals no damage of its own`
    : "";
  return { name: main.name, tags: [...tags], types: engine === "skill-dot" ? [source.profile.damageType].filter(Boolean) : types ? [...types] : null, hits: engine !== "skill-dot", reason };
}

const SCOPED_BODY = /[+-]?[\d.]+% (?:additional )?(Attack|Spell|Melee|Ranged|Projectile|Area) (?:Damage|Critical Strike Rating)\b/i;
const TYPED_BODY = /[+-]?[\d.]+% (?:additional )?(Physical|Fire|Cold|Lightning|Erosion) Damage\b/i;
/** Why the line's bonus reaches none of the Main Skill's damage, or "" where it does (`state`: mainSkillDamage above; null: not known). */
export function mainSkillLineBlock(state, text = "") {
  if (!state) return "";
  if (state.reason) return state.reason;
  const tag = String(text).match(SCOPED_BODY)?.[1];
  if (tag && !state.tags.some((item) => item.toLowerCase() === tag.toLowerCase())) return `your Main Skill, ${state.name}, is not ${/^A/i.test(tag) ? "an" : "a"} ${tag} Skill`;
  const type = String(text).match(TYPED_BODY)?.[1];
  if (type && state.types && !state.types.some((item) => item.toLowerCase() === type.toLowerCase())) return `your Main Skill, ${state.name}, deals no ${type} Damage`;
  if (!state.hits && /Critical Strike/i.test(String(text))) return `your Main Skill, ${state.name}, deals only damage over time, which never crits`;
  return "";
}
