// Other active skills pressed on the dummy (Config switch "Cast other active skills on the dummy", condition castOtherSkills, default
// on; 2026-11-05, orchestrator design from the user's request: "the other active skills you press take casting time away from your Main
// Skill, as in game"). Provisional: open question press-rotation (the press rules are inferred per skill type, not read from the game).
//
// Every enabled, active skill on the skill bar other than the Main Skill is classified once, from the first planner pass's models:
//   - triggered (an Activation Medium, Preparation, Clockwork Core, a Tangle, a hit model's own trigger): never takes your time;
//   - held (one press before the fight keeps it: a buff with no timer such as Mana Boil, a summon whose Minions stay out): no recurring
//     time (a curse with Terrain of Malice is pressed when its area ends since 2026-12-07, src/terrain-curse.js);
//   - pressed: a Demolisher-Charge proc skill once per Charge (2026-11-05 rule); a curse when it lapses, every max(cooldown, 5 s × its
//     duration lines: the curses' Split duration, research/buff-skills-chunk9-2026-11-01.md); a buff skill (Empower, Warcry, Aim, Elixir)
//     when its buff would lapse, every max(cooldown, buff duration); a damage skill with a cooldown on its cooldown; a Mobility skill
//     (a Mobility attack included: user decision 2026-11-08, it is cast for its buff timing, not nonstop) when a buff it feeds needs
//     renewing (mobilityWindows: "for N s after using Mobility Skills", Periodic Burst's period, a Blessing or Pure Heart gained on its
//     use, an item's Mobility trigger interval, an Empower's own buff), as rarely as keeps every one of them renewed (mobilityPressInterval);
//     a Mobility skill that feeds no window keeps the other rules; a recast DoT area (a non-Main Terra) at its recast; any other skill
//     with a cooldown on it. With the switch on (`damageWindows`, user decision 2026-11-23: "only use mobility skills in the damage numbers
//     enough to keep up damage mobility buffs and mobility related damage affixes") a Mobility skill counts only the windows whose buff or
//     line moves a dummy damage figure (`moves`, judged by src/planner.js from the planner's own readers; mobilityWindowMovesDamage), is
//     pressed as rarely as keeps those (a Demolisher proc and a cooldown-bound Mobility attack too), and with none is not pressed at all:
//     no press time, its own hits and damage over time deal nothing (`notPressed`; pressRotation gives its hits a share of 0);
//   - split: a skill whose only role is damage, with no cooldown, keeps the planner's own rate beside the Main Skill and takes none of
//     its time (unchanged; it would otherwise eat all of it);
//     (a Sentry you cast yourself, with a "if Sentry Skill has been cast recently" line, is cast again before that line's 4 s end: recastForSentryCast);
//   - its own model: a skill whose model already takes the Main Skill time it costs (Vendetta, Endless Vendetta);
//   - not needed: a skill nothing on the dummy needs (a Mobility skill no line reads, a restoring Elixir, a buff skill whose buff is
//     inactive or read by nothing: the skill badge's rule, src/skill-coverage.js idleBuffReason; an inactive damage source): never pressed.
// An instant skill (src/instant-skills.js: no attacking or casting action, by its Split) costs no press time (2026-12-27).
// A press costs the skill's use time (a hit model's effective use time, whether the hit deals damage or not; else the Split header's, Cast Speed-scaled when its speed type
// is Cast Speed; the hit model's is the client's form, src/skill-hit-model.js clientUseTimeRatio, so a leap's header fixed time is not a press
// floor). The Main Skill keeps 1 − Σ press time ÷ interval of its action time: a cast or
// channel Main Skill (a beam, a channeled DoT) loses it, a cooldown- or Terra-bound one keeps its rate while its casts fit, and one you
// do not cast (Clockwork Core-, Tangle-, Wind Rhythm-, Activation Medium- or item-triggered) loses nothing (src/planner.js pressInputs.main).
import { activationMediumUsesSkill } from "./activation-medium-use.js";
import { buffTiming } from "./empower-buffs.js";
import { TERRAIN_AREA_SECONDS, TERRAIN_COOLDOWN_SECONDS, terrainDurationFactor, terrainDurationLines } from "./terrain-curse.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";
import { isFocusSkill, setupBoardTab } from "./magus-active-slot.js";
import { BASE_BLESSING_SECONDS, longestRefreshGap } from "./blessing-layers.js";
import { classifyHitLine } from "./skill-hit-lines.js";
import { skillTagsWithSupportChanges } from "./support-compatibility.js";
import { TICKS_PER_SECOND, wholeFramesAtOrAfter } from "./tick-frames.js";
import { shortJumpAction } from "./jump-distance.js";
import { storedElixirText } from "./stored-elixirs.js";
import { isInstantSetup } from "./instant-skills.js";
import { heldActionRowsSs14 } from "./data/skills/held-action-rows-ss14.generated.js";

export const PRESS_SWITCH = "castOtherSkills";
export const PRESS_SWITCH_LABEL = "Cast other active skills on the dummy";
export const PRESS_SWITCH_HELP = "Other active skills on your skill bar are pressed during the fight and take casting time from your Main Skill. Off: their effects count without costing any time.";

// A Split header's fixed time (`onceFixedTime`; Groundshaker with Wrathful Vault, Splits 189074 / 895434: 0.406 s) is not a press time: the
// SS14 client (CAtkSpeedUtils.cpp 0x141f50e60, SkillTimer 0x1423dc810; REA 2026-11-29) uses it only to rescale the montage, and the use time
// is the client's attack time (src/skill-hit-model.js clientUseTimeRatio). Inferred: the player acts again when that timeline ends (open
// question press-rotation-leap-time). The old max(use time, 0.406 s) press rule is gone.
// The curses' base duration: 5 s by their Splits (chunk 9).
export const CURSE_SECONDS = 5;
const RECENTLY_SECONDS = 4;
const round = (value) => Math.round(value * 10000) / 10000;
const enabledSupports = (setup) => (setup?.supports || []).filter((support) => support.enabled !== false);
const hasTag = (setup, tag) => (setup?.tags || []).includes(tag);

// Activation Mediums that act on your own uses of the supported skill and trigger nothing: Lock On ("Locks On enemies within N m when you use the
// supported skill"), Resonance Activation ("Activates Resonance when you use the supported skill"), Critical Strike ("sends N Instructions" on
// the supported skill's crits) and Channel (an Instruction per K channeled stacks). src/activation-medium-events.js counts the player's uses (and
// their crits, their channel steps) of these skills as the Lock On / Resonance / Instruction events, so they are still pressed (badge movement
// probe 2026-11-15: Bull's Rage with Activation Medium: Lock On was read as triggered and freed its press time; 8 T Ghost Blade audit G7,
// 2026-12-21: Corrosive Throw with Activation Medium: Critical Strike took none of your time while its hit kept 5.19 presses a second).
const USE_SOURCE_MEDIUMS = new Set(["Activation Medium: Lock On", "Activation Medium: Resonance Activation", "Activation Medium: Critical Strike", "Activation Medium: Channel"]);

// The support or source that triggers the setup, or null.
function triggerOf(setup, hit, tangleKeys) {
  // (An Activation Medium whose event cannot happen here triggers nothing: `idleTrigger`, src/mobility-presses.js.)
  const support = enabledSupports(setup).find((item) => (/^Activation Medium:/.test(item.name) && !item.idleTrigger && !USE_SOURCE_MEDIUMS.has(item.name)) || item.name === "Preparation" || item.name === "Clockwork Core");
  if (support) return support.name;
  if (hit?.rate?.trigger) return hit.rate.trigger.source || "its trigger";
  if (tangleKeys.has(setup.setupKey)) return "a Tangle";
  return null;
}

// The press kind a triggered setup would have without its trigger (the support switched off, or no Tangle on it), or null when another trigger
// still holds it.
function untriggeredKind(inputs, setup, trigger) {
  const plain = { ...setup, supports: (setup.supports || []).map((support) => (support.name === trigger ? { ...support, enabled: false } : support)) };
  const tangleKeys = new Set([...(inputs.tangleKeys || [])].filter((key) => !(trigger === "a Tangle" || /Tangle/.test(trigger)) || key !== setup.setupKey));
  const skillHits = (inputs.skillHits || []).map((hit) => (hit?.setupKey === setup.setupKey && hit.rate?.trigger ? { ...hit, rate: { ...hit.rate, trigger: null } } : hit));
  const kind = collectPressInputs({ ...inputs, setups: [plain], skillHits, tangleKeys }).skills.find((item) => item.key === setup.setupKey)?.kind;
  return kind && kind !== "triggered" ? kind : null;
}

/** The support or Tangle that triggers a setup, read before its hit model runs (no hit-model trigger), or null. */
// A buff with no timer (Mana Boil) stays up from its first press. Its Effect can count its casts (Well-Fought Battle, one stack a cast): then as many presses
// build it, and the text says so, as the buff's own figure holds those stacks.
function heldBuffText(empower) {
  const casts = Math.max(1, ...(empower?.sources || []).filter((item) => /every time it is cast/i.test(String(item.text))).map((item) => Number(String(item.reading).match(/^(\d+) stacks?\b/)?.[1]) || 1));
  return casts > 1 ? `its buff has no timer: the first press puts it up, ${casts} presses bring its Effect to ${casts} stacks, and it stays` : "its buff has no timer: one press holds it";
}

export function setupTrigger(setup, tangleKeys = new Set()) { return triggerOf(setup, null, tangleKeys); }
/**
 * The support or Tangle that makes the setup's uses triggered uses (trigger 1000060, not 1000074), or null. An Activation Medium worded
 * "Automatically (and continuously) cast / use(s) the supported skill" (src/activation-medium-use.js: Motionless, Still Attack, Root Attack)
 * uses the skill: its casts are your own uses (1000074), so it is no trigger here, though the rotation takes no press time for it.
 */
export function useTrigger(setup, tangleKeys = new Set()) {
  const trigger = triggerOf(setup, null, tangleKeys);
  return trigger && activationMediumUsesSkill(trigger) ? null : trigger;
}

// Config → "Skill use" (user decision 2026-11-29: "skills you use yourself, so nothing automated"): per skill the user can replace the
// rotation's press cadence with "every N s" or "never". State combat.skillUse[setupKey] = { mode: "never" } | { mode: "every", seconds: N },
// absent = Auto (the rotation's own cadence). A row is a skill the press rotation decides: an enabled skill-board setup you press yourself
// (not the Main Skill, not triggered by an Activation Medium, Preparation, Clockwork Core, a Tangle or a hit model's own trigger, not a hero
// trait's Trait Skill, not an item-triggered copy), not an Aura, a summon, a Minion skill or a passive, and not a buff skill whose uptime its
// own model sets (Curse, Elixir, Aim and the other Empowers, Warcry, Defensive: their models do not read the press cadence yet, so a row there
// would move only the press time). A Mobility skill always qualifies; another skill only with a modeled hit or damage over time, which follows
// the cadence.
// Hold (user decision 2026-12-20, "build both settings"; research/groundshaker-leap-rate-2026-12-20.md): { mode: "hold", previous? } holds the
// key down: the skill is pressed back to back at the client's held-key rate (heldPressInterval: with a once segment and no loop, fire + ceil(30 ×
// once) + ceil(30 × tails) frames, research/held-jump-rule-2026-12-20.md; else ceil(30 × A) ÷ 30 s; A its own final use time), bounded by its
// effective cooldown. Holding a key takes all your time: no other skill is pressed by hand (the Main Skill's
// manual presses and every other row are off, their saved choices kept), triggered uses stay. At most one Hold (the first in the saved order;
// a later one reads its `previous` choice). `previous` is the choice the row had before Hold, which it returns to when Hold moves elsewhere.
// The Main Skill's own row takes only Auto / Never: Never (combat.skillUse[mainKey] = { mode: "never" }) gives it no manual presses; its
// triggered uses keep their own rules.
export const SKILL_USE_MIN_SECONDS = 0.1, SKILL_USE_MAX_SECONDS = 600;
const SKILL_USE_EXCLUDED_TAGS = ["Aura", "Passive", "Summon", "Spirit Magus", "Synthetic Troop", "Minion", "Curse", "Elixir", "Empower", "Warcry", "Defensive"];
const plainChoice = (saved) => {
  if (!saved || typeof saved !== "object") return null;
  if (saved.mode === "never") return { mode: "never" };
  if (saved.mode === "every") {
    const seconds = Number(saved.seconds);
    if (!Number.isFinite(seconds)) return null;
    return { mode: "every", seconds: Math.min(SKILL_USE_MAX_SECONDS, Math.max(SKILL_USE_MIN_SECONDS, seconds)) };
  }
  return null;
};
/** The saved choice for one setup, normalised (seconds clamped to 0.1–600 s), or null for Auto. Hold carries its `previous` choice (or null). */
export function skillUseChoice(saved) {
  if (saved && typeof saved === "object" && saved.mode === "hold") return { mode: "hold", previous: plainChoice(saved.previous) };
  return plainChoice(saved);
}
/**
 * The action record a held skill repeats on: its own Split's, or the Split a support selects (by support name), from
 * src/data/skills/held-action-rows-ss14.generated.js (scripts/build-held-action-rows.mjs). Null when the Split's action has no once segment
 * or has a loop (no __auto_once Wait), and for a skill the file does not hold. `supportNames` the setup's enabled supports.
 */
