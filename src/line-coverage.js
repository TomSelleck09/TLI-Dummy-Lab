import { MOBILITY_COOLDOWN_LINE } from "./mobility-cooldown.js";
import { aimAverageAt } from "./aim-model.js";
import { isFocusSkill, isFocusSlotLine, isPassiveInActiveSlot } from "./magus-active-slot.js";
import { perMetreReads } from "./metres-per-use.js";
import { playerMoveSpeed } from "./dummy-target.js";
import { enemyBuffSet, ownBlurHeldShare } from "./unit-buff-set.js";
import { BUILD_PENETRATION_LINE, penetrationLineShare } from "./penetration-quantity.js";
import { REPENTANCE_PATTERNS } from "./repentance.js";
import { arenaLineKey } from "./soldier-arena.js";
import { BARRIER_GAIN_LINE } from "./barrier-sources.js";
import { normalizePercentageText } from "./percentage-text.js";
import { defencesRaised, parseItemDefenceLine } from "./item-defence-lines.js";
import { armorGateClause } from "./armor-gates.js";
import { MOVEMENT_ATTACK_SPEED_SKILLS, MOBILITY_MOVEMENT_SHARE_LINE, BUILD_SPLIT_QUANTITY_LINE } from "./skill-hit-model.js";
import { collectAilmentTypedSources, collectDamagingAilmentChance, collectAilmentDuration, CHANCE_TO_DAMAGE } from "./ailment-model.js";
import { collectReapingModifiers } from "./reaping-model.js";
import { skillHitDotComponents } from "./skill-hit-profiles.js";
import { parseReapingSource } from "./reaping-sources.js";
import { reapCastLineStatus } from "./reap-triggered-casts.js";
import { plannerContributions } from "./skill-coverage.js";
import { isCharacterStatLine, parseCharacterStatClause } from "./character-stats.js";
import { classifyDamageLine, routeDamageLine } from "./damage-line-classifier.js";
import { matchTalentTextClause } from "./talent-text-effects.js";
import { lineEffectFor, resolveLineEffects } from "./line-effects.js";
import { resolveHeroModules, heroModuleFor } from "./hero-trait-modules.js";
import { classifyWeaponAttackLine } from "./weapon-damage-model.js";
import { SAINTS_ELEMENTS, saintsPerLevelRead } from "./three-saints.js";
import { skillLevelLineApplies, withoutDisabledLevelTags, emptySlotLevelLine, emptySlotLevelApplies, isDerivedLevelLine, derivedLevelLine } from "./skill-level-bonuses.js";
import { landingsMove } from "./thunderbolt-overload-landings.js";
import { fallingAreaMoves } from "./falling-projectiles.js";
import { stillAtFrameCap } from "./channel-climb.js";
import { orbitAreaMoves, orbitSpeedMoves, ringLands } from "./orbit-hits.js";
import { familyOf, hasDamageSignal, isNonDamageBody, residualNonDamageStatus } from "./line-families.js";
import { grantedCoreLine, nameReadCoreGrant, stripGrantedCore } from "./granted-core-lines.js";
import { classifyPassiveSupportLine, PHYSICAL_NO_CONVERSION_LINE } from "./passive-support-lines.js";
import { classifyDoubleDamageLine } from "./double-damage.js";
import { classifyCritOnlyLine, classifyTypedCritOnlyLine } from "./crit-only-lines.js";
import { parseBlurSource } from "./blur-sources.js";
import { blockedAilmentsOf } from "./ailment-blocks.js";
import { isScorchLabelLine } from "./scorch-label.js";
import { ignoreArmorFor, ignoreArmorGrant, ignoreArmorSources } from "./ignore-armor.js";
import { classifyTaggedCritLine } from "./scorching-beam-critical.js";
import { KNOCKBACK_CONVERTERS, knockbackDistanceTotals, knockbackGiven } from "./knockback-distance.js";
import { classifyMinionLine, nourishmentLineKind } from "./minion-damage-model.js";
import { classifySkillCoverage, idleBuffReason } from "./skill-coverage.js";
import { isEmpowerDefensiveDurationLine, isWarcryDurationLine } from "./empower-buffs.js";
import { curseDurationMoves } from "./terrain-curse.js";
import { parseItemTrigger, itemTriggerEvent } from "./item-triggered-skills.js";
import { inferDamageProfile } from "./skill-damage-profiles.js";
import { refdataSkillCatalogSs13, refdataSupportCatalogSs13 } from "./data/catalogs/refdata-ss13.js";
import { resolveSupportEffects, supportClauseSummary } from "./support-effects.js";
import { expandScriptedItemLine, grantedPreciseAuras, PASSIVE_GRANT, PASSIVE_ROWS_GRANT, TAG_GRANT } from "./gear-unique-modules.js";
import { carriedRotation, rotatingGrantLine, turnPlanner } from "./rotating-supports.js";
import { installedSupportRejected, setupEventTagIds, skillTagsWithSupportChanges, supportRuleText } from "./support-compatibility.js";
import { MAIN_SKILL_CAST_LINE, mainSkillDamage } from "./main-skill-lines.js";
import { NAMED_AURA_SMC_ADDITIONAL } from "./aura-effects.js";
import { auraGainedLineStatus } from "./aura-gained-effects.js";
import { RADICAL_EVOLUTION, radicalEvolutionAuraEffects, isVerdantOriginLine } from "./origin-of-spirit-magus.js";
import { classifyHitLine, splitHitLineText } from "./skill-hit-lines.js";
import { INSATIABLE_GREED_LINE, MULTISTRIKE_SPEED_LINE, UNSTOPPABLE_FORCE_LINE, SENTRY_IDLE_LINE, SENTRY_START_LINE, FURY_LUCKY_LINE, CAST_SPEED_TO_CHARGE_LINE, SPELL_RIPPLE_LINE, SWEEPING_FURY_LINE, PROJECTILE_QUANTITY_LIMIT_LINE, MAIN_SPELL_REPEAT_LINE, SHADOW_QUANTITY_LINE, SHADOW_DAMAGE_LINE, SHADOW_CHANCE_LINE, BARRAGE_WAVE_CHANCE_LINE, BARRAGE_PER_WAVE_LINE, SPELL_BURST_USE_GAIN, DEMOLISHER_CONSUMED_LINE } from "./skill-hit-model.js";
import { SOLID_RIVER_DAMAGE_LINE, SOLID_RIVER_TRIGGER_LINE, BANISHMENT_SPELL_BURST_TRIGGER_LINE } from "./activation-medium-events.js";
import { isSteepStrikeTriggerLine } from "./main-skill-retriggers.js";
import { TERRA_CHARGE_ON_USE } from "./selena-dance.js";
import { ATTACK_AILMENT_CHANCE, CRIT_AILMENT_CHANCE } from "./ailment-applications.js";
import { COMBO_POINTS_GAINED_LINE, COMBO_EXTRA_LINE } from "./combo-points.js";
// "+X% Intimidating effect" and "+X% Crowd Control Effect(s)" (src/combat-states.js, 2026-11-15): the planner's combat entry decides.
const CC_COMBAT_ENTRY_LINE = /^(?:\+[\d.]+% Intimidating effect|[+-][\d.]+% Crowd Control Effects?)$/i;
const MINION_AILMENT_LINE = /^(?:Adds [\d.]+ ?[-–] ?[\d.]+ Base (?:Ailment|Ignite|Trauma|Wilt) Damage to Minions|\+[\d.]+% chance for Minions to inflict (?:Damaging Ailments|Ignite|Trauma|Wilt)|\+[\d.]+% (?:Ignite|Trauma|Wilt|Numbed) chance for Minions)$/i;
import { markLineKind } from "./mark-effect.js";
import { pureHeartLineStatus } from "./pure-heart.js";
import { REGAIN_ENABLERS } from "./regain-model.js";
import { AILMENT_DAMAGE_TYPES, ONLY_DAMAGE_TYPE_LINE, removesType } from "./damage-type-restriction.js";
import { WEAPON_TO_SPELLS_LINE, WEAPON_CRIT_TO_SPELLS_LINE } from "./towering-presence.js";
import { isTangleAttachLine, isTangleDurationLine, isTangleEnhancementLine, tangleAttachStatus, tangleDurationStatus, tangleCastCritMain } from "./tangle-model.js";
import { EMPOWER_DEFENSIVE_EFFECT_LINE } from "./storm-command.js";
import { COMMAND_FAMILIES, COMMAND_GATED, COMMAND_SPEED } from "./minion-cores.js";
import { setupBoardTab } from "./magus-active-slot.js";
import { legendaryLineStatus } from "./legendary-line-status.js";
import { TROOP_FAMILIES } from "./moto-iris-traits.js";
import { MAGMASKULL_AFFLICTION_FIRE_LINE, MAX_AFFLICTION_FIRE_LINE, TRUE_FLAME_CORE_LINE } from "./affliction-fire-hits.js";
import { isFocusRateProfile } from "./focus-speed.js";
import { transcendenceLineReading } from "./focus-pool.js";
import { burstRecoveryLineMoves } from "./rehan-traits.js";
import { nightfallLineStatus } from "./approaching-nightfall.js";
import { mobilityPressInterval } from "./press-schedule.js";
import { BASE_BLESSING_SECONDS } from "./blessing-layers.js";
import { RECENTLY_SUMMONED_LINE } from "./recently-summoned.js";
import { ownDotSkillTags } from "./skill-dot-model.js";
import { DEMOLISHER_USE_GAIN_LINE } from "./demolisher-charge-gains.js";
import { elixirCastsPerSecond, INJURY_BUFFER_ELIXIR, INJURY_BUFFER_FIXED, INJURY_BUFFER_SINGLE_ENEMY, INJURY_BUFFER_SINGLE_RING, ownTakenLineState, TAKEN_PER_UNIQUE_KISMET } from "./effective-hp.js";
import { perAttributeLineReading } from "./per-attribute-lines.js";
import { ARMOR_TO_BARRIER_SHIELD } from "./barrier-sources.js";
import { FIXED_FIRE_LINE } from "./resistance-model.js";
import { alternatingDefensiveBuffs } from "./defensive-buffs.js";

// Second opinion for tooltip coverage badges. The older per-panel checks know the
// Ignite ledger; this one knows the generic ailment, Reaping, crit, support, curse,
// and build-mechanics layers, and labels lines that cannot change single-target
// dummy damage instead of calling them "Not modeled". Plain stat lines with no dummy-damage
// effect read "Counted in stats": src/character-stats.js sums them for the stat sheet.

let context = null;
// A "+X% <Blessing> Blessing Duration" line: In calc when a held Blessing's timer can lapse in the windows (Focus, or Agility short of 100% uptime on the
// engine's run; src/tick-layers.js blessingLayer), No DPS effect when it is held and its timer changes nothing (Tenacity has none), Inactive when none is held.
function blessingDurationStatus(planner, names, text = "") {
  const held = planner.blessings.entries.filter((entry) => entry.stacks > 0 && names.some((name) => name.toLowerCase() === entry.name.toLowerCase())).map((entry) => entry.name.toLowerCase());
  if (!held.length) return "Inactive";
  // Agility's duration counts when it runs out on the loop, or its gains never fill it (a longer duration would add stacks). A Blessing gained only
  // from the dummy starts at 0 (2026-11-02), so its uptime is below 1 from the opening alone: the lapse count and the peak decide when the engine
  // reports them.
  const engine = planner.dummyRecount?.engine, lapses = engine?.agilityBlessingLapses, agility = planner.blessings.entries.find((entry) => entry.name === "Agility");
  const agilityLapses = held.includes("agility") && (Number.isFinite(lapses) && !(engine?.agilityBlessingUptime >= 1) ? lapses > 0 || (engine.agilityBlessingPeak ?? 0) < (agility?.stacks ?? 0) : !(engine?.agilityBlessingUptime >= 1));
  return filledDurationRead(planner, held) || focusDurationRead(planner, held) || agilityLapses || pressWindowRead(planner, held, text) ? "In calc" : "No DPS effect";
}
// A Blessing Miraculous Gain alone fills outlasts its 6 s by its own duration (src/miraculous-gain.js), so a longer one holds it for more of the time
// (Sage Groundshaker badges, 2026-12-23: a Focus Blessing Duration line moved the build while it read No DPS effect). Tenacity only where a line reads it.
function filledDurationRead(planner, held) {
  if (!planner.miraculousGain?.blessings) return false;
  const read = (name) => name !== "Tenacity" || [...(planner.blessings.damageSources || []), ...(planner.blessings.increasedSources || [])].some((item) => /Tenacity/.test(String(item.text))) || (planner.lineEffects?.lines || []).some((line) => line.active && line.params?.name === "Tenacity");
  return planner.blessings.entries.some((entry) => held.includes(entry.name.toLowerCase()) && entry.miraculousGain?.from === 0 && planner.miraculousGain.blessings.held[entry.name] < 1 && read(entry.name));
}
// Focus's duration reaches a figure (2026-11-15, badge movement probe): the sustained figure through a periodic gain's mean below its max
// (src/blessing-model.js layers), the windows through the engine's Blessing layer, live only when a line reads Focus on the loop (src/tick-layers.js
// blessingLayer), while the loop's Focus runs out or never fills (the timeline's buff record). A Focus the loop renews (Reaps, hits, a timer) or no
// loop line reads keeps the windows unchanged. Without an engine run the old reading (any held Focus) stands.
function focusDurationRead(planner, held) {
  if (!held.includes("focus")) return false;
  const focus = planner.blessings.entries.find((entry) => entry.name === "Focus");
  if (focus?.layers?.reading === "periodic" && Number(focus.layers.mean) < Number(focus.layers.maxStacks)) return true;
  const engine = planner.dummyRecount?.engine, buff = planner.dummyRecount?.timeline?.buffs?.focus;
  if (!engine) return true;
  const live = (engine.liveLayers || []).some((layer) => layer.key === "blessings" && /\bFocus [1-9]/.test(String(layer.events || "")));
  return live && Boolean(buff) && (buff.expiries > 0 || (buff.peakStacks ?? 0) < (focus?.stacks ?? 0));
}
// A Mobility skill pressed for its buffs keeps a Blessing gained on its use: a press renews every stack, so the gap is the Blessing's duration
// (src/press-schedule.js blessingUseWindow) and the duration sets the press cadence where no shorter window does. The cadence takes whole presses
// (mobilityPressInterval), so the line counts where taking its own share of the duration out changes the interval (on Erika it does not: Pure
// Heart's 3 s and Periodic Burst's 6 s are shorter than any Agility duration).
function pressWindowRead(planner, held, text) {
  const value = Number(String(text || "").match(/^\+([\d.]+)%/)?.[1]);
  const entries = planner.blessings.entries.filter((entry) => held.includes(entry.name.toLowerCase()));
  for (const skill of planner.hitRateFacts?.pressInputs?.skills || []) {
    const windows = skill.windows || [];
    const scaled = new Map();
    for (const entry of entries) {
      const sources = (entry.gainSources || []).filter((source) => /Mobility Skill/i.test(String(source.text || ""))).map((source) => source.source);
      const duration = Number(entry.layers?.durationSeconds) > 0 ? Number(entry.layers.durationSeconds) : BASE_BLESSING_SECONDS;
      for (const window of windows) if (window.kind === "blessing" && sources.includes(window.source)) scaled.set(window, Math.max(0, duration - BASE_BLESSING_SECONDS * value / 100) / duration);
    }
    if (!scaled.size) continue;
    if (!(value > 0)) return true;
    const free = mobilityPressInterval(windows, 0)?.intervalSeconds;
    const cooldown = free != null && skill.intervalSeconds > free + 1e-9 ? skill.intervalSeconds : 0;
    const now = mobilityPressInterval(windows, cooldown)?.intervalSeconds;
    const without = mobilityPressInterval(windows.map((window) => scaled.has(window) ? { ...window, seconds: window.seconds * scaled.get(window) } : window), cooldown)?.intervalSeconds;
    if (Math.abs((now ?? 0) - (without ?? 0)) > 1e-9) return true;
  }
  return false;
}

export function setCoverageContext(planner) { context = planner || null; }
const RESISTANCE_READER = /(?:for every|per) \+?[\d.]*%? ?(?:\w+ )*Resistance|identical .*Resistance|equal .*Resistance/i;
export function coverageContext() { return context; }

export const neutralStatuses = new Set(["Counted in stats", "No DPS effect", "Not on dummy", "Planner only", "Quality of life"]);

const asLine = (text) => ({ text, source: "coverage", origin: "coverage", multiplier: 1 });

const engineRules = [
  /^\+[\d.]+% additional Damage Over Time$/i,
  /^\+[\d.]+% additional damage when having both Sealed Mana and Life$/i,
  /^\+[\d.]+% additional damage against Cursed enemies$/i,
  /\+[\d.]+% additional Ailment Damage while Blur is active$/i,
  /^Upon inflicting damage, \+[\d.]+% additional Ailment Damage \(multiplies\) for every type of Ailment the enemy has$/i,
  // (gear-pact batch chunk 1: "additional damage applied to Life", "additional Affliction effect", scoped crit damage and
  // skill levels moved out of this static list: they are decided by their readers below.)
  // Both wordings (2026-10-15): "per recent Critical Strike" and Nether King's "per recent non-Critical Strike".
  /^\+[\d.]+% Critical Strike Damage per recent (?:non-)?Critical Strike, up to \d+ stacks?$/i,
  /^\+[\d.]+% Critical Strike Damage against enemies affected by Ailments$/i,
  /^For every 1% Fire Resistance, \+[\d.]+% Critical Strike Damage, up to \+[\d.]+%$/i,
  // Reductions too ("-20% Critical Strike Damage against Traumatized enemies", Kismet: Red Leech; kismet / pact audit 2026-10-21):
  // the crit models read a negative line like a positive one; it read Inactive although it moved the Trauma fixture.
  /^[+-][\d.]+% (?:Spell )?Critical Strike Rating$/i,
  /^[+-][\d.]+% Critical Strike Damage$/i,
  /^\+[\d.]+% Attack and Cast Speed for Channeled Skills$/i,
  /^\+[\d.]+ Affliction inflicted per second$/i,
  /^\+[\d.]+% Affliction Effect$/i,
  /^\+?[\d.]+% Blur Effect$/i,
  /chance to (?:gain|regain) Blur/i,
  /^Gains \d+ stack\(s\) of (?:Focus|Tenacity|Agility) Blessing when/i,
  // A reduction too (Dual Kismet: Three-Eyed Cat's "-5% Sealed Mana Compensation"): the same pool the Aura reservations read.
  /^[+-][\d.]+% Sealed Mana Compensation$/i,
  /^\+[\d.]+% Aura Effect$/i,
  /^\+[\d.]+% Reaping Recovery Speed if you have caused Reaping recently$/i
];

const MINION_RULE = /Minion/i;
// "You can cast / inflict N additional Curses" only raises the curse limit, which no longer gates the calculation (user decision
// 2026-10-21: every curse applies; the limit drives the over-limit warning only): No DPS effect (CURSE_LIMIT_LINE_REASON).
export const CURSE_LIMIT_LINE = /^You can (?:cast|inflict) \d+ additional Curses?$/i;
export const CURSE_LIMIT_LINE_REASON = "curse limit no longer gates the calculation (every curse applies; the limit only sets the over-limit warning)";
const noDpsRules = [
  CURSE_LIMIT_LINE,
  /Movement Speed/i, /Energy Shield/i, /\bDefense\b/i, /\bArmor\b/i, /\bEvasion\b/i, /Life Regeneration/i, /Life Regain|Energy Shield Regain/i,
  /^\+[\d.]+% (?:gear )?(?:Max )?Life$/i, /Max Mana$/i, /Mana Regeneration/i, /Injury Buffer/i, /Barrier of Radiance/i,
  /^Immune to /i, /are immune to/i, MINION_RULE, /Skill Area/i, /Projectile Speed/i, /Beam Length/i, /Skill Cost/i,
  // "+X% Aura Area" (Radiation Field; hero trait audit B6, adjudicated c → d): the dummy stands inside every Aura's area.
  /^\+[\d.]+% Aura Area$/i,
  // The character's own damage taken per Elemental Damage type received (Elementalist Legendary Medium; slates audit 2026-10-22, c → d).
  /additional Elemental Damage taken for every type of Elemental Damage recently received$/i,
  // A movement on cast (Dark Advance's "Moves in the target direction when casting Dark Gate"; core audit B7).
  /^Moves in the target direction when casting /i,
  // No /Paralyze/ rule (2026-10-14): every "Paralyze" wording in the catalogs inflicts Paralysis (+15% damage taken, read by
  // src/combat-states.js) or scales damage against Paralyzed enemies, so none is a defence-only line.
  /Crowd Control/i, /damage taken (?:from|while|when|if)/i, /Damage taken to /i, /^Converts [\d.]+% of \w+ Damage taken/i,
  /additional [\w ]*Damage taken$/i, /Curse effect against you/i, /Ailments inflicted are reflected back onto you/i,
  /^[+-]?[\d.]+% (?:Fire|Cold|Lightning|Erosion|Elemental|All) Resistance$/i, /Resistance(?:s)?$/i, /chance to avoid/i, /Restores [\d.]+% Missing Life/i,
  /Experience/i, /Item (?:Rarity|Quantity)/i,
  // SS14 Drop pact spirits' gameplay loot lines (Ripplepop - Taro, Heartbloom - Iris, Twin Inquisitors; kismet / pact audit 2026-10-21).
  /Warden's Cache|Torture Instrument refresh/i, /Bond Gaining Speed/i, /^\+\d+ Max Bond stacks$/i, /^Can obtain Bond$/i, /Pickup Range/i, /Light Radius/i, /Cooldown Recovery Speed/i, /Charge Speed/i, /Sealed Mana$/i
];

/** Whether a gained part ("Adds X% of A Damage as B Damage" on a Minion, src/minion-damage-model.js lineGains) that fits `test` deals damage. */
export const minionGainTook = (planner, test) => (planner?.minions || []).some((minion) => minion.modeled && (minion.skills || []).some((skill) => skill.inCycle && (skill.lineGains || []).some((part) => part.average > 0 && part.additionalFactor > 0 && test(part))));

/**
 * Status of an Ill Omen line (src/ill-omen.js), or null for other lines (and without a planner, where the generic
 * "Not on dummy" rule answers). No Ominous in the build: Inactive. Nether King's extra effect: Not modeled. The training dummy is immune
 * to Ill Omen (user-confirmed 2026-12-03): Not on dummy. With Reap Purification and the illOmen
 * condition on, the provisional continuous reading is in the figures: In calc.
 */
export function illOmenLineStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).trim();
  const efficiency = clean.match(/^[+-]?[\d.]+% Ill Omen Cumulative Efficiency( while Blur is active)?$/i);
  const purification = /^Ill Omen Effect is (?:converted to|becomes): /i.test(clean);
  const nether = /^Ill Omen gains an additional effect/i.test(clean);
  // An Ominous curse line (gear, slate, core): In calc while the Ill Omen line is in the dummy figures; otherwise the curse
  // rules answer ("Not on dummy").
  if (/cursed (?:by|with) Lv\. \d+ Ominous\b/.test(clean) || /Triggers? Lv\. \d+ Ominous Curse/i.test(clean)) return planner?.illOmen?.main?.applied && planner.illOmen.sources.some((source) => source.text === clean) ? "In calc" : null;
  if (!(efficiency || purification || nether) || !planner) return null;
  if (!planner.illOmen) return "Inactive";
  if (nether) return "Not modeled";
  if (efficiency?.[1] && !planner.conditions?.blur) return "Inactive";
  return planner.illOmen.main?.applied ? "In calc" : "Not on dummy";
}

const notOnDummyRules = [
  // (No "when evading": being attacked is a best-case assumption since the user's decision of 2026-10-12.)
  /Ill Omen/i, /spread to targets in Proximity/i, /for every enemy defeated|upon defeating|when defeating|on kill/i,
  /Spacetime Turbulence/i, /Nearby non-Elite enemies/i
];

const variants = (text) => {
  const clean = normalizePercentageText(String(text || "")).trim();
  const out = [clean];
  // "[Core name] effect" reads as its body (gear-pact batch G2; src/granted-core-lines.js).
  const granted = grantedCoreLine(clean);
  if (granted) out.push(granted.body);
  const colon = clean.lastIndexOf(": ");
  if (colon > 0) out.push(clean.slice(colon + 2));
  for (const value of [...out]) {
    const dash = value.match(/^[A-Z][\w' ]+ — (.+)$/);
    if (dash) out.push(dash[1]);
  }
  return [...new Set(out)];
};

// A label prefix is Title Case words ("Psychic: Legendary Medium Talent: ", "God of Might: Micro Talent: "); a sentence
// ("Changes the base effect of Tenacity Blessing to: ", Onslaughter core Sacrifice) is not one (talent batch T7).
const LABEL_WORD = "(?:[A-Z0-9][\\w'.]*|of|the|and)";
const BRACKET_PREFIX = /^\[[^\]]+\]\s*$/;
const LABEL_PREFIX = new RegExp(`^${LABEL_WORD}(?: ${LABEL_WORD})*(?::\\s*${LABEL_WORD}(?: ${LABEL_WORD})*)*:\\s*$`);

// Status for one clause, or null when this layer has no opinion.
// A plain stat line that changes no dummy damage is summed by src/character-stats.js; it reads
// "Counted in stats" instead of "No DPS effect" (or no opinion). Checked after every variant so a
// prefixed line ("Psychic: Legendary Medium Talent: +16% Blur Effect") keeps "In calc".
// Warcry Effect / Warcry Cooldown Recovery Speed and Elixir Charging Progress per second (badge movement probe 2026-10-27: they
// read No DPS effect while they moved damage). The Warcry Skills' own buffs scale with Warcry Effect and their uptime with the
// Warcry cooldown (src/empower-buffs.js, census #7); an Elixir's uptime on the dummy comes only from Charging Progress per second
// (src/elixir-model.js). In calc where such a buff is in the calculation; otherwise the generic families decide (null).
// "+X% Warcry Skill Effect Duration" (src/empower-buffs.js; Thea Groundshaker audit F1): In calc where it changes a Warcry buff's uptime, the build's
// Warcry Duration lines taken together when it carries them (they can lift the uptime to 1 between them), the line itself as a preview otherwise.
function warcryDurationMoves(line, planner) {
  const value = Number.parseFloat(line) || 0;
  return (planner.empowerEffects?.entries || []).some((entry) => {
    const timing = entry.euphoria;
    if (entry.kind !== "warcry" || !entry.active || entry.status === "Inactive" || entry.status === "Not modeled" || !(timing?.periodSeconds > 0) || (!entry.item && idleBuffReason(planner, entry.skill))) return false;
    const increased = (timing.durationLines || []).filter((item) => !item.additional), sum = (list) => list.reduce((total, item) => total + item.value, 0) / 100;
    const carried = sum(increased.filter((item) => isWarcryDurationLine(item.text))), all = sum(increased);
    if (!(1 + all > 0)) return false;
    const uptime = (pool) => Math.min(1, timing.durationSeconds * Math.max(0, 1 + pool) / (1 + all) / timing.periodSeconds);
    return Math.abs(uptime(carried ? all - carried : all + value / 100) - uptime(all)) > 1e-9;
  });
}
function buffTimingLineStatus(text, planner) {
  if (!planner) return null;
  const line = normalizePercentageText(String(text || "")).trim();
  if (isWarcryDurationLine(line)) return warcryDurationMoves(line, planner) ? "In calc" : null;
  if (/Warcry (?:Skill )?(?:Effect|Cooldown Recovery Speed)\b/i.test(line) && !/Cast Speed/i.test(line)) {
    const warcry = (planner.empowerEffects?.entries || []).some((entry) => entry.kind === "warcry" && entry.active && entry.status !== "Inactive" && entry.status !== "Not modeled");
    return warcry ? "In calc" : null;
  }
  // "Adds X - Y Base Ailment Damage" writes Ignite, Trauma and Wilt bases (src/ailment-model.js): a Trauma / Wilt build with chance
  // reads it (the gear copy: src/calculation-coverage.js gearStatStatus; badge movement probe 2026-10-27, slate and talent copies).
  if (/^Adds [\d.]+\s*[-–]\s*[\d.]+ Base Ailment Damage$/i.test(line) && ["trauma", "wilt"].some((key) => planner.ailments?.[key]?.chancePercent > 0)) return "In calc";
  // Barrier Burst (Necklace of Firebird's item Main Skill) deals 75% of the full Barrier Shield (src/barrier-sources.js), so a
  // Barrier Shield line is damage there.
  if (/Barrier Shield/i.test(line) && !/Barrier Shield gained|when you have a Barrier/i.test(line)) {
    return (planner.skillHits || []).some((hit) => hit.modeled && hit.name === "Barrier Burst") ? "In calc" : null;
  }
  // Barrier Burst's casts follow the Barrier gains (src/barrier-sources.js barrierGainRate; 10 T claim audit G2, 2026-11-09): a gain
  // line it counts is damage there (Inactive when its condition does not hold, such as a movement line while standing still).
  if (/Barrier/i.test(line)) {
    const burst = (planner.skillHits || []).find((hit) => hit.modeled && hit.itemMainSkill?.kind === "barrierBurst");
    const source = burst?.itemMainSkill?.barrierSources?.find((item) => normalizePercentageText(String(item.text || "")).trim() === line);
    if (source) return source.active ? "In calc" : "Inactive";
    // Any other gain of a Barrier that a damage line or a Blessing's damage needs (src/barrier-sources.js barrierInForce; 2026-12-28).
    if ((planner.barrierHold?.readers || []).length && BARRIER_GAIN_LINE.test(line)) return planner.barrierHold.gains.some((text) => normalizePercentageText(text).trim() === line) ? "In calc" : "Inactive";
  }
  // Barrier Burst deals 75% of a Shield of 20% of (Max Life + Max Energy Shield): a fixed Max Life (Shell's "Your Max Life is set to
  // 100", node 336 on attribute 1001; 10 T claim audit G3a) sizes it.
  if (/^Your Max Life is set to [\d.]+$/i.test(line)) return (planner.skillHits || []).some((hit) => hit.modeled && hit.itemMainSkill?.kind === "barrierBurst") ? "In calc" : null;
  // The Shield's Max Energy Shield is the one pool of src/effective-hp.js energyShieldPoolExtra (G3b, 2026-11-09): with Barrier Burst
  // modeled, a line the stat sheet reads into Max Energy Shield (or Defense), a per-attribute Energy Shield line (and an item-own
  // defence line on a piece with Energy Shield: itemDefenceLineStatus) are damage; a Max Life line too unless Max Life is fixed.
  if ((planner.skillHits || []).some((hit) => hit.modeled && hit.itemMainSkill?.kind === "barrierBurst")) {
    if (/^\+?[\d.]+ Max (?:Energy Shield|Life) per [\d.]+ (?:Strength|Dexterity|Intelligence)$/i.test(line)) return "In calc";
    const stats = new Set(parseCharacterStatClause(line).map((item) => item.stat));
    if (stats.has("maxEnergyShield") || stats.has("defense")) return "In calc";
    // A held "while moving" Max Energy Shield line (G3d): In calc under the Movement group's moving, Inactive standing still.
    const moving = line.match(/^(.+) while moving$/i);
    if (moving && parseCharacterStatClause(moving[1]).some((item) => item.stat === "maxEnergyShield")) return (planner.lineEffects?.lines || []).some((entry) => entry.condition === "moving" && entry.active && normalizePercentageText(String(entry.text || "")).trim() === line) ? "In calc" : "Inactive";
    // A held "if you have triggered Shield Regain in the last N s" Max Energy Shield line (A Corner of Divinity, record 4507661; 2026-11-18):
    // In calc while the Energy Shield pool Regains under the 'Regain events' best case, Inactive otherwise.
    const regained = line.match(/^(.+) if you have triggered (?:Shield|Energy Shield|Life) Regain in the last [\d.]+ ?s$/i);
    if (regained && parseCharacterStatClause(regained[1]).some((item) => item.stat === "maxEnergyShield")) return (planner.lineEffects?.lines || []).some((entry) => entry.condition === "regained" && entry.active && normalizePercentageText(String(entry.text || "")).trim() === line) ? "In calc" : "Inactive";
    if (stats.has("maxLife") && !(planner.modifierTexts || []).some((item) => /^Your Max Life is set to [\d.]+$/i.test(String(item.text || "").trim()))) return "In calc";
  }
  if (/^Elixir Skills gain [\d.]+ Charging Progress every second$/i.test(line)) {
    // The casts feed "for every Elixir Skill cast recently" lines (Omni-Elixir Notes) and Miraculous Gain (Miraculous Touch) too.
    const elixir = planner.lineEffects?.combat?.elixir;
    const castReader = (planner.modifierTexts || []).some((entry) => /Elixir Skill cast|casting an Elixir Skill|using an Elixir Skill/i.test(String(entry?.text || "")));
    return (elixir?.hasDamageEffect || castReader) && (elixir?.setups || []).some((setup) => setup.uptime > 0) ? "In calc" : null;
  }
  return null;
}

/**
 * A line that grants the Main Skill supports in turns (src/rotating-supports.js): { status, reason }, or null for any other line. Provisional where a
 * support it grants reads In calc on the Main Skill in its own turn, each support that cannot support the skill named; Inactive where none can.
 * A line this build does not carry (a crafting preview) is judged as it would read once equipped.
 */
export function rotatingGrantCoverage(text, planner = context) {
  const read = / in turn: /i.test(String(text ?? "")) ? rotatingGrantLine(text, { isSupport: (name) => refdataSupportCatalogSs13.some((entry) => entry.name === name) }) : null;
  if (!read || !planner?.activation) return null;
  const main = planner.mainSkill, carried = carriedRotation(planner, text), setup = main && planner.activation.setups?.find((item) => item.name === main.name);
  const preview = (grant) => {
    const support = refdataSupportCatalogSs13.find((entry) => entry.name === grant.name), skill = refdataSkillCatalogSs13.find((entry) => entry.name === setup?.name) ?? setup;
    const reason = !setup ? "no Main Skill in Active slot 1" : support && installedSupportRejected(support, skill, setup.supports || []) ? `cannot support ${setup.name} in game (${supportRuleText(support)})` : null;
    return { reason, status: reason ? "Inactive" : uncarriedPreviewStatus(`Main Skill is supported by Lv. ${grant.level} ${grant.name}`, planner) ?? "Not modeled" };
  };
  const held = (grant) => {
    const own = carried.supports.filter((support) => support.name === grant.name), entry = own.find((support) => support.applied) ?? own[0];
    if (!entry?.applied) return { reason: entry?.reason ?? "another item's copy is at a higher level", status: "Inactive" };
    return { level: entry.effectiveLevel, status: classifySkillCoverage(turnPlanner(planner, entry.turn), { skillName: main.name, supportName: grant.name }).status };
  };
  const supports = read.turns.flatMap((grants, turn) => grants.map((grant) => ({ ...grant, turn, ...(carried ? held(grant) : preview(grant)) })));
  const fitting = supports.filter((support) => !support.reason), status = fitting.length ? inForceStatus(fitting.map((support) => support.status)) : "Inactive";
  const turns = read.turns.map((_, turn) => supports.filter((support) => support.turn === turn).map((support) => `${support.name} Lv.${support.level}: ${support.reason ?? support.status}`).join(", "));
  return { status: status === "In calc" ? "Provisional" : status, reason: `${read.seconds} s each in turn on the Main Skill${setup ? ` (${setup.name})` : ""}. ${turns.map((turn, index) => `Turn ${index + 1}: ${turn}`).join(". ")}${status === "Inactive" ? "" : ". The sustained figure is the mean of the turns; the windows start with turn 1 (open question rotating-main-skill-supports)"}` };
}

export function engineLineStatus(text, planner = context) {
  const rotating = rotatingGrantCoverage(text, planner);
  if (rotating) return rotating.status;
  // "X% Elemental / Erosion Resistance per N Armor. Stacks up to Y%" and "+X% … Resistance when Armor is no lower than N" (src/resistance-model.js): read into planner.resistances. It moves a
  // dummy figure only through the lines that read a resistance total (Double Rainbow, "for every 1% … Resistance", World Within).
  const armorResistance = planner?.resistances ? (planner.resistances.sources || []).find((source) => (source.armorRead || source.armorGate) && source.text === normalizePercentageText(String(text || "")).replace(/^.*:\s*/, "").trim()) : null;
  if (armorResistance) return !(armorResistance.value > 0) ? "Inactive" : (planner.modifierTexts || []).some((line) => RESISTANCE_READER.test(String(line.text))) ? "In calc" : "Counted in stats";
  // "<Aura> gains an additional effect: <modifiers>" (src/aura-gained-effects.js): the Aura's state and the clauses' readers decide.
  const gainedAura = planner ? auraGainedLineStatus(text, planner) : null;
  if (gainedAura) return gainedAura;
  // Regain enablers on attack Critical Strike (Ranger Legendary Medium Talents; user-stated 2026-10-14; src/regain-model.js):
  // In calc when the talent drives a Regain pool that a used Regain line reads; otherwise Life / Energy Shield recovery only.
  // The Life balance's inputs (src/life-balance.js, 2026-11-11 build audit G4): with a settled balance, the Life recovery and loss lines set
  // the current Life every consume and Life reader takes.
  const balanceInput = lifeBalanceLineStatus(text, planner);
  if (balanceInput) return balanceInput;
  // An Affliction rate line ("+N Affliction inflicted per second", Magmaskull's "-6 Affliction Per Second for every +10% Affliction Effect") where
  // the first infliction puts the dummy at 100 (Magmaskull's "Changes the initially inflicted Affliction to 100", src/initial-affliction.js) and
  // nothing removes it: the rating is 100 from the first infliction on, whatever the rate (badge movement probe 2026-11-15).
  { const rateText = normalizePercentageText(String(text || "")).trim();
    if (/^[+-]?[\d.]+ Affliction (?:inflicted )?Per Second\b/i.test(rateText) && afflictionRatePinned(planner, afflictionRateLineValue(rateText, planner))) return "No DPS effect"; }
  const enabler = regainEnablerStatus(text, planner);
  if (enabler) return enabler;
  const regainAmount = regainAmountStatus(text, planner);
  if (regainAmount) return regainAmount;
  // Approaching Nightfall's two clauses (src/approaching-nightfall.js): the settlement on Reaping and the Ailment Duration.
  const nightfall = planner?.activation ? nightfallLineStatus(normalizePercentageText(String(text || "")).trim(), planner) : null;
  if (nightfall) return nightfall.status;
  const buffTiming = buffTimingLineStatus(text, planner);
  if (buffTiming) return buffTiming;
  let found = null;
  // "[Core] effect" lines are judged as their body (the intake reads only the body; a conditional body must not be split
  // with the bracket still on it). Dedicated bracket names keep their text (src/granted-core-lines.js).
  const [whole, ...rest] = variants(stripGrantedCore(normalizePercentageText(String(text || "")).trim()));
  for (const clause of [whole, ...rest]) {
    // A stripped variant keeps the generic damage rule only behind a label-like prefix ("Psychic: Legendary
    // Medium Talent: +9% damage"), not behind a sentence ("… changes the base effect of Tenacity Blessing to: …").
    const prefix = clause === whole ? "" : whole.slice(0, whole.length - clause.length);
    found = clauseStatus(clause, planner, { allowGeneric: clause === whole || LABEL_PREFIX.test(prefix) || BRACKET_PREFIX.test(prefix) });
    if (found) break;
  }
  if (found === null) for (const clause of [whole, ...rest]) { found = familyStatus(clause); if (found) break; }
  // Armor and Defense on every other origin (kismets, pacts, memories, prisms): In calc with a per-Armor reader, as on gear, talents and slates.
  if ((found === null || found === "No DPS effect") && [whole, ...rest].some(armorLine)) return armorLineStatus([whole, ...rest].find(armorLine), planner);
  if ((found === null || found === "No DPS effect" || found === "Counted in stats") && [whole, ...rest].some((clause) => energyShieldLineStatus(clause, planner))) return "In calc";
  if ((found === null || found === "No DPS effect" || found === "Counted in stats") && [whole, ...rest].some((clause) => maxLifeLineStatus(clause, planner))) return "In calc";
  if ((found === null || found === "No DPS effect") && isCharacterStatLine(text)) return "Counted in stats";
  return found;
}

/**
 * Whether Max Life sizes the build's damage through its Life consumed (6 T claim audit B1, 2026-12-21): a "% of current Life" consume (the
 * Attack / skill-use / Seething Spirit copies, the drains, a supported skill's share of current Life) on a measured consumption model feeds
 * an absolute "for every N Life consumed recently" reader in force (a "% of Max Life consumed" reader is a ratio Max Life leaves unchanged),
 * and Max Life is not fixed ("Your Max Life is set to N").
 */
export function maxLifeFeedsConsumeReader(planner = context) {
  const model = planner?.lineEffects?.state?.resourceConsumption;
  if (!model?.measured) return false;
  const current = [model.attackConsume, model.skillConsume, model.spiritConsume, model.drainConsume].some((item) => Number(item?.lifePerSecond) > 0)
    || (model.skills || []).some((skill) => Number(skill.currentLifePercent) > 0 && Number(skill.castsPerSecond) > 0);
  if (!current || (planner.modifierTexts || []).some((item) => /^Your Max Life is set to [\d.]+$/i.test(String(item.text || "").trim()))) return false;
  return (planner.lineEffects?.lines || []).some((line) => line.active && line.status === "In calc" && line.condition === "resourceConsumed" && /^life$/i.test(String(line.params?.resource || "")) && !line.params?.percentOfMax);
}
// A line that writes Max Life ("+N / +X% (additional) Max Life", "+X% Max Life and Max Energy Shield / Max Mana") where Max Life feeds the
// consumes: "In calc", else null.
export function maxLifeLineStatus(clause, planner = context) {
  return parseCharacterStatClause(clause).some((item) => item.stat === "maxLife") && maxLifeFeedsConsumeReader(planner) ? "In calc" : null;
}

/**
 * A Regain amount line's status ("+X% Life Regain", "+X% Energy Shield Regain", "-10% Life Regain and Energy Shield Regain"), or
 * null when the text is not one. The Regain model (src/regain-model.js) Regains only with a non-zero amount, so the amount decides
 * whether a "When Regaining …" / "Regained in the last N s" line of the build holds (gear affix audit 2026-10-22: the -10% line
 * moved the Erika build while it read Counted in stats). In calc where the build carries such a line and this line decides whether
 * a pool it names Regains (the pool's amount crosses 0 with it); otherwise the amount is recovery only.
 */
export function regainAmountStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  const match = clean.match(/^([+-][\d.]+)% (Life Regain|Energy Shield Regain|Life Regain and Energy Shield Regain)$/i);
  if (!match || !planner?.activation) return null;
  const reads = (planner.lineEffects?.lines || []).some((line) => line.condition === "regained" || /^When Regaining\b/i.test(line.text || ""));
  const value = Number(match[1]);
  const pools = /and/i.test(match[2]) ? ["life", "energyShield"] : /Energy Shield/i.test(match[2]) ? ["energyShield"] : ["life"];
  const regain = planner.lineEffects?.combat?.regain;
  const decides = pools.some((pool) => { const amount = Number(regain?.pools?.[pool]?.uncappedPercent) || 0; return value > 0 ? amount > 0 && amount - value <= 0 : amount <= 0 && amount - value > 0; });
  return reads && decides ? "In calc" : "Counted in stats";
}

