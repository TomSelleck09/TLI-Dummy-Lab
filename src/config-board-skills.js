// "Skills on the board" (Config tab; user request 2026-12-20: "something in the Config to turn off and on all main skills and Auras").
// User decision 2026-12-21 ("I don't want it to mean not on the skill bar. I want it to mean not using"):
// - an active skill's switch is "Used by you": off writes the Skill use Never choice, combat.skillUse[setupKey] = { mode: "never", previous }
//   (`previous` the choice it had, restored when switched back on; none: Auto, the key removed). The skill stays equipped, so everything
//   that triggers it still does. The Main Skill's switch is the same state as Your choices → Main Skill: Never. A buff, curse or summon
//   skill nothing casts for you is then not cast (src/press-schedule.js notCastByYouKeys).
// - an Aura's switch is "Active": it writes skills.setupEnabled (an Aura is on while slotted; off, no buff and no seal). The board is pinned
//   into skills.boardSlots first, so a switched-off Aura keeps its slot and stays listed (pinBoardSlots).
// - a Focus Skill in an active slot (src/magus-active-slot.js) works by itself like an Aura, so its row there has the Aura's "Active" switch.
// - an active skill the first version of this section switched off by setupEnabled (2026-12-20) keeps its row while its key holds its slot,
//   marked unequipped; its switch equips it again.
// - a skill a hero trait puts in an active slot (Vendetta, Endless Vendetta, Youga's Trait Skills) has its row there, tagged Hero trait, with
//   the same "Used by you" switch under its own key trait:<skill> (user request 2026-12-23); the user's skill it replaces has none.
// Pure functions; src/configuration-panel.js draws the rows and src/app.js writes the state.
import { skillBoardRows } from "./skill-board-slots.js";
import { isFocusSkill, isPassiveInActiveSlot, setupBoardTab } from "./magus-active-slot.js";
import { setupTrigger, skillUseChoice } from "./press-schedule.js";

export const BOARD_TABS = Object.freeze({ skills: 5, auras: 4 });
const keyOf = (setup) => setup?.setupKey || setup?.instanceId || setup?.name || "";
// An item's Main Skill replacement and the user setups a grant replaces cannot be switched.
const switchable = (setup) => setup && setup.role !== "support" && !setup.itemGranted && !setup.traitReplaced && !setup.itemReplaced;
const isEquipped = (skills, key) => skills?.setupEnabled?.[key] !== false;
/** Whether the saved Skill use choice for a setup is Never (not used by you). */
export const usedByYou = (combat, key) => skillUseChoice(combat?.skillUse?.[key])?.mode !== "never";

/**
 * The board's slots per tab, each a setup or null: the setups the Skills tab shows (skillBoardRows), and a slot whose saved key names a
 * setup switched off by setupEnabled holds that setup. `traitGrants`: each hero-trait-granted skill over the slot it takes (the rows); without
 * it the user's own board (what pinBoardSlots saves).
 */
function boardSlotsWithOff(setups, skills, tab, { traitGrants = false } = {}) {
  const count = BOARD_TABS[tab];
  const shown = skillBoardRows(setups || [], skills?.boardSlots, tab, { traitGrants });
  const saved = Array.isArray(skills?.boardSlots?.[tab]) ? skills.boardSlots[tab] : [];
  const byKey = new Map((setups || []).filter((setup) => switchable(setup) && !setup.traitGranted).map((setup) => [keyOf(setup), setup]));
  const placed = new Set(shown.filter(Boolean).map(keyOf));
  return Array.from({ length: count }, (_, index) => {
    if (shown[index]) return shown[index];
    const key = saved[index];
    const setup = key ? byKey.get(key) : null;
    return setup && !isEquipped(skills, key) && !placed.has(key) && setupBoardTab(setup) === tab ? setup : null;
  });
}

/**
 * Rows for the Config section: { skills: [...], auras: [...] }, each in board order, a row { setupKey, name, on, main, setup, slot, kind }.
 * Active rows (kind "use"): `on` = used by you (no saved Never), `equipped` false for a setup switched off by setupEnabled (kind "equip"),
 * `castBy` what still casts it when it is not used by you. Aura rows and a Focus in an active slot (kind "active"): `on` = setupEnabled, `inactive`
 * why the board leaves it out. `main` the Main Skill:
 * planner.mainSkill, or with it unequipped the setup that holds Active slot 1. `trait` a skill a hero trait grants: under a Hold it reads `heldModel`
 * (the held skill) where its own model still counts, else `heldOff` as the others. An item-granted Main Skill is left out.
 */
