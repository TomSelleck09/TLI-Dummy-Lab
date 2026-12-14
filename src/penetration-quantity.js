// Projectile Penetration as a count (game field 2006213) for the skills whose damage reads it (2026-12-14, a Lonely Hunter's Bow on Blazing
// Bullet). Blazing Bullet's "+7% additional damage dealt by this skill for every 1 Projectile Penetration(s) this skill has" is record 777825:
// node 114 from field 2006213 (fromMod 1, per p0) into attr 57191 mod 4 on this skill, linear, no cap (proven). Node 114 reads its source with the
// reading hit's own query and never its `fromTags` (research/node-114-trace-2026-11-03.md; that a field source takes the query as an attribute
// source does is inferred), and both of the skill's damage groups (Split 891259: the bullet and its explosion) carry Projectile and Horizontal, so
// every write of the field whose tags the hit holds counts:
//   302103         "+N Penetration for this skill" (the skill's own 2; the profile's `own`)
//   101080132      a support's "+N Horizontal Projectile Penetration(s) of the supported skill" [this skill, Horizontal 6001111]
//   101080025      "+N Horizontal Projectile Penetration(s)" [Horizontal] on gear, talents, slates, memories
//   461959         "… while Blur is not active" [Horizontal] behind Not state 4000060: one minus Blur's held share
//   101080045      "… while Blur is active" [Horizontal, 4000060]: Blur's held share
// A count held part of the time is averaged (the bonus is linear in it). Not counted: writes for another tag or skill (33783992 the small
// fireballs, 957965 Minions, 420327904 Homing Frost Bolt, 998901312 Focused Shot's own), and 571612 / 209754 (per Projectile Speed, per Focus
// stack), which no catalog line carries. Penetrating is worth nothing by itself on one dummy (src/line-families.js); Carino's and Stray Bird's
// returns and Youga's Recall keep their own readers of the same lines.
import { normalizePercentageText } from "./percentage-text.js";

const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
const round = (value) => Math.round(value * 10000) / 10000;
const N = "\\+?(\\d+(?:\\.\\d+)?)";
/** "+N Horizontal Projectile Penetration(s)" ("Horizontal" left out in older texts, as Carino's and Youga's readers take it), plain or on Blur's state (group 2: "active" / "not active"). */
export const BUILD_PENETRATION_LINE = new RegExp(`^${N} (?:to )?(?:Horizontal )?Projectile Penetration(?:s|\\(s\\))?(?: while Blur is (not active|active))?$`, "i");
/** The support clause (Projectile Penetration: +2 at Lv. 1, +3 from Lv. 9, +4 from Lv. 17, +5 from Lv. 25). */
export const SUPPORT_PENETRATION_CLAUSE = new RegExp(`^${N} (?:Horizontal )?Projectile Penetration(?:s|\\(s\\))? of the supported skill$`, "i");
export const isBlurPenetrationLine = (line) => Boolean(clean(line?.text ?? line).match(BUILD_PENETRATION_LINE)?.[2]);

/** The share of the time a build line's condition holds: 1 for a plain line, else from Blur's held share (null: Blur not held). */
export function penetrationLineShare(text, blurHeldShare = null) {
  const state = clean(text).match(BUILD_PENETRATION_LINE)?.[2];
  if (!state) return 1;
  const held = Math.max(0, Math.min(1, Number(blurHeldShare) || 0));
  return /^not/i.test(state) ? 1 - held : held;
}

/**
 * The skill's Projectile Penetration and the bonus `rule` (profile.penetrationAdditional { own, every, percent, recipe }) reads from it.
 * `skillTags`: the skill's tags after its supports' changes; `clauses`: its enabled supports' resolved clauses (an item's granted supports are
 * among them, at their effective level). Returns { total, own, value, sources, horizontal }.
 */
export function penetrationBonus(rule, { skillName, skillTags, clauses = [], modifierTexts = [], blurHeldShare = null } = {}) {
  const sources = [{ source: `${skillName} (skill text)`, text: `+${rule.own} Penetration for this skill`, value: rule.own }];
  if (skillTags?.has("Horizontal")) {
    for (const clause of clauses) {
      const match = clean(clause.text).match(SUPPORT_PENETRATION_CLAUSE);
      if (match) sources.push({ source: clause.source ?? `Support: ${clause.support}`, text: clean(clause.text), value: Number(match[1]) });
    }
    for (const line of modifierTexts) {
      if (line?.origin === "derived" || line?.lineEffect) continue;
      const text = clean(line?.text), match = text.match(BUILD_PENETRATION_LINE);
      if (!match) continue;
      const share = penetrationLineShare(text, blurHeldShare);
      if (share > 0) sources.push({ source: line.source, text, value: Number(match[1]) * (line.multiplier ?? 1) * share, ...(match[2] ? { share } : {}) });
    }
  }
  const total = sources.reduce((sum, item) => sum + item.value, 0);
  return { total, own: rule.own, value: total / rule.every * rule.percent, sources, horizontal: Boolean(skillTags?.has("Horizontal")) };
}

/** The ledger line's text: the count and where it comes from. */
export const penetrationBonusText = (rule, bonus) => `+${rule.percent}% additional damage for every ${rule.every} Projectile Penetration this skill has × ${round(bonus.total)} (${bonus.sources.map((item, index) => `${round(item.value)} ${index === 0 ? "its own" : item.source}${item.share != null && item.share < 1 ? ` at ${round(item.share * 100)}% of the time` : ""}`).join(" + ")}) = +${round(bonus.value)}%`;