// The lines the Life balance reads (src/life-balance.js; 2026-11-11 build audit G4): Life Regain and its interval, Life Path's double and gate,
// Split Form's no-hit label, the Restoration Over Time share, Ancestral Hate's interval share, Life Regeneration, Eternal Sun's "when Life is
// not full" Regeneration, Chaos Abyss's loss and Tide of the Styx's "Non-Full Life state will be considered as Low Life".
const LIFE_BALANCE_INPUTS = [
  /^[+-][\d.]+% Life Regain(?: and (?:Energy )?Shield Regain| and Energy Shield Regain)?$/i, /^[+-][\d.]+% additional (?:Life )?Regain Interval$/i,
  /^(?:Double Life Regain|Life Regain doubles)$/i, /^Life Regain is only effective when Life is lower than [\d.]+ ?%$/i, /^Life Regain no longer requires a hit to activate$/i,
  /^Converts [\d.]+% of Life Regain and (?:Energy )?Shield Regain to Restoration Over Time$/i, /^Additional bonuses to Energy Shield Regain Interval also apply to Life Regain Interval/i,
  /^Regenerates [\d.]+% Life per second(?: when Life is not full)?$/i, /^Regenerates [\d.]+ Life per second$/i, /^[+-][\d.]+% (?:additional )?Life Regeneration Speed$/i,
  /^Loses [\d.]+% current Life(?: and Energy Shield)? when inflicting \w+ ?\. Interval: [\d.]+ ?s$/i, /^Non- ?Full Life state will be considered as Low Life$/i
];
/** A Life balance input line's status, or null when the build settles no balance or the text is not one. */
export function lifeBalanceLineStatus(text, planner = context) {
  const balance = planner?.lineEffects?.state?.lifeBalance;
  if (!balance?.settled) return null;
  const own = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim().replace(/^\[[^\]]+\]\s*/, "");
  // "When Armor is no lower than N, +X% Life Regeneration Speed" (record 103214): its body while the combat Armor holds the gate.
  const gate = armorGateClause(own), clean = gate && LIFE_BALANCE_INPUTS.some((pattern) => pattern.test(gate.body)) ? gate.body : own;
  if (gate && clean === gate.body && !(Number(planner.lineEffects.state.combatArmor?.value) >= gate.required)) return "Inactive";
  if (!LIFE_BALANCE_INPUTS.some((pattern) => pattern.test(clean))) return null;
  // A Regeneration Speed line scales the build's Life Regeneration: with none (Regeneration 0 Life/s) it changes nothing.
  if (/^[+-][\d.]+% (?:additional )?Life Regeneration Speed$/i.test(clean) && !(Number(balance.regenerationPerSecond) > 0)) return "No DPS effect";
  return lifePinnedBySeal(balance) ? "No DPS effect" : "In calc";
}
/**
 * True when the seal leaves at most 1 Life unsealed (the client keeps 1 Life): every Life state and Life lost reading is then the seal's, so no
 * Life balance input can move it (badge movement probe 2026-11-15: Erika's Tide of the Styx, Life Regeneration Speed and Ghost Slaughter's drain
 * read In calc at 0.01% unsealed and moved nothing).
 */
export function lifePinnedBySeal(balance) {
  return Boolean(balance?.settled) && Number(balance.maxLife) * Number(balance.unsealedPercent) / 100 <= 1;
}

/** A Regain enabler line's status (src/regain-model.js), or null when the text is not one. */
export function regainEnablerStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  const kind = REGAIN_ENABLERS.find((item) => new RegExp(item.pattern.source.replace(/^\^/, ""), "i").test(clean));
  if (!kind) return null;
  const regain = planner?.lineEffects?.combat?.regain;
  const driven = Boolean(regain?.active && regain.pools?.[kind.pool]?.drivenBy?.length);
  const used = (planner?.lineEffects?.lines || []).some((line) => line.active && (line.condition === "regained" || /^When Regaining\b/i.test(line.text || "")));
  return driven && used ? "In calc" : "No DPS effect";
}

// ---- Engine-aware statuses for parsed keys (talent batch T7) -------------------------------
// The talent / slate / gear parsers know which engine family reads a key (src/talent-text-effects.js routes); this
// says whether the build has that engine: a line the build cannot use reads "Inactive" (damage) or "Counted in stats"
// (speed and crit stats), never "In calc" (research/talent-batch-2026-10-12.md §3.1, §3.2).
export function plannerEngines(planner = context) {
  if (!planner || typeof planner !== "object" || !planner.activation) return null;
  const active = planner.activation.activeNames || new Set();
  const beam = active.has("Scorching Beam");
  const setupTags = (key) => new Set(planner.activation.setups?.find((setup) => setup.setupKey === key)?.tags || []);
  const hits = (planner.skillHits || []).filter((hit) => hit.modeled);
  const dots = (planner.skillDots || []).filter((dot) => dot.modeled);
  const baseIgnite = planner.theoretical?.totals?.baseIgniteDamage?.max > 0;
  const igniteAppliers = beam || (planner.igniteAppliers || []).length > 0;
  // An applier with Ignite chance (src/ailment-applications.js): without one a base Ignite line starts nothing.
  // A not-Ignited chance alone ("+X% Ignite Chance against enemies that haven't been Ignited") counts: the dummy starts clean (10 T Barrier Burst
  // triage L1, 2026-11-18).
  const igniteChance = (planner.igniteAppliers || []).some((applier) => applier.chancePercent > 0 || applier.notActiveChancePercent > 0);
  const otherAilment = ["trauma", "wilt"].some((key) => planner.ailments?.[key]?.base?.max > 0);
  const ignite = baseIgnite && igniteChance;
  return {
    beam, hits, dots, ignite, igniteAppliers, otherAilment,
    // Damage types of the DoTs on the dummy (Ignite Fire, Trauma Physical, Wilt Erosion, each skill DoT's own type).
    dotTypes: new Set([...(ignite ? ["Fire"] : []), ...(planner.ailments?.trauma?.base?.max > 0 ? ["Physical"] : []), ...(planner.ailments?.wilt?.base?.max > 0 ? ["Erosion"] : []), ...dots.map((dot) => dot.damageType).filter(Boolean)]),
    igniteChance, baseIgnite,
    reaping: Boolean(planner.theoretical?.combat?.reaping?.sources?.some((source) => source.minimum?.triggersPerSecond > 0)) || (planner.damagePaths?.twentySeconds?.reaping?.sources || []).some((source) => source.triggersPerSecond > 0 || source.intervalSeconds < Infinity),
    anyHit: beam || hits.length > 0,
    anyDot: ignite || otherAilment || dots.length > 0,
    spellHit: beam || hits.some((hit) => setupTags(hit.setupKey).has("Spell")),
    // Every non-attack hit takes the cast-rate ledger (a Terra's "fixed" cadence still has a cast-speed use time).
    castRate: beam || hits.some((hit) => hit.rate?.speedType !== "attack-speed") || dots.some((dot) => !(dot.profile?.refreshPerSecond > 0) && !(dot.profile?.recast && dot.profile.recast.speedType !== "cast-speed")),
    attackRate: hits.some((hit) => hit.rate?.speedType === "attack-speed"),
    channeled: beam || hits.some((hit) => /^channel/.test(hit.rate?.useModel || "")) || dots.some((dot) => dot.profile?.channeled),
    affliction: planner.conditions?.affliction !== false,
    aura: (planner.aura?.entries || []).some((entry) => active.has(entry.name))
  };
}

// build-mechanics marks the lines it put on the beam hit ledger and the Ignite / DoT ledger ("… (hits and damage over
// time)", "Counted by the talent totals (…)"). Those ledgers only reach the dummy through the beam and the DoT engines;
// in a build with neither (a Minion or attack-only build) the note says nothing about dummy damage (talent batch T7).
function recognizedOnIdleLedger(note, planner, text = "") {
  const engines = plannerEngines(planner);
  if (!engines) return false;
  if (/^Counted by the (?:talent|slate|pact|equipment|hero memory) /i.test(note)) return !engines.beam && !engines.anyDot;
  // A note joining several ledgers ("Fire penetration (hits and Ignite); Lightning penetration (Lightning damage over time)") is idle when every
  // part is (badge fix 2026-11-30, 22 T Iris line sweep: Fallen Starlight's "Damage Penetrates 1.5% Elemental Resistance" read In calc on a
  // build that deals no damage of its own, its last part's typed route unmatched).
  const parts = String(note).split(/; (?=[A-Z])/);
  if (parts.length > 1) return parts.every((part) => recognizedOnIdleLedger(part, planner, text));
  const route = note.match(/\((?:(?:Physical|Fire|Cold|Lightning|Erosion) )?(hits|hits and damage over time|hits and Ignite|damage over time|Ignite)\)$/);
  if (!route) return false;
  const hits = /hits/.test(route[1]) && engines.beam;
  const types = classifyDamageLine(text)?.damageTypes;
  const typedDot = engines.anyDot && (!types || [...types].some((type) => engines.dotTypes.has(type)));
  const dot = /damage over time/.test(route[1]) ? typedDot : /Ignite/.test(route[1]) ? engines.ignite : false;
  return !hits && !dot;
}

/**
 * Intelligence lines ("+X Intelligence", "+X to All Stats", "+X% Intelligence"): In calc where a ledger takes the
 * Intelligence main-stat line (the beam / Ignite ledgers, a skill hit whose main stat is Intelligence); a stat-sheet line
 * otherwise (gear-pact batch chunk 2: "+20 to All Stats" read In calc on attack and Minion builds).
 */
export function intelligenceLineStatus(planner = context, stats = ["Intelligence"]) {
  if (!planner?.activation) return "In calc";
  return plannerContributions(planner).some((entry) => stats.some((stat) => new RegExp(`Total ${stat}|${stat} main stat|Main stats[^(]*\\([^)]*${stat}`, "i").test(`${entry.source} ${entry.text}`)) && entry.value) ? "In calc" : "Counted in stats";
}

// Whether taking a Strength / Dexterity / Intelligence line out changes what a line in force makes of your attributes against one another: the lowest one and
// its ties (Goddess of Knowledge's Dirge, record 1033360236), "the highest / lowest stat", "any two equal" (Howling Gale audit P3a, 2026-12-29: +75
// Dexterity held a three-way tie, ×0.228 without it, while it read Counted in stats).
const ATTRIBUTE_READINGS = {
  highestStat: (values) => Math.max(...values),
  lowestStat: (values) => Math.min(...values),
  anyTwoStatsEqual: (values) => { const whole = values.map(Math.floor); return new Set(whole).size < 3; },
  lowestAttributeTied: (values, params) => { const low = Math.floor(Math.min(...values)); return values.filter((value) => Math.floor(value) === low).reduce((factor, value) => factor * (1 + Math.min(params.cap, value / params.every * params.per) / 100), 1); }
};
function attributeComparisonMoves(planner, stats, value, percent) {
  const own = planner?.lineEffects?.state?.stats;
  if (!own || !(value !== 0)) return false;
  const names = ["Strength", "Dexterity", "Intelligence"], held = names.map((name) => Math.max(0, Number(own[name.toLowerCase()]) || 0));
  const without = held.map((total, index) => !stats.includes(names[index]) ? total : Math.max(0, percent ? total / (1 + value / 100) : total - value));
  return (planner.lineEffects.lines || []).some((line) => line.active && ["In calc", "Provisional"].includes(line.status) && ATTRIBUTE_READINGS[line.condition]
    && ATTRIBUTE_READINGS[line.condition](held, line.params || {}) !== ATTRIBUTE_READINGS[line.condition](without, line.params || {}));
}

/** "+X Strength / Dexterity" (and "% Strength / Dexterity"): main-stat damage where a modeled skill has that main stat (chunk 3). */
export function mainStatLineStatus(text, planner = context) {
  // Legendary audit 2026-10-22: two- and three-attribute lines ("+15 Dexterity and Intelligence", "+25 Strength and Dexterity") and
  // "+N to All Stats" take the same checks (they moved builds while they read Counted in stats). A lone Intelligence line keeps
  // its own reader (intelligenceLineStatus via the caller).
  // "+X% All Stats" (Ninth Apostle's Magic Shield; 8 T Ghost Blade audit B2: it moved ×0.948 through Dexterity while it read Counted in stats) too.
  const match = String(text).match(/^[+-][\d.]+%? ((?:Strength|Dexterity|Intelligence)(?:(?:,? and |, )(?:Strength|Dexterity|Intelligence))*)$|^[+-][\d.]+%? (?:to )?All Stats$/i);
  const named = match?.[1] ? match[1].split(/,? and |, /).map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase()) : null;
  if (match && planner?.activation && attributeComparisonMoves(planner, named || ["Strength", "Dexterity", "Intelligence"], Number(String(text).match(/^[+-][\d.]+/)[0]), /^[+-][\d.]+%/.test(String(text)))) return "In calc";
  if (!match || (named && named.length === 1 && named[0] === "Intelligence")) return null;
  // Without a build (no coverage context) Strength / Dexterity keep their stat-sheet reading.
  if (named && !planner?.activation) return null;
  const stats = named || ["Intelligence", "Strength", "Dexterity"];
  // Gear affix audit 2026-10-22 ("+7% Dexterity" moved the Erika build while it read Counted in stats): a modeled skill hit whose
  // main-stat bonus holds the stat (src/skill-hit-model.js mainStatParts), or a "per N <Stat>" line of the build, reads it too.
  if (planner?.activation) {
    if ((planner.skillHits || []).some((hit) => hit.modeled && (hit.mainStatParts || []).some((part) => stats.includes(part.stat) && part.value))) return "In calc";
    if ((planner.modifierTexts || []).some((line) => stats.some((stat) => new RegExp(`(?:per|for every) \\d+ ${stat}\\b`, "i").test(String(line.text ?? ""))))) return "In calc";
  }
  return intelligenceLineStatus(planner, stats);
}

// Armor sources read on every origin (2026-11-09, 25 T gaps 3 / 4): "+X% (additional) Armor per stack of <Blessing> Blessing owned" (records
// 86093 / 60091; combat Armor, src/combat-armor.js), In calc with a per-Armor reader and the Blessing held, Inactive without the Blessing, No DPS
// effect without a reader (combat only, not a panel stat); and the lines that write a defence on one equipped item ("+X% Defense gained from
// Chest Armor", "… from Shield", …; node 321, src/item-defence-lines.js): Inactive where no equipped piece it names has the defence (no Shield
// held), In calc where a defence it raises has a damage reader, else Counted in stats.
const armorReader = (planner) => (planner?.lineEffects?.lines || []).some((line) => line.active && (line.condition === "perArmor" || (line.condition === "armorAtLeast" && line.status === "In calc")));
const DEFENCE_READERS = {
  armor: armorReader,
  evasion: (planner) => (planner?.lineEffects?.lines || []).some((line) => line.active && line.status === "In calc" && ["perEvasion", "evadedRecently"].includes(line.condition)),
  // Barrier Burst's Shield, and "Adds <Type> Damage equal to X% of Max Energy Shield …" (record 760948544, condition percentOfPool) while it holds.
  maxEnergyShield: (planner) => (planner?.skillHits || []).some((hit) => hit.modeled && hit.itemMainSkill?.kind === "barrierBurst")
    || (planner?.lineEffects?.lines || []).some((line) => line.active && line.condition === "percentOfPool" && line.params?.pool === "maxEnergyShield")
};
// An Aura whose own buff is defence only (Precise: Energy Fortress's Energy Shield, Precise: Steadfast's Armor, an Evasion Aura): whether a damage
// reader takes any of it (DEFENCE_READERS). null when the buff carries a stat that is not one of these defences (a damage Aura: the reading stands).
// 15 T Hound's Fangs audit B5 (2026-12-21): the Aura Effect support clauses on such an Aura read Counted in stats where nothing reads it.
const AURA_DEFENCE_STATS = Object.freeze({ maxEnergyShield: "maxEnergyShield", additionalMaxEnergyShieldPercent: "maxEnergyShield", maxEnergyShieldPercent: "maxEnergyShield", armor: "armor", additionalArmorPercent: "armor", armorPercent: "armor", evasion: "evasion", additionalEvasionPercent: "evasion", evasionPercent: "evasion" });
export function defensiveAuraRead(entry, planner = context) {
  const keys = Object.keys(entry?.effectiveEffects || {}).filter((key) => Number(entry.effectiveEffects[key]));
  if (!keys.length || !keys.every((key) => AURA_DEFENCE_STATS[key])) return null;
  return [...new Set(keys.map((key) => AURA_DEFENCE_STATS[key]))].some((stat) => DEFENCE_READERS[stat](planner));
}
// A plain Max Energy Shield line ("+N / +X% (additional) Max Energy Shield", "+N / +X% gear Energy Shield", "+X% Max Life and Max Energy Shield"):
// In calc where a reader turns the Energy Shield into damage, else null (the stat sheet's Counted in stats). Ghost Blade ES audit G1, 2026-12-16.
export const energyShieldLineStatus = (text, planner = context) => {
  const parts = parseCharacterStatClause(text);
  return parts.length && parts.some((part) => part.stat === "maxEnergyShield") && DEFENCE_READERS.maxEnergyShield(planner) ? "In calc" : null;
};
// The Armor a plain line writes: "+N / +X% (additional) Armor", "+N Armor and Evasion", "+X% Defense" (Armor, Evasion and Max Energy Shield). One rule
// for all of them, held conditional bodies and a piece's own "+N gear Armor" included: In calc where a defence the line raises has a damage reader, else
// Counted in stats (Thea Groundshaker audit §7, 2026-12-13: the percent Armor lines read In calc and the flat ones, "+X% Defense" and "+35% Armor if
// you have Blocked recently" Counted in stats, though each moved the figure).
const ARMOR_BODY = /^[+-][\d.]+%? (?:additional )?(Armor|Armor and Evasion|Defense|Max Life and Defense)(?: \(multiplies\)|,? [+-][\d.]+% Physique)?$/i;
// A piece's own flat Armor always counts; its "+X% gear Armor" raises the piece's flat Armor, which the gear badge checks (src/calculation-coverage.js).
const FLAT_GEAR_ARMOR = /^\+[\d.]+ gear Armor$/i;
const ARMOR_LINE_STATS = { armor: ["armor"], "armor and evasion": ["armor", "evasion"], defense: ["armor", "evasion", "maxEnergyShield"], "max life and defense": ["armor", "evasion", "maxEnergyShield"] };
/** The defences a plain line writing Armor raises, or null for any other line. */
const armorLineStats = (text) => { const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim(), body = clean.match(ARMOR_BODY); return body ? ARMOR_LINE_STATS[body[1].toLowerCase()] : FLAT_GEAR_ARMOR.test(clean) ? ["armor"] : null; };
const armorLine = (text) => armorLineStats(text) !== null;
/** Its badge; null for a line that writes no Armor. `stats`: the defences, where the caller knows them (a piece's "+X% gear Armor" beside its flat Armor). */
export const armorLineStatus = (text, planner = context, { stats = armorLineStats(text) } = {}) => (stats ? (planner && stats.some((stat) => DEFENCE_READERS[stat](planner)) ? "In calc" : "Counted in stats") : null);
const itemDefenceLineStatus = (text, planner) => {
  const parsed = parseItemDefenceLine(text);
  if (!parsed) return null;
  if (!planner?.equipment) return "Counted in stats";
  const raised = defencesRaised(parsed, planner);
  return !raised.length ? "Inactive" : raised.some((stat) => DEFENCE_READERS[stat](planner)) ? "In calc" : "Counted in stats";
};
const PER_BLESSING_ARMOR_LINE = /^\+?[\d.]+% (?:additional )?Armor per stack of (Tenacity|Focus|Agility) Blessing owned$/i;
export const armorSourceLineStatus = (text, planner = context) => {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  const perBlessing = clean.match(PER_BLESSING_ARMOR_LINE);
  if (!perBlessing) return itemDefenceLineStatus(clean, planner);
  if (!armorReader(planner)) return "No DPS effect";
  const stacks = new RegExp(`\\d+ ${perBlessing[1]} Blessing stacks\\)$`, "i");
  return (planner?.lineEffects?.state?.combatArmor?.sources || []).some((item) => stacks.test(item.text)) ? "In calc" : "Inactive";
};

// Label 3001110 lines ("Ignores Armor when an Elite is Nearby"; src/ignore-armor.js): In calc where the line holds and a hit of yours takes it, Inactive
// while the dummy is away or no hit does. Null for another line, and for one whose condition is not read here (Legendary Soldier Spectacles' Renown).
export function ignoreArmorLineStatus(text, planner = context) {
  if (!planner?.activation || !ignoreArmorGrant({ text })) return null;
  const [line] = ignoreArmorSources([{ text, source: null }], { nearTarget: planner.conditions?.nearTarget !== false });
  if (line.unread) return null;
  if (!line.held) return "Inactive";
  const setups = planner.activation.setups || [], hits = new Set((planner.skillHits || []).filter((hit) => hit.modeled).map((hit) => hit.setupKey));
  const reached = (setup) => ignoreArmorFor([line], () => setupEventTagIds(setup, setup?.tags || [])).length > 0;
  return setups.some((setup) => (hits.has(setup.setupKey) || (setup.name === "Scorching Beam" && planner.activation.activeNames?.has("Scorching Beam"))) && reached(setup)) ? "In calc" : "Inactive";
}

// Label 3001435 lines (src/scorch-label.js): see clauseStatus.
export function scorchLabelLineStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  if (!planner?.activation || !isScorchLabelLine(clean)) return null;
  const own = (planner.firesAllure?.scorch?.sources || []).find((item) => !item.core && item.text === clean);
  if (own) return own.held && planner.firesAllure.scorch.canApply ? "In calc" : "Inactive";
  const engines = plannerEngines(planner);
  const igniteBase = Boolean(engines?.baseIgnite) || (planner.igniteAppliers || []).some((applier) => Number(applier.baseExtra?.max ?? applier.baseExtra) > 0);
  return engines?.igniteChance && igniteBase ? "In calc" : "Inactive";
}

/**
 * A plain stat line with a reader on some builds only (badge movement probe 2026-11-01: each moved Erika under a neutral badge): Movement
 * Speed (the Mobility attacks' 75% share, Wind Stalker's Interest and Cat Dive, Feline Figure), Armor and Defense (the build's per-Armor and
 * Armor-threshold lines; "+X% additional Armor" was No DPS effect, plain Armor Counted in stats), and two-stat main-stat lines. Null: not one.
 */
// A held conditional line whose bodies are all Movement Speed that a Movement Speed reader takes (heldStatLineStatus below; src/planner.js
// conditionalMovementSpeed adds held conditional Movement Speed to the combat figure the readers after the line resolver take).
// A reader of the Max Mana pool that moves damage (Rosa bug report check 2026-12-07, Keen Intellect's Defensive clause): a line in force that reads
// Max Mana ("for every N Max Mana owned / you have": the per-Max-Mana damage lines, Rosa's Max Mercury Pts; "equal to X% of Max Mana").
const MAX_MANA_READER = /\b(?:for every|per) [\d,.]+ Max Mana(?: owned| you have)?\b|\bequal to [\d.]+% of (?:your )?Max Mana\b/i;
const MAX_MANA_BODY = /^[+-][\d.]+% (?:additional )?Max Mana$|^[+-][\d.]+ Max Mana$/i;
export function maxManaReaderInBuild(planner = context) {
  return (planner?.lineEffects?.lines || []).some((line) => line.active && line.status === "In calc" && MAX_MANA_READER.test(String(line.text || "")))
    || (planner?.modifierTexts || []).some((line) => line.origin !== "derived" && !line.lineEffect && /\bequal to [\d.]+% of (?:your )?Max Mana\b/i.test(String(line.text || "")));
}
function heldMovementSpeedRead(text, planner, lineEffect = lineEffectFor(planner, text)) {
  return Boolean(lineEffect?.active) && lineEffect.status !== "Inactive" && Boolean(lineEffect.bodies?.length) && lineEffect.bodies.every((body) => /^[+-][\d.]+% Movement Speed$/i.test(normalizePercentageText(String(body.body || "")).trim()) && heldStatLineStatus(body.body, planner) === "In calc");
}
// A Block Chance or Block Ratio line the block model applies (src/block-model.js, its `sources`; 15 T Hound's Fangs audit B1–B3, 2026-12-21): a
// Block Chance part is In calc where a line in force reads the block (Wield My Sword's "+1% additional damage … for every +4% Attack or Spell Block
// Chance", record 720877696, and the other perBlockChance / blockChanceAbove lines, each on the kinds it reads: they read the uncapped chance, so
// any copy moves them), a Block Ratio part where a Block Ratio reader is (Rosa's No Guard under Desperation); else Counted in stats. A line with
// both parts (Dual Kismet: Iron Wall's "-30% Attack Block Chance and +30% Block Ratio while Dual Wielding") reads In calc when either part is read.
// null when the block model does not apply the text (not a block line, or a condition it does not hold).
export function blockLineStatus(text, planner = context) {
  const sources = planner?.block?.sources;
  if (!Array.isArray(sources) || !planner?.lineEffects) return null;
  // (A slate's source text carries its talent's label, "God of War: Micro Talent: +2% Attack Block Chance".)
  const lineOf = (value) => normalizePercentageText(String(value || "")).replace(/\s+/g, " ").trim().replace(/^[^:+-]+: (?:Micro|Medium|Legendary Medium) Talent: /i, "").toLowerCase(), clean = lineOf(text);
  const stats = new Set(sources.filter((item) => lineOf(item.text) === clean).map((item) => item.stat));
  if (!stats.size) return null;
  const readers = (planner.lineEffects.lines || []).filter((line) => line.active && ["In calc", "Provisional"].includes(line.status) && ["perBlockChance", "blockChanceAbove", "blockedRecently"].includes(line.condition));
  // Vigilant Guard's Vigilance (src/support-chunk8.js, condition "vigilance") reads the uncapped Attack + Spell Block Chance, and a "… if you have
  // Blocked recently" line in force needs a Block chance (its best case holds on any): both are readers of every Block Chance copy, as the
  // co-holders of one state each read In calc.
  const vigilance = Object.values(planner.supportEffects || {}).some((effects) => (effects?.clauses || []).some((clause) => clause.condition === "vigilance" && clause.active));
  const reads = (kind) => vigilance || readers.some((line) => line.condition === "blockChanceAbove" ? line.params?.kind === kind : line.condition === "perBlockChance" && line.params?.kind === "attack" ? kind === "attack" : true);
  const chance = (stats.has("attackChance") && reads("attack")) || (stats.has("spellChance") && reads("spell")) || (stats.has("bothChance") && (reads("attack") || reads("spell")));
  const ratio = [...stats].some((stat) => /^(?:ratio|fixedRatio)/.test(stat)) && Boolean(planner.lineEffects.state?.rosa?.chariot?.noGuard?.active);
  return chance || ratio ? "In calc" : "Counted in stats";
}

// Blur Effect and Blur gain lines (15 T Hound's Fangs audit B4, 2026-12-21): No DPS effect where nothing on the build reads Blur, so neither its
// effect nor its uptime moves a figure (no "while Blur is active" / "after Blur ends" / per-Blur-Rating damage line, Stealth Stab, Stab In The Back,
// Daze or a Blur crowd control effect, and no Movement Speed reader for Blur's Movement Speed; Blur's own avoidance is defence). null otherwise
// (the line's own reading stands), and null for a text that is neither.
const BLUR_LINE = /^(?:\+?[\d.]+% Blur Effect|\+?[\d.]+% chance to (?:gain|regain) Blur\b.*|Gains Blur\b.*)$/i;
export function blurLineStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  const blur = planner?.blurEffects;
  if (!BLUR_LINE.test(clean) || !blur || !planner?.activation || /\bdefeat/i.test(clean)) return null;
  // A Blur gain this build cannot trigger keeps its Inactive / Not on dummy (refineCoverage's blur-source reading; "Not independently modeled"
  // does not enter this rule there).
  const own = refineCoverage("Not independently modeled", clean, planner);
  if (own === "Inactive" || own === "Not on dummy") return own;
  const lineReads = (planner.lineEffects?.lines || []).some((line) => line.active && ["In calc", "Provisional"].includes(line.status) && /blur/i.test(String(line.condition || "")));
  const movementReads = (blur.movementSources || []).length > 0 && heldStatLineStatus("+1% Movement Speed", planner) === "In calc";
  // Any other line of the build that names Blur reads it (a name-read core such as Subtle Impact's "+30% additional Damage Over Time while Blur is
  // active", a "Blur gains an additional effect" line, a support clause per Blur Rating), unless its body is defence only (Evasion, Armor, Defense,
  // Energy Shield) or Movement Speed with no Movement Speed reader. Conservative: an unknown reader keeps the line's own reading.
  const defenceOnly = /^(?:\[[^\]]+\]\s*)?[+-]?[\d.]+%? (?:additional )?(?:Evasion|Armor|Defense|Max Energy Shield|Energy Shield)\b/i;
  const otherLine = (raw) => String(raw ?? "").split(/\r?\n/).map((part) => normalizePercentageText(part).replace(/\s+/g, " ").trim()).some((part) => /Blur/i.test(part) && !BLUR_LINE.test(part) && !defenceOnly.test(part) && (!/Movement Speed/i.test(part) || heldStatLineStatus("+1% Movement Speed", planner) === "In calc"));
  const textReads = (planner.modifierTexts || []).some((line) => otherLine(line.text)) || Object.values(planner.supportEffects || {}).some((effects) => (effects?.clauses || []).some((clause) => clause.active !== false && otherLine(clause.text)));
  const reads = (blur.damageSources || []).length > 0 || blur.afterEnd || blur.afterEndHeld || blur.stealth || blur.stealthTaken || Number(blur.crowdControlEffectPercent) > 0 || lineReads || movementReads || textReads;
  return reads ? null : "No DPS effect";
}

/**
 * A build-wide "+X% Knockback distance" line: In calc where a line in force turns the distance into damage ("X% of the increase/decrease on Knockback
 * distance is also applied to damage bonuses", "+X% … for every +Y% Knockback distance"; src/knockback-distance.js) and
 * this line moves what it gives, i.e. its cap is not reached without it. null for another line or with no such reader (the push itself does no damage).
 */
export function knockbackDistanceLineStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim(), own = Number(clean.match(/^([+-]?\d+(?:\.\d+)?)% Knockback distance$/i)?.[1]);
  const state = planner?.lineEffects?.state;
  if (!own || !state) return null;
  const carried = (state.knockbackDistanceSources || []).filter((item) => normalizePercentageText(String(item.text ?? "")).replace(/\s+/g, " ").trim() === clean || item.value === own).map((item) => item.value);
  // With the line and without it (a line the build does not carry: with it added), at each total a modeled skill reads (its own supports' distance joins).
  const change = carried.length ? -carried.reduce((best, value) => Math.abs(value) > Math.abs(best) ? value : best, 0) : own;
  const totals = knockbackDistanceTotals(planner);
  return (planner.lineEffects.lines || []).some((line) => KNOCKBACK_CONVERTERS.includes(line.condition) && ["In calc", "Provisional"].includes(line.status) && totals.some(({ total }) => Math.abs(knockbackGiven(line, total) - knockbackGiven(line, total + change)) > 1e-9)) ? "In calc" : null;
}

/** A plain "+X% (additional) Movement Speed" line's badge, on any origin (pact nodes and hero memories too; F2, 2026-12-22). null for another line. */
export function movementSpeedLineStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  return planner && /^[+-][\d.]+% (?:additional )?Movement Speed$/i.test(clean) ? heldStatLineStatus(clean, planner) : null;
}