export function boardSkillToggleRows(planner, skills, combat = {}) {
  const setups = planner?.activation?.setups || [];
  const mainKey = planner?.mainSkill?.setupKey ?? null;
  const held = planner?.hitRateFacts?.pressInputs?.held || null;
  const out = {};
  for (const tab of Object.keys(BOARD_TABS)) {
    out[tab] = boardSlotsWithOff(setups, skills, tab, { traitGrants: true }).flatMap((setup, slot) => {
      if (!switchable(setup)) return [];
      const key = keyOf(setup);
      const equipped = isEquipped(skills, key);
      if (tab === "auras") return [{ setupKey: key, name: setup.name, on: equipped, main: false, setup, slot, kind: "active" }];
      const main = mainKey ? key === mainKey : slot === 0;
      if (isPassiveInActiveSlot(setup) && isFocusSkill(setup)) return [{ setupKey: key, name: setup.name, on: equipped, main, setup, slot, kind: "active", ...(equipped && setup.slotInactive ? { inactive: setup.slotInactive } : {}) }];
      if (!equipped) return [{ setupKey: key, name: setup.name, on: false, main, setup, slot, kind: "equip", equipped: false }];
      const on = usedByYou(combat, key);
      // Under a Hold every other skill is not used by you either (the Hold rule); its own switch keeps its saved choice.
      const heldBy = on && held && held.key !== key ? held.name : null;
      // Vendetta's triggers stop with the Main Skill's presses under a Hold (planner.triggerSkills not modeled); Youga's keep their uptime.
      const stopped = (planner?.triggerSkills || []).some((item) => item?.setupKey === key && item.modeled === false);
      if (setup.traitGranted) return [{ setupKey: key, name: setup.name, on, main: false, trait: true, setup, slot, kind: "use", equipped: true, ...(heldBy ? { [stopped ? "heldOff" : "heldModel"]: heldBy } : {}), ...(on ? {} : { castBy: castByText(planner, setup, false) }) }];
      const heldOff = heldBy;
      return [{ setupKey: key, name: setup.name, on, main, setup, slot, kind: "use", equipped: true, ...(heldOff ? { heldOff } : {}), ...(on && !heldOff ? {} : { castBy: castByText(planner, setup, main) }) }];
    });
  }
  return out;
}

const round = (value) => Math.round(value * 10000) / 10000;
/** The skills whose own casts trigger the Main Skill `key` (Vendetta, Endless Vendetta: planner.triggerSkills), each { name, usesPerSecond }. */
export const mainTriggerSkills = (planner, key) => (planner?.triggerSkills || []).filter((item) => item?.modeled && item.main?.setupKey === key && item.rate?.triggersPerSecond > 0)
  .map((item) => ({ name: item.name, usesPerSecond: item.rate.triggersPerSecond * (item.erika?.usesPerCast || 1) }));
// What still casts a skill you do not use: the planner's reading for a buff, curse or summon skill (planner.notCastByYou castBy: a trigger
// support, Sage's Salt, a Main Skill trigger line), else its trigger support (setupTrigger), else for the Main Skill its triggered uses (as
// the Main Skill's Skill use row reads them, src/configuration-panel.js skillUseMainRow), else null.
function castByText(planner, setup, main) {
  const listed = (planner?.notCastByYou || []).find((item) => item.setupKey === setup.setupKey);
  if (listed?.castBy) return listed.castBy;
  const trigger = setupTrigger(setup);
  if (trigger) return trigger;
  if (!main) return null;
  const hit = (planner?.skillHits || []).find((item) => item?.modeled && item.setupKey === setup.setupKey);
  const triggered = Number(hit?.rate?.usesBySource?.triggered) || 0;
  // Vendetta's casts trigger it too (planner.triggerSkills, not among the hit's own uses).
  const by = mainTriggerSkills(planner, setup.setupKey).map((item) => item.name).join(", ");
  return [by, triggered > 0 ? `its triggers, ${round(triggered)} a second` : null].filter(Boolean).join("; ") || null;
}

/** The new saved Skill use choice for an active skill switched to `on` (used by you) from `saved` (the raw saved value): null = Auto. */
export function useSwitchChoice(saved, on) {
  const plain = saved && typeof saved === "object" ? saved : null;
  if (on) return plain?.mode === "never" ? (plain.previous && typeof plain.previous === "object" ? plain.previous : null) : plain;
  if (plain?.mode === "never") return plain;
  return plain ? { mode: "never", previous: plain } : { mode: "never" };
}

/** combat.skillUse after switching the active skills `keys` to `on`: an empty map is left out (null). */
export function setSkillsUsed(skillUse, keys, on) {
  const next = { ...(skillUse && typeof skillUse === "object" ? skillUse : {}) };
  for (const key of keys || []) {
    if (!key) continue;
    const choice = useSwitchChoice(next[key], on);
    if (choice) next[key] = choice; else delete next[key];
  }
  return Object.keys(next).length ? next : null;
}

/**
 * The board pinned into boardSlots: each tab's slots as the keys the board holds now (unequipped setups keep their saved slot). With nothing
 * switched off this is the same board the Skills tab shows, so no figure moves.
 */
export function pinBoardSlots(setups, skills) {
  const next = { ...(skills?.boardSlots || {}) };
  for (const tab of Object.keys(BOARD_TABS)) next[tab] = boardSlotsWithOff(setups, skills, tab).map((setup) => (setup ? keyOf(setup) : ""));
  return next;
}

/** The skills state after equipping (`on`) or unequipping `keys`: { boardSlots, setupEnabled } (the board pinned first). For the Auras. */
export function setBoardSkillsEnabled(setups, skills, keys, on) {
  const boardSlots = pinBoardSlots(setups, skills);
  const setupEnabled = { ...(skills?.setupEnabled || {}) };
  for (const key of keys || []) if (key) setupEnabled[key] = Boolean(on);
  return { boardSlots, setupEnabled };
}

/** The keys "All on" / "All off" switch in one group: every row, but "All off" leaves the Main Skill on. */
export function groupToggleKeys(rows, on) {
  return (rows || []).filter((row) => on || !row.main).map((row) => row.setupKey);
}