export function heldActionFor(name, supportNames = []) {
  const entry = heldActionRowsSs14[name];
  if (!entry) return null;
  // The first support whose selected Split has a held action (as splitSpeedShape's find(Boolean)): with Frequent Quake beside it, Wrathful Vault
  // picks Split 895434, whose rows equal 189074's (the builder checks it), so the pair is still the leap. Else a support that selects a Split
  // with none switches the rule off; else the skill's own.
  const matched = supportNames.filter((support) => entry.variants && Object.prototype.hasOwnProperty.call(entry.variants, support)).map((support) => entry.variants[support]);
  const action = matched.find(Boolean);
  if (action) return action;
  return matched.length ? null : shortJumpAction(name, entry.action ?? null);
}
/** The held action of a setup (heldActionFor on its name and enabled supports). */
export const heldActionOfSetup = (setup) => setup ? heldActionFor(setup.name, (setup.supports || []).filter((support) => support?.enabled !== false).map((support) => support.name)) : null;
/**
 * Frames of one held use of a skill whose action has a once segment and no loop (research/held-jump-rule-2026-12-20.md §1 and §8; SS14 client:
 * the SkillTimer 0x1423fb4b0 and the __auto_once Wait 0x141d0e920): fire + ceil(30 × O) + ceil(30 × (T1 + T2)), fire = max(1, ceil(30 × P − the
 * back swing's carried leftover)). O, T1, T2, P are the row's once, tails and precast × r, r = T ÷ (precast + tail1 + tail2 + onceFixedTime when
 * bOnceDelay). The Wait ignores its first tick and drops its overshoot; tail1 starts on a frame boundary; the fire frame is spent on the cast.
 * `T` the skill's attack time (read as its final client use time: reading 1 of the note's §4, inferred). Null without such an action.
 */
export function heldActionFrames(T, action) {
  if (!action || !(action.once > 0) || action.loop > 0 || action.precast0 > 0 || !(T > 0)) return null;
  const base = action.precast + action.tail1 + action.tail2 + (action.onceDelay ? action.onceFixedTime : 0);
  if (!(base > 0)) return null;
  const r = T / base, precast = action.precast * r, once = action.once * r, tails = (action.tail1 + action.tail2) * r;
  const ceil = (x) => Math.ceil(x - 1e-9);
  const tailFrames = ceil(TICKS_PER_SECOND * tails);
  const carried = Math.min(tailFrames - TICKS_PER_SECOND * tails, 1);
  const fireFrames = Math.max(1, ceil(TICKS_PER_SECOND * precast - carried));
  const onceFrames = ceil(TICKS_PER_SECOND * once);
  return { frames: fireFrames + onceFrames + tailFrames, fireFrames, onceFrames, tailFrames };
}
/**
 * The held-key interval: the one place its rule lives. `useTimeSeconds` the held skill's own final use time (A, read as its attack time T),
 * `action` its held action record (heldActionFor), `cooldownSeconds` its effective cooldown; `hit` unused. Rule (research/held-jump-rule-2026-12-20.md,
 * derived from the client's timers and tested against the user's 60 fps recordings of Groundshaker + Wrathful Vault: 7 → 6 ticks a jump at
 * 6.881–6.924/s, 6 → 5 at 7.135–7.176/s, 5 → 4 at 10.702–10.755/s; open question held-key-interval): with a once segment and no loop,
 * heldActionFrames; otherwise (no once segment: the fire goes straight to the back swing and the leftover carries, so about continuous,
 * inferred) ceil(30 × A) whole frames (src/tick-frames.js wholeFramesAtOrAfter: 30 × 0.1 is 3, not 3.0000000000000004). At least one frame,
 * bounded by the cooldown.
 * @returns {{ frames: number, heldSeconds: number, intervalSeconds: number, bound: "frames"|"cooldown", rule: string, segments?: object }}
 */
export function heldPressInterval(useTimeSeconds, { hit = null, cooldownSeconds = 0, action = null } = {}) {
  void hit;
  const useTime = Math.max(0, Number(useTimeSeconds) || 0);
  const segments = heldActionFrames(useTime, action);
  const frames = Math.max(1, segments ? segments.frames : wholeFramesAtOrAfter(useTime));
  const held = frames / TICKS_PER_SECOND, cooldown = Math.max(0, Number(cooldownSeconds) || 0);
  const rule = segments ? `${segments.fireFrames} + ceil(30 × once) ${segments.onceFrames} + ceil(30 × tails) ${segments.tailFrames}, Split ${action.splitId}` : "ceil(30 × A)";
  return { frames, heldSeconds: held, intervalSeconds: Math.max(held, cooldown), bound: cooldown > held + 1e-12 ? "cooldown" : "frames", rule, ...(segments ? { segments } : {}) };
}
/** The held interval at a use time, cooldown and action (heldPressInterval). */
export const heldIntervalSeconds = (useSeconds, cooldownSeconds = 0, action = null) => heldPressInterval(useSeconds, { cooldownSeconds, action });
/** Whether a setup can take a Skill use choice, from the setup alone (the hit pass's trigger is checked by the entry). */
export function skillUseSetupEligible(setup, { mainKey = null, tangleKeys = new Set() } = {}) {
  if (!setup || setup.enabled === false || setup.role === "support" || setup.role === "aura" || setupBoardTab(setup) !== "skills") return false;
  const key = String(setup.setupKey || "");
  if (!key || setup.setupKey === mainKey || key.startsWith("trait:") || key.startsWith("item-trigger") || setup.itemGranted) return false;
  if (setup.name === "Aim" || SKILL_USE_EXCLUDED_TAGS.some((tag) => hasTag(setup, tag))) return false;
  return !triggerOf(setup, null, tangleKeys);
}
/** Whether a press-rotation entry gets a Skill use row: its setup qualifies, the rotation decides it, and a non-Mobility skill deals damage. */
export function skillUseEntryEligible(setup, entry, { mainKey = null, hasDamage = false } = {}) {
  if (!entry || !skillUseSetupEligible(setup, { mainKey })) return false;
  if (entry.userSet) return entry.userSet === "never" || hasTag(setup, "Mobility") || hasDamage;
  if (entry.kind === "triggered" || entry.kind === "held") return false;
  if (hasTag(setup, "Mobility")) return true;
  return hasDamage && (entry.kind === "pressed" || entry.kind === "split");
}
/**
 * The user's Skill use choices that apply to this build (planner side): `byKey` setupKey → choice, `never` / `every` the keys, `names`.
 * Choices for a setup that no longer qualifies (it became the Main Skill, gained a trigger, left the board) are ignored, not removed.
 * `hold` { key, name, intervalSeconds? }: the held skill (in `byKey` and `every`, at `holdSecondsFor(setup)` or one frame / its cooldown until
 * the press classification sets it); every other qualifying setup is in `never` and `heldOff` (not pressed while you hold, its saved choice
 * kept). `mainNever` { key, name }: the Main Skill set to Never (not in `byKey`: its triggered uses stay; the rotation sets its manual share 0).
 */
export function resolveSkillUse(saved, setups = [], { mainKey = null, tangleKeys = new Set(), cooldownFor = () => 0, holdSecondsFor = null } = {}) {
  const byKey = new Map(), never = new Set(), every = new Map(), heldOff = new Set();
  let hold = null, mainNever = null;
  const entries = Object.entries(saved && typeof saved === "object" ? saved : {});
  for (const [key, raw] of entries) {
    if (key !== mainKey || !mainKey) continue;
    const setup = setups.find((item) => item?.setupKey === key);
    // (Never means no presses of yours; a Focus in slot 1 has none to take away.)
    if (setup && !isFocusSkill(setup) && skillUseChoice(raw)?.mode === "never") mainNever = { key, name: setup.name };
  }
  for (const [key, raw] of entries) {
    let choice = skillUseChoice(raw);
    const setup = choice && setups.find((item) => item?.setupKey === key);
    if (!setup || !skillUseSetupEligible(setup, { mainKey, tangleKeys })) continue;
    // One Hold at a time: a later saved Hold reads the choice it had before (its `previous`, else Auto).
    if (choice.mode === "hold" && hold) choice = choice.previous;
    if (!choice) continue;
    const flags = { name: setup.name, mobility: hasTag(setup, "Mobility"), attackMobility: hasTag(setup, "Mobility") && hasTag(setup, "Attack") };
    if (choice.mode === "hold") {
      const cooldown = Number(cooldownFor(setup)) || 0;
      const estimate = Number(holdSecondsFor?.(setup)) || Math.max(1 / TICKS_PER_SECOND, cooldown);
      hold = { key, name: setup.name };
      byKey.set(key, { mode: "hold", ...flags });
      every.set(key, Math.max(estimate, cooldown));
      continue;
    }
    byKey.set(key, { ...choice, ...flags });
    if (choice.mode === "never") never.add(key); else every.set(key, Math.max(choice.seconds, Number(cooldownFor(setup)) || 0));
  }
  if (hold) {
    // Holding a key takes all your time: every other skill you would press is off, whatever its own choice (kept in the saved state).
    for (const setup of setups) {
      if (!setup || setup.setupKey === hold.key || !skillUseSetupEligible(setup, { mainKey, tangleKeys })) continue;
      every.delete(setup.setupKey); never.add(setup.setupKey); heldOff.add(setup.setupKey);
      byKey.set(setup.setupKey, { mode: "never", heldOff: hold.name, name: setup.name, mobility: hasTag(setup, "Mobility"), attackMobility: hasTag(setup, "Mobility") && hasTag(setup, "Attack") });
    }
  }
  return { byKey, never, every, heldOff, hold, mainNever, mainKey, any: byKey.size > 0 };
}
// "Not used by you" (Config → Skills on the board, user decision 2026-12-21: "I want it to mean not using"): a Never saved on an active-slot
// buff, curse or summon skill (Aim, Curse, Empower, Warcry, Elixir, Defensive, a Summon or other Minion skill), which takes no Skill use row
// (skillUseSetupEligible) because its own model sets its uptime. What still casts it is its trigger (`castBy`):
// - a support that casts it (an Activation Medium, Preparation, Clockwork Core: setupTrigger) or a Tangle;
// - Sage's Pungent Stimulant Salt (src/sage-traits.js saltPreparedTags: it prepares an installed Empower or Curse Skill of Active slots 1–5);
// - for the Main Skill, a line that triggers it ("Triggers the Main Skill / Main Active Skill / Main Summon Skill …": Fuel War with War, the
//   item and kismet Main Skill triggers; a Main Summon Skill line only a Summon).
// With none it is not cast at all (castBy null): the planner takes it off the active skills its models read (activeNames, as Tyrant's "Unable
// to use Empower Skills" does): no buff, curse, Minions or press time from it. It stays equipped (Energy, its slot, the "for each … equipped"
// lines). With a trigger the whole skill stays (its models cast it on their own schedule; Aim alone reads its prepared casts apart:
// src/aim-model.js castByYou). Item-cast copies ("Triggers Lv. N …") are their own setups and are untouched. Returns setupKey → { name, castBy }.
const NOT_CAST_TYPES = ["Summon", "Spirit Magus", "Synthetic Troop", "Minion", "Curse", "Elixir", "Empower", "Warcry", "Defensive"];
const RESONANCE = "Activation Medium: Resonance";
const MAIN_TRIGGER_LINE = /^Triggers the Main (?:(Active|Summon) )?Skill\b/i;
/** The lines that trigger the Main Skill (`kind`: Active, Summon or any), as { kind, source }. */
export function mainSkillTriggerLines(modifierTexts = []) {
  return modifierTexts.flatMap((line) => {
    if (!line || line.origin === "derived") return [];
    const match = String(line.text ?? "").trim().match(MAIN_TRIGGER_LINE);
    return match ? [{ kind: match[1] ? match[1][0].toUpperCase() + match[1].slice(1).toLowerCase() : "Any", source: line.source || "a line" }] : [];
  });
}
// Hold (2026-12-21, the Hold rule: holding a key takes all your time): every other such skill on the board is not used by you either, by the
// same rule (`heldOff` the held skill's name), the Main Skill included; saved Nevers come first, in their saved order.
// A skill a hero trait puts on the board (Vendetta, Youga's Stasis Vault / Supreme Descent / Selves of All Realms; key "trait:…") takes a saved
// Never too, whatever its tags (user request 2026-12-23): not cast, so nothing its casts give exists. Under a Hold it keeps its own model.
export function notCastByYouKeys(saved, setups = [], { tangleKeys = new Set(), mainKey = null, mainTriggers = [], saltTags = [] } = {}) {
  const out = new Map();
  if (!saved || typeof saved !== "object") return out;
  const hold = resolveSkillUse(saved, setups, { mainKey, tangleKeys }).hold;
  const candidates = [...Object.entries(saved).filter(([, raw]) => skillUseChoice(raw)?.mode === "never").map(([key]) => [key, null]),
    ...(hold ? setups.filter((setup) => setup?.setupKey && setup.setupKey !== hold.key && skillUseChoice(saved[setup.setupKey])?.mode !== "never").map((setup) => [setup.setupKey, hold.name]) : [])];
  // Resonance comes from the uses of the skills that carry Resonance Activation: with every one of them set to Never (and nothing casting it),
  // a skill Resonance triggers is not cast either.
  const resonators = setups.filter((setup) => setup?.enabled !== false && setup?.role !== "support" && enabledSupports(setup).some((support) => support.name === `${RESONANCE} Activation`));
  const resonanceOff = resonators.length > 0 && resonators.every((setup) => skillUseChoice(saved[setup.setupKey])?.mode === "never" && !triggerOf(setup, null, tangleKeys));
  for (const [key, heldOff] of candidates) {
    const setup = setups.find((item) => item?.setupKey === key);
    if (!setup || setup.enabled === false || setup.role === "support" || setupBoardTab(setup) !== "skills") continue;
    if (String(key).startsWith("item-trigger") || setup.itemGranted) continue;
    if (setup.traitGranted ? heldOff : String(key).startsWith("trait:") || (setup.name !== "Aim" && !NOT_CAST_TYPES.some((tag) => hasTag(setup, tag)))) continue;
    const salt = saltTags.find((tag) => hasTag(setup, tag)) ? "Pungent Stimulant Salt (prepared casts)" : null;
    const main = key === mainKey ? mainTriggers.find((item) => item.kind !== "Summon" || hasTag(setup, "Summon")) : null;
    const trigger = triggerOf(setup, null, tangleKeys);
    out.set(key, { name: setup.name, castBy: (trigger === RESONANCE && resonanceOff ? null : trigger) || salt || (main ? main.source : null), ...(heldOff ? { heldOff } : {}) });
  }
  return out;
}
/** Text for one choice, for the recount assumptions and the reasons. */
export function skillUseText(name, choice) {
  if (choice.heldOff) return `${name}: not pressed: you hold ${choice.heldOff} (Config tab, Skill use; its own choice is kept): its own hits and damage over time deal nothing, and the windows only it renews are off`;
  if (choice.mode === "hold") return `${name}: held on the Config tab (Skill use): pressed back to back at the held-key rate`;
  return choice.mode === "never" ? `${name}: set to Never on the Config tab (Skill use): not pressed, its own hits and damage over time deal nothing, and the windows only it renews are off`
    : `${name}: set to every ${round(choice.seconds)} s on the Config tab (Skill use)`;
}