export function heldStatLineStatus(text, planner = context) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  // A Focus skill that gains Focus Pts per metre moved (Thunder Focus, Precise: Thunder Focus: `profile.focus.pointsPerMeter`) reads the player's
  // movement speed, the increased sum and each additional factor (src/focus-pool.js, src/dummy-target.js
  // playerMoveSpeed; badge movement probe 2026-11-15: Mountain Howling's "-20 % Movement Speed" and Furious Man's Body's "-20 % additional
  // Movement Speed" moved Erika's Precise: Thunder Focus while they read Counted in stats).
  const perMetre = () => (planner?.skillHits || []).some((hit) => hit.modeled && Number(hit.profile?.focus?.pointsPerMeter) > 0);
  // Activation Medium: Rhythm's bonus per metre between two triggered uses (src/metres-per-use.js; F2, 2026-12-22) reads the same speed, unless it is
  // at its cap with and without this line: the line taken out when the build carries it, added when it is a preview.
  const perUse = () => {
    const speed = planner?.playerMoveSpeed, value = Number(clean.match(/([+-]?[\d.]+)%/)?.[1]);
    if (!speed || !Number.isFinite(value)) return false;
    const plain = clean.replace(/^Feline Steps: /i, ""), carried = (planner.modifierTexts || []).some((line) => normalizePercentageText(String(line.text ?? "")).replace(/\s+/g, " ").replace(/^Feline Steps: /i, "").trim() === plain);
    const next = /additional Movement Speed/i.test(clean) ? { ...speed, additionalFactor: carried ? speed.additionalFactor / Math.max(1e-9, 1 + value / 100) : speed.additionalFactor * (1 + value / 100) } : { ...speed, increasedPercent: speed.increasedPercent + (carried ? -value : value) };
    return perMetreReads(planner, playerMoveSpeed(next).metersPerSecond);
  };
  if (/^(?:Feline Steps: )?[+-][\d.]+% Movement Speed(?: for Nearby allies and you)?$/i.test(clean)) {
    const state = planner?.lineEffects?.state;
    // The Movement Speed shares on a skill's speed: the Mobility attacks' own 75% (811059904), a support clause's "X% of the bonuses for
    // Movement Speed is also applied to the additional Attack Speed of the skill" (Thunder Spike: Rumbling Thunder, Groundshaker: Wrathful Vault,
    // the same record; condition movementToAttackSpeed) and Bladerunner's Mobility shares (970091904; 256691184 on a cooldown) (line sweep 2026-11-24: the 10 T Frost Spike
    // build's Movement Speed talents read Counted in stats while Rumbling Thunder read them).
    const shares = (planner?.skillHits || []).some((hit) => hit.modeled && (MOVEMENT_ATTACK_SPEED_SKILLS.has(hit.name) || (hit.rate?.castSpeedSources || []).some((line) => /game recipe 970091904/.test(String(line.text || ""))) || (hit.rate?.cooldownSeconds > 0 && (hit.rate?.cooldownSources || []).some((line) => /game recipe 256691184/.test(String(line.text || "")))))) || Object.values(planner?.supportEffects || {}).some((effects) => (effects?.clauses || []).some((clause) => clause.condition === "movementToAttackSpeed" && clause.active));
    const reads = shares || state?.windStalker?.interest || state?.windStalker?.catDive || state?.felineFigure?.active || perMetre() || perUse();
    return reads ? "In calc" : "Counted in stats";
  }
  // "+X% additional Movement Speed" is its own factor on the player's movement speed only (src/character-stats.js; the stat sheet's increased
  // row and the Mobility attacks' 75% share of increased Movement Speed leave it out).
  if (/^[+-][\d.]+% additional Movement Speed$/i.test(clean) && (perMetre() || perUse())) return "In calc";
  const armor = armorLineStatus(clean, planner);
  if (armor) return armor;
  const energyShield = energyShieldLineStatus(clean, planner);
  if (energyShield) return energyShield;
  const itemDefence = itemDefenceLineStatus(clean, planner);
  if (itemDefence) return itemDefence;
  const block = blockLineStatus(clean, planner);
  if (block) return block;
  // "Your Evasion and Max Energy Shield are fixed at 0" (record 113804): In calc where a line of the build reads Evasion (the fix is what
  // leaves it at 0) or a modeled Barrier Burst the Energy Shield, else Counted in stats.
  if (/^Your Evasion and Max Energy Shield are fixed at [\d.]+$/i.test(clean)) return (planner?.lineEffects?.lines || []).some((line) => ["perEvasion", "evadedRecently"].includes(line.condition)) || DEFENCE_READERS.maxEnergyShield(planner) ? "In calc" : "Counted in stats";
  if (/^[+-][\d.]+ (?:Strength|Dexterity|Intelligence)(?:,? and |, )(?:Strength|Dexterity|Intelligence)/i.test(clean) && planner?.activation) return mainStatLineStatus(clean, planner) === "In calc" || (planner.lineEffects?.lines || []).some((line) => line.active && ["perAllStats", "highestStat", "lowestStat", "lowestAttributeTied"].includes(line.condition)) ? "In calc" : null;
  return null;
}

// An enemy damage-taken line ("+X% additional <Type> Damage taken", "+X% damage taken"): the skill-hit engine reads it by type
// or skill tag, the ailment / skill-DoT engines read typed ones; "Hit Damage taken" (Timid) reaches every hit, the beam
// included (src/planner.js pushes it on the beam hit ledger), and no DoT.
// A gear curse that alone keeps the dummy Cursed between two Terrain of Malice areas (planner.curseState): the hits' "against Cursed enemies" lines read it
// (src/skill-hit-model.js cursedShareLine, 2026-12-27).
function gearCurseHoldsCursed(planner) {
  const board = planner?.curseLimit?.active || [], gear = planner?.mechanics?.curses?.active || [], lapsing = new Map((planner?.terrainCurses || []).filter((entry) => entry.uptimeExact < 1).map((entry) => [entry.name, entry]));
  if (gear.length !== 1 || !lapsing.size || planner.danceOfTheDeep?.cursed || board.some((name) => name !== gear[0].name && !lapsing.has(name))) return false;
  return (planner.skillHits || []).some((hit) => hit.modeled && hit.combat?.dps > 0 && hit.components.some((component) => component.perUse > 0 && [...(component.increased || []), ...(component.additional || [])].some((line) => /\b(?:against|to) Cursed enem/i.test(String(line.text ?? "")))));
}
function takenBodyStatus(body, planner, engines = plannerEngines(planner)) {
  if (!engines) return "In calc";
  const typed = body.match(/(Physical|Fire|Cold|Lightning|Erosion|Spell|Hit) Damage taken$/i)?.[1];
  // Minion hits are hits too: a derived "Hit Damage taken" line (a curse's) reaches them (src/minion-damage-model.js takenLines).
  if (typed && /^Hit$/i.test(typed)) return engines.anyHit || (planner?.minions || []).some((minion) => minion.modeled) ? "In calc" : "Inactive";
  // "Hit <Type> Damage taken" (Open Wounds' derived body; core audit B4): skill hits with a part of that type (converted parts keep
  // their original type) and Minion hits of that type; never a DoT, and the beam ledger does not read it.
  const hitTyped = body.match(/\bHit (Physical|Fire|Cold|Lightning|Erosion) Damage taken$/i)?.[1];
  if (hitTyped) {
    const type = hitTyped[0].toUpperCase() + hitTyped.slice(1).toLowerCase();
    const skillHit = engines.hits.some((hit) => [...(hit.dealtTypes || [hit.damageType]), ...(hit.components || []).flatMap((component) => [component.type, component.originalType])].includes(type));
    const minionHit = (planner?.minions || []).some((minion) => minion.modeled && (minion.skills || []).some((skill) => [skill.type, skill.baseType].includes(type)));
    return skillHit || minionHit ? "In calc" : "Inactive";
  }
  // Untyped "additional damage taken" (an enemy debuff: build-mechanics puts it on the beam and DoT layers too).
  // (Paralysis's "+X% damage taken" too: build-mechanics reads both wordings since the pact scripted-effects batch.)
  if (!typed && /(?:additional )?damage taken$/i.test(body)) return engines.anyHit || engines.anyDot || (planner?.minions || []).some((minion) => minion.modeled) ? "In calc" : "Inactive";
  // Every damage component of the hit counts (added Lightning on an Erosion spell takes Lightning Damage taken).
  const hitTypes = (hit) => new Set([...(hit.dealtTypes || [hit.damageType]), ...(hit.components || []).flatMap((component) => [component.type, component.originalType])].filter(Boolean));
  const hitReads = engines.hits.some((hit) => !typed || (typed === "Spell" ? (planner.activation?.setups?.find((setup) => setup.setupKey === hit.setupKey)?.tags || []).includes("Spell") : hitTypes(hit).has(typed)));
  // "Spell Damage taken" (Frail, the follower's Speed Phantom / Lightning Beam: Spell tag, no Hit tag) reads on a Spell skill's own DoT
  // and so its Reaps (user decision 2026-11-13, 8 T Thornfield audit G8; supersedes the 2026-10-18 hit-only reading there), never on
  // ailments (src/skill-dot-model.js typedLines).
  const spellDot = typed === "Spell" && (engines.dots || []).some((dot) => (planner?.activation?.setups?.find((setup) => setup.setupKey === dot.setupKey)?.tags || []).includes("Spell"));
  const dotReads = typed && (engines.dotTypes.has(typed) || spellDot);
  // The beam (a Fire Spell) reads Spell Damage taken (Frail) and, with its Ignite, Fire Damage taken (Melting Flames; pact
  // scripted-effects batch 2026-10-13) through build-mechanics.
  // The beam's added parts of other types read their own taken lines (src/scorching-beam-hit.js typed; planner.beamTypedTypes): a
  // gear-triggered Vulnerability moved the beam's added Physical while it read Inactive (badge movement probe 2026-11-01).
  const beamReads = /^(?:Spell|Fire)$/i.test(typed || "") ? engines.beam : (planner?.beamTypedTypes || []).includes(typed);
  // Modeled Minions take enemy damage-taken lines of their hits' types (src/minion-damage-model.js; tag scopes are not read).
  // "Spell Damage taken" (Frail, Speed Phantom) reaches a Minion skill whose own tags hold Spell (src/minion-damage-model.js takenLines, G7
  // 2026-11-12: the Spirit Magi's skills); badge movement probe 2026-11-15: a Frail source moved the Frost Magus while it read Inactive.
  const minionReads = !/^Hit$/i.test(typed || "") && (planner?.minions || []).some((minion) => minion.modeled && (!typed || (minion.skills || []).some((skill) => /^Spell$/i.test(typed) ? (skill.tags || []).includes("Spell") : [skill.type, skill.baseType].includes(typed))));
  return hitReads || dotReads || beamReads || minionReads ? "In calc" : "Inactive";
}

/** Daze: In calc while the Blur model applies it and the dummy carries an ailment; Inactive otherwise. */
// True when a "±X% Skill Effect Duration" (kind "duration") or "±X% Cooldown Recovery Speed" (kind "cooldown") line changes
// Aim's derived uptime (src/aim-model.js): removing it when the build carries it, adding it when it is a preview.
function aimLineMoves(value, kind, planner) {
  const aim = planner?.aim;
  if (!aim?.active || aim.uptimeSource !== "derived" || !Number.isFinite(value) || !(aim.durationSeconds > 0) || !(aim.cooldownSeconds > 0)) return false;
  const sum = (list) => (list || []).filter((entry) => entry.kind === "increased").reduce((total, entry) => total + entry.value, 0);
  const duration = sum(aim.durationSources), recovery = sum(aim.cooldownSources);
  const baseDuration = aim.durationSeconds / Math.max(1e-9, 1 + duration / 100), baseCooldown = aim.cooldownSeconds * (1 + recovery / 100);
  // (An item trigger that ignores Aim's cooldown recasts at its interval alone, and Pungent Stimulant Salt when it is ready and its own interval is
  // over: src/aim-model.js aimAverageAt.)
  const uptime = (d, c) => 100 * aimAverageAt(aim, { durationSeconds: baseDuration * Math.max(0, 1 + d / 100), cooldownSeconds: baseCooldown / Math.max(1e-9, 1 + c / 100) });
  const text = `${value >= 0 ? "+" : ""}${value}% ${kind === "duration" ? "Skill Effect Duration" : "Cooldown Recovery Speed"}`;
  const carried = (planner.modifierTexts || []).some((line) => normalizePercentageText(String(line.text ?? "")).trim() === text);
  const delta = carried ? -value : value;
  const now = uptime(duration, recovery);
  return Math.abs((kind === "duration" ? uptime(duration + delta, recovery) : uptime(duration, recovery + delta)) - now) > 1e-9;
}

/**
 * Badge of a core clause the planner applies by the core's name (src/granted-core-lines.js NAME_READ_CORE_CLAUSES) when the
 * core comes from a Pedigree of Gods slate or a "[Core]" gear grant (core audit batch B1): the core tooltip's rule
 * (src/app.js .core-talent). Subtle Impact needs Blur active; the others read In calc like the panel's name-modeled cores.
 */
export function nameReadCoreStatus(name, planner = context) {
  if (name === "Subtle Impact" && planner?.conditions && !planner.conditions.blur) return (planner.blurSources || []).some((source) => source.available) ? "Inactive" : "Missing Blur source";
  return "In calc";
}

export function dazeStatus(planner = context) {
  if (!planner?.blurEffects) return "In calc";
  const engines = plannerEngines(planner);
  return planner.blurEffects.damageSources.some((line) => line.source === "Daze · Blur active") && (!engines || engines.ignite || engines.otherAilment) ? "In calc" : "Inactive";
}

/**
 * The dummy's Affliction is 100 from the first infliction on and nothing removes it (src/initial-affliction.js), so no rate line changes it, as long
 * as the continuous sum stays at or above 0 without the line: since 2026-12-19 a negative sum drains the rating (research/affliction-negative-rate-
 * 2026-12-19.md). `delta` (optional): the line's own Affliction per second; a positive one is pinned only when your passive sum without it stays at
 * or above 0 (the raw passive sum: Fire Explosion's buff and the follower's Catalyst only add, so this can read a drain that they would cover).
 */
export function afflictionRatePinned(planner = context, delta) {
  if (!(planner?.initialAffliction?.status === "In calc" && Number(planner.initialAffliction.value) >= 100 && Number(planner.afflictionRating?.rating) >= 100 && !planner.afflictionRating.limitingRemover)) return false;
  if (!(Number(delta) > 0)) return true;
  const raw = Number(planner.theoretical?.townTooltip?.rawPassiveAfflictionPerSecond);
  return !Number.isFinite(raw) || raw - Number(delta) >= 0;
}
/** A rate line's own Affliction per second: "+N Affliction (inflicted) Per Second" or "+X … for every +Y% Affliction Effect" at the build's increased Affliction Effect. */
export function afflictionRateLineValue(text, planner = context) {
  const match = String(text || "").match(/^([+-]?[\d.]+) Affliction (?:inflicted )?Per Second(?: for every \+?([\d.]+) ?% Affliction Effect)?/i);
  if (!match) return undefined;
  if (!match[2]) return Number(match[1]);
  const effect = (planner?.theoretical?.ledger || []).filter((line) => line.category === "Affliction effect").reduce((sum, line) => sum + (Number(line.value) || 0), 0);
  return Number(match[1]) * effect / Number(match[2]);
}
/** Status of a parsed key's route (src/talent-text-effects.js) in this build, or null when the engine layer decides. */
export function routeStatus(route, key, planner = context, value) {
  if (route === "defense") return "Counted in stats";
  if (route === "utility" || !route) return null;
  const engines = plannerEngines(planner);
  if (!engines) return "In calc";
  const on = (ok, off = "Inactive") => ok ? "In calc" : off;
  switch (route) {
    // Area Damage also reaches an Area skill's own damage over time (2026-12-27).
    case "hit": return on(engines.anyHit || (key === "areaDamagePercent" && engines.dots.some((dot) => (dot.profile?.tags || []).includes("Area"))));
    case "dot": return on(engines.anyDot);
    case "damage": return on(engines.anyHit || engines.anyDot);
    // Base Ignite starts an Ignite where a skill can inflict it with chance; the other Ignite keys need one.
    // Fire Damage Over Time also reaches a Fire skill DoT (Flame Jet's own; badge movement probe 2026-10-27: it moved Flame Jet
    // while the talent badge read Inactive).
    case "ignite": if (key === "fireDamageOverTimePercent" && engines.dotTypes.has("Fire")) return "In calc"; return on(key === "baseIgniteDamage" ? engines.igniteChance : /^igniteChance/.test(key) ? engines.baseIgnite && engines.igniteAppliers : engines.ignite);
    case "ailment": return on(engines.ignite || engines.otherAilment);
    case "affliction": return /^afflictionPerSecond/.test(key) && afflictionRatePinned(planner, key === "afflictionPerSecond" ? value : undefined) ? "No DPS effect" : on(engines.anyDot && (key === "afflictionPerSecond" || engines.affliction));
    case "reaping": return on(engines.anyDot && engines.reaping);
    case "castSpeed": return on(engines.castRate, "Counted in stats");
    case "attackAndCastSpeed": return on(engines.castRate || engines.attackRate, "Counted in stats");
    case "channeledSpeed": return on(engines.channeled, "Counted in stats");
    case "crit": return on(engines.anyHit, "Counted in stats");
    case "spellCrit": return on(engines.spellHit, "Counted in stats");
    case "aura": return on(engines.aura);
    default: return null;
  }
}

