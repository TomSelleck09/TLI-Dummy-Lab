// A Vorax item's grafted Legendary affixes are off while the Legendary they come from is worn (a player's report, 2026-12-29;
// research/vorax-graft-same-legendary-2026-12-29.md). The game's own text on every "Organ: <Legendary>" (item_base|description2 38xxxx,
// SS14 language table): "Used during Grafting to add affixes related to [<Legendary>]. Legendary affixes on Vorax gear will not take effect
// when that corresponding Legendary gear is equipped." So every graft of that Legendary is off, whichever affix the worn copy rolled; the
// Vorax item's other affixes stay. Worn means in an enabled slot (not an Inventory copy, a switched-off slot or a Weapon 2 a two-hander blocks).
//
// src/engine.js calculateEquipmentCandidate applies it once: `allItems` keep every line (the editors, the tooltip and the exports read them),
// `candidateItems`, which every reader of the calculation takes, lose the rows named here, and the result lists them in `inactiveGrafts`.
// Nothing stored changes, so the item is whole again when the Legendary comes off.
//
// Which Legendary a line comes from: the slot's stored family id (src/vorax-legendary-pool.js). A line without one (an old, hand-entered or
// partly read item) goes by a "<Legendary>: " lead, then by its wording and rolls against the graft lines of its base, unless a normal affix
// of the base reads the same (then it is taken as that). Several Legendaries fitting: the ones the item's other graft names (a Vorax item's
// Legendary affixes come from one Legendary); still several, and only some of them worn: the line stays on and is listed in `uncertainGrafts`.
import { voraxCraftingSs13 } from "./data/gear/vorax-crafting-ss13.generated.js";
import { beltBlendsSs13 } from "./data/gear/belt-blends-ss13.generated.js";
import { isGraftTier } from "./affix-tier-eligibility.js";
import { legendaryEntriesNamed, legendaryEntryForItem } from "./legendary-catalog.js";
import { legendaryModifierSignature } from "./legendary-modifier-signature.js";
import { voraxDonorEntry, voraxLegendaryAffixPool } from "./vorax-legendary-pool.js";

const RANGE = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)|-?\d+(?:\.\d+)?/g;
const blendText = new Map(beltBlendsSs13.map((blend) => [blend.id, blend.modifier]));
const bases = Object.keys(voraxCraftingSs13.legendaryDonors);
const plain = (text) => String(text ?? "").replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();

/** The Vorax base of an item ("Vorax Limb: Digits"), else null. */
export const voraxBase = (item) => [item?.base, item?.name].find((name) => bases.includes(name)) || null;
/** The catalog entry of a worn Legendary; a rare or Vorax item is none. */
const wornLegendary = (item) => (!item?.name || voraxBase(item) || (item.rarity && !["legendary", "captured"].includes(item.rarity)) ? null : legendaryEntryForItem(item));

