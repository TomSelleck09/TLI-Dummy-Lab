// Editing a stored legendary in the Craft Legendary card editor (user decision 2026-12-08: the inventory's Edit opens the same
// card the legendaries are crafted in, not the old "Inventory item" editor).
//
// Two pure halves, so the round trip is testable without the browser:
// - legendaryCardEditState(item, source) reads an item into the card's choices: each catalog line the item carries with its
//   Normal / Corroded form, its "<Random …>" roll, its tier, Folklore's ring option, the template it matches and its roll values.
//   An item whose carried line matches no template the card can show is not representable (`unrepresentable` names the lines);
//   the caller keeps the old editor for it, a named fallback.
// - legendaryItemFromCardEdit(item, state, edits) writes the card back over a copy of the item. Only what the user touched
//   changes: an untouched line keeps its stored text and corrosion flag (a slider may not hold the stored number exactly), an
//   unchanged Energy, item level, Belt Blend, TOWER Sequence or Corrosion Implicit is not written, and every field the card does not
//   control (implicitModifiers, ids, flags, aemberSource, …) is kept. With no edits the result deep-equals the item.
import { applyLegendaryEditorEdits, editableLegendarySlots, legendaryEditorModel, legendaryTierForText, rollValuesFromText } from "./legendary-editor-model.js";
import { placeholderOption, placeholderOptionForText, placeholderOptionTemplate, placeholderPool } from "./legendary-placeholder-pools.js";
import { folkloreRingModifier, folkloreRingOptionFromModifiers } from "./legendary-ring-options.js";
import { legendaryTierTemplate } from "./legendary-affix-tiers.js";
import { corrodedLinesFor } from "./legendary-corroded-lines.js";
import { normalizePercentageText } from "./percentage-text.js";

const FOLKLORE = "Folklore_of_Locking_Fingers";
const placeholderText = (text) => /^<[^>]+>$/.test(String(text || "").trim());

/** The template a catalog line shows under the card's choices (the Craft Legendary card's own rule). */
export function legendaryLineTemplate(source, index, { corroded = false, placeholderId, tier, ring = "left" } = {}, corrodedLines = corrodedLinesFor(source)) {
  const choice = placeholderOption(source.id, index, placeholderId);
  if (choice) return placeholderOptionTemplate(choice, corroded);
  if (source.id === FOLKLORE && index === 2) return folkloreRingModifier(ring, corroded);
  const tierTemplate = corroded ? null : legendaryTierTemplate(source.id, index, tier);
  if (tierTemplate) return tierTemplate;
  return corroded ? (corrodedLines[index] || source.modifiers[index]) : source.modifiers[index];
}

/**
 * A stored line's roll values on `template`, or null. A clause-leading range that spans zero ("(-20–40) % Blur Effect") is written
 * with its sign ("+38% Blur Effect", the card's own resolveModifierRolls rule), which the template does not show.
 */