// ---- Lines the planner's own outputs show it applied ---------------------------------------
// A tooltip line is "In calc" when the build's flattened modifier list (planner.modifierTexts)
// holds it and a ledger entry the calculation used (src/skill-coverage.js contributions) carries
// it: the same text, or the same value from a source named after the line's source (e.g. core
// "Goddess of Deception core: Subtle Impact" → ledger "Core talent: Subtle Impact"), or an
// aggregate row for the line's origin ("Pacts: additional Damage") that includes its value.
const round2 = (value) => Math.round(value * 100) / 100;
const AGGREGATE_SOURCE = { pact: /^Pacts?\b/i, gear: /^(?:Gear|Equipment)\b/i, talent: /^Talents?\b/i, slate: /^Slates?\b/i };
const modifierIndexCache = new WeakMap();
function modifierIndex(planner) {
  if (modifierIndexCache.has(planner)) return modifierIndexCache.get(planner);
  const index = new Map();
  for (const line of planner?.modifierTexts ?? []) {
    const key = normalizePercentageText(String(line?.text ?? "")).trim();
    if (!key) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(line);
  }
  modifierIndexCache.set(planner, index);
  return index;
}
// The last segment of a source ("Goddess of Deception core: Subtle Impact" → "Subtle Impact") names a talent or core, which
// ledgers cite by that name. For gear, kismets, pacts and memories the last segment can be a stat phrase ("Micro Fate: Fire
// Resistance"), which matched unrelated ledger rows of equal value (gear-pact batch G15): those need the full source name.
const NAMED_SEGMENT_ORIGINS = new Set(["talent", "core", "slate", "trait", "prism"]);
const sourceNames = (source, origin) => {
  const text = String(source ?? "");
  const names = NAMED_SEGMENT_ORIGINS.has(origin) ? [text, text.split(/: | · /).pop()] : [text];
  return [...new Set(names)].filter((name) => name.length >= 3);
};
const namesSource = (entrySource, name) => new RegExp(`(?<![\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`).test(entrySource);
export function appliedByPlanner(text, planner = context) {
  if (!planner || typeof planner !== "object") return false;
  const lines = modifierIndex(planner).get(text);
  if (!lines?.length) return false;
  const entries = plannerContributions(planner);
  if (!entries.length) return false;
  const knownTexts = new Set(entries.filter((entry) => entry.text).map((entry) => `${entry.source}|${round2(entry.value)}`));
  const number = Number(text.match(/^[+-]?(\d+(?:\.\d+)?)%/)?.[1]);
  const additional = /\badditional\b/i.test(text);
  // Aggregate rows ("Pacts: additional Damage") only stand for plain "+X% [additional] damage" lines.
  const plainDamage = /^\+[\d.]+% (?:additional )?damage$/i.test(text);
  // A "while Blur is active" line the ledgers hold at Blur's held share (Stab In The Back's cycle, src/planner.js: value × heldShare).
  const blurScaled = / while Blur is active$/i.test(text) && planner.blurEffects?.heldShare > 0 && planner.blurEffects.heldShare < 1 ? planner.blurEffects.heldShare : null;
  return lines.some((line) => {
    const value = Number.isFinite(number) ? number * (line.multiplier ?? 1) : NaN;
    const names = sourceNames(line.source, line.origin);
    const aggregate = AGGREGATE_SOURCE[line.origin];
    return entries.some((entry) => {
      if (entry.text && normalizePercentageText(entry.text).trim() === text) return true;
      if (!Number.isFinite(value) || !value) return false;
      // A core's own entry ("Core talent: Subtle Impact (Pedigree of Gods slate)") stands only for that core's clauses, not for
      // another clause of the same slate with the same number (core audit batch B1: a Pedigree's second core line read In calc).
      const entryCore = String(entry.source || "").match(/^Core talent: ([^(]+?) \(/)?.[1];
      if (entryCore && line.grantedCore !== entryCore) return false;
      // An entry that carries (or shares source and value with an entry carrying) a different
      // text is a different line from the same source.
      if (!entry.text && !knownTexts.has(`${entry.source}|${round2(entry.value)}`) && (round2(entry.value) === round2(value) || (blurScaled && round2(entry.value) === round2(value * blurScaled))) && names.some((name) => namesSource(entry.source, name))) return true;
      const entryAdditional = entry.bucket === "additional" || /additional/i.test(`${entry.category} ${entry.source}`);
      return plainDamage && Boolean(aggregate?.test(entry.source)) && entryAdditional === additional && /damage/i.test(`${entry.source} ${entry.category}`) && entry.value >= value - 1e-9;
    });
  });
}

// Slate copy rules ("Copies the last Talent on ...", Space Rift's "Copies the Medium Talents ..."): the copied talents are resolved into
// planner.resolvedSlates[].copiedAffixSources and applied like the slate's own affixes.
function copyRuleStatus(text, planner) {
  if (!/^Copies the (?:last Talent|Medium Talents)\b/i.test(text) || !Array.isArray(planner?.resolvedSlates)) return null;
  const slates = planner.resolvedSlates.filter((slate) => normalizePercentageText(String(slate?.copyRule ?? "")).trim() === text || (slate?.fixed ?? []).some((affix) => normalizePercentageText(String(affix)).trim() === text));
  if (!slates.length) return null;
  return slates.some((slate) => slate.copiedAffixSources?.length) ? "In calc" : "Inactive";
}

const ORIGIN_EFFECT_LINE = /^\+?[\d.]+% (?:additional )?Origin of Spirit Magus effect$/i;
// A Minion-side reader of the build's Origin of Spirit Magus effect factor (see clauseStatus).
function originEffectMinionReader(planner) {
  const magi = (planner.minions || []).filter((minion) => minion?.modeled && minion.family === "spirit-magus" && (minion.combat?.dps || 0) > 0);
  if ((Number(planner.lineEffects?.state?.motoIris?.growing?.originSharePercent) || 0) > 0 && magi.some((minion) => minion.magus?.nourishment)) return true;
  const active = planner.activation?.activeNames;
  return (planner.activation?.setups || []).some((setup) => setup.enabled !== false && (!active || active.has(setup.name)) && (setup.supportEffects?.clauses || []).some((clause) => ["wickedPerMinion", "plagueSource"].includes(clause.kind) && ["In calc", "Provisional"].includes(clause.status)));
}

function clauseStatus(text, planner, { allowGeneric = true } = {}) {
  if (!text) return null;
  // The New God talents (src/devour.js): the planner's own reading of the Devour and what it buffs decides.
  if (planner?.devour && /\bdevour(?:ed|ing)\b/i.test(text)) {
    const clean = normalizePercentageText(String(text)).replace(/\s+/g, " ").trim(), entry = (planner.lineEffects?.lines || []).find((line) => line.text === clean);
    if (entry) return entry.status;
  }
  // "Have Fervor" beside a fixed Fervor Rating line ("Has 70 point(s) of fixed Fervor Rating"): the fixed line already holds Fervor at its
  // Rating, so the grant adds nothing (10 T Hammer of Ash line sweep L11, 2026-12-05: ×1 exactly on leave-one-out).
  // (Under a Devour it is what puts Fervor back: src/devour.js.)
  if (planner?.activation && !planner.devour && FERVOR_GRANT_LINE.test(String(text).trim()) && (planner.modifierTexts || []).some((line) => FIXED_FERVOR_LINE.test(String(line.text || "").trim()))) return "No DPS effect";
  // Increased Skill Area where a support reads the hit's Skill Area (src/support-conditional-batch4.js skillAreaState: the stat sheet and the
  // combat-only writes, Baptism: Impassive among them; Berserking Blade: Rampage's node-114 rows, skillAreaToSteep; a threshold,
  // skillAreaAtLeast): In calc where such a clause is active, else the No DPS effect rule below (2026-11-18: Mercury Purged's Impassive moved
  // the 5 T build ×1.090 while it read No DPS effect).
  if (/^\+[\d.]+% Skill Area$/i.test(normalizePercentageText(String(text)).trim()) && skillAreaClauseRead(planner)) return "In calc";
  // Thunderbolt Overload reads it as how many of its explosions reach the dummy: In calc where taking the line out changes that (else another reader decides).
  if (landingAreaMoves(planner, text)) return "In calc";
  // Falling projectiles read it as how many of them land (src/falling-projectiles.js): a wider field lands fewer.
  if ((planner?.skillHits || []).some((hit) => hit.modeled && hit.falling && !/for the supported skill/i.test(text) && fallingAreaMoves(hit.falling, text))) return "In calc";
  // Blades that circle you read Skill Area as the width of their circle and Projectile Speed as its turn (src/orbit-hits.js): In calc where taking the line
  // out changes how often they hit the dummy, whichever way.
  if (!/for the supported skill/i.test(text) && (ringMoves(planner, orbitAreaMoves, text) || ringMoves(planner, orbitSpeedMoves, text))) return "In calc";
  // Crowd control held from the game recipes (src/crowd-control-recipes.js, wiring audit gap 1, 2026-11-03): the planner's combat entry
  // decides (In calc where its Paralysis adds damage taken or a reader counts its types, No DPS effect where nothing reads them).
  {
    const line = normalizePercentageText(String(text)).replace(/\s+/g, " ").trim();
    const holder = (planner?.lineEffects?.combat?.entries || []).find((item) => item.ccHolder && item.text === line);
    if (holder) return holder.status;
    // "Consumes X% of current Mana when casting a Main Skill" (src/combat-states.js, 2026-11-05 build audit gap 1): the combat entry
    // decides (In calc where a Mana-consumed reader takes the consumption); without one the residual rule stands.
    if (/^Consumes [\d.]+% of current (?:Mana when casting a Main Skill|Life when you use Attack Skills|Life on skill use)\b/i.test(line)) {
      const own = (planner?.lineEffects?.combat?.entries || []).find((item) => item.text === line);
      if (own) return own.status;
    }
    // "+X% chance to inflict Frostbite" / "+X% Numbed chance" (game fields 2006490 / 2006530; src/enemy-ailments.js, wiring audit gap 3):
    // In calc where the dummy carries that ailment (an inflicting skill deals Cold / Lightning hits), Inactive otherwise.
    const chance = line.match(/^\+[\d.]+% (?:chance to inflict (Frostbite)|(Numbed) chance(?:, and \+[\d.]+% Numbed Effect)?)$/i);
    if (chance && planner?.activation) return (enemyBuffSet(planner.mechanics?.enemyAilments)?.types() ?? (planner.mechanics?.enemyAilments?.types || []).map((type) => type.name)).includes(chance[1] ? "Frostbite" : "Numbed") ? "In calc" : "Inactive";
  }
  // Legendary Soldier Spectacles' Arena, Renown and Notoriety lines (src/soldier-arena.js, 2026-12-05): the planner's combat entry decides
  // (Provisional where the Arena is pressed for, Inactive with the reason otherwise; the "at least 4 stack(s) of Renown" lines Inactive at the cap).
  {
    const key = arenaLineKey(text);
    if (key && planner?.activation) {
      const own = (planner.lineEffects?.combat?.entries || []).find((item) => item.arenaKey === key);
      return own ? own.status : "Inactive";
    }
  }
  // Legendary audit 2026-10-22 (src/legendary-line-status.js): the lines that audit brought into the calculation or settled.
  const legendary = legendaryLineStatus(text, planner, plannerEngines(planner));
  if (legendary) return legendary;
  // Combo cycle extras, Sentry timing and Shadow of Thunderlight's Fury (census items #9 / #13 / #11, 2026-10-27; src/combo-points.js,
  // src/skill-hit-model.js): In calc where a modeled Combo / Sentry / Spell Burst hit reads them, Inactive otherwise. The Combo
  // Sequence reset time and the Sentry Start Time (no base start time in the game data) change nothing: No DPS effect.
  const censusLine = normalizePercentageText(String(text)).replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim();
  if (COMBO_EXTRA_LINE.test(censusLine) || /^Each skill cast can only trigger this effect once\.?$/i.test(censusLine)) {
    if (/^The time before Combo Sequence resets is fixed at/i.test(censusLine)) return "No DPS effect";
    const comboHits = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.combo);
    // The Starters' and Finishers' own attack times, on a Combo skill cast only by another skill's back-to-back casts (Vendetta), change nothing.
    const triggeredOnly = (hit) => (planner.triggerSkills || []).some((trigger) => trigger.modeled && trigger.main?.setupKey === hit.setupKey && trigger.rate.cycleSeconds - trigger.rate.sequenceSeconds <= 1e-9);
    if (comboHits.length && /% additional Attack and Cast Speed for Combo (?:Starters|Finishers)$/i.test(censusLine) && comboHits.every(triggeredOnly)) return "No DPS effect";
    return !planner?.activation ? "In calc" : comboHits.length ? "In calc" : "Inactive";
  }
  if (/^During Spell Burst, this effect only takes effect on the first skill cast when Spell Burst is activated\.?$/i.test(censusLine)) return "No DPS effect";
  if (SENTRY_IDLE_LINE.test(censusLine)) return !planner?.activation ? "In calc" : (planner.skillHits || []).some((hit) => hit.modeled && (hit.rate?.sentryTiming?.idle || []).some((item) => item.value > 0)) ? "In calc" : "Inactive";
  if (SENTRY_START_LINE.test(censusLine)) return !planner?.activation ? "No DPS effect" : (planner.skillHits || []).some((hit) => hit.modeled && hit.profile?.sentry) ? "No DPS effect" : "Inactive";
  // "+X% Intimidating effect" (src/combat-states.js, 2026-11-03): the planner's combat entry decides (In calc where Wings of Light's
  // Intimidated added effect reads it); without one the residual rules below stand. The crowd control holders are read at the top.
  if (CC_COMBAT_ENTRY_LINE.test(censusLine)) {
    const own = (planner?.lineEffects?.combat?.entries || []).find((item) => item.text === censusLine);
    if (own) return own.status;
  }
  // The Minions' ailment base and chance (src/minion-ailment-types.js, 2026-11-03; provisional): In calc where they add an ailment
  // type for the per-ailment-type counters; otherwise the line keeps its other readings (no Minion ailment damage is modeled).
  // "+X% Numbed chance for Minions" (wiring audit gap 2, 2026-11-03): In calc where your Minions' Lightning hits keep Numbed, Inactive
  // where the modeled Minions deal no Lightning.
  if (/^\+[\d.]+% Numbed chance for Minions$/i.test(censusLine) && planner?.activation && (planner.minions || []).some((minion) => minion.modeled !== false)) return (planner.minionAilmentTypes?.types || []).some((type) => type.name === "Numbed" && type.uptime > 0) ? "In calc" : "Inactive";
  if (MINION_AILMENT_LINE.test(censusLine) && planner?.minionAilmentTypes?.active) return "In calc";
  if (FURY_LUCKY_LINE.test(censusLine)) return !planner?.activation ? "In calc" : (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.furyLucky?.active) ? "In calc" : "Inactive";
  // Youga – The Ultimate One: a "+N Jumps" / "+N (Horizontal) Projectile Penetration(s)" line the Clockwork Core skill takes feeds I Will Hunt
  // You Down's Max Recall Count (record 6959557) or its per-Penetration Recalled bonus (record 16605973; src/youga-ultimate-one.js): In calc
  // where taking the line out lowers that bonus; at its cap No DPS effect, unless a reader below (Ice Lances: Rebound, Chain Lightning's Web +
  // Merge) takes the line (15 T Homing Frost Bolt audit B1-B3).
  const yougaRecall = yougaRecallLineStatus(text, planner);
  if (yougaRecall === "In calc") return yougaRecall;
  // "+N Jumps" (record 200000435, field 2006204 on the Horizontal tag 6001111): with Ice Lances: Rebound the lance returns to the dummy (15 T audit G2).
  if (/^\+\d+ Jumps?$/i.test(text) && planner?.activation && (planner.skillHits || []).some((hit) => hit.modeled && hit.rebound)) return "In calc";
  // "+N Jumps" (record 200000435) and "+N Jump(s) when Blur is active" (record 600024) also write field 2006111: with Web of Lightning + Merge
  // a Chain Lightning releases 1 + Jumps chains, each on the dummy (research/chain-lightning-jumps-2026-12-01.md; the Blur line at Blur's share).
  if (/^\+\d+ Jumps?(?:$|\(s\) when Blur is active$)/i.test(text) && planner?.activation) {
    const chainNotes = (planner.skillHits || []).filter((hit) => hit.modeled && hit.profile?.name === "Chain Lightning").map((hit) => (hit.notes || []).filter((note) => /Web of Lightning's 1 extra chain per Jump/.test(note))).filter((notes) => notes.length);
    // The Blur line counts only while Blur is held (its J source lists it in the Merge note); else it adds no chain.
    if (chainNotes.length) return !/when Blur/i.test(text) || chainNotes.some((notes) => notes.some((note) => note.includes(text))) ? "In calc" : "Inactive";
  }
  // "+N Horizontal Projectile Penetration(s)" (record 101080025; on Blur's state 461959 / 101080045): In calc where a modeled hit's damage reads its
  // Penetration (Blazing Bullet, src/penetration-quantity.js), the Blur lines Inactive where their state never holds; else nothing on one dummy.
  if (BUILD_PENETRATION_LINE.test(text) && planner?.activation && (planner.skillHits || []).some((hit) => hit.modeled && hit.projectilePenetration?.horizontal)) return penetrationLineShare(text, ownBlurHeldShare(planner)) > 0 ? "In calc" : "Inactive";
  if (yougaRecall) return yougaRecall;
  // "+X% additional (Attack and) Cast Speed" (Spell Aggression's, Hasten's and Origin of Thunder's derived lines among them): the cast-rate
  // ledger reads every such line (src/engine.js castSpeedPercent "more"), so In calc where a modeled skill runs on Cast Speed (15 T audit §7).
  if (/^\+?[\d.]+% additional (?:Attack and )?Cast Speed$/i.test(text) && planner?.activation && (planner.activation.activeNames?.has("Scorching Beam") || (planner.skillHits || []).some((hit) => hit.modeled && !["attack-speed", "fixed"].includes(hit.rate?.speedType)))) return "In calc";
  // Reactive Rainbow's offensive half is read by src/combat-states.js (reactiveRainbowReversal; chunk 2, 2026-11-01).
  if (/chance to inflict Elemental Resistance Reversal on enemies/i.test(text) && planner?.activation) return (Number(planner.lineEffects?.state?.stats?.elementalAilmentAvoidance) || 0) > 100 ? "In calc" : "Inactive";
  // Mortal's Reverie's Transcendence (src/focus-pool.js): In calc while a modeled Focus skill's own Pts reach it, else Inactive.
  const transcendence = transcendenceLineReading(text, planner);
  if (transcendence) return transcendence.status;
  // Focus Speed scales the Focus skills' gain-bound rate (src/focus-speed.js): In calc while one is modeled, else it reaches nothing.
  if (/^\+[\d.]+% Focus Speed$/i.test(text) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && isFocusRateProfile(hit.profile)) ? "In calc" : "Inactive";
  // Shadowdancer 6,0 (src/passive-support-lines.js): In calc while it takes a Physical conversion off a modeled hit.
  if (PHYSICAL_NO_CONVERSION_LINE.test(censusLine) && planner?.activation) return (planner.skillHits || []).some((hit) => (hit.notes || []).some((note) => /Physical Damage can't be converted/.test(note))) ? "In calc" : "No DPS effect";
  // Radical Evolution Theory (src/origin-of-spirit-magus.js): In calc while the named Aura (or its Precise: version) is active and the
  // build has an Origin of Spirit Magus Effect bonus; otherwise Inactive.
  if (RADICAL_EVOLUTION.test(text) && planner?.activation) {
    const [item] = radicalEvolutionAuraEffects([{ text, source: "coverage", origin: "memory" }].concat((planner.modifierTexts || []).filter((line) => !RADICAL_EVOLUTION.test(normalizePercentageText(String(line.text ?? "")).replace(/\s+/g, " ").trim()))));
    const aura = item?.aura;
    const active = (planner.aura?.entries || []).some((entry) => planner.activation.activeNames?.has(entry.name) && (entry.name === aura || entry.name === `Precise: ${aura}`));
    return active && item.percent > 0 ? "In calc" : "Inactive";
  }
  // "+X% (additional) Origin of Spirit Magus effect" (src/origin-of-spirit-magus.js originEffectFactor) also reaches your Minions through the
  // Minion-side readers of the Origin effect: Growing Breeze's share into Nourishment (Grow With Them, 2659797) on a modeled Spirit Magus with
  // Nourishment, and Wicked's per-Minion line or Plague Source (p0 × GetEffectScale, src/minion-sentry-batch6.js) on an active summon. In calc
  // where one holds (badge fix 2026-11-30, 22 T Iris line sweep: the nine lines moved ×2.34 while reading No DPS effect); otherwise the line
  // entry's own status (your own hits with a damage Origin).
  if (ORIGIN_EFFECT_LINE.test(text) && planner?.activation && originEffectMinionReader(planner)) return "In calc";
  // A belt line Comradeship reads on your Minions (src/minion-cores.js comradeshipState: Assassin's Dirge's Numbed base on the Numbed a Minion
  // inflicts) moves a Minion figure: In calc where a modeled Minion deals damage (badge fix 2026-11-30, 22 T Iris line sweep: it read No DPS effect
  // and moves ×1/0.887).
  if (planner?.activation && (planner.minionCores?.comradeship?.read || []).includes(text) && (planner.minions || []).some((minion) => minion?.modeled && (minion.combat?.dps || 0) > 0)) return "In calc";
  // Escalating Affliction's reworked Affliction (core audit B4, src/combat-states.js): it scales Affliction, so it is In calc where a
  // modeled DoT (an ailment, a skill DoT or the beam's Ignite) runs with an Affliction rating on the dummy; otherwise Inactive.
  if (/^Changes the effect of each point of Affliction to: /i.test(text) && planner?.activation) {
    const rated = (entry) => entry && entry.modeled !== false && (entry.steps?.afflictionRating || 0) > 0 && (entry.combat?.steadyDps || 0) > 0;
    const ignite = (planner.recountFiveSeconds?.igniteDps || 0) > 0 && planner.conditions?.affliction !== false && (planner.afflictionRating ? planner.afflictionRating.rating > 0 : true);
    return (planner.skillDots || []).some(rated) || Object.values(planner.ailments || {}).some(rated) || ignite ? "In calc" : "Inactive";
  }
  // Cohesion's resolved body (core audit batch B3): its own multiplier on the rating in the spell and attack crit models, so In calc
  // where the build has a modeled player hit (the beam or a skill hit); a Minion-only build does not crit with it.
  if (/^\+[\d.]+% additional (?:Spell |Attack )?Critical Strike Rating$/i.test(text) && planner?.activation) return planner.activation.activeNames?.has("Scorching Beam") || (planner.skillHits || []).some((hit) => hit.modeled) ? "In calc" : "Inactive";
  // Ill Omen (src/ill-omen.js): Cumulative Efficiency and Reap Purification feed the best-case Ill Omen line of the dummy
  // figures and the "Ill Omen (beyond the dummy)" card when the build applies Ominous.
  const illOmen = illOmenLineStatus(text, planner);
  if (illOmen) return illOmen;
  // An item-granted Precise Aura ("You have a Lv. 20 Precise Cruelty.", Lone Walker's Boots; src/planner.js grantedAuraSetups):
  // In calc while that copy is in the Aura ledger; when the board's own copy has the larger effect, the grant adds nothing.
  const auraGrant = grantedPreciseAuras([{ text }])[0];
  if (auraGrant && planner?.aura) {
    // A Full Mana grant (legendary audit batch 2; src/planner.js conditionalAuraGrants) whose condition does not hold: Inactive.
    const conditional = auraGrant.condition ? (planner.aura.conditionalGrants || []).find((item) => item.name === auraGrant.name && item.condition === auraGrant.condition) : null;
    if (conditional && !conditional.active) return "Inactive";
    const choice = (planner.aura.grantedChoices || []).find((item) => item.name === auraGrant.name);
    // An Aura whose buff is movement or recovery only (Precise: Swiftness "20.5% Movement Speed", unless an added effect such as
    // Pantheon's Elegy's Attack and Cast Speed joins it) changes no dummy damage (gear affix audit 2026-10-22: Vorax boots).
    const effects = Object.entries((planner.aura.entries || []).find((entry) => entry.name === auraGrant.name)?.effectiveEffects || {}).filter(([, value]) => value);
    if (choice?.kept === "granted" && effects.length && effects.every(([key]) => /movement|regenerat|restor/i.test(key))) return "No DPS effect";
    if (choice) return choice.kept === "granted" ? "In calc" : "No DPS effect";
    return refdataSkillCatalogSs13.some((entry) => entry.name === auraGrant.name && (entry.tags || []).includes("Aura")) ? "In calc" : "Not modeled";
  }
  // A row the gear intake splits for any item (src/gear-unique-modules.js, round 2: multi-type added damage, Magnus' Scar's two
  // sentences) is judged as the lines it becomes.
  // (Hare's Agility's per-stack clause is one resolver line, src/line-conditions.js exitStandStillStacks, not two sentences.)
  const parts = /^\+[\d.]+% additional damage dealt to enemies in proximity for each stack of buff\. /i.test(text) ? [text] : expandScriptedItemLine("", text);
  if (parts.length > 1) {
    const statuses = parts.map((part) => engineLineStatus(part, planner) ?? "Not modeled");
    // One type the build cannot use (Physical added to Spells on the beam) does not make the row partly modeled.
    return inForceStatus(statuses);
  }
  // Skill-tag-gated ailment lines ("+X% additional Ailment Damage dealt by attacks", Great Strength): In calc where an ailment
  // with a base is inflicted by a skill carrying the tag (src/ailment-applications.js re-gates the line per inflicting skill).
  const tagGatedAilment = planner?.activation ? classifyDamageLine(text) : null;
  if (tagGatedAilment?.requiresSkillTag) {
    const tag = tagGatedAilment.requiresSkillTag.toLowerCase();
    const inflicts = ["ignite", "trauma", "wilt"].some((key) => {
      const ailment = planner.ailments?.[key];
      const based = key === "ignite" ? ailment?.base?.max > 0 || planner.theoretical?.totals?.baseIgniteDamage?.max > 0 : ailment?.base?.max > 0;
      return based && (ailment?.appliers || []).some((applier) => !applier.blocked && (applier.tags || []).some((item) => String(item).toLowerCase() === tag));
    }) || (planner.theoretical?.totals?.baseIgniteDamage?.max > 0 && (planner.mainSkill?.tags || []).some((item) => String(item).toLowerCase() === tag));
    return inflicts ? "In calc" : "Inactive";
  }
  // Label 3001435 lines ("The Ignite inflicted is replaced with Scorch", "Inflicts Scorch instead of Ignite", the Tenacity-gated Warlord talent; src/scorch-label.js,
  // P1 of the Death's Touch audit, 2026-12-21): Scorch is a special Ignite status, so your Ignite stays and Scorch's −20 on four resistances holds. In calc
  // where the line is held and an Ignite of yours lands (src/fires-allure.js `scorch.fromLines`), Inactive where it is not held (the Tenacity gate) or
  // the build inflicts no Ignite. A line not on the build (a probe) reads In calc where the build inflicts Ignite.
  const scorchLabel = scorchLabelLineStatus(text, planner);
  if (scorchLabel) return scorchLabel;
  const ignoresArmor = ignoreArmorLineStatus(text, planner);
  if (ignoresArmor) return ignoresArmor;
  // Build-wide "Cannot inflict X" (src/ailment-blocks.js; before the mechanics notes, which recognize it whatever it removes): In calc where the build inflicts X (it removes it), No DPS effect
  // where it does not (nothing to remove). A carried line is judged against the planner's state before the block.
  const blocked = blockedAilmentsOf(text);
  if (blocked.length && planner?.activation) {
    const carried = (planner.modifierTexts || []).some((line) => normalizePercentageText(String(line.text ?? "")).trim() === text);
    const engines = plannerEngines(planner);
    const present = (name) => (planner.lineEffects?.state?.enemyAilments || []).includes(name) || (name === "Ignite" && (engines?.ignite || engines?.igniteChance)) || (name !== "Ignite" && planner.ailments?.[name.toLowerCase()]?.base?.max > 0);
    // A carried Ignite block is judged on the state before it (6 T claim audit B4, 2026-12-21): the appliers keep their chance, the base lines are
    // the build's; with no Ignite base on the build (nor an applier's own) it removes nothing.
    const igniteBase = Boolean(engines?.baseIgnite) || (planner.igniteAppliers || []).some((applier) => Number(applier.baseExtra?.max ?? applier.baseExtra) > 0);
    if (carried && blocked.every((name) => name === "Ignite")) return engines?.igniteChance && igniteBase ? "In calc" : "No DPS effect";
    return carried || blocked.some(present) ? "In calc" : "No DPS effect";
  }
  const note = planner?.mechanics?.recognized?.get?.(text);
  if (note && !recognizedOnIdleLedger(note, planner, text)) {
    if (note === "Curse limit reached" || note.startsWith("Inactive")) return "Inactive";
    // build-mechanics notes that say why a recognized line changes nothing (gear-pact batch G5 / G6).
    if (note.startsWith("Not modeled")) return "Not modeled";
    // The per-additional-max-stack lines (records 328531744 / 996307264: any skill; 2026-11-20, 15 T Split Shot G4): In calc where the beam
    // takes them, a modeled skill hit carries a non-zero copy (src/skill-hit-model.js channelState / stackLineState), or the shared DoT /
    // ailment ledger carries one (src/build-mechanics.js, the Main Skill's count) and a DoT or ailment is modeled; else Inactive.
    if (/^(?:Additional damage per additional max channeled stack|Increased damage × \d+ additional max stacks)/.test(note)) {
      const clean = String(text).replace(/\s+/g, " ").trim();
      const carries = (lines) => (lines || []).some((line) => line.value && String(line.text).startsWith(clean));
      const engines = plannerEngines(planner);
      const onHit = (planner.skillHits || []).some((hit) => hit.modeled && (carries(hit.ledger?.increased) || carries(hit.ledger?.additional)));
      const onDot = Boolean(engines?.anyDot) && (carries(planner.mechanics?.ignite?.increased) || carries(planner.mechanics?.ignite?.additional));
      return engines?.beam || onHit || onDot ? "In calc" : "Inactive";
    }
    // An item-granted support (src/gear-unique-modules.js) reads as that support on the Main Skill (skill coverage).
    // "All Passive Skill slots are supported by …" (gear affix batch C): the support's status on the Aura-slot setups that take it.
    const passiveGranted = note.match(/^Granted support: (.+?) Lv\.\d+ on (?:every Passive Skill slot|the (?:first|last) \d+ Passive Skill slots)/);
    if (passiveGranted) return passiveGrantStatus(planner, passiveGranted[1], null, /the (?:first|last) \d+ Passive Skill slots/.test(note));
    // "Demolisher Skills are supported by …" (legendary audit batch 2): the support's status on the active setups with the tag.
    const tagGranted = note.match(/^Granted support: (.+?) Lv\.\d+ on every (\w+) Skill /);
    if (tagGranted) {
      const users = (planner?.activation?.setups || []).filter((setup) => setup.enabled !== false && planner.activation.activeNames?.has(setup.name) && (setup.tags || []).includes(tagGranted[2]));
      if (!users.length) return "Inactive";
      const statuses = users.map((setup) => grantedSupportStatus(setup.supportEffects, tagGranted[1]));
      return statuses.includes("In calc") ? "In calc" : statuses[0];
    }
    const granted = note.match(/^Granted support: (.+?) Lv\.\d+ on the Main Skill/);
    if (granted && planner?.mainSkill) {
      const main = planner.activation?.setups?.find((setup) => setup.name === planner.mainSkill.name);
      if (main?.supportEffects && grantedSupportStatus(main.supportEffects, granted[1]) === "Not modeled") return grantCannotSupport(main, granted[1]) ? "Inactive" : "Not modeled";
      const status = classifySkillCoverage(planner, { skillName: planner.mainSkill.name, supportName: granted[1] }).status;
      return status === "Not installed" ? "Inactive" : status;
    }
    // Main-stat removal (Magnus' Jealousy): it changes damage only where a main-stat bonus existed (chunk 4).
    if (note.startsWith("Main-stat bonus removed")) { const stats = planner?.lineEffects?.state?.stats || {}; return ["intelligence", "strength", "dexterity"].some((stat) => (stats[stat] || 0) !== 0) ? "In calc" : "Inactive"; }
    if (/Intelligence \(main-stat damage\)$/.test(note)) return mainStatLineStatus(text, planner) ?? intelligenceLineStatus(planner);
    if (note.startsWith("Not on dummy")) return "Not on dummy";
    if (note.startsWith("No DPS effect")) return "No DPS effect";
    // Redundant stacks (residual batch §7 cosmetic): a higher Max only matters through a per-stack line (Supercharge, "per additional Max Channeled
    // Stack"), whose ramp the windows build from the minimum (skill-built buffs start at 0, user rule 2026-12-17); without one it changes nothing.
    if (note === "Max channeled stacks" && plannerEngines(planner)?.beam) {
      const perStack = (planner.mechanics?.channel?.perStackSupercharge || 0) > 0 || (planner.modifierTexts || []).some((line) => /for every \+1 additional Max Channeled Stack|per channeled stack|every channeled stack|excess stacks? of Min Channeled Stacks/i.test(String(line.text)));
      if (!perStack) return "No DPS effect";
    }
    // A typed damage-taken curse (src/curse-effects.js): In calc where a hit or DoT of its type reads the derived line.
    const curseBody = note.match(/ curse → (.+? Damage taken)/)?.[1];
    if (curseBody) { const status = takenBodyStatus(curseBody, planner); return status !== "In calc" && gearCurseHoldsCursed(planner) ? "In calc" : status; }
    return "In calc";
  }
  // Residual (C) wordings that cannot change dummy damage (src/line-families.js RESIDUAL_C_RULES).
  const focusSlot = focusSlotLineStatus(text, planner);
  if (focusSlot) return focusSlot;
  const channelCharges = channelChargeLineStatus(text, planner);
  if (channelCharges) return channelCharges;
  const residual = residualNonDamageStatus(text);
  if (residual && heldMovementSpeedRead(text, planner)) return "In calc";
  // "+X% Curse Duration" on a curse that holds only while its Terrain of Malice area lives (src/terrain-curse.js).
  if (residual && curseDurationMoves(text, planner?.terrainCurses)) return "In calc";
  if (residual && maxChargesLineRead(text, planner)) return "In calc";
  if (residual) return residual.status;
  // "Precise: X gains an additional base effect: …" acts only while the Precise: X aura is active (residual batch P10: it read
  // In calc without Fearless, judged by its stripped body). No reader adds the effect to the aura yet: Not modeled when active.
  const precise = text.match(/^(Precise: [\w' ]+?) gains an additional base effect: (.+)$/i);
  // A defence-only added effect (Hallowed Journey's "20% of damage is taken from Mana before Life") keeps its residual status (census
  // §2.4, 2026-10-27).
  if (precise && planner?.activation) return planner.activation.activeNames?.has(precise[1]) ? residualNonDamageStatus(precise[2])?.status ?? "Not modeled" : "Inactive";
  // "… while Blur is active" (Subtle Impact and others): the badge follows the Blur model (P10: In calc without Blur). Daze has
  // its own rule below.
  if (/ while Blur is active$/i.test(text) && !/Ailment Damage while Blur is active$/i.test(text) && planner?.blurEffects && !planner.blurEffects.active) return "Inactive";
  // "Reaping removes enemy's Affliction" sits on the full-Affliction Reap item (Torturer's Touch): src/reaping-sources.js gives that
  // Reap its Affliction reset and src/affliction-rating.js models it, so it is In calc wherever a DoT is reaped (P9).
  if (/^Reaping removes (?:enemy's Affliction|[\d.]+% Affliction from enemies)$/i.test(text) && planner?.activation) return plannerEngines(planner)?.anyDot ? "In calc" : "Inactive";
  // Lines whose reader only decides for carried lines (item triggers, item-granted supports, channel stacks): an uncarried
  // preview (crafting, legendary pages, the census) reads what the reader would say once equipped (residual batch P8).
  const preview = uncarriedPreviewStatus(text, planner);
  if (preview) return preview;
  // Double Damage chance (src/double-damage.js): In calc where a modeled hit has the line's scope tags (the beam is marked
  // by build-mechanics above), Inactive otherwise; a per-stat line needs the stat.
  const doubleDamage = classifyDoubleDamageLine(text);
  if (doubleDamage && planner?.activation) {
    const carriedSlots = (planner.modifierTexts || []).filter((line) => normalizePercentageText(String(line.text ?? "")).trim() === text).map((line) => line.slot);
    if (doubleDamage.slot && carriedSlots.length && !carriedSlots.includes(doubleDamage.slot)) return "Inactive";
    const statOk = !doubleDamage.perStat || (planner.lineEffects?.state?.stats?.[doubleDamage.stat] || 0) >= doubleDamage.per;
    const tagsOf = (key) => new Set(planner.activation.setups?.find((setup) => setup.setupKey === key)?.tags || []);
    // The beam takes every Double Damage line its tags (plus Channeled) allow (src/build-mechanics.js, src/planner.js), carried
    // or not (residual batch P2: an uncarried line read Inactive on Scorching Beam builds).
    const beam = planner.activation.activeNames?.has("Scorching Beam") ? planner.activation.setups?.find((setup) => setup.name === "Scorching Beam") : null;
    const beamTags = new Set([...(beam?.tags || []), "Channeled"]);
    const beamTakes = Boolean(beam) && doubleDamage.tags.every((tag) => beamTags.has(tag));
    return statOk && (beamTakes || (planner.skillHits || []).some((hit) => hit.modeled && doubleDamage.tags.every((tag) => tagsOf(hit.setupKey).has(tag)))) ? "In calc" : "Inactive";
  }
  // A plain "+N Max Charges" (record 139226: field 2006020, no tag; G5, user decision 2026-11-30): In calc where Mass Effect's per-charge
  // Effect reads it below its cap, on Aim (src/aim-model.js chargeSources `untagged`, cap 3 charges) or on an Empower skill
  // (src/empower-effects.js `chargeLines`); elsewhere the family's badge stands.
  if (maxChargesLineRead(text, planner)) return "In calc";
  // Plain "±X% Skill Effect Duration" / "±X% Cooldown Recovery Speed": Aim reads both (src/aim-model.js: its duration, and the
  // recast at cooldown end), so they are In calc where they change Aim's derived uptime; otherwise the other readers decide
  // (Activation Medium / Wind Rhythm cadence) or the stat sheet counts them (survey 2026-10-13 §4.1: Counted in stats on Selena
  // while they moved the dummy figure).
  const aimTiming = normalizePercentageText(text).match(/^([+-][\d.]+)% (Skill Effect Duration|Cooldown Recovery Speed)$/i);
  if (aimTiming && aimLineMoves(Number(aimTiming[1]), /Duration/i.test(aimTiming[2]) ? "duration" : "cooldown", planner)) return "In calc";
  // Youga – The Ultimate One (src/youga-ultimate-one.js): the Clockwork Core's share of Cooldown Recovery Speed and Skill Effect
  // Duration, and the trait skills' durations and cooldowns, read both pools (hero trait audit B1, F6: I Meet the Selves's
  // Skill Effect Duration moved the dummy figure while it badged Counted in stats).
  const youga = planner?.yougaUltimateOne;
  if (aimTiming && youga?.active && (youga.coreShare?.valuePercent > 0 || youga.traitSkills?.vault || youga.traitSkills?.selves)) return "In calc";
  // Erika – Wind Stalker: Stalker's 4 s reads Skill Effect Duration (src/erika-wind-stalker.js; Erika ×1.028 at +40%).
  if (aimTiming && /Duration/i.test(aimTiming[2]) && planner?.lineEffects?.state?.windStalker?.stalker?.durationSeconds > 0) return "In calc";
  // Thea – Wisdom of The Gods (src/thea-traits.js wisdomState): God's Boon's buffs read Skill Effect Duration (tag 5100310) while they are up part of
  // the time or their stacks sit below the cap they read, and its cadence Cooldown Recovery Speed where the cooldown, not the Focus refill, binds.
  const boon = planner?.lineEffects?.state?.thea?.wisdom;
  // Rehan – Anger: Burst's and Furious Roar's gates divide their cooldown by general Cooldown Recovery Speed (src/rehan-traits.js): In calc where the
  // line changes Burst's rate.
  const burstRecovery = normalizePercentageText(text).match(/^([+-][\d.]+)% (additional )?Cooldown Recovery Speed$/i);
  if (burstRecovery && planner?.lineEffects?.state?.rehan?.burst && burstRecoveryLineMoves(planner.lineEffects.state.rehan, Number(burstRecovery[1]), { additional: Boolean(burstRecovery[2]), carried: (planner.modifierTexts || []).some((line) => normalizePercentageText(String(line.text ?? "")).trim() === normalizePercentageText(text)) })) return "In calc";
  if (aimTiming && boon?.cycle && (/Duration/i.test(aimTiming[2]) ? boon.cycle.uptime < 1 || (boon.boonLayers && boon.boonLayers.layers < boon.boonLayers.max) || [boon.reincarnation, boon.farewell].some((buff) => buff && buff.stacks < buff.capWithPurity) : boon.cooldownBinds)) return "In calc";
  // Transcendence (src/focus-pool.js): its 4 s read Skill Effect Duration (tag 5100310), which moves a build where it lapses.
  if (aimTiming && /Duration/i.test(aimTiming[2]) && (planner?.skillHits || []).some((hit) => hit.rate?.focusPlan?.up < 1 - 1e-9)) return "In calc";
  // The badge probe of chunk 2 (2026-11-01) found both moving under Counted in stats: Moto's and Iris's trait skill clocks read them
  // (src/moto-iris-traits.js facts), and Skill Effect Duration lengthens Empower and Warcry buffs up part-time (src/empower-buffs.js) and a Terra.
  // A Terra skill, not another skill's Terra part ("Flame Jet: Flame Terra" keeps its own hit count: badge movement probe 2026-11-15).
  const traitClocks = planner?.lineEffects?.state?.motoIris;
  if (aimTiming && (traitClocks?.overload || (traitClocks?.hasMagus && traitClocks?.traitPressed))) return "In calc";
  if (aimTiming && /Duration/i.test(aimTiming[2]) && ((planner?.empowerEffects?.entries || []).some((entry) => entry.active && entry.uptime < 1) || [...(planner?.skillHits || []), ...(planner?.skillDots || [])].some((item) => / Terra$/.test(String(item.name || "")) && !/: /.test(String(item.name || ""))))) return "In calc";
  // "+X% Aiming Skill Duration" (src/aim-model.js; Aim read as the Aiming Skill, provisional): In calc while Aim is active.
  // An item-triggered Aim (Illusory Chimera's "Triggers Lv. 20 Aim …") counts too (planner.aim.active; badge movement probe 2026-10-27).
  if (/^[+-][\d.]+% Aiming Skill Duration\.?$/i.test(text) && planner?.activation) return planner.activation.activeNames?.has("Aim") || planner.aim?.active ? "In calc" : "Inactive";
  // "+N to [Non-Base] Hero Trait Level" (src/character-stats.js heroTraitLevelBonus; on a memory, only the trait in that
  // memory's slot, user-observed 2026-10-13): raises the trait levels (max 5), so their per-level values; In calc with a hero
  // selected.
  // Hero trait audit B1 (2026-10-19): "+N to Non-Base Hero Trait Level" with no 45 / 60 / 75 trait picked raises nothing
  // (Inactive; before, In calc). Bing - Creative Genius's moon line also opens the sixth rank (tier 82000105's link).
  if (/^\+\d+ to (?:Non-Base )?Hero Trait Level$/i.test(text) && planner?.state?.hero) {
    const hero = planner.state.hero;
    const picked = Object.values(hero.selectedTraits || {}).some(Boolean) || (hero.treeTraits?.[hero.selectedHeroId] || []).some(Boolean);
    return hero.selectedHeroId && (picked || !/Non-Base/i.test(text)) ? "In calc" : "Inactive";
  }
  // Terra Charge Recovery / Restoration Speed (src/selena-dance.js resolveTerraCharges): sets the charge interval, so the charges
  // a Main Terra cast consumes; In calc while the Main Terra Skill is active, Inactive otherwise. "+X% Terra Skill Duration"
  // lengthens The Cycle I Resist's T (src/selena-dance.js resolveCycleResist): In calc while that Reap is active. Both read
  // "Not modeled" before (Kismet: Growth Ring; pact badge audit 2026-10-13).
  if (/^[+-]?[\d.]+% Terra Charge (?:Recovery|Restoration) Speed$/i.test(text) && planner?.danceOfTheDeep) return planner.danceOfTheDeep.mainIsTerra ? "In calc" : "Inactive";
  // Demolisher Charge Restoration Speed (field 2403020; 3.5 T Groundshaker audit G4, src/skill-hit-model.js demolisherRecoveryLines): In calc
  // where a modeled Demolisher skill hit reads its charge cadence (the hammer form only while a hammer is held), else Inactive.
  const demolisherRecovery = text.match(/^\+[\d.]+% Demolisher Charge (?:Restoration|Recovery) Speed( when wielding a hammer)?$/i);
  if (demolisherRecovery && planner?.skillHits) {
    const reader = planner.skillHits.some((hit) => hit.modeled !== false && Number.isFinite(hit.rate?.demolisherEverySeconds));
    const hammer = [planner.weaponAttack?.mainHand?.weapon ? planner.weaponAttack.mainHand.type : null, planner.weaponAttack?.offHand?.weapon ? planner.weaponAttack.offHand.type : null].some((type) => /Hammer$/.test(type || ""));
    return reader && (!demolisherRecovery[1] || hammer) ? "In calc" : "Inactive";
  }
  // Kingly Armor's "set to N% of the default value" replaces those lines (src/selena-dance.js RECOVERY_SET).
  if (/^Terra Charge ?'s Restoration Speed is set to [\d.]+ ?% of the default value$/i.test(text) && planner?.danceOfTheDeep) return planner.danceOfTheDeep.mainIsTerra ? "In calc" : "Inactive";
  if (/^\+[\d.]+% Terra Skill Duration$/i.test(text) && planner?.cycleResist?.active) return "In calc";
  // Focus Blessing's changed base effect (src/blessing-model.js baseChange): In calc where Focus stacks are held and a modeled
  // skill hit takes the added Physical; Partly modeled on the beam (it loses Focus's +5% per stack, but its added-damage reader
  // takes Fire / Cold / Lightning only); Inactive without Focus stacks.
  const focusChange = text.match(/^Changes the base effect of (Tenacity|Focus|Agility) Blessing to: Adds Physical Damage equal to [\d.]+% of Max Mana to Attacks and Spells$/i);
  if (focusChange && planner?.blessings?.entries) {
    const held = planner.blessings.entries.find((entry) => entry.name.toLowerCase() === focusChange[1].toLowerCase())?.stacks > 0;
    if (!held) return "Inactive";
    return (planner.skillHits || []).some((hit) => hit.modeled) ? "In calc" : plannerEngines(planner)?.beam ? "Partly modeled" : "Inactive";
  }
  // Crit-only additional damage (src/crit-only-lines.js): the beam's crit branch and every modeled hit's crit share.
  const critOnly = classifyCritOnlyLine(text);
  if (critOnly && planner?.activation) {
    const tagsOf = (key) => new Set(planner.activation.setups?.find((setup) => setup.setupKey === key)?.tags || []);
    const beam = planner.activation.activeNames?.has("Scorching Beam") ? planner.activation.setups?.find((setup) => setup.name === "Scorching Beam") : null;
    const reaches = (tags) => !critOnly.tag || tags.has(critOnly.tag);
    return (beam && reaches(new Set(beam.tags || []))) || (planner.skillHits || []).some((hit) => hit.modeled && hit.crit?.chancePercent > 0 && reaches(tagsOf(hit.setupKey))) ? "In calc" : "Inactive";
  }
  // Typed crit-only additional damage (census #15, src/crit-only-lines.js typedCritOnlyLinesFor): a modeled crit-capable hit with a
  // part of that type (the beam's crit branch does not read it).
  const typedCritOnly = classifyTypedCritOnlyLine(text);
  if (typedCritOnly && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.crit?.chancePercent > 0 && (hit.dealtTypes || []).includes(typedCritOnly.type)) ? "In calc" : "Inactive";
  // Tag-scoped crit rating / damage (src/scorching-beam-critical.js classifyTaggedCritLine): In calc where a modeled hit (or the
  // beam) carries every tag of the scope, Inactive otherwise.
  const taggedCrit = classifyTaggedCritLine(text);
  if (taggedCrit && planner?.activation) {
    // A Tangle-fired cast carries the Tangle routine's tag (src/tangle-model.js tangleCastCritMain): a "Tangle" scope reaches it.
    const tagsOf = (key) => new Set(tangleCastCritMain(planner.activation.setups?.find((setup) => setup.setupKey === key), planner.tangles)?.tags || []);
    const beam = planner.activation.activeNames?.has("Scorching Beam") ? planner.activation.setups?.find((setup) => setup.name === "Scorching Beam") : null;
    const reaches = (tags) => taggedCrit.tags.every((tag) => tags.has(tag));
    return (beam && reaches(new Set(beam.tags || []))) || (planner.skillHits || []).some((hit) => hit.modeled && reaches(tagsOf(hit.setupKey))) ? "In calc" : "Inactive";
  }
  // Strength / Dexterity / All Stats: main-stat damage where a modeled skill has that main stat (chunk 3).
  const mainStat = mainStatLineStatus(text, planner);
  if (mainStat) return mainStat;
  // Passive conversion / added-as / Multistrike / Projectile Quantity (src/passive-support-lines.js, gear-pact batch chunk 2):
  // In calc where a modeled hit uses it (a component of the source type, an attack that Multistrikes, a skill whose
  // projectiles can hit the same enemy), Inactive otherwise.
  // Youga / Homing Frost Bolt audit (2026-10-18; research/youga-homing-frost-bolt-audit-2026-10-18.md): badges that read
  // Not modeled or No DPS effect while the planner applied them (or could not apply them for a reason it knows).
  if (planner?.activation) {
    const clean = (value) => normalizePercentageText(String(value ?? "")).replace(/\s+/g, " ").trim();
    // Gale-type conversion (src/skill-hit-model.js projectileSpeedState) and the "+X% Projectile Speed" lines it converts.
    const speedHits = (planner.skillHits || []).filter((hit) => hit.modeled && hit.projectileSpeed?.lines?.length);
    if (/^\d+(?:\.\d+)?% of the Projectile Speed bonus is also applied to (?:the additional bonus for )?Projectile Damage$/i.test(text)) return speedHits.length ? "In calc" : "Inactive";
    if (/^[+-]?\d+(?:\.\d+)?% Projectile Speed$/i.test(text) && speedHits.some((hit) => hit.projectileSpeed.sources.some((line) => clean(line.text) === text))) return "In calc";
    // A tag-scoped "+X% <Tag …> Projectile Speed" (Artisan's "+9% Sentry Projectile Speed", Storm's "… for Attack Horizontal Projectiles"):
    // a Gale-type converter reads the increased Projectile Speed with the hit's own query (node 114: the reader's tags), so the line joins
    // the converted pool on a hit whose skill carries every named tag (8 T Ghost Blade audit B1: Gale read 389.43% for 362.43% on Ghost Blade,
    // ×0.951 without the line, while it read No DPS effect).
    const scoped = text.match(/^\+\d+(?:\.\d+)?% ((?:[A-Z][a-z]+ )+)Projectile Speed$/);
    if (scoped && speedHits.length) {
      const words = scoped[1].trim().split(/\s+/);
      const tagsOf = (hit) => new Set((planner.activation.setups || []).find((setup) => setup.setupKey === hit.setupKey)?.tags || []);
      // Only a traced converter (its node 114 record read at the hit, src/attribute-pool-build.js) takes the scoped write; a share the hit model
      // reads from its own list (Rain of Arrows' 25%) does not.
      if (speedHits.some((hit) => { const tags = tagsOf(hit); return (hit.projectileSpeed.lines || []).some((line) => line.traced) && words.every((word) => tags.has(word)); })) return "In calc";
    }
    // "Inflicts <Ailment> when dealing Hit <Type> Damage" (Prophet; src/enemy-ailments.js reads it): the dummy carries the ailment
    // when a skill dealing that hit type is active.
    const inflicts = text.match(/^Inflicts (Frostbite|Numbed|Freeze|Ignite|Trauma|Wilt) when dealing Hit (?:Physical|Fire|Cold|Lightning|Erosion) Damage$/i);
    if (inflicts && planner.mechanics?.enemyAilments) {
      const name = inflicts[1].toLowerCase() === "freeze" ? "frozen" : inflicts[1].toLowerCase();
      return (planner.mechanics.enemyAilments.types || []).some((type) => String(type?.name ?? type).toLowerCase() === name) ? "In calc" : "Inactive";
    }
    // "You can only deal <Type> Damage" (Extreme Coldness; core audit batch B5, src/damage-type-restriction.js): In calc where the
    // planner removed a part of another type (a hit part, the beam, an ailment or a skill DoT); No DPS effect when every modeled
    // source already deals only that type. Player only (game affix 232826, target 1): Minions, followers and True Damage are not affected (user-confirmed 2026-10-19).
    if (ONLY_DAMAGE_TYPE_LINE.test(text) && planner.damageTypeRestriction !== undefined) return planner.damageTypeRestriction?.removed?.length ? "In calc" : "No DPS effect";
    // Towering Presence (core audit batch B5, src/towering-presence.js): the main-hand weapon's damage reaches modeled Spell skill
    // hits (not attacks, not the Scorching Beam ledger, which has no added Physical part: Not modeled there); its crit rating reaches
    // every Spell skill's crit (the beam's included). Inactive without a main-hand weapon or a Spell hit.
    if (planner.weaponToSpells !== undefined && (WEAPON_TO_SPELLS_LINE.test(text) || WEAPON_CRIT_TO_SPELLS_LINE.test(text))) {
      const spellHit = (planner.skillHits || []).some((hit) => hit.modeled && !hit.profile?.weaponScaling && (hit.profile?.tags || []).includes("Spell"));
      const beam = Boolean(planner.activation.activeNames?.has("Scorching Beam"));
      if (WEAPON_TO_SPELLS_LINE.test(text)) return planner.weaponToSpells?.damage?.length && spellHit ? "In calc" : planner.weaponToSpells?.damage?.length && beam ? "Not modeled" : "Inactive";
      return planner.weaponToSpells?.critRating > 0 && (spellHit || beam) ? "In calc" : "Inactive";
    }
    // "+N to Parabolic Projectile Splits quantity" (Three Birds with One Stone): needs a Parabolic Projectile skill on the board.
    // The splits land as area explosions that can hit the same single target (user-supplied 2026-10-19, Google AI Mode answer,
    // not tested in game; open question core-three-birds-splits): In calc where a modeled hit carries split components (the
    // profile's `parabolicSplit`, src/skill-hit-model.js). Thunderbolt Overload's own "+30% additional damage for each
    // additional Split" above 3 (record 753715648) reads the field itself, not a base count: In calc where a modeled Thunderbolt
    // Overload hit takes it (the build's untagged Split Quantity above 3; MIA sheet check P1, 2026-11-24). At 3 or fewer the line
    // adds that skill's split balls (src/thunderbolt-overload-landings.js): In calc where they change its landings. Not modeled on a parabolic skill whose
    // profile names no landing component.
    // "Max Terra Charge Stacks +N" (gear affix audit 2026-10-22: read Not modeled while it moved Flame Jet): a Terra skill consumes up to
    // its Max Terra Charge Stacks per cast (src/selena-dance.js resolveTerraCharges). In calc where a modeled Terra hit or DoT carries a
    // Terra Charge bonus, Inactive without one.
    if (/^(?:\+\d+ Max Terra Charge Stacks?|Max Terra Charge Stacks? \+\d+)$/i.test(text)) {
      // A Terra DoT carries its per-charge line in its ledger (src/planner.js terraChargeLine on the recast Terra: Thornfield, Frost Terra
      // under Activation Medium: Terra); Frost Terra: Winter's Bite drops that line (2026-11-18: Silencing Severance's +1 read Inactive while
      // it moved the 8 T Thornfield build ×1.49).
      const terraDot = (dot) => dot.modeled !== false && (dot.ledger?.additional || []).some((line) => /Terra Charge/.test(String(line.source || "")));
      const terra = (planner.skillHits || []).some((hit) => hit.modeled && hit.profile?.terraCharge) || (planner.skillDots || []).some((dot) => dot.profile?.terraCharge || dot.terraCharge || terraDot(dot));
      return terra ? "In calc" : "Inactive";
    }
    const splitLine = text.match(BUILD_SPLIT_QUANTITY_LINE), splitMoves = splitLine ? landingLineMoves(planner, ({ splits }) => ({ splits: splits - Number(splitLine[1]) })) : null;
    if (splitMoves) return "In calc";
    if (splitLine && (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => (component.additional || []).some((line) => String(line.source || "").endsWith(": Split Quantity") && /game record 753715648/.test(String(line.text || "")))))) return "In calc";
    if (/^\+\d+ (?:to )?Parabolic Projectile Splits? quantity$/i.test(text)) {
      const active = planner.activation.activeNames || new Set();
      const parabolic = (planner.activation.setups || []).filter((setup) => setup.enabled !== false && active.has(setup.name) && (setup.tags || []).includes("Parabolic"));
      if (!parabolic.length) return "Inactive";
      const split = (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.parabolicSplit));
      return split ? "In calc" : splitMoves === false && parabolic.length === 1 ? "No DPS effect" : "Not modeled";
    }
    // Core audit batch B6 (src/skill-hit-model.js). "+N initial Multistrike Count" (Preemptive Strike): In calc where a modeled
    // attack Multistrikes with a damage increment (or a Finisher takes Unstoppable Force); a Multistrike without increment gains
    // nothing from the shifted counts.
    if (/^\+\d+ (?:to the )?initial Multistrike Count$/i.test(text)) {
      const multis = (planner.skillHits || []).filter((hit) => hit.modeled && hit.rate?.multistrike);
      if (!multis.length) return "Inactive";
      return multis.some((hit) => hit.rate.multistrike.effectiveIncrementPercent > 0) ? "In calc" : "No DPS effect";
    }
    // Unstoppable Force: In calc where a modeled Combo skill Multistrikes (its Finisher takes the Max Multistrike Count).
    if (UNSTOPPABLE_FORCE_LINE.test(text)) {
      const finishers = (planner.skillHits || []).filter((hit) => hit.modeled && hit.rate?.multistrike?.unstoppableForce);
      if (!finishers.length) return "Inactive";
      return finishers.some((hit) => Math.abs(hit.rate.multistrike.unstoppableForce.factor - 1) > 1e-12) ? "In calc" : "No DPS effect";
    }
    // Play Safe's Cast Speed → Spell Burst Charge Speed: In calc where a modeled Spell hit Spell Bursts with the converted share.
    // Insatiable Greed (game recipe 588396864): In calc where a modeled hit Spell Bursts with its Attack Speed share; No DPS effect when the
    // increased Attack Speed it converts is 0; Inactive without a Spell-Bursting hit (its Mana seal is read by the Mana states either way).
    if (INSATIABLE_GREED_LINE.test(text)) {
      const shares = (planner.skillHits || []).filter((hit) => hit.modeled && hit.rate?.spellBurst?.chargeSpeed?.attackSpeedShare?.length);
      if (!shares.length) return "Inactive";
      return shares.some((hit) => hit.rate.spellBurst.chargeSpeed.attackSpeedShare.some((item) => Math.abs(item.value) > 1e-12)) ? "In calc" : "No DPS effect";
    }
    if (CAST_SPEED_TO_CHARGE_LINE.test(text)) return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.spellBurst?.chargeSpeed?.castSpeedShare?.length) ? "In calc" : "Inactive";
    // Spell Ripple: In calc where a modeled Main Spell hit spawns Pulses; Scorching Beam's own beam path does not read it yet.
    if (SPELL_RIPPLE_LINE.test(text)) {
      if ((planner.skillHits || []).some((hit) => hit.modeled && hit.spellRipple)) return "In calc";
      return planner.nativeHitCycle || planner.activation.activeNames?.has("Scorching Beam") ? "Not modeled" : "Inactive";
    }
    // Sweeping Fury (user-supplied 2026-10-19: one ring projectile per ring hits a single boss): In calc where a modeled Main
    // Horizontal Projectile hit casts rings; its Projectile Quantity cap is In calc where it cut a hit's extra projectiles, No
    // DPS effect on a projectile skill under the cap.
    if (SWEEPING_FURY_LINE.test(text)) return (planner.skillHits || []).some((hit) => hit.modeled && hit.sweepingFury) ? "In calc" : "Inactive";
    // "+X% chance to trigger the Main Spell Skill 1 additional time when using it" (src/skill-hit-model.js mainSpellRepeat; gear affix
    // audit 2026-10-22): In calc where the modeled Main Skill is a Spell it repeats, Inactive otherwise.
    if (MAIN_SPELL_REPEAT_LINE.test(text)) return (planner.skillHits || []).some((hit) => hit.modeled && hit.mainSpellRepeat?.usesPerSecond > 0) ? "In calc" : "Inactive";
    if (PROJECTILE_QUANTITY_LIMIT_LINE.test(text)) {
      const limited = (planner.skillHits || []).filter((hit) => hit.modeled && hit.projectileLimit);
      return limited.some((hit) => hit.projectileLimit.capped) ? "In calc" : limited.length ? "No DPS effect" : "Inactive";
    }
  }
  const passive = classifyPassiveSupportLine(text);
  if (passive && planner?.activation) {
    const hits = (planner.skillHits || []).filter((hit) => hit.modeled);
    const cap = (type) => type[0].toUpperCase() + type.slice(1).toLowerCase();
    // A carried conversion / added-as line shows in the hit's components ("(50% Physical → Fire)", "(20% of Fire as
    // Erosion)"); a line the build does not carry is judged by the source type being present.
    const carried = (planner.modifierTexts || []).some((line) => normalizePercentageText(String(line.text ?? "")).trim() === text);
    // "Adds X% Non-<Type> Damage as <Type> Damage" (Dual Kismet: Wraith; kismet / pact audit 2026-10-21) names every source type but one.
    const sourceTypes = passive.fromAllBut ? ["Physical", "Fire", "Cold", "Lightning", "Erosion"].filter((type) => type !== cap(passive.fromAllBut)) : passive.fromList ? passive.fromList.map(cap) : passive.from ? [cap(passive.from)] : [];
    const labelled = (hit) => (hit.components || []).some((component) => sourceTypes.some((from) => String(component.label || "").includes(passive.family === "conversion" ? `% ${from} → ${cap(passive.to)})` : `% of ${from} as ${cap(passive.to)})`)));
    // A converted share that takes exactly the modifiers its source type took (same increased / additional / taken /
    // resistance factors) changes nothing: "No DPS effect" (gear-pact batch chunk 3: Cold → Fire on the trauma build).
    if (passive.family === "conversion" && carried) {
      const unit = (component) => (component.increasedFactor ?? 1) * (component.additionalFactor ?? 1) * (component.takenFactor ?? 1) * (component.resistanceFactor ?? 1) * (component.armourFactor ?? 1);
      const marker = `% ${cap(passive.from)} → ${cap(passive.to)})`;
      const pairs = hits.flatMap((hit) => (hit.components || []).filter((component) => String(component.label || "").includes(marker)).map((part) => {
        const baseLabel = String(part.label).slice(0, String(part.label).lastIndexOf(" ("));
        const source = (hit.components || []).find((component) => component.label === baseLabel && component.type === cap(passive.from));
        return { part, source };
      }));
      // Chunk 6: a Lightning share taken out of Numbed's ramp moves the 5 s and 20 s windows, though sustained holds the same factors.
      const numbedRamp = cap(passive.from) === "Lightning" && (enemyBuffSet(planner.lineEffects?.state)?.types() ?? planner.lineEffects?.state?.enemyAilments ?? []).includes("Numbed");
      if (!numbedRamp && pairs.length && pairs.every(({ part, source }) => source && Math.abs(unit(part) - unit(source)) <= 1e-9 * Math.max(1, unit(source)))) return "No DPS effect";
    }
    // An Attack Sentry granted Multistrike (src/sentry-multistrike.js, 2026-12-16) inherits the chance, increment and initial count lines:
    // Provisional where only such a Sentry reads them (the inheritance is inferred).
    if (passive.family === "multistrike" && !hits.some((hit) => hit.rate?.multistrike) && hits.some((hit) => { const sentry = hit.rate?.sentryMultistrike; return sentry?.active && !sentry.own && ["chance", "increment", "initial"].includes(passive.kind) && (Math.abs(sentry.stateFactor - 1) > 1e-12 || Math.abs(sentry.sequenceFactor - 1) > 1e-12); })) return "Provisional";
    // A Sentry Multistriking in its own cycle (Ghost Blade Einherjar, profile sentry.ownMultistrike) inherits them too (src/sentry-multistrike.js
    // reading (7), user decision 2026-12-16): its sequence reads them (src/minion-sentry-batch6.js ownSentrySequence). Provisional (inferred).
    if (passive.family === "multistrike" && ["chance", "increment", "initial"].includes(passive.kind) && !hits.some((hit) => hit.rate?.multistrike) && hits.some((hit) => hit.profile?.sentry?.ownMultistrike && hit.rate?.usesPerSecond !== 0)) return "Provisional";
    const used = passive.family === "multistrike" ? hits.some((hit) => hit.rate?.multistrike)
      // Steep Strike chance (2026-10-14; src/skill-hit-model.js steepStrikeState): a Slash-Strike hit whose share follows it, or
      // Thunder Slash's Multistrike increment per +1% chance.
      : passive.family === "steepStrike" ? hits.some((hit) => hit.steepStrike && (hit.steepStrike.fromChance || (hit.steepStrike.perChance && hit.rate?.multistrike)))
      // Carino – Zealot of War's magazine rule ("For every +1 Projectile Quantity or +1 Split Quantity, +N Magazine Capacity", src/carino-traits.js)
      // reads every plain Projectile Quantity line too (batch 7, 2026-10-28: the trait's own "Projectile Quantity +2" read Inactive and moved).
      // Frost Spike's "+8% additional Damage for every +1 Projectile Quantity of this skill" reads it too (user decision 2026-11-23), and a
      // part counted per extra Projectile Quantity (Hammer of Ash's Explosions on a consuming attack, 2026-12-05 audit G7).
      : passive.family === "projectileQuantity" ? hits.some((hit) => hit.rate?.extraProjectiles || hit.perProjectileQuantity || (hit.components || []).some((component) => component.projectileQuantityCount)) || (planner.modifierTexts || []).some((line) => /^For every \+1 Projectile Quantity or \+1 Split Quantity, \+\d+ Magazine Capacity/i.test(normalizePercentageText(String(line?.text ?? "")).replace(/\s+/g, " ").trim()))
      : carried ? hits.some(labelled)
      : hits.some((hit) => (hit.components || []).some((component) => sourceTypes.includes(component.type)));
    // Thunderbolt Overload fires one ball whatever the Projectile Quantity: each one widens its explosions (src/thunderbolt-overload-landings.js).
    if (!used && passive.family === "projectileQuantity") {
      const moves = landingLineMoves(planner, ({ projectileQuantity }) => ({ projectileQuantity: projectileQuantity - (Number(passive.value) || 0) }));
      if (moves !== null) return moves ? "In calc" : "No DPS effect";
    }
    return used ? "In calc" : "Inactive";
  }
  // "+X% additional Steep Strike Damage" (2026-10-14; src/skill-hit-model.js, user-supplied reading: an independent multiplier on
  // Steep Strike hits only): In calc where a modeled hit lands Steep Strikes, Inactive otherwise.
  if (/^\+?[\d.]+% additional Steep Strike Damage\.?$/i.test(text) && planner?.activation) {
    return (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => /^Steep Strike/.test(component.label || "") && component.hitsPerUse > 0)) ? "In calc" : "Inactive";
  }
  // Highest Glance's "-60% additional Sweep Slash Damage; +120% additional Steep Strike Damage" (legendary audit 2026-10-22): each
  // part on its own component (src/skill-hit-model.js sweepDamageLines / steepDamageLines).
  if (/^[+-]?[\d.]+% additional Sweep Slash Damage(?:; ?\+?[\d.]+% additional Steep Strike Damage)?\.?$/i.test(text) && planner?.activation) {
    return (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => /^(?:Sweep Slash|Steep Strike)/.test(component.label || "") && component.hitsPerUse > 0)) ? "In calc" : "Inactive";
  }
  // Gear affix batch B (2026-10-22; src/skill-hit-model.js): Shadow Quantity / additional Shadow Damage (In calc where a modeled
  // Shadow Strike hit has Shadows), Barrage waves (a modeled Barrage hit with a waves part), Combo Points per Starter (a modeled
  // Combo cycle), "+X% additional skill damage when Demolisher Charge is consumed" (a modeled Demolisher skill) and the Terra
  // Charge gained on use (a modeled Terra hit or DoT with a Terra Charge bonus); Inactive otherwise.
  if (planner?.activation && (SHADOW_QUANTITY_LINE.test(text) || SHADOW_DAMAGE_LINE.test(text) || SHADOW_CHANCE_LINE.test(text))) return (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.shadow && component.perUse > 0)) ? "In calc" : "Inactive";
  if (planner?.activation && (BARRAGE_WAVE_CHANCE_LINE.test(text) || BARRAGE_PER_WAVE_LINE.test(text))) return (planner.skillHits || []).some((hit) => hit.modeled && hit.barrage?.active && (hit.components || []).some((component) => /^waves/.test(component.key || ""))) ? "In calc" : "Inactive";
  if (planner?.activation && COMBO_POINTS_GAINED_LINE.test(text)) return (planner.skillHits || []).some((hit) => hit.modeled && hit.comboPoints) ? "In calc" : "Inactive";
  // "+X% chance for Attacks to inflict Damaging Ailments" (gear affix batch D; src/ailment-applications.js): In calc where a modeled
  // ailment has an Attack Skill applying it, Inactive otherwise.
  // "+X% chance for Critical Strikes to inflict Damaging Ailments" (101080205; src/ailment-applications.js critAilmentChanceLines, wiring
  // audit gap 3, 2026-11-03): In calc where a modeled ailment's non-beam inflicting skill can crit; the beam's Ignite ledger does not read it.
  if (planner?.activation && CRIT_AILMENT_CHANCE.test(text)) {
    const appliers = Object.values(planner.ailments || {}).filter((ailment) => ailment?.modeled).flatMap((ailment) => ailment.appliers || []);
    return appliers.some((applier) => !applier.beam && applier.critChancePercent > 0 && applier.chancePercent > 0) ? "In calc" : appliers.some((applier) => applier.beam) ? "Not modeled" : "Inactive";
  }
  if (planner?.activation && ATTACK_AILMENT_CHANCE.test(text)) return Object.values(planner.ailments || {}).some((ailment) => ailment?.modeled && (ailment.appliers || []).some((applier) => (applier.tags || []).includes("Attack") && applier.chancePercent > 0)) ? "In calc" : "Inactive";
  if (planner?.activation && DEMOLISHER_CONSUMED_LINE.test(text)) return (planner.skillHits || []).some((hit) => hit.modeled && hit.profile?.demolisher) ? "In calc" : "Inactive";
  // The Terra Charge gained on use moves a recast that consumes fewer than its max charges; a Terra hit already at the max reads No
  // DPS effect.
  if (planner?.activation && TERRA_CHARGE_ON_USE.test(text)) {
    // A recast Terra DoT carries its Terra Charge line in its profile's extra lines (src/skill-damage-profiles.js TERRA_CHARGE_DOT).
    const terraDot = (planner.skillDots || []).some((dot) => dot.modeled !== false && (dot.profile?.terraCharge || dot.terraCharge || (dot.profile?.recast && (dot.profile.extraAdditional || []).some((line) => /Terra Charge/.test(line.source || "")))));
    if ((planner.skillHits || []).some((hit) => hit.modeled && hit.profile?.terraOnUseMoves) || terraDot) return "In calc";
    return (planner.skillHits || []).some((hit) => hit.modeled && hit.profile?.terraCharge) ? "No DPS effect" : "Inactive";
  }
  // Spell Burst (src/skill-hit-model.js reads "+N Max Spell Burst" and "+X% additional Hit Damage for skills cast by Spell
  // Burst" and "±X% (additional) Spell Burst Charge Speed" (game manual 2026-10-12: full charge 2 s ÷ (1 + Σ) ÷ Π(1 +
  // additional)) from the modifier list): In calc where a modeled Spell hit Spell Bursts, Inactive otherwise (gear-pact batch G16).
  // Hero trait audit B4: signed hit lines (Telepathy Expert's / Fifth Cosmic Velocity's -20%) and Fifth Cosmic Velocity's interval
  // gain of Spell Burst Charge stacks.
  // Solid River (census item #8; src/skill-hit-model.js): its per-Charge-Speed Spell Burst hit damage (game recipe 510361024) and its
  // full-charge Main Skill trigger (493789504): In calc where a modeled hit Spell Bursts (the trigger: where it is on), else Inactive.
  if (SOLID_RIVER_DAMAGE_LINE.test(text) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.spellBurst?.bonusLines?.some((line) => SOLID_RIVER_DAMAGE_LINE.test(String(line.text).split(":")[0]))) ? "In calc" : "Inactive";
  // Banishment's Spell Burst trigger (affix 378286592, 4 T Thea audit G4) is the same trigger with no threshold.
  if ((SOLID_RIVER_TRIGGER_LINE.test(text) || BANISHMENT_SPELL_BURST_TRIGGER_LINE.test(text)) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.spellBurst?.chargeTrigger) ? "In calc" : "Inactive";
  // "+X% chance to immediately gain N stack(s) of Spell Burst Charge when using a skill" (record 32278; src/spell-burst-refill.js, 15 T Chain
  // Lightning audit G1, 2026-11-18): In calc where a modeled hit's Spell Burst is refilled by it (Burst Activation's activations, a Spell-Bursting
  // skill's full charge), else Inactive (no Spell-Bursting hit, or no use of yours raises 1000074 to roll it).
  if (SPELL_BURST_USE_GAIN.test(text) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.spellBurst?.chargeSpeed?.refill) ? "In calc" : "Inactive";
  if (/^\+\d+ Max Spell Burst$|^[+-]?[\d.]+% additional Hit Damage for skills cast by Spell Burst$|^[+-]?[\d.]+\s?% (?:additional )?Spell Burst Charge Speed$|^[\d.]+% chance to immediately gain \d+ stack\(s\) of Spell Burst Charge\. Interval: [\d.]+ ?s$/i.test(text) && planner?.activation) {
    return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.spellBurst) ? "In calc" : "Inactive";
  }
  // Erika "E1 Model" talents (2026-10-14). Additional Min / Max Damage (Impermanence; src/skill-hit-model.js): In calc where a
  // modeled hit's component takes the line (per damage type); a Min line no modeled hit takes is Inactive.
  const minMaxParts = splitHitLineText(text).map((part) => ({ part: normalizePercentageText(String(part)).replace(/\s+/g, " ").trim(), parsed: classifyHitLine(part) })).filter((item) => item.parsed && (item.parsed.kind === "minDamage" || item.parsed.kind === "maxDamage"));
  if (minMaxParts.length && planner?.activation) {
    const hits = (planner.skillHits || []).filter((hit) => hit.modeled);
    const taken = minMaxParts.some(({ part }) => hits.some((hit) => (hit.components || []).some((component) => [...(component.minOnly || []), ...(component.maxOnly || [])].some((line) => normalizePercentageText(String(line.text)).replace(/\s+/g, " ").trim() === part))));
    // Scorching Beam's packets (src/build-mechanics.js → the beam hit ledger's "min" / "max" entries, 2026-10-14).
    const beamTaken = Boolean(planner.nativeHitCycle) && minMaxParts.some(({ part }) => (planner.directHit?.ledger || []).some((entry) => entry.lineText === part));
    if (taken || beamTaken) return "In calc";
    const damageModeled = hits.length || planner.nativeHitCycle || (planner.minions || []).some((minion) => minion.modeled);
    if (damageModeled && minMaxParts.some(({ parsed }) => parsed.kind === "minDamage")) return "Inactive";
    // A held Max Damage line of one type no hit of yours has before its conversion ("+X% additional Max Lightning Damage" on Physical damage converted
    // to Lightning: the line acts first; src/skill-hit-model.js rollType).
    if (hits.length && !(planner.minions || []).some((minion) => minion.modeled) && minMaxParts.every(({ parsed }) => parsed.scope?.damageTypes?.size)) return "No DPS effect";
  }
  // "+X% Minion Max Life" (pact nodes, Kismet: Leader; kismet / pact audit 2026-10-21): the dummy never attacks, so a Minion's Life
  // changes no damage figure. It read Not modeled where a Minion is modeled.
  if (/^[+-]?[\d.]+% (?:additional )?Minion Max Life$/i.test(text)) return "No DPS effect";
  // "Adds X% of Max Life to Minion Energy Shield" (records 11628 / 996368, M1 2026-11-30): the Minions' Energy Shield moves damage only through
  // Moto's Heroic Sacrifice (record 996398784, src/minion-damage-model.js troopShield): In calc where a troop's explosion reads it.
  // Verdant Steps' "Origin of X gains an additional effect: +Y% additional <Type> Damage for you and your Minions" (M2 2026-11-30,
  // src/origin-of-spirit-magus.js): In calc while that Origin affects you (its derived lines are in the build), else Inactive.
  if (isVerdantOriginLine(text) && planner?.activation) return (planner.lineEffects?.derived || []).some((line) => line.verdantOrigin && line.derivedFrom === text) ? "In calc" : "Inactive";
  if (/^Adds [\d.]+% of Max Life to Minion Energy Shield$/i.test(text)) return (planner?.minions || []).some((minion) => (minion.heroTraits?.selfDestruct?.lifeAsShield || []).some((line) => line.text === text)) ? "In calc" : "No DPS effect";
  // "Max Synthetic Troop Quantity +N" (src/minion-damage-model.js troopCount; Kismet: Synthetic Heart, kismet / pact audit 2026-10-21):
  // In calc where a modeled Synthetic Troop or Module Minion holds its max (combat condition troopMaxMinions), Inactive where other
  // Minions are modeled, No DPS effect without a modeled Minion. It read Not modeled although it moved the Huge Ember context.
  if (/^(?:Max Synthetic Troop Quantity \+?\d+|\+\d+ to Max Summonable Synthetic Troops)$/i.test(text) && planner?.activation) {
    const modeled = (planner.minions || []).filter((minion) => minion.modeled);
    if (!modeled.length) return "No DPS effect";
    return modeled.some((minion) => ["synthetic-troop", "module"].includes(minion.family) && (minion.troopCount ? !minion.troopCount.off : true)) ? "In calc" : "Inactive";
  }
  // Minion Cooldown Recovery Speed ("Spirit Magi +X% Cooldown Recovery Speed", its Ultimate-scoped copy): read from the game recipe only
  // (research §16): In calc where a modeled Minion's skill cooldown took it, Inactive where its cycle has no such skill.
  if (planner?.activation && (planner.minions || []).some((minion) => minion.modeled)) {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    const modeled = planner.minions.filter((minion) => minion.modeled);
    if (modeled.some((minion) => (minion.lines?.cooldownRecovery || []).some((line) => cleanText(line.text) === cleanText(text)))) return "In calc";
    if (modeled.some((minion) => (minion.lines?.inactive || []).some((line) => line.kind === "cooldownRecovery" && cleanText(line.text) === cleanText(text)))) return "Inactive";
  }
  // "+X% additional Max / Min Damage for Minions" (src/minion-damage-model.js, 2026-10-14): In calc where a modeled Minion skill
  // takes it (per damage type), Inactive otherwise.
  // Chunk 6: the Minion half of "for you and your Minions against Cursed enemies" (src/talent-text-migrations.js) reads on Minion hits, ×1.12.
  if (planner?.activation && /^\+[\d.]+% additional Minion Damage against Cursed enemies$/i.test(text)) return (planner.minions || []).some((minion) => minion.modeled) ? "In calc" : "Inactive";
  // "… for recently summoned Minions" (src/recently-summoned.js; 6 T Trog G4, 2026-11-23): In calc where a modeled Minion holds it (its
  // summon recast on a schedule its trigger hears), No DPS effect for the damage-taken line, Inactive otherwise.
  if (planner?.activation && RECENTLY_SUMMONED_LINE.test(normalizePercentageText(String(text)).replace(/\s+/g, " ").trim())) {
    const cleanText = normalizePercentageText(String(text)).replace(/\s+/g, " ").trim();
    if (/additional damage taken for recently summoned/i.test(cleanText)) return "No DPS effect";
    const modeled = (planner.minions || []).filter((minion) => minion.modeled);
    return modeled.some((minion) => (minion.recentlySummoned?.read || []).some((line) => line.text === cleanText)) ? "In calc" : "Inactive";
  }
  const minionRoll = planner?.activation ? classifyMinionLine(text) : null;
  if (minionRoll && (minionRoll.kind === "maxDamage" || minionRoll.kind === "minDamage")) {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    const took = (planner.minions || []).some((minion) => minion.modeled && (minion.skills || []).some((skill) => !skill.buffOnly && skill.inCycle && [...(skill.maxOnly || []), ...(skill.minOnly || [])].some((line) => cleanText(line.text) === cleanText(text))));
    return took ? "In calc" : "Inactive";
  }
  // Minion damage, speed and Multistrike lines (src/minion-damage-model.js; core audit B7): where a Minion is modeled, In calc when
  // a modeled Minion applied the line, Inactive when every one left it out (its damage type, skill tag or Multistrike has no taker
  // in the cycle: `lines.inactive`). Without a modeled Minion the rules below decide.
  if (minionRoll && ["additional", "increased", "speed", "multistrikeChance", "multistrikeIncrement", "multistrikeIncrementAdditional"].includes(minionRoll.kind)) {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    const minions = (planner.minions || []).filter((minion) => minion.modeled);
    const listed = (keys) => minions.some((minion) => keys.some((key) => (minion.lines?.[key] || []).some((line) => cleanText(line.text) === cleanText(text))));
    if (listed(["increased", "additional", "speed", "multistrikeChance", "multistrikeIncrement", "multistrikeIncrementAdditional"])) return "In calc";
    // A "for you and your Minions" line also reaches you: the player side decides when no Minion takes it (Deepfreeze, 2026-11-14).
    if (minions.length && listed(["inactive"]) && !/ for you and your Minions\b/i.test(text)) return "Inactive";
  }
  // "Adds X% of Physical Damage as <Type> Damage for Minions": In calc where a modeled Minion's hit gained something from it, Inactive otherwise.
  if (minionRoll?.kind === "gain" && (planner.minions || []).some((minion) => minion.modeled)) {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    return minionGainTook(planner, (part) => cleanText(part.text) === cleanText(text)) ? "In calc" : "Inactive";
  }
  // "+X% Minion Attack and Cast Speed for N s when your Synthetic Troops deal Double Damage": In calc where a modeled troop holds it.
  if (minionRoll?.kind === "doubleDamageSpeed" && (planner.minions || []).some((minion) => minion.modeled)) {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    return (planner.minions || []).some((minion) => minion.modeled && (minion.lines?.doubleDamageSpeed || []).some((line) => cleanText(line.text) === cleanText(text))) ? "In calc" : "Inactive";
  }
  // Skill Area on the Minions: In calc where a modeled Minion's per-Skill-Area line takes it (Module: Punisher, 2026-12-14), else no DPS effect.
  if (minionRoll?.kind === "skillArea") {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    return (planner.minions || []).some((minion) => minion.modeled && (minion.lines?.skillArea || []).some((line) => cleanText(line.text) === cleanText(text))) ? "In calc" : "No DPS effect";
  }
  // Minion added flat damage, penetration, crit and Double Damage lines (gear affix audit 2026-10-22: "Adds X - Y Fire Damage to
  // Minions" read Not modeled while it moved the Huge Ember): In calc where a modeled Minion skill in the cycle takes the line
  // (added flat and penetration of the types it deals; Double Damage on its hits), Inactive where every one leaves it out.
  // "Minions deal X% additional damage to Life" (one 1 + Σ term on Minion hits, research §16) is read the same way.
  if (minionRoll && ["added", "penetration", "armourPenetration", "critRating", "critDamage", "doubleDamage", "lucky", "damageToLife"].includes(minionRoll.kind)) {
    const cleanText = (value) => normalizePercentageText(String(value)).replace(/\s+/g, " ").trim();
    const minions = (planner.minions || []).filter((minion) => minion.modeled);
    if (minions.length) {
      const own = (list) => (list || []).some((line) => cleanText(line.text) === cleanText(text));
      const dealing = (minion) => (minion.skills || []).filter((skill) => skill.inCycle && !skill.buffOnly);
      const took = minions.some((minion) => {
        // A type the row does not deal is its own hit part (addedParts, lineGains: 2026-12-14); its penetration lines act on that part.
        if (minionRoll.kind === "added") return dealing(minion).some((skill) => own(skill.added)) || (own(minion.lines?.added) && dealing(minion).some((skill) => (skill.addedParts || []).some((part) => (part.convertedFrom || part.type) === minionRoll.type && part.average > 0 && part.additionalFactor > 0)));
        if (minionRoll.kind === "penetration") return dealing(minion).some((skill) => own(skill.penetration) || (own(minion.lines?.penetration) && [...(skill.addedParts || []), ...(skill.lineGains || [])].some((part) => minionRoll.types.includes(part.type) && part.average > 0 && part.additionalFactor > 0)));
        if (minionRoll.kind === "doubleDamage") return own(minion.lines?.doubleDamage) && dealing(minion).some((skill) => skill.doubleDamageChancePercent > 0);
        return own(minion.lines?.[minionRoll.kind]);
      });
      return took ? "In calc" : "Inactive";
    }
  }
  // Spirit Magus core clauses (core audit B7; src/minion-damage-model.js spiritMagusState). Without a modeled Spirit Magus they are
  // Inactive. Talons of Abyss' Ultimate speed: In calc where a cast Ultimate takes it (G8, 2026-11-12: Iris's Whirlwind Tango casts it
  // back to back); else the Ultimate needs Full Bloom and is not in the cycle (its cooldown is unpublished), so Not modeled with Full
  // Bloom and No DPS effect without it. "+N initial Growth": In calc only where it changes something (a Stage,
  // a per-Growth line, Circle of Life). Source's Empower Skill Effect: In calc where a Magus's Empower buff takes it. Circle of Life:
  // In calc with a Magus (the player's Growth follows it).
  const magi = (planner?.minions || []).filter((minion) => minion.modeled && minion.family === "spirit-magus");
  if (planner?.activation && /^For every \d+ Growth a Spirit Magus has, it \+?[\d.]+% additional Ultimate Attack and Cast Speed$/i.test(text)) return !magi.length ? "Inactive" : magi.some((minion) => (minion.skills || []).some((skill) => skill.ultimateSpeedFactor > 1 && skill.steadyDps > 0)) ? "In calc" : magi.some((minion) => minion.magus?.fullBloom) ? "Not modeled" : "No DPS effect";
  if (planner?.activation && /^\+?[\d.]+ initial Growth for Spirit Magi$|^Gains (?:Mini|Big) Tough Guy$|^Gains [\d.]+ Growth for [\d.]+ ?s when Minions land a Critical Strike, up to [\d.]+ ?\.?$/i.test(String(text).trim())) return !magi.length ? "Inactive" : magi.some((minion) => minion.magus?.initialGrowthMatters) ? "In calc" : "No DPS effect";
  if (planner?.activation && /^Spirit Magi \+?[\d.]+% (?:additional )?Empower Skill Effect$/i.test(text)) return magi.some((minion) => minion.magus?.empowerEffect?.applied) ? "In calc" : "Inactive";
  // Bond (src/minion-cores.js bondState; core audit B7): its lines act where Bond can be gained ("Can obtain Bond") and a Minion is
  // modeled; Bond Gaining Speed only shortens the build-up, which pre-built own buffs skip (No DPS effect then).
  const minionsModeled = (planner?.minions || []).some((minion) => minion.modeled);
  if (planner?.activation && /^Can obtain Bond$|^\+?\d+ (?:to )?Max Bond [Ss]tacks$|Minion Damage while having Bond$|Minion Damage at Max Bond stacks$|Minion Damage for each stack of Bond$|Minion Critical Strike Rating for every \d+ stacks? of Bond$|^\+?[\d.]+% Bond Gaining Speed$/i.test(text)) {
    const bond = planner.minionCores?.bond;
    // Without a modeled Minion a Bond line is a Minion-only effect, like the plain Minion lines: No DPS effect.
    if (!minionsModeled) return "No DPS effect";
    if (!bond?.canObtain) return "Inactive";
    return /Bond Gaining Speed$/i.test(text) && bond.prebuilt ? "No DPS effect" : "In calc";
  }
  // Orders' Summon Skill Cast Speed (src/minion-damage-model.js summon cast): In calc where a hand-cast summon (Machine Guard, Grim
  // Phantom, Spider Tank, the Spirit Magi; user-supplied 2026-10-19) took it; a Module summon is not in that list and its speed type
  // is not in the data (Not modeled).
  if (planner?.activation && /^\+?[\d.]+% (?:additional )?Summon Skill Cast Speed$/i.test(text)) {
    const minions = (planner.minions || []).filter((minion) => minion.modeled);
    if (!minions.length) return "Inactive";
    if (minions.some((minion) => minion.cycle?.summonCastFactor && minion.cycle.summonCastFactor !== 1)) return "In calc";
    return minions.some((minion) => !minion.cycle?.summonSpeedType) ? "Not modeled" : "No DPS effect";
  }
  // Rally's "+1 Synthetic Troop Minions summoned at a time" (Module summons included, up to the skill's max quantity: user-supplied
  // 2026-10-19, Google AI Mode answer): the model already counts a Synthetic Troop summon's published maximum ("This skill summons
  // up to N Minions") from the first cast, so it changes nothing there. A module holds its max (4 by default, user-supplied 2026-10-21) in the
  // sustained figure; the windows bring the Minions out one summon at a time (skill-built buffs start at 0, user rule 2026-12-17), so Rally speeds
  // that ramp, or adds Minions with "troopMaxMinions" off (one per summon + N) (src/minion-damage-model.js).
  if (planner?.activation && /^Synthetic Troop Minions summoned at a time \+?\d+$/i.test(text)) {
    const troops = (planner.minions || []).filter((minion) => minion.modeled && ["synthetic-troop", "module"].includes(minion.family));
    return !troops.length ? "Inactive" : troops.some((minion) => minion.troopCount?.off || minion.troopCount?.rampIntervalSeconds != null) ? "In calc" : "No DPS effect";
  }
  // Minion defence ("-90% additional damage taken by Minions", Orders; Bond's own): the dummy never attacks the Minions.
  if (planner?.activation && /^[+-]?[\d.]+% additional damage taken by (?:Synthetic Troop )?Minions$/i.test(text)) return "No DPS effect";
  // Chunk 3 (research/talents-chunk3-2026-11-01.md): a Minion conversion, In calc where it moved a row (src/minion-damage-model.js rowConversion).
  if (planner?.activation && minionRoll?.kind === "conversion") return (planner.minions || []).some((minion) => minion.modeled && (minion.lines?.conversion || []).some((line) => normalizePercentageText(String(line.text)) === normalizePercentageText(String(text))) && (minion.skills || []).some((skill) => skill.baseType === minionRoll.from && skill.kind === "hit")) ? "In calc" : "Inactive";
  // "for every N Command owned" (src/minion-cores.js commandState): In calc where a modeled Minion's speed took it.
  if (planner?.activation && COMMAND_SPEED.test(normalizePercentageText(String(text)))) return (planner.minions || []).some((minion) => minion.modeled && (minion.lines?.speed || []).some((line) => String(line.text).startsWith(normalizePercentageText(String(text))))) ? "In calc" : "Inactive";
  // "+X% Spirit Magus Ultimate Damage and Ailment Damage dealt by Ultimate": In calc where the Ultimate is in a Magus's cycle.
  if (planner?.activation && /^\+?[\d.]+ ?% (?:additional )?Spirit Magus Ultimate Damage and Ailment Damage dealt by Ultimate ?\.?$/i.test(String(text).trim())) return (planner.minions || []).some((minion) => minion.modeled && (minion.skills || []).some((skill) => (skill.isUltimate || skill.role === "ultimate") && skill.inCycle)) ? "In calc" : "Inactive";
  // A map cap: no damage by itself (each Magus skill summons 1). It makes room for a Magus that a Max Summonable source fields beyond one per
  // Magus skill: Socialite's "+N Max Summonable Spirit Magi" or a summon support's "+N to Max Summonable Minions for the supported skill"
  // (Elemental Duo, record 200000390; src/planner.js magusExtras). In calc where a modeled Magus is out more than once, the condition the hero
  // modules read (src/moto-iris-traits.js mapCap); before 2026-11-18 only the Socialite line counted, so the 10 T Iris build's Happiest
  // Reunion line read No DPS effect while it fielded Elemental Duo's second Erosion Magus (leave-one-out ×0.487).
  if (planner?.activation && /^\+\d+ to Max Spirit Magi In Map$/i.test(text)) return (planner.minions || []).some((minion) => minion.modeled && minion.magus && (minion.count || 1) > 1) ? "In calc" : "No DPS effect";
  // Added flat damage with no player hit on the build (a Minion-only build).
  if (planner?.activation && /^Adds [\d.]+ - [\d.]+ \w+ Damage to Attacks and Spells$/i.test(String(text).trim()) && !(planner.skillHits || []).some((hit) => hit.modeled) && !planner.directHit?.toTarget) return "Inactive";
  // Overly Modified (src/sentry-cores.js; a Sentry skill's own hits and DoT, and the ailments it inflicts, which Reaps settle: user-supplied
  // 2026-10-19): In calc where a modeled hit, DoT or ailment applier took it, else Inactive (its half for other skills never runs).
  if (planner?.activation && /^\+?[\d.]+% additional Sentry Damage, [+-]?[\d.]+% non-Sentry Active Skill damage$/i.test(text)) {
    const took = (entry) => entry.modeled !== false && (entry.profile?.grantedAdditional || []).some((line) => line.overlyModified);
    const applierTook = Object.values(planner.ailments || {}).some((ailment) => ailment?.modeled && (ailment.appliers || []).some((applier) => (applier.scaleSources || []).some((line) => line.overlyModified)));
    const applied = (planner.skillHits || []).some(took) || applierTook || (planner.skillDots || []).some((dot) => dot.modeled !== false && (dot.overlyModified || (dot.extraAdditional || []).some((line) => line.overlyModified)));
    return applied ? "In calc" : "Inactive";
  }
  // Isomorphic Arms' "Minions gain the Main-Hand Weapon's bonuses." (game affix 103580002: node 358 copies the main-hand item, equip
  // slot 2, to the Minions): the weapon's damage (base and local affixes) and its other affixes reach the Minions, not its base attack
  // speed or base crit rating (user-supplied 2026-10-19, Google AI Mode answer; src/minion-cores.js isomorphicArmsState). In calc with
  // a weapon and a modeled Minion; Partly modeled where a weapon affix has no Minion reading; nothing to copy without a weapon.
  if (planner?.activation && /^Minions gain the Main-Hand Weapon's bonuses\.?$/i.test(text)) {
    if (!minionsModeled) return "No DPS effect";
    const arms = planner.minionCores?.isomorphicArms;
    if (!planner.weaponAttack?.mainHand?.weapon || !arms?.weapon) return "Inactive";
    return arms.unread?.length ? "Partly modeled" : "In calc";
  }
  // Comradeship's "Minions gain the Belt's bonuses." (belt blend audit 2026-10-21; src/minion-cores.js comradeshipState, read like
  // Isomorphic Arms, provisional): In calc where a modeled Minion takes a belt line; Partly modeled where a belt line has no Minion reading.
  if (planner?.activation && /^Minions gain the Belt's bonuses\.?$/i.test(text)) {
    if (!minionsModeled) return "No DPS effect";
    const belt = planner.minionCores?.comradeship;
    if (!belt?.belt || !(belt.read?.length || belt.unread?.length || belt.neutral?.length)) return "Inactive";
    // A belt line read on the Minions moves a Minion figure (In calc); lines with no Minion damage reader are neutral (No DPS effect).
    if (!belt.read?.length) return belt.unread?.length ? "Not modeled" : "No DPS effect";
    return belt.unread?.length ? "Partly modeled" : "In calc";
  }
  // Max Sentry Quantity (src/skill-hit-model.js sentryQuantity): In calc where a modeled Sentry hit holds the extra Sentries; No DPS
  // effect where a support caps the deploy count; Inactive without a modeled Sentry skill.
  if (planner?.activation && /^(?:Max Sentry Quantity \+?\d+|\+?\d+ (?:to )?Max Sentry Quantity)$/i.test(text)) {
    const sentries = (planner.skillHits || []).filter((hit) => hit.modeled && hit.rate?.castFrequency);
    if (!sentries.length) return "Inactive";
    return sentries.some((hit) => (hit.rate.sentryQuantity?.count || 1) > (hit.rate.sentryQuantity?.base || 1)) ? "In calc" : "No DPS effect";
  }
  // Shared Fate's re-cast trigger and deploy count: the model already holds every Sentry deployed for the whole window (recast before
  // expiry; Max Sentry Quantity Sentries at once), so neither changes a figure; Inactive without a modeled Sentry skill.
  if (planner?.activation && (/^Triggers the Sentry Main Skill when there are no Sentries within \d+ ?m\. Interval: [\d.]+ ?s$/i.test(text) || /^The number of Sentries that can be deployed at a time is equal to the Max Sentry Quantity$/i.test(text))) {
    return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.castFrequency) ? "No DPS effect" : "Inactive";
  }
  // Haze base row 1204200108's trigger (game affix 182134464: Shared Fate's gates, 206 1 s, the Main Skill a Sentry skill, no own Sentry
  // within 10 m, plus gate 184 on buff 10981 while channeling Harmonious Field): the same recast, so the same reading; Inactive without an
  // enabled Harmonious Field on the board or a modeled Sentry skill.
  if (planner?.activation && /^When channeling Harmonious Field, triggers the Sentry Main Skill if there are no Sentries within \d+ ?m\. Interval: [\d.]+ ?s$/i.test(text)) {
    const field = planner.activation.activeNames?.has("Harmonious Field") && (planner.activation.setups || []).some((setup) => setup.name === "Harmonious Field" && setup.enabled !== false);
    return field && (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.castFrequency) ? "No DPS effect" : "Inactive";
  }
  // "+X% Empower Skill Effect for <Skill>" (src/empower-effects.js NAMED_EMPOWER): In calc where that skill's Empower buff is in the
  // calculation and Empower-scaled, Inactive otherwise.
  const namedEmpower = normalizePercentageText(String(text)).replace(/\s+/g, " ").trim().match(/^[+-]?\d+(?:\.\d+)?% Empower (?:Skill )?Effect for (.+)$/i);
  if (namedEmpower && planner?.activation) return (planner.empowerEffects?.entries || []).some((entry) => entry.skill === namedEmpower[1].trim() && entry.active && entry.empowerScaled) ? "In calc" : "Inactive";
  // Empower's one-Magus limit (src/minion-cores.js applySpiritMagiLimit): In calc where it left a Magus out, No DPS effect with one Magus.
  if (planner?.activation && /^The number of Max Spirit Magi In Map is 1$/i.test(text)) { const limit = planner.minionCores?.spiritMagiLimit; return limit?.dropped?.length ? "In calc" : (limit?.magi ?? magi.length) >= 1 ? "No DPS effect" : "Inactive"; }
  // Commander's Gambit on the Minions (src/minion-cores.js commanderGambitState): In calc where a modeled Minion holds one of your
  // Blessings with a damage or speed effect; the tripled cap needs the sharing clause.
  if (planner?.activation && /^When gaining any Blessing, Minions within \d+ ?m also gain it$|^Minions' Max Blessing Stacks are three times your own$/i.test(text)) {
    const gambit = planner.minionCores?.commanderGambit;
    const applied = (planner.minions || []).some((minion) => minion.modeled) && Boolean(gambit?.share) && (gambit?.blessings || []).some((entry) => entry.damage);
    return applied ? "In calc" : "Inactive";
  }
  if (planner?.activation && /^Gains Growth equal to [\d.]+% of the nearest Spirit Magus every 1 ?s/i.test(text)) return magi.some((minion) => minion.magus?.circle) ? "In calc" : "Inactive";
  if (planner?.activation && /^For every [\d.]+ Growth, \+?[\d.]+% additional damage for Spirit Magi/i.test(text)) return magi.some((minion) => minion.magus?.circle?.applied?.length) ? "In calc" : magi.some((minion) => minion.magus?.circle) ? "No DPS effect" : "Inactive";
  // "+X% additional Attack Speed when performing Multistrikes" (src/skill-hit-model.js, per skill that can Multistrike).
  if (MULTISTRIKE_SPEED_LINE.test(text) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.multistrike) ? "In calc" : "Inactive";
  // "Adds X% of <A> Damage as <B> Damage during Multistrike" (src/skill-hit-model.js: the share of a multistriking skill's attacks made while
  // the Multistriking state is held, the first strike of a sequence with an extra attack included since 2026-12-07; condition-unread batch 3).
  if (/^Adds [\d.]+% of \w+ Damage as \w+ Damage during Multistrike$/i.test(text) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.multistrike?.expectedExtraAttacks > 0) ? "In calc" : "Inactive";
  // Mark on the dummy (src/mark-effect.js; best case, the targetMarked switch): sources and Mark Effect lines.
  const markKind = markLineKind(text);
  if (markKind && planner?.activation) {
    const mark = planner.mark;
    if (!mark?.active) return "Inactive";
    if (markKind === "source") return "In calc";
    const effect = (mark.effects || []).find((line) => normalizePercentageText(String(line.text)).replace(/\s+/g, " ").trim() === text);
    return !effect || effect.active ? "In calc" : "Inactive";
  }
  // Pure Heart (Azure Gunslinger; src/pure-heart.js): reasons in planner.pureHeart.lines.
  const pureHeartStatus = planner?.activation ? pureHeartLineStatus(text, planner.pureHeart) : null;
  if (pureHeartStatus) return pureHeartStatus.status;
  // Joined Force (src/weapon-damage-model.js): the off-hand weapon does not attack while dual wielding; the off-hand share joins
  // the main-hand weapon. In calc where a modeled attack uses them; Inactive when not dual wielding or no attack is modeled.
  const handLine = classifyWeaponAttackLine(text);
  // Kismet: Double Blade / Giant (census #14, src/weapon-damage-model.js doubleBlade, src/double-damage.js Triple Damage): In calc where a
  // modeled attack dual wields / holds a Two-Handed Weapon.
  if (handLine?.kind === "doubleBlade" && planner?.activation) return weaponHitModeled(planner) && planner.weaponAttack?.dualWielding ? "In calc" : "Inactive";
  if (/^\+[\d.]+ ?% chance to deal Triple Damage for Attack Skills when holding a Two-Handed Weapon$/i.test(text) && planner?.activation) return weaponHitModeled(planner) && planner.weaponAttack?.twoHanded ? "In calc" : "Inactive";
  if (handLine && ["offHandNoAttack", "offHandShare"].includes(handLine.kind) && planner?.activation) {
    const attack = weaponHitModeled(planner);
    if (!attack || !planner.weaponAttack?.dualWielding) return "Inactive";
    return handLine.kind === "offHandNoAttack" ? (planner.weaponAttack.joinedForce ? "In calc" : "Inactive") : (planner.weaponAttack.offHandSharePercent > 0 ? "In calc" : "Inactive");
  }
  // Conditional and per-stat passive lines (src/line-effects.js, talent batch chunk 2): an active line is In calc where the
  // build has an engine for its derived body; otherwise the resolver's reason (Inactive, Not on dummy, Not modeled).
  // A line the build does not carry (a tooltip shown elsewhere, the coverage census) resolves against this build's
  // condition state on the spot (talent batch chunk 4: statuses from the resolver for every origin).
  const lineEffect = lineEffectFor(planner, text) || resolveOnTheSpot(text, planner);
  if (lineEffect) {
    // A combat source with no body of its own that the Blessing model reads as a gain or cap (the Elixir-cast Blessing gains: "Gains 1 stack(s) of
    // all Blessings when casting an Elixir Skill", Unholy Grail's random Blessing): the Blessing model decides, In calc where the stacks it holds
    // feed damage (src/blessing-model.js lineStatus), not the resolver's "an Elixir is cast" (Serpent Beam badge check 2026-12-19).
    if (lineEffect.condition === "combatState" && !lineEffect.bodies?.length && lineEffect.status !== "Inactive") {
      const blessing = planner?.blessings?.lineStatus?.get?.(text);
      if (blessing) return blessing;
    }
    // A body with no damage effect (Movement Speed, Evasion, Resistance) changes no dummy damage whether or not its condition
    // holds (residual batch P3: such lines read Inactive when the condition was false).
    // (An enemy debuff's "… Damage taken" body is the dummy's, not a defence: an inactive one stays Inactive with its reason.)
    // (An active line with such a body, "+20% Movement Speed when Focus Blessing reaches max stacks" on Grace Boots, read Not
    // modeled for want of a reader before 2026-10-18: it is a stat line either way.)
    // (Since batch 1, 2026-10-27, the resolver itself reads such a held line No DPS effect; the stat-line rule below still applies.)
    // A held Movement Speed body reaches the readers a plain Movement Speed line does (heldStatLineStatus; src/planner.js conditionalMovementSpeed
    // adds held conditional Movement Speed to the combat figure): badge movement probe 2026-11-15, Enamor's "When a Mobility Skill is equipped in the
    // second slot, +25% Movement Speed" moved Erika's Spiral Strike while it read No DPS effect.
    if (heldMovementSpeedRead(text, planner, lineEffect)) return "In calc";
    // A held increased Skill Area body joins the combat Skill Area pool (src/planner.js heldSkillArea → combatSkillArea; 3 T Berserking G4,
    // 2026-11-24): In calc where a Skill Area reader (Rampage, Ignition Point) is active, the No DPS effect rule below otherwise.
    if (lineEffect.active && lineEffect.status !== "Inactive" && lineEffect.bodies?.length && lineEffect.bodies.every((body) => /^\+[\d.]+% Skill Area$/i.test(normalizePercentageText(String(body.derivedText || body.body || "")).trim())) && (skillAreaClauseRead(planner) || lineEffect.bodies.some((body) => landingAreaMoves(planner, body.derivedText || body.body) || ringMoves(planner, orbitAreaMoves, body.derivedText || body.body)))) return "In calc";
    // A held Projectile Speed body, where blades that circle you hit more or less often with it (src/orbit-hits.js).
    if (lineEffect.active && lineEffect.status !== "Inactive" && lineEffect.bodies?.some((body) => ringMoves(planner, orbitSpeedMoves, body.derivedText || body.body))) return "In calc";
    // A held Max Mana body (Keen Intellect's "For every Active Defensive Skill equipped, +13% additional Max Mana (multiplies)": a static fold
    // into the one Max Mana pool, src/static-held-stats.js; Rosa bug report check 2026-12-07): In calc where a Max Mana reader moves damage,
    // the stat rule below otherwise.
    if (lineEffect.active && lineEffect.status !== "Inactive" && lineEffect.bodies?.length && lineEffect.bodies.every((body) => MAX_MANA_BODY.test(normalizePercentageText(String(body.derivedText || body.body || "")).trim())) && maxManaReaderInBuild(planner)) return "In calc";
    // A held Armor or Defense body joins the combat Armor (src/planner.js): In calc where a per-Armor line moves damage, the stat rule below otherwise.
    if (lineEffect.active && lineEffect.status !== "Inactive" && lineEffect.bodies?.length && lineEffect.bodies.every((body) => armorLineStatus(body.derivedText || body.body, planner) === "In calc")) return "In calc";
    if (["Inactive", "Not modeled", "No DPS effect"].includes(lineEffect.status) && !lineEffect.enemyDebuff && lineEffect.bodies?.length && lineEffect.bodies.every((body) => isNonDamageBody(body.body))) return lineEffect.status !== "Inactive" && lineEffect.active && lineEffect.bodies.every((body) => isCharacterStatLine(body.body)) ? "Counted in stats" : "No DPS effect";
    // A Minion body in a build without a modeled Minion (P9: "+2% Minion Fire Penetration against Ignited enemies").
    // The Minion copies of player lines (core audit B7: Focused Strike, Dirty Tricks, Reflection; bodies "… for Minions") read like the
    // plain Minion lines there (No DPS effect: no Minion of this build can take them), so a core whose player clause applies keeps In calc.
    if (lineEffect.bodies?.length && lineEffect.bodies.every((body) => /\bMinions?\b/.test(body.body)) && !(planner?.minions || []).some((minion) => minion.modeled) && planner?.activation) return lineEffect.bodies.every((body) => / for Minions$/.test(body.body)) ? "No DPS effect" : "Inactive";
    if (!lineEffect.active || lineEffect.status !== "In calc" && lineEffect.status !== "Partly modeled") return lineEffect.status;
    // The bonus at an Area skill's center (Focused Strike) is hits only (src/skill-dot-model.js): a build whose Area damage is all over time takes none.
    if (lineEffect.condition === "center" && planner?.activation && !planner.activation.activeNames?.has("Scorching Beam") && !(planner.skillHits || []).some((hit) => hit.modeled && (hit.profile?.tags || planner.activation.setups?.find((setup) => setup.setupKey === hit.setupKey)?.tags || []).includes("Area")) && !lineEffect.bodies?.every((body) => /\bMinions?\b/.test(body.body))) return "Inactive";
    // An enemy Armor shred (Juggernaut, src/combat-states.js `armourShred`): the Armor part reaches every modeled player hit through
    // the target's Armor (src/planner.js), whatever types its Resistance body names (batch 7 badge fixes, 2026-10-28: a Physical-only
    // Attack read Inactive from the Elemental / Erosion penetration body while the Armor drop moved it).
    if (lineEffect.armourShred && planner?.activation && (planner.activation.activeNames?.has("Scorching Beam") || (planner.skillHits || []).some((hit) => hit.modeled))) return lineEffect.status;
    // Focus / Combo / Terra Damage Enhancement (src/line-effects.js resolveDamageEnhancement): the summed derived line reaches
    // every modeled hit and own DoT of a skill with that tag (src/skill-dot-model.js reads it by tag), so the resolver's status
    // stands while such a skill is in the build. Judging the derived "additional Terra Skill Damage" body through the
    // hits-only skill-tag scope read Inactive on Frost Terra, which deals no hits.
    if (lineEffect.condition === "enhancement" && lineEffect.params?.kind && planner?.activation) {
      const tagsOf = (key) => new Set(planner.activation.setups?.find((setup) => setup.setupKey === key)?.tags || []);
      const kind = lineEffect.params.kind;
      const present = [...(planner.skillHits || []), ...(planner.skillDots || [])].some((entry) => entry.modeled && tagsOf(entry.setupKey).has(kind));
      return present ? lineEffect.status : "Inactive";
    }
    const derived = lineEffect.bodies.map((body) => body.derivedText).filter(Boolean);
    // A combat state with no body of its own (a buff or debuff source: "Have Fervor", "Inflicts Frail …"): its status.
    if (!derived.length) return lineEffect.status;
    const engines = plannerEngines(planner);
    const statuses = derived.map((body) => {
      // A derived Spell body that Rosa – Unsullied Blade copies to Attack (src/spell-to-attack.js copies the resolved conditional bodies too;
      // 2026-11-18: the 15 T Rosa build's "+2% additional Spell Damage for every 91 Max Mana owned" read Inactive while its copy moved Frost Spike).
      if (spellToAttackCopy(body, planner)) return "In calc";
      // Enemy damage-taken bodies (combat states: Frostbite, Numbed, Infiltrations, Frail, Paralysis): the hit engine reads
      // them (by type / skill tag), and the ailment engines read typed ones.
      if (/Damage taken$|^[+-]?[\d.]+% damage taken$/i.test(body) && engines) return takenBodyStatus(body, planner, engines);
      // A conditional global Aura Effect body (src/conditional-aura-effect.js): In calc while an Aura is active.
      if (/^[+-]?[\d.]+% Aura Effect$/i.test(body) && planner?.activation) return (planner.aura?.entries || []).some((entry) => planner.activation.activeNames?.has(entry.name)) ? "In calc" : "Inactive";
      // Speed bodies feed the cast-rate ledger (Cast Speed) or the weapon model (Attack Speed).
      const speed = body.match(/^[+-]?[\d.]+% (?:additional )?(Attack and Cast Speed|Cast Speed|Attack Speed)$/i);
      if (speed && engines) {
        const used = /^Attack and/i.test(speed[1]) ? engines.castRate || engines.attackRate : /^Cast/i.test(speed[1]) ? engines.castRate : engines.attackRate;
        return used ? "In calc" : "Counted in stats";
      }
      // Flat Critical Strike Rating bodies (the spell crit model and the weapon model read derived ones; the revived Frostbitten
      // Critical Strike Rating family): In calc where a modeled player hit takes them.
      const flatCrit = body.match(/^\+[\d.]+ (?:(Attack and Spell|Spell|Attack) )?Critical Strike Rating$/i);
      // An unused crit stat reads "Counted in stats", like the speed bodies above.
      if (flatCrit && engines) return (/^Spell$/i.test(flatCrit[1] || "") ? engines.spellHit : /^Attack$/i.test(flatCrit[1] || "") ? engines.attackRate : engines.anyHit) ? "In calc" : "Counted in stats";
      // An added-damage body that names no skill type: a per-stat line's ("Adds 1 - 6 Lightning Damage for every 10 Dexterity", record 161015664;
      // "Adds X - Y Fire Damage per N Strength", 101140002: node 114 into added damage with no skill tag), which every hit reads (the traced pool,
      // the weapon model's untagged lines, the beam's "any" writes). Judged as the "to Attacks and Spells" wording; the bare body has no reader
      // of its own, so it read Inactive while the hits took it (2026-11-18, 15 T Chain Lightning).
      if (/^Adds [\d.]+ ?[-–] ?[\d.]+ (?:Physical|Fire|Cold|Lightning|Erosion) Damage$/i.test(body)) return clauseStatus(`${body} to Attacks and Spells`, planner);
      return clauseStatus(body, planner);
    });
    if (statuses.includes("In calc")) return lineEffect.status;
    return statuses.find((status) => status) || "Inactive";
  }
  const blessing = planner?.blessings?.lineStatus?.get?.(text);
  if (blessing) return blessing;
  const copy = copyRuleStatus(text, planner);
  if (copy) return copy;
  // "+N Beams" with Scorching Beam's hits modeled for several Beams (src/scorching-beam-base-hit.js; Shotgun falloff): In calc.
  if (/^\+\d+ Beams$/i.test(text) && planner?.nativeHitCycle?.beams > 1) return "In calc";
  // "+N Beams" on a skill-DoT main skill: extra beams do not add DoT statuses (user-confirmed 2026-10-10).
  if (/^\+\d+ Beams$/i.test(text) && planner?.skillDots?.some((dot) => dot.modeled)) return "No DPS effect";
  // Windwalk's timed DoT window and the Full Life pact lines are applied by the planner when present.
  if (/additional Damage Over Time against enemies with Max Affliction/i.test(text) && planner?.timedDotLayers) return planner.timedDotLayers.some((layer) => layer.text === text) ? "In calc" : "Inactive";
  if (/(?:at|on) Full Life\.?$/i.test(text) && planner?.fullLife && planner.fullLife.lines.some((line) => line.text === text)) return planner.fullLife.active ? "In calc" : "Inactive";
  // "+X% Sealed Mana Compensation for <Aura>" (residual batch A-2): Inactive without that aura; with it, the per-aura
  // compensation is not read by the aura ledger (it would change the sealed Mana, and so the Low / Full Mana states).
  // "+X% Sealed Mana Compensation for Focus / Spirit Magus Skills" (core audit B7; src/engine.js auraSealedManaCompensation): In calc
  // where an active Aura carrying the tag takes it in its reservation (like the global Sealed Mana Compensation line); the Focus wording
  // reads Inactive without a Focus Aura (the Spirit Magus wording keeps its No DPS effect rule below).
  const taggedSealed = text.match(/^[+-]?[\d.]+% Sealed Mana Compensation for (Focus|Spirit Magus) Skills$/i);
  if (taggedSealed && planner?.activation) {
    const took = (planner.aura?.entries || []).some((entry) => planner.activation.activeNames?.has(entry.name) && (entry.sealedManaCompensation?.sources || []).some((source) => source.tag && normalizePercentageText(String(source.text)).replace(/\s+/g, " ").trim().replace(/^\[[^\]]+\]\s*/, "") === text));
    if (took) return "In calc";
    if (/^Focus$/i.test(taggedSealed[1])) return "Inactive";
  }
  // Gear affix batch D (2026-10-22): the aura ledger reads the named lines (src/aura-effects.js namedAuraSealedManaCompensation,
  // src/engine.js auraSealedManaCompensation), local "for <Aura>" and "additional <Aura> Sealed Mana Compensation" alike: In calc where
  // an active Aura of that family takes it in its reservation, Inactive otherwise (like the global Sealed Mana Compensation line).
  const namedSealed = text.match(/^[+-]?[\d.]+% Sealed Mana Compensation for (?!Spirit Magus)(.+?)$/i) || text.match(NAMED_AURA_SMC_ADDITIONAL);
  if (namedSealed && planner?.activation) {
    const name = namedSealed[namedSealed.length > 2 ? 2 : 1].trim().replace(/^Precise: /, "");
    const active = [...(planner.activation.activeNames || [])].some((item) => item === name || item === `Precise: ${name}`);
    const took = (planner.aura?.entries || []).some((entry) => entry.name.replace(/^Precise: /, "") === name && (entry.sealedManaCompensation?.named || []).some((source) => normalizePercentageText(String(source.text)).replace(/\s+/g, " ").trim() === text));
    return active && took ? "In calc" : "Inactive";
  }
  // "+X% <Aura name> Aura (Effect)" (e.g. Decaying Blessing, a Belt corrosion): applied to that aura and its Precise: version by
  // the aura ledger (engine.js namedAuraEffectPercent; Deep Pain's gear lines through deepPainAuraEffectPercent).
  const namedAura = text.match(/^\+[\d.]+% (.+?) Aura(?: Effect)?$/i);
  if (namedAura && planner?.aura?.entries) {
    const entries = planner.aura.entries.filter((item) => item.name.replace(/^Precise: /, "") === namedAura[1] && (item.namedAuraEffectPercent || item.deepPainAuraEffectPercent));
    if (entries.length) return entries.some((entry) => planner.activation?.activeNames?.has(entry.name)) ? "In calc" : "Inactive";
  }
  // A named aura's effect or Sealed Mana line ("+120% Fearless Aura", "-20% additional Fearless Sealed Mana Compensation"):
  // Inactive while the build runs no aura of that name (residual batch A-2); with the aura, the readers above decide.
  const auraNamed = text.match(/^[+-]?[\d.]+% (?:additional )?(.+?) (?:Aura(?: [Ee]ffect)?|Sealed Mana Compensation)$/i);
  if (auraNamed && planner?.activation && !/^(?:additional )?$/i.test(auraNamed[1])) {
    const name = auraNamed[1].trim();
    const known = refdataSkillCatalogSs13.some((skill) => skill.name === name || skill.name === `Precise: ${name}`);
    const active = [...(planner.activation.activeNames || [])].some((item) => item === name || item === `Precise: ${name}`);
    if (known && !active) return "Inactive";
  }
  if (appliedByPlanner(text, planner)) return "In calc";
  // Ignite-path conditional lines (theoretical-sources.js). Not-Ignited chance only changes the
  // 5 s / 20 s windows, and nothing when the ordinary chance already reaches 100%.
  if (planner?.theoretical && /^\+[\d.]+% Ignite Chance against enemies that haven['’]t been Ignited$/i.test(text)) {
    if (!(planner.theoretical.totals?.baseIgniteDamage?.max > 0)) return "Inactive";
    return planner.theoretical.totals.applicationChancePercent >= 100 ? "No DPS effect" : "In calc";
  }
  // Max-Affliction resistance reduction: applied to Ignite, and to every other DoT of a resisted type (Wilt, skill DoTs; user decision
  // 2026-10-21), for the time the dummy sits at max Affliction; every hit the dummy takes too (planner.maxAfflictionHits, 2026-12-29).
  if (planner?.theoretical && /^[+-][\d.]+% All Resistance when the enemy has max Affliction$/i.test(text)) {
    const maxAffliction = planner.theoretical.combat?.maxAffliction;
    const ignite = planner.theoretical.totals?.baseIgniteDamage?.max > 0 && Number.isFinite(maxAffliction?.firstMaxSeconds);
    const otherDot = Object.values(planner.ailments || {}).some((ailment) => ailment?.modeled && ailment.maxAfflictionResistance);
    const change = planner.maxAfflictionHits?.change;
    const hits = Boolean(change) && (Boolean(planner.maxAfflictionHits.beam) || (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.maxAfflictionHeld && component.perHit > 0))
      || (planner.minions || []).some((minion) => minion.modeled && (minion.skills || []).some((skill) => skill.maxAffliction && skill.steadyDps > 0)) || (planner.follower?.damageSources || []).some((source) => change[source.type] && source.dps > 0));
    return ignite || otherDot || hits ? "In calc" : "Inactive";
  }
  const line = asLine(text);
  for (const key of ["trauma", "wilt", "ignite"]) {
    const typed = collectAilmentTypedSources(key, [line]);
    const hit = Object.entries(typed).some(([bucket, items]) => bucket !== "unrecognized" && items.length);
    if (!hit) continue;
    // An Elemental line ("+12% Elemental Damage") also writes Cold and Lightning (src/damage-line-classifier.js): without Ignite
    // the generic rule below judges it on the build's Cold / Lightning hits and DoTs (pact badge audit 2026-10-13: an unallocated
    // Elemental pact node read Inactive on a Cold build).
    // The same holds for a plain Fire line ("+25% additional Fire Damage", Translucent's derived body; core audit batch B2): without
    // Ignite it still reaches Fire hits (an added-Fire component on a Cold spell), so the generic rule judges it.
    // Likewise a plain Erosion or Physical line without Wilt / Trauma (Self-Delusion's derived "+X% additional Erosion Damage" on an
    // added-Erosion attack; core audit batch B4): the generic rule judges it on the build's hits and DoTs of that type.
    const ailmentPresent = key === "ignite" ? planner?.theoretical?.totals?.baseIgniteDamage?.max > 0 : planner?.ailments?.[key]?.base?.max > 0;
    if ((key === "ignite" || planner?.activation) && !ailmentPresent && (classifyDamageLine(text)?.damageTypes?.size > 0)) break;
    if (key === "ignite") return planner?.theoretical?.totals?.baseIgniteDamage?.max > 0 ? "In calc" : "Inactive";
    return planner?.ailments?.[key]?.base?.max > 0 ? "In calc" : "Inactive";
  }
  if (collectDamagingAilmentChance([line]).length || collectAilmentDuration([line]).length) return "In calc";
  const reapSource = parseReapingSource(text, "coverage");
  if (reapSource) {
    // Trauma- / Wilt-only Reaps and "when inflicting Trauma / Wilt" triggers need that ailment on the dummy (chunk 3).
    const key = reapSource.dotKeys?.[0] || reapSource.trigger.match(/^inflicting (Trauma|Wilt)$/)?.[1]?.toLowerCase();
    if (key && planner?.ailments) return planner.ailments[key]?.modeled && planner.ailments[key]?.base?.max > 0 ? "In calc" : "Inactive";
    return "In calc";
  }
  // "Cannot inflict Reap": In calc where the build has a Reaping source it switches off, including The Cycle I Resist's Reap
  // on each Main Terra recast (src/selena-dance.js resolveCycleResist; the Reaping model drops it, src/reaping-model.js).
  if (/^Cannot inflict Reap$/i.test(text) && planner?.modifierTexts) return planner.modifierTexts.some((line) => parseReapingSource(String(line.text), "x")) || (planner.damageSources || []).some((source) => source.profile?.builtInReaping) || Boolean(planner.cycleResist?.reap) ? "In calc" : "Inactive";
  const reaping = collectReapingModifiers([line]);
  if (reaping.duration.length || reaping.recovery.length || reaping.additionalRecovery.length || reaping.recentReap.length || reaping.ailmentType.length) return "In calc";
  if (/^Activates the following effects when there are \d+ of this Kismet/i.test(text)) return "Planner only";
  // Effortless Command: the skill board's Energy budget (src/planner.js; chunk 5, 2026-11-01).
  if (/^\+\d+ Max Energy$/i.test(text)) return "Planner only";
  // Added flat damage to Spells / Attacks (gear-pact batch G16): the beam reads Fire / Cold / Lightning added to Spells
  // (src/scorching-beam-added-damage.js); the skill-hit engine reads every type added to Spells (skill-hit-lines ADDED_LINE)
  // and the weapon model "to Attacks" for attack skills. Before 2026-10-12 only the beam was asked (47 Not modeled options).
  const added = text.match(/^Adds [\d.]+ ?[-–] ?[\d.]+ (Physical|Fire|Cold|Lightning|Erosion) Damage to (Attacks and Spells|Spells|Attacks|your Attacks and Spells|your and your Minions['’] Attacks and Spells)$/i);
  if (added && planner?.activation) {
    const toSpells = /Spells/i.test(added[2]), toAttacks = /Attacks/i.test(added[2]);
    const hits = (planner.skillHits || []).filter((hit) => hit.modeled);
    // Every type since batch 7 (2026-10-28): a non-Fire type is the beam's own typed hit part.
    const beamReads = toSpells && Boolean(planner.nativeHitCycle) && planner.beamAddedDamage?.sources?.some((source) => String(source.type || "Fire").toLowerCase() === added[1].toLowerCase());
    // The skill-hit engine adds "to Spells" lines to Spell skill hits only, and "to Attacks and Spells" also to attacks
    // (src/skill-hit-model.js; before 2026-10-18 "to Spells" reached attack hits too).
    const spellReads = toSpells && hits.some((hit) => (hit.profile?.tags || []).includes("Spell") && !hit.profile?.weaponScaling);
    const attackReads = toAttacks && hits.some((hit) => hit.rate?.speedType === "attack-speed");
    if (beamReads || spellReads || attackReads) return "In calc";
    // "to your and your Minions' Attacks and Spells" (Nether King nodes) is read by the hit engines above (skill-hit-lines ADDED_LINE)
    // and for the Minions; before 2026-10-27 it fell through to the Minion family's No DPS effect while it moved Spell hits
    // (badge movement probe).
    if (/Minions/i.test(added[2]) && (planner.minions || []).some((minion) => minion.modeled)) return "In calc";
    if (planner.activation.activeNames?.has("Scorching Beam") || hits.length) return "Inactive";
  }
  // Plain damage / penetration templates: the shared classifier (src/damage-line-classifier.js) applies
  // them through build-mechanics, which marks every applied or already-counted line in `recognized`
  // (checked first above). A parsed line that reached neither ledger in this build is Inactive.
  const generic = allowGeneric ? classifyDamageLine(text) : null;
  if (generic && !generic.minion) {
    if (!planner?.mechanics?.generic) return "In calc";
    // The generic hit and DoT engines (talent batch T7): a modeled spell / attack hit with the line's tags and one of
    // its damage types (every component: added Lightning on an Erosion spell counts), or a modeled skill DoT of the line's type.
    const tagsOf = (key) => new Set(planner.activation?.setups?.find((setup) => setup.setupKey === key)?.tags || []);
    const hitTypes = (hit) => [...new Set([...(hit.dealtTypes || (hit.damageType ? [hit.damageType] : [])), ...(hit.components || []).map((component) => component.type)].filter(Boolean))];
    // The beam's own parts of a type other than Fire are hits too (planner.beamTypedTypes; Scepter of Excommunication's Erosion on the beam's
    // added Erosion moved Selena while it read Inactive, badge movement probe 2026-11-01).
    const beamSetupKey = planner.activation?.setups?.find((setup) => setup.name === "Scorching Beam")?.setupKey;
    const beamParts = planner.beamTypedTypes?.length ? [{ modeled: true, setupKey: beamSetupKey, dealtTypes: planner.beamTypedTypes }] : [];
    const skillHitApplies = [...(planner.skillHits || []), ...beamParts].filter((hit) => hit.modeled).some((hit) => (hitTypes(hit).length ? hitTypes(hit) : ["Physical"]).some((damageType) => {
      const route = routeDamageLine(generic, { skillTags: tagsOf(hit.setupKey), hitActive: true, damageType, dotAilment: "none" });
      // Armour penetration (route.armourPenetration): any modeled hit takes the dummy's armour (src/target-hit-mitigation.js).
      return route.hit || route.penetration || route.armourPenetration;
    }));
    const skillDotApplies = (planner.skillDots || []).filter((dot) => dot.modeled).some((dot) => {
      const tags = tagsOf(dot.setupKey);
      const route = routeDamageLine(generic, { skillTags: tags, dotSkillTags: ownDotSkillTags(tags), hitActive: false, damageType: dot.damageType || "Physical", dotAilment: "none" });
      return route.dot || route.penetration;
    });
    // Carried by the build: build-mechanics marks what the beam / DoT ledgers took (checked first); the skill-hit and
    // skill-DoT engines read it themselves (gear-pact batch chunk 3: a Lightning line on Haunting Abomination's added
    // Lightning read Inactive while it moved damage). Otherwise Inactive.
    if (planner.modifierTexts?.some((line) => normalizePercentageText(String(line.text ?? "")).trim() === text)) return skillHitApplies || skillDotApplies ? "In calc" : "Inactive";
    // Not in the build: say whether the rule would apply it to this build's hitting skill or its DoTs.
    const beam = planner.activation?.setups?.find((setup) => setup.name === "Scorching Beam");
    const beamActive = Boolean(beam) && planner.activation?.activeNames?.has("Scorching Beam") === true;
    const main = planner.mainSkill || beam;
    const hitRoute = routeDamageLine(generic, { skillTags: new Set(beam?.tags || []), hitActive: beamActive });
    const dotRoute = routeDamageLine(generic, { skillTags: new Set(main?.tags || []), hitActive: false });
    const fireOnly = Boolean(generic.damageTypes) || generic.ailments?.has("ignite");
    const canIgnite = planner.theoretical?.totals?.baseIgniteDamage?.max > 0;
    const dotApplies = dotRoute.dot && (!fireOnly || canIgnite);
    if (hitRoute.hit || dotApplies || hitRoute.penetration) return "In calc";
    return skillHitApplies || skillDotApplies ? "In calc" : "Inactive";
  }
  const ailmentNamed = text.match(/\b(Wilt|Trauma|Ignite)\b/);
  if (ailmentNamed && /per \d+ stacks of|for each stack of|when inflicting|upon inflicting|stacks? of \w+ inflicted/i.test(text)) {
    const key = ailmentNamed[1].toLowerCase();
    const present = key === "ignite" ? planner?.theoretical?.totals?.baseIgniteDamage?.max > 0 : planner?.ailments?.[key]?.base?.max > 0;
    if (!present) return "Inactive";
  }
  // Per-level lines the planner resolved into a plain line (Brutality; planner.js `derivedFrom`).
  // (A defence one, "+65 Max Life per 10 levels", takes the plain line's own badge.)
  const perLevel = planner?.modifierTexts?.find((item) => item.derivedFrom && normalizePercentageText(String(item.derivedFrom)).trim() === text);
  if (perLevel) return /^\+[\d.]+ Max Life$/i.test(perLevel.text) ? refineCoverage("Counted in stats", perLevel.text, planner) : "In calc";
  // Spirit Magus lines (src/minion-damage-model.js: "Spirit Magus Skill / Spirit Magi" damage and crit, Growth, Enhanced-skill
  // chance): In calc where a Spirit Magus is modeled, Inactive otherwise (gear-pact batch chunk 4: they read Not modeled).
  if (planner?.activation && (classifyMinionLine(text)?.spiritMagus || /^\+?[\d.]+ initial Growth for Spirit Magi$|^For every \d+ Growth a Spirit Magus has|chance for Spirit Magi to use an Enhanced Skill|^Gains [\d.]+ Growth for [\d.]+ ?s when Minions land a Critical Strike/i.test(text))) {
    return (planner.minions || []).some((minion) => minion.modeled && minion.family === "spirit-magus") ? "In calc" : "Inactive";
  }
  // Synthetic Troop-only Minion lines (legendary audit batch 8): In calc where a Synthetic Troop or Module Minion is modeled.
  if (planner?.activation && classifyMinionLine(text)?.troop) return (planner.minions || []).some((minion) => minion.modeled && TROOP_FAMILIES.includes(minion.family)) ? "In calc" : "Inactive";
  // Iris Nourishment (src/minion-damage-model.js nourishmentState, 2026-10-12): the grant, loss and damage lines of the base
  // trait are read by the Spirit Magus cycle; the movement line changes no dummy damage. Empower-share, Full Bloom and
  // auto-trigger lines keep the generic status (the Empower Skill Effect and the Ultimate are not read).
  const nourishKind = planner?.activation ? nourishmentLineKind(text) : null;
  if (nourishKind === "movement") return "No DPS effect";
  // Gentle Zephyr's no-loss / no-bonus line is read by the same cycle (hero trait audit B1, F6).
  // A loss line moves nothing where every loss roll is certain without it (B1 2026-11-30): the lowest unclamped chance a roll met, less this
  // line's part, is still 100% or more (Socialite's +8% beside Gentle Zephyr, whose Ultimate rolls only at 8+ stacks), or no roll happens.
  if ((nourishKind === "lose" || nourishKind === "losePerStack") && planner?.activation) {
    const magi = (planner.minions || []).filter((minion) => minion.modeled && minion.family === "spirit-magus" && minion.magus?.nourishment);
    const value = Number(String(text).match(/(\d+(?:\.\d+)?)%/)?.[1]) || 0;
    if (magi.length && magi.every((minion) => { const roll = minion.magus.nourishment.lossRoll; return !roll || roll.chancePercent - value * (nourishKind === "losePerStack" ? roll.stacks : 1) >= 100; })) return "No DPS effect";
  }
  if (["activeAsTrait", "grant", "extraGrant", "lose", "losePerStack", "effect", "noLossNoBonus"].includes(nourishKind)) {
    return (planner.minions || []).some((minion) => minion.modeled && minion.family === "spirit-magus") ? "In calc" : "Inactive";
  }
  // Minion / Synthetic Troop / Spirit Magus skill levels raise the summon skill of a modeled Minion of that family
  // (talent batch chunk 4; Minion Skill Level raises the skills whose stone carries the Minions tag 6000340, user decision 2026-11-30): In calc where a modeled Minion's
  // setup took the level.
  const minionLevel = text.match(/^\+\d+ (Minion|Synthetic Troop|Spirit Magus) Skill Levels?$/i);
  if (minionLevel) {
    const minionSetups = new Set((planner?.minions || []).filter((minion) => minion.modeled).flatMap((minion) => minion.setupKeys || []));
    // A level the user pinned (manualAddedLevels) ignores the build's level lines.
    const took = (planner?.activation?.setups || []).some((setup) => minionSetups.has(setup.setupKey) && !planner?.state?.skills?.skillLevels?.[setup.setupKey]?.manualAddedLevels && (setup.levelBonusSources || []).some((entry) => new RegExp(`${minionLevel[1]} Skill Level`, "i").test(entry.text)));
    return took ? "In calc" : planner?.minions ? "Inactive" : "Not modeled";
  }
  // Sentry lines (talent batch chunk 4): Cast Frequency (src/skill-hit-model.js) and Sentry Skill crit (the player's crit
  // model scoped to Sentry skills) read where a modeled Sentry skill hits; conditional Cast Frequency wordings are not read.
  if (/^[+-]?[\d.]+% (?:additional )?Sentry(?: Skill)? [Cc]ast [Ff]requency$|^\+[\d.]+% Sentry Skill Critical Strike (?:Rating|Damage)$/i.test(text)) {
    const sentries = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.rate?.castFrequency);
    // Sentry Skill crit also reaches any modeled hit of a Sentry-tagged skill without a Cast Frequency (Ice Bond, an Empower with
    // the Sentry tag, on the Frost Terra fixture; badge movement probe 2026-10-27).
    const critOnSentryTag = /Critical Strike/i.test(text) && (planner?.skillHits || []).some((hit) => hit.modeled && (hit.profile?.tags || []).includes("Sentry"));
    return planner ? sentries.length || critOnSentryTag ? "In calc" : "Inactive" : "In calc";
  }
  // Sentry speed (residual batch): a Sentry's cadence is its Cast Frequency, not Attack / Cast Speed (manual rule 1001011724), so
  // "Attack / Cast Speed for Sentry Skills" only shortens the deploy cast: No DPS effect on a held Sentry. The belt-blend wording
  // that carries the player's Cast / Attack Speed into the Cast Frequency is read by src/skill-hit-model.js.
  const sentryHits = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.rate?.castFrequency);
  if (/^[+-]?[\d.]+% (?:additional )?(?:Attack and Cast|Cast|Attack) Speed for Sentry Skills$/i.test(text) && planner?.activation) return sentryHits.length ? "No DPS effect" : "Inactive";
  const sentryShare = text.match(/^(?:Cast|Attack) Speed bonus and [\d.]+% of additional bonus are also applied to (Spell|Attack) Sentries' Cast Frequency$/i);
  // Core audit B7: In calc where the share reached a Sentry's Cast Frequency (the build has a Cast / Attack Speed bonus); a Sentry of
  // that kind with no bonus to share reads No DPS effect.
  if (sentryShare && planner?.activation) {
    const kind = sentryShare[1][0].toUpperCase() + sentryShare[1].slice(1).toLowerCase();
    const own = sentryHits.filter((hit) => (planner.activation.setups?.find((setup) => setup.setupKey === hit.setupKey)?.tags || []).includes(kind));
    if (!own.length) return "Inactive";
    return own.some((hit) => (hit.rate.castFrequency.sources || []).some((line) => String(line.text || "").startsWith(text))) ? "In calc" : "No DPS effect";
  }
  // Command per second (Mighty Guard; src/minion-cores.js commandState): the Command the gain holds against the return. In calc where a
  // modeled Synthetic Troop / Module Minion takes some (switch fullCommand); Inactive without one, below the return, or with the switch off.
  if (planner?.activation && /^\+ ?\d+(?:\.\d+)? Command per second$/i.test(text)) {
    const troops = (planner.minions || []).some((minion) => minion.modeled && COMMAND_FAMILIES.includes(minion.family));
    return troops && planner.minionCores?.command?.value > 0 ? "In calc" : "Inactive";
  }
  // "+X% additional damage for Synthetic Troop Minions when having at least N Command" (src/minion-cores.js commandState; gear affix
  // batch A): In calc where a modeled Synthetic Troop / Module Minion holds that much Command, Inactive otherwise.
  if (planner?.activation && COMMAND_GATED.test(normalizePercentageText(String(text)).replace(/\s+/g, " ").trim())) {
    const troops = (planner.minions || []).some((minion) => minion.modeled && COMMAND_FAMILIES.includes(minion.family));
    return troops && (planner.minionCores?.command?.gated || []).some((item) => item.active) ? "In calc" : "Inactive";
  }
  // Minion-family lines with no reader yet (talent batch chunk 4, §5.4), with the reason in the batch doc.
  // ("Origin of Spirit Magus effect" lines are read by src/origin-of-spirit-magus.js through the line-effect entries above.)
  if (/Sentry Duration|Sentry Start Time|Sentry quantity|Command per second|Max Spirit Magi In Map|Origin of Spirit Magus effect|if Sentry Skill is not used in the last/i.test(text)) return "Not modeled";
  if (/additional damage taken by Spirit Magi$|Sealed Mana Compensation for Spirit Magus Skills$/i.test(text)) return "No DPS effect";
  // Blur grants follow the build's Blur sources (src/blur-sources.js): In calc while that source holds Blur, Inactive
  // otherwise (a Reaping grant without a Reaping source). "On defeat" grants never fire: the training dummy never dies.
  // Stab In The Back's Blur cycle (src/stab-blur-cycle.js): a grant the cycle reads as giving no Blur on the dummy (Energy Shield never starts to
  // charge: the dummy never hits you; a per-metre roll while standing still) moves nothing there.
  const blurCycle = planner?.lineEffects?.state?.consumption?.blur?.cycle;
  if (blurCycle && /\bBlur\b/.test(text)) {
    const own = (planner?.blurSources || []).filter((source) => source.available && normalizePercentageText(String(source.text ?? "")).trim() === text);
    const none = (blurCycle.none || []).filter((item) => own.some((source) => String(item).startsWith(`${source.source}:`)));
    if (own.length && none.length === own.length) return none.some((item) => /never hits you/.test(item)) ? "Not on dummy" : "Inactive";
  }
  if (/chance to (?:gain|regain) Blur/i.test(text)) {
    if (/\bdefeat/i.test(text)) return "Not on dummy";
    const own = (planner?.blurSources || []).filter((source) => normalizePercentageText(String(source.text ?? "")).trim() === text);
    if (own.length) return own.some((source) => source.available) ? "In calc" : "Inactive";
  }
  // Every other Blur grant src/blur-sources.js reads ("Gains Blur per 5 stacks of Wilt inflicted", "Gains Blur for 3 s after
  // losing Blur"; residual batch A-2): In calc where it holds Blur in this build (carried) or would (uncarried: its trigger
  // judged against this build), Inactive otherwise. Ring-slot grants are judged by their slot once equipped.
  if (planner?.activation && planner?.blurSources && !/Ring slot/i.test(text)) {
    const own = planner.blurSources.filter((source) => normalizePercentageText(String(source.text ?? "")).trim() === text);
    const parsed = own.length ? own : [parseBlurSource(text, "coverage", { hasReaping: plannerEngines(planner)?.reaping || (planner.blurSources || []).some((source) => source.trigger === "Reaping" && source.available), inflictsWilt: (planner.lineEffects?.state?.enemyAilments || []).includes("Wilt") })].filter(Boolean);
    if (parsed.length) {
      if (parsed.some((source) => source.notOnDummy)) return "Not on dummy";
      // A carried grant needs the Blur condition on; an uncarried one would turn Blur on once equipped (it is a source).
      return parsed.some((source) => source.available) && (!own.length || planner.conditions?.blur !== false) ? "In calc" : "Inactive";
    }
  }
  // "Has Dormant Entanglement" (Goddess of Knowledge core Acquaintance; src/tangle-model.js): "+40% additional Tangle Damage for
  // each inactivated Tangle" on the build's Tangle Skills. A carried line resolves through planner.lineEffects (with its reason);
  // this answers for an uncarried tooltip: In calc where the build has a Tangle Skill, Inactive otherwise.
  if (/^Has Dormant Entanglement$/i.test(text) && planner?.tangles) return planner.tangles.setups.length && planner.tangles.inactivated > 0 ? "In calc" : "Inactive";
  // Core audit B8 (src/tangle-model.js): "You can apply N additional Tangle(s) to enemies" (Peculiar Vibe) activates more Tangles
  // on the dummy (the cadence reading and the Dormant count read it); "±X% (additional) Tangle Duration" changes no dummy figure
  // while the build recasts its Tangle Skill within the duration (best case).
  // "+N (to) Max Tangle Quantity" (src/tangle-model.js quantitySources; Dual Kismet: Resentful Maiden, kismet / pact audit 2026-10-21):
  // In calc where the build has a Tangle Skill or the Clockwork Core (the activated / inactivated count and the Core's triggers read
  // it), Inactive otherwise. It read Not modeled although it moved the Youga fixture.
  if (/^\+\d+ (?:to )?Max Tangle Quantity$/i.test(text) && planner?.tangles) return planner.tangles.setups.length ? "In calc" : "Inactive";
  if (planner?.tangles && isTangleAttachLine(text)) return tangleAttachStatus(planner.tangles).status;
  if (planner?.tangles && isTangleDurationLine(text)) return tangleDurationStatus(planner.tangles).status;
  // "+X% Tangle Damage Enhancement" (gear affix batch B; src/tangle-model.js): In calc on a build with a Tangle Skill or the Clockwork Core.
  if (planner?.tangles && isTangleEnhancementLine(text)) return planner.tangles.enhancement?.active ? "In calc" : "Inactive";
  // "-99% additional Empower Skill and Defensive Skill Effect" (Storm's Command; core audit B8, src/storm-command.js): the Empower
  // half scales the Empower buffs the planner models (Aim's damage bonus, Ice Bond's and Bull's Rage's Euphoria, a Freezing Point
  // debuff); Defensive Skill effects are defence only. In calc where such a buff is in the build, Inactive otherwise.
  if (EMPOWER_DEFENSIVE_EFFECT_LINE.test(text) && planner?.activation) {
    const aim = Boolean(planner.aim?.active && planner.aim.baseDamagePercent > 0);
    const empower = (planner.empowerEffects?.entries || []).some((entry) => entry.active && entry.empowerScaled);
    return aim || empower ? "In calc" : "Inactive";
  }
  // Multi-Coupling Equation (recipe 359477504): lengthens the Empower buffs the planner models; Defensive Skill effects are defence only.
  // Only a buff whose record carries one of its tags reads it (src/empower-buffs.js; no Warcry's, 2026-12-13).
  if (isEmpowerDefensiveDurationLine(text) && planner?.activation) return (planner.empowerEffects?.entries || []).some((entry) => entry.active && entry.uptime < 1 && (entry.euphoria?.durationLines || []).some((line) => isEmpowerDefensiveDurationLine(line.text))) ? "In calc" : "No DPS effect";
  // Blessing duration: since chunk 15 the windows run a held Focus or Agility Blessing's real timer (src/tick-layers.js blessingLayer, blessingSeconds), so the
  // duration reaches them. An Agility Blessing its crits keep at 100% uptime never lapses, and Tenacity has no timer: No DPS effect while held. Inactive when nothing holds it.
  const blessingDuration = text.match(/^\+[\d.]+% (Tenacity|Focus|Agility) Blessing Duration$/i);
  if (blessingDuration && planner?.blessings?.entries) return blessingDurationStatus(planner, [blessingDuration[1]], text);
  // "+X% Numbed Duration": Numbed is held at its 10-stack cap on the dummy (best case, src/line-conditions.js), so a longer
  // duration changes nothing; Inactive without Numbed. The revived Numbed family alone holds stacks by duration (src/combat-states.js).
  if (/^\+[\d.]+% Numbed Duration$/i.test(text) && planner?.lineEffects?.state) return planner.lineEffects.combat?.numbedRevived?.stacks < 10 ? "In calc" : (planner.lineEffects.state.enemyAilments || []).includes("Numbed") ? "No DPS effect" : "Inactive";
  // The generic wording reaches every Blessing's duration, so it follows the best of the three.
  if (/^\+[\d.]+% Blessing Duration$/i.test(text) && planner?.blessings?.entries) return blessingDurationStatus(planner, ["Focus", "Agility", "Tenacity"], text);
  // Ailment chance → ailment damage (Warlock [5,4]; src/ailment-model.js, src/theoretical-sources.js).
  if (CHANCE_TO_DAMAGE.test(text) && planner) {
    const engines = plannerEngines(planner);
    return engines && (engines.ignite || engines.otherAilment) ? "In calc" : "Inactive";
  }
  // Handedness / Dual Wield lines the weapon model reads (src/weapon-damage-model.js) that it did not apply here (the
  // held weapons do not match): Inactive. Applied ones read In calc above (appliedByPlanner).
  const weaponLine = classifyWeaponAttackLine(text);
  // Main-Hand Weapon speed / crit / added damage (src/weapon-damage-model.js reads them onto the main-hand weapon): In calc
  // where a modeled attack uses a held main-hand weapon (gear-pact batch chunk 1; they read Not modeled while applied).
  // (Legendary audit batch 1: a weapon value fixed by another item, "Weapon Attack Speed is fixed at 1.35", reads the same way.)
  // "+X% additional damage for Main-Hand Weapons" (record 103210002: node 321 on the main-hand item) too: badge movement probe 2026-11-15, a
  // Severed Wrist pistol moved Erika's main-hand attacks while it read Inactive (the contribution match missed its weapon-model entry).
  if (weaponLine && ["critMainHand", "mainHandSpeed", "addedMainHand", "weaponCritFixed", "weaponSpeedFixed", "mainHandDamage"].includes(weaponLine.kind) && planner?.activation) {
    const attack = weaponHitModeled(planner);
    if (attack && planner.weaponAttack?.mainHand?.weapon && ["mainHandSpeed", "weaponSpeedFixed"].includes(weaponLine.kind) && weaponSpeedOnlyBombs(planner)) return "No DPS effect";
    return attack && planner.weaponAttack?.mainHand?.weapon ? "In calc" : "Inactive";
  }
  // "+X% additional Base Damage for Two-Handed Weapons" (src/weapon-damage-model.js scales a held two-handed weapon's base damage, one
  // factor per copy, 2 T Whirlwind audit F1; not a hit-ledger line, so appliedByPlanner does not see it): In calc where a modeled attack uses a held two-handed weapon (belt blend audit 2026-10-21:
  // the blend moved Split Shot's bow attack while its badge read Inactive). Also where Isomorphic Arms' copy of the held two-hander carries
  // the raised base onto a modeled Minion's Attack hit (src/minion-cores.js isomorphicArmsState; user decision 2026-11-23, 6 T Trog audit).
  if (weaponLine?.kind === "twoHandedBase" && planner?.activation) {
    const attack = weaponHitModeled(planner);
    return (attack && planner.weaponAttack?.twoHanded) || isomorphicTwoHandedRead(planner) ? "In calc" : "Inactive";
  }
  // "+X% additional Base Damage for Off-Hand Weapons" (Demons' Touch): In calc where a modeled weapon hit dual wields (legendary audit
  // 2026-10-22: it moved Erika while it read Inactive).
  if (weaponLine?.kind === "offHandBase" && planner?.activation) return weaponHitModeled(planner) && planner.weaponAttack?.dualWielding ? "In calc" : "Inactive";
  if (weaponLine && ["heldDamage", "dualDamage", "attackSpeedDual", "critTwoHanded", "twoHandedBase", "offHandBase", "mainHandDamage", "offHandShare"].includes(weaponLine.kind)) return "Inactive";
  // Stealth Stab "for 3 s after Blur ends" (src/blur-effects.js; the Blur group compares it with Blur active).
  // With a remover ending Blur while it is held (afterEndHeld, user decision 2026-12-07) it holds beside Blur active.
  if (/after Blur ends$/i.test(text) && planner?.blurEffects) return planner.blurEffects.afterEnd || planner.blurEffects.afterEndHeld ? "In calc" : "Inactive";
  // Daze (slate, Warlock core, gear): one Blur state on every ailment (src/blur-effects.js, src/ailment-shared.js).
  if (/additional Ailment Damage while Blur is active$/i.test(text) && planner?.blurEffects) return dazeStatus(planner);
  // Keys of the shared talent / slate table (src/talent-text-effects.js): In calc only when the build has the engine
  // that reads them (talent batch T7).
  const parsedKey = matchTalentTextClause(text, "talent") || matchTalentTextClause(text, "slate");
  if (parsedKey) {
    const status = routeStatus(parsedKey.route, parsedKey.values[0][0], planner, parsedKey.values[0][1]);
    if (status) return status;
  }
  const readerStatus = readerLineStatus(text, planner);
  if (readerStatus) return readerStatus;
  if (engineRules.some((rule) => rule.test(text))) return "In calc";
  if (/^\+?[\d.]+% (?:Max )?(?:Fire|Elemental|All) Resistances?$/i.test(text) && planner?.modifierTexts?.some((item) => /^For every 1% Fire Resistance, \+[\d.]+% Critical Strike Damage/i.test(item.text))) return "In calc";
  if (notOnDummyRules.some((rule) => rule.test(text))) return "Not on dummy";
  // Own damage taken at Low Life / Mana: defence the effective-HP sheet sums (src/effective-hp.js), "Counted in stats".
  if (/^[+-][\d.]+% additional damage taken (?:when |while )?(?:at |on )?Low (?:Life|Mana)$/i.test(text)) return "Counted in stats";
  // Minion lines are not "No DPS effect" when a Minion source is modeled: the Minion model applies the ones it reads
  // (appliedByPlanner above); the rest stay unmodeled (talent batch T7).
  const minionModeled = (planner?.minions || []).some((minion) => minion.modeled);
  // Penetration that scales with an own resistance ("Gains Elemental Resistance Penetration equal to your minimum effective
  // Elemental Resistance", Trinity; "+2% Lightning Penetration per +1% Lightning Resistance") is damage the planner does not
  // read: Not modeled, not the trailing-"Resistance" defence rule (survey 2026-10-13 §4.2).
  if (/\bPenetration\b/i.test(text) && /Resistances?$/i.test(text) && !/Armor DMG Mitigation/i.test(text)) return "Not modeled";
  // Damage wordings the defence words below would catch (core audit 2026-10-18 F5 / F6): Ethereal Prism Juggernaut's enemy
  // Armor / Resistance shred, Self-Delusion's damage per Crowd Control type, Keen Intellect's penetration per Curse skill,
  // Circle of Life's Spirit Magus damage per Growth, and Play Safe's Cast Speed → Spell Burst Charge Speed (it shortens the
  // charge time, src/skill-hit-model.js spellBurstChargeTime). No reader takes them yet. (Juggernaut and Self-Delusion are read by
  // src/combat-states.js since core audit B4: with a planner their resolver entry decides above; this stays the planner-less fallback.)
  if (/additional Armor and [+-]?[\d.]+% [\w ]*Resistance for enemies on Critical Strike/i.test(text)
    || /additional \w+ Damage to an enemy for each type of Crowd Control/i.test(text)
    || /^For every Active \w+ Skill equipped, .*Penetration/i.test(text)
    || /additional damage for Spirit Magi/i.test(text)
    || /bonuses to Cast Speed is also applied to Spell Burst Charge Speed/i.test(text)) return "Not modeled";
  if (noDpsRules.some((rule) => rule.test(text) && !(minionModeled && rule === MINION_RULE))) return "No DPS effect";
  return null;
}

// Last resort, after every variant of a clause found no engine status: the gear-pact batch's keyword families
// (src/line-families.js).
//   c-meta / c-defense / c-utility (non-damage) → No DPS effect (engineLineStatus turns stat-sheet lines into Counted in stats);
//   n-defeat (on defeat / kill / explode on death) → Not on dummy: the training dummy is never defeated;
//   n-taken (when hit / blocking / evading) → by the user's decision 2026-10-12 not "Not on dummy" (being hit and
//   blocking recently are best-case assumptions); only its non-damage lines (regeneration, reflection) read No DPS effect.
const NON_DAMAGE_FAMILIES = new Set(["c-meta", "c-defense", "c-utility"]);
function familyStatus(text) {
  const family = familyOf(text);
  if (NON_DAMAGE_FAMILIES.has(family?.id)) return "No DPS effect";
  if (family?.id === "n-defeat") return "Not on dummy";
  if (family?.id === "n-taken" && !hasDamageSignal(text)) return "No DPS effect";
  return null;
}

// ---- Keys whose reader depends on the line's origin or the build's skills (gear-pact batch chunk 1) -------------------
const carriedOrigins = (text, planner) => new Set((planner?.modifierTexts || []).filter((line) => normalizePercentageText(String(line.text ?? "")).trim() === text).map((line) => line.origin));
const READ_ORIGINS = new Set(["gear", "kismet", "pact", "memory"]);
function readerLineStatus(text, planner) {
  const engines = plannerEngines(planner);
  const origins = carriedOrigins(text, planner);
  // Carried, but only by origins no reader takes (a prism or core copy): Not modeled. Gear / kismet / pact / memory copies
  // are marked by build-mechanics (checked first); talent / slate copies by their totals (the parsed-key route above).
  const unreadOnly = (readers) => origins.size > 0 && ![...origins].some((origin) => readers.has(origin));
  if (/^\+?[\d.]+% additional damage applied to Life$/i.test(text)) {
    if (unreadOnly(new Set([...READ_ORIGINS, "talent", "slate", "core"]))) return "Not modeled";
    if (planner?.conditions?.targetLife === false) return "Inactive";
    return routeStatus("damage", "additionalDamageToLifePercent", planner);
  }
  if (/^\+[\d.]+% additional Affliction effect$/i.test(text)) {
    if (unreadOnly(new Set([...READ_ORIGINS, "talent", "slate", "prism", "trait"]))) return "Not modeled";
    return routeStatus("affliction", "additionalAfflictionEffectPercent", planner);
  }
  // "+X% Fire Skill Critical Strike Damage" (src/scorching-beam-critical.js: gear / kismet / pact / memory copies, Fire skills).
  if (/^\+[\d.]+% Fire Skill Critical Strike Damage$/i.test(text)) {
    if (unreadOnly(READ_ORIGINS)) return "Not modeled";
    if (!engines) return "In calc";
    const fireHit = engines.beam || engines.hits.some((hit) => (planner.activation?.setups?.find((setup) => setup.setupKey === hit.setupKey)?.tags || []).includes("Fire"));
    return fireHit ? "In calc" : "Counted in stats";
  }
  // Skill levels by tag (gear-pact batch G9): In calc where an active, modeled damage setup (or an active aura) takes the
  // level (src/skill-level-bonuses.js rules); Inactive where no such skill has the tag. Before 2026-10-12 a static rule
  // read In calc for tags no modeled skill carries ("+3 Lightning Skill Level" on a Fire build).
  return skillLevelLineStatus(text, planner);
}

/** Status of a "+N <Tag> Skill Level" / "+N to All Skills' Levels" line in this build, or null for other lines. */
export function skillLevelLineStatus(text, planner = context) {
  // The Three Saints (src/three-saints.js): a line that names one of the three elements alone raises the chest's per-level line on your Spell hits, no
  // skill any more; one that names an element beside another tag raises nothing. The rest is judged below without the three tags.
  const saints = planner?.threeSaints?.levelsOff ? planner.threeSaints : null;
  const levelLine = saints ? String(text ?? "").replace(/\s+/g, " ").trim() : "";
  if (saints && (isDerivedLevelLine(levelLine) || /^[+-]\d+ /.test(levelLine))) {
    const probe = (tags) => ({ name: "", role: "support", tags });
    const elementOnly = SAINTS_ELEMENTS.some((element) => isDerivedLevelLine(levelLine) ? (derivedLevelLine(levelLine, probe([element]), planner.levelFacts || null)?.levels || 0) > (derivedLevelLine(levelLine, probe([]), planner.levelFacts || null)?.levels || 0) : skillLevelLineApplies(levelLine, probe([element])) && !skillLevelLineApplies(levelLine, probe([])));
    if (elementOnly) return saintsPerLevelRead(planner) ? "In calc" : "Inactive";
  }
  const readable = (skill) => saints ? withoutDisabledLevelTags(skill, SAINTS_ELEMENTS) : skill;
  // The Three Saints, Fire Lord's Pyric Stride, Phantom (chunk 12; src/skill-level-bonuses.js): levels a line derives from the build.
  if (isDerivedLevelLine(text)) {
    if (!planner?.activation) return "In calc";
    const active = planner.activation.activeNames || new Set();
    const facts = planner.levelFacts || null;
    return (planner.activation.setups || []).some((setup) => active.has(setup.name) && (derivedLevelLine(text, readable(setup), facts)?.levels || 0) > 0) ? "In calc" : "Inactive";
  }
  // Necklace of Inverse (gear uniques round 2): levels per empty skill-board slot (src/skill-level-bonuses.js, provisional board reading).
  const empty = emptySlotLevelLine(text);
  if (empty) {
    if (!planner?.activation) return "In calc";
    const enabled = (planner.activation.setups || []).filter((setup) => setup.enabled !== false || setup.slotInactive);
    const slots = empty.slot === "passive" ? 4 - enabled.filter((setup) => setupBoardTab(setup) === "auras").length : 5 - enabled.filter((setup) => setupBoardTab(setup) === "skills" && setup.role !== "support").length;
    if (slots <= 0) return "Inactive";
    const active = planner.activation.activeNames || new Set();
    const modeledKeys = new Set((planner.damageSources || []).filter((source) => source.status === "modeled").map((source) => source.setupKey));
    const auraNames = new Set((planner.aura?.entries || []).map((entry) => entry.name));
    const pinned = (setup) => Boolean(planner.state?.skills?.skillLevels?.[setup.setupKey]?.manualAddedLevels);
    return enabled.some((setup) => active.has(setup.name) && (setup.name === "Scorching Beam" || modeledKeys.has(setup.setupKey) || auraNames.has(setup.name)) && !pinned(setup) && emptySlotLevelApplies(empty, setup)) ? "In calc" : "Inactive";
  }
  // Negative levels ("-2 Main Skill Level", Enamor; "-1 Focus Skill Level") move damage the same way (survey §4.1).
  // "+2 to all skills' level" (Dual Kismet: God's Fall, a level source since 2026-12-07) is the singular wording.
  if (/^[+-]\d+ (?:[\w' ]+ )?Skill Levels?$|^[+-]\d+ to All Skills' Levels?$/i.test(text)) {
    if (!planner?.activation) return "In calc";
    const active = planner.activation.activeNames || new Set();
    const modeledKeys = new Set([...(planner.damageSources || []).filter((source) => source.status === "modeled").map((source) => source.setupKey)]);
    const auraNames = new Set((planner.aura?.entries || []).map((entry) => entry.name));
    // Empower / Warcry board skills whose buff is in the calculation read their value at the skill's level (src/empower-buffs.js,
    // 2026-10-27); before, a level line that raised only them read Inactive while it moved damage (badge movement probe).
    const buffKeys = new Set((planner.empowerEffects?.entries || []).filter((entry) => entry.active && !entry.item && entry.setupKey && entry.status !== "Inactive" && entry.status !== "Not modeled").map((entry) => entry.setupKey));
    // Aim reads its value at its level too (src/aim-model.js, SS14 level map): "+5 Empower Skill Level" moved the Selena default.
    const aimRead = Boolean(planner.aim?.active);
    const users = (planner.activation.setups || []).filter((setup) => setup.enabled !== false && active.has(setup.name) && (setup.name === "Scorching Beam" || modeledKeys.has(setup.setupKey) || auraNames.has(setup.name) || buffKeys.has(setup.setupKey) || (aimRead && setup.name === "Aim")));
    // A level the user pinned (manualAddedLevels) ignores the build's level lines.
    const pinned = (setup) => Boolean(planner.state?.skills?.skillLevels?.[setup.setupKey]?.manualAddedLevels);
    // "Support Skill Level" raises the supports installed on those skills (planner.js levels them with the same rules).
    // The support's catalog tags, as src/planner.js levels it (a stored support carries none: "+5 Spell Skill Level" raises Spell
    // Tangle, tags Support / Spell, and read Inactive before 2026-10-27; badge movement probe); a granted support keeps its level.
    const supportTags = (support) => [...(support.tags || []), ...(refdataSupportCatalogSs13.find((entry) => entry.name === support.name)?.tags || []), "Support"];
    const supportTakes = (setup) => (setup.supports || []).some((support) => support.enabled !== false && !support.granted && skillLevelLineApplies(text, readable({ ...support, role: "support", tags: supportTags(support) })));
    // Skills an item (or a support) triggers take the level lines too (user decision 2026-11-16; planner.itemTriggeredSkills: the ones read
    // at their level, TOWER Sequence and hero trait grants fixed).
    const triggered = (planner.itemTriggeredSkills || []).filter((entry) => !entry.fixedLevel).map((entry) => ({ name: entry.name, role: "item-trigger", tags: entry.tags || [] }));
    return users.some((setup) => (!pinned(setup) && skillLevelLineApplies(text, readable(setup))) || supportTakes(setup)) || triggered.some((skill) => skillLevelLineApplies(text, readable(skill))) ? "In calc" : "Inactive";
  }
  return null;
}

// Combine a panel's existing status with this layer, per clause. `baseForClause`
// re-runs the panel's own check on one clause so a mixed line keeps what that
// parser already knew.
const settled = ["In calc", "Not equipped", "Not allocated", "Not selected", "Not installed", "Inactive", "Replaced by corrosion", "Planner only", "Quality of life", "Missing Blur source", "Enables base slot"];
// A modeled hit that uses the held weapon: an attack-speed attack, or a weapon-scaled hit with a fixed cadence (Erika's Precise: Thunder
// Focus; legendary audit 2026-10-22).
// A modeled Minion whose Attack hits deal damage and carry Isomorphic Arms' two-handed raise (src/minion-cores.js, the line's twoHandedBase).
function isomorphicTwoHandedRead(planner) {
  return (planner?.minions || []).some((minion) => minion.modeled && (minion.lines?.added || []).some((line) => line.twoHandedBase) && (minion.skills || []).some((skill) => (skill.tags || []).includes("Attack") && skill.steadyDps > 0));
}

// A Repentance stack source ("Gains 1 stack of Repentance when gaining any Blessing", "+3 Max Repentance Stacks"; src/repentance.js): In calc where
// the stacks are held and some damage of yours is Erosion (a hit part, a damage over time, Wilt), No DPS effect without any, Inactive with no Blessing
// gained. Its "+N% Erosion Resistance per stack" line is your own defence: No DPS effect while held.
const REPENTANCE_LINE = new RegExp([REPENTANCE_PATTERNS.gain, REPENTANCE_PATTERNS.max, REPENTANCE_PATTERNS.erosionResistance].map((pattern) => pattern.source).join("|"), "i");
export function dealsErosion(planner) {
  return (planner?.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.type === "Erosion" && component.perUse > 0))
    || (planner?.skillDots || []).some((dot) => dot.modeled && dot.damageType === "Erosion") || Boolean(planner?.ailments?.wilt?.modeled) || (planner?.theoretical?.directHit?.typed || []).some((part) => part.type === "Erosion");
}
function repentanceSourceStatus(text, planner) {
  const clean = normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim();
  if (!REPENTANCE_LINE.test(clean) || !planner?.activation) return null;
  if (!(planner.lineEffects?.state?.repentance?.stacks > 0)) return "Inactive";
  return !REPENTANCE_PATTERNS.erosionResistance.test(clean) && dealsErosion(planner) ? "In calc" : "No DPS effect";
}
const FERVOR_GRANT_LINE =/^(?:Have|Has|Gains) Fervor(?: when there are enemies Nearby)?$/i;
const FIXED_FERVOR_LINE = /^(?:\[[^\]]+\] ?)?Has \d+ point\(s\) of fixed Fervor Rating$/i;
function weaponHitModeled(planner) {
  return (planner?.skillHits || []).some((hit) => hit.modeled && (hit.rate?.speedType === "attack-speed" || hit.profile?.weaponScaling));
}
// Every modeled attack-speed hit is cast only by Blast Nova's bombs (src/skill-hit-model.js rate.bombs): the throw rate is the base throw
// speed × (the character's Attack Speed ÷ the weapon's own rate), so the held weapon's base speed and its local Attack Speed lines cancel
// out (10 T Hammer of Ash line sweep L8, 2026-12-05: "1.5 Attack Speed", "+30% gear Attack Speed" and "Weapon Attack Speed is fixed at 1.35"
// each ×1 exactly).
export function weaponSpeedOnlyBombs(planner) {
  const users = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.rate?.speedType === "attack-speed");
  // So where a trigger's own interval or cooldown sets every use (an Activation Medium: Rhythm Groundshaker, 2026-12-23): no press of yours, no Sentry.
  const triggered = (hit) => hit.rate?.trigger && !(hit.rate.usesBySource?.manual > 0) && !(hit.rate.usesBySource?.spellBurstAuto > 0) && !hit.rate.sentryQuantity && !hit.rate.multistrike && !hit.profile?.sentry;
  return users.length > 0 && users.every((hit) => hit.rate?.bombs || triggered(hit));
}

// A Cast Speed line on a build whose only Cast Speed reader already hits on every server frame without it (Howling Gale at 30 hits a second,
// src/channel-climb.js frameTimerInterval; 2026-12-29): taking it out moves no hit of the full channel (the channel only fills a little later). Anything
// else on the build that runs on Cast Speed, or on how often the skill is used, keeps the line's own reading.
const CAST_SPEED_LINE = /^\+([\d.]+)% (additional )?(Attack and )?Cast Speed(?: for Channeled Skills)?$/i;
const COUNTS_USES = /\b(?:cast|used|consumed)\b[^.]*\brecently\b|bonuses (?:to|for) (?:Attack and )?Cast Speed|Wind Rhythm/i;
function castSpeedPastFrameCap(text, planner) {
  const clean = normalizePercentageText(String(text ?? "")).trim(), match = clean.match(CAST_SPEED_LINE);
  if (!match || !planner?.activation) return false;
  const hits = (planner.skillHits || []).filter((hit) => hit.modeled), readers = hits.filter((hit) => hit.rate?.speedType === "cast-speed");
  if (!readers.length || !readers.every((hit) => hit.rate.frameCap && !hit.rate.rotation && !hit.rate.spellBurst)) return false;
  if (planner.activation.activeNames?.has("Scorching Beam") || (planner.skillDots || []).some((dot) => dot.modeled) || (match[3] && hits.some((hit) => hit.rate?.speedType === "attack-speed"))) return false;
  if ((planner.lineEffects?.lines || []).some((line) => line.active && COUNTS_USES.test(String(line.text))) || hits.some((hit) => COUNTS_USES.test(String(hit.rate?.trigger?.support ?? "")))) return false;
  // The value the build holds (a talent's rank, a memory's revival), the largest line of that wording.
  const value = Math.max(Number(match[1]), ...(planner.modifierTexts || []).filter((line) => normalizePercentageText(String(line.text ?? "")).trim() === clean).map((line) => Number(match[1]) * (line.multiplier ?? 1)));
  return readers.every((hit) => stillAtFrameCap(hit, match[2] ? { factor: 1 + value / 100 } : { increasedPercent: value }));
}

// Whether taking a line out of a skill's landing input changes its damage (Thunderbolt Overload: its Skill Area, Projectile Quantity and Splits;
// src/thunderbolt-overload-landings.js). Null without such a skill.
function landingLineMoves(planner, change) {
  const hits = (planner?.skillHits || []).filter((hit) => hit.modeled && hit.landings);
  return hits.length ? hits.some((hit) => landingsMove(hit.landings.input, change(hit.landings.input))) : null;
}
// Whether a Skill Area or Projectile Speed line changes how often a modeled ring of blades hits the dummy (src/orbit-hits.js).
const ringMoves = (planner, moves, text) => (planner?.skillHits || []).some((hit) => ringLands(hit) && moves(hit.orbit, text));
function landingAreaMoves(planner, text) {
  const match = normalizePercentageText(String(text ?? "")).trim().match(/^([+-]?[\d.]+)% (additional )?Skill Area$/i), value = Number(match?.[1]);
  if (!match || !(1 + value / 100 > 0)) return null;
  return landingLineMoves(planner, ({ area }) => ({ area: match[2] ? { ...area, additionalFactor: area.additionalFactor / (1 + value / 100) } : { ...area, increasedPercent: area.increasedPercent - value } }));
}

// An active support clause that reads the hit's Skill Area (src/support-conditional-batch4.js) on an enabled setup.
function skillAreaClauseRead(planner) {
  return (planner?.activation?.setups || []).some((setup) => setup.enabled !== false && (setup.supportEffects?.clauses || []).some((clause) => clause.batch4 && clause.active && ["skillAreaToSteep", "skillAreaAtLeast"].includes(clause.condition)));
}

const squashedLine = (value) => normalizePercentageText(String(value ?? "")).replace(/\s+/g, " ").trim().toLowerCase();
function spellToAttackCopy(clause, planner) {
  if (!planner?.lineEffects?.lines?.some?.((line) => line.condition === "spellToAttack" && line.active)) return false;
  const key = squashedLine(clause);
  return (planner.modifierTexts || []).some((line) => line?.spellToAttack && squashedLine(line.derivedFrom) === key);
}
// Magmaskull's corroded "+X% additional Hit Fire Damage to enemies with Max Affliction" (record 3968477; 5 T Berserking audit G4, 2026-11-30):
// In calc where a modeled Fire skill hit takes it (the dummy at Max Affliction), else Inactive; null for any other text.
function maxAfflictionFireStatus(text, planner) {
  if (!planner?.afflictionFireHits || !MAX_AFFLICTION_FIRE_LINE.test(normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim())) return null;
  const applied = Object.values(planner.afflictionFireHits.bySetup || {}).some((entries) => entries.some((entry) => entry.key === "maxAffliction" && entry.applied));
  const firing = (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.type === "Fire") && hit.rate?.usesPerSecond > 0);
  return (applied && firing) || beamTakes(planner, "maxAffliction") ? "In calc" : "Inactive";
}
// The Scorching Beam's hits take both Magmaskull lines (per-path badge check F1, 2026-11-30; src/planner.js beamAfflictionFire): the beam is no
// skill hit, so its entries sit on afflictionFireHits.beam.
const beamTakes = (planner, key) => Boolean(planner?.afflictionFireHits?.beam?.entries?.some((entry) => entry.key === key && entry.applied));
// "Mobility Skills gain 1 Charge for every 6 time(s) you channel" (record 801995904; src/mobility-presses.js): In calc where you press a Mobility
// skill for a damage line faster than its cooldown alone allows, No DPS effect where you channel and none needs it; null without a channel.
function channelChargeLineStatus(text, planner) {
  if (!/^Mobility Skills gain \d+ Charge(?:\(s\)|s)? for every \d+ time\(s\) you channel$/i.test(normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim())) return null;
  const skills = planner?.hitRateFacts?.pressInputs?.skills;
  if (!skills) return null;
  if (skills.some((item) => item.charged)) return "In calc";
  return (planner.activation?.setups || []).some((setup) => setup.enabled !== false && (setup.tags || []).includes("Channeled") && planner.activation.activeNames?.has(setup.name)) ? "No DPS effect" : null;
}
// "Focus Skills can be equipped to Active Skill slots" (server affix 10020 on Knowledgeable; src/magus-active-slot.js): In calc where a Focus works in an
// Active slot through it, else No DPS effect; null for any other text.
const focusSlotLineStatus = (text, planner) => (!isFocusSlotLine(text) ? null : (planner?.activation?.setups || []).some((setup) => setup.enabled !== false && isPassiveInActiveSlot(setup) && isFocusSkill(setup)) ? "In calc" : "No DPS effect");
// A Max Charges line (src/max-charges.js; G5 2026-11-30 for the plain "+N Max Charges", since 2026-12-03 also "+N Max <Tag> Skill Charges" and
// "+N Max Charges for <Skill>", user decision): read where Mass Effect's per-charge Effect reads it below its cap, on Aim (src/aim-model.js
// chargeSources `untagged`; Mass Effect counts the charges gained, not Aim's base) or on an Empower skill (src/empower-effects.js `chargeLines`).
function maxChargesLineRead(text, planner) {
  if (!planner) return false;
  const lineText = normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
  const plainCharges = /^\+?\d+ Max Charges$/i.test(lineText);
  const scopedCharges = !plainCharges && /^\+?\d+ Max (?:[A-Za-z]+ Skill Charges|Charges for (?!the supported skill).+)$/i.test(lineText);
  if (!plainCharges && !scopedCharges) return false;
  const aim = planner.aim;
  const aimReads = plainCharges && aim?.active && aim.chargesSource !== "manual" && (aim.sources || []).some((item) => item.source === "Support: Mass Effect")
    && (aim.chargeSources || []).some((item) => item.untagged) && (aim.chargeSources || []).filter((item) => !item.untagged && item.source !== "Aim base").reduce((sum, item) => sum + (Number(item.value) || 0), 0) < 3;
  const norm = (value) => normalizePercentageText(String(value ?? "")).replace(/\s+/g, " ").trim();
  const empowerReads = (planner.empowerEffects?.entries || []).some((entry) => entry.active !== false && (entry.sources || []).some((item) => (item.chargeLines || []).some((line) => plainCharges || norm(line.text).split(/\s*\|\s*/).includes(lineText))));
  return Boolean(aimReads || empowerReads);
}

// Your own defence written by a plain line, on every origin (Rosa Frost Spike re-review §7, 2026-12-21: a pact node's "+5% Elemental Resistance" and
// "-5% additional damage taken", and a kismet's "+9% Fire Resistance", read In calc because the pact totals hold the stat, while gear read the same
// words Counted in stats). In calc where a line of the build turns that defence into damage, else Counted in stats. null for any other line.
const OWN_RESISTANCE_LINE = /^[+-]?[\d.]+% (?:Max )?(?:Fire|Cold|Lightning|Erosion|Elemental) Resistance$/i;
const OWN_DAMAGE_TAKEN_LINE = /^-[\d.]+% additional (?:damage taken|Physical Damage taken when there (?:is|are) only 1 enem(?:y|ies) Nearby)$/i;
const OWN_AVOID_LINE = /^\+?[\d.]+% chance to avoid damage$/i;
const cleanLine = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
/**
 * A plain "+X% Sealed Mana Compensation" line: it only sets how much Life and Mana the Auras seal, so Counted in stats where nothing on the build reads
 * that amount: no line, core or support clause names sealed, current, missing or lost Life or Mana or the Compensation itself, no Life balance, and
 * no Low / Full Life or Mana line whose state this line could change (Sage Groundshaker badges, 2026-12-23). null otherwise (the line's own reading
 * stands), and for any other text.
 */
export function sealedCompensationLineStatus(text, planner = context) {
  const own = cleanLine(text).match(/^([+-]?[\d.]+)% Sealed Mana Compensation$/i), state = planner?.lineEffects?.state;
  if (!own || !state || !planner.modifierTexts) return null;
  const parts = [...planner.modifierTexts, ...Object.values(planner.supportEffects || {}).flatMap((effects) => effects?.clauses || [])].flatMap((line) => String(line.text ?? "").split(/\r?\n/).map(cleanLine))
    .filter((part) => !/^[+-]?[\d.]+% (?:additional )?Sealed Mana Compensation(?: for .+)?$|^Replaces Sealed Mana of the supported skill/i.test(part));
  if (state.lifeBalance?.settled || parts.some((part) => /\bSeal(?:ed|s)\b|\b(?:current|unsealed|missing|remaining) (?:Life|Mana)\b|\b(?:Life|Mana) lost\b|\blost (?:Life|Mana)\b/i.test(part))) return null;
  // The seal without the line, or with one more: at most ÷ (1 − X%). Low is 35% left, Full 95%.
  const share = Math.min(0.99, Math.abs(Number(own[1])) / 100), side = (left) => (left <= 35 ? "low" : left >= 95 ? "full" : "between");
  const crosses = (sealed) => side(100 - sealed * (1 - share)) !== side(100 - sealed / (1 - share));
  const gated = (pool) => parts.some((part) => new RegExp(`\\b(?:low|full) ${pool}\\b`, "i").test(part));
  if ((gated("Life") && crosses(Number(state.lifeSealedPercent) || 0)) || (gated("Mana") && crosses(100 - (Number(state.manaRemainingPercent) || 0)))) return null;
  return "Counted in stats";
}
export function ownDefenceLineStatus(text, planner = context) {
  const clean = cleanLine(text);
  // The reader of your own resistance totals (Trinity's penetration, Double Rainbow, "For every 1% Fire Resistance, …"): src/legendary-line-status.js.
  if (OWN_RESISTANCE_LINE.test(clean)) return legendaryLineStatus(clean, planner, plannerEngines(planner)) === "In calc" ? "In calc" : "Counted in stats";
  // The Effective HP view's own readers (src/effective-hp.js, 2026-12-30): the Injury Buffer's fixed and conditional lines, the damage taken per
  // different Kismet, and an item's alternating Defensive buffs (their Injury Buffer and damage taken).
  if (INJURY_BUFFER_SINGLE_RING.test(clean) && planner?.equipment) return (planner.equipment.candidateItems || []).filter((item) => ["leftRing", "rightRing"].includes(item.slot) && !(planner.state?.disabledEquipmentSlots || []).includes(item.slot)).length === 1 ? "Counted in stats" : "Inactive";
  if (INJURY_BUFFER_SINGLE_ENEMY.test(clean) || INJURY_BUFFER_FIXED.test(clean) || TAKEN_PER_UNIQUE_KISMET.test(clean) || alternatingDefensiveBuffs([{ text: clean }]).length) return "Counted in stats";
  if (OWN_DAMAGE_TAKEN_LINE.test(clean) || OWN_AVOID_LINE.test(clean)) return "Counted in stats";
  // (With Deflection held the line reads as its Evasion does: the resolver's entry.)
  if (/^\+?[\d.]+% Evasion for every 1 stack of Deflection$/i.test(clean) && planner?.lineEffects && !planner.lineEffects.lines?.some((line) => line.condition === "deflectionPerStack" && line.active)) return "Inactive";
  const taken = ownTakenLineState(clean, planner);
  if (taken) return taken === "held" ? "Counted in stats" : "Inactive";
  if (INJURY_BUFFER_ELIXIR.test(clean) && planner?.lineEffects) return elixirCastsPerSecond(planner) > 0 ? "Counted in stats" : "Inactive";
  // "Fire Resistance is fixed at N%" (record 556657600) as a plain Fire Resistance line, "Adds X% of Max Mana as Energy Shield" and its Sealed twins as
  // a Max Energy Shield line, a share of nothing sealed Inactive.
  if (FIXED_FIRE_LINE.test(clean)) return legendaryLineStatus("+1% Fire Resistance", planner, plannerEngines(planner)) === "In calc" ? "In calc" : "Counted in stats";
  const share = planner?.activation ? perAttributeLineReading({ text: clean })?.fromKey : null;
  if (share) return (share === "sealedMana" && !(planner.aura?.manaReservedPercent > 0)) || (share === "sealedLife" && !(planner.aura?.lifeReservedPercent > 0)) ? "Inactive" : DEFENCE_READERS.maxEnergyShield(planner) ? "In calc" : "Counted in stats";
  // "Adds X% Armor to Barrier Shield" (record 101140009): Barrier Burst deals a share of the Shield where the build has Armor
  // (its necklace's -100% additional Armor leaves none); else the defence of a build with a Barrier.
  if (ARMOR_TO_BARRIER_SHIELD.test(clean) && planner?.activation) return (planner.skillHits || []).some((hit) => hit.modeled && hit.itemMainSkill?.kind === "barrierBurst") && planner.lineEffects?.state?.combatArmor?.value > 0 ? "In calc" : "Counted in stats";
  return null;
}

/**
 * A line that only raises damage over time ("+9% Fire Damage Over Time", "+12% Trauma Damage") where every damage over time it reaches on the dummy is of a
 * type the build cannot deal ("You can only deal Cold Damage", Trinity; src/damage-type-restriction.js): the ailment is still held, but it deals 0, so
 * the line reads No DPS effect. null otherwise (the line's own reading stands; a build with no such damage over time at all keeps Inactive).
 */
export function removedDotLineStatus(text, planner = context) {
  const restriction = planner?.mechanics?.typeRestriction;
  if (!restriction) return null;
  const line = classifyDamageLine(cleanLine(text));
  if (line?.kind !== "damage" || line.flow !== "dot" || line.minion) return null;
  const reached = [...plannerEngines(planner).dotTypes].filter((type) => (!line.damageTypes || line.damageTypes.has(type)) && (!line.ailments || [...line.ailments].some((key) => AILMENT_DAMAGE_TYPES[key] === type)));
  return reached.length && reached.every((type) => removesType(restriction, type)) ? "No DPS effect" : null;
}
const defenceOrRemovedDot = (text, planner) => ownDefenceLineStatus(text, planner) ?? removedDotLineStatus(text, planner);

export function refineCoverage(status, text, planner = context, baseForClause = null) {
  // A plain "+X% Attack Speed" with no reader on the board (15 T Homing Frost Bolt audit B12: Fallen Starlight's on a Spell-only board read In
  // calc, ×1 on leave-one-out): no modeled attack-speed use, Sentry, Spell Burst Attack Speed share, Vendetta or Rehan; it does not reach
  // Minions. Counted in stats.
  if (["In calc", "Counted in stats"].includes(status) && castSpeedPastFrameCap(text, planner)) return "No DPS effect";
  if (status === "In calc" && /^\+?[\d.]+% Attack Speed$/i.test(String(text || "").trim()) && planner?.activation && !plainAttackSpeedReader(planner)) return "Counted in stats";
  if (["In calc", "Counted in stats", "No DPS effect", "Not modeled", "Partly modeled"].includes(status)) { const block = blockLineStatus(text, planner) ?? sealedCompensationLineStatus(text, planner); if (block) return block; }
  if (["In calc", "Counted in stats", "No DPS effect", "Not modeled", "Partly modeled"].includes(status)) { const blur = blurLineStatus(text, planner) ?? knockbackDistanceLineStatus(text, planner); if (blur) return blur; }
  if (["In calc", "Counted in stats", "No DPS effect", "Not modeled", "Partly modeled"].includes(status)) { const own = defenceOrRemovedDot(text, planner); if (own) return own; }
  if (settled.includes(status)) return status;
  // A skill a line casts on your Reaps (src/reap-triggered-casts.js; the Contamination Brand's Scorching Pulse, record 96616504): the planner's entry
  // decides (Provisional where its cast Reaps a DoT of yours, Inactive with no Reap or DoT of yours, Not modeled where the cast is not read).
  const reapCast = reapCastLineStatus(text, planner);
  if (reapCast) return reapCast;
  const focusSlot = focusSlotLineStatus(text, planner);
  if (focusSlot) return focusSlot;
  const channelCharges = channelChargeLineStatus(text, planner);
  if (channelCharges) return channelCharges;
  const armorSource = armorSourceLineStatus(text, planner);
  if (armorSource) return armorSource;
  const repentance = repentanceSourceStatus(text, planner);
  if (repentance) return repentance;
  // Dual Kismet: Sun Slash's "Gains Blazing Sun" (buff 35090, affix 882869952; src/skill-hit-model.js, 2026-11-09): In calc where a modeled
  // hit has Steep Strike chance, else Inactive.
  if (/^Gains Blazing Sun$/i.test(String(text || "").trim()) && planner?.skillHits) return planner.skillHits.some((hit) => hit.modeled && hit.steepStrike?.chancePercent > 0) ? "In calc" : "Inactive";
  // "Gains Demolisher Charge when using Sentry Skills. Interval: 0.25s" (record 168890; src/demolisher-charge-gains.js, 10 T Hammer of Ash audit G2):
  // In calc where a modeled Demolisher hit consumes the gained charges (the skill's own restoration alone serves fewer uses), No DPS effect where
  // it already serves as many, Inactive with no use of yours of a tagged skill or no Demolisher skill.
  if (DEMOLISHER_USE_GAIN_LINE.test(normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim()) && planner?.skillHits) {
    const gaining = planner.skillHits.filter((hit) => hit.modeled && hit.rate?.demolisherChargeGains?.length);
    if (!gaining.length) return "Inactive";
    return gaining.some((hit) => (hit.rate.demolisherShare ?? 0) > (hit.rate.demolisherRestorationOnlyShare ?? 0) * (1 + 1e-9)) ? "In calc" : "No DPS effect";
  }
  // Nether King's Divinity: Banishment's Steep Strike Bonus Effect (affix 802178624; src/main-skill-retriggers.js, 3 T Berserking audit G1): In calc
  // where a modeled Main Skill hit takes its triggered casts (a Slash-Strike Main Skill above 100% Steep Strike chance), else Inactive (the hit's
  // rate.steepRetrigger.reason names why).
  if (isSteepStrikeTriggerLine(text) && planner?.skillHits) return planner.skillHits.some((hit) => hit.modeled && hit.rate?.steepRetrigger?.usesPerSecond > 0) ? "In calc" : "Inactive";
  // Bladerunner's "X% of the bonuses for Movement Speed is also applied to the Attack and Cast Speed / Cooldown Recovery Speed of Mobility Skills"
  // (records 970091904 / 256691184; src/skill-hit-model.js MOBILITY_MOVEMENT_SHARE_LINE, line sweep 2026-11-24): In calc where a modeled Mobility
  // skill takes it (its speed, which sets its use time and so its press time; its cooldown when it has one), else No DPS effect.
  const mobilityShare = planner?.skillHits ? normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim().match(MOBILITY_MOVEMENT_SHARE_LINE) : null;
  if (mobilityShare) {
    const cooldown = /^Cooldown/i.test(mobilityShare[2]), recipe = cooldown ? "256691184" : "970091904";
    return planner.skillHits.some((hit) => hit.modeled && (cooldown ? hit.rate?.cooldownSeconds > 0 && (hit.rate?.cooldownSources || []).some((line) => String(line.text || "").includes(recipe)) : (hit.rate?.castSpeedSources || []).some((line) => String(line.text || "").includes(recipe)))) ? "In calc" : "No DPS effect";
  }
  // "+X% [additional] Cooldown Recovery Speed for Mobility Skills" (records 101010055 / 577532; src/mobility-cooldown.js): In calc where a modeled Mobility
  // skill's cooldown takes it, else No DPS effect.
  if (planner?.skillHits && MOBILITY_COOLDOWN_LINE.test(normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim())) return planner.skillHits.some((hit) => hit.modeled && hit.rate?.cooldownSeconds > 0 && (hit.rate?.cooldownSources || []).some((line) => MOBILITY_COOLDOWN_LINE.test(normalizePercentageText(String(line.text || "")).replace(/\s+/g, " ").trim()))) ? "In calc" : "No DPS effect";
  // Magmaskull's "Affliction gains an additional effect: +X% additional Hit Fire Damage taken, up to +Y%" (game recipe 16021013; src/affliction-fire-hits.js,
  // 2026-10-28): In calc where a modeled skill hit takes it, else Inactive (no Affliction on the dummy, or no Fire hit).
  if (planner?.afflictionFireHits && MAGMASKULL_AFFLICTION_FIRE_LINE.test(normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim())) {
    const applied = Object.values(planner.afflictionFireHits.bySetup || {}).some((entries) => entries.some((entry) => entry.key === "magmaskull" && entry.applied));
    const firing = (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.type === "Fire") && hit.rate?.usesPerSecond > 0);
    return (applied && firing) || beamTakes(planner, "magmaskull") ? "In calc" : "Inactive";
  }
  const maxAfflictionFire = maxAfflictionFireStatus(text, planner);
  if (maxAfflictionFire) return maxAfflictionFire;
  // The True Flame core's text (game recipe 863429; src/affliction-fire-hits.js and the beam's core model): In calc where a modeled Fire skill hit or
  // the beam takes it (an Ignited dummy with Affliction), else Inactive (10 T Barrier Burst triage L1, 2026-11-18: it read Not modeled by its text).
  if (planner?.afflictionFireHits && TRUE_FLAME_CORE_LINE.test(normalizePercentageText(String(text || "")).replace(/\s+/g, " ").trim())) {
    const applied = Object.values(planner.afflictionFireHits.bySetup || {}).some((entries) => entries.some((entry) => entry.key === "trueFlame" && entry.applied));
    const firing = (planner.skillHits || []).some((hit) => hit.modeled && (hit.components || []).some((component) => component.type === "Fire") && hit.rate?.usesPerSecond > 0);
    const beam = (planner.coreTalents?.lines || []).some((line) => line.source === "True Flame" && line.value > 0) && planner.activation?.activeNames?.has?.("Scorching Beam");
    return (applied && firing) || beam ? "In calc" : "Inactive";
  }
  // A name-read core grant ("[Subtle Impact] +30% additional Damage Over Time while Blur is active", a Pedigree of Gods slate core
  // carried as origin core, or a gear grant): the core model applies it by the core's name (src/granted-core-lines.js), so it takes
  // the core rule (In calc; Subtle Impact Inactive without Blur), not the stripped body's readers (user fix 2026-10-25).
  const nameRead = nameReadCoreGrant(String(text || "").trim());
  if (nameRead) return nameReadCoreStatus(nameRead.name, planner);
  // A granted-core label ("[Divine Grace] Changes the base effect …" on a Belt Blend) names the effect; the clause after it is read.
  const clauses = String(text || "").split(/\r?\n|\s+\|\s+|\s+·\s+/).map((part) => part.trim().replace(/^\[[^\]]+\]\s+/, "")).filter(Boolean);
  if (!clauses.length) return status;
  const statuses = clauses.map((clause) => {
    const base = baseForClause && clauses.length > 1 ? baseForClause(clause) : null;
    const own = clauses.length > 1 ? defenceOrRemovedDot(clause, planner) : null;
    if (own) return own;
    if (base === "In calc") return "In calc";
    // Rosa – Unsullied Blade (src/spell-to-attack.js): a Spell Damage line also reaches Attack skills as a copy (batch 7, 2026-10-28: the
    // trait's own "+20% additional Spell Damage" read Inactive on an Attack build while its copy moved the Attack hit).
    if (spellToAttackCopy(clause, planner)) return "In calc";
    // Magmaskull's corroded line sits on the item joined to its Cataclysm grant ("Main Skill is supported by …" and "+11% …" on two lines): read per clause.
    const maxAfflictionClause = maxAfflictionFireStatus(clause, planner);
    if (maxAfflictionClause) return maxAfflictionClause;
    return engineLineStatus(clause, planner) ?? (base && base !== "Partly modeled" ? base : clauses.length === 1 ? status : "Not modeled");
  });
  if (!baseForClause && statuses.every((value, index) => value === (clauses.length === 1 ? status : "Not modeled") && engineLineStatus(clauses[index], planner) === null)) return status;
  // A clause that is Inactive only because its exclusive group (moving / standing still, Caged Fury's distance moved, near / Distant, Low Life,
  // …) holds the other alternative is the choice not taken, not a gap: it leaves the combine when another clause of the line reads something,
  // as a single such line reads Inactive and its sibling line reads its own status (2026-11-05: Caged Fury's two halves read Partly modeled).
  if (clauses.length > 1 && statuses.some((value) => value === "Inactive")) {
    const kept = statuses.filter((value, index) => value !== "Inactive" || !exclusiveAlternativeNotTaken(clauses[index], planner));
    if (kept.length && kept.length < statuses.length) return combineStatuses(kept);
  }
  return combineStatuses(statuses);
}

