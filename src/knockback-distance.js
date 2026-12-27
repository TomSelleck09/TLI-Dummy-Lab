import { normalizePercentageText } from "./percentage-text.js";

// Knockback distance (attribute 3430, increased) turned into damage. The converting lines are node 114 records reading attr 3430 mod 3: "X% of the
// increase/decrease on Knockback distance is also applied to damage bonuses, up to +Y% damage" (758842, into increased damage), Endless Frenzy's "For
// every +X% Knockback distance, +Y% additional damage …" (914731264) and the Nether King's "+X% additional Projectile Damage for every +Y% Knockback
// Distance" (908166784). A node 114 record reads its source with the reader's own query (research/node-114-trace-2026-11-03.md), so a skill's hit sees
// the build's "+X% Knockback distance" lines and its own supports' "… for the supported skill" (Melee Knockback, 160741, on this skill's id). Each
// line keeps its own cap. The hit reads them in src/skill-hit-model.js; what is not a skill hit (the ailments, damage over time, the beam) reads the
// build's lines alone (src/line-conditions.js knockbackShare / perKnockbackDistance).
export const KNOCKBACK_DISTANCE = 3430;
export const OWN_KNOCKBACK_DISTANCE = /^([+-]?\d+(?:\.\d+)?)% Knockback distance for the supported skill$/i;
export const KNOCKBACK_CONVERTERS = Object.freeze(["knockbackShare", "perKnockbackDistance"]);
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

/** The setup's own supports' Knockback distance: [{ source, text, value }]. */
export function ownKnockbackDistance(setup) {
  return (setup?.supportEffects?.clauses || []).flatMap((clause) => {
    const match = clean(clause.text).match(OWN_KNOCKBACK_DISTANCE);
    return match ? [{ source: clause.source || `Support: ${clause.support}`, text: clause.text, value: Number(match[1]) }] : [];
  });
}

/** What one converting line gives at a Knockback distance total: in its own units, only to compare two totals (a hit reads it linearly up to its cap). */
export function knockbackGiven({ condition, params }, distance) {
  return condition === "knockbackShare" ? Math.min(distance, params.cap / (params.share / 100)) : Math.min(params.stacks, Math.max(0, distance) / params.every);
}

/**
 * The Knockback distance totals a build's damage reads: each modeled hit's (the build's lines + its own supports'), and the build's alone where an ailment, a
 * skill's own damage over time or the beam reads it. [{ setupKey, name, own, total }].
 */
export function knockbackDistanceTotals(planner) {
  const build = Number(planner?.lineEffects?.state?.knockbackDistancePercent) || 0, setups = planner?.activation?.setups || [];
  const hits = (planner?.skillHits || []).filter((hit) => hit.modeled).map((hit) => {
    const own = ownKnockbackDistance(setups.find((setup) => setup.setupKey === hit.setupKey)).reduce((sum, line) => sum + line.value, 0);
    return { setupKey: hit.setupKey, name: hit.name, own, total: build + own };
  });
  const rest = planner?.activation?.activeNames?.has("Scorching Beam") || (planner?.skillDots || []).some((dot) => dot.modeled) || Object.values(planner?.ailments || {}).some((ailment) => ailment?.modeled) || !hits.length;
  return [...hits, ...(rest ? [{ setupKey: null, name: null, own: 0, total: build }] : [])];
}
