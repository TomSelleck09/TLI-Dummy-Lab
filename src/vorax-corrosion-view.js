// The Vorax crafter's corrosion controls (user report 2026-12-14, "Can't do corrosions on vorax affixes"; the rules: src/affix-tier-eligibility.js
// isCorrodedTier, src/vorax-legendary-pool.js). Pure parts, read by src/app.js: the selected slot's chips (T0+ first and marked as the
// corroded tier; a grafted line's Normal / Corroded forms), the rolls a form switch keeps, the tiers a typed value may pick, and the tier
// a saved affix opens on. A slot becomes corroded only by its chip: never by adding an affix or typing a value.
import { isCorrodedTier, isGraftTier } from "./affix-tier-eligibility.js";
import { markCorrodedChips } from "./corroded-line.js";
import { templateSlots } from "./craft-item-card.js";

const modifierRollRanges = (template) => templateSlots(template).filter((slot) => !slot.fixed);
const sameTier = (a, b) => String(a ?? "") === String(b ?? "");
const chipRank = (tier) => (String(tier) === "0+" ? -0.5 : Number(tier));

/** The tier chips of a Vorax slot's crafted affix, best first (T0+, T0, T1 …), its T0+ marked `corroded` and titled so. */
export function voraxTierChips(chips, corrodedTitle = "Corroded") {
  return markCorrodedChips([...(chips || [])].sort((a, b) => chipRank(a.tier) - chipRank(b.tier)), corrodedTitle);
}

/**
 * A grafted line's form chips: "Normal", then "Corroded" ("Corroded 1" and "Corroded 2" with two corroded forms, each chip titled by its
 * line). None for a line with one form only. t translates a label, lineText a line.
 */
export function graftFormChips(choices, { t = (text) => text, lineText = (text) => text } = {}) {
  const list = choices || [];
  if (list.length < 2) return [];
  const corroded = list.filter((choice) => isCorrodedTier(choice.tier));
  return list.map((choice) => {
    const place = corroded.indexOf(choice), several = corroded.length > 1;
    return { tier: choice.tier.tier, allowed: choice.allowed, form: true, corroded: place >= 0,
      label: t(place < 0 ? "Normal" : several ? `Corroded ${place + 1}` : "Corroded"), title: several ? lineText(choice.tier.template) : "" };
  });
}

/** The rolls of a line switched to another of its forms: each keeps its place between its ends. Null when the forms roll differently. */
export function carriedRolls(fromTemplate, toTemplate, values) {
  const from = modifierRollRanges(fromTemplate), to = modifierRollRanges(toTemplate);
  if (!to.length || from.length !== to.length || (values || []).length !== to.length) return null;
  return to.map((range, index) => {
    const old = from[index], value = Number(values[index]);
    const place = !Number.isFinite(value) || old.max === old.min ? 1 : Math.min(1, Math.max(0, (value - old.min) / (old.max - old.min)));
    const decimals = Math.max(...[range.min, range.max].map((end) => String(end).split(".")[1]?.length || 0));
    return Number((range.min + place * (range.max - range.min)).toFixed(decimals));
  });
}

/** The tiers a value typed into a Vorax slot may land on: a corroded slot or a graft line stays on its own, any other never turns corroded. */
export function typedTierChoices(choices, currentTier) {
  const current = (choices || []).filter((choice) => sameTier(choice.tier.tier, currentTier));
  return isCorrodedTier(currentTier) || isGraftTier(currentTier) ? current : (choices || []).filter((choice) => !isCorrodedTier(choice.tier));
}

/** A saved graft line's form: the stored one when it holds the saved text, else the form that does, else the stored or the normal one. */
export function storedGraftTier(family, storedTier, holdsText = () => true) {
  const tiers = family?.tiers || [], stored = tiers.find((tier) => sameTier(tier.tier, storedTier));
  return (stored && holdsText(stored) ? stored : tiers.find((tier) => holdsText(tier))) || stored || tiers[0] || null;
}