// The clause's line resolves inactive under an exclusive condition group (src/line-conditions.js CONDITION_GROUPS): the other alternative holds.
function exclusiveAlternativeNotTaken(clause, planner) {
  const entry = resolveOnTheSpot(clause, planner);
  return Boolean(entry && entry.group && entry.active === false && entry.status === "Inactive");
}

export function combineStatuses(statuses) {
  const list = statuses.filter(Boolean);
  if (!list.length) return "Not modeled";
  // A provisional reading is applied: a list of In calc, Provisional and neutral statuses with one Provisional reads Provisional (it read
  // Not modeled alone and Partly modeled beside In calc; build-12t review B1, 2026-11-30: Approaching Nightfall's settlement row).
  if (list.includes("Provisional") && list.every((value) => value === "In calc" || value === "Provisional" || neutralStatuses.has(value))) return "Provisional";
  if (list.every((value) => value === "In calc" || neutralStatuses.has(value))) {
    if (list.includes("In calc")) return "In calc";
    if (list.includes("Counted in stats")) return "Counted in stats";
    if (list.includes("No DPS effect")) return "No DPS effect";
    return list[0];
  }
  if (list.every((value) => value === "Inactive" || neutralStatuses.has(value))) return "Inactive";
  if (list.some((value) => value === "In calc" || value === "Partly modeled")) return "Partly modeled";
  return "Not modeled";
}

