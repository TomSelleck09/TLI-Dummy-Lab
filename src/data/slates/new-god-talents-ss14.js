// The New God talents of a Pedigree of Gods (SS14 config_talent 700021–700029, profession 7 "New God"; research/new-god-talents-2026-12-22.md).
// Each is a Core Talent (type 2) at Max Active 1, its numbers constants of its own affix (`record`, `params`: config_talent's effect string), so no
// slate effect scales them. Texts: the game's own tooltip texts (hyperlink rows of the same ids; the first line is hyperlink 755's name) with their
// numbers filled in. Six of them also carry record 258645, the Devour itself (src/devour.js).
// Slots: the game's slot table gives slots 3 and 4 the same Core Talent pool, by weight. The six Devour talents weigh as much as every tree's core
// (100); the three Order and Chaos talents weigh 0, so no slate can roll them now (`weight`): a saved or imported one is read, the crafter does not
// offer it. In game one sits in slot 4 (user's slate, 2026-12-22, observed); slot 3 follows from the shared pool (inferred).
const DEVOUR_TEXT = "The new god is devouring Six Gods' blessings";

export const newGodTalentsSs14 = Object.freeze([
  { id: 700021, name: "Peaceful Realm", weight: 0, record: 183020, params: [3, 1], lines: ["Gains 1 Order every 3s"] },
  { id: 700022, name: "Chaotic Realm", weight: 0, record: 950651, params: [1], lines: ["Loses 1 Order on defeat", "Loses half of the current Order upon encountering the first Boss"] },
  { id: 700023, name: "Silent Realm", weight: 0, record: 128239, params: [50, 25, 25], lines: ["Has 50 fixed Order", "+25% Order effect", "+25% Chaos effect"] },
  { id: 700024, name: "Dying Dragon", weight: 100, record: 88016, params: [60, 30], lines: [DEVOUR_TEXT, "+60% Skill Area and +30% additional damage for the next several Main Attack Skills after the Tenacity Blessing is devoured. +1 to the number of Main Attack Skill buffed for every 1 stack(s) of Tenacity Blessing devoured."] },
  { id: 700025, name: "Falling Stars", weight: 100, record: 848475584, params: [0], lines: [DEVOUR_TEXT, "After a stack of Agility Blessing is devoured, a certain instances of Hit Damage taken do not lose Deflection for the next 4s. +1 to the number of instances for every 1 stack(s) of Agility Blessing devoured. This effect has no effect on Channeled or Sentry skills"] },
  { id: 700026, name: "Broken Dream", weight: 100, record: 125004, params: [100], lines: [DEVOUR_TEXT, "+100% chance to deal Double Damage for the next several Main Spell Skills after the Focus Blessing is devoured. +1 to the number of Main Spell Skills buffed for every 1 stack(s) of Focus Blessing devoured."] },
  { id: 700027, name: "End of War", weight: 100, record: 210028384, params: [-25, 1], lines: [DEVOUR_TEXT, "After Fervor is devoured, -25% additional Critical Strike Rating for the next 4s. +1% additional damage on Critical Strike for every 1 Fervor Rating devoured"] },
  { id: 700028, name: "Revealed Truth", weight: 100, record: 787163904, params: [1.5], lines: [DEVOUR_TEXT, "After Blur is devoured, cannot avoid damage for the next 4s. +1.5% chance to avoid Ailments, and +1.5% chance to avoid Crowd Control Effects for every 1 Blur Rating devoured"] },
  { id: 700029, name: "Ruined City", weight: 100, record: 20537, params: [4, 1.5, 400], lines: [DEVOUR_TEXT, "After Barrier is devoured, Barrier Absorption Rate is fixed at 0 for the next 4s. Restores 1.5 Life and Energy Shield over the next 4s for every 1 Barrier Rating devoured, and the healing cannot exceed 400% of Max Life and Max Energy Shield"] },
].map((talent) => Object.freeze({ ...talent, lines: Object.freeze(talent.lines), params: Object.freeze(talent.params) })));

export const NEW_GOD = "New God";
const affixOf = (talent, name) => ({ tree: NEW_GOD, god: NEW_GOD, name, talentName: talent.name, effect: talent.lines.join(" · "), maxDivinityEffect: 1, gameId: talent.id });
const LEVELS = ["Lv.1 Core Talent", "Lv.2 Core Talent"];

/** Every New God talent as a Pedigree Core Talent affix, both slot labels (the shape of src/data/pedigree-core-affixes-ss13.js): what a saved or imported slate may hold. */
export const newGodPedigreeAffixesSs14 = newGodTalentsSs14.flatMap((talent) => LEVELS.map((name) => affixOf(talent, name)));
const live = new Set(newGodTalentsSs14.filter((talent) => talent.weight > 0).map((talent) => talent.id));
/** The ones a slate can roll now: what the crafter offers. */
export const offeredNewGodPedigreeAffixesSs14 = newGodPedigreeAffixesSs14.filter((affix) => live.has(affix.gameId));
