// The per-attribute pool lines' reading (unification step 2, slice 2.4; src/stat-pool.js line producer "perAttributePool"). A leaf module:
// src/effective-hp.js (the legacy reader, perAttributePoolLines) and src/stat-pool.js (the pool's memoised producer) both import it, and it
// imports nothing that reaches either.
//
// "+2 Max Energy Shield per 5 Intelligence" (Magister): game affix 101140081 is a node 114 conversion (Intelligence → Max
// Energy Shield, p1 per p0, no step and no limit), so it is linear. The same shape for Life / Mana and the other attributes:
// "+1 Max Life per 5 Strength" / "+4 Max Life per 10 Strength" (record 556017: node 114 from Strength, fromMod 5, into Max Life flat,
// attr 1001) and "+1 Mana per 6 Intelligence" (record 101140065: from Intelligence into Max Mana flat, attr 1301; the text has no
// "Max"). Both have no GetFloorInt, so linear (indirect-stat remediation F2, 2026-11-22).
import { normalizePercentageText } from "./percentage-text.js";

export const PER_ATTRIBUTE = /^\+?(\d+(?:\.\d+)?) (?:Max )?(Life|Energy Shield|Mana) per (\d+(?:\.\d+)?) (Strength|Dexterity|Intelligence)$/i;
export const PER_ATTRIBUTE_POOL_KEY = Object.freeze({ life: "maxLife", "energy shield": "maxEnergyShield", mana: "maxMana" });
// "Adds X% of Max Mana / Sealed Mana / Sealed Life as Energy Shield[, up to N]" (records 101140029, 421185952, 529923, 893215744): node 119 from
// stat source 93 / 40 / 39 into attr 1601 mod 1 (flat, so under the Energy Shield and Defense percentages) at X ÷ 100, no GetFloorInt; "up to"
// limits the flat write. The client's source evaluator (0x141f623c0, static): 93 is the Mana pool's own maximum, the amount before sealing (the
// sealing share divides by the same field); 39 and 40 are min(maximum, sealed amount) in whole points.
export const POOL_AS_ENERGY_SHIELD = /^Adds (\d+(?:\.\d+)?)% of (Max Mana|Sealed Mana|Sealed Life) as Energy Shield(?:, up to \+?(\d+(?:\.\d+)?))?$/i;
const POOL_AMOUNT_KEY = Object.freeze({ "max mana": "maxMana", "sealed mana": "sealedMana", "sealed life": "sealedLife" });
/** The amounts those lines read: the full Max Mana, and Mana and Life sealed in whole points (percents of the full pools). */
export function energyShieldPoolAmounts({ maxMana = 0, maxLife = 0, manaSealedPercent = 0, lifeSealedPercent = 0 } = {}) {
  const sealed = (max, percent) => Math.floor(max * Math.max(0, Math.min(100, Number(percent) || 0)) / 100 + 1e-9);
  return { maxMana, sealedMana: sealed(maxMana, manaSealedPercent), sealedLife: sealed(maxLife, lifeSealedPercent) };
}
/** A leading "[Core]" label or "Name: " prefixes dropped before a line is matched (src/effective-hp.js's line readers). */
export const stripName = (text) => text.replace(/^\[[^\]]+\]\s*/, "").replace(/^(?:[A-Z][\w' ]+: )+(?=[+-]?\d|Immune)/, (prefix) => /\bbase effect of\b/i.test(prefix) ? prefix : "");
const round = (value, places = 3) => Math.round(value * 10 ** places) / 10 ** places;

/**
 * One line's per-attribute reading, before its multiplier and the attribute total: { pool, amount, per, attribute, attributeKey } (pool
 * the stat key: maxLife / maxEnergyShield / maxMana), or { pool: "maxEnergyShield", percent, from, fromKey, cap } for a share of a pool added
 * as Energy Shield, else null. A derived line is never read (perAttributePoolLines' own filter).
 */
export function perAttributeLineReading(line) {
  if (!line || line.origin === "derived") return null;
  const text = stripName(normalizePercentageText(String(line.text || "")).replace(/\s+/g, " ").trim());
  const share = text.match(POOL_AS_ENERGY_SHIELD);
  if (share) return { pool: "maxEnergyShield", percent: Number(share[1]), from: share[2], fromKey: POOL_AMOUNT_KEY[share[2].toLowerCase()], cap: share[3] === undefined ? null : Number(share[3]) };
  const match = text.match(PER_ATTRIBUTE);
  if (!match) return null;
  return { pool: PER_ATTRIBUTE_POOL_KEY[match[2].toLowerCase()], amount: Number(match[1]), per: Number(match[3]), attribute: match[4], attributeKey: match[4].toLowerCase() };
}
/** A list's readings, fresh, in list order: [{ line, entry }]. */
export const perAttributeReadings = (modifierTexts = []) => modifierTexts.map((line) => ({ line, entry: perAttributeLineReading(line) })).filter((item) => item.entry);
/** perAttributePoolLines' arithmetic over readings: attribute × amount ÷ per × multiplier (or the pool share, at `amounts`), its text and value, in list order per pool. */
export function perAttributeFromReadings(readings = [], totals, amounts = null) {
  const out = { maxLife: [], maxEnergyShield: [], maxMana: [] };
  for (const { line, entry } of readings) {
    const multiplier = Number.isFinite(line.multiplier) ? line.multiplier : 1;
    if (entry.fromKey) {
      const held = Number(amounts?.[entry.fromKey]) || 0, value = Math.min(entry.cap ?? Infinity, held * entry.percent / 100 * multiplier);
      out[entry.pool].push({ source: line.source, text: `${line.text} → ${round(value, 3)} (${entry.from} ${round(held, 2)})`, value });
      continue;
    }
    const attribute = totals.byKey[entry.attributeKey]?.value || 0;
    const value = attribute * entry.amount / entry.per * multiplier;
    out[entry.pool].push({ source: line.source, text: `${line.text} → ${round(value, 3)} (${round(attribute, 2)} ${entry.attribute}, linear)`, value });
  }
  return out;
}
