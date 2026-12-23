// Falling projectiles on one dummy (Rain of Arrows, Marked Rain of Arrows' Explosive Arrows, Inexhaustible Barrage, Arrow Einherjar, Fallen Star): how many of a
// volley land on it (user-approved 2026-12-23; research/hits-per-cast-audit-attacks-2026-12-23.md section 1). Pure: no planner state.
//
// The rule (SS14 client 0x1423757d0, read statically and proven: struct 576464 areaRadius / projectileNum / aimEmemyPercent /
// bAssignAllProjectilesToAvailableTargets):
// - The aim share (100% in every Split used here) is how many projectiles may take a target, one for each different enemy. With one enemy, one projectile is aimed at it.
// - Every other projectile falls at a random spot of the field: any direction, its distance from the centre even between 0 and the field's radius (not even over the area).
// - A switch gives the enemies there all of them: only Rain of Arrows: Tracking sets it.
// - A projectile reaches the dummy when its centre lands closer than its own radius + the dummy's radius.
// So, with the dummy at the field's centre (best case), landings = 1 + (n − 1) × P, P = (hit radius + dummy radius) ÷ field radius, at most 1. The first always
// lands and the falloff is linear, so the expected damage weight is 1 + k × (landings − 1) exactly.
// The field widens with √Skill Area; the hit radius too, except Rain of Arrows' (its arrow takes no Skill Area). A Skill Area held part of the time is read as
// on and off (areaStates), as P is not linear in it. Not read: Projectile Size, which widens the field and the hit radius alike.
import { LANDING_RULES, areaStates } from "./thunderbolt-overload-landings.js";
import { normalizePercentageText } from "./percentage-text.js";

const meters = (value) => value / 100;
/** The fields by Split (100 units a metre): the field's radius, one projectile's hit radius, and whether Skill Area widens that hit radius. */
export const FALLING_FIELDS = Object.freeze({
  "Rain of Arrows": Object.freeze({ split: 963634, fieldMeters: meters(600), hitMeters: meters(100), hitGrows: false }),
  "Marked Rain of Arrows": Object.freeze({ split: 284905, fieldMeters: meters(600), hitMeters: meters(200), hitGrows: true }),
  "Inexhaustible Barrage": Object.freeze({ split: 833909, fieldMeters: meters(400), hitMeters: meters(150), hitGrows: true }),
  "Arrow Einherjar": Object.freeze({ split: 661940, fieldMeters: meters(600), hitMeters: meters(250), hitGrows: true }),
  // (Fallen Star: Gravity's Split 774245 holds the same field, comets and hit rule.)
  "Fallen Star": Object.freeze({ split: 336949, fieldMeters: meters(800), hitMeters: meters(300), hitGrows: true })
});

/** The chance that one projectile falling at a random spot reaches the dummy, at a Skill Area factor ((1 + Σ increased) × Π(1 + additional)). */
export function fallingChance({ fieldMeters, hitMeters, hitGrows = true }, areaFactor = 1, dummyRadiusMeters = LANDING_RULES.dummyRadiusMeters) {
  const scale = Math.sqrt(Math.max(0, areaFactor)), field = fieldMeters * scale;
  return field > 0 ? Math.min(1, (hitMeters * (hitGrows ? scale : 1) + dummyRadiusMeters) / field) : 1;
}
/** The same over the Skill Area a skill holds (src/support-conditional-batch4.js landingSkillArea), each part-time piece on and off at its share. */
export const fallingChanceOver = (field, area = null) => areaStates(area || {}).reduce((sum, state) => sum + state.share * fallingChance(field, state.areaFactor), 0);
/** Expected projectiles of `count` that reach the dummy: the aimed one, and each other at `chance`. */
export const fallingLandings = (count, chance) => (count > 1 ? 1 + (count - 1) * chance : Math.max(0, count));

/** The hit groups of a profile whose projectiles fall at random. */
const fallingComponents = (profile) => (profile?.components || []).filter((component) => component.perUse?.falloff?.reach === "falling");
export const fallsAtRandom = (profile) => fallingComponents(profile).length > 0;

const SKILL_LINE = / for the (?:supported )?skill(?: when using an? \w+)?$/i;
const AREA_LINE = /^([+-]?[\d.]+)% (additional )?Skill Area(?: for the (?:supported )?skill(?: when using an? \w+)?)?$/i;
/** Whether a "+X% (additional) Skill Area" line, as it stands in a hit's `falling` area, changes how many of its projectiles land; null for another text. */
export function fallingAreaMoves(falling, text) {
  const match = normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim().match(AREA_LINE), value = Number(match?.[1]);
  if (!match || !(1 + value / 100 > 0)) return null;
  const { area, field } = falling, without = match[2] ? { ...area, additionalFactor: area.additionalFactor / (1 + value / 100) } : { ...area, increasedPercent: area.increasedPercent - value };
  return Math.abs(fallingChanceOver(field, area) - fallingChanceOver(field, without)) > 1e-9;
}
/** The badges of the supports' own Skill Area clauses on such a skill, once its hit is known. */
export function settleFallingBadges(hits = [], setups = []) {
  for (const hit of hits) {
    if (!hit?.falling || !hit.modeled) continue;
    for (const clause of setups.find((setup) => setup.setupKey === hit.setupKey)?.supportEffects?.clauses || []) {
      if (clause.status === "Inactive" || !SKILL_LINE.test(clause.text) || (/ when using /i.test(clause.text) && !hit.falling.area.otherLines?.some((line) => line.text === clause.text)) || !fallingAreaMoves(hit.falling, clause.text)) continue;
      Object.assign(clause, { status: "In calc", damage: true, consumers: ["skill-hit"], reason: `read on how many projectiles land: each one not aimed reaches the dummy ${Math.round(hit.falling.chance * 1000) / 10}% of the time (a wider field lands fewer, a smaller one more; open question falling-projectile-landings)` });
    }
  }
}
