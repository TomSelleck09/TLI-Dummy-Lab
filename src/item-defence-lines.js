// Lines that write a defence on one equipped item (game node 321: the attribute is written on the item its filter names, not on you), so they
// raise that item's own Armor / Evasion / Energy Shield as its local "+X% gear Armor" lines do (src/character-stats.js). One reading for every
// record a catalog line carries (12 T Rosa Groundshaker audit F1, 2026-12-12; research/build-12t-groundshaker-audit-2026-12-12.md; before
// it only the chest wordings and Headless's two lines were read):
//   810999 / 200000244  "+X% (additional) Defense gained from Chest Armor": 4001 / 4002 / 1601, mod 3 / 4, condition 221 slot 4
//   200000430           "+X% Defense from Shield": the three, mod 3, condition 21 the Shield tag 5000611
//   200000245           "+X% additional Defense gained from Shield": the three, mod 4, condition 209 item type (1, 3, 11), a shield
//   103210003           "+X% Energy Shield gained from Shield": 1601, mod 3, the Shield tag
//   232734              "+X% Evasion gained from Chest Armor": 4002, mod 3, item type (1, 2, 14), a chest armor
//   11686325            "+X% Evasion gained from Helmet": 4002, mod 3, item type (1, 2, 15), a helmet
//   670064384           "+X% Defense gained from Helmets": the three, mod 3, a helmet
//   3666043             "+X% Defense from all Armor": the three, mod 3, the Shield tag, slot 4, slots 9 and 10, a helmet
//   911343744           "+X% additional Defense from Helmet, Gloves, and Boots": the three, mod 4, slots 1, 9 and 10
// Slot 1 is the helmet and 9 / 10 the gloves and boots (3666043 and 911343744 name the same pieces by text; no record tells 9 from 10).
// The two Dual Kismets' wordings are the same records (config_modifier 100350825 "670064384_-50_810999_100" and 100350826 "200000244_-100_911343744_30"):
// Headless "-50% Helmet Defense" / "+100% Chest Armor Defense", Heartless "-100% additional Chest Armor Defense" / "+30% additional Helmet, Glove,
// and Boot Defense".
// Mod 3 sums with the item's own increased (its local % lines): the 12 T and 3.5 T town panels' Total Armor 542,291 and 410,783; mod 4 is one factor
// per line. Game-only records with no catalog line (an Armor-only form whose text says "additional" but writes mod 3, 220374; boots, gloves,
// "for every piece of Other gear equipped") are not read. Test: tests/item-defence-lines.test.js compares every reading with its record.
import { normalizePercentageText } from "./percentage-text.js";
import { weaponHands, weaponTypeOf } from "./weapon-damage-model.js";
import { effectiveGearModifierTexts } from "./engine.js";

export const ITEM_DEFENCE_STATS = Object.freeze(["armor", "evasion", "maxEnergyShield"]);
const STATS = { defense: ITEM_DEFENCE_STATS, evasion: ["evasion"], "energy shield": ["maxEnergyShield"] };
const PIECES = {
  "chest armor": ["chest"], "chest armour": ["chest"], helmet: ["helmet"], helmets: ["helmet"], shield: ["shield"],
  "all armor": ["shield", "chest", "helmet", "gloves", "boots"], "all armour": ["shield", "chest", "helmet", "gloves", "boots"],
  "helmet, gloves, and boots": ["helmet", "gloves", "boots"], "helmet, glove, and boot": ["helmet", "gloves", "boots"]
};
const NUM = "([+-]?\\d+(?:\\.\\d+)?)";
const FROM_PIECE = new RegExp(`^${NUM}% (additional )?(Defense|Evasion|Energy Shield) (?:gained )?from (Chest Armou?r|Helmets?|Shield|all Armou?r|Helmet, Gloves, and Boots)$`, "i");
const PIECE_DEFENSE = new RegExp(`^${NUM}% (additional )?(Chest Armou?r|Helmet|Helmet, Glove, and Boot) (Defense)$`, "i");

/**
 * @param {string} text one modifier line
 * @returns {{ value: number, additional: boolean, stats: string[], pieces: string[] } | null} the line's value (before its rank multiplier), its
 *   bucket, the item defences it writes (character-stats keys) and the pieces it writes them on
 */
export function parseItemDefenceLine(text) {
  const clean = normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
  if (!/(?:Defense|Evasion|Energy Shield)/i.test(clean)) return null;
  const from = clean.match(FROM_PIECE), own = from ? null : clean.match(PIECE_DEFENSE);
  if (!from && !own) return null;
  const [, value, additional, first, second] = from || own;
  const [stat, piece] = from ? [first, second] : [second, first];
  return { value: Number(value), additional: Boolean(additional), stats: [...STATS[stat.toLowerCase()]], pieces: [...PIECES[piece.toLowerCase()]] };
}

/** The equipped, enabled items a piece name means ("shield": the off-hand item while it is a Shield). */
export function itemsOfPiece(piece, planner) {
  const disabled = planner?.state?.disabledEquipmentSlots || [];
  const slot = piece === "shield" ? "secondaryHand" : piece;
  return (planner?.equipment?.candidateItems || []).filter((item) => item?.slot === slot && !disabled.includes(slot) && (piece !== "shield" || weaponHands(weaponTypeOf(item)) === "shield"));
}

const GEAR_DEFENCE = { armor: /\d gear Armou?r\b/i, evasion: /\d gear Evasion\b/i, maxEnergyShield: /\d gear Energy Shield\b/i };
/** The defences of a parsed line that an equipped piece it names has (its own flat "+N gear Armor" …): what the line raises; [] when none. */
export function defencesRaised(parsed, planner) {
  const texts = parsed.pieces.flatMap((piece) => itemsOfPiece(piece, planner)).flatMap((item) => effectiveGearModifierTexts(item)).map((text) => normalizePercentageText(String(text ?? "")));
  return parsed.stats.filter((stat) => texts.some((text) => GEAR_DEFENCE[stat].test(text)));
}