/**
 * One badge for parts that are separate clauses or rows (a joined legendary line, Haze's base rows, a follower skill, a hero trait, a
 * revived memory affix, a core talent): a part that is Inactive in this build is a clause not in force, not a gap. In calc when a part is
 * In calc and every part is In calc, Inactive or neutral; otherwise the usual combine (all Inactive stays Inactive; an In calc part beside
 * a Not modeled or Partly modeled one stays Partly modeled). Callers keep the Inactive parts' reasons in the badge's title (user decision
 * 2026-11-30, extending the follower rule of 2026-11-24).
 */
export function inForceStatus(statuses) {
  const list = statuses.filter(Boolean);
  if (list.includes("In calc") && list.every((value) => value === "In calc" || value === "Inactive" || neutralStatuses.has(value))) return "In calc";
  // A Provisional part beside parts not in force reads Provisional (2026-12-05: Legendary Soldier Spectacles' "Enemies with Notoriety have
  // Giantism" beside its Inactive "-50% … against Distant enemies" read Not modeled).
  if (list.includes("Provisional") && list.every((value) => value === "In calc" || value === "Provisional" || value === "Inactive" || neutralStatuses.has(value))) return "Provisional";
  return combineStatuses(list);
}

// Why a line is Inactive in this build: the condition layer's reason for the carried line (planner.lineEffects), else "".
function inactiveLineReason(line, planner) {
  const text = normalizePercentageText(String(line || "")).replace(/\s+/g, " ").trim();
  const entry = (planner?.lineEffects?.lines || []).find((item) => !item.active && item.conditionText && String(item.text || "").replace(/\s+/g, " ").trim() === text);
  return entry ? String(entry.conditionText) : "";
}