/**
 * The buff windows a Mobility skill that is not the Main Skill feeds (user decision 2026-11-08: it is pressed when a buff it feeds needs
 * renewing, not nonstop). Each window { kind, source, seconds, label } is the longest gap between two presses that keeps that buff renewed:
 *   - "line": an "after / when using Mobility Skills" line (mobilityNeeds: its N s, "recently" 4 s);
 *   - "blessing": a Blessing gained when using Mobility Skills (mobilityNeeds): a use renews every stack held, so its duration, less the frame
 *     that would be too late (blessingUseWindow);
 *   - "periodic": Periodic Burst on this skill (src/periodic-burst.js): a stack every max(6 s, cooldown), its period;
 *   - "pureHeart": Pure Heart on an Attack Mobility skill (src/pure-heart.js holdIntervalSeconds): duration × stacks per use ÷ max stacks;
 *   - "itemTrigger": an item's active "Triggers … when using a Mobility Skill. Interval: N s": N s;
 *   - "arena": Legendary Soldier Spectacles' Arena (src/soldier-arena.js, from `needs`): the longest press gap that keeps Renown at its cap;
 *   - "blessing" from `setupNeeds` (the damage-window rule): a Blessing held at max by an event gain, every gain a skill use this skill's
 *     press raises (by the gain line's trigger row: Kismet: Pale Fox's Focus "when using a Non-Main Skill"), as above, none when the other
 *     skills' uses renew it already;
 *   - "counter": a line counting Mobility uses ("for every Mobility Skill cast recently … Stacks up to N", mobilityNeeds with `counters`):
 *     each use a stack on its own "recently" 4 s, so a use every 4 s ÷ N holds the max.
 * collectPressInputs adds an Empower's own buff (kind "buff").
 */
export function mobilityWindows(setup, inputs = {}) { return mobilityWindowSplit(setup, inputs).windows; }

/**
 * mobilityWindows with each window judged by `moves(window, setup)` (user decision 2026-11-23: a window counts only if what it keeps up moves
 * a dummy damage figure): null keeps it, a reason string drops it. Without `moves` every window counts (the 2026-11-08 rule).
 * @returns {{ windows: object[], dropped: object[] }} dropped windows carry `reason`
 */
export function mobilityWindowSplit(setup, { periodicBurst = [], needs = [], pureHeart = null, itemTriggers = [], moves = null, setupNeeds = null } = {}) {
  if (!hasTag(setup, "Mobility")) return { windows: [], dropped: [] };
  // `setupNeeds(setup)`: windows only some skills' presses feed (src/planner.js: a Blessing gained on a skill use whose trigger row this
  // skill's use fits, Kismet: Pale Fox's "when using a Non-Main Skill"; user decision 2026-11-23).
  const windows = [...needs, ...(typeof setupNeeds === "function" ? setupNeeds(setup) || [] : [])].map((need) => ({ kind: need.kind || "line", source: need.source, seconds: need.seconds, label: need.label || `${need.source}: ${round(need.seconds)} s`, ...(need.bodies ? { bodies: need.bodies } : {}), ...(need.blessing ? { blessing: need.blessing, gainText: need.gainText } : {}) }));
  const periodic = periodicBurst.find((entry) => entry.setupKey === setup.setupKey && entry.active);
  if (periodic?.periodSeconds > 0) windows.push({ kind: "periodic", source: "Periodic Burst", seconds: periodic.periodSeconds, label: `Periodic Burst's stack every ${round(periodic.periodSeconds)} s` });
  if (pureHeart?.active && hasTag(setup, "Attack") && pureHeart.holdIntervalSeconds > 0) windows.push({ kind: "pureHeart", source: "Pure Heart (Azure Gunslinger)", seconds: pureHeart.holdIntervalSeconds, label: `Pure Heart held at ${pureHeart.maxStacks} stacks (${round(pureHeart.durationSeconds)} s each, ${round(pureHeart.stacksPerUse)} per use): ${round(pureHeart.holdIntervalSeconds)} s` });
  for (const trigger of itemTriggers) if (trigger.intervalSeconds > 0) windows.push({ kind: "itemTrigger", source: trigger.source, seconds: trigger.intervalSeconds, label: `${trigger.name} triggered on a Mobility use (${trigger.source}): ${round(trigger.intervalSeconds)} s`, ...(trigger.damage !== undefined ? { damage: trigger.damage, damageReason: trigger.damageReason } : {}) });
  const valid = windows.filter((window) => window.seconds > 0);
  if (typeof moves !== "function") return { windows: valid, dropped: [] };
  const kept = [], dropped = [];
  for (const window of valid) { const reason = moves(window, setup); if (reason) dropped.push({ ...window, reason }); else kept.push(window); }
  return { windows: kept, dropped };
}

const MOVEMENT_SPEED_BODY = /^[+-][\d.]+% (?:additional )?Movement Speed(?: for Nearby allies and you)?$/i;
const BLESSING_CAP_BODY = /^\+[\d.]+ to Max (Focus|Agility|Tenacity) Blessing Stacks$/i;
const cleanBody = (body) => String(body?.body ?? body ?? "").replace(/Attack Speed and Cast Speed/i, "Attack and Cast Speed").replace(/\s+%/g, "%").replace(/\s+/g, " ").trim();
const named = (list) => (list || []).filter(Boolean);

// Whether one body of a Mobility line or counter moves a dummy damage figure on this build with `setup`'s own damage left out (a window
// whose only reader is the Mobility skill itself is no reason to press it): null, or the reason it does not. It reuses the line resolver's
// readers (src/line-effects.js bodyReaders: the body of an "In calc" line has one; a Movement Speed body has none, its "No DPS effect" rule) and
// the planner's reader lists in `ctx`.
function bodyMovesDamage(body, setup, ctx) {
  const text = cleanBody(body);
  const self = setup?.setupKey;
  if (MOVEMENT_SPEED_BODY.test(text)) {
    const readers = named(ctx.movementReaders?.(self));
    return readers.length || !ctx.movementReaders ? null : "a Movement Speed body, and nothing on the build turns Movement Speed into damage";
  }
  const readers = body?.readers || [];
  if (!readers.length) return "its body has no damage reader";
  const cap = text.match(BLESSING_CAP_BODY);
  if (cap) return ctx.blessingMoves ? ctx.blessingMoves(cap[1], self) : null;
  const tags = [...(classifyHitLine(text)?.scope?.skillTags || [])];
  if (tags.length && Array.isArray(ctx.setups) && !ctx.setups.some((item) => item && item.setupKey !== self && item.enabled !== false && (!ctx.activeNames || ctx.activeNames.has(item.name)) && tags.every((tag) => skillTagsWithSupportChanges(item.tags || [], item).has(tag)))) return `no skill but ${setup.name} carries every tag it names (${tags.join(", ")})`;
  if (readers.every((reader) => reader === "minion")) return !ctx.minionReaders || named(ctx.minionReaders()).length ? null : "a Minion body, and no Minion is modeled";
  if (readers.every((reader) => reader === "speed")) return !ctx.speedReaders || named(ctx.speedReaders(self)).length ? null : `a speed body, and no damage but ${setup.name}'s own reads speed`;
  return !ctx.damageReaders || named(ctx.damageReaders(self)).length ? null : `no damage but ${setup.name}'s own reads it`;
}

/**
 * Whether a Mobility window keeps up something that moves a dummy damage figure (sustained, 5 s, 20 s or 60 s), with the Mobility skill's own
 * damage left out (user decision 2026-11-23): null when it does, else the reason it does not. `ctx` holds the planner's readers, each a
 * function of the Mobility skill's setup key returning the names of what reads that kind of effect on this build:
 *   damageReaders (its other player damage: the beam, the other skills' hits, skill damage over time, item- and trait-cast hits),
 *   speedReaders (Attack / Cast Speed: the same, Minions left out), attackReaders (Attack hits: Pure Heart's +5% additional Attack Damage),
 *   movementReaders (Movement Speed: the Mobility attacks' 75% share, Focus points per metre, Hunting Tempo, the ring's Barrier on Barrier
 *   Burst, Wind Stalker, Feline Figure and Wild Lightning, the per-Movement-Speed lines), minionReaders (modeled Minions),
 *   blessingMoves(name, key) (null or the reason that Blessing's held stacks move nothing: src/blessing-model.js lineStatus), and
 *   pureHeartDamage (Pure Heart's hit line reaches the dummy: Nearby). A missing reader counts (lean to "moves": a wrongly dropped window
 * would leave its buff held by the board for free).
 */
export function mobilityWindowMovesDamage(window, setup, ctx = {}) {
  const self = setup?.setupKey;
  switch (window.kind) {
    case "line":
    case "counter": {
      const bodies = window.bodies || [];
      if (!bodies.length) return null;
      const reasons = bodies.map((body) => bodyMovesDamage(body, setup, ctx));
      return reasons.some((reason) => !reason) ? null : `nothing on the dummy's damage reads it (${[...new Set(reasons)].join("; ")})`;
    }
    case "blessing": return ctx.blessingMoves ? ctx.blessingMoves(window.blessing, self, window.gainText) : null;
    case "periodic": return !ctx.speedReaders || named(ctx.speedReaders(self)).length ? null : `its +Attack and Cast Speed reaches no damage but ${setup.name}'s own`;
    case "pureHeart":
      if (ctx.pureHeartDamage === false) return "its Attack Damage does not reach the dummy (not Nearby)";
      return !ctx.attackReaders || named(ctx.attackReaders(self)).length ? null : `no Attack hit but ${setup.name}'s own takes its Attack Damage`;
    case "itemTrigger": return window.damage === false ? (window.damageReason || "the triggered skill deals and boosts no damage") : null;
    // Legendary Soldier Spectacles' Arena (src/soldier-arena.js): Renown's additional damage reaches all your damage (its crit lines Attack hits).
    case "arena": return !ctx.damageReaders || named(ctx.damageReaders(self)).length ? null : `no damage but ${setup.name}'s own takes Renown's bonuses`;
    default: return null;
  }
}

