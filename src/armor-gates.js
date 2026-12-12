// Lines behind "Armor is no lower than N" (12 T Rosa Groundshaker audit D1, 2026-12-12; research/build-12t-groundshaker-audit-2026-12-12.md). Three
// records share the gate, node 300 "GetAttr(4001) >= p0" (operator 3, your Armor, not rounded), on one plain write each:
//   222266304 "+X% Elemental and Erosion Resistance when Armor is no lower than N" (5741 and 5401, mod 1: Forlorn Crystal)
//   692404    "When Armor is no lower than N, +X% Injury Buffer" (field 2006660)
//   103214    "When Armor is no lower than N, +X% Life Regeneration Speed" (1002, mod 1)
// The Armor is the one of the moment: the town panel reads the town Armor with the Auras at their town Aura Effect (the 12 T panel's resistances
// 29 / 41 / 29 / 60 hold the +18% at 542,291 Armor), the combat figures the combat Armor (src/combat-armor.js). Readers: src/resistance-model.js
// (settleArmorGates), the line resolver (src/line-conditions.js "armorAtLeast", `exact`), the town sheet (src/character-stats.js), the Life
// balance's Regeneration Speed (src/planner.js).
import { normalizePercentageText } from "./percentage-text.js";

const N = "(\\d+(?:\\.\\d+)?)";
const AFTER = new RegExp(`^(.+?) when Armou?r is no lower than ${N}$`, "i");
const BEFORE = new RegExp(`^When Armou?r is no lower than ${N} ?, (.+)$`, "i");

/** @returns {{ body: string, required: number } | null} the line's body and the Armor it needs */
export function armorGateClause(text) {
  const clean = normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
  const after = clean.match(AFTER), before = after ? null : clean.match(BEFORE);
  return after ? { body: after[1], required: Number(after[2]) } : before ? { body: before[2], required: Number(before[1]) } : null;
}

/** The sum of the gated "+X% <stat>" lines that hold at `armor` (a planner input read before the line resolver: the Life balance). */
export function armorGatedPercent(modifierTexts, stat, armor) {
  let sum = 0;
  for (const line of modifierTexts || []) {
    const gate = line.origin !== "derived" ? armorGateClause(line.text) : null;
    const match = gate?.body.match(/^([+-]?\d+(?:\.\d+)?)% (.+)$/);
    if (match && match[2].toLowerCase() === stat.toLowerCase() && armor >= gate.required) sum += Number(match[1]) * (Number.isFinite(line.multiplier) ? line.multiplier : 1);
  }
  return sum;
}
