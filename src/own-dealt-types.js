// The damage types your own damage deals (2026-12-28; moved here from src/build-mechanics.js and src/planner.js so every reader takes one set):
// the line conditions' "dealt <Type> recently" readers and the Frostbite Rating, whose per-type lines (Prophet's Dirge, record 1033360248: one row
// per damage tag on trigger 1000030, your damage) both the combat pass (src/combat-states.js) and the Freeze check of the enemy-ailment model
// (src/enemy-ailments.js) count. The hit pass's measured types replace a skill's tags once it has run.
const TYPES = ["Physical", "Fire", "Cold", "Lightning", "Erosion"];
const typeName = (word) => TYPES.find((type) => type.toLowerCase() === String(word).toLowerCase());
const ADDED = /^Adds [\d.]+ ?[-–] ?[\d.]+ (Physical|Cold|Lightning|Erosion) Damage to (?:your )?(?:Attacks and Spells|Spells|Attacks)$/i;
const FIRE_LINE = /^Adds [\d.]+ ?[-–] ?[\d.]+ Fire Damage to (?:your )?(?:Attacks and Spells|Spells|Attacks)$|\b(?:to|as(?: extra)?) Fire Damage\b/i;

/**
 * The types of the active skills: { all, own }. `all` counts a Summon skill's tags too (the penetration ledger); `own` leaves them out, since they are
 * its Minions' (their hits raise trigger 1000047, not your 1000030; Ghost Blade ES audit G6, 2026-12-16). Both start with Fire, the penetration
 * ledger's beam / Ignite default. `baseTypes`: the types of the ailments with a base (Wilt: Erosion, Trauma: Physical).
 */
export function skillDealtTypes({ setups = [], activeNames = new Set(), dealtBySetup = null, baseTypes = [] } = {}) {
  const all = new Set(["Fire"]), own = new Set(["Fire"]);
  for (const setup of setups) {
    if (!activeNames.has(setup.name)) continue;
    const measured = dealtBySetup?.get?.(setup.setupKey);
    if (measured) { for (const type of measured) { all.add(type); own.add(type); } continue; }
    const summon = (setup.tags || []).some((tag) => /^Summon$/i.test(String(tag)));
    for (const tag of setup.tags || []) { const type = typeName(tag); if (type) { all.add(type); if (!summon) own.add(type); } }
  }
  for (const type of baseTypes) { all.add(type); own.add(type); }
  return { all, own };
}

/**
 * The damage types the build really deals, for "if you have dealt <Type> Damage recently" and the Frostbite Rating per dealt type. `skillTypes`
 * (skillDealtTypes) always carries Fire, so Fire here needs a source of its own: the beam, an active Fire-tagged skill or hit, added Fire to the
 * build's Attacks / Spells, or a conversion / gain to Fire. `hitSources`: [{ setupKey, types }], the modeled hits' types (measured once the hit pass has
 * run, `dealtBySetup`).
 */
export function ownDealtDamageTypes({ skillTypes = [], beam = false, hitSources = [], setups = [], activeNames = new Set(), modifierTexts = [], dealtBySetup = null } = {}) {
  const types = new Set([...skillTypes].filter((type) => type !== "Fire"));
  const hits = beam || hitSources.length > 0;
  const fire = beam || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && setup.role !== "aura" && setup.role !== "support" && (setup.tags || []).includes("Fire"))
    || hitSources.some((source) => source.types.includes("Fire"))
    || (hits && modifierTexts.some((line) => FIRE_LINE.test(String(line.text).trim())));
  if (fire) types.add("Fire");
  if (hits) for (const line of modifierTexts) { const added = String(line.text).trim().match(ADDED); if (added) types.add(typeName(added[1])); }
  if (dealtBySetup) for (const source of hitSources) for (const type of dealtBySetup.get(source.setupKey) || []) types.add(type);
  return types;
}
