// Config → "Skill use" hint (user decision 2026-12-20, "build both settings"): a self-pressed Mobility skill whose triggered effects deal more than
// half of the build's sustained damage is probably held down in play (Rosa holding Groundshaker so Banishment's Shadow Strike Bonus Effect casts
// Frost Spike), so its row shows "Played by holding <skill>? Choose Hold." A suggestion only: nothing here changes the calculation, and the
// planner never sets Hold by itself. The triggered effects a press of the skill drives, read from the planner result:
//   - Banishment: Shadow Strike ("Triggers the Main Shadow Strike Skill N times when casting an Attack Mobility Skill", record 151352640): the
//     Main Skill's triggered uses up to N × the Attack Mobility skills' cast instances, each skill its share of them, at the Main Skill's damage
//     per use (its sustained DPS ÷ its uses);
//   - an item's "Triggers … when using a Mobility Skill" hit stream (item-trigger hits whose line has event "mobility"): split over the pressed
//     Mobility skills by their presses.
import { SHADOW_STRIKE_TRIGGER_LINE, isAttackMobility } from "./main-skill-retriggers.js";
import { parseItemTrigger } from "./item-triggered-skills.js";
import { skillTagsWithSupportChanges } from "./support-compatibility.js";

export const SKILL_USE_HOLD_HINT_SHARE = 0.5;
const normalize = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const hitDps = (hit) => Number(hit?.combat?.dps) || 0;
const instances = (hit) => Math.max(0, (Number(hit?.rate?.usesPerSecond) || 0) - (Number(hit?.rate?.usesBySource?.multistrikeRepeat) || 0));

/** The build's sustained damage the share is taken of (the damage paths' total, else the modeled skill hits'). */
export function sustainedTotal(planner) {
  const total = Number(planner?.damagePaths?.sustained?.totalDps);
  if (total > 0) return total;
  return (planner?.skillHits || []).filter((hit) => hit?.modeled).reduce((sum, hit) => sum + hitDps(hit), 0);
}

/**
 * The triggered damage each pressed Mobility skill drives: Map setupKey → { dps, share, total, sources }. `pressedKeys` the Mobility skills the
 * rows list as pressed by you (Auto or Every; a held one needs no hint).
 */
export function mobilityTriggeredDamage(planner, pressedKeys = []) {
  const result = new Map();
  const keys = new Set(pressedKeys);
  if (!planner || !keys.size) return result;
  const setups = planner.activation?.setups || [];
  const hits = (planner.skillHits || []).filter((hit) => hit?.modeled);
  const total = sustainedTotal(planner);
  const add = (key, dps, source) => {
    if (!(dps > 0)) return;
    const entry = result.get(key) || { dps: 0, sources: [] };
    entry.dps += dps; entry.sources.push(source);
    result.set(key, entry);
  };
  const lines = (planner.modifierTexts || []).filter((line) => line.origin !== "derived" && !line.lineEffect);
  // Banishment: Shadow Strike.
  const shadow = lines.map((line) => normalize(line.text).match(SHADOW_STRIKE_TRIGGER_LINE)).find(Boolean);
  const main = planner.mainSkill?.setupKey ? hits.find((hit) => hit.setupKey === planner.mainSkill.setupKey) : null;
  if (shadow && main && (main.notes || []).some((note) => /Triggers the Main Shadow Strike Skill/.test(note))) {
    const count = Number(shadow[1]) || 0;
    const mobility = hits.filter((hit) => hit.setupKey !== main.setupKey && isAttackMobility(skillTagsWithSupportChanges((setups.find((setup) => setup.setupKey === hit.setupKey)?.tags) || hit.profile?.tags || [], setups.find((setup) => setup.setupKey === hit.setupKey) || {})));
    const casts = mobility.reduce((sum, hit) => sum + instances(hit), 0);
    const mainUses = Number(main.rate?.usesPerSecond) || 0, triggered = Number(main.rate?.usesBySource?.triggered) || 0;
    const driven = Math.min(triggered, count * casts);
    if (casts > 0 && mainUses > 0 && driven > 0) {
      for (const hit of mobility) if (keys.has(hit.setupKey)) add(hit.setupKey, hitDps(main) * driven / mainUses * instances(hit) / casts, "Banishment: Shadow Strike");
    }
  }
  // Item triggers on a Mobility use.
  const pressed = hits.filter((hit) => keys.has(hit.setupKey));
  const presses = pressed.reduce((sum, hit) => sum + instances(hit), 0);
  for (const hit of hits) {
    const match = String(hit.setupKey || "").match(/^item-trigger:(\d+):/);
    if (!match || !(presses > 0)) continue;
    const trigger = parseItemTrigger(lines[Number(match[1])]?.text);
    if (trigger?.event !== "mobility") continue;
    for (const own of pressed) add(own.setupKey, hitDps(hit) * instances(own) / presses, lines[Number(match[1])].source || hit.name);
  }
  for (const entry of result.values()) { entry.total = total; entry.share = total > 0 ? entry.dps / total : 0; }
  return result;
}

/** Whether a row gets the hint: its triggered share is above half of the sustained damage. */
export const holdHintApplies = (entry) => Boolean(entry) && entry.share > SKILL_USE_HOLD_HINT_SHARE;
