// The Three Saints' "Mantra of the Saints" / "Oracle of the Saints" (game records 2269029 / 6369829, the same four rows, 36 / 9 and 39 / 9;
// research/three-saints-2026-12-22.md). Records and the SS14 client, read statically (proven unless said):
//   Row 4, node 139 on field 2006400 (skill levels) for the Lightning, Cold and Fire tags: every read of the field drops these three tags from its
//     query (0x141dd0c40), so a "+N <Element> Skill Level" line raises no skill, Aura or support of yours (a line that names the element and another
//     tag neither). "+N Elemental Skill Level" has its own tag and still raises.
//   Row 3, GetDisabledAFL: each element's levels = the field read with the element's tag alone, less the same read with the tag dropped. So the lines
//     that name the element and nothing else, the chest's own "+1 to corresponding Elemental Skill Level for every 21% …" among them, build-wide:
//     whatever skill is hit, not the skill's own tags.
//   Row 1, attrs 5108 / 5109 / 5107 mod 4 on [Spell, Hit], not Attack: one additional factor (1 + p0)^min(levels, p1) per element.
//   Row 2, label 3001224 on each Spell cast instance of yours (1000069). Its hits then pick one element per damage event (0x141fc3a80 → 0x141fca8b0,
//     the same three level reads → 0x141f8e630, Trinity's weights: 0 at a share of 1, 1 at a share of 0, else 1 ÷ (1 + share)⁴). After the gain pass
//     the five types' damage is summed into the picked type's own record, which keeps that type's masks only: the hit takes the picked element's,
//     the Elemental and the untyped lines, no longer the lines of the types it came from. No conversion runs after it ("can't be converted" lines
//     do not stop it: it is not a conversion write).
// Hits only: damage over time and ailments keep their type. The follower and your Minions do not cast your Spells. A Sentry's attacks are its own
// unit's casts (inferred, as src/sentry-multistrike.js reads them), so its hits take the per-level line and no pick (open question three-saints).
import { normalizePercentageText } from "./percentage-text.js";
import { trinityWeight } from "./trinity.js";

/** The three elements in the client's order (Lightning, Cold, Fire). */
export const SAINTS_ELEMENTS = Object.freeze(["Lightning", "Cold", "Fire"]);
export const SAINTS_LEVELS_OFF_LINE = /^Cold, Lightning, and Fire Skill Levels no longer provide Skill Level bonuses\.?$/i;
export const SAINTS_PER_LEVEL_LINE = /^\+(\d+(?:\.\d+)?)% additional Spell Hit Damage of the corresponding element for every 1 Cold, Lightning, or Fire Skill Level\(s\) \(multiplies\)\.? ?Stacks up to (\d+) time\(s\)\.?$/i;
export const SAINTS_PICK_LINE = /^When casting a Spell, randomly chooses an element and forcibly converts all Hit Damage to that elemental damage/i;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
const round = (value) => Math.round(value * 100) / 100;

/** The chest's effect on this build, or null: { source, levelsOff, pick, perLevelPercent, cap }. */
export function saintsEffect(modifierTexts = []) {
  let state = null;
  for (const line of modifierTexts) {
    if (line?.origin === "derived" || !line?.text) continue;
    const text = clean(line.text), per = text.match(SAINTS_PER_LEVEL_LINE);
    const off = SAINTS_LEVELS_OFF_LINE.test(text), pick = SAINTS_PICK_LINE.test(text);
    if (!per && !off && !pick) continue;
    state ??= { source: line.source || "The Three Saints", levelsOff: false, pick: false, perLevelPercent: 0, cap: 0 };
    if (off) state.levelsOff = true;
    if (pick) state.pick = true;
    if (per && Number(per[1]) > state.perLevelPercent) { state.perLevelPercent = Number(per[1]); state.cap = Number(per[2]); }
  }
  return state;
}

/** The chance of each element per hit, from the three level counts (client 0x141f8e630; no levels at all: a third each). */
export function saintsPickChances(levels = {}) {
  const counts = SAINTS_ELEMENTS.map((element) => Math.max(0, Number(levels[element]) || 0));
  const total = counts.reduce((sum, value) => sum + value, 0);
  const weights = total > 0 ? counts.map((value) => trinityWeight(value / total)) : counts.map(() => 1);
  const sum = weights.reduce((a, b) => a + b, 0);
  return Object.fromEntries(SAINTS_ELEMENTS.map((element, index) => [element, weights[index] / sum]));
}