export function lineRollValues(template, text) {
  const values = rollValuesFromText(template, text);
  if (values || !/^\s*\(/.test(String(template)) || !/^\s*\+/.test(String(text || ""))) return values;
  return rollValuesFromText(template, String(text).replace(/^\s*\+/, ""));
}

/**
 * The card's starting state for a stored legendary item.
 * specialTexts: the item's non-catalog special lines (Belt Blend, TOWER Sequence, beltBlendModifiers), kept out of the alignment.
 * Returns { sourceId, model, ring, lines: Map(catalogIndex -> { position, text, corroded, placeholderId, tier, template, values }),
 * editableIndexes, corroded (Set of catalog indexes), placeholderChoices (Map), tierChoices (Map), representable, unrepresentable }.
 */
export function legendaryCardEditState(item, source, { specialTexts = [] } = {}) {
  const corrodedLines = corrodedLinesFor(source);
  const model = legendaryEditorModel(item, source, { corrodedLines, specialTexts });
  const ring = folkloreRingOptionFromModifiers(item?.legendaryModifiers || item?.modifiers);
  const lines = new Map(), unrepresentable = [];
  for (const slot of model.slots) {
    if (slot.position < 0) continue;
    const corroded = Boolean(slot.corroded);
    const placeholderId = placeholderOptionForText(source.id, slot.catalogIndex, slot.text, corroded)?.option.id;
    const tier = corroded ? null : legendaryTierForText(source, slot.catalogIndex, slot.text);
    const choices = { corroded, placeholderId, tier, ring };
    const template = legendaryLineTemplate(source, slot.catalogIndex, choices, corrodedLines);
    const values = lineRollValues(template, slot.text);
    lines.set(slot.catalogIndex, { position: slot.position, text: slot.text, corroded, placeholderId, tier, template, values });
    if (!values) unrepresentable.push({ catalogIndex: slot.catalogIndex, text: slot.text, template });
  }
  const editableIndexes = editableLegendarySlots(model, source).map((slot) => slot.catalogIndex);
  return {
    sourceId: source.id, model, ring, lines, editableIndexes,
    corroded: new Set([...lines].filter(([, line]) => line.corroded).map(([index]) => index)),
    placeholderChoices: new Map([...lines].filter(([, line]) => line.placeholderId).map(([index, line]) => [index, line.placeholderId])),
    tierChoices: new Map([...lines].filter(([, line]) => line.tier).map(([index, line]) => [index, line.tier])),
    representable: !unrepresentable.length,
    unrepresentable
  };
}

/**
 * The item after the card's edits, on a copy (the item itself is never changed).
 * edits.lines: Map(catalogIndex -> { text, corroded }) for the lines the user touched (a placeholder still "<Random …>" is skipped);
 * edits.level / edits.energy: the fields' values (written only when they differ from the item's);
 * edits.beltBlend / edits.towerSequence: { id, from, to } when the choice changed (from / to: the old and new lines);
 * edits.corrosionModifiers: the Corrosion Implicit's (or Aember) lines when the user touched them.
 */
export function legendaryItemFromCardEdit(item, state, edits = {}) {
  const next = structuredClone(item);
  const touched = new Map([...(edits.lines || new Map())].filter(([, line]) => line && line.text && !placeholderText(line.text)));
  const specials = [edits.beltBlend, edits.towerSequence].filter(Boolean).map(({ from, to }) => ({ from, to }));
  if (touched.size || specials.some(({ from, to }) => (from || "") !== (to || ""))) {
    const texts = new Map([...state.lines].map(([index, line]) => [index, line.text]));
    const corrodedCatalog = new Set(state.corroded);
    for (const [index, line] of touched) { texts.set(index, line.text); if (line.corroded) corrodedCatalog.add(index); else corrodedCatalog.delete(index); }
    Object.assign(next, applyLegendaryEditorEdits(item, state.model, { texts, corrodedCatalog, specials }));
  }
  if (edits.beltBlend) { if (edits.beltBlend.id) next.beltBlendId = edits.beltBlend.id; else delete next.beltBlendId; }
  if (edits.towerSequence) { if (edits.towerSequence.id) next.towerSequenceId = edits.towerSequence.id; else delete next.towerSequenceId; }
  if (Number.isFinite(edits.level) && edits.level !== (item.level ?? 100)) next.level = edits.level;
  if (Number.isFinite(edits.energy) && edits.energy !== (item.energy ?? 0)) next.energy = edits.energy;
  if (Array.isArray(edits.corrosionModifiers)) {
    const lines = edits.corrosionModifiers.filter(Boolean), before = (item.corrosionModifiers || []).filter(Boolean);
    if (lines.length !== before.length || lines.some((line, i) => line !== before[i])) {
      if (lines.length) next.corrosionModifiers = lines; else if ("corrosionModifiers" in item) next.corrosionModifiers = []; else delete next.corrosionModifiers;
    }
  }
  return next;
}

/** True when the line can take a "<Random …>" roll on the card (an item may lack it; editableLegendarySlots shows it). */
export const cardLineHasPlaceholderPool = (sourceId, index) => Boolean(placeholderPool(sourceId, index));

// A template's "(min–max)" ranges filled with `values`, as the card writes a rolled line (shared with src/app.js). A clause-leading
// range that spans zero ("(-1–1) Main Skill Level") carries no sign of its own: a positive roll is written "+N" so the signed
// readers see it.
export function resolveModifierRolls(template, values) {
  let index = 0;
  return template.replace(/\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g, (match, low, high, offset, whole) => {
    const value = String(values[index++]);
    return Number(low) <= 0 && Number(value) > 0 && !/^[+-]/.test(value) && (offset === 0 || /\n\s*$/.test(whole.slice(0, offset))) ? `+${value}` : value;
  }).replace(/(\d)\s+%/g, "$1%");
}

/**
 * One card line read back: null when it still shows the stored line (same template and form, the same roll numbers: a slider
 * snapped to its step reads the stored number again only when it was on the grid), else { text, corroded } for the writer.
 * stateLine: the line from legendaryCardEditState (undefined for a line the item lacks); shown: { template, corroded, values }.
 */
export function legendaryCardLineEdit(stateLine, { template, corroded, values = [] }) {
  if (stateLine && stateLine.values && template === stateLine.template && Boolean(corroded) === stateLine.corroded
    && values.length === stateLine.values.length && values.every((value, i) => Number(value) === stateLine.values[i])) return null;
  const text = values.length ? resolveModifierRolls(template, values) : normalizePercentageText(template);
  return { text, corroded: Boolean(corroded) };
}