/**
 * The press interval of a Mobility skill from the windows it feeds (user decision 2026-11-08): the fewest presses that renew every window.
 * Without a Periodic Burst period it is max(cooldown, the shortest window). Periodic Burst gains its stack only on a press at least its period
 * after the last, so a gap that does not divide the period pushes the stack to a later press: every period then takes ceil(period ÷ the
 * shortest other window) presses, period ÷ that many apart (a press every 2.5 s gives the stack every 7.5 s; three presses per 6 s keep it on
 * 6 s and the 2.5 s window too). When the cooldown does not allow that, max(cooldown, the shortest window).
 * @returns {{ intervalSeconds: number, shortest: object, aligned: boolean, text: string }|null}
 */
export function mobilityPressInterval(windows = [], cooldownSeconds = 0) {
  const valid = windows.filter((window) => window.seconds > 0);
  if (!valid.length) return null;
  const cooldown = Math.max(0, Number(cooldownSeconds) || 0);
  const shortestOf = (list) => list.reduce((best, window) => (!best || window.seconds < best.seconds ? window : best), null);
  const shortest = shortestOf(valid);
  const period = shortestOf(valid.filter((window) => window.kind === "periodic"));
  const shortestOther = shortestOf(valid.filter((window) => window.kind !== "periodic"));
  let intervalSeconds = Math.max(cooldown, shortest.seconds), aligned = false;
  if (period && shortestOther && shortestOther.seconds < period.seconds) {
    const presses = Math.ceil(period.seconds / shortestOther.seconds - 1e-9);
    const even = period.seconds / presses;
    if (even + 1e-9 >= cooldown) { aligned = even + 1e-9 < shortestOther.seconds; intervalSeconds = even; }
  }
  const list = valid.map((window) => window.label).join("; ");
  const text = aligned
    ? `${round(period.seconds / intervalSeconds)} presses per ${round(period.seconds)} s keep Periodic Burst's stack on its period and the shortest window renewed: every ${round(intervalSeconds)} s (windows: ${list}${cooldown > 0 ? `; cooldown ${round(cooldown)} s` : ""})`
    : `every ${round(intervalSeconds)} s (${intervalSeconds > shortest.seconds + 1e-9 ? `its ${round(cooldown)} s cooldown is longer than the shortest window` : "the shortest window"}; windows: ${list})`;
  return { intervalSeconds, shortest, aligned, text };
}

// Which of Pure Heart's extra-stack chance and duration lines set a Mobility skill's press interval: without the line its window is shorter
// (`holdWithout`, src/pure-heart.js) and the skill would be pressed more often, so the line moves the presses' time. Read by the lines' badges.
function pureHeartPressLines(windows, cooldownSeconds, cadence, pureHeart) {
  if (!windows.some((window) => window.kind === "pureHeart")) return {};
  const kinds = Object.entries(pureHeart?.holdWithout || {}).filter(([, seconds]) => Math.abs(mobilityPressInterval(windows.map((window) => window.kind === "pureHeart" ? { ...window, seconds } : window), cooldownSeconds).intervalSeconds - cadence.intervalSeconds) > 1e-9).map(([kind]) => kind);
  return kinds.length ? { pureHeartLines: kinds } : {};
}

/** The Split header use time of a skill without a hit model, Cast Speed-scaled for a Cast Speed skill. */
function headerUseTime(name, castSpeedFactor) {
  const timing = skillTimingSs13[name];
  const useTime = Number(timing?.useTime);
  if (!(useTime > 0)) return { seconds: 1, note: "no Split header: 1 s" };
  // No hit model: the header's own time (no increased pool here for an extraSpeed term), floored at the client's 0.03 s (config_c 399).
  if (timing.speedType === "cast-speed") return { seconds: Math.max(0.03, useTime / Math.max(1e-9, castSpeedFactor || 1)), note: `${useTime} s ÷ Cast Speed ×${round(castSpeedFactor || 1)}` };
  return { seconds: useTime, note: `${useTime} s (${timing.speedType === "fixed" ? "fixed" : timing.speedType || "unscaled"})` };
}

/**
 * Classify the other active skills (end of the first pass; the second pass reads the result through hitRateFacts.pressInputs).
 * `damageWindows` (the planner sets it with the switch on): the 2026-11-23 Mobility rule above, with `moves(window, setup)` judging each
 * window (mobilityWindowMovesDamage); off, the 2026-11-08 rules unchanged.
 * @returns {{ skills: object[] }} each { key, name, kind: "pressed" | "triggered" | "held" | "split" | "notNeeded", intervalSeconds,
 *   pressSeconds, reason, demolisher, cadence, notPressed, windows, droppedWindows }
 */
