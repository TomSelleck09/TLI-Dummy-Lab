// Which lines of an item are corroded, for every gear kind (user request 2026-12-14): the tooltip, the preview card and the crafter card
// draw them in the corroded purple (styles.css: .corrosion-affix, .craft-card-corroded).
import { isCorrodedTier } from "./affix-tier-eligibility.js";

/** Whether an item's crafted affix slot (0–5) holds a corroded tier: T0+, or a grafted line's corroded form. */
export const slotCorroded = (item, index) => isCorrodedTier(item?.craftAffixTierIds?.[index]);

/**
 * Whether a displayed line is corroded. entry: { index (its place in item.modifiers), tone, tier }: marked by its section (a corrosion
 * implicit, an Aember line, a corroded slot), named by corrodedModifierIndices (a legendary's corroded form), or read at a corroded tier.
 */
export const isCorrodedLine = (item, entry) => entry?.tone === "corrosion" || isCorrodedTier(entry?.tier) || (item?.corrodedModifierIndices || []).includes(entry?.index);

/** The tier chips with the corroded tier (T0+) marked `corroded` and titled so, in the order given. */
export const markCorrodedChips = (chips, corrodedTitle = "Corroded") =>
  (chips || []).map((chip) => (isCorrodedTier(chip.tier) ? { ...chip, corroded: true, title: corrodedTitle } : chip));
