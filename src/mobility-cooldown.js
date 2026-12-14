// Cooldown Recovery Speed written on the Mobility tag (buff effects census item 17, 2026-12-13): attribute 6007 on tag 6000010, so it reaches every Mobility
// skill's cooldown and no other. Records: 101010055 "+X% Cooldown Recovery Speed for Mobility Skills" (mod 3, p0 x GetEffectScale: gear, and Spell
// Aggression's buff 3421 at 7), 577532 "+X% additional Cooldown Recovery Speed for Mobility Skills" (mod 4, the same scale: Hasten's buff 3471 at 8) and
// Governance's 10369301 (buff 81616: mod 3, 2 a stack). Every reader of a Mobility skill's cooldown takes the lines here: the hit model's pool
// (src/skill-hit-model.js), a press or an Empower buff with no modeled hit (src/empower-buffs.js buffTiming).
import { normalizePercentageText } from "./percentage-text.js";

export const MOBILITY_COOLDOWN_LINE = /^([+-]?\d+(?:\.\d+)?)% (additional )?(?:Cooldown Recovery Speed for Mobility Skills|Mobility Skill Cooldown Recovery Speed)$/i;
const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

/** The build's Mobility-scoped Cooldown Recovery Speed lines, held-buff writes included: [{ source, text, value, additional }]. */
export function mobilityCooldownLines(modifierTexts = []) {
  return modifierTexts.flatMap((line) => {
    const match = clean(line.text).match(MOBILITY_COOLDOWN_LINE);
    const value = match ? Number(match[1]) * (line.multiplier ?? 1) : 0;
    return value ? [{ source: line.source, text: line.text, value, additional: Boolean(match[2]) }] : [];
  });
}