// Whether a rolled line is a template's: the same words, each number in the template's range or equal to its fixed number.
function fits(template, line) {
  if (legendaryModifierSignature(plain(template)) !== legendaryModifierSignature(plain(line))) return false;
  const wanted = [...plain(template).matchAll(RANGE)].map(([text, low, high]) => (low === undefined ? [Number(text), Number(text)] : [Number(low), Number(high)]));
  const rolled = (plain(line).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  return wanted.length === rolled.length && wanted.every(([low, high], at) => rolled[at] >= Math.min(low, high) - 1e-9 && rolled[at] <= Math.max(low, high) + 1e-9);
}

const byBase = new Map();
// A base's graft lines: family id → catalog entry, and [{ signature, templates, entry }] for the lines read by their wording.
function graftLines(base) {
  if (!byBase.has(base)) {
    const entries = new Map(voraxCraftingSs13.legendaryDonors[base].map((donor) => [donor.id, voraxDonorEntry(donor)]));
    const rows = voraxLegendaryAffixPool(base).map((family) => ({ family, entry: entries.get(family.id.replace(/-mod-.*$/, "")) || null })).filter((row) => row.entry);
    const signatures = new Map();
    for (const { family, entry } of rows) for (const tier of family.tiers) for (const template of new Set([tier.template, ...tier.template.split("\n")])) { // an old item may hold a two-line affix as two rows
      const signature = legendaryModifierSignature(plain(template));
      signatures.set(signature, [...(signatures.get(signature) || []), { template, entry }]);
    }
    byBase.set(base, { byId: new Map(rows.map(({ family, entry }) => [family.id, entry])), signatures });
  }
  return byBase.get(base);
}
/** The Legendary of a stored graft family id, on any Vorax base. */
const entryOfFamily = (base, id) => (id ? [base, ...bases.filter((name) => name !== base)].map((name) => graftLines(name).byId.get(id)).find(Boolean) || null : null);
const unique = (entries) => [...new Map(entries.map((entry) => [entry.id, entry])).values()];
/** The Legendaries a line can come from by its wording. */
function entriesOfLine(base, line) {
  const own = (text) => unique((graftLines(base).signatures.get(legendaryModifierSignature(plain(text))) || []).filter((row) => fits(row.template, text)).map((row) => row.entry));
  const lead = /^([^:\n]+):\s+/.exec(String(line ?? "")), named = lead ? legendaryEntriesNamed(lead[1]) : [];
  if (!named.length) return own(line);
  const rolled = own(String(line).slice(lead[0].length)).filter((entry) => named.includes(entry));
  return rolled.length ? rolled : named;
}
const normalLine = (base, line) => {
  const pools = voraxCraftingSs13.affixes[base];
  return [...(pools?.prefix || []), ...(pools?.suffix || [])].some((family) => family.tiers.some((tier) => fits(tier.template, line)));
};

/** An item's grafted rows: [{ index (its place in item.modifiers), text, entries (the Legendaries it can come from) }]. */
export function voraxGraftRows(item) {
  const base = voraxBase(item), modifiers = item?.modifiers || [];
  if (!base) return [];
  const used = new Set(), rows = [];
  // A section's lines by their place: the crafted slots first, as the tooltip pairs them (src/app.js itemModifierSections).
  const take = (text) => { const index = modifiers.findIndex((line, at) => line === text && !used.has(at)); if (index >= 0) used.add(index); return index; };
  const ids = item.craftAffixFamilyIds || [];
  for (const [values, offset] of [[item.prefixModifiers, 0], [item.suffixModifiers, 3]]) {
    let position = 0; // the empty slots hold no line
    for (let slot = offset; slot < offset + 3; slot += 1) {
      if (!ids[slot]) continue;
      const text = values?.[position++], index = text ? take(text) : -1;
      if (index < 0) continue;
      const entry = entryOfFamily(base, ids[slot]);
      if (entry || item.craftAffixLegendary?.[slot] || isGraftTier(item.craftAffixTierIds?.[slot])) rows.push({ index, text, entries: entry ? [entry] : entriesOfLine(base, text) });
    }
  }
  for (const text of [...(item.implicitModifiers || []), ...(item.baseAffixModifiers || []), ...(blendText.has(item.beltBlendId) ? [blendText.get(item.beltBlendId)] : item.beltBlendModifiers || [])]) take(text);
  modifiers.forEach((text, index) => {
    if (used.has(index)) return;
    const entries = entriesOfLine(base, text);
    if (entries.length && (/^[^:\n]+:\s/.test(text) || !normalLine(base, text))) rows.push({ index, text, entries });
  });
  const named = new Set(rows.filter((row) => row.entries.length === 1).map((row) => row.entries[0].id));
  return rows.map((row) => { const shared = row.entries.length > 1 ? row.entries.filter((entry) => named.has(entry.id)) : []; return shared.length ? { ...row, entries: shared } : row; }).sort((a, b) => a.index - b.index);
}

/**
 * The grafts that are off with these items worn: { inactive, uncertain }, each [{ slot, itemId, index, text, legendary }]. `itemId` is the worn
 * item's Inventory id (its Inventory tile shows the same item). `disabledSlots`: the slots that count for nothing.
 */
export function voraxGraftsOff(items = [], disabledSlots = []) {
  const inactive = [], uncertain = [], worn = (items || []).filter((item) => item && !(disabledSlots || []).includes(item.slot));
  const vorax = worn.filter(voraxBase);
  if (!vorax.length) return { inactive, uncertain };
  const legendaries = new Set(worn.map((item) => wornLegendary(item)?.id).filter(Boolean));
  for (const item of vorax) for (const { index, text, entries } of voraxGraftRows(item)) {
    const off = entries.filter((entry) => legendaries.has(entry.id));
    if (!off.length) continue;
    (off.length === entries.length ? inactive : uncertain).push({ slot: item.slot, itemId: item.sourceInventoryId ?? null, index, text, legendary: off[0].name });
  }
  return { inactive, uncertain };
}

/** The item without its switched-off grafts (the same object when it has none). */
export function withoutInactiveGrafts(item, inactive) {
  const off = new Set(inactive.filter((graft) => graft.slot === item.slot).map((graft) => graft.index));
  return off.size ? { ...item, modifiers: item.modifiers.filter((_, index) => !off.has(index)) } : item;
}

// The worn item a tooltip shows: the equipped one (its slot) or the Inventory tile it was put on from (its id).
const sameItem = (graft, item) => (graft.itemId && (item?.sourceInventoryId || item?.id) ? graft.itemId === (item.sourceInventoryId || item.id) : graft.slot === item?.slot);
const reasonOf = (graft) => `Off while ${graft.legendary} is equipped`;
/** Why the item's row at `index` is off, "" when it is not. `equipment`: the planner's. */
export const inactiveGraftRowReason = (equipment, item, index) => { const graft = (equipment?.inactiveGrafts || []).find((entry) => entry.index === index && sameItem(entry, item)); return graft ? reasonOf(graft) : ""; };
/** The note on a row several Legendaries offer, one of them worn; "" for any other row. */
export const uncertainGraftRowReason = (equipment, item, index) => { const graft = (equipment?.uncertainGrafts || []).find((entry) => entry.index === index && sameItem(entry, item)); return graft ? `Counted: off in game if it was grafted from ${graft.legendary}, which is equipped` : ""; };
/** Why a line of the item is off, read by its text ("" when a row that is on holds it too). */
export function inactiveGraftReason(equipment, item, text) {
  const grafts = (equipment?.inactiveGrafts || []).filter((graft) => sameItem(graft, item));
  if (!grafts.length) return "";
  const holds = (row) => row === text || String(row).split(/\r?\n/).map(plain).includes(plain(text));
  const graft = grafts.find((entry) => holds(entry.text)), off = new Set(grafts.map((entry) => entry.index));
  return graft && !(item?.modifiers || []).some((row, index) => !off.has(index) && holds(row)) ? reasonOf(graft) : "";
}