export function collectPressInputs(inputs = {}) {
  const { triggerCasts = 0, setups = [], activeNames = new Set(), mainKey = null, skillHits = [], empowerEntries = [], aim = null, elixirSetups = [], periodicBurst = [], mobilityNeeds = [], pureHeart = null, mobilityItemTriggers = [], tangleKeys = new Set(), ownTimeKeys = new Set(), skillDots = [], inactiveReasons = new Map(), freeKeys = new Map(), idleBuff = () => null, modifierTexts = [], castSpeedFactor = 1, damageWindows = false, moves = null, mobilitySetupNeeds = null, skillUse = null, chargeGain = null, sentryRecast = null, main = null } = inputs;
  const skills = [];
  // The Mobility skills a line counting Mobility casts has pressed (a "counter" window), for sharePressCounters below.
  const counted = new Map();
  for (const setup of setups) {
    if (!setup || setup.enabled === false || !activeNames.has(setup.name) || setup.setupKey === mainKey || setup.role === "support" || setupBoardTab(setup) !== "skills") continue;
    // A Focus in an active slot strikes by itself (its Focus Pts), as in an Aura slot: nothing to press.
    if (String(setup.setupKey || "").startsWith("item-trigger") || isFocusSkill(setup)) continue;
    const key = setup.setupKey, name = setup.name;
    const hit = skillHits.find((item) => item.setupKey === key && castOnDummy(item));
    const clauses = setup.supportEffects?.clauses || [];
    const header = headerUseTime(name, castSpeedFactor);
    // The use time is the hit model's whether its hit deals damage or not (2026-11-11 build audit G3: Thunder Spike under Extreme Coldness
    // has no damage, but its attack-speed use time, 0.064 s, is still the press; the Split header's 1 s is unscaled for an attack-speed skill).
    const timedHit = hit || skillHits.find((item) => item.setupKey === key && Number(item?.rate?.effectiveUseTimeSeconds) > 0);
    const useSeconds = Number(timedHit?.rate?.effectiveUseTimeSeconds) > 0 ? timedHit.rate.effectiveUseTimeSeconds : header.seconds;
    // An instant skill has no attacking or casting action, so its press takes none of your time (SS14 client 0x142079a00).
    const instant = isInstantSetup(setup);
    const pressSeconds = instant ? 0 : useSeconds;
    const useNote = instant ? "instant" : `${round(useSeconds)} s use time`;
    // Charges gained as you channel (src/mobility-presses.js): the skill is ready 1 ÷ its cooldown + those charges times a second.
    const charges = chargeGain?.(setup) || null;
    const ready = (cooldown) => charges && cooldown > 0 ? 1 / (1 / cooldown + charges.perSecond) : cooldown;
    const chargeText = charges ? `; ${charges.text}` : "";
    // Pressed faster than its cooldown alone allows (the charge line's badge, src/line-coverage.js).
    const byCharges = (interval, cooldown) => charges && interval + 1e-9 < cooldown ? { charged: true } : {};
    const baseCooldown = Number(skillTimingSs13[name]?.cooldown) || 0;
    // A skill with a modeled hit is ready on its hit's own cooldown (its whole pool, the Mobility-scoped and Movement Speed shares included: src/skill-hit-model.js),
    // so a press and its buff read one cooldown (2026-12-13).
    const withHitCooldown = (timing) => { const own = Number(hit?.rate?.effectiveCooldownSeconds) || 0; return timing && own > 0 ? { ...timing, cooldownSeconds: own } : timing; };
    const cooldownOnly = () => buffTiming({ name, clauses, modifierTexts, durationSeconds: 0, cooldownSeconds: baseCooldown, mobility: hasTag(setup, "Mobility") }).cooldownSeconds || 0;
    const pressed = (intervalSeconds, reason) => intervalSeconds > 0 ? skills.push({ key, name, kind: "pressed", intervalSeconds, pressSeconds, useNote, reason }) : skills.push({ key, name, kind: "notNeeded", reason: `${reason}, but no interval is derived` });
    const other = (kind, reason) => skills.push({ key, name, kind, reason });
    // The buff windows a Mobility skill feeds (user decision 2026-11-08): it is pressed for them, not nonstop.
    const windows = mobilityWindows(setup, { periodicBurst, needs: mobilityNeeds, pureHeart, itemTriggers: mobilityItemTriggers });
    // A skill whose own model already takes the Main Skill time its casts cost (Vendetta / Endless Vendetta, src/vendetta-model.js:
    // the net gain over plain attacking) is left to that model.
    if (ownTimeKeys.has(key)) { other("held", "its own model already counts the Main Skill time its casts take"); continue; }
    // A skill the planner already knows is cast without you (the Main Skill when it is not the press filler: recast by its Activation Medium,
    // cast by its Tangles, triggered; src/planner.js pressInputs `freeKeys`) takes none of your time.
    if (freeKeys.has(key)) { other("triggered", `${freeKeys.get(key)}: takes none of your time`); continue; }
    const trigger = triggerOf(setup, hit, tangleKeys);
    if (trigger) {
      // Whether the setup would be pressed without the support or Tangle that triggers it (read by the support's badge, src/skill-coverage.js
      // pressFreedBy: a trigger that frees a press's time moves the figure; one on a setup the rotation would not press frees nothing).
      const untriggered = trigger === "a Tangle" || enabledSupports(setup).some((support) => support.name === trigger) ? untriggeredKind(inputs, setup, trigger) : null;
      skills.push({ key, name, kind: "triggered", reason: activationMediumUsesSkill(trigger) ? `used automatically by ${trigger} (your own uses): takes none of your time` : `triggered by ${trigger}: takes none of your time`, ...(untriggered ? { untriggeredKind: untriggered } : {}) });
      continue;
    }
    // A skill that cannot act on the dummy (its damage source inactive: a non-Main Terra under Dance of the Deep, …) is not pressed.
    if (inactiveReasons.has(key) && !hit) { other("notNeeded", `inactive (${inactiveReasons.get(key)})`); continue; }
    const hitCooldown = Number(hit?.rate?.effectiveCooldownSeconds) || 0;
    // A Mobility skill under the damage-window rule (switch on; user decision 2026-11-23): pressed only as often as keeps the windows that move
    // a dummy damage figure, whatever else it is (a Demolisher proc, a Mobility attack with or without a cooldown, a Mobility Empower); with
    // none it is not pressed and its own hits and damage over time deal nothing.
    // A hero-trait-granted Trait Skill (Youga's Supreme Descent, key "trait:…") keeps its own press rule (traitSkillOnCooldown: pressed whenever
    // off cooldown, the hero model's), not this one.
    if (damageWindows && hasTag(setup, "Mobility") && !String(key).startsWith("trait:")) {
      const split = mobilityWindowSplit(setup, { periodicBurst, needs: mobilityNeeds, pureHeart, itemTriggers: mobilityItemTriggers, moves, setupNeeds: mobilitySetupNeeds });
      const damage = split.windows;
      const countCasts = (windows, floorSeconds) => {
        const counters = windows.filter((window) => window.kind === "counter");
        if (counters.length) counted.set(key, { perSecond: Math.max(...counters.map((window) => 1 / window.seconds)), ownSeconds: mobilityPressInterval(windows.filter((window) => window.kind !== "counter"), floorSeconds)?.intervalSeconds ?? null, floorSeconds });
      };
      const droppedText = split.dropped.length ? `; not counted (nothing on the dummy's damage needs them): ${split.dropped.map((window) => `${window.label}: ${window.reason}`).join("; ")}` : "";
      const windowList = (list) => list.map((window) => ({ kind: window.kind, source: window.source, seconds: round(window.seconds) }));
      const notPressed = (why) => skills.push({ key, name, kind: "notNeeded", notPressed: true, reason: `a Mobility skill not pressed: ${why} (user decision 2026-11-23: Mobility skills are used only as often as keeps the damage buffs and lines they feed), so it takes none of your time and its own hits and damage over time deal nothing${droppedText}`, ...(split.dropped.length ? { droppedWindows: windowList(split.dropped) } : {}) });
      const empower = empowerEntries.find((entry) => entry.setupKey === key && !entry.item && entry.euphoria);
      if (empower) {
        // A Mobility Empower (Speed Phantom): its own buff is one more window when it moves damage other than the skill's own hits (idleBuff:
        // the skill badge's rule with the skill's own damage left out; 8 T Ghost Blade audit G8, 2026-12-21).
        const idle = empower.active === false ? (empower.reason || empower.text || empower.status || "inactive") : idleBuff(name, { otherDamageOnly: true });
        const timing = withHitCooldown(empower.euphoria);
        const idleText = idle ? `its buff does nothing here (${String(idle).replace(/^[^:]*: /, "").replace(/\.$/, "")})` : null;
        const own = !idle && timing.durationSeconds > 0 && timing.durationSeconds < 3600 ? { kind: "buff", source: name, seconds: timing.durationSeconds, label: `its buff (${round(timing.durationSeconds)} s)` } : null;
        if (!damage.length) {
          if (idle) { notPressed(`${idleText}, and it feeds no damage window`); continue; }
          if ((timing.durationSeconds || 0) >= 3600) { other("held", heldBuffText(empower)); continue; }
          pressed(Math.max(timing.cooldownSeconds || 0, timing.durationSeconds || 0), `when its buff lapses (${round(timing.durationSeconds || 0)} s, cooldown ${round(timing.cooldownSeconds || 0)} s)${droppedText}`);
          continue;
        }
        countCasts(own ? [own, ...damage] : damage, ready(timing.cooldownSeconds || 0));
        const cadence = mobilityPressInterval(own ? [own, ...damage] : damage, ready(timing.cooldownSeconds || 0));
        if (own && !(cadence.intervalSeconds + 1e-9 < Math.max(timing.cooldownSeconds || 0, timing.durationSeconds || 0))) { pressed(Math.max(timing.cooldownSeconds || 0, timing.durationSeconds || 0), `when its buff lapses (${round(timing.durationSeconds || 0)} s, cooldown ${round(timing.cooldownSeconds || 0)} s)${droppedText}`); continue; }
        pressed(cadence.intervalSeconds, `for its buffs${idleText ? ` (${idleText})` : ""}, ${cadence.text}${droppedText}`);
        // An idle buff leaves only the windows any Mobility press renews: another skill pressed for its own reasons may already keep them
        // (the post-pass below).
        if (skills.at(-1)?.key === key) Object.assign(skills.at(-1), byCharges(cadence.intervalSeconds, timing.cooldownSeconds || 0));
        if (idle && skills.at(-1)?.key === key) Object.assign(skills.at(-1), { idleEmpower: idleText, windows: windowList(damage) });
        continue;
      }
      if (!damage.length) { notPressed(split.dropped.length ? "nothing it keeps up moves the dummy's damage" : "no line or buff on the dummy needs a Mobility Skill used"); continue; }
      const manualRate = Number(hit?.rate?.fullManualUsesPerSecond) || 0;
      if (hit && manualRate > 0) {
        // Its hits follow the press interval (`cadence`: pressRotation hands it to the hit model as pressEverySeconds).
        const cadence = mobilityPressInterval(damage, ready(hitCooldown));
        // (Bound by its cooldown, the hit's own rate takes the charges too: src/skill-hit-model.js reads `chargesPerSecond`.)
        const recharged = charges && hitCooldown > useSeconds + 1e-9 ? { chargesPerSecond: charges.perSecond } : {};
        const intervalSeconds = Math.max(cadence.intervalSeconds, 1 / (manualRate + (recharged.chargesPerSecond || 0)), recharged.chargesPerSecond ? pressSeconds : 0);
        countCasts(damage, Math.max(ready(hitCooldown), 1 / (manualRate + (recharged.chargesPerSecond || 0)), recharged.chargesPerSecond ? pressSeconds : 0));
        skills.push({ key, name, kind: "pressed", cadence: true, intervalSeconds, pressSeconds, useNote, ...recharged, ...byCharges(intervalSeconds, hitCooldown), reason: `a Mobility skill pressed for its buffs, not nonstop (user decision 2026-11-08), and only for the damage windows it keeps, not for its own hits (user decision 2026-11-23): ${cadence.text}${chargeText}${droppedText}`, windows: windowList(damage), ...pureHeartPressLines(damage, hitCooldown, cadence, pureHeart), ...(split.dropped.length ? { droppedWindows: windowList(split.dropped) } : {}) });
        continue;
      }
      const cadence = mobilityPressInterval(damage, ready(cooldownOnly()));
      countCasts(damage, ready(cooldownOnly()));
      skills.push({ key, name, kind: "pressed", intervalSeconds: cadence.intervalSeconds, pressSeconds, useNote, ...byCharges(cadence.intervalSeconds, cooldownOnly()), reason: `for its buffs, ${cadence.text}${chargeText}${droppedText}`, ...pureHeartPressLines(damage, cooldownOnly(), cadence, pureHeart), ...(split.dropped.length ? { droppedWindows: windowList(split.dropped) } : {}) });
      continue;
    }
    if (hit && hit.rate?.demolisherEverySeconds > 0 && hitCooldown <= (hit.rate.effectiveUseTimeSeconds || 0) + 1e-9) {
      skills.push({ key, name, kind: "pressed", demolisher: true, intervalSeconds: hit.rate.demolisherReadySeconds ?? hit.rate.demolisherEverySeconds, pressSeconds, useNote, reason: "once per Demolisher Charge" });
      continue;
    }
    if (hasTag(setup, "Summon") && !hasTag(setup, "Empower") && !hasTag(setup, "Curse")) { other("held", "summoned before the fight; its Minions stay out"); continue; }
    if (hasTag(setup, "Curse")) {
      // Terrain of Malice (src/terrain-curse.js, user decision 2026-12-07): the curse holds only while its area lives (5 s × its duration lines),
      // on the area Split's 8 s cooldown, so it is pressed when the area ends and the cooldown is ready.
      if (enabledSupports(setup).some((support) => support.name === "Terrain of Malice")) {
        const area = TERRAIN_AREA_SECONDS * terrainDurationFactor(terrainDurationLines(clauses, modifierTexts));
        const cooldown = buffTiming({ name, clauses: clauses.filter((clause) => clause.family !== "duration"), modifierTexts, durationSeconds: 0, cooldownSeconds: TERRAIN_COOLDOWN_SECONDS }).cooldownSeconds || TERRAIN_COOLDOWN_SECONDS;
        // Terrain of Malice makes the curse an instant cast (its text): the press takes none of your time.
        skills.push({ key, name, kind: "pressed", intervalSeconds: Math.max(cooldown, area), pressSeconds: 0, useNote: "instant cast (Terrain of Malice)", reason: `when its Terrain of Malice area ends (${round(area)} s) and the area's ${round(cooldown)} s cooldown is ready` });
        continue;
      }
      const timing = buffTiming({ name, clauses, modifierTexts, durationSeconds: CURSE_SECONDS, cooldownSeconds: baseCooldown });
      pressed(Math.max(timing.cooldownSeconds || 0, timing.durationSeconds || 0), `when the curse lapses (${round(timing.durationSeconds)} s)`);
      continue;
    }
    if (hasTag(setup, "Elixir")) {
      const elixir = elixirSetups.find((item) => item.setupKey === key) || elixirSetups.find((item) => item.name === name);
      if (elixir?.stored && elixir.kind === "effect") { other("notNeeded", `${storedElixirText(elixir)}; an instant skill, so it takes none of your time`); continue; }
      if (!elixir || elixir.kind !== "effect" || !((elixir.ownCastsPerSecond ?? elixir.castsPerSecond) > 0)) { other("notNeeded", elixir ? "a restoring Elixir: nothing on the dummy needs it" : "no Elixir charge on the dummy"); continue; }
      pressed(Math.max(1 / (elixir.ownCastsPerSecond ?? elixir.castsPerSecond), elixir.durationSeconds || 0), `when a charge is ready and the buff lapses (${round(elixir.durationSeconds || 0)} s)`);
      continue;
    }
    if (name === "Aim" && aim && aim.active === false) { other("notNeeded", "Aim is inactive"); continue; }
    // Sage's Pungent Stimulant Salt casts it (src/aim-model.js, src/salt-casts.js): pressed only to fill the gaps it leaves, if at all.
    if (name === "Aim" && aim?.prepared) {
      if (aim.prepared.mode === "fill" && aim.prepared.plainCastsPerSecond > 0) pressed(1 / aim.prepared.plainCastsPerSecond, `when Aim has run out and ${aim.prepared.source} has not cast it`);
      else other("triggered", `${aim.trigger.text}: takes none of your time`);
      continue;
    }
    if (name === "Aim" && aim) {
      pressed(Math.max(Number(aim.cooldownSeconds) || 0, Number(aim.durationSeconds) || 0), `when Aim lapses (${round(Number(aim.durationSeconds) || 0)} s, cooldown ${round(Number(aim.cooldownSeconds) || 0)} s)`);
      continue;
    }
    const empower = empowerEntries.find((entry) => entry.setupKey === key && !entry.item && entry.euphoria);
    if (empower) {
      // A buff that does nothing on the dummy (badge Inactive: no Minion for a Minion buff, a skill type the build lacks, Speed Phantom's
      // dash beside a channeled Main Skill) is not pressed; its own hit, if any, keeps its model's rate as with the switch off.
      const idle = empower.active === false ? (empower.reason || empower.text || empower.status || "inactive") : idleBuff(name);
      if (idle) { other("notNeeded", `its buff does nothing here (${String(idle).replace(/^[^:]*: /, "").replace(/\.$/, "")})`); continue; }
      const timing = withHitCooldown(empower.euphoria);
      if ((timing.durationSeconds || 0) >= 3600) { other("held", heldBuffText(empower)); continue; }
      // A Mobility Empower (Speed Phantom) also renews the Mobility windows it feeds; its own buff is one more window (user decision 2026-11-08).
      const cadence = windows.length && timing.durationSeconds > 0 ? mobilityPressInterval([{ kind: "buff", source: name, seconds: timing.durationSeconds, label: `its buff (${round(timing.durationSeconds)} s)` }, ...windows], timing.cooldownSeconds || 0) : null;
      if (cadence && cadence.intervalSeconds + 1e-9 < Math.max(timing.cooldownSeconds || 0, timing.durationSeconds || 0)) { pressed(cadence.intervalSeconds, `for its buffs, ${cadence.text}`); continue; }
      pressed(Math.max(timing.cooldownSeconds || 0, timing.durationSeconds || 0), `when its buff lapses (${round(timing.durationSeconds || 0)} s, cooldown ${round(timing.cooldownSeconds || 0)} s)`);
      continue;
    }
    // A Mobility attack (a Mobility skill with a hit model: Spiral Strike) is pressed for the buff windows it feeds, not nonstop (user decision
    // 2026-11-08; before, one with no cooldown kept its full rate beside the Main Skill: 21 uses/s on the 15 T build). Its hits follow the
    // press interval (`cadence`: pressRotation hands it to the hit model as pressEverySeconds) and each press takes its use time from the Main
    // Skill. One that feeds no window keeps the rules below (on its cooldown, or its own rate beside the Main Skill).
    const mobilityHit = Boolean(hit && hasTag(setup, "Mobility") && !hasTag(setup, "Empower") && hit.rate.fullManualUsesPerSecond > 0);
    const hitCadence = mobilityHit ? mobilityPressInterval(windows, hitCooldown) : null;
    if (hitCadence) {
      const intervalSeconds = Math.max(hitCadence.intervalSeconds, 1 / hit.rate.fullManualUsesPerSecond);
      skills.push({ key, name, kind: "pressed", cadence: true, intervalSeconds, pressSeconds, useNote, reason: `a Mobility skill pressed for its buffs, not nonstop (user decision 2026-11-08): ${hitCadence.text}`, windows: windows.map((window) => ({ kind: window.kind, source: window.source, seconds: round(window.seconds) })) });
      continue;
    }
    const noWindow = mobilityHit ? "; a Mobility skill that feeds no buff window on the dummy, so the 2026-11-08 buff cadence does not apply" : "";
    if (hit) {
      if (hitCooldown > (hit.rate.effectiveUseTimeSeconds || 0) + 1e-9 && hit.rate.fullManualUsesPerSecond > 0) { pressed(1 / hit.rate.fullManualUsesPerSecond, `on its ${round(hitCooldown)} s cooldown${noWindow}`); continue; }
      if (!hasTag(setup, "Empower") && hitCooldown <= (hit.rate.effectiveUseTimeSeconds || 0) + 1e-9) { other("split", `no cooldown: keeps its own rate beside the Main Skill and takes none of its time${noWindow}`); continue; }
    }
    // A damage-over-time skill that is not the Main Skill: a recast area (a Terra) pressed at its model's recast; a channel keeps its
    // own rate beside the Main Skill, as a no-cooldown damage skill does.
    const dot = skillDots.find((item) => item.setupKey === key && item.applicationsPerSecond > 0);
    if (dot && !hit) {
      if (dot.profile?.recast || hasTag(setup, "Terra")) pressed(1 / dot.applicationsPerSecond, "when its area runs out (its recast)");
      else other("split", "no cooldown: keeps its own rate beside the Main Skill and takes none of its time");
      continue;
    }
    if (hasTag(setup, "Mobility")) {
      if (!windows.length) { other("notNeeded", "no line on the dummy needs a Mobility Skill used"); continue; }
      const cadence = mobilityPressInterval(windows, cooldownOnly());
      pressed(cadence.intervalSeconds, `for its buffs, ${cadence.text}`);
      continue;
    }
    const cooldown = cooldownOnly();
    if (cooldown > 0) pressed(cooldown, `on its ${round(cooldown)} s cooldown`);
    else other("notNeeded", "no cooldown and no effect that lapses: not pressed again");
  }
  // The user's Skill use choices (Config tab; resolveSkillUse): each replaces the classified entry of a skill it applies to (the automatic
  // result is not kept: the windows it was computed from already follow the choice). Every N s: pressed every max(N s, its cooldown, its fastest manual use); a skill
  // with a hit follows that interval (`cadence`: pressRotation hands it to the hit model as pressEverySeconds). Never: not pressed (the
  // damage-window rule's notPressed entry: its hits a share of 0, its damage over time left out by src/planner.js). Hold: pressed every
  // heldIntervalSeconds (heldEntry), all your time; the other skills you press are off (heldOff, as Never).
  let held = null, mainOff = null;
  if (skillUse?.any) {
    for (let index = 0; index < skills.length; index += 1) {
      const entry = skills[index], choice = skillUse.byKey.get(entry.key);
      const setup = choice && setups.find((item) => item?.setupKey === entry.key);
      const hit = setup && skillHits.find((item) => item.setupKey === entry.key && castOnDummy(item));
      const hasDamage = Boolean(hit?.modeled) || skillDots.some((item) => item.setupKey === entry.key);
      // (Never on a skill of its own rate: the measuring pass already casts it no more, so it has no hit left to be classified by.)
      const alreadyOff = choice?.mode === "never" && entry.kind === "notNeeded" && skillHits.some((item) => item?.setupKey === entry.key && item.rate?.rotation?.notPressed) && skillUseSetupEligible(setup, { mainKey });
      if (!choice || (!alreadyOff && !skillUseEntryEligible(setup, entry, { mainKey, hasDamage }))) continue;
      if (choice.mode === "never") { skills[index] = { key: entry.key, name: entry.name, kind: "notNeeded", notPressed: true, userSet: "never", ...(choice.heldOff ? { heldOff: choice.heldOff } : {}), reason: skillUseText(entry.name, choice) }; continue; }
      const name = setup.name;
      const header = headerUseTime(name, castSpeedFactor);
      const timedHit = hit || skillHits.find((item) => item.setupKey === entry.key && Number(item?.rate?.effectiveUseTimeSeconds) > 0);
      const useSeconds = Number(timedHit?.rate?.effectiveUseTimeSeconds) > 0 ? timedHit.rate.effectiveUseTimeSeconds : header.seconds;
      const instant = isInstantSetup(setup), charges = chargeGain?.(setup) || null;
      const pressSeconds = instant ? 0 : useSeconds;
      const useNote = instant ? "instant" : `${round(useSeconds)} s use time`;
      const cooldown = Number(hit?.rate?.effectiveCooldownSeconds) || buffTiming({ name, clauses: setup.supportEffects?.clauses || [], modifierTexts, durationSeconds: 0, cooldownSeconds: Number(skillTimingSs13[name]?.cooldown) || 0, mobility: hasTag(setup, "Mobility") }).cooldownSeconds || 0;
      if (choice.mode === "hold") {
        skills[index] = heldEntry({ key: entry.key, name: entry.name, cadence: Boolean(hit), hit: timedHit || null, action: heldActionOfSetup(setup), useSeconds: Number(skillUse.hold?.useSeconds) > 0 ? skillUse.hold.useSeconds : useSeconds, cooldownSeconds: cooldown, useSource: Number(skillUse.hold?.useSeconds) > 0 ? "final" : timedHit ? "measuring" : "header" });
        held = skills[index].held;
        continue;
      }
      const manualRate = Number(hit?.rate?.fullManualUsesPerSecond) || 0;
      // A press cannot come before the last one ends: the interval is at least the press time. At its fastest a timed key is the held one: its action
      // takes the same whole frames (heldPressInterval; the user's recordings, research/held-jump-rule-2026-12-20.md) and so all your time. Pressed less
      // often than that, a press costs the use time an Auto press does.
      const frames = instant ? null : heldPressInterval(useSeconds, { action: heldActionOfSetup(setup) }), pressTime = Math.max(pressSeconds, frames?.heldSeconds || 0);
      // (Charges gained as you channel come on top of its cooldown, as above.)
      const recharged = charges && cooldown > useSeconds + 1e-9 ? charges.perSecond : 0;
      const intervalSeconds = Math.max(choice.seconds, recharged ? 1 / (1 / cooldown + recharged) : cooldown, manualRate > 0 ? 1 / (manualRate + recharged) : 0, pressTime);
      const limit = intervalSeconds > choice.seconds + 1e-9 ? ` (held to ${round(intervalSeconds)} s by its ${recharged && intervalSeconds + 1e-9 < cooldown ? "cooldown and the charges you gain" : cooldown >= intervalSeconds - 1e-9 ? `${round(cooldown)} s cooldown` : pressTime >= intervalSeconds - 1e-9 ? `${round(pressTime)} s press time` : "fastest manual use"})` : "";
      const backToBack = intervalSeconds <= pressTime + 1e-9 && pressTime > pressSeconds;
      skills[index] = { key: entry.key, name: entry.name, kind: "pressed", ...(hit ? { cadence: true, ...(recharged ? { chargesPerSecond: recharged } : {}) } : {}), intervalSeconds, pressSeconds: backToBack ? pressTime : pressSeconds, useNote: backToBack ? `${useNote}, ${frames.frames} frames` : useNote, ...(recharged && intervalSeconds + 1e-9 < cooldown ? { charged: true } : {}), userSet: "every", userSeconds: choice.seconds, reason: `${skillUseText(entry.name, choice)}${limit}` };
    }
  }
  // Hold: the other skills you would press that have no row are not pressed either: their press time and hits are off (`notPressed`). A buff,
  // curse or summon skill with nothing else casting it is not cast at all (notCastByYouKeys: off the active skills, so not here); one a trigger
  // casts keeps its model; a Trait Skill keeps its own model's uptime.
  if (held) {
    for (let index = 0; index < skills.length; index += 1) {
      const entry = skills[index];
      if (entry.key === held.key || entry.key === skillUse?.mainKey || entry.userSet || entry.heldOff || !(entry.kind === "pressed" || entry.kind === "split")) continue;
      skills[index] = { key: entry.key, name: entry.name, kind: "notNeeded", notPressed: true, heldOff: held.name, reason: `${entry.name}: not pressed: you hold ${held.name} (Config tab, Skill use): its press time and own hits are off` };
    }
  }
  // The Main Skill when it has a press entry here (it is not the press filler: a cooldown-bound Main Skill): Never, or a Hold on another
  // skill, takes its manual presses off (its rotation share 0; `manualOff`, not `notPressed`, so its triggered uses and triggered damage over
  // time stay). As the filler, pressRotation sets its share 0 (`mainNever` / `held` below).
  const mainSkillKey = skillUse?.mainKey ?? null;
  if (mainSkillKey && (skillUse?.mainNever || held)) {
    const index = skills.findIndex((item) => item.key === mainSkillKey && (item.kind === "pressed" || item.kind === "split"));
    if (index >= 0) {
      const entry = skills[index];
      mainOff = held ? `you hold ${held.name}` : "set to Never on the Config tab (Skill use)";
      skills[index] = { key: entry.key, name: entry.name, kind: "notNeeded", manualOff: true, ...(held ? { heldOff: held.name } : { userSet: "never" }), reason: `${entry.name} (Main Skill): not pressed by hand: ${mainOff}; its triggered uses stay` };
    }
  }
  sharePressCounters(skills, counted, setups);
  // A Mobility Empower whose own buff boosts nothing but its own hits (`idleEmpower`) is pressed only for windows any Mobility press renews
  // (an "after using Mobility Skills" line, a Mobility-gained Blessing, an item's Mobility trigger, Pure Heart). When another Mobility skill that
  // is not such an Empower is pressed at least as often as each of those windows lasts and feeds the same window, it already keeps them, so this
  // one is not pressed (8 T Ghost Blade audit G8, user-approved 2026-12-21: Speed Phantom pressed every 5 s for Sky Piercer's 5 s window, which
  // Thunder Spike's 3 s presses for Periodic Burst renew). Judged on the final entries, after the user's Skill use choices: a skill set to Never
  // keeps nothing, and one set to "every N s" (its entry carries no windows) is not counted as a keeper.
  for (let index = 0; index < skills.length; index += 1) {
    const entry = skills[index];
    if (!entry.idleEmpower || entry.kind !== "pressed" || !(entry.windows || []).length) continue;
    const keepers = skills.filter((other) => other !== entry && other.kind === "pressed" && !other.idleEmpower && !other.userSet && (other.windows || []).length);
    const keeperOf = (window) => keepers.find((other) => other.intervalSeconds <= window.seconds + 1e-9 && (other.windows || []).some((item) => item.kind === window.kind && item.source === window.source));
    if (entry.windows.some((window) => window.kind === "periodic" || !keeperOf(window))) continue;
    const by = [...new Set(entry.windows.map((window) => keeperOf(window).name))].join(", ");
    skills[index] = { key: entry.key, name: entry.name, kind: "notNeeded", notPressed: true, reason: `a Mobility skill not pressed: ${entry.idleEmpower}, and the windows it would renew (${entry.windows.map((window) => `${window.source}: ${round(window.seconds)} s`).join("; ")}) are already kept by ${by}'s presses (user decision 2026-11-23: Mobility skills are used only as often as keeps the damage buffs and lines they feed), so it takes none of your time and its own hits and damage over time deal nothing` };
  }
  const recast = sentryRecast ? recastForSentryCast(skills, { recast: sentryRecast, setups, skillHits, mainKey, main, mainFree: Boolean(held || skillUse?.mainNever?.key === mainKey) }) : null;
  return { skills, ...(recast ? { sentryRecast: recast } : {}), ...(held ? { held } : {}), ...(skillUse?.mainNever ? { mainNever: { key: skillUse.mainNever.key, name: skillUse.mainNever.name, ...(triggerCasts > 0 ? { castShare: triggerCasts } : {}) } } : {}), ...((skillUse?.mainNever || held) && mainSkillKey ? { mainSkillKey } : {}) };
}

