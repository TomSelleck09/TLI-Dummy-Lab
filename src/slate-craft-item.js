// The slate the Divinity Slate crafter's controls give (2026-12-27): Add to Inventory and Save Changes write it, and the damage changes (src/damage-badges.js)
// ask with the same slate what one talent more, less or another one would do. Pure.

/**
 * tab: "craft" | "legendary" | "judgment" (a Nether King's Divinity); name: the god, the template, or "Nether King's Divinity: <type>"; values: the affix rows'
 * values in order, two fixed ones first ("" for an empty row); slots: a legendary's talent slots; copyRule: a copy slate's line; bonusEffect: Banishment's.
 */
export function craftedSlateItem({ id, tab, name, god, netherType = "", shape, rotation = 0, flipX = 1, flipY = 1, icon = "", copyRule = "", slots = [], values = [], bonusEffect = "" }) {
  const legendary = tab === "legendary", nether = tab === "judgment";
  return {
    id, name, ...(legendary ? { template: name } : {}), god: nether ? "Nether King" : god, shape, rotation, flipX, flipY,
    affixes: copyRule ? [copyRule] : slots.length ? [...slots] : values.filter(Boolean),
    ...(legendary ? {} : { affixGroups: { fixed: values.slice(0, 2), [nether ? "brand" : "random"]: values.slice(2) } }),
    ...(copyRule ? { copyRule } : {}), ...(nether && netherType === "Offspring" && bonusEffect ? { authorityEffect: bonusEffect } : {}),
    rarity: tab === "craft" ? "magic" : "legendary", icon
  };
}