/**
 * A core talent's badge from its lines ({ status, reason }; the talent tooltip's text reading, refineCoverage on the joined lines): a line
 * Inactive in this build beside In calc lines is a clause not in force (inForceStatus; user decision 2026-11-30: Acquaintance's "Has
 * Dormant Entanglement" with no Tangle Skill beside its +25% additional Spell Damage reads In calc), its reason in the title.
 */
export function coreLinesCoverage(lines, planner = context) {
  const list = (lines || []).map((line) => String(line || "").trim()).filter(Boolean);
  const joined = refineCoverage("Not independently modeled", list.join("\n"), planner);
  if (list.length < 2 || joined !== "Partly modeled") return { status: joined, reason: "" };
  const parts = list.map((line) => ({ line, status: refineCoverage("Not independently modeled", line, planner) }));
  if (inForceStatus(parts.map((part) => part.status)) !== "In calc") return { status: joined, reason: "" };
  const inactive = parts.filter((part) => part.status === "Inactive").map((part) => { const reason = inactiveLineReason(part.line, planner); return reason ? `${part.line} (${reason})` : part.line; });
  return { status: "In calc", reason: inactive.length ? `Inactive in this build: ${inactive.join("; ")}` : "" };
}

// The resolver's entry for one line against the planner's condition state (a copy: resolving never changes the planner).
function resolveOnTheSpot(text, planner) {
  const state = planner?.lineEffects?.state;
  if (!state) return null;
  // A line of the Main Skill's casts the build does not carry is judged against this build's Main Skill (the state holds it only on a build with one).
  const main = !state.mainSkillDamage && MAIN_SKILL_CAST_LINE.test(String(text)) ? planner.mainSkill : null;
  const judged = main ? { ...state, mainSkillDamage: mainSkillDamage({ main, types: planner.hitRateFacts?.bySetup?.get?.(main.setupKey)?.scopeTypes ?? null, source: (planner.damageSources || []).find((source) => source.setupKey === main.setupKey), tags: skillTagsWithSupportChanges(main.tags || [], main) }) } : { ...state };
  const result = resolveLineEffects([{ text, source: "coverage", origin: "talent", multiplier: 1 }], judged);
  return result.lines.find((entry) => entry.text === normalizePercentageText(String(text)).replace(/\s+/g, " ").trim()) || null;
}

