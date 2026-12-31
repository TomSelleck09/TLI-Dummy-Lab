// Passive skills in Active Skill slots. The game's own rule is one server affix with a skill tag, "<Tag> Skills can be equipped to Active Skill
// slots" (config_server_affix 10020 to 10022 and 10029, {P1: the tag}). Two sources of it are in the planner's data:
//   - Spirit Magus (tag 6000330, server affix 10021): Iris 1 (Growing Breeze) and Iris 2 (Vigilant Breeze), on their hero records (user rule
//     2026-10-19);
//   - Focus (tag 6000290, server affix 10020): the core talent Knowledgeable (record 62001300), so any copy of it in force: the talent panel's,
//     a slate's, an item's. Read from the build's lines (activeSlotLines), never by the core's name (public issue, 2026-12-31).
// In an active slot the skill stays the same Aura-role skill: it reserves Mana with its own sealedManaPercent, Sealed Mana Compensation and
// Restrain like an Aura-slot one (the same Aura ledger), takes Aura-slot supports and the Aura-slot (passive) Energy costs, and feeds every reader
// (minion model, Nourishment, Source, Focus buffs and strikes …) unchanged. Only its board tab differs: the saved setup carries
// `boardTab: "skills"`. In slot 1 it is the Main Skill (src/skill-board-slots.js boardMainSkill): the client gives tag 6020000 to the skill in slot 1
// for stone types 1, 3, 9, 10 and 11, and Focus, Magus and Aura stones are type 3 (research/node-2320-main-tag-trace-2026-12-21.md link 4).
//
// What happens without the permission differs, as the permissions do:
//   - a Magus: user decision 2026-10-21, for every other hero it is removed from the board, its slot left empty: on a hero switch (src/app.js), on
//     read (src/planner-state.js) and in the saved-build migration of a Magus's own skills (src/minion-skill-owners.js removeActiveSlotMagi /
//     migrateMinionOwnedSetups); the planner ignores one still in a state it is handed;
//   - a Focus: it keeps its slot and is off, with the reason (a talent can be taken back with one click). The stored state is never changed.
// The skill picker offers either on the active-skill tab only while it may go there (src/minion-skill-owners.js boardSkillChoices).
import { refdataSkillCatalogSs13 } from "./data/catalogs/refdata-ss13.js";

export const IRIS_MAGUS_ACTIVE_SLOT_HEROES = new Set(["iris-growing-breeze", "iris-vigilant-breeze"]);
export const MAGUS_DUPLICATE_REASON = "This Spirit Magus is already on the board; one copy is counted";
export const FOCUS_DUPLICATE_REASON = "This Focus Skill is already on the board; one copy is counted";
export const FOCUS_NOT_ALLOWED_REASON = "Focus Skills only work in an Active slot with the core talent Knowledgeable";

export const isSpiritMagusSkill = (entry) => Array.isArray(entry?.tags) && entry.tags.includes("Spirit Magus");
export const heroCanPlaceMagusInActiveSlot = (heroId) => IRIS_MAGUS_ACTIVE_SLOT_HEROES.has(heroId);
// By name: a saved setup carries no tags.
const FOCUS_SKILLS = new Set(refdataSkillCatalogSs13.filter((entry) => entry.role === "aura" && (entry.tags || []).includes("Focus")).map((entry) => entry.name));
export const isFocusSkill = (skill) => FOCUS_SKILLS.has(skill?.name);

const FOCUS_SLOT_LINE = /^Focus Skills can be equipped to Active Skill slots$/i;
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").replace(/\.$/, "").trim();
export const isFocusSlotLine = (text) => FOCUS_SLOT_LINE.test(clean(text));
/** What lets Focus Skills sit in Active slots: the source of the first such line in force in the build's lines (planner.modifierTexts), or null. */
export const focusActiveSlotSource = (lines = []) => (lines || []).find((line) => isFocusSlotLine(line?.text))?.source ?? null;

/** The board tab a setup sits on: "auras" for Aura-role setups unless saved in an active slot (`boardTab: "skills"`). */
export function setupBoardTab(setup) {
  if (setup?.role === "aura" && setup.boardTab === "skills") return "skills";
  return setup?.role === "aura" ? "auras" : "skills";
}
/** An Aura-role skill saved in an active slot. */
export const isPassiveInActiveSlot = (setup) => setup?.role === "aura" && setupBoardTab(setup) === "skills";

/**
 * User-confirmed 2026-10-19: on Iris 1 / Iris 2 a Spirit Magus in an active skill slot also takes "+N Active Skill Level" lines
 * (and "+N <tag> Active Skill Level" variants matching its tags), on top of the level lines it already takes (Summon, Spirit
 * Magus, Persistent, All Skills, Passive …). A Magus in an Aura slot does not; other heroes have no active-slot Magus.
 */
export function magusTakesActiveSkillLevels(setup, heroId) {
  return heroCanPlaceMagusInActiveSlot(heroId) && isPassiveInActiveSlot(setup) && !isFocusSkill(setup);
}
/** The same reading for a Focus in an active slot (open question focus-active-slot-levels: its stone holds the Passive tag, as a Magus's). */
export const focusTakesActiveSkillLevels = (setup, focusSource) => Boolean(focusSource) && isPassiveInActiveSlot(setup) && isFocusSkill(setup);
/** The flag the planner puts on a setup for those lines: { activeSlotMagus: true } | { activeSlotFocus: true } | {}. */
export const activeSlotLevelFlag = (setup, heroId, focusSource = null) => (magusTakesActiveSkillLevels(setup, heroId) ? { activeSlotMagus: true } : focusTakesActiveSkillLevels(setup, focusSource) ? { activeSlotFocus: true } : {});
/** Whether a passive skill takes the Active Skill Level lines (its flag from activeSlotLevelFlag). */
export const passiveTakesActiveLevels = (skill) => skill?.activeSlotMagus === true || skill?.activeSlotFocus === true;
export const ACTIVE_SLOT_MAGUS_LEVEL_NOTE = "Spirit Magus in an active skill slot (Iris; user-confirmed 2026-10-19)";
export const ACTIVE_SLOT_FOCUS_LEVEL_NOTE = "Focus Skill in an active skill slot (read as a Spirit Magus there)";

/**
 * Leaves out an active-slot Magus the hero cannot field (not Iris 1 / 2: removed, as the stored board drops it on read and on a hero switch), and
 * marks as inactive a Focus without the permission (`focusSource` null) and the active-slot copy of a skill already in an Aura slot (or an
 * earlier active slot): `enabled: false` (no Energy, no reservation, no damage) with `slotInactive` holding the reason. The stored state is
 * never changed here.
 */
export function applyMagusActiveSlotRule(setups, heroId, focusSource = null) {
  const allowed = heroCanPlaceMagusInActiveSlot(heroId);
  const onAuraBoard = new Set(setups.filter((setup) => setup.enabled !== false && setupBoardTab(setup) === "auras").map((setup) => setup.name));
  const seen = new Set();
  return setups.filter((setup) => allowed || !isPassiveInActiveSlot(setup) || isFocusSkill(setup)).map((setup) => {
    if (!isPassiveInActiveSlot(setup) || setup.enabled === false) return setup;
    const focus = isFocusSkill(setup);
    const reason = focus && !focusSource ? FOCUS_NOT_ALLOWED_REASON : onAuraBoard.has(setup.name) || seen.has(setup.name) ? (focus ? FOCUS_DUPLICATE_REASON : MAGUS_DUPLICATE_REASON) : null;
    seen.add(setup.name);
    return reason ? { ...setup, enabled: false, slotInactive: reason } : setup;
  });
}