/**
 * Heat Up ("+X% additional Sentry Damage if Sentry Skill has been cast recently": 4 s from a Sentry cast) with a Sentry you cast yourself: you cast it
 * again before the 4 s end (user statement 2026-12-28: "You would recast it often moving through a map"), not only when its 8 s run out. One Sentry is
 * enough, the one whose cast takes the least of your time, and none where the other Sentry skills' casts hold the 4 s already (`recast.othersHold`). The
 * cast replaces the Sentry that stands (src/skill-hit-model.js autoRecast) and costs its use time like any press. Your own Skill use choice stays, and so
 * does a Sentry something else casts; one whose cooldown is longer than the 4 s is cast when it can be, as before. Changes `skills` in place (the Main
 * Skill, the press filler, has no entry: pressRotation reads the result).
 * @returns {{ key, name, intervalSeconds, pressSeconds, lifeSeconds, useNote, main?: true }|null}
 */
function recastForSentryCast(skills, { recast, setups, skillHits, mainKey, main, mainFree }) {
  const candidates = setups.flatMap((setup) => {
    const hit = setup && hasTag(setup, "Sentry") && skillHits.find((item) => item?.setupKey === setup.setupKey && castOnDummy(item)), rate = hit?.rate;
    if (!/^sentry/.test(String(rate?.useModel || "")) || rate.trigger || rate.bombs || !(rate.fullManualUsesPerSecond > 0) || !(rate.terraDurationSeconds > recast.seconds) || (rate.autoRecast && !rate.autoRecast.pressed)) return [];
    const index = skills.findIndex((item) => item.key === setup.setupKey), entry = skills[index];
    const filler = setup.setupKey === mainKey && index < 0;
    if (filler ? mainFree || main?.kind !== "hit" : !entry || entry.userSet || entry.notPressed || entry.manualOff || entry.heldOff || !["split", "pressed", "notNeeded"].includes(entry.kind)) return [];
    const instant = isInstantSetup(setup), useSeconds = Number(rate.effectiveUseTimeSeconds) || 0;
    if ((Number(rate.effectiveCooldownSeconds) || 0) > recast.seconds + 1e-9 || useSeconds >= recast.seconds) return [];
    return [{ index, filler, key: setup.setupKey, name: setup.name, intervalSeconds: recast.seconds, pressSeconds: instant ? 0 : useSeconds, lifeSeconds: rate.terraDurationSeconds, useNote: instant ? "instant" : `${round(useSeconds)} s use time` }];
  });
  if (!candidates.length || recast.othersHold?.(new Set(candidates.map((item) => item.key)))) return null;
  const { index, filler, ...chosen } = candidates.reduce((best, item) => (item.pressSeconds < best.pressSeconds - 1e-9 ? item : best));
  if (!filler) skills[index] = { key: chosen.key, name: chosen.name, kind: "pressed", cadence: true, intervalSeconds: chosen.intervalSeconds, pressSeconds: chosen.pressSeconds, useNote: chosen.useNote, reason: SENTRY_RECAST_REASON };
  return { ...chosen, ...(filler ? { main: true } : {}) };
}
const SENTRY_RECAST_REASON = "cast again before the 4 s of \"if Sentry Skill has been cast recently\" end, each cast replacing the Sentry that stands";