/** A hero trait line's status from its hero's module (src/hero-trait-modules.js), or null when no module reads it. */
export function heroModuleLineStatus(heroId, text, planner = context) {
  const module = heroModuleFor(heroId, normalizePercentageText(String(text)).replace(/\s+/g, " ").trim());
  if (!module) return null;
  if (module.status === "Not modeled" || !planner?.lineEffects?.state) return module.status === "Not modeled" ? "Not modeled" : "Partly modeled";
  const result = resolveHeroModules([{ text, source: "coverage", origin: "trait", multiplier: 1 }], { ...planner.lineEffects.state, heroId });
  const entry = result.entries[0];
  if (!entry) return "Not modeled";
  if (!entry.active || entry.status !== "In calc") return entry.status;
  // A module's untyped "+X% additional damage taken" body is an enemy debuff (src/build-mechanics.js reads hero-module debuffs
  // into the DoT and beam layers; the skill-hit and Minion engines read derived taken lines), not the character's own
  // defence that the plain clause reader assumes (Selena traits batch 2026-10-13: Crimson Tide, Purgatory).
  const statuses = entry.bodies.map((body) => body.derivedText).filter(Boolean).map((body) => /^\+[\d.]+% additional damage taken$/i.test(body) ? "In calc" : clauseStatus(body, planner));
  return !statuses.length || statuses.includes("In calc") ? "In calc" : statuses.find(Boolean) || "Inactive";
}

// A granted support's clauses on the main skill: the support resolver's summary; a support none of whose clauses any rule
// reads (Raging Slash's Steep Strike chance) is Not modeled, not "No DPS effect" (residual batch P10).
function passiveGrantStatus(planner, name, level = null, namedRows = false) {
  // Headless Crown's "first / last N" slots reach only the setups in those rows, which carry the grant (src/planner.js rowFits).
  const auras = (planner?.activation?.setups || []).filter((setup) => setupBoardTab(setup) === "auras" && setup.enabled !== false && planner.activation.activeNames?.has(setup.name) && (!namedRows || (setup.supports || []).some((support) => support.name === name)));
  if (!auras.length) return "Inactive";
  // Precise: Concentrated's Aura Effect holds at 2 or fewer Auras (src/aura-effects.js; chunk 16).
  if (name === "Precise: Concentrated" && (planner?.activation?.setups || []).filter((setup) => setupBoardTab(setup) === "auras" && setup.enabled !== false && planner.activation.activeNames?.has(setup.name)).length > 2) return "Inactive";
  const statuses = auras.map((setup) => level == null ? grantedSupportStatus(setup.supportEffects, name) : grantedSupportStatus(resolveSupportEffects({ ...setup, supports: [{ name, level, effectiveLevel: level, enabled: true }] }, { engine: setup.supportEffects?.engine ?? null }), name));
  return statuses.includes("In calc") ? "In calc" : statuses[0];
}
function grantedSupportStatus(effects, name) {
  const summary = supportClauseSummary(effects, name);
  if (summary) return summary.status;
  const own = (effects?.clauses || []).filter((clause) => clause.support === name);
  if (own.some((clause) => clause.status === "In calc" || clause.status === "Provisional")) return "In calc";
  return own.some((clause) => clause.status === "Not modeled") || !own.length ? "Not modeled" : "No DPS effect";
}

// ---- Uncarried previews of carried-only readers (residual batch P8) --------------------------------------------------
// src/planner.js and src/build-mechanics.js note item triggers, item-granted supports and channel-stack lines only for lines
// the build carries (mechanics.recognized, checked first in clauseStatus). A line shown in a crafting or legendary preview
// (or the census) is judged here by the same readers against this build, so it reads what it would read once equipped.
const SINGLE_RING_GRANT = /^If only 1 Ring is equipped, the Main Skill is supported by (?:a )?Lv\. (\d+) ([\w' :()-]+?)\.?$/i;
const MAIN_SKILL_GRANT = /^(?:The )?Main Skill is supported by (?:a )?Lv\. (\d+) ([\w' :()-]+?)\.?$/i;
/** A line that grants a support ("Main Skill is supported by Lv. N X", the Passive Skill slots' and the tagged skills' forms). */
export const isSupportGrantLine = (text) => [MAIN_SKILL_GRANT, SINGLE_RING_GRANT, PASSIVE_GRANT, PASSIVE_ROWS_GRANT, TAG_GRANT].some((pattern) => pattern.test(String(text ?? "").replace(/\s+/g, " ").trim()));
// The game's stone filter keeps the support off the Main Skill (src/support-compatibility.js): no clause of the grant can be in force, so a reading
// the skill's engine lacks is no gap (2026-12-14: Hunting Tempo on Scorching Beam read Not modeled).
function grantCannotSupport(main, name) {
  const support = refdataSupportCatalogSs13.find((entry) => entry.name === name), skill = refdataSkillCatalogSs13.find((entry) => entry.name === main?.name);
  return Boolean(support && skill && installedSupportRejected(support, skill, main.supports || []));
}
// An uncarried Main Skill grant's clauses as they would resolve at its own level on this build's Main Skill.
function previewGrantEffects(planner, main, name, level) {
  const profile = (planner.damageSources || []).find((source) => source.setupKey === main.setupKey)?.profile || null;
  // Cataclysm on a hit skill reads the ailments the planner found it inflicting (src/cataclysm-hit-ailments.js).
  const hitAilment = name === "Cataclysm" && Array.isArray(planner.cataclysmAilments) ? planner.cataclysmAilments.find((item) => item.setupKey === main.setupKey)?.ailments || [] : null;
  const hitDot = Boolean(profile && profile.engine === "skill-hit" && skillHitDotComponents(profile).length);
  return resolveSupportEffects({ ...main, supports: [{ name, level, effectiveLevel: level, enabled: true }] }, { profile, engine: main.supportEffects?.engine ?? profile?.engine, hitAilment, hitDot });
}

/**
 * What of a Main Skill support grant is not in force, for its badge's title (one clause per entry, each with its status and reason): a support
 * that reads In calc may hold clauses with no dummy effect (a Penetration, Knockback), and a joined affix a whole grant that is Inactive
 * (Hunting Tempo while standing still). "" where nothing is left out.
 */
export function supportGrantNeutralReason(text, planner = context) {
  const main = planner?.mainSkill && planner.activation?.setups?.find((setup) => setup.name === planner.mainSkill.name);
  if (!main) return "";
  const parts = [];
  for (const line of String(text ?? "").split(/\r?\n/).map((part) => part.trim()).filter(Boolean)) {
    const grant = line.match(MAIN_SKILL_GRANT) || line.match(SINGLE_RING_GRANT);
    if (!grant) continue;
    const name = grant[2].trim();
    const carried = (main.supportEffects?.clauses || []).filter((clause) => clause.support === name);
    const clauses = carried.length ? carried : refdataSupportCatalogSs13.some((entry) => entry.name === name) ? (previewGrantEffects(planner, main, name, Number(grant[1]))?.clauses || []).filter((clause) => clause.support === name) : [];
    const left = clauses.filter((clause) => clause.status === "Inactive" || neutralStatuses.has(clause.status));
    if (clauses.length && clauses.every((clause) => clause.status === "Not modeled" || left.includes(clause)) && grantCannotSupport(main, name)) { parts.push(`${name}: Inactive (cannot support ${main.name} in game: ${supportRuleText(refdataSupportCatalogSs13.find((entry) => entry.name === name))})`); continue; }
    for (const clause of left) parts.push(`${name}, "${clause.text}": ${clause.status}${clause.reason ? ` (${clause.reason})` : ""}`);
    for (const clause of clauses) if (clause.knockback && clause.status === "In calc") parts.push(`${name}, +${clause.knockback}% Knockback Chance: No DPS effect`);
  }
  return parts.length ? `Not in force on the dummy: ${parts.join("; ")}` : "";
}
function uncarriedPreviewStatus(text, planner) {
  if (!planner?.activation) return null;
  const trigger = parseItemTrigger(text);
  if (trigger) {
    if (trigger.notOnDummy) return "Not on dummy";
    if (trigger.unmodeled) return "Not modeled";
    const skill = refdataSkillCatalogSs13.find((entry) => entry.name === trigger.name);
    const profile = skill ? inferDamageProfile({ ...skill, name: trigger.name, role: "item-trigger", baseLevel: trigger.level, effectiveLevel: trigger.level, supports: [] }) : null;
    // A Defensive-tagged skill (Stoneskin, Reform) deals no damage (src/planner.js item triggers; gear affix audit 2026-10-22).
    if ((!profile || profile.engine !== "skill-hit") && (skill?.tags || []).includes("Defensive")) return "No DPS effect";
    if (!profile || profile.engine !== "skill-hit") return "Not modeled";
    const state = planner.lineEffects?.state || {};
    const event = itemTriggerEvent(trigger, { mobilityUsesPerSecond: state.mobilitySkillNames?.length ? 1 : 0, moving: planner.conditions?.moving, anyHit: plannerEngines(planner)?.anyHit, enemyAilments: state.enemyAilments || [], paralysis: planner.lineEffects?.combat?.debuffs?.paralysis });
    if (!event.active) return "Inactive";
    // A weapon attack fires only with a weapon that deals its damage (src/planner.js marks such triggers Inactive).
    if (profile.weaponScaling && !planner.weaponAttack?.mainHand?.weapon) return "Inactive";
    return "In calc";
  }
  const passiveGrant = text.match(PASSIVE_GRANT);
  if (passiveGrant) {
    const name = passiveGrant[2].trim().replace(/^Precise: (?=Restrain$)/, "Precise ");
    return refdataSupportCatalogSs13.some((entry) => entry.name === name) ? passiveGrantStatus(planner, name, Number(passiveGrant[1])) : "Not modeled";
  }
  const ring = text.match(SINGLE_RING_GRANT);
  const grant = ring || text.match(MAIN_SKILL_GRANT);
  if (grant) {
    if (ring) {
      const disabled = new Set(planner.state?.disabledEquipmentSlots || []);
      const rings = (planner.equipment?.candidateItems || []).filter((item) => ["leftRing", "rightRing"].includes(item.slot) && !disabled.has(item.slot)).length;
      if (rings !== 1) return "Inactive";
    }
    const name = grant[2].trim();
    if (!refdataSupportCatalogSs13.some((entry) => entry.name === name)) return "Not modeled";
    const main = planner.mainSkill && planner.activation.setups?.find((setup) => setup.name === planner.mainSkill.name);
    if (!main || !planner.activation.activeNames?.has(main.name)) return "Inactive";
    // Cataclysm on Scorching Beam keeps its Ignite-ledger path (src/planner.js); other grants join the main skill's supports.
    if (name === "Cataclysm" && main.name === "Scorching Beam") return "In calc";
    const effects = previewGrantEffects(planner, main, name, Number(grant[1]));
    const own = (effects?.clauses || []).filter((clause) => clause.support === name);
    if (name === "Cataclysm" && own.length && own.every((clause) => clause.status === "Inactive")) return "Inactive";
    const status = grantedSupportStatus(effects, name);
    return status === "Not modeled" && grantCannotSupport(main, name) ? "Inactive" : status;
  }
  // Max / Min Channeled Stacks (src/build-mechanics.js): the main skill's channel when it channels.
  if (/^\+\d+ (?:to )?Max Channeled Stacks?$|^Min Channeled Stacks \+\d+$/i.test(text)) {
    if (!plannerEngines(planner)?.channeled) return "Inactive";
    // A higher Max with the channel held full and no per-stack line: no change (the carried note path says the same).
    const perStack = (planner.mechanics?.channel?.perStackSupercharge || 0) > 0 || (planner.modifierTexts || []).some((line) => /for every \+1 additional Max Channeled Stack|per channeled stack|every channeled stack|excess stacks? of Min Channeled Stacks/i.test(String(line.text)));
    return /^\+\d+ (?:to )?Max/i.test(text) && !perStack && plannerEngines(planner)?.beam ? "No DPS effect" : "In calc";
  }
  // Precise: Acuteness / Corrosion Focus Buffs (src/build-mechanics.js): base ailment, chance and typed additional damage reach
  // every modeled hit (the ailment needs a hit to apply).
  if (/^(?:Gains Lv\. \d+ Precise: (?:Acuteness|Corrosion) Focus Buff|Has Lv\. \d+ Precise: (?:Acuteness|Corrosion) Focus)$/i.test(text)) return plannerEngines(planner)?.anyHit ? "In calc" : "Inactive";
  // Ring-slot channel lines (src/build-mechanics.js): judged as if equipped in that ring.
  if (/^\+\d+ (?:Max|minimum|Min) Channeled Stacks when equipped in the (?:left|right) Ring slot$/i.test(text)) return plannerEngines(planner)?.beam ? "In calc" : "Inactive";
  // "+X% additional Channeled Skill Damage for every N excess stack of Min Channeled Stacks": needs start stacks above Max.
  if (/additional Channeled Skill Damage for every \d+ excess stacks? of Min Channeled Stacks$/i.test(text)) return plannerEngines(planner)?.beam && planner.mechanics?.channel?.excessStacks > 0 ? "In calc" : "Inactive";
  // Its threshold wording (game recipe 14701605; condition-unread batch 3): needs that many excess stacks.
  { const threshold = text.match(/additional Channeled Skill Damage when there are at least (\d+) excess stack\(s\) of Min Channeled Stacks$/i); if (threshold) return plannerEngines(planner)?.beam && (planner.mechanics?.channel?.excessStacks || 0) >= Number(threshold[1]) ? "In calc" : "Inactive"; }
  return null;
}

// The Recall bonus a Youga Jumps / Penetration line feeds (see the call above): null where the line is not one of the Core skill's sources.
function yougaRecallLineStatus(text, planner) {
  const y = planner?.yougaUltimateOne, projectile = y?.projectile;
  if (!y?.active || !y.core?.applied || !projectile?.canRecall || !y.recallHits || !y.traitSkills?.vault?.active) return null;
  const line = String(text).replace(/\s+/g, " ").trim();
  const jumps = line.match(/^\+(\d+) Jumps?$/i), penetration = line.match(/^\+(\d+) (?:Horizontal )?Projectile Penetration\(s\)$/i);
  const pool = jumps ? projectile.jumps : penetration ? projectile.penetration : null;
  const rule = jumps ? y.lines?.huntRecall : penetration ? y.lines?.huntPenetration : null;
  if (!pool || !rule?.match || !(pool.sources || []).some((source) => String(source.text).trim() === line)) return null;
  const per = Number(rule.match[1]), every = Number(rule.match[2]) || 1, cap = Number(rule.match[3]);
  const bonus = (total) => Math.min(cap, Math.floor(total / every + 1e-9) * per);
  if (bonus(pool.total) > bonus(pool.total - Number((jumps || penetration)[1]))) return "In calc";
  // Selves of All Realms' Alternate Spacetime lines that read the skill's Jumps (src/youga-ultimate-one.js: "+X% per +1 Jump") take every Jump.
  if (jumps && (y.alternate?.lines || []).some((item) => /per \+1 Jump/i.test(String(item.working || "")))) return null;
  return "No DPS effect";
}

// Whether anything on the board reads the plain increased Attack Speed (B12 above).
function plainAttackSpeedReader(planner) {
  const hits = (planner.skillHits || []).filter((hit) => hit.modeled);
  if (hits.some((hit) => hit.rate?.speedType === "attack-speed" || hit.profile?.sentry || hit.rate?.spellBurst?.chargeSpeed?.attackSpeedShare?.length)) return true;
  if (planner.weaponAttack?.mainHand?.weapon && hits.some((hit) => (hit.tags || hit.profile?.tags || []).includes("Attack"))) return true;
  const state = planner.lineEffects?.state || {};
  return Boolean(state.erikaVendetta || state.rehan);
}
