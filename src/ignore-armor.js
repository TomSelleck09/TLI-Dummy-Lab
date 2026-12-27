import { affixRecipesLoaded, interpretLine } from "./recipe-interpreter.js";
import { normalizePercentageText } from "./percentage-text.js";
import { dummyTarget } from "./dummy-target.js";

// Label 3001110 ("无视护甲", ignore Armor), read by the label whatever line grants it (user-approved 2026-12-27; the Rosa 2 video build note of 2026-12-26
// "Planner errors found" 1). Records: The Coward's Counterfire's corroded "Ignores Armor when an Elite is Nearby" 899166 (gate node 4 with filter 24 and
// condition 189, range 600: an Elite within 6 m of you; then node 107 grants the label on you, no tag), "Elemental Skill Ignores Armor" 128940704 (no
// gate, on the skill tag Elemental 6001180) and Legendary Soldier Spectacles' 491409 (gate 300 on the Renown stacks: src/soldier-arena.js, never held).
//
// SS14 client, static (proven): the hit pass 0x141fc1950 asks the attacker for the label with the hit's own tags (0x141daf8a0, before LAB_141fc1d48) and,
// when it is held, does not read the target's Armor (attribute 4001), so the Armor's damage cut is 0. The steps after it are not guarded by the label:
// the cut × the type's share (fields 2006242 …), its cap, then Armor DMG Mitigation Penetration (field 2006247) subtracted with no lower limit (Physical in
// the same function; Fire, Cold and Lightning in 0x141f85d70; Erosion's 0x141f86920 not read, taken as the same). So penetration still counts: the factor
// is 1 + penetration %, the reading a dummy at Armor 0 has everywhere (src/target-hit-mitigation.js armourMitigationPercent; Juggernaut).
// Damage over time meets no Armor, so nothing changes there. The label sits on you: your Minions and the follower do not have it.
export const IGNORE_ARMOR_LABEL = 3001110;
export const NEARBY_ELITE_METERS = 6;

// Read by hand from config_affix_effect: a record the generated recipe table does not hold (its catalog text is a joined two-line legendary affix).
const RAW_RECORDS = Object.freeze([
  Object.freeze({ id: 899166, pattern: /^Ignores Armor when an Elite is Nearby$/i, gate: Object.freeze({ nearbyElite: true }), tagIds: Object.freeze([]) })
]);

const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

/** The label grant a line carries: { id, gate: null | { nearbyElite } | { unread }, tagIds } or null, by the line's game record. */
export function ignoreArmorGrant(line) {
  const text = clean(line?.text ?? line);
  if (!/ignore/i.test(text) || !/armor/i.test(text)) return null;
  const raw = RAW_RECORDS.find((record) => record.pattern.test(text));
  if (raw) return { id: raw.id, gate: raw.gate, tagIds: [...raw.tagIds] };
  if (!affixRecipesLoaded()) return null;
  const read = interpretLine(text, { origin: line?.origin ?? null, line: typeof line === "object" ? line : null });
  const effect = (read?.chosen?.result?.effects || []).find((item) => item.kind === "label" && item.label === IGNORE_ARMOR_LABEL && item.target === "self");
  if (!effect) return null;
  const tags = effect.tagIds || {}, others = Object.keys(tags).filter((key) => key !== "mine" && tags[key]?.length);
  const unread = [...(effect.conditions || []).map((item) => item.text), ...others.map((key) => `${key} ${tags[key].join(", ")}`)].filter(Boolean);
  return { id: read.chosen.id, gate: unread.length ? { unread: unread.join("; ") } : null, tagIds: [...(tags.mine || [])] };
}

/**
 * The lines of a build that make your hits ignore Armor, each held or not: [{ source, text, id, tagIds, held, reason, unread? }]. Empty without one.
 * `nearTarget`: the Distance group's choice (close to the dummy, or 6 m and more away).
 */
export function ignoreArmorSources(modifierTexts = [], { nearTarget = true } = {}) {
  const sources = [], seen = new Set();
  for (const line of modifierTexts) {
    if (!line || line.origin === "derived" || line.lineEffect) continue;
    const grant = ignoreArmorGrant(line);
    if (!grant) continue;
    const text = clean(line.text), key = `${line.source}\u0001${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const near = nearTarget !== false && dummyTarget.elite;
    const held = !grant.gate ? true : grant.gate.nearbyElite ? near : false;
    const reason = !grant.gate ? "always held" : grant.gate.nearbyElite ? (near ? `the dummy is a Boss, so an Elite, within ${NEARBY_ELITE_METERS} m (close to the dummy)` : `the dummy is not within ${NEARBY_ELITE_METERS} m (standing away from it)`) : `its condition is not read (${grant.gate.unread})`;
    sources.push({ source: line.source ?? null, text, id: grant.id, tagIds: grant.tagIds, held, reason, ...(grant.gate?.unread ? { unread: true } : {}) });
  }
  return sources;
}

/** The held sources that reach a skill's hits: `tagIds()` gives the skill's game tag ids, which must hold every tag the label is written on. */
export function ignoreArmorFor(sources = [], tagIds = () => new Set()) {
  return sources.filter((item) => item.held && (!item.tagIds.length || item.tagIds.every((tag) => tagIds().has(tag))));
}

/** The dummy's Armor for hits that ignore it: no mitigation at all; the penetration is subtracted from it as from any other. */
export const IGNORED_ARMOR = Object.freeze({ armourPercent: 0, nonPhysicalArmourPercent: 0 });