/**
 * A line counting Mobility casts ("for every Mobility Skill cast recently … up to N") needs N casts per its seconds from all your Mobility skills
 * together. With several of them pressed, each keeps the presses its own windows need, and only what is still missing is added, to an instant skill
 * first; one with no other window whose casts are not needed is not pressed. A skill on a Skill use choice keeps it and counts. In place.
 */
function sharePressCounters(skills, counted, setups) {
  const mobility = new Set(setups.filter((setup) => hasTag(setup, "Mobility")).map((setup) => setup.setupKey));
  const pressed = skills.filter((entry) => entry.kind === "pressed" && mobility.has(entry.key) && entry.intervalSeconds > 0);
  const sharing = pressed.filter((entry) => counted.has(entry.key) && !entry.userSet);
  if (!sharing.length || pressed.length < 2) return;
  const need = Math.max(...sharing.map((entry) => counted.get(entry.key).perSecond));
  const ownRate = (entry) => { const own = counted.get(entry.key).ownSeconds; return own > 0 ? 1 / own : 0; };
  let missing = need - pressed.reduce((sum, entry) => sum + (sharing.includes(entry) ? ownRate(entry) : 1 / entry.intervalSeconds), 0);
  for (const entry of [...sharing].sort((a, b) => a.pressSeconds - b.pressSeconds || counted.get(a.key).floorSeconds - counted.get(b.key).floorSeconds)) {
    const own = ownRate(entry), floor = counted.get(entry.key).floorSeconds, most = floor > 0 ? 1 / floor : Infinity;
    const add = Math.max(0, Math.min(missing, most - own));
    missing -= add;
    if (own + add > 1e-9) { if (Math.abs(1 / (own + add) - entry.intervalSeconds) > 1e-9) { entry.intervalSeconds = 1 / (own + add); entry.reason += `; ${round(need)} Mobility casts a second are enough, and your other Mobility skills give part of them`; } }
    else skills[skills.indexOf(entry)] = { key: entry.key, name: entry.name, kind: "notNeeded", notPressed: true, reason: "a Mobility skill not pressed: your other Mobility skills already give the casts the line counts" };
  }
}

/**
 * The held skill's press entry (Hold, user decision 2026-12-20): one use every heldIntervalSeconds(A, cooldown), and the press takes the whole
 * interval (holding a key takes all your time, so nothing is left for the Main Skill). `useSource`: "final" (the second pass's own hit, the
 * planner's hold settle), "measuring" (the first pass's hit), "header" (no hit: the Split header's time).
 */
/**
 * Whether a skill with a hit model is cast on the dummy, its hit dealing damage or not (a Physical Groundshaker under Extreme Coldness leaps all the
 * same): what a cast itself does (its press cadence, a trigger on the cast, Mercury Pts) reads this, never `modeled`, which needs damage.
 */
export const castOnDummy = (hit) => Boolean(hit && (hit.modeled || (!hit.inactiveReason && Number(hit.rate?.usesPerSecond) > 0)));

export function heldEntry({ key, name, cadence = true, useSeconds, cooldownSeconds = 0, useSource = "measuring", hit = null, action = null }) {
  const rule = heldPressInterval(useSeconds, { hit, cooldownSeconds, action });
  const held = { key, name, frames: rule.frames, useSeconds, useSource, heldSeconds: rule.heldSeconds, cooldownSeconds, intervalSeconds: rule.intervalSeconds, bound: rule.bound, rule: rule.rule, action, ...(rule.segments ? { segments: rule.segments } : {}), provisional: true };
  const boundText = rule.bound === "cooldown" ? `, held to its ${round(cooldownSeconds)} s cooldown` : "";
  return { key, name, kind: "pressed", ...(cadence ? { cadence: true } : {}), intervalSeconds: rule.intervalSeconds, pressSeconds: rule.intervalSeconds, useNote: `the key held: all your time (${rule.frames} frames a use = ${rule.rule}, A = ${round(useSeconds)} s${boundText}; provisional)`, userSet: "hold", held, reason: `${name} held: pressed every ${round(rule.intervalSeconds)} s (${rule.frames} frames = ${rule.rule}, A = ${round(useSeconds)} s${boundText}; provisional, open question held-key-interval; Config tab, Skill use)` };
}
/** The press classification with the held skill's use time replaced (the planner's hold settle: the second pass's own final hit). */
export function withHeldUseTime(inputs, useSeconds, cooldownSeconds = null, hit = null) {
  const index = (inputs?.skills || []).findIndex((item) => item.userSet === "hold");
  if (index < 0) return inputs;
  const entry = inputs.skills[index], next = heldEntry({ key: entry.key, name: entry.name, cadence: Boolean(entry.cadence), useSeconds, cooldownSeconds: cooldownSeconds ?? (entry.held?.cooldownSeconds || 0), useSource: "final", hit, action: entry.held?.action ?? null });
  const skills = inputs.skills.slice(); skills[index] = next;
  return { ...inputs, skills, held: next.held };
}

/**
 * The longest gap between presses of a skill whose uses gain a Blessing that keeps its stacks, beside `otherUses` a second of other skills' uses
 * with the same gain: every gain renews all the stacks held (src/blessing-layers.js), so the Blessing's duration less the frame that would be too
 * late; at X% chance the mean gap between gains is held to that (X% of it). Null when the other uses renew it already. A Blessing the build
 * spends (`spent`, src/planner.js: a consumption core, a Regain, God's Boon, True Flame Immolation) loses its stacks to that, not to time: its
 * presses keep refilling it, max stacks over one duration, as before 2026-12-13 (provisional, open question mobility-buff-cadence).
 */
export function blessingUseWindow(blessing, gainText, otherUses = 0) {
  const text = String(gainText || ""), chance = text.match(/([\d.]+)% chance/i);
  const durationSeconds = Number(blessing.layers?.durationSeconds) > 0 ? Number(blessing.layers.durationSeconds) : BASE_BLESSING_SECONDS;
  const maxStacks = Number(blessing.layers?.maxStacks ?? blessing.maxStacks) || 0;
  const p = chance ? Math.min(1, Number(chance[1]) / 100) : 1, stacks = Number((text.match(/\b(\d+) stack(?:\(s\)|s)?\b/i) || [])[1]) || 1;
  if (!(maxStacks > 0) || !(p > 0)) return null;
  const spent = Boolean(blessing.spent), gap = spent ? durationSeconds * stacks * p / maxStacks : longestRefreshGap(durationSeconds) * p;
  if (otherUses >= 1 / gap - 1e-9) return null;
  const how = spent ? `${round(durationSeconds)} s, ${round(stacks * p)} per use, refilled as the build spends them` : `each use renews them all for ${round(durationSeconds)} s${p < 1 ? `, at ${round(p * 100)}% chance` : ""}`;
  return { seconds: spent ? 1 / (1 / gap - otherUses) : gap, label: `${blessing.name} Blessing held at ${maxStacks} stacks (${how}` };
}

/**
 * The windows the build's Mobility lines need: an active "after using Mobility Skills" line its N s ("recently" 4 s; kind "line"); a held
 * Blessing gained when using Mobility Skills the gap that keeps its stacks (kind "blessing"; blessingUseWindow: its duration). A line that feeds nothing is no need (badge movement probe 2026-11-15: Deceiver's Might's "+1 to Max Agility Blessing Stacks if you
 * have used a Mobility Skill in the last 8s" with no Agility held, and Dual Kismet: Sky Piercer's Attack Horizontal Projectile Damage with no such
 * skill, had Shadow Dash pressed every 8 s / 5 s for nothing): a "+N to Max <Blessing> Blessing Stacks" body needs that Blessing held, a
 * skill-tag-scoped damage body (src/skill-hit-lines.js classifyHitLine) an active setup with every tag. `setups` / `activeNames` omitted: the
 * tag check is skipped (as before). Each need carries what the damage-window rule judges it by (mobilityWindowMovesDamage): a line its
 * `bodies` (the resolver's, with their readers), a Blessing its name and gain line. `counters` (the damage-window rule, user decision
 * 2026-11-23): a line counting Mobility uses (condition mobilityCastsRecently, "for every Mobility Skill cast recently … Stacks up to N")
 * is a window of "recently" ÷ N (kind "counter"), whatever its current stacks (they come from the presses this window sets).
 */
export function mobilityNeeds(lines = [], blessings = [], { setups = null, activeNames = null, counters = false } = {}) {
  const window = (text) => { const match = String(text || "").match(/(\d+(?:\.\d+)?)\s*s\b/); return match ? Number(match[1]) : RECENTLY_SECONDS; };
  const bodyFeeds = (body) => {
    const text = String(body?.derivedText || body?.body || "").trim();
    const blessing = text.match(/^\+[\d.]+ to Max (Focus|Agility|Tenacity) Blessing Stacks$/i);
    if (blessing) return blessings.some((entry) => entry.name.toLowerCase() === blessing[1].toLowerCase() && entry.stacks > 0);
    const tags = setups ? [...(classifyHitLine(text)?.scope?.skillTags || [])] : null;
    if (tags?.length) return setups.some((setup) => setup && setup.enabled !== false && (!activeNames || activeNames.has(setup.name)) && tags.every((tag) => skillTagsWithSupportChanges(setup.tags || [], setup).has(tag)));
    return true;
  };
  const feeds = (line) => !(line.bodies || []).length || line.bodies.some(bodyFeeds);
  const needs = lines.filter((line) => line.condition === "mobility" && line.active !== false && feeds(line)).map((line) => ({ kind: "line", source: line.source, seconds: window(line.text), label: `"${line.text}" (${line.source}): ${window(line.text)} s`, ...(line.bodies?.length ? { bodies: line.bodies } : {}) }));
  if (counters) {
    for (const line of lines.filter((item) => item.condition === "mobilityCastsRecently" && feeds(item))) {
      const stacks = Number(line.params?.stacks) || 0, seconds = Number(line.params?.seconds) || RECENTLY_SECONDS;
      if (!(stacks > 0)) continue;
      needs.push({ kind: "counter", source: line.source, seconds: seconds / stacks, label: `"${line.text}" (${line.source}): ${stacks} stacks of ${round(seconds)} s each, ${round(seconds / stacks)} s`, ...(line.bodies?.length ? { bodies: line.bodies } : {}) });
    }
  }
  for (const blessing of blessings) {
    if (!(blessing.stacks > 0)) continue;
    for (const source of blessing.gainSources || []) {
      const text = String(source.text || "");
      const window = /Mobility Skill/i.test(text) && source.available !== false ? blessingUseWindow(blessing, text) : null;
      if (window) needs.push({ kind: "blessing", source: source.source, seconds: window.seconds, label: `${window.label}; ${source.source}): ${round(window.seconds)} s`, blessing: blessing.name, gainText: text });
    }
  }
  return needs;
}

/** The share of your time the other pressed skills leave (a pressRotation result): 1 with no press, or with the press switch off. */
export function pressedTimeLeft(rotation) {
  if (!(rotation?.busy > 0)) return 1;
  return Math.max(0, 1 - (rotation.skills || []).filter((skill) => skill.kind === "pressed" && skill.intervalSeconds > 0).reduce((total, skill) => total + skill.pressSeconds / skill.intervalSeconds, 0));
}

