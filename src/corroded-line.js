// Which lines of an item are corroded, for every gear kind (user request 2026-12-14): the tooltip, the preview card and the crafter card
// draw them in the corroded purple (styles.css: .corrosion-affix, .craft-card-corroded).
import { isCorrodedTier, raisedByCorrosion } from "./affix-tier-eligibility.js";
import { craftAffixCatalog } from "./craft-affix-catalog.js";

// The slot's family on a normal crafted item (craftAffixCatalog holds no Vorax type).
const slotFamily = (item, index) => { const id = item?.craftAffixFamilyIds?.[index], pools = id ? craftAffixCatalog[item.base] : null; return pools ? [...pools.prefix, ...pools.suffix].find((family) => family.id === id) : null; };
/** Whether an item's crafted affix slot (0–5) holds a corroded tier: T0+, a grafted line's corroded form, or a tier corrosion raised above the item level. */
export const slotCorroded = (item, index) => { const tier = item?.craftAffixTierIds?.[index]; return isCorrodedTier(tier) || Boolean(Number(item?.itemLevel) > 0 && raisedByCorrosion(slotFamily(item, index), tier, item.itemLevel)); };

/**
 * Whether a displayed line is corroded. entry: { index (its place in item.modifiers), tone, tier }: marked by its section (a corrosion
 * implicit, an Aember line, a corroded slot), named by corrodedModifierIndices (a legendary's corroded form), or read at a corroded tier.
 */
export const isCorrodedLine = (item, entry) => entry?.tone === "corrosion" || isCorrodedTier(entry?.tier) || (item?.corrodedModifierIndices || []).includes(entry?.index);

/** The tier chips with the corroded tier (T0+) marked `corroded` and titled so, in the order given. */
export const markCorrodedChips = (chips, corrodedTitle = "Corroded") =>
  (chips || []).map((chip) => (chip.corroded || isCorrodedTier(chip.tier) ? { ...chip, corroded: true, title: corrodedTitle } : chip));
