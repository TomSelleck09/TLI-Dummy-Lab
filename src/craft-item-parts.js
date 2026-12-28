// A crafted rare or Vorax item from its parts (2026-12-27): src/app.js reads the parts off the crafter's controls, and the damage changes
// (src/damage-badges.js) swap one part to ask what an affix would do. Pure.
//
// parts: { rarity, base, baseId, name, slot, level, itemLevel, energy, icon, source, implicit: [line],
//   baseAffixes: [{ text, tier } | null, …], affixes: six { familyId, tier, legendary, text } (0-2 prefixes, 3-5 suffixes; text "" for an empty slot),
//   blend: { id, modifier } | null, sequence: { id, modifier } | null, corrosion: [line] }
const texts = (list) => list.map((entry) => entry?.text || "").filter(Boolean);

export function craftItemFromParts(parts) {
  const { blend, sequence, implicit, corrosion, affixes, baseAffixes } = parts;
  const baseAffixModifiers = texts(baseAffixes), prefixModifiers = texts(affixes.slice(0, 3)), suffixModifiers = texts(affixes.slice(3));
  const rolled = [...baseAffixModifiers, ...prefixModifiers, ...suffixModifiers, ...(blend ? [blend.modifier] : []), ...(sequence ? [sequence.modifier] : [])];
  const item = {
    corrosionModifiers: corrosion.length ? [...corrosion] : undefined, name: parts.name, base: parts.base, baseId: parts.baseId, beltBlendId: blend?.id, towerSequenceId: sequence?.id,
    implicitModifiers: [...implicit], baseAffixModifiers, baseAffixTierIds: baseAffixes.map((entry) => entry?.text ? entry.tier || "" : ""), prefixModifiers, suffixModifiers,
    craftAffixFamilyIds: affixes.map((entry) => entry.familyId), craftAffixTierIds: affixes.map((entry) => entry.tier), craftAffixLegendary: affixes.map((entry) => entry.legendary),
    slot: parts.slot, level: parts.level, itemLevel: parts.itemLevel, energy: parts.energy, icon: parts.icon, source: parts.source, modifiers: [...implicit, ...rolled],
    affixCount: rolled.length, defenses: {}, rarity: parts.rarity
  };
  return Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined));
}

/** The line of a card row ("affix-0", "base-1", "corrosion", "blend", "tower"), "" for none. */
export function craftPartText(parts, key) {
  const [kind, index] = String(key).split("-");
  if (kind === "affix") return parts.affixes[index]?.text || "";
  if (kind === "base") return parts.baseAffixes[index]?.text || "";
  return kind === "corrosion" ? parts.corrosion.join("\n") : kind === "blend" ? parts.blend?.modifier || "" : kind === "tower" ? parts.sequence?.modifier || "" : "";
}

/** The parts with one row's line replaced (`part`: the shape that row holds in `parts`), or taken off (null). */
export function withCraftPart(parts, key, part) {
  const [kind, index] = String(key).split("-"), at = Number(index);
  const put = (list, value) => list.map((entry, position) => (position === at ? value : entry));
  if (kind === "affix") { const legendary = part ? Boolean(part.legendary) : parts.affixes[at].legendary; return { ...parts, affixes: put(parts.affixes, part ? { ...part, legendary } : { familyId: "", tier: legendary ? "L" : "", legendary, text: "" }) }; }
  if (kind === "base") return { ...parts, baseAffixes: put(parts.baseAffixes, part || null) };
  return kind === "corrosion" ? { ...parts, corrosion: part || [] } : kind === "blend" ? { ...parts, blend: part || null } : { ...parts, sequence: part || null };
}