/**
 * The press rotation: the Main Skill's share of the action time and each pressed skill's press interval. `inputs` is the first pass's
 * collectPressInputs; without it the hit pass's facts (`bySetup[key].press`) are classified on the old rules (cast skills only).
 * @returns {{ bySetup: Map, assumptions: object[], main: object|null }|null}
 */
/** Why the press filler takes no manual press (a Hold on another skill, or the Main Skill set to Never), or null. */
function mainManualOff(inputs, fillerKey) {
  if (!fillerKey) return null;
  if (inputs?.held) return inputs.held.key !== fillerKey ? `not pressed by hand: you hold ${inputs.held.name} (all your time)` : null;
  if (inputs?.mainNever?.key === fillerKey) return "not pressed by hand: set to Never on the Config tab (Skill use); its triggered uses stay";
  return null;
}
// The share of the time the casts of a skill that triggers the Main Skill take (Vendetta: `mainNever.castShare`, src/planner.js). The Vendetta
// model counts its triggered uses net of the Main Skill uses its casts replace, so a Main Skill set to Never keeps that share (all of which the
// model takes off again) and only its triggered uses remain. 0 without such a skill, and under a Hold.
const triggerCastShare = (inputs, key) => (!inputs?.held && inputs?.mainNever?.key === key ? inputs.mainNever.castShare || 0 : 0);
export function pressRotation({ setups = [], mainKey = null, bySetup = null, inputs = null, enabled = true, main = null } = {}) {
  if (!enabled || !mainKey) {
    // The user's Skill use choices still set those skills' own cadence with the press switch off or no Main Skill (no press time is taken
    // then): Never a share of 0, Every N s a hit at that interval.
    const user = (inputs?.skills || []).filter((item) => item.userSet || item.manualOff);
    const off = mainManualOff(inputs, mainKey);
    if (!user.length && !off) return null;
    const rotation = new Map();
    for (const skill of user) {
      if (skill.notPressed) rotation.set(skill.key, { share: 0, notPressed: true, text: `not pressed: ${skill.reason}` });
      else if (skill.manualOff) rotation.set(skill.key, { share: triggerCastShare(inputs, skill.key), text: skill.reason });
      else if (skill.cadence) rotation.set(skill.key, { pressEverySeconds: skill.intervalSeconds, pressSeconds: skill.pressSeconds, cadence: true, ...(skill.chargesPerSecond ? { chargesPerSecond: skill.chargesPerSecond } : {}), text: `pressed every ${round(skill.intervalSeconds)} s (${skill.reason}); no press time is taken from another skill (${enabled ? "no Main Skill" : "the press switch is off"})` });
    }
    // Hold or Main Skill Never is the user's choice: the Main Skill (the filler) takes no manual press with the press switch off too.
    if (off && mainKey && main?.kind !== "free" && !rotation.has(mainKey)) rotation.set(mainKey, { share: triggerCastShare(inputs, mainKey), timeBound: main?.timeBound !== false, text: off });
    return rotation.size ? { bySetup: rotation, assumptions: [], share: off && mainKey && main?.kind !== "free" ? 0 : 1, busy: 0, skills: user } : null;
  }
  const nameOf = (key) => setups.find((setup) => setup.setupKey === key)?.name || key;
  let skills = inputs?.skills;
  if (!skills) {
    if (!bySetup) return null;
    // The hit pass's facts alone (no first-pass inputs): the player-cast "cast" skills with manual uses.
    const pressedHits = [...bySetup].filter(([, facts]) => facts?.press?.model === "cast" && facts.press.manualUsesPerSecond > 0 && !facts.press.triggered);
    if (!pressedHits.some(([key]) => key === mainKey) || pressedHits.length < 2) return null;
    skills = pressedHits.filter(([key]) => key !== mainKey).map(([key, facts]) => {
      const press = facts.press, setup = setups.find((item) => item.setupKey === key);
      const useTime = Number(press.useTimeSeconds) || 0;
      const pressSeconds = useTime;
      const useNote = `${round(useTime)} s use time`;
      if ((Number(press.cooldownSeconds) || 0) > useTime + 1e-9) return { key, name: nameOf(key), kind: "pressed", intervalSeconds: 1 / press.manualUsesPerSecond, pressSeconds, useNote, reason: `on its ${round(press.cooldownSeconds)} s cooldown` };
      if (press.demolisherEverySeconds > 0) return { key, name: nameOf(key), kind: "pressed", demolisher: true, intervalSeconds: press.demolisherReadySeconds ?? press.demolisherEverySeconds, pressSeconds, useNote, reason: "once per Demolisher Charge" };
      return { key, name: nameOf(key), kind: "split", reason: "no cooldown: keeps its own rate beside the Main Skill and takes none of its time" };
    });
  }
  const rotation = new Map(), assumptions = [];
  const mainName = nameOf(mainKey);
  let busy = 0;
  const parts = [];
  for (const skill of skills.filter((item) => item.kind === "pressed")) {
    const share = skill.pressSeconds / skill.intervalSeconds;
    busy += share;
    const text = skill.userSet === "hold" ? `held (Config tab, Skill use): pressed every ${round(skill.intervalSeconds)} s (${skill.useNote}); ${mainName} is not pressed by hand`
      : `pressed every ${round(skill.intervalSeconds)} s (${skill.reason}), ${round(skill.pressSeconds)} s a press (${skill.useNote}): ${round(share * 100)}% of your time; ${mainName} takes the rest (rotation estimate, provisional)`;
    // A Demolisher proc's and a Mobility attack's own rate follow the press interval (the skill-hit model reads pressEverySeconds; user
    // decision 2026-11-08 for the Mobility attack); the other pressed skills keep their models' cadence, which the press interval matches.
    if (skill.demolisher || skill.cadence) rotation.set(skill.key, { pressEverySeconds: skill.intervalSeconds, pressSeconds: skill.pressSeconds, text, ...(skill.cadence ? { cadence: true } : {}), ...(skill.chargesPerSecond ? { chargesPerSecond: skill.chargesPerSecond } : {}), ...(skill.demolisher ? { onCharge: true } : {}) });
    parts.push(`${skill.name} every ${round(skill.intervalSeconds)} s (${round(share * 100)}%)`);
    assumptions.push({ id: `pressRotation:${skill.key}`, value: round(share), text: `${skill.name}: pressed every ${round(skill.intervalSeconds)} s, ${round(share * 100)}% of your time (${skill.reason}; ${skill.useNote}; rotation estimate, provisional).` });
  }
  // A Mobility skill not pressed under the damage-window rule (user decision 2026-11-23): its hits get a share of 0 of their manual rate (the
  // skill-hit model's rotation share), so they deal nothing; src/planner.js leaves its damage over time out the same way.
  for (const skill of skills.filter((item) => item.notPressed)) rotation.set(skill.key, { share: 0, notPressed: true, text: `not pressed: ${skill.reason}` });
  // The Main Skill with a press entry of its own (not the filler) under Hold or Never: its manual presses off, its triggered uses kept.
  for (const skill of skills.filter((item) => item.manualOff)) rotation.set(skill.key, { share: triggerCastShare(inputs, skill.key), text: skill.reason });
  const off = mainManualOff(inputs, mainKey);
  if (off && main?.kind !== "free") {
    // Hold or Main Skill Never (user decision 2026-12-20): the filler takes no manual press, whatever time is left.
    rotation.set(mainKey, { share: triggerCastShare(inputs, mainKey) * Math.max(0, 1 - busy), text: off, timeBound: main?.timeBound !== false });
    if (inputs?.held) assumptions.unshift({ id: "pressRotation", value: 0, text: `${mainName}: ${off} (Config tab, Skill use).` });
    const free = skills.filter((item) => ["triggered", "held", "notNeeded"].includes(item.kind) && !item.manualOff && !item.heldOff);
    if (free.length) assumptions.push({ id: "pressRotation:free", value: free.map((item) => item.name).join(", "), text: `Not pressed during the fight: ${free.map((item) => `${item.name} (${item.reason})`).join("; ")}.` });
    return { bySetup: rotation, assumptions, share: 0, busy: round(busy), skills };
  }
  const share = Math.max(0, 1 - busy);
  if (busy > 0 && main?.kind === "free") {
    assumptions.unshift({ id: "pressRotation", value: 1, text: `Other active skills pressed on the dummy: ${parts.join("; ")}; ${mainName} is not cast by you (${main.reason || "triggered"}), so it loses no time (rotation estimate, provisional).` });
  } else if (busy > 0) {
    const mainText = `${round(share * 100)}% of the action time (the other pressed skills take ${round(Math.min(1, busy) * 100)}%: ${parts.join("; ")}; rotation estimate, provisional)`;
    rotation.set(mainKey, { share, text: mainText, timeBound: main?.timeBound !== false });
    assumptions.unshift({ id: "pressRotation", value: round(share), text: `Other active skills pressed on the dummy: ${mainName} keeps ${round(share * 100)}% of your time; ${parts.join("; ")} (rotation estimate, provisional).` });
  }
  // The filler is the Sentry cast again for a recent Sentry cast (recastForSentryCast): its casts come every few seconds instead of when it runs out, as
  // often as the time the other presses leave allows, and the skills that share your time with it lose what those casts take.
  const recast = inputs?.sentryRecast?.main && inputs.sentryRecast.key === mainKey && share > 0 ? inputs.sentryRecast : null;
  if (recast) {
    const every = Math.max(recast.intervalSeconds, recast.pressSeconds / share), taken = recast.pressSeconds / every;
    rotation.set(mainKey, { pressEverySeconds: every, pressSeconds: recast.pressSeconds, share, timeBound: false, text: `pressed every ${round(every)} s (${SENTRY_RECAST_REASON}), ${round(recast.pressSeconds)} s a press (${recast.useNote}): ${round(taken * 100)}% of your time (rotation estimate, provisional)` });
    for (const skill of skills.filter((item) => item.kind === "split")) rotation.set(skill.key, { share: Math.max(0, 1 - taken), beside: true, text: `${round((1 - taken) * 100)}% of its own rate: ${mainName}'s casts every ${round(every)} s take the rest (rotation estimate, provisional)` });
    assumptions.push({ id: `pressRotation:${mainKey}`, value: round(taken), text: `${mainName}: pressed every ${round(every)} s, ${round(taken * 100)}% of your time (${SENTRY_RECAST_REASON}; ${recast.useNote}; rotation estimate, provisional).` });
  }
  const unresolved = recast ? [] : skills.filter((item) => item.kind === "split");
  if (unresolved.length) assumptions.push({ id: "pressRotation:unresolved", value: unresolved.map((item) => item.name).join(", "), text: `${unresolved.map((item) => item.name).join(", ")}: no press interval is derived from its effects, so it keeps its own rate beside ${mainName} and takes none of its action time (provisional).` });
  const free = skills.filter((item) => ["triggered", "held", "notNeeded"].includes(item.kind) && !item.heldOff && !item.manualOff);
  if (free.length && (busy > 0 || inputs)) assumptions.push({ id: "pressRotation:free", value: free.map((item) => item.name).join(", "), text: `Not pressed during the fight: ${free.map((item) => `${item.name} (${item.reason})`).join("; ")}.` });
  return rotation.size || assumptions.length ? { bySetup: rotation, assumptions, share: busy > 0 && main?.kind !== "free" ? share : 1, busy: round(busy), skills } : null;
}

/**
 * The press inputs of a finished second pass (src/planner.js measureRates): `given` with its times at that pass's own hits (`measured`, collectPressInputs
 * again on them). How each skill is pressed stays as the measuring pass found it: only an entry of the same kind takes the new use time, cooldown and
 * interval. The held skill's whole frames come from its own final hit, which holds what the measuring pass does not (the Realm of Mercury's Attack Speed).
 */
export function pressInputsAtFinalHits(given, measured, skillHits = []) {
  if (!given) return given;
  const now = new Map((measured?.skills || []).map((entry) => [entry.key, entry]));
  const same = (a, b) => b && ["kind", "userSet"].every((key) => a[key] === b[key]) && ["notPressed", "cadence", "demolisher"].every((key) => Boolean(a[key]) === Boolean(b[key]));
  const inputs = { ...given, ...(given.sentryRecast && measured?.sentryRecast?.key === given.sentryRecast.key ? { sentryRecast: measured.sentryRecast } : {}), skills: (given.skills || []).map((entry) => entry.userSet !== "hold" && same(entry, now.get(entry.key)) ? now.get(entry.key) : entry) };
  const hit = given.held && skillHits.find((item) => castOnDummy(item) && item.setupKey === given.held.key), useSeconds = Number(hit?.rate?.effectiveUseTimeSeconds) || 0;
  return useSeconds > 0 ? withHeldUseTime(inputs, useSeconds, Number(hit.rate.effectiveCooldownSeconds) || 0, hit) : inputs;
}