/** The effect with the build's element levels: + levels, chances and each element's additional percent ((1 + p0)^min(levels, cap) − 1). */
export function saintsState(effect, levels = {}, contributions = {}) {
  if (!effect) return null;
  const bonus = Object.fromEntries(SAINTS_ELEMENTS.map((element) => [element, ((1 + effect.perLevelPercent / 100) ** Math.min(effect.cap, Math.max(0, Number(levels[element]) || 0)) - 1) * 100]));
  return { ...effect, levels: Object.fromEntries(SAINTS_ELEMENTS.map((element) => [element, Number(levels[element]) || 0])), contributions, chances: saintsPickChances(levels), bonusPercent: bonus };
}

/** The per-level line a hit part counting as `types` takes: one additional factor per element of its chain. */
export function saintsLines(state, types = []) {
  if (!state) return [];
  return SAINTS_ELEMENTS.filter((element) => types.includes(element) && state.bonusPercent[element] > 0).map((element) => ({
    source: `${state.source}: ${element} Skill Levels`,
    text: `+${state.perLevelPercent}% additional Spell Hit Damage per ${element} Skill Level (multiplies), ${state.levels[element]} level${state.levels[element] === 1 ? "" : "s"}, up to ${state.cap}: ${round(1 + state.perLevelPercent / 100)}^${Math.min(state.cap, state.levels[element])} = ×${round(1 + state.bonusPercent[element] / 100)}`,
    value: state.bonusPercent[element], category: "Additional damage", origin: "derived", saints: true
  }));
}

// Does a hit of yours take the per-level line / the pick on this planner result? (the beam: its blended ledger entry)
const hitParts = (planner) => (planner?.skillHits || []).filter((hit) => hit.modeled).flatMap((hit) => (hit.components || []).filter((component) => component.perUse > 0));
const beamTakes = (planner) => (planner?.directHit?.ledger || []).some((entry) => entry.saints) && planner.directHit.toTarget > 0;
export const saintsPerLevelRead = (planner) => beamTakes(planner) || hitParts(planner).some((component) => (component.additional || []).some((line) => line.saints));
export const saintsPickRead = (planner) => beamTakes(planner) || hitParts(planner).some((component) => /:saints(?:$|:)/.test(String(component.key || "")));

/** Do the chest's own levels per resistance feed a Spell hit of yours? (the resistance lines' badges) */
export const saintsReadsResistances = (planner) => Boolean(planner?.threeSaints?.levelsOff) && (planner.modifierTexts || []).some((line) => /to corresponding Elemental Skill Level for every [\d.]+ ?% Effective Elemental Resistance/i.test(String(line.text ?? ""))) && saintsPerLevelRead(planner);

/** Badge of one of the chest's three effect lines, or null when `text` is not one: what a Spell hit of yours takes, else Inactive. */
export function saintsLineStatus(text, planner = null) {
  const line = clean(text);
  if (![SAINTS_LEVELS_OFF_LINE, SAINTS_PER_LEVEL_LINE, SAINTS_PICK_LINE].some((pattern) => pattern.test(line))) return null;
  if (!planner?.activation) return "In calc";
  if (!planner.threeSaints) return "Inactive";
  if (SAINTS_PICK_LINE.test(line)) return saintsPickRead(planner) ? "In calc" : "Inactive";
  if (SAINTS_PER_LEVEL_LINE.test(line)) return saintsPerLevelRead(planner) ? "In calc" : "Inactive";
  return Object.values(planner.threeSaints.contributions || {}).some((list) => list.length) ? "In calc" : "No DPS effect";
}

/** One line for the working: the levels, the chances and the factors. */
export const saintsNote = (state) => `${state.source}: each hit of a Spell cast is dealt as one element: ${SAINTS_ELEMENTS.map((element) => `${element} ${round(state.chances[element] * 100)}% (${state.levels[element]} level${state.levels[element] === 1 ? "" : "s"}, ×${round(1 + state.bonusPercent[element] / 100)})`).join(", ")}. The element with fewer levels is picked more often (client weights 1 ÷ (1 + share)⁴); all of the hit's damage takes that element's and the Elemental lines, no longer the lines of the types it came from.`;
