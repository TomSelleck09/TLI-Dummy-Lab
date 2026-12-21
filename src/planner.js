import { resolveRegain, selfDrainSources } from "./regain-model.js";
import { allSkillEffectsSs13 } from "./data/skills/all-skill-effects-ss13.generated.js";
import { supportProgressionSs13 } from "./data/skills/support-progression-ss13.generated.js";
import { maxSpellBurstTotal } from "./max-spell-burst.js";
import { isBlurPenetrationLine } from "./penetration-quantity.js";
import { SPELL_BURST_USE_GAIN } from "./spell-burst-refill.js";
import { demolisherChargeGains, demolisherUseGainLines } from "./demolisher-charge-gains.js";
import { prophecyOfRevelationInLines } from "./prophecy-of-revelation.js";
import { calculateFiresAllure } from "./fires-allure.js";
import { requestedCombatConditions, withRemovedCombatDefaults } from "./combat-condition-mode.js";
import { calculateBlurEffects, blurLossRemoverLines, markPerRating } from "./blur-effects.js";
import { areaLayerRecordShare } from "./area-dot-layers.js";
import { EHP_DEFAULTS, storedCharacterLevel, resourcePool, baseMana, baseLife, baseEvasion, evadeChance, perAttributePoolLines, energyShieldPoolExtra, energyShieldPoolAt } from "./effective-hp.js";
import { resourceConsumption, resourceUseFacts, RESOURCE_CONSUMED_LINE, attackLifeConsumeLines, skillUseLifeConsumeLines, currentLifeConsumeStreams, castsConsumeCurrentLife } from "./resource-consumption.js";
import { settleLifeBalance, lifeBalanceBuffs, lifeBalanceRegainFromBuild, lifeLossStreams, notFullRegenerationPercent } from "./life-balance.js";
import { resolvePactLimits } from "./pact-limits.js";
import { calculateLowResourceDefenses } from "./low-resource-model.js";
import { collectResistanceSources, resistancesAt, combatResistancesAt, settleArmorGates } from "./resistance-model.js";
import { armorGateClause, armorGatedPercent } from "./armor-gates.js";
import { calculateCurseLimit, isCurseSkill, CURSE_TOGGLES, curseBarOrder, curseSlotSummary } from "./curse-limit.js";
import { mobilityCooldownLines } from "./mobility-cooldown.js";
import { curseAilmentChances, curseEffects, CURSE_AILMENT_CHANCE } from "./curse-model.js";
import { calculateBlessings, blessingBaseEffects } from "./blessing-model.js";
import { BASE_BLESSING_SECONDS, blessingDurationSeconds, chanceRefreshStats } from "./blessing-layers.js";
// Each Blessing's duration (which every gain renews for all its stacks, src/blessing-layers.js) from the build's "+X% [<Blessing>] Blessing Duration" lines.
const blessingDurations = (modifierTexts) => Object.fromEntries(["Tenacity", "Focus", "Agility"].map((name) => [name, blessingDurationSeconds(modifierTexts, name)]));
import { TRUE_FLAME_IMMOLATION, TFI_CONSUMED_BLESSINGS, trueFlameBlessingCycle } from "./true-flame-blessing-cycle.js";
import { skillGameTagsSs13 } from "./data/skills/support-eligibility-ss13.generated.js";
import { blessingRecoverySources } from "./blessing-gear-effects.js";
import { calculateAim } from "./aim-model.js";
import { trueDamageSettleScale } from "./true-damage.js";
import { damageToLifeTerm } from "./damage-to-life.js";
import { guardBarrierSources, barrierGainRate, barrierShieldValue, barrierBurstCastRate, selfDamageIntervalSeconds, BARRIER_REFRESH_LINE } from "./barrier-sources.js";
import { aegisOfFireAssumption, aegisOfFireState } from "./aegis-of-fire.js";
import { combatBlockAt } from "./block-model.js";
import { auraArmorExtra, combatArmor, combatArmorReadsLine } from "./combat-armor.js";
import { heldWeaponBuffLines } from "./held-weapon-buffs.js";
import { collectBlockSources, blockAt } from "./block-model.js";
import { collectBlurSources, BLUR_TARGET_TRIGGER } from "./blur-sources.js";
import { agilityRecordNeeds, blessingGainEvents, resolveConsumption, blurHeldShare, blurGainRate, BANQUET } from "./consumption-procs.js";
import { blessingGainRecord } from "./blessing-gain-records.js";
import { REPENTANCE_PATTERNS, resolveRepentance } from "./repentance.js";
import { calculateCoreTalents } from "./core-talent-model.js";
import { calculateHeroMemories } from "./hero-memory-model.js";
import { artificialMoonGate } from "./hero-memory-rules.js";
import { prismTalentStatSources } from "./prism-talent-sources.js";
import { collectModifierTexts } from "./modifier-texts.js";
import { followerModifierTexts, followerSelection, followerChargingArmor, followerRecoveryBuffs, settleFollowerRecoveryBadges, followerHastyHowl, settleHastyHowlBadge, followerBlessingLines, settleFollowerBuffs, settleFollowerReaps, settleReapingAgonyBadges, followerBlurSources, followerReapSources, followerDamageSources, followerWindowDps, enemyArmourWithFollower, ILL_WILL, illWillResistance, illWillTimedParts } from "./follower-model.js";
import { plannerEngines } from "./line-coverage.js";
import { ailmentBaseSettle, calculateAilment, collectAilmentTypedSources, combineAilmentChance, hasAilmentBase } from "./ailment-model.js";
import { collectAilmentApplierCandidates, ailmentAppliersFor, igniteGlobalChanceSources, igniteNotIgnitedChanceSources, applierAttempts, othersIgniteHolds } from "./ailment-applications.js";
import { buildAilmentSharedLayers } from "./ailment-shared.js";
import { ailmentInputs, planAilmentRecipe, planTraumaRecipe, rewriteTraumaShared, traumaAilmentInputs, traumaPathMode, traumaPlanSummary, traumaReapingModifiers } from "./recipe-trauma-layers.js";
import { dotPathMode, dotPlanSummary, planReapingRecipe, planSkillDotRecipe, planWiltRecipe, reapPathMode, recipeReapingModifiers, recipeSharedOptions, wiltPathMode } from "./recipe-dot-layers.js";
import { applyIgnitePatch, computeIgnitePatch, ignitePatchSummary, ignitePathMode, planIgniteRecipe } from "./recipe-ignite-layers.js";
import { calculateMultiSourceReaping, collectAllReapingSources, collectReapingModifiers } from "./reaping-model.js";
import { collectReapCastLines, ownReapsPerSecond, reapCastReport, reapCastSource } from "./reap-triggered-casts.js";
import { approachingNightfall, nightfallSteadyCycle } from "./approaching-nightfall.js";
import { addLateDamageTakenLine, addLateMechanicsLine, collectBuildMechanics, collectFocusBuffs } from "./build-mechanics.js";
// A separate import: scripts/plumbing-hook.mjs anchors on the line above exactly.
import { addIgnitedBeamHitPenetration, addLateInfiltrationShare, addLateTypedTakenLine, ignitedFirePenetrationOtherLines } from "./build-mechanics.js";
import { resolveSingWithTheTide } from "./selena-tide.js";
import { auraGainedEffects, auraCastSpeedLines, auraGainedEffectLines, auraAttackSpeedLines } from "./aura-gained-effects.js";
import { windStalkerState, resolveWindStalker, windStalkerMoonMark } from "./erika-wind-stalker.js";
import { terraSupportEffects, TERRA_LIFE_SECONDS } from "./terra-supports.js";
import { YOUGA_ULTIMATE_ONE, GOVERNANCE, blockNonMainTangles, yougaTangleQuantityLines, yougaUltimateOneState, yougaPreEffects, resolveYougaUltimateOne, yougaPlainState, projectileMechanics } from "./youga-ultimate-one.js";
import { resolveHeroModules, resolveIllusionState } from "./hero-trait-modules.js";
import { settleIllusionStream } from "./youga-spacetime.js";
import { passiveSupportLines } from "./passive-support-lines.js";
import { GASH, GASH_GAIN_TEXT, gashDamageLine, gashCastPattern, castPatternSchedule, resolveDanceOfTheDeep, danceBlocksSetup, withTerraCharges, terraChargeLine, terraChargesConsumed, terraChargesAtInterval, resolveTerraCharges, setupTerraChargeLines, resolveActivationMediumTerra, activationMediumTerraInterval, resolveCycleResist, windRhythmTerraTrigger, buildCooldownRecoveryLines } from "./selena-dance.js";
import { calculateSupportCandidate, modeledSupportNames } from "./support-model.js";
import { collectNormalizedGearModifiers, calculateConfiguredCombatDamage, calculateTalentSlateCandidate, calculatePactCandidate, calculateEquipmentCandidate, calculateAuraLedger, calculateAvailableEnergy, allocateSkillEnergy, energyCostForSupportPositions, skillLevelDamageMultiplier, effectiveGearModifierTexts, applyEquipmentOverrides } from "./engine.js";
import { normalizePlannerState } from "./planner-state.js";
import { resolveTalentCandidate, resolveSlateCandidate } from "./candidate-sources.js";
import { grantedCoreNames, resolveCoreCopies, withoutInactiveSlateCores, withExpandedBareSlateCores } from "./granted-core-lines.js";
import { selenaScorchingBeamTalentSetupSs13 as talents } from "./data/talents/selena-scorching-beam-ss13.js";
import { allProfessionTalentCatalogueSs13 as catalogue } from "./data/talents/all-profession-trees-ss13.generated.js";
import { selenaScorchingBeamGearSs13 as gear } from "./data/gear/selena-scorching-beam-ss13.js";
import { selenaScorchingBeamPactsSs13 as pacts } from "./data/pacts/selena-scorching-beam-ss13.js";
import { selenaScorchingBeamSlatesSs13 as slates } from "./data/slates/selena-scorching-beam-ss13.js";
import { supportValidationBaseline } from "./data/stats/support-validation-2026-09-08.js";
import { selenaCompleteSkillLoadoutSs13 as skills } from "./data/skills/selena-complete-skill-loadout-ss13.js";
import { skillEnergyProfile } from "./skill-energy.js";
import { auraScalingSs13 } from "./data/skills/aura-scaling-ss13.js";
import { auraAllyMinionLines, auraDamageModifierTexts } from "./aura-damage.js";
import { collectSkillDamageSources, inferDamageProfile } from "./skill-damage-profiles.js";
import { MINION_PROFILES } from "./minion-profiles.js";
import { moduleElementalProtocol, resolveModuleProtocols, savedModuleAffixes } from "./module-protocols.js";
import { calculateSkillDot, skillDotAfflictionPerSecond } from "./skill-dot-model.js";
import { permafrostTerraState, permafrostTrigger, permafrostTerraSetup, permafrostTerraProfile, permafrostTerraChargeLine, PERMAFROST_TERRA_LEVEL } from "./permafrost-terra.js";
import { cataclysmHitAilments, cataclysmEffectPercent } from "./cataclysm-hit-ailments.js";
import { afflictionFireHitState, afflictionFireHitLines } from "./affliction-fire-hits.js";
import { AFFLICTION_DAMAGE_PER_POINT } from "./game-attribute-defaults.js";
import { auraTagLines, calculateSkillHit, landingsPerUse, supportLayers, INSATIABLE_GREED_LINE, MOVEMENT_ATTACK_SPEED_SKILLS, MOBILITY_MOVEMENT_SHARE_LINE } from "./skill-hit-model.js";
import { skillHitDotComponents, skillHitTiming } from "./skill-hit-profiles.js";
import { DOT_TICKS_PER_SECOND, lineTriggerRows, rowTagsFit } from "./trigger-rows.js";
import { regainBlessingSpends, supportRecipeCrowdControl } from "./crowd-control-recipes.js";
import { resolveSupportEffects, SCORCHING_BEAM_DEDICATED_SUPPORTS, allElementalState } from "./support-effects.js";
import { calculateMinion, groupMinionSources, classifyMinionLine, minionCountOut, minionSkillCarries } from "./minion-damage-model.js";
import { comboPointState } from "./combo-points.js";
import { namedAuraSealedManaCompensation } from "./aura-effects.js";
import { commanderGambitState, applySpiritMagiLimit, darkGateState, bondState, summonCastSpeed, commandState, COMMAND_FAMILIES, isomorphicArmsState, comradeshipState } from "./minion-cores.js";
import { overlyModifiedState, overlyModifiedLine } from "./sentry-cores.js";
import { heroTraitStatLines, heroTraitLevelBonus, characterStatTotals, conditionalMovementSpeedSources, movementSpeedFromSources, heldConditionalPoolExtra } from "./character-stats.js";
import { playerMoveSpeed, DISTANT_TEN_METERS, DISTANT_STANDING_METERS } from "./dummy-target.js";
import { resolveHeartOfTheStorm, isStormSkill, STORM_BUFF } from "./heart-of-the-storm.js";
import { returnPathHit, projectileRangePercent } from "./returning-projectiles.js";
import { standingMetersOf } from "./dummy-target.js";
import { energyShieldGate, pageSealedManaCompensation } from "./sealed-mana-compensation.js";
import { resolveLineEffects, resettleLineEffects } from "./line-effects.js";
import { staticHeldStatLines, STATIC_HELD_KEYS } from "./static-held-stats.js";
import { conditionalAuraEffect } from "./conditional-aura-effect.js";
import { atFullLife, atFullMana, LOW_LIFE_BELOW_PERCENT, FULL_MANA_AT_LEAST_PERCENT, splitCondition } from "./line-conditions.js";
import { luckyCritChance, mirroredShadeTerraChargeLines, crowdControlChanceRatesNeeded, CROWD_CONTROL_COUNTER_TEXT, ownerFrostbiteField, damageTypeGroups, infiltrationEffectPercent } from "./combat-states.js";
import { minionFrostbiteNeeded, resolveMinionFrostbite } from "./minion-frostbite.js";
import { buildWideAilmentBlock } from "./ailment-blocks.js";
import { minionAilmentRatesNeeded, resolveMinionAilmentTypes } from "./minion-ailment-types.js";
import { luckyChanceOverStates } from "./crit-time-states.js";
import { CHANCE_TO_DAMAGE } from "./ailment-model.js";
import { calculateWeaponAttack, classifyWeaponAttackLine, weaponLocalLineKind, twoHandedOffHandBlock } from "./weapon-damage-model.js";
import { calculateVendettaTriggers, hitCritChances } from "./vendetta-model.js";
import { felineFigureState, vendettaStingState, VENDETTAS_STING } from "./erika-traits.js";
import { motoIrisState, minionHeroTraits, mergingStreamOrigins, TROOP_FAMILIES } from "./moto-iris-traits.js";
import { theaBlessingInputs, theaState, INSIDE_REALM_CONDITION } from "./thea-traits.js";
import { GODS_BOON, GODS_BOON_SETUP_KEY, godsBoonProfile } from "./thea-gods-boon.js";
import { sageState } from "./sage-traits.js";
import { carinoState, heatAilmentScale, CARINO_HEROES, RETURNING_SWITCH, SPECIAL_AMMO_LEVEL } from "./carino-traits.js";
import { rehanState, withRehanHits, rehanPhaseLines, burstProfile, burstAdditionalLines, burstAilmentScale, BURST_SETUP_KEY } from "./rehan-traits.js";
import { COLD_PULSE, COLD_PULSE_SETUP_KEY, coldPulseProfile, fusionEnergyPerUseIds } from "./gemma-traits.js";
import { rosaState, mercuryBaptismSource, ROSA_PATTERNS, cleanRosa, CHARIOT, chariotDesperation, chariotDomainRecastSeconds } from "./rosa-traits.js";
import { HERO_TRAIT_SUPPORT_SLOTS, heroTraitSlotSkill, settleTraitSlotEntries, traitSlotSupportRead } from "./hero-trait-slot-supports.js";
import { bingState, bombsReplaceMain, heldDefensiveBuffs, BLAST_NOVA as BING_BLAST_NOVA } from "./bing-traits.js";
import { crimsonShadeState, redShoesState, BARD_SONG_SWITCH } from "./selena-leftover-traits.js";
const B6_MODULE_KEYS = new Set(["overload", "chargeCalling", "irisGrowing", "irisVigilant"]);
import { selenaScorchingBeamObservedSnapshots as snapshots } from "./data/stats/selena-scorching-beam-observed-snapshots.js";
import { selenaScorchingBeamCombatValidation as combat } from "./data/stats/selena-scorching-beam-combat-validation.js";
import { compileScorchingBeamIgniteSources } from "./theoretical-sources.js";
import { maxAfflictionUptime } from "./max-affliction-resistance.js";
import { defaultConfigurableSupportConfig, specialSupportStarBonusFor, progressionSupportTierData, progressionSupportText, normalizeProgressionSupportConfig, isActivationMedium } from "./data/skills/special-support-tiers-ss13.js";
import { refdataSkillCatalogSs13, refdataSupportCatalogSs13 } from "./data/catalogs/refdata-ss13.js";
import { installedSupportRejected, supportRuleText, setupEventTagIds, skillTagsWithSupportChanges, supportAddedTagNames, supportRemovedTagNames } from "./support-compatibility.js";
import { isDerivedLevelLine, skillLevelAt, registerSkillLevelCandidates, stoneCarriesMinionTag, stoneTagIdsFor } from "./skill-level-bonuses.js";
import { supportEffectsAtLevel } from "./skill-effect-progression.js";
// Saved base levels stay within the selector's 1–40 range; "+N level" sources are added on top.
import { clampBaseLevel } from "./skill-level-input.js";
import { scorchingBeamHitModifiers } from "./scorching-beam-hit.js";
import { findScorchingBeamSetup, scorchingBeamBaseHits, scorchingBeamSustainedHits } from "./scorching-beam-base-hit.js";
import { beamExplosionCadence } from "./scorching-beam-explosions.js";
import { scorchingBeamCastRate } from "./scorching-beam-cast-rate.js";
import { markCastSpeedSource } from "./cast-speed-producers.js";
import { activationMediumDotTrigger } from "./trigger-interval.js";
import { skillTimingSs13 } from "./data/skills/skill-timing-ss13.generated.js";
import { standStillBreak, breakingPresses, breakWindowSeconds, breakShares, breakMix } from "./standing-still-break.js";
import { meanSustained, rememberTurnPlanners, supportRotation, turnFactor, turnGrants, turnParts, turnText } from "./rotating-supports.js";
import { configFields } from "./config-chips.js";
import { blessingUseWindow, pressRotation, collectPressInputs, mobilityNeeds, mobilityWindowSplit, mobilityWindowMovesDamage, mobilityPressInterval, setupTrigger, useTrigger, PRESS_SWITCH, resolveSkillUse, skillUseText, withHeldUseTime, heldPressInterval } from "./press-schedule.js";
import { idleBuffReason } from "./skill-coverage.js";
import { scorchingBeamCritical, critLineReading, CRIT_NO_EXTRA_DAMAGE_LINE } from "./scorching-beam-critical.js";
import { critRecipeAdjuster, scopedAttackSpeedAdjuster, speedRecipeAdjuster } from "./recipe-hit-aggregates.js";
import { hitPoolMode, poolConversionMode } from "./attribute-pool-hit.js";
import { buildAttributePool } from "./attribute-pool-build.js";
import { createLineIntake, intakeMode, reportStepShadow, noteStepFinding, noteSwitch, statPoolMode } from "./line-intake.js";
import { createStatPool, maxSpellBurstAt, statAt, sheetAt, perAttributePoolAt, layeredStatAt, SEALED_MANA_COMPENSATION_LAYERS, sealedManaCompensationSum, commandAt, minionMaxLifeAt } from "./stat-pool.js";
import { speedPoolMode, speedListHandle, scopedSpeedAt, chargePoolAt, castRateHandle, spellCritHandle, hitLevelHandle, observeCastRate, observeWeapon, observeSpellCrit, observeHit, observeVendetta, observeVendettaCrit, observeChargePool } from "./speed-pool.js";
import { SKILL_TAG_IDS } from "./recipe-hit-layers.js";
import { scorchingBeamAddedDamage, beamAddedTypedParts, beamFlatAdded } from "./scorching-beam-added-damage.js";
import { trinityState } from "./trinity.js";
import { combineBeamAndIgnite, estimateBardBeamDelivery, estimateFiveSecondOpening, estimateNeutralBeamDelivery, simulateFiveSecondVariation, sustainedBeamDps } from "./scorching-beam-delivery.js";
import { calibratedBeamTargetFactors, fireHitMitigation, level85DummyDefenses } from "./target-hit-mitigation.js";
import { ignitedFireResistance } from "./ignited-fire-resistance.js";
import { calculateDummyRecount } from "./dummy-recount.js";
import { collectDummyRecountInputs } from "./dummy-recount-inputs.js";
import { demolisherChargeOnLoop, driveWithTickEngine, withFullDummyRecount } from "./tick-recount.js";
import { skillUptime as skillUptimeOf } from "./skill-uptime.js";
import { deriveAfflictionRating } from "./affliction-rating.js";
import { speedScaledTimerFrames, TICKS_PER_SECOND } from "./tick-frames.js";
import { followerAfflictionRate } from "./follower-catalyst.js";
import { initialAfflictionLine, resolveInitialAffliction } from "./initial-affliction.js";
import { curseTakenEffect, curseTakenLine } from "./curse-effects.js";
import { grantedMainSkillSupports, grantedPreciseAuras, mainAttributeBonusRemoved, rotatingBuffRow } from "./gear-unique-modules.js";
import { parseItemTrigger, itemTriggerEvent, triggeredSkillLevel, triggeredLevelLabel, isFixedLevelTriggerLine, itemTriggerChecksCooldown } from "./item-triggered-skills.js";
import { doubleDamageForSkill } from "./double-damage.js";
import { radicalEvolutionAuraEffects, originEffectFactor, originGrants, resolveOrigins, summonOriginEffect } from "./origin-of-spirit-magus.js";
// Census batch 6 (Minion, Spirit Magus, module and Sentry mechanics): src/minion-sentry-batch6.js.
import { batch6BuildLines, batch6MinionContext, maniacalArmyCommandLines, troopHalvingSource } from "./minion-sentry-batch6.js";
import { normalizePercentageText as normalizeLineText } from "./percentage-text.js";
import { spellToAttackLines } from "./spell-to-attack.js";
import { WORLD_WITHIN_LINE, worldWithinChances } from "./world-within.js";
import { consumesCurrentLife, hitRecentlyReaders, markReaders, mobilityReaders, movedReaders, regainReaders, returningReaders } from "./best-case-readers.js";
import { resolveEmpowerEffects, EMPOWER_MODELED_SKILLS } from "./empower-effects.js";
import { resolveSkillHitDebuffs, settleSkillHitDebuffStarts } from "./skill-hit-debuffs.js";
import { EMPOWER_BUFF_SPECS, buffTiming, demolisherFeedback, demolisherMediumClause, empowerTimedParts, parseChanceTriggerPair } from "./empower-buffs.js";
import { mainSkillRetriggers, isMainRetriggerLine, HUNTERS_HAND_LINE, SHADOW_STRIKE_TRIGGER_LINE, isAttackHorizontalProjectile, isAttackMobility, steepStrikeTriggerSpec, isSteepStrikeTriggerLine } from "./main-skill-retriggers.js";
import { collectEnemyAilments, numbedChanceLines } from "./enemy-ailments.js";
import { NUMBED_LINES, gateSeconds as numbedGateSeconds, numbedDurationSeconds, numbedExtraLayers, numbedHeldStacks, numbedThresholdPercent, shadowNumbedChance, areaNumbed } from "./numbed-stacks.js";
import { BY_YOU, BY_YOU_OR_FOLLOWER, copyCombatHolds, enemyBuffSet, isAuraTaggedName, empowerOrDefensiveTaggedName, empowerTagShares, putCurses, createPlayerBuffSet, playerBuffSet, putBlessings, putAuras, putEmpowerBuffs, putArmorBuffs, putBlock, putBarrier, putBlur, putElixirBuffs, putDefensiveBuffs, putFocusBuffs, putFollowerBuffs, putTimedOwnBuffs, ownCombatHeld, ownBlurHeldShare } from "./unit-buff-set.js";
import { areaDebuffLines, EXTERMINATION_AREA_SECONDS, EXTERMINATION_RECORD } from "./area-debuffs.js";
import { DEFENSIVE_BUFF_SPLITS, resolveDefensiveBuffs, settleDefensiveDurationBadges } from "./defensive-buffs.js";
import { resolveTerrainCurses, terrainCurseSchedule, terrainUnionShare } from "./terrain-curse.js";
import { resolvePeriodicBurst } from "./periodic-burst.js";
import { resolveCritNumbedBuffs } from "./crit-numbed-buff.js";
import { resolveIllOmen, illOmenDps } from "./ill-omen.js";
import { resolveTangles, tangleLinesFor, dormantEntanglementLineEntries, tangleLineEntries, tangleHitEffects, isTangleMinionAttachLine, isTangleTroopLifeLine, tangleCastCritMain } from "./tangle-model.js";
import { minionMaxLife, isSyntheticTroopFamily } from "./minion-life.js";
import { supportDataMode, supportGameLine } from "./game-skill-data.js";
import { elixirSetupText, miraculousGainState } from "./elixir-model.js";
import { iceCageRampText } from "./ice-cage-ramp.js";
import { resolveMark, settleMark } from "./mark-effect.js";
import { settleSummonMediumBadges, settleSummonSupportBadges, summonAilmentBlocks } from "./summon-support-minion.js";
import { summonCastGains, summonMediumCasts } from "./summon-casts.js";
import { COPY_ALTERNATIVES, COPY_GROUPS, copyCondition, restCopyClauses, summonCopies } from "./summon-copies.js";
import { chunk8BuildLines, chunk8EnemyLines, weaponBaseDamage, CHUNK8_RATE_SUPPORTS } from "./support-chunk8.js";
import { pureHeartWithPresses, resolvePureHeart } from "./pure-heart.js";
import { hitTypeShares, recountTimedEffects, scheduleLevelAt, sourceFactorAt, sustainedLevel, timedWindowFactor } from "./timed-effects.js";
import { applyTraitBoardGrants, emptyRowsFilledByGrants, traitBoardGrantLines } from "./trait-board-grants.js";
import { applyItemMainSkillReplacement, itemMainSkillGrants } from "./item-main-skill-replacement.js";
import { ITEM_GRANTED_SKILLS_SS14 } from "./data/skills/item-granted-skills-ss14.js";
import { boardMainSkill, skillBoardRows } from "./skill-board-slots.js";
import { triggeringActivationMedium } from "./activation-medium-use.js";
import { applyMagusActiveSlotRule, magusTakesActiveSkillLevels, setupBoardTab } from "./magus-active-slot.js";
import { removesType } from "./damage-type-restriction.js";
import { weaponToSpellEntries } from "./towering-presence.js";
import { slateTalentLines } from "./nether-king-authority.js";
import { resolveSupportBuffs, phantomTraceBlurSources } from "./support-buff-effects.js";
import { BATCH4_RATE_SUPPORTS } from "./support-conditional-batch4.js";
import { BATCH5_RATE_SUPPORTS } from "./support-hit-count-batch5.js";
import { amEventFacts, amEventInterval, solidRiverTriggers, GENIUS_BATTLEGEAR_LINE } from "./activation-medium-events.js";
import { buildMaxChanneledStacks, maxChanneledStacksReadings, maxChanneledStacksFromReadings } from "./channeled-stack-lines.js";
import { buildGrantsSentryMultistrike } from "./sentry-multistrike.js";

// Best-case rule (user, 2026-10-09): in automatic mode, when two conditions
// cannot both hold, keep whichever gives the dummy more damage and report the
// choice. Each group lists the alternatives to the default reading.
const exclusiveConditionGroups = [
  // Two or more equipped copies of one module or Synthetic Troop summon (2026-12-14; src/summon-copies.js): a Minion has the supports and module
  // affixes of its own copy only, so the copy that deals more is shown. First in the list: every later choice reads the Minions out.
  ...Array.from({ length: COPY_GROUPS }, (_, group) => ({
    label: group ? `Summon copies (${group + 1})` : "Summon copies",
    defaultLabel: (planner) => `${planner.summonCopies[group].summon}: ${planner.summonCopies[group].labels[0]}`,
    alternatives: Array.from({ length: COPY_ALTERNATIVES }, (_, index) => index + 1).map((index) => ({
      label: `copy ${index + 1}`,
      labelOf: (planner) => `${planner.summonCopies[group].summon}: ${planner.summonCopies[group].labels[index]}`,
      overrides: { [copyCondition(group, index)]: true },
      possible: (planner) => planner.summonCopies?.[group]?.chosen === 0 && index < planner.summonCopies[group].setupKeys.length
    }))
  })),
  {
    label: "Blur",
    defaultLabel: "Blur active",
    alternatives: [{
      label: "Within 3 s after Blur ends",
      overrides: { blur: false, blurRecentlyEnded: true },
      // Not with a remover that ends Blur while it is held (Valerie's refresh, Stab In The Back; user decision 2026-12-07): both then hold
      // together (src/blur-effects.js afterEndHeld), so there is nothing to choose.
      possible: (planner) => planner.blurSources.some((source) => source.available) && planner.blurEffects.stealth === true && !planner.blurEffects.afterEndHeld
    }]
  },
  {
    // User rule (2026-10-10): moving is constant in this game, so movement-driven Blessing stacks
    // (Kismet: Civet) are full; standing still is compared only when such a source exists.
    label: "Movement",
    defaultLabel: "Moving",
    alternatives: [{
      label: "Standing still",
      overrides: { moving: false },
      // Also when a support line depends on it (Willpower while standing still; Gale Slash: Onslaught moving).
      // Passive lines too: "while standing still", "when moving", Hasten per metre (src/line-effects.js). "If you have recently
      // moved" lines are no longer in the group: they hold in both choices (movedRecently; user rule 2026-10-14).
      // Item-trigger lines on the movement events ("Triggers Lv. 30 Aim while standing still", "… Black Hole when moving"; gear affix
      // batch D 2026-10-22, src/item-triggered-skills.js) too: before, a standing-still trigger was never compared.
      possible: (planner) => planner.conditions.moving !== false && (Boolean(planner.blessings?.movementStacks) || supportConditionClauses(planner).some((clause) => ["standingStill", "moving"].includes(clause.condition)) || Boolean(planner.lineEffects?.groups?.has("movement"))
        || (planner.modifierTexts || []).some((line) => line.origin !== "derived" && ["standingStill", "moving"].includes(parseItemTrigger(line.text)?.event))
        // A per-metre Blur gain in Stab In The Back's cycle (src/stab-blur-cycle.js): moving brings Blur back sooner after each cast.
        || Boolean(planner.blurEffects?.stabCycle?.movement))
    }]
  },
  {
    // Mobility presses against standing still (user statement 2026-12-05: a Frigid Transmission press "would break standing still so the damage
    // would need to ramp after again"; src/standing-still-break.js). In the standing-still alternative a Mobility skill pressed for its windows
    // and moving you takes the standing-still effects off for each press and their ramp back; not pressing keeps standing still unbroken but
    // loses what the presses keep up (the "after using Mobility Skills" lines, the Soldier Spectacles' Arena …): the condition "Mobility Skill
    // used recently" off. Compared only when a press breaks something on the dummy (on the unpinned pass when the switch is pinned, so the
    // choice stays listed); best case by the 20 s figure, flippable on the Config tab.
    label: "Mobility presses while standing still",
    defaultLabel: "Pressed for their windows (each press breaks standing still)",
    alternatives: [{
      label: "Not pressed (standing still kept)",
      overrides: { mobilitySkillUsed: false },
      // A held skill (Config tab, Skill use: Hold) is pressed by the user's choice, so not pressing it is no alternative.
      possible: (planner) => planner.conditions?.moving === false && planner.conditions?.mobilitySkillUsed !== false && (planner.standStillBreak?.readers || []).length > 0 && !planner.hitRateFacts?.pressInputs?.held
    }]
  },
  {
    // Caged Fury's distance gate (belt blend record 270393984, research/caged-fury-audit-2026-11-05.md; src/line-conditions.js movedUnder /
    // movedAtLeast): moved less than 12 m or 12 m or more in the last 1 s. Only while moving (standing still moves 0 m, so the damage half
    // holds); the groups run in order, so under "Standing still" the alternative is never tried. Provisional: whether walking reaches 12 m per
    // second depends on the character's speed in m/s (open question belt-caged-fury-movement).
    label: "Distance moved in the last 1 s",
    defaultLabel: "Less than 12 m (Caged Fury's damage half)",
    alternatives: [{
      label: "12 m or more (Caged Fury's speed half)",
      overrides: { movedFast: true },
      possible: (planner) => planner.conditions.moving !== false && planner.conditions.movedFast !== true && Boolean(planner.lineEffects?.groups?.has("movedDistance"))
    }]
  },
  {
    // Distance to the dummy (user rule 2026-10-09: best-case distance, flippable). Radii (reference data keyword tooltips, user
    // decision 2026-10-12): Nearby within 6 m, Proximity within 4 m, Distant 6 m away (src/dummy-target.js). The default
    // stands close, so Nearby / Proximity and explicit radii hold; the alternative stands 6 m away for "Distant" lines.
    // Support lines that scale with proximity (Flame Slash: Immediate Threat "up to +X% … within 3 m"; Mind Control:
    // Entice "-10% … in proximity").
    label: "Distance",
    defaultLabel: "Close to the dummy (Nearby and Proximity)",
    alternatives: [{
      label: "6 m away (Distant; within 10 m)",
      overrides: { nearTarget: false },
      possible: (planner) => planner.conditions.nearTarget !== false && (supportConditionClauses(planner).some((clause) => clause.condition === "nearTarget") || Boolean(planner.lineEffects?.groups?.has("distance")) || (planner.skillHits || []).some((hit) => hit?.profile?.fervorBonus?.distant))
    }, {
      // 10 m away (2026-11-20, 15 T Split Shot audit G2 / R1; src/dummy-target.js DISTANT_TEN_METERS): still Distant and within 10 m, for the
      // readers of the standing distance itself (Heart of the Storm's distance damage, src/heart-of-the-storm.js; Evil Ouroboros's return
      // path): compared only when one is on the build, so no other build's comparison changes. An explicit radius from 6 m up to 10 m
      // (exclusive) holds at 6 m and not here.
      label: "10 m away (Distant; within 10 m)",
      overrides: { nearTarget: false, distantTenMeters: true },
      possible: (planner) => planner.conditions.nearTarget !== false && planner.conditions.distantTenMeters !== true && (planner.standingDistanceReaders || []).length > 0
    }]
  },
  {
    // Clockwork Core distance (Youga combat audit 2026-10-27, provisional; src/line-conditions.js coreProjectileTravel): when the Core fires
    // every Projectile hit of the build, the "distance traveled" lines (Rapid Shots) read the Core's distance to the dummy, which the
    // player's cast sets, apart from where the player stands. Default: the Core 6 m from the dummy; the alternative keeps it next to the
    // dummy (Proximity travel lines).
    label: "Clockwork Core distance",
    defaultLabel: "Clockwork Core 6 m from the dummy (Distant projectile travel)",
    alternatives: [{
      label: "Clockwork Core next to the dummy",
      overrides: { coreDistant: false },
      possible: (planner) => Boolean(planner.lineEffects?.groups?.has("coreDistance"))
    }]
  },
  {
    // Hit recently (user request 2026-11-19): "if you haven't been hit recently" lines (Preserver of Eternity's "+40% Movement Speed …",
    // records 611469 / 633564, gate node 611 Not on being hit, data type 1000037, over 4 s; Deflection's "Gains max stacks of Deflection
    // …", Adaptive Defense's Injury Buffer) cannot hold together with the "Hit or blocked recently" best case (user decision 2026-10-12,
    // condition blockedRecently). The default stays hit recently; Not hit recently is compared only when the build has a not-hit line,
    // and wins only on more 20 s damage (a tie keeps Hit). Every reader of the condition follows the choice: the hit / blocked / evaded
    // recently lines, Blessing gains on hit, Barrier on taking damage and Barrier Burst's cast gate, the Regain best case, Paralysis on
    // Blocking, Deflection. A stored "Hit or blocked recently" switch (combat.bestCaseOverrides.blockedRecently) pins the choice. Placed
    // before Life and Mana: the Regain and Life balance those groups read follow it.
    label: "Hit recently",
    defaultLabel: "Hit or blocked recently",
    present: (planner) => hasNotHitRecentlyLine(planner),
    alternatives: [{
      label: "Not hit recently",
      overrides: { blockedRecently: false },
      possible: (planner) => planner.conditions?.blockedRecently !== false && hasNotHitRecentlyLine(planner)
    }]
  },
  {
    // Life (talent batch chunk 2): "at Low Life" and "when not at Low Life" / Full Life lines cannot both hold. Sealed Life
    // sets Low Life (src/low-resource-model.js); otherwise the dummy never attacks, so Full Life is the default and Low
    // Life is compared only when a passive line depends on it. Choosing Low Life also turns the Full Life pact lines off.
    // Full Life needs at least 95% of Max Life unsealed (user-confirmed 2026-10-12), so with Life sealed between 5% and
    // 65% the default is "not at Low Life" without being Full Life.
    // A build whose consumes take a share of current Life settles its Life against its recovery (src/life-balance.js, 2026-11-11 build
    // audit G4): the balance is its Life state, so Low Life is not compared (a pinned Low Life still applies; the "Life balance" switch
    // off restores the comparison).
    label: "Life",
    defaultLabel: (planner) => planner.lineEffects?.state?.lifeBalance?.settled ? `Life balance (${planner.lineEffects.state.lifeBalance.useWeightedLifePercent}% current Life at your uses)` : atFullLife(planner.lineEffects?.state || {}) ? "Full Life" : "Not at Low Life (Life sealed: not Full Life)",
    alternatives: [{
      label: "Low Life",
      overrides: { lowLifeAssumed: true },
      possible: (planner) => !planner.lowResources?.lowLife && !planner.lineEffects?.state?.lifeBalance?.settled && (Boolean(planner.lineEffects?.groups?.has("life")) || supportConditionClauses(planner).some((clause) => clause.condition === "lifeLost"))
    }]
  },
  {
    // Thea – Incarnation of the Gods (hero trait audit B7, src/thea-traits.js): standing inside or outside the Divine Realm (cast on
    // the dummy) cannot both hold. Outside by default (Tenacity converts to Agility; Might Flow, Divine Realm Power's speed,
    // Crossing the Divine Threshold, Divine Spirit); inside is compared while the Realm is active (Agility converts to Tenacity;
    // Divine Realm Power's damage). Provisional.
    label: "Divine Realm position",
    defaultLabel: "Outside the Divine Realm",
    alternatives: [{
      label: "Inside the Divine Realm",
      overrides: { [INSIDE_REALM_CONDITION]: true },
      possible: (planner) => Boolean(planner.lineEffects?.state?.thea?.incarnation?.realm?.active) && planner.lineEffects.state.thea.incarnation.realm.inside === false
    }]
  },
  {
    // Mana (talent batch chunk 2): "at Full Mana" vs "at Low Mana" lines. Sealed Mana sets Low Mana; otherwise Full Mana by
    // default, and Low Mana is compared when a passive line depends on it.
    label: "Mana",
    defaultLabel: (planner) => atFullMana(planner.lineEffects?.state || {}) ? "Full Mana" : "Not at Low Mana (Mana sealed: not Full Mana; provisional)",
    alternatives: [{
      label: "Low Mana",
      overrides: { lowManaAssumed: true },
      possible: (planner) => !planner.lowResources?.lowMana && Boolean(planner.lineEffects?.groups?.has("mana"))
    }]
  }
];

// A line read only while not hit recently ("… if you haven't been hit recently"; the "Hit recently" group above), by wording on the
// build's own lines (passive lines, Deflection gains, hero traits, cores).
/** "X% of Critical Strike Rating and Critical Strike Damage are also applied to Minions" (record 760155). */
const MINION_CRIT_SHARE_LINE = /^(\d+(?:\.\d+)?) ?% of Critical Strike Rating and Critical Strike Damage are also applied to Minions$/i;
const BASE_CRITICAL_STRIKE_DAMAGE = 150; // config_attributes 4803
const NOT_HIT_RECENTLY = /haven['’]t been hit recently/i;
function hasNotHitRecentlyLine(planner) {
  return (planner.modifierTexts || []).some((line) => line.origin !== "derived" && NOT_HIT_RECENTLY.test(String(line.text ?? "")));
}

// State the shared line-condition resolver reads (src/line-conditions.js; talent batch chunk 2, §7.1), built once per
// pass from models that already exist. Life and Mana: sealed resources set them (src/low-resource-model.js, Low = below
// 35% remaining after sealing); otherwise not Low, unless the Life / Mana group's best-case comparison chose Low
// (requested lowLifeAssumed / lowManaAssumed). Full Life additionally needs at least 95% of Max Life unsealed
// (user-confirmed 2026-10-12; Full Mana by analogy, provisional): src/line-conditions.js atFullLife / atFullMana. The early use rate for "the next Main Skill every X s" is an estimate
// from the cast-rate ledger (beam) or the weapon's attacks per second (attacks), before Blessings and Aim.
// The Cycle I Resist Reaps on a Main Terra recast (src/selena-dance.js resolveCycleResist): a Reaping source for the "on Reap"
// gain conditions (Focus Blessing when Reaping, Blur on Reap) while a Main Terra Skill is active.
// A hit skill's uses by use trigger (SS14 client, research/use-events-rea-2026-11-04.md §1; W10 step 3b closes the W2 gap): a triggered use raises
// 1000060 and never 1000074; a Multistrike repeat of your own use is a release, 1000074 (that each repeat runs the release step is inferred), and a
// repeat of a triggered use raises neither. So the 1000060 readers count rate.usesBySource.triggered (W2 counted the repeats there, uses − your
// uses), and the 1000074 readers that counted your presses add the repeats of your uses. Spell Burst's automatic casts stay as each reader had them.
export const ownMultistrikeRepeats = (hit) => (Number(hit?.rate?.playerUsesPerSecond) || 0) > 0 ? Number(hit.rate.usesBySource?.multistrikeRepeat) || 0 : 0;
export const triggeredUsesOf = (hit) => { const uses = hit?.rate?.usesPerSecond || 0; const player = Number.isFinite(hit?.rate?.playerUsesPerSecond) ? hit.rate.playerUsesPerSecond : uses; return hit?.rate?.usesBySource ? Number(hit.rate.usesBySource.triggered) || 0 : Math.max(0, uses - player); };
// Mobility Skills installed and enabled on the skill board (catalog Mobility tag), for "after using Mobility Skills" lines
// (user rule 2026-10-14: mobility skill use is constant when the build has one; src/line-conditions.js "mobility").
// Command Return Speed from support clauses (6 T Trog audit G6, 2026-11-23): Modularization: Resonance's "+25% Command Return Speed per
// second" is record 645344 (attr 3621 mod 3, no Minion routing: it writes on you, the caster; proven by the record), so it joins the
// Command return like Iron Nest's gear copy. Support clauses are not in the build's modifierTexts, so every commandState reader takes
// the enabled setups' clauses through this one list (the support writing on its caster while socketed: inferred). The value is the
// stone's (supportGameLine), else the clause's.
const COMMAND_RETURN_CLAUSE = /([+-]\d+(?:\.\d+)?)% Command Return Speed per second/gi;
function commandSupportLines(setups = [], activeNames = new Set()) {
  return setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name)).flatMap((setup) => (setup.supports || []).filter((support) => support && support.enabled !== false)
    .flatMap((support) => (support.effects || []).flatMap((effect) => [...String(effect).matchAll(COMMAND_RETURN_CLAUSE)].map((match) => {
      const text = `${match[1]}% Command Return Speed per second`;
      const game = supportDataMode() === "game" ? supportGameLine(support.name, text, { level: support.effectiveLevel ?? support.level ?? 20 }) : null;
      const value = Number.isFinite(game?.values?.[0]) ? game.values[0] : Number(match[1]);
      return { text: `${value < 0 ? "" : "+"}${value}% Command Return Speed per second`, source: `Support: ${support.name} (${setup.name})`, origin: "support", multiplier: 1 };
    }))));
}

function mobilitySkillNames(setups) {
  return [...new Set((setups || []).filter((setup) => setup.enabled !== false && setup.role !== "support" && (setup.tags || []).includes("Mobility")).map((setup) => setup.name))];
}
// Support clauses that hold crowd control on the dummy (wiring audit W6a item 1, 2026-11-03; src/combat-states.js holdRows): every
// enabled support of an active setup whose clause carries a stone game id with a crowd control reading (src/crowd-control-recipes.js),
// with what that setup does on the dummy: its hits (a modeled skill hit, the beam), its damage over time, the Minions it summons, and the
// Terra Charges a use consumes (Tidewell: Undertow). `rates` are the hit pass's per-setup facts (ccEvents.bySetup; null before it).
// Nature's Party's Thunder Magus Numbed (G8 2026-11-30): a Summon Thunder Magus on the board and the revived line in the build.
function minionNatureNumbedNeeded(setups = [], activeNames = new Set(), modifierTexts = []) {
  return setups.some((setup) => setup && setup.enabled !== false && setup.name === "Summon Thunder Magus" && activeNames.has(setup.name))
    && modifierTexts.some((line) => /^Thunder Magus: Inflicts Numbed on hit/im.test(String(line?.text ?? "")));
}

function supportCrowdControlHolders({ setups = [], activeNames = new Set(), skillHitSources = [], damageSources = [], rates = null } = {}) {
  const holders = [];
  for (const setup of setups) {
    if (setup.enabled === false || !activeNames.has(setup.name)) continue;
    const clauses = (setup.supportEffects?.clauses || []).filter((clause) => clause.game?.id);
    if (!clauses.length) continue;
    const hitSource = skillHitSources.find((source) => source.setupKey === setup.setupKey) || null;
    const modeled = damageSources.filter((source) => source.status === "modeled" && source.setupKey === setup.setupKey);
    const hits = Boolean(hitSource) || setup.name === "Scorching Beam";
    const dot = modeled.some((source) => source.profile?.engine === "skill-dot") || Boolean(hitSource && skillHitDotComponents(hitSource.profile).length);
    const minions = modeled.some((source) => source.profile?.engine === "minion");
    // A summon that deals no hit or DoT of its own: its support's "this skill" hit / damage row (1000033 / 1000030 on the supported skill)
    // fires on the hits of the Minions it summons (G10 2026-11-30, user decision: Sluggish's Slow on the Lean Phantoms' hits; the reading of
    // open question summon-support-minion-tags, which already puts these supports' damage clauses on the Minion skills): their hit events at
    // the summon's own Minions' rate (the per-setup Minion hits), inflicted by your Minions (provisional).
    const onMinions = minions && !hits && !dot;
    for (const clause of clauses) {
      const found = supportRecipeCrowdControl({ id: clause.game.id, text: clause.text });
      if (!found) continue;
      const reading = onMinions && found.rows.some((row) => row.runner !== "minion" && (row.event === "hit" || row.event === "damage"))
        ? { ...found, onMinions: true, rows: found.rows.map((row) => row.runner !== "minion" && (row.event === "hit" || row.event === "damage") ? { ...row, event: "minionHit", runner: "minion" } : row) }
        : found;
      holders.push({ setupKey: setup.setupKey, skill: setup.name, support: clause.support, gameId: clause.game.id, text: clause.text, reading, hits, dot, minions,
        // A Terra skill with the default charges (no Terra Charge line in the build: src/selena-dance.js withTerraCharges leaves the profile
        // as is) consumes its one charge per cast.
        terraChargesConsumed: Number.isFinite(hitSource?.profile?.terraChargesConsumed) ? hitSource.profile.terraChargesConsumed : hitSource?.profile?.terraCharge ? 1 : null, rates: rates?.[setup.setupKey] ?? null });
    }
  }
  return holders;
}

// Crowd control counters outside the modifier lines (2026-11-12): a support clause on an enabled setup that counts the target's crowd
// control (Mind Control: Befuddle, recipe 587389760) and a follower skill whose own text counts them (Origin Tartarus: Shackles of Malice's Ill
// Will, affix 1778245). Both read the dummy's one held set (GetBuffCfgIdCountByTag / GetBuffStackByTag on tag 5100101), like the lines
// src/combat-states.js counts as readers: they feed its reader count (holder badges) and the hit pass's rate measurement.
function crowdControlCounterSources({ setups = [], activeNames = new Set(), follower = null } = {}) {
  const counters = [];
  for (const setup of setups) {
    if (setup.enabled === false || !activeNames.has(setup.name)) continue;
    for (const clause of setup.supportEffects?.clauses || []) if (CROWD_CONTROL_COUNTER_TEXT.test(String(clause.text ?? ""))) counters.push({ source: `${setup.name}: ${clause.support ?? "support"}`, text: clause.text });
  }
  for (const entry of follower?.skills || []) for (const text of entry.skill?.lines || []) if (CROWD_CONTROL_COUNTER_TEXT.test(String(text))) counters.push({ source: `Follower: ${entry.skill.name}`, text });
  return counters;
}

// The board's Mobility uses per second: each pressed at its stone cooldown (the user's Mobility rule, 2026-10-14). With the press switch on
// and the press classification known (`pressSkills`: the first pass's collectPressInputs on the second pass, the first pass's own Mobility
// cadence where it has one), each Mobility skill the rotation presses counts its presses (1 ÷ its interval; user decision 2026-11-23: it is
// used only as often as keeps its damage windows), one it does not press counts 0; the Main Skill, a triggered one (its own trigger, never
// this rule) and one the classification does not hold keep the stone-cooldown term as before. These are your uses (trigger 1000074).
function boardMobilityUses(setups, conditions, pressSkills = null, skillUse = null) {
  if (conditions?.mobilitySkillUsed === false) return 0;
  const plainLegacy = (name) => { const seconds = Number(skillTimingSs13[name]?.cooldown) || 0; return seconds > 0 ? 1 / seconds : 0; };
  // Config → "Skill use" (user decision 2026-11-29): a setup set to Never counts 0 and one set to every N s 1 ÷ max(N, cooldown), wherever its
  // presses are not already in the classification (the first pass, the press switch off); a name with an Auto copy keeps the old term.
  const legacy = !skillUse?.any ? plainLegacy : (name) => {
    const keys = (setups || []).filter((setup) => setup.name === name && setup.enabled !== false && setup.role !== "support").map((setup) => setup.setupKey);
    if (!keys.length || !keys.every((key) => skillUse.byKey.has(key))) return plainLegacy(name);
    return keys.reduce((sum, key) => sum + (skillUse.every.has(key) ? 1 / skillUse.every.get(key) : 0), 0);
  };
  if (!pressSkills || conditions?.[PRESS_SWITCH] === false) return mobilitySkillNames(setups).reduce((sum, name) => sum + legacy(name), 0);
  return mobilitySkillNames(setups).reduce((sum, name) => {
    const keys = new Set((setups || []).filter((setup) => setup.name === name && setup.enabled !== false && setup.role !== "support").map((setup) => setup.setupKey));
    // (A Trait Skill keeps its own press rule, traitSkillOnCooldown: the stone-cooldown term as before.)
    const classified = (pressSkills || []).filter((item) => keys.has(item.key) && item.kind !== "triggered" && !String(item.key).startsWith("trait:"));
    if (!classified.length) return sum + legacy(name);
    return sum + classified.reduce((total, item) => total + (item.kind === "pressed" && item.intervalSeconds > 0 ? 1 / item.intervalSeconds : 0), 0);
  }, 0);
}
/**
 * Which of your own uses raise a use-gained line (trigger 1000074, client: a press of yours or a channel step, never a triggered cast, which raises
 * 1000060): (text) => null when the line's record has no such row (or is a Mobility gain, held while an enabled Mobility skill is on the board: user rule
 * 2026-10-14), else { available, everySeconds, text }. A skill of the board you use yourself that fits the row's tags is available at a rate the
 * caller does not know; else `traitSkill` { name, tags, everySeconds }, your hero's Trait Skill when it is cast again and again (Rosa: Desperation's
 * channel recasts Holy Domain; inferred, open question use-gained-blessing-trait-skill).
 */
function ownUseGains({ setups, activeNames, modifierTexts, mainKey, never, tangleKeys, traitSkill = null }) {
  const cleanOf = (text) => normalizeLineText(String(text ?? "")).replace(/\s+/g, " ").trim(), known = new Map();
  return (text) => {
    const clean = cleanOf(text);
    if (known.has(clean)) return known.get(clean);
    const line = /Mobility Skill/i.test(clean) ? null : modifierTexts.find((item) => item.origin !== "derived" && cleanOf(item.text) === clean) || { text, origin: null };
    const rows = line ? (lineTriggerRows(line)?.rows || []).filter((row) => row.trigger === 1000074) : [];
    let use = null;
    if (rows.length) {
      const fits = (tags) => rows.some((row) => rowTagsFit(row, tags));
      const fitting = setups.filter((item) => item && item.enabled !== false && activeNames.has(item.name) && item.role !== "support" && item.role !== "aura" && setupBoardTab(item) === "skills" && !never.has(item.setupKey) && fits(setupEventTagIds(item, [], { mainSkill: Boolean(mainKey) && item.setupKey === mainKey })));
      const own = fitting.find((item) => !useTrigger(item, tangleKeys));
      const none = fitting.length ? `every fitting skill on the board is triggered (${fitting.map((item) => item.name).join(", ")}): a triggered cast is no use of yours (trigger 1000060, not 1000074)` : "no skill on the board fits it";
      use = own ? { available: true, everySeconds: null, text: `${own.name}: a skill you use yourself` }
        : traitSkill?.everySeconds > 0 && fits(new Set(traitSkill.tags)) ? { available: true, everySeconds: traitSkill.everySeconds, text: `${traitSkill.name}, your Trait Skill, cast again within every ${traitSkill.everySeconds} s (${none})` }
        : { available: false, everySeconds: null, text: `${none[0].toUpperCase()}${none.slice(1)}` };
    }
    known.set(clean, use);
    return use;
  };
}

// Config → "Skill use" (user decision 2026-11-29): the stack overrides for the Blessings whose gains are all uses of skills you press, when no
// skill on Auto renews them (see the call site). Mobility-worded gains read the set Mobility presses (`mobilityPresses`, null with an Auto
// holder); use-gain rows read the set presses of the setups whose use fits the row (an Auto, untriggered fitting setup holds it as before).
function skillUseBlessingOverrides(blessings, { skillUse, setups, activeNames, modifierTexts, mainKey, tangleKeys, mobilityHolders, mobilityPresses }) {
  const overrides = {};
  const useTags = (item) => setupEventTagIds(item, [], { mainSkill: Boolean(mainKey) && item.setupKey === mainKey });
  for (const entry of blessings?.entries || []) {
    if (!(entry.stacks > 0)) continue;
    const gains = (entry.gainSources || []).filter((source) => source.available !== false);
    if (!gains.length) continue;
    let rate = 0, matched = true, held = false;
    for (const source of gains) {
      const text = String(source.text || "");
      if (/Mobility Skill/i.test(text)) { if (mobilityHolders.length) held = true; else rate += mobilityPresses?.usesPerSecond || 0; continue; }
      const clean = normalizeLineText(text).replace(/\s+/g, " ").trim();
      const line = modifierTexts.find((item) => item.origin !== "derived" && normalizeLineText(String(item.text ?? "")).replace(/\s+/g, " ").trim() === clean) || { text, source: source.source, origin: null };
      const rows = (lineTriggerRows(line)?.rows || []).filter((row) => row.trigger === 1000074 || row.trigger === 1000069);
      if (!rows.length) { matched = false; break; }
      const fitting = setups.filter((item) => item && item.enabled !== false && activeNames.has(item.name) && item.role !== "support" && setupBoardTab(item) === "skills" && rows.some((row) => rowTagsFit(row, useTags(item))));
      if (!fitting.some((item) => skillUse.byKey.has(item.setupKey))) { held = true; continue; }
      for (const item of fitting) {
        if (skillUse.every.has(item.setupKey)) rate += 1 / skillUse.every.get(item.setupKey);
        else if (!skillUse.never.has(item.setupKey) && !useTrigger(item, tangleKeys)) held = true;
      }
    }
    if (!matched || held) continue;
    const durationSeconds = Number(entry.layers?.durationSeconds) > 0 ? Number(entry.layers.durationSeconds) : BASE_BLESSING_SECONDS;
    const maxStacks = Number(entry.layers?.maxStacks ?? entry.maxStacks) || entry.stacks;
    const perUse = gains.map((source) => { const text = String(source.text || ""); const chance = text.match(/([\d.]+)% chance/i); return { stacks: Number((text.match(/\b(\d+) stack(?:\(s\)|s)?\b/i) || [])[1]) || 1, chance: chance ? Math.min(1, Number(chance[1]) / 100) : 1 }; }).reduce((best, gain) => gain.stacks * gain.chance > best.stacks * best.chance ? gain : best);
    // The uses evenly spaced (the best case for several set skills): each renews every stack held, all lost when the next comes a duration later.
    const stacks = rate > 0 ? chanceRefreshStats({ intervalSeconds: 1 / rate, ...perUse }, durationSeconds, maxStacks).mean : 0;
    overrides[entry.name] = { stacks, reason: `its gains come only from skills you set on the Config tab (Skill use): ${Math.round(rate * 10000) / 10000} uses/s, ${Math.round(perUse.stacks * perUse.chance * 10000) / 10000} per use, each renewing every stack for ${Math.round(durationSeconds * 10000) / 10000} s` };
  }
  return overrides;
}
// How the readers' text names those uses: null keeps each reader's own wording (each at its cooldown).
const mobilityUsesNote = (setups, conditions, pressSkills) => (pressSkills && conditions?.[PRESS_SWITCH] !== false && conditions?.mobilitySkillUsed !== false && mobilitySkillNames(setups).length > 0 ? "as the rotation presses them, each only as often as keeps its damage windows (user decision 2026-11-23)" : null);

function cycleResistReaps(modifierTexts, resolvedMain, activeNames) {
  const mainIsTerra = Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Terra"));
  return mainIsTerra && modifierTexts.some((line) => line.origin === "trait" && /previous Main Terra Skill hasn't ended, Reaps Damage Over Time/i.test(String(line.text)));
}

// The damage types one modeled hit really deals: the types of its parts with damage per use (after its conversion, the weapon's local and
// added Elemental damage, Trinity and "-100% … Physical Damage"), not its tags (2026-11-05, Rosa build audit gap 1: a Physical-tagged
// Attack with an all-Elemental weapon deals Fire, Cold and Lightning). Null when no part carries damage.
// `chain` true: the types a converted part also reads its scaling lines by (SS14 0x141fc3a80: the new record's mask is target | source;
// user-stated Q8), for the supports' typed lines; false (the dealt reading): the final type only, the typed map a trigger reads.
export function hitDealtTypes(hit, { chain = false } = {}) {
  const perType = new Map();
  for (const component of hit?.components || []) {
    const value = Number(component.perUse);
    if (!component.type || !Number.isFinite(value) || value <= 0) continue;
    const types = chain ? component.scopeTypes || (component.converted && component.originalType ? [component.originalType, component.type] : [component.type]) : [component.type];
    for (const type of types) perType.set(type, (perType.get(type) || 0) + value);
  }
  return perType.size ? [...perType.keys()] : null;
}

// Numbed's per-attacker store on the dummy (src/numbed-stacks.js; client 0x141ef1180): your hits' Lightning Damage a second, θ (field 2006882 with
// the threshold lines) and the layers each stack adds (1 + the "additional stack(s)" lines: inferred, open question numbed-extra-stacks-on-numbed).
// The follower's storm (35 per strike) and your Minions' stores are left out: far below θ × 2 × 10¹⁴ (the Minions' not counted; listed in the reason).
// The measuring pass's per-stack share of Lightning damage, rescaled from its Numbed Effect to this pass's: the crit buffs it held before measuring
// them (`numbedEffectBuffs`) replaced by this pass's measured ones (2026-12-07: an inactive Thunder Spike's Tremble held +61% on the first pass).
function numbedEffectRescale(facts, buffs = []) {
  const effect = Number(facts?.numbedEffectPercent) || 0, held = Number(facts?.numbedEffectBuffs) || 0;
  const measured = (buffs || []).reduce((total, buff) => total + (Number(buff.value) || 0), 0);
  return 1 + effect / 100 > 0 ? Math.max(0, 1 + (effect - held + measured) / 100) / (1 + effect / 100) : 1;
}

function numbedStoreFacts({ modifierTexts = [], lightningDps = 0, perStack = 0 } = {}) {
  const thresholdPercent = numbedThresholdPercent(modifierTexts), layers = 1 + numbedExtraLayers(modifierTexts), durationSeconds = numbedDurationSeconds(modifierTexts);
  // The store alone (Feline Figure's opening kept by it): its own stacks raise its input, so the stacks it holds are solved from 0 (monotone).
  const rate = (stacks) => numbedHeldStacks({ durationSeconds, stores: [{ label: "your Lightning hits' store", lightningDps: lightningDps + perStack * stacks, thresholdPercent, layers }] }).parts[0].layersPerSecond;
  let stacks = 0;
  for (let step = 0; step < 50 && perStack > 0; step += 1) { const next = Math.min(10, rate(stacks) * durationSeconds); if (Math.abs(next - stacks) < 1e-9) break; stacks = next; }
  const layersPerSecond = rate(stacks);
  return { lightningDps: lightningDps + perStack * stacks, lightningDpsAtZero: lightningDps, lightningPerStack: perStack, stacks, thresholdPercent, layers, durationSeconds, layersPerSecond, sustains: layersPerSecond / layers * durationSeconds >= 1, label: "your Lightning hits' store" };
}

// The dummy's Numbed sources, each by its game rule (user decision 2026-12-07; src/numbed-stacks.js): Thunder Spike's True Body (node 347 behind
// its 1 s gate, one True Body hit per use of a hit that lands), the revived family (node 347 at min(Lightning hits ÷ N, 1 ÷ Interval)), your Numbed
// chance on your Lightning hits (clean-only), the follower's and your Minions' (clean-only, the held readings they had), the store. A source
// with no rate here keeps the cap (best case, as before).
function resolveNumbedHeld({ setups = [], activeNames = new Set(), modifierTexts = [], set, bySetup = new Map(), store = null } = {}) {
  const extras = numbedExtraLayers(modifierTexts), durationSeconds = numbedDurationSeconds(modifierTexts);
  const entries = set.entries("Numbed", { stage: "model" });
  const active = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name));
  const supportText = (support) => [...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""].join("\n");
  const lines = numbedChanceLines(modifierTexts);
  const chanceSources = new Set(lines.map((line) => line.source));
  const highVoltage = (setup) => (setup.supports || []).some((support) => support.enabled !== false && /Inflicts Numbed when the supported skill deals Hit Lightning Damage/i.test(supportText(support)));
  const sources = [];
  let chanceRolled = false;
  for (const entry of entries) {
    if (entry.inflictedBy === "follower") { sources.push({ kind: "chance", label: `the follower (${entry.source})`, holder: "follower", followerSource: entry.source, layers: 1, held: 1, coverage: 1, how: "1 stack from the strike that finds the dummy clean (chunk 14 reading, held)" }); continue; }
    if (entry.inflictedBy === "minion") { const share = Math.max(0, Math.min(1, Number(entry.share ?? 1))); sources.push({ kind: "chance", label: "your Minions", holder: "minion", layers: 1, held: share, coverage: share, how: `1 stack on a clean dummy, ${Math.round(share * 1e4) / 100}% of the time` }); continue; }
    const setup = active.find((item) => entry.source === `${item.name}: skill text`);
    const trueBody = setup ? [...(allSkillEffectsSs13[setup.name] || []), ...(setup.effects || [])].join("\n").match(NUMBED_LINES.trueBody) : null;
    if (trueBody) {
      const facts = bySetup.get(setup.setupKey);
      // A True Body hit is the hit of a use that lands (trigger 1000033 on [this skill, 6020013]): none when the hit deals nothing (an inactive
      // skill, or a hit with no part left: Extreme Coldness).
      const hits = facts && !facts.inactive && (facts.dealtTypes || []).length ? Number(facts.usesPerSecond) || 0 : 0;
      sources.push({ kind: "gated", label: `${setup.name}'s True Body (game affix 413525792)`, setupKey: setup.setupKey, hitsPerSecond: hits, gateSeconds: numbedGateSeconds(Number(trueBody[2])), layers: Number(trueBody[1]) + extras });
      continue;
    }
    const revived = modifierTexts.find((line) => line.source === entry.source && NUMBED_LINES.revived.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim()));
    if (revived) {
      const [, every, perTrigger, interval] = normalizeLineText(String(revived.text)).replace(/\s+/g, " ").trim().match(NUMBED_LINES.revived);
      const hits = [...bySetup.values()].reduce((total, facts) => total + (facts?.dealsLightning ? Number(facts.hitsPerSecond) || 0 : 0), 0);
      sources.push({ kind: "periodic", label: `${entry.source} (game affix 16227245)`, groupsPerSecond: Math.min(hits / Number(every), 1 / numbedGateSeconds(Number(interval))), layers: Number(perTrigger) + extras });
      continue;
    }
    // Thunder Spike: Numb (Magnificent) (record 705160704; Rosa bug report check 2026-12-07): node 347 on each hit of the supported skill's
    // Shadows (trigger 1000033 on [this skill, 6020014], bTriggerOnceWithSameSourceEntity false: every Shadow landing rolls, several on one frame
    // included), behind the 10 m range gate (the dummy within 10 m) and its p0 chance at the whole percent; buffCount 1 with bUseAdditinal, so a
    // success adds 1 + the "additional stack(s)" lines (as True Body). None when the hit lands nothing (an inactive skill, a hit with no part left).
    const shadowSetup = active.find((item) => (item.supports || []).some((support) => support.enabled !== false && entry.source === `${item.name}: ${support.name}` && shadowNumbedChance(supportText(support))));
    if (shadowSetup) {
      const support = shadowSetup.supports.find((item) => entry.source === `${shadowSetup.name}: ${item.name}`);
      const { chancePercent, stacks } = shadowNumbedChance(supportText(support));
      const facts = bySetup.get(shadowSetup.setupKey);
      const landings = facts && !facts.inactive && (facts.dealtTypes || []).length ? Number(facts.shadowLandingsPerSecond) || 0 : 0;
      const p = Math.min(1, Math.floor(Math.max(0, chancePercent)) / 100);
      sources.push({ kind: "direct", label: `${shadowSetup.name}'s Shadows (${support.name}, game affix 705160704)`, setupKey: shadowSetup.setupKey, successesPerSecond: landings * p, landingsPerSecond: landings, chancePercent, layers: stacks + extras,
        how: landings > 0 ? `${chancePercent}% on each of ${Math.round(landings * 1e4) / 1e4} Shadow hits a second (every landing rolls; no once-a-frame flag)` : "its Shadows land no hit on the dummy" });
      continue;
    }
    // Thundercloud: Thunderous Blow (Noble) (record 502121024): any hit of yours, behind the buff's own 1 s cooldown, while the cloud is channeled.
    const cloudSetup = active.find((item) => (item.supports || []).some((support) => support.enabled !== false && entry.source === `${item.name}: ${support.name}` && areaNumbed(supportText(support))));
    if (cloudSetup) {
      const support = cloudSetup.supports.find((item) => entry.source === `${cloudSetup.name}: ${item.name}`), { stacks, intervalSeconds } = areaNumbed(supportText(support));
      const facts = bySetup.get(cloudSetup.setupKey), channeled = facts && !facts.inactive && Number(facts.usesPerSecond) > 0;
      const hits = channeled ? [...bySetup.values()].reduce((total, item) => total + (item?.inactive || !(item?.dealtTypes || []).length ? 0 : Number(item.hitsPerSecond) || 0), 0) : 0;
      sources.push({ kind: "gated", label: `${cloudSetup.name}'s area (${support.name}, game affix 502121024)`, setupKey: cloudSetup.setupKey, anyHit: true, hitsPerSecond: hits, gateSeconds: numbedGateSeconds(intervalSeconds), layers: stacks + extras });
      continue;
    }
    const supported = active.find((item) => highVoltage(item) && (item.supports || []).some((support) => entry.source === `${item.name}: ${support.name}`));
    if (chanceSources.has(entry.source) || supported) { chanceRolled = true; continue; }
    sources.push({ kind: "unrated", label: entry.source, reason: entry.reason || "no rate read for this source" });
  }
  // Your chance rolls (field 2006530): each of your Lightning hits rolls the build-wide chance (Attack-scoped lines on Attack skills, crit-scoped
  // ones on its crit share) + its own support's (High Voltage 15846133: +100 on its skill), the whole-percent roll (D3), at most once a frame.
  if (chanceRolled) {
    let attempts = 0, successes = 0;
    for (const setup of active) {
      const facts = bySetup.get(setup.setupKey);
      if (!facts?.dealsLightning || facts.inactive) continue;
      const hits = Number(facts.hitsPerSecond) || 0;
      if (!(hits > 0)) continue;
      const critShare = hits > 0 ? Math.min(1, (Number(facts.critHitsPerSecond) || 0) / hits) : 0;
      const attack = (setup.tags || []).includes("Attack");
      const base = lines.reduce((total, line) => total + (line.scope === "all" || (line.scope === "attack" && attack) ? line.value : 0), 0) + (highVoltage(setup) ? 100 : 0);
      const crit = lines.reduce((total, line) => total + (line.scope === "crit" ? line.value : 0), 0);
      const p = (chance) => Math.min(1, Math.floor(Math.max(0, chance)) / 100);
      attempts += hits;
      successes += hits * ((1 - critShare) * p(base) + critShare * p(base + crit));
    }
    sources.push({ kind: "chance", label: "your Numbed chance on Lightning hits (field 2006530)", holder: "you", attemptsPerSecond: attempts, successesPerSecond: successes, layers: 1 + extras, durationSeconds });
  }
  // The store's input at the stacks held (each stack raises your Lightning damage): solved by iteration from 0 stacks (a monotone map, capped at 10).
  const atStacks = (stacks) => store ? store.lightningDpsAtZero + store.lightningPerStack * stacks : 0;
  const solve = (stacks) => numbedHeldStacks({ sources, durationSeconds, stores: store && atStacks(stacks) > 0 ? [{ label: store.label, lightningDps: atStacks(stacks), thresholdPercent: store.thresholdPercent, layers: store.layers }] : [] });
  let held = solve(0);
  for (let step = 0; step < 50 && store?.lightningPerStack > 0; step += 1) { const next = solve(held.rawStacks > 10 ? 10 : held.rawStacks); if (Math.abs(next.rawStacks - held.rawStacks) < 1e-9) { held = next; break; } held = next; }
  return { ...held, extras, sources };
}

// The damage types a skill-hit source deals: the hit pass's reading (`dealtBySetup`, hitRateFacts.bySetup) when it has one, else its profile's.
function sourceDealtTypes(source, dealtBySetup = null) {
  return dealtBySetup?.get?.(source?.setupKey) || source?.profile?.dealtTypes || (source?.profile?.damageType ? [source.profile.damageType] : []);
}

// The combat Armor with Banquet's "Armor fixed at 0" at its share of the time (src/consumption-procs.js banquetState); as it is without it.
const banquetArmor = (armor, state) => (armor && state.banquetArmorFactor !== undefined ? { ...armor, value: armor.value * state.banquetArmorFactor, banquetFactor: state.banquetArmorFactor } : armor);
// A skill's uses without the press rotation's share of your action time: full ÷ press-shared manual rate (1 with no rotation or no manual
// uses). The Seething Spirit's cadence reads it (3 T Berserking audit K2): its AI attacks at its own speed, not on your presses.
// The press-shared manual rate is the hit's presses, Spell Burst automatic casts and Multistrike repeats (src/skill-hit-model.js usesBySource).
const pressShareUndone = (hit) => {
  if (!hit?.rate?.rotation) return 1;
  const by = hit.rate.usesBySource || {}, full = Number(hit.rate.fullManualUsesPerSecond) || 0;
  const manual = (Number(by.manual) || 0) + (Number(by.spellBurstAuto) || 0) + (Number(by.multistrikeRepeat) || 0);
  return full > 0 && manual > 0 ? full / manual : 1;
};
// The press rotation lives in src/press-schedule.js (2026-11-05; re-exported here for its tests).
export { pressRotation } from "./press-schedule.js";
// Life lost for the "per 1% Life lost" readers (2026-11-05; research/rosa-build-followups-2026-11-05.md §1.6): 100 × (1 − current ÷ full Max
// Life). Current Life = the unsealed share (`lifeRemaining`, % of Max Life) less a self-drain's held dip: Ghost Slaughter's record 824274
// takes p0 ÷ 5 % of current Life every 0.2 s while Fervor is active (never below 1); Regain (src/regain-model.js) restores its amount × (Max
// Life − current) once per interval. Per Regain interval Δ the drain removes f = 1 − (1 − q)^(Δ ÷ 0.2 s) of current Life: when the Regain
// covers it Life saw-tooths below the unsealed level by f ÷ 2 on average, otherwise it settles where the two rates meet (post-Regain level
// r ÷ (f + r − r f), average × (1 − f ÷ 2)); with no Regain it runs down to about 0. The Life group's Low Life assumption caps current at 35%.
const roundLife = (value) => Math.round(value * 10000) / 10000;
function lifeLostState({ lifeRemaining = 100, lifeAssumed = false, modifierTexts = [], setups = [], activeNames = new Set(), statsByKey = {}, regainEvents = true, anyHit = false } = {}) {
  const unsealed = Math.max(0, Math.min(100, lifeRemaining)) / 100;
  const hasFervor = modifierTexts.some((line) => /^(?:Have|Has|Gains) Fervor(?: when there are enemies Nearby)?$|^(?:\[[^\]]+\] ?)?Has \d+ point\(s\) of fixed Fervor Rating$/i.test(String(line.text ?? "").trim()))
    || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (allSkillEffectsSs13[setup.name] || []).some((text) => /Gains Fervor when this skill hits/i.test(String(text))));
  const castsAttack = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Attack"));
  const drains = selfDrainSources({ modifierTexts, hasFervor, castsAttack }).filter((drain) => drain.active && drain.pools.includes("life") && /per second while Fervor is active/i.test(drain.text));
  let current = unsealed, drain = null;
  if (drains.length && unsealed > 0) {
    const q = Math.min(1, drains.reduce((sum, item) => sum + item.percent, 0) / 5 / 100);
    const regain = resolveRegain({ modifierTexts, stats: { lifeRegain: statsByKey.lifeRegain, energyShieldRegain: statsByKey.energyShieldRegain, lifeRegainInterval: statsByKey.lifeRegainInterval, energyShieldRegainInterval: statsByKey.energyShieldRegainInterval }, anyHit, hitRecently: true, enabled: regainEvents, hasFervor, castsAttack });
    const pool = regain?.pools?.life;
    const interval = pool?.active && pool.ratePerSecond > 0 ? 1 / pool.ratePerSecond : null;
    const r = pool?.active ? Math.min(30, Number(pool.amountPercent) || 0) / 100 : 0;
    if (interval && r > 0) {
      const f = 1 - (1 - q) ** (interval / 0.2);
      const covered = r * (1 - unsealed * (1 - f)) >= unsealed * f;
      const high = covered ? unsealed : Math.min(unsealed, r / (f + r - r * f));
      current = high * (1 - f / 2);
      drain = { sources: drains.map((item) => item.source), perTickPercent: roundLife(q * 100), regainIntervalSeconds: roundLife(interval), regainPercent: roundLife(r * 100), heldPercent: roundLife(current * 100), text: `${drains.map((item) => item.source).join(", ")} drains ${roundLife(q * 100)}% of current Life every 0.2 s; Life Regain ${roundLife(r * 100)}% of missing Life every ${roundLife(interval)} s ${covered ? "refills it" : "meets it"}: current Life ${roundLife(current * 100)}% of Max Life on average` };
    } else {
      current = 0;
      drain = { sources: drains.map((item) => item.source), perTickPercent: roundLife(q * 100), regainIntervalSeconds: null, regainPercent: 0, heldPercent: 0, text: `${drains.map((item) => item.source).join(", ")} drains ${roundLife(q * 100)}% of current Life every 0.2 s with no Life Regain to refill it: Life runs down toward 1` };
    }
  }
  if (lifeAssumed) current = Math.min(current, LOW_LIFE_BELOW_PERCENT / 100);
  const percent = roundLife(Math.max(0, Math.min(100, (1 - current) * 100)));
  const sealed = roundLife((1 - unsealed) * 100);
  const reason = [sealed > 0 ? `${sealed}% of Max Life sealed (sealed Life counts as Life lost: the client's missing-Life stat uses the full Max Life)` : null, drain?.text || null, lifeAssumed ? `Low Life chosen by the Life group (best case): Life at most ${LOW_LIFE_BELOW_PERCENT}% of Max Life` : null].filter(Boolean).join("; ") || "the dummy never attacks and nothing seals or drains Life";
  return { percent, reason: `${percent}% Life lost: ${reason}`, drain };
}

// The Life balance on the line state (2026-11-11 build audit G4; src/life-balance.js): current Life is the level the balance settles,
// read at your uses. Low Life (current Life at most 35% of Max Life, manual 1000010125) holds on its share of the uses; with Tide of the
// Styx's "Non-Full Life state will be considered as Low Life" (record 523545: gate Not(state 4000411 Full Life) → node 238 state 4000410
// Low Life) on every use below Full Life (95%, manual 1000010126). `life` is the majority state for the readers that take one; the Low
// Life, Full Life and Life lost line readers take the shares and the level (src/line-conditions.js). Life lost is the client's source 11
// at the uses, 100 × (1 − current ÷ full Max Life).
function applyLifeBalance(state, balance, { tide = [] } = {}) {
  const lowShare = tide.length ? balance.notFullShare : balance.lowLifeShare;
  state.lifeBalance = { ...balance, lowLifeShare: lowShare, lowLifeRawShare: balance.lowLifeShare, tideOfTheStyx: tide };
  const percent = (share) => Math.round(share * 10000) / 100;
  state.life = lowShare >= 0.5 ? "low" : "full";
  state.lifeReason = `Life balance: ${balance.text}; ${tide.length ? `${tide.join(", ")}: "Non-Full Life state will be considered as Low Life", so Low Life on the ${percent(lowShare)}% of uses below 95% (record 523545)` : `Low Life (at most 35%) on ${percent(lowShare)}% of uses`}`;
  state.lifeLostPercent = balance.missingLifePercent;
  state.lifeLostReason = `${balance.missingLifePercent}% Life lost at your uses (the Life balance: current Life ${balance.useWeightedLifePercent}% of the full Max Life; sealed Life counts as Life lost)`;
}

// The Seething Spirit's casts of an Attack Main Skill as your Attack uses (Rehan audit F3; proven 2026-11-09, research/attack-life-consume-2026-11-09.md
// §3: its AI casts are untriggered instances and ghost 10100's config_ghost bytes 6 / 7 forward their use events to you): its casts in
// Berserk × the Berserk uptime, with the Main Skill's skill instances per use (a Combo cycle's steps). 2026-11-08 build audit gap 4.
function seethingSpiritAttackUses(rehan, resource) {
  const spirit = rehan?.spirit;
  if (!spirit?.active || !(spirit.usesInBerserk > 0)) return null;
  const main = (resource?.attackUses || []).find((use) => use.setupKey === spirit.mainSetupKey);
  if (!main) return null;
  return { setupKey: `${main.setupKey}:spirit`, name: `Seething Spirit (${main.name})`, usesPerSecond: spirit.usesInBerserk * (Number(rehan.rage?.uptime) || 0), stepsPerUse: main.stepsPerUse, from: "Seething Spirit casts in Berserk × uptime" };
}
// Every Seething Spirit cast, an Attack Main Skill or not (each raises 1000074 with the ghost's tag 6001190), for Ancestral Hate's
// "Seething Spirit consumes X% of current Life when using skills" (record 11461973 row 6; 2026-11-11 build audit G1).
function seethingSpiritUses(rehan, resource) {
  const attack = seethingSpiritAttackUses(rehan, resource);
  if (attack) return attack;
  const spirit = rehan?.spirit;
  if (!spirit?.active || !(spirit.usesInBerserk > 0)) return null;
  return { setupKey: `${spirit.mainSetupKey ?? "main"}:spirit`, name: "Seething Spirit", usesPerSecond: spirit.usesInBerserk * (Number(rehan.rage?.uptime) || 0), stepsPerUse: 1, from: "Seething Spirit casts in Berserk × uptime" };
}

// The one Max Energy Shield pool, rebuilt after the line resolver (G3d): kept off the state object, which the planner result carries.
const ENERGY_SHIELD_POOL_REBUILD = new WeakMap();
// The combat Armor and Evasion pools again with the held conditional bodies no engine reads (src/character-stats.js heldConditionalPoolExtra):
// "+N Evasion while Blur is active" (records 101010221 / 427747424) and "While Blur is active, +X% Defense" (884419904) at Blur's held share
// (reach census follow-up, 2026-11-25). Null when the line resolver holds none.
const DEFENSE_POOL_REBUILD = new WeakMap();
// The stat pool oracle (unification step 2, slice 2.1b; src/stat-pool.js observe, TLI_POOL_STATS=oracle only): what a read site after the
// line state needs to observe its stat (the stat-sheet totals, the level base, the stat seeds), kept off the line state, which the planner
// result carries, as the rebuild closures are. Never read by a figure.
const STAT_ORACLE_INPUTS = new WeakMap();
// The skill level oracle's query (§3.13): the skill's tags as game tag ids and the role tags src/recipe-hit-layers.js skillLevelFromFacts
// reads (Active for an active-role skill and an active-slot Magus, Main Skill on the Main Skill, Support for a support; a skill whose stone
// carries the Minions tag 6000340 carries Minion: "+N Minion Skill Level" raises only those, user decision 2026-11-30,
// src/skill-level-bonuses.js withStoneLevelTags).
function levelQueryTags(skill) {
  const ids = new Set((skill.tags || []).map((tag) => SKILL_TAG_IDS[tag]).filter(Boolean));
  if (skill.role === "support") ids.add(SKILL_TAG_IDS.Support);
  else if (skill.role !== "aura" || skill.activeSlotMagus === true) ids.add(SKILL_TAG_IDS.Active);
  if (skill.isMainSkill ?? skill.role === "main") ids.add(SKILL_TAG_IDS["Main Skill"]);
  if ((skill.tags || []).includes("Minion") || stoneCarriesMinionTag(skill)) ids.add(SKILL_TAG_IDS.Minion);
  return [...ids];
}
// A skill level read site (src/skill-level-bonuses.js skillLevelBonus): its contributions (the level walk's own list: gear items' modifiers,
// talent clauses, slates, pacts, the gated levels) against the record view's field 2006400 writes the skill's query admits.
function observeSkillLevel(statPool, site, skill, bonus, list) {
  if (!statPool || !bonus) return;
  statPool.observe("skillLevel", site, bonus.total, { list, query: { mine: levelQueryTags(skill) }, mods: [1], entries: (bonus.contributions || []).map((item) => ({ source: item.name, text: item.text, value: item.levels, mod: 1 })), total: "sum" });
}
// A Command read site (src/minion-cores.js commandState): Command per second (attr 3620, its sources) and Return Speed (attr 3621 mod 3, the
// summed percent behind its returnScale, rounded there to 4 decimals). Max Command (field 2600620) is not exposed by the reader.
// Slice 2.12 (unification step 2; src/stat-pool.js statAt): the combat Movement Speed's held part after the line resolver, from its four producers:
// "held" (conditionalMovementSpeed's walk), "auraBuff" (an active Aura's own Movement Speed), "combatBuff" (Rehan's held Movement Speed, then an
// Empower buff's part-time Movement Speed). The reduction is the one the site always ran: the held increased sum at 3 dp and the product of
// its additional factors (src/character-stats.js movementSpeedFromSources), then each later part added and rounded to 3 dp in turn.
function heldMovementFrom(held, aura, combat) {
  const out = movementSpeedFromSources([...held]);
  for (const item of [...aura, ...combat]) { out.sources.push(item); out.percent = Math.round((out.percent + item.value) * 1000) / 1000; }
  return out;
}
const MOVEMENT_LAYERS = [["held", "held"], ["auraBuff", "aura"], ["combatBuff", "combat"]];
const movementReadings = (lists) => MOVEMENT_LAYERS.flatMap(([layer, key]) => (lists[key] || []).map((item) => ({ line: { source: item.source ?? null, text: item.text ?? null }, entry: { layer, value: item.value, additional: Boolean(item.additional), aura: Boolean(item.aura), hero: Boolean(item.hero), empower: Boolean(item.empower) } })));
function heldMovementAt(pool, lists) {
  if (!pool) return heldMovementFrom(lists.held, lists.aura, lists.combat);
  for (const [layer, key] of MOVEMENT_LAYERS) pool.register("movementSpeed", layer, [...lists[key]], { key: "postResolver" });
  return statAt(pool, "movementSpeed", "postResolver", {
    legacy: () => heldMovementFrom(lists.held, lists.aura, lists.combat),
    pooled: () => { const read = Object.fromEntries(MOVEMENT_LAYERS.map(([layer, key]) => [key, pool.read("movementSpeed", { layers: [layer] }).items])); return { value: heldMovementFrom(read.held, read.aura, read.combat), readings: movementReadings(read) }; }
  });
}
// Slice 2.15 (unification step 2; src/stat-pool.js statAt): the support conditions' build-level Skill Area from its producers' layers, reduced as the
// site always reduced them: the sheet's increased Skill Area as is; the combined additional factor = the sheet's additional × each held additional
// line's factor in order; the combat list = combatBuff, then the held increased lines (marked "(held)"), then auraBuff.
function supportSkillAreaFrom(sheet, sheetAdditional, combat, held, aura) {
  const factor = (Number(sheetAdditional) || 1) * (held.additional || []).reduce((product, item) => product * (1 + item.value / 100), 1);
  return { skillAreaPercent: sheet, skillAreaAdditionalFactor: factor, combatSkillArea: [...combat, ...(held.increased || []).map((item) => ({ source: item.source, value: item.value, text: `${item.text} (held)` })), ...aura] };
}
const skillAreaReadings = ({ combat, held, aura }) => [
  ...combat.map((item) => ({ line: { source: item.source ?? null, text: item.text ?? null }, entry: { layer: "combatBuff", value: item.value } })),
  ...["increased", "additional"].flatMap((bucket) => (held[bucket] || []).map((item) => ({ line: { source: item.source ?? null, text: item.text ?? null }, entry: { layer: "held", bucket, value: item.value } }))),
  ...aura.map((item) => ({ line: { source: item.source ?? null, text: item.text ?? null }, entry: { layer: "auraBuff", value: item.value } }))];
function supportSkillAreaAt(pool, { sheet, sheetAdditional, combat, held, aura }) {
  const heldLists = { increased: held.increased || [], additional: held.additional || [] };
  if (!pool) return supportSkillAreaFrom(sheet, sheetAdditional, combat, heldLists, aura);
  pool.register("skillArea", "combatBuff", [...combat], { key: "supportConditions" });
  pool.register("skillArea", "held", { increased: [...heldLists.increased], additional: [...heldLists.additional] }, { key: "supportConditions" });
  pool.register("skillArea", "auraBuff", [...aura], { key: "supportConditions" });
  return statAt(pool, "skillArea", "supportConditions", {
    legacy: () => supportSkillAreaFrom(sheet, sheetAdditional, combat, heldLists, aura),
    pooled: () => {
      const read = { combat: pool.read("skillArea", { layers: ["combatBuff"] }).items, held: (({ increased, additional }) => ({ increased, additional }))(pool.read("skillArea", { layers: ["held"] })), aura: pool.read("skillArea", { layers: ["auraBuff"] }).items };
      return { value: supportSkillAreaFrom(sheet, sheetAdditional, read.combat, read.held, read.aura), readings: skillAreaReadings(read) };
    }
  });
}
function observeCommand(statPool, site, list, command) {
  if (!statPool || !command) return;
  statPool.observe("command", site, command.perSecond, { list, mods: [1], entries: (command.sources || []).map((item) => ({ ...item, mod: 1 })) });
  statPool.observe("commandReturnSpeed", site, (Number(command.returnScale) - 1) * 100, { list, mods: [3], total: "increased", tolerance: 0.01, note: "the reader's returnScale is rounded to 4 decimals" });
}
// An active Aura's own Evasion (Nimbleness / Precise: Nimbleness: "+X Evasion" and "+X% additional Evasion", already at its Aura Effect) in
// the combat Evasion pool, as Precise: Steadfast's Armor reaches the combat Armor and the Effective HP view reads both (indirect-stat
// remediation F8, 2026-11-22).
function auraEvasionExtra(auraEntries, activeNames) {
  const flat = [], additional = [];
  for (const entry of auraEntries) {
    if (!activeNames.has(entry.name)) continue;
    const value = Number(entry.effectiveEffects?.evasion), percent = Number(entry.effectiveEffects?.additionalEvasionPercent);
    if (Number.isFinite(value) && value) flat.push({ source: `${entry.name} (Aura)`, text: `${value > 0 ? "+" : ""}${value} Evasion`, value });
    if (Number.isFinite(percent) && percent) additional.push({ source: `${entry.name} (Aura)`, text: `${percent > 0 ? "+" : ""}${percent}% additional Evasion`, value: percent });
  }
  return { flat, additional };
}
function buildLineConditionState({ state, requestedConditions, conditions, lowResources, aura, block, mechanics, curseLimit, modifierTexts, equipment, activeNames, setups, resolvedMain, skillHitSources, talentSlate, pact, heroMemories, earlyBlessings = null, damageSources = [], countLevelOf = (setupKey, level) => level, debuffHitRates = null, yougaMainKey = null, yougaBlockedTangles = [], talentPanels = [], resistances = null, remainingEnergy = 0, nonExclusiveSupports = 0, tangles = null, dealtBySetup = null, lineIntake = null, statPool = null, statReader = null, speedOracle = false, holderSetups = null, mobilityPresses = null, soldierArenaAuraEffectPercent = 0, standStillBreak: standStillBroken = null }) {
  // Hero trait audit B2 (2026-10-19): the build-wide "+X% Knockback distance" lines (Endless Frenzy's per-1% count; lines scoped
  // "for the supported skill" or to a skill are not counted: provisional).
  const knockbackDistanceSources = modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).map((line) => ({ line, match: normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(/^([+-]?\d+(?:\.\d+)?)% Knockback distance$/i) })).filter((item) => item.match).map(({ line, match }) => ({ source: line.source, text: line.text, value: Number(match[1]) * (line.multiplier ?? 1) }));
  const weapon = calculateWeaponAttack({ equipment, disabledSlots: state.disabledEquipmentSlots, modifierTexts, intake: lineIntake });
  // The speed / crit oracle (TLI_POOL_SPEED=oracle; src/speed-pool.js, unification step 3 slice 3.0b): before the held buffs exist.
  if (speedOracle) observeWeapon("weapon:lineState", weapon, { list: modifierTexts, lineState: true, note: "the line state's weapon read: before the line resolver and the held buffs" });
  const held = [weapon.mainHand?.type, weapon.offHand?.type].filter(Boolean);
  const beam = activeNames.has("Scorching Beam");
  const attackMain = skillHitSources.find((source) => source.setupKey === resolvedMain?.setupKey && source.profile.weaponScaling);
  // Slice 3.5 (src/speed-pool.js castRateHandle): under TLI_POOL_SPEED=pool / oracle the cast-rate ledger's terms go through the pass pool
  // (`statReader` here: the always-made pool) and are read back; both line-state reads keep their keys-only inputs.
  const speedFactor = (() => { const rate = scorchingBeamCastRate({ talentSlate, equipment, pact, speedPool: castRateHandle(statReader, "castRate:lineState") }); if (speedOracle) observeCastRate("castRate:lineState", { talentSlate, equipment, pact }, rate, { list: modifierTexts, heroMemories, memory: false, setup: resolvedMain, isMain: true, lineState: true, note: "keys only: no recipe adjuster, resolver lines, Blessing or Aim, before the held buffs exist (the second reading phase a keeps)" }); return rate.baseRate > 0 ? rate.castsPerSecond / rate.baseRate : 1; })();
  const mainUsesPerSecond = beam ? scorchingBeamCastRate({ talentSlate, equipment, pact, speedPool: castRateHandle(statReader, "castRate:lineStateMainUses") }).castsPerSecond
    : attackMain ? weapon.attackSpeed?.factor || 0
    : resolvedMain && activeNames.has(resolvedMain.name) ? speedFactor : 0;
  // The static held conditional stat bodies (src/static-held-stats.js; F1, 2026-11-22): a per-stat or held-weapon line whose body no damage
  // reader takes joins the stat pools every reader of the line state uses. Its condition reads the sheet's main stats and the weapons.
  // Slice 2.4 (src/stat-pool.js sheetAt): both sheets through the pass pool's sheet() under TLI_POOL_STATS=pool, compared under oracle.
  const sheetPlanner = { state, heroMemories, equipment };
  const sheetTotals = sheetAt(statReader, "lineState", { list: modifierTexts, planner: sheetPlanner, legacy: () => characterStatTotals({ modifierTexts, state, heroMemories, equipment }, { intake: lineIntake }) });
  // Equipped active skills by tag, for "For every Active <Type> Skill equipped" (Keen Intellect; game node 208 counts the equipped
  // skills with the tag; core audit batch B2): enabled skill-board setups, supports and passive skills left out. Read by the static fold
  // (its Defensive Max Mana clause) and the line state below.
  const equippedSkillsByTag = Object.fromEntries(["Empower", "Curse", "Mobility", "Defensive", "Warcry", "Synthetic Troop"].map((tag) => [tag, [...new Set(setups.filter((setup) => setup.enabled !== false && setup.role !== "support" && !(setup.tags || []).includes("Passive") && (setup.tags || []).includes(tag)).map((setup) => setup.name))]]));
  const staticHeld = staticHeldStatLines(modifierTexts, { stats: Object.fromEntries(["strength", "dexterity", "intelligence"].map((key) => [key, Number(sheetTotals.byKey[key]?.value) || 0])), weapon: { dualWielding: weapon.dualWielding, shield: weapon.offHand?.hands === "shield" }, equippedSkillsByTag });
  const statTotals = staticHeld.lines.length ? sheetAt(statReader, "lineState.staticHeld", { list: modifierTexts, extraLines: staticHeld.lines, planner: sheetPlanner, legacy: () => characterStatTotals({ modifierTexts, state, heroMemories, equipment }, { extraLines: staticHeld.lines, intake: lineIntake }) }) : sheetTotals;
  const statsByKey = statTotals.byKey;
  // Max Mana / Max Life pools with the level base (src/effective-hp.js rule), for "per 100 Max Mana owned" lines (chunk 3).
  const characterLevelForPools = buildCharacterLevel(state).level;
  const stat = (key) => Number(statsByKey[key]?.value) || 0;
  // Max Life / Max Mana with the per-attribute lines ("+1 Max Life per 5 Strength", "+1 Mana per 6 Intelligence": node 114 flat
  // writes from the stat total, linear; src/effective-hp.js perAttributePoolLines), as the Effective HP view and the Energy Shield
  // pool read them (indirect-stat remediation F2, 2026-11-22): every reader of the line state's Max Life / Max Mana takes them.
  // Slice 2.4 (src/stat-pool.js perAttributePoolAt): under TLI_POOL_STATS=pool the per-attribute lines are the pass pool's selection (its
  // memoised "perAttributePool" producer), compared under oracle; the legacy reading runs only under oracle (or with no pool).
  let perAttributeLegacy = null;
  const perAttributePools = () => (perAttributeLegacy ??= perAttributePoolLines(modifierTexts, statTotals));
  const maxLifePool = perAttributePoolAt(statReader, "maxLife", "lineState.stats", { list: modifierTexts, totals: statTotals, legacyPools: perAttributePools, reduce: (flat) => resourcePool(statTotals, "maxLife", baseLife(characterLevelForPools), { extra: { flat } }) }).value;
  const maxManaPool = perAttributePoolAt(statReader, "maxMana", "lineState.stats", { list: modifierTexts, totals: statTotals, legacyPools: perAttributePools, reduce: (flat) => resourcePool(statTotals, "maxMana", baseMana(characterLevelForPools), { extra: { flat } }) }).value;
  // Slice 2.5 (src/stat-pool.js layeredStatAt): the combat Evasion pool's producer layers. "auraBuff": an active Aura's own Evasion
  // (auraEvasionExtra, at its Aura Effect), registered once here (under oracle and pool); the rebuild below adds the "held" layer.
  statReader?.register("evasion", "auraBuff", auraEvasionExtra(aura?.entries || [], activeNames), { key: "lineState" });
  const combatEvasion = layeredStatAt(statReader, "evasion", "lineState.stats", { layers: ["auraBuff"], legacy: () => resourcePool(statTotals, "evasion", baseEvasion(characterLevelForPools), { defense: true, extra: auraEvasionExtra(aura?.entries || [], activeNames) }), reduce: (extra) => resourcePool(statTotals, "evasion", baseEvasion(characterLevelForPools), { defense: true, extra }) }).value;
  // Slice 2.12 (src/stat-pool.js layeredStatAt): Movement Speed before the line resolver is the sheet layer only (no producer layer: the held
  // conditional, Aura, Rehan and Empower parts join after the resolver, heldMovementAt below). Wind Stalker, Red Shoes, Carino's Deflection and
  // Sage's Tumbleweed Seed read this figure (finding P3 kept: the combat figure differs on 27 of 39 states).
  const preMovementOf = () => ({ percent: stat("movementSpeed"), additionalFactor: Number(statsByKey.movementSpeed?.additional) || 1 });
  const preMovement = layeredStatAt(statReader, "movementSpeed", "lineState.pre", { legacy: preMovementOf, reduce: preMovementOf });
  // Slice 2.15 (src/stat-pool.js layeredStatAt): Skill Area in the line state is the sheet layer only (its increased sum and additional factor):
  // the stats Youga's, Rehan's and the support conditions read (Uncontrolled Anger's areaToBurst among them: finding P4 kept).
  const sheetSkillAreaOf = () => ({ percent: stat("skillArea"), additional: statsByKey.skillArea?.additional });
  const sheetSkillArea = layeredStatAt(statReader, "skillArea", "lineState.stats", { legacy: sheetSkillAreaOf, reduce: sheetSkillAreaOf });
  // Max Energy Shield: one pool with the defence view (src/effective-hp.js energyShieldPoolExtra: the per-attribute lines and the active
  // Auras' Energy Shield buffs; 10 T claim audit G3b, 2026-11-09), for Barrier Burst's Shield and every combat reader below.
  // Slice 2.6 (src/effective-hp.js energyShieldPoolAt): the per-attribute lines, the auraBuff and held layers from the pass pool under
  // TLI_POOL_STATS=pool, compared under oracle.
  const maxEnergyShieldPool = energyShieldPoolAt(statReader, "lineState.stats", { modifierTexts, totals: statTotals, auraEntries: aura?.entries || [], reduce: (extra) => resourcePool(statTotals, "maxEnergyShield", 0, { defense: true, extra }) }).value;
  // Rebuilt once the line resolver has run (the held conditional lines, G3d): src/planner.js after conditionalMovementSpeed.
  const maxEnergyShieldPoolWith = (lineEffects) => {
    const value = energyShieldPoolAt(statReader, "rebuild", { modifierTexts, totals: statTotals, auraEntries: aura?.entries || [], lineEffects, skipKeys: STATIC_HELD_KEYS, reduce: (extra) => resourcePool(statTotals, "maxEnergyShield", 0, { defense: true, extra }) }).value;
    // Oracle (§3.5): the rebuild with the held conditional Energy Shield lines.
    if (statPool) statPool.observe("maxEnergyShield", "rebuild", value, { list: modifierTexts, sheet: statTotals, defense: true, extra: energyShieldPoolExtra({ modifierTexts, totals: statTotals, auraEntries: aura?.entries || [], lineEffects, skipKeys: STATIC_HELD_KEYS }), playerBuffs: oracleLineState?.playerBuffs ?? null, stats: oracleSeeds() });
    return value;
  };
  // The oracle's inputs (TLI_POOL_STATS=oracle): the stat seeds its conversions read (the sheet's main stats) and the line state, whose
  // unit buff set the line resolver replaces with its copy (src/line-effects.js), read by the rebuilds after it.
  const oracleSeeds = () => ({ strength: stat("strength"), dexterity: stat("dexterity"), intelligence: stat("intelligence") });
  let oracleLineState = null;
  const lifeStructural = Boolean(lowResources.lowLife), manaStructural = Boolean(lowResources.lowMana);
  const lifeAssumed = !lifeStructural && requestedConditions.lowLifeAssumed === true;
  const manaAssumed = !manaStructural && requestedConditions.lowManaAssumed === true;
  const lifeRemaining = Math.max(0, aura.lifeRemainingPercent ?? 100);
  const manaRemaining = Math.max(0, aura.manaRemainingPercent ?? 100);
  // Your unit buff set (W9 step 2, 2026-11-03; src/unit-buff-set.js): the early Blessing pass, the active Auras, the Empower skills on the
  // board, the combat Armor and block buffs, Barrier and the own-side counts (Minions, Spirit Magi). The combat pass puts its held buffs
  // on it (src/line-effects.js); the readers of these states query it (TLI_BUFF_SET=off runs the old fields below).
  const playerBuffs = createPlayerBuffSet();
  putBlessings(playerBuffs, earlyBlessings);
  putAuras(playerBuffs, aura.entries || [], activeNames);
  const empowerSkillsOnBoard = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Empower")).map((setup) => setup.name);
  putEmpowerBuffs(playerBuffs, { skills: empowerSkillsOnBoard });
  // The Focus buffs (src/build-mechanics.js collectFocusBuffs: the board Focus skills' own buffs and the granted Precise ones, game records
  // 10440–10481) with their level and Focus Buff Effect.
  { const focus = collectFocusBuffs({ setups, activeNames, modifierTexts }); putFocusBuffs(playerBuffs, [...focus.buffs].map(([name, entry]) => ({ name, level: entry.level, effectPercent: focus.effectPercent, granted: !entry.board, source: entry.board ? `${name}: Focus buff` : `${name} Buff (${entry.source})` }))); }
  const armorInCombat = combatArmor({ statTotals, auraEntries: aura?.entries || [], activeNames, setups, modifierTexts, state, requestedConditions, followerSelection: followerSelection(state), blessingStacks: Object.fromEntries((earlyBlessings?.entries || []).map((entry) => [entry.name, entry.stacks])), playerBuffs, statReader, townAuraEntries: modifierTexts.some((line) => armorGateClause(line.text)) ? aura?.town?.entries || [] : null });
  putArmorBuffs(playerBuffs, armorInCombat);
  putBlock(playerBuffs, { attack: block.attackChance || 0, spell: block.spellChance || 0 });
  putBarrier(playerBuffs, Boolean(conditions.barrier));
  // The Minions out, and of them the Synthetic Troop Minions (the troop summons' and modules' Minions, game tag 6000320; Haze's "per
  // Synthetic Troop Minion you own", affix 549333 GetMinionCount on that tag).
  const { minionsOut, troopMinionsOut } = (() => { const levels = new Map(); for (const source of damageSources) { if (source.status !== "modeled" || source.profile?.engine !== "minion") continue; const level = countLevelOf(source.setupKey, setups.find((setup) => setup.setupKey === source.setupKey)?.effectiveLevel ?? 20); levels.set(source.profile.minionKey, Math.max(levels.get(source.profile.minionKey) || 0, level)); } let total = 0, troops = 0; for (const [key, level] of levels) { const count = minionCountOut(MINION_PROFILES[key], level, modifierTexts, { troopMaxMinions: (requestedConditions?.troopMaxMinions ?? requestedConditions?.moduleMaxMinions) !== false, halveTroops: Boolean(troopHalvingSource({ setups, activeNames })) }); total += count; if (TROOP_FAMILIES.includes(MINION_PROFILES[key]?.family)) troops += count; } return { minionsOut: total, troopMinionsOut: troops }; })();
  const magusSetups = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && /^Summon \w+ Magus$/.test(setup.name));
  // G1 (2026-11-10): each summon's own Origin effect from its supports (Precise: Superpower, Friend of Spirit Magi; src/origin-of-spirit-magus.js).
  const magusTypes = new Set(magusSetups.map((setup) => setup.name)).size;
  const spiritMagusSummons = magusSetups.map((setup) => { const originEffect = summonOriginEffect(setup, { magusTypes }); return { name: setup.name, level: setup.effectiveLevel ?? setup.baseLevel ?? 20, ...(originEffect.sources.length ? { originEffect } : {}) }; });
  playerBuffs.setLevel("Minions", minionsOut).setLevel("Synthetic Troop Minions", troopMinionsOut).setLevel("Spirit Magi", spiritMagusSummons.length);
  const lifeLost = lifeLostState({ lifeRemaining, lifeAssumed, modifierTexts, setups, activeNames, statsByKey, regainEvents: requestedConditions.regainEvents !== false, anyHit: Boolean(beam) || skillHitSources.length > 0 });
  const lineState = {
    playerBuffs,
    // Selena (Dance of the Deep): The Paradise I Curse curses enemies inside an active Main Terra Skill (src/selena-dance.js).
    cursed: curseLimit.active.length > 0 || mechanics.curses.active.length > 0 || modifierTexts.some((line) => /Curse upon dealing damage|are cursed by/i.test(line.text)) || resolveDanceOfTheDeep({ state, modifierTexts, resolvedMain, activeNames }).cursed,
    // Curse skills on the dummy (active curse-role setups the curse limit keeps, plus gear-triggered curses), for lines keyed
    // to one curse ("Inflicts Cold Infiltration on enemies cursed by Biting Cold", Broken Dream; src/combat-states.js, 2026-10-18).
    curseSkillNames: [...setups.filter((setup) => isCurseSkill(setup) && setup.enabled !== false && activeNames.has(setup.name)).map((setup) => setup.name), ...(mechanics.curses.active || []).map((curse) => curse?.name ?? curse).filter((name) => typeof name === "string")],
    // Life sealed (aura reservations), for "for every N% Life sealed" lines (Drenched Hem; src/line-conditions.js perLifeSealed).
    lifeSealedPercent: Math.max(0, 100 - lifeRemaining),
    enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyAilmentTypeCount: mechanics.enemyAilments.count,
    // The dummy's unit buff set (src/unit-buff-set.js, W8 step 1, 2026-11-03): the readers of the Ignited / Traumatized states and the
    // ailment counts query it. A copy, so the combat pass's adds (Frozen from a deemed Frostbite Rating) stay with this state, as its
    // push onto `enemyAilments` does.
    enemyBuffs: mechanics.enemyAilments.set.clone(),
    // The ailments you inflict yourself (wiring audit W2 gap 6, 2026-11-03): not the follower's or your Minions' (their events go to their
    // own rows), for the "inflicted recently" / "when inflicting" readers (1000150 / 1000160).
    ownAilments: mechanics.enemyAilments.types.filter((type) => !type.byMinions && !type.byFollower).map((type) => type.name),
    // The ailments you inflict yourself (the list above also holds those only your Minions keep on the dummy, src/minion-ailment-types.js),
    // for the "when inflicting" readers; and each Minion-held ailment's uptime share, for readers that settle a share.
    enemyAilmentsInflicted: mechanics.enemyAilments.types.filter((type) => !type.byMinions).map((type) => type.name),
    enemyAilmentUptime: Object.fromEntries(mechanics.enemyAilments.types.filter((type) => type.byMinions).map((type) => [type.name, type.uptime])),
    // The source that keeps each ailment on the dummy (the first one the enemy-ailment model found), for source lines' badges.
    enemyAilmentSources: Object.fromEntries(mechanics.enemyAilments.types.map((type) => [type.name, type.source])),
    // Gemma (hero trait audit B3; src/hero-trait-modules.js): which source keeps the dummy Frostbitten (Blooming Frost Flower's
    // extra pulses: another source on hit fires them every 2 s) and the build's Curse Effect (Banquet of Bliss's Scorch).
    frostbiteSource: mechanics.enemyAilments.types.find((type) => type.name === "Frostbite")?.source || null,
    curseEffectPercent: mechanics.curses?.effectPercent || 0,
    singleEnemy: true,
    weaponTypes: held,
    weapon: { dualWielding: weapon.dualWielding, twoHanded: weapon.twoHanded, shield: weapon.offHand?.hands === "shield", uniqueTypes: weapon.dualWielding ? new Set(held).size : 0, unarmed: Boolean(weapon.unarmed), offHandEmpty: !weapon.offHand, types: held },
    lifeRemainingPercent: lifeRemaining, manaRemainingPercent: manaRemaining,
    moving: conditions.moving, nearTarget: conditions.nearTarget, ...(Number.isFinite(conditions.distantMeters) ? { distantMeters: conditions.distantMeters } : {}),
    life: lifeStructural || lifeAssumed ? "low" : "full", lowLifeAssumed: lifeAssumed,
    lifeReason: lifeStructural ? `${Math.round(lifeRemaining * 100) / 100}% Life left after sealing` : lifeAssumed ? "Low Life chosen by the Life group (best case)" : lifeRemaining >= 95 ? "Full Life: the dummy does not attack" : `${Math.round(lifeRemaining * 100) / 100}% Life left after sealing`,
    // Life lost ("for every 1% Life lost", Desperation, Recklessness): the client's missing-Life stat, source 11 at 0x141f623c0, is
    // 100 × (1 − current Life ÷ full Max Life), so sealed Life counts as Life lost (user decision 2026-11-05, superseding the 2026-10-15
    // rule; research/rosa-build-followups-2026-11-05.md §1). Current Life is the unsealed share less a self-drain's held dip (Ghost
    // Slaughter, refilled by Regain: lifeLostState); under the Life group's Low Life assumption it is at most the 35% threshold.
    lifeLostPercent: lifeLost.percent,
    lifeLostReason: lifeLost.reason,
    lifeLostDrain: lifeLost.drain,
    // Whether a "per 1% Life lost" line or support reads Life lost (the drain's badge: In calc only with one).
    lifeLostReaders: modifierTexts.some((line) => /\bLife lost\b/i.test(String(line.text ?? ""))) || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support.enabled !== false && /\bLife lost\b/i.test([...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""].join("\n")))),
    mana: manaStructural || manaAssumed ? "low" : "full",
    manaReason: manaStructural ? `${Math.round(Math.max(0, aura.manaRemainingPercent ?? 100) * 100) / 100}% Mana left after sealing` : manaAssumed ? "Low Mana chosen by the Mana group (best case)" : manaRemaining >= 95 ? "Full Mana" : `${Math.round(manaRemaining * 100) / 100}% Mana left after sealing`,
    canCrit: beam || skillHitSources.some((source) => !source.profile.weaponScaling || weapon.crit.chancePercent > 0),
    // A skill's built-in Reap is your Reap too (trigger 1000032; wiring audit W2 gap 4, 2026-11-03: Wilting Beam's Reap at max channeled
    // stacks for "if you have landed a Critical Strike or Reaped in the last 8s").
    hasReaping: collectAllReapingSources(modifierTexts).length > 0 || cycleResistReaps(modifierTexts, resolvedMain, activeNames) || damageSources.some((source) => source.status === "modeled" && source.profile?.builtInReaping && activeNames.has(source.name)) || (state.hero.selectedHeroId === "youga-spacetime-elapse" && modifierTexts.some((line) => /^When dealing damage to enemies in Twisted Spacetime, Reaps /i.test(String(line.text ?? "").trim()))),
    // Youga – Spacetime Illusion / Elapse (hero trait audit B4; src/hero-trait-modules.js): Cooldown Recovery Speed for Me and
    // Myself (the stat sheet's increased total; plain build-wide "additional" lines summed), the character's increased Cast Speed
    // on the stat sheet (Make it Quick before the hit pass), damage over time on the dummy (Twisted Spacetime's cast) and whether
    // the Main Skill can Spell Burst (Telepathy Expert). The hit pass's rates arrive as `yougaSpacetime` (hitRateFacts.youga).
    cooldownRecoverySpeedPercent: stat("cooldownRecoverySpeed"),
    skillEffectDurationPercent: stat("skillEffectDuration"),
    // Keyword 626: the Spacetime Illusion uses Spell Skills only, never Channeled or Summon Skills.
    illusionMainBlock: (() => { const tags = resolvedMain?.tags || []; return !resolvedMain ? null : !tags.includes("Spell") ? `${resolvedMain.name} is not a Spell Skill` : tags.includes("Channeled") ? `${resolvedMain.name} is a Channeled Skill` : tags.includes("Summon") ? `${resolvedMain.name} is a Summon Skill` : null; })(),
    additionalCooldownRecoverySpeedPercent: modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).reduce((sum, line) => { const match = normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(/^([+-]?\d+(?:\.\d+)?)% additional Cooldown Recovery Speed$/i); return sum + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0),
    castSpeedStatPercent: stat("castSpeed"),
    dealsDamageOverTime: (enemyBuffSet(mechanics.enemyAilments)?.holds("DotAilment", { by: BY_YOU }) ?? mechanics.enemyAilments.types.filter((type) => !type.byMinions && !type.byFollower).some((type) => ["Ignite", "Trauma", "Wilt"].includes(type.name))) || damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "skill-dot" && activeNames.has(source.name)) || skillHitSources.some((source) => skillHitDotComponents(source.profile).length > 0),
    // Physical Damage the player deals (Ferocity's "when dealing Physical Damage"; gear affix batch D): a modeled hit with a Physical part
    // after its own conversion, a Physical skill DoT, or Trauma on the dummy.
    dealsPhysicalDamage: skillHitSources.some((source) => sourceDealtTypes(source, dealtBySetup).includes("Physical")) || damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "skill-dot" && source.profile.damageType === "Physical" && activeNames.has(source.name)) || (enemyBuffSet(mechanics.enemyAilments)?.holds("Trauma", { by: BY_YOU_OR_FOLLOWER }) ?? mechanics.enemyAilments.types.filter((type) => !type.byMinions).some((type) => type.name === "Trauma")),
    cooldownSkillActive: skillHitSources.some((source) => (skillHitTiming(source.profile)?.cooldownSeconds || 0) > 0),
    mainCanSpellBurst: Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Spell")) && modifierTexts.some((line) => /^\+\d+ Max Spell Burst$/i.test(String(line.text ?? "").trim())),
    channeledMain: beam || Boolean(resolvedMain?.tags?.includes("Channeled") && activeNames.has(resolvedMain.name)),
    // Skill-built buffs start at 0 (user rule 2026-12-17; no switch since): the own-stack readers not yet built cast by cast in the windows
    // (channelMax, Throne, Rapid Sweep's Gale, Harmonious Field, Prairie Fire, own-buff stacks) hold their cap (an internal reading; their
    // functions keep a cold option for the unit tests).
    prebuiltSelfBuffs: true,
    // Hit by an enemy recently: best case by the user's decision (2026-10-12), switched with Blocked recently.
    hitRecently: requestedConditions.blockedRecently !== false,
    // Regain events (src/regain-model.js, 2026-10-14; settled in src/combat-states.js): the Regain stat totals and the
    // self-drain texts of the enabled supports on active skills (Recklessness).
    regainInputs: {
      stats: { lifeRegain: statsByKey.lifeRegain, energyShieldRegain: statsByKey.energyShieldRegain, lifeRegainInterval: statsByKey.lifeRegainInterval, energyShieldRegainInterval: statsByKey.energyShieldRegainInterval },
      // The Life balance (src/life-balance.js, 2026-11-11 build audit G4) also reads the Restoration Over Time share and Life Regeneration.
      balanceStats: { lifeRegain: statsByKey.lifeRegain, lifeRegainInterval: statsByKey.lifeRegainInterval, energyShieldRegainInterval: statsByKey.energyShieldRegainInterval, "game:regainToRestorationOverTime": statsByKey["game:regainToRestorationOverTime"],
        regenerationPercent: stat("game:lifeRegenerationPercent"), regenerationFlat: stat("game:lifeRegeneration"), regenerationSpeedPercent: stat("lifeRegenerationSpeed") + armorGatedPercent(modifierTexts, "Life Regeneration Speed", armorInCombat.value), regenerationSpeedAdditional: Number(statsByKey.lifeRegenerationSpeed?.additional) || 1 },
      supportDrains: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name)).flatMap((setup) => (setup.supports || []).filter((support) => support.enabled !== false).flatMap((support) => (support.effects || []).filter((text) => /of current (?:Life|Energy Shield)(?: and (?:Life|Energy Shield))? will be consumed/i.test(String(text))).map((text) => ({ source: `${support.name} (${setup.name})`, skill: setup.name, text: String(text) }))))
    },
    // Recently moved (Rushed) and after using a Mobility Skill: best-case assumptions held in both movement choices (user rule
    // 2026-10-14), switched by the movedRecently / mobilitySkillUsed conditions; Mobility needs one on the skill board.
    movedRecently: requestedConditions.movedRecently !== false,
    mobilitySkillUsed: requestedConditions.mobilitySkillUsed !== false,
    hasMobilitySkill: mobilitySkillNames(holderSetups || setups).length > 0 || Boolean(mobilityPresses),
    mobilitySkillNames: mobilitySkillNames(holderSetups || setups).length ? mobilitySkillNames(holderSetups || setups) : mobilityPresses?.names || [],
    ...(mobilityPresses ? { mobilityPresses } : {}),
    // A Mobility press that moves you breaks standing still (src/standing-still-break.js): the "while standing still" lines read it.
    ...(standStillBroken ? { standStillBreak: standStillBroken } : {}),
    // The planner's "broken" passes (src/standing-still-break.js): true, every standing-still effect off, as during a Mobility press that moves
    // you; "after", only the lines that take time to come back (a Wait, a ramp), as just after it.
    ...(conditions.standStillBroken ? { standStillBroken: conditions.standStillBroken } : {}),
    // The Mobility skills that are Attacks too (with their supports' tag changes), for a line that needs one: Banishment: Shadow Strike's "after
    // casting an Attack Mobility Skill" (affix 151352640, trigger 1000069 on [Mobility, Attack]). Absent on a build without such a line.
    ...(modifierTexts.some((line) => /after casting an Attack Mobility Skill$/i.test(String(line.text ?? "").trim())) ? { attackMobilitySkillNames: [...new Set((holderSetups || setups || []).filter((setup) => setup.enabled !== false && setup.role !== "support" && isAttackMobility(skillTagsWithSupportChanges(setup.tags || [], setup))).map((setup) => setup.name)), ...(mobilityPresses?.attackNames || [])] } : {}),
    // Legendary Soldier Spectacles' Arena (src/soldier-arena.js, read in src/combat-states.js; user request 2026-12-05): your damage besides the
    // Mobility skills' own (the beam, skill hits, skill damage over time: all of it takes Renown's additional damage), the Mobility skill's press interval when its cooldown is known (the Split header's, else the Skill
    // use's set rate; none: pressed on the Renown window) and Renown's Aura Effect scale (its buff carries the Aura tag: the global pool).
    // Present only on a build with the Arena line.
    ...(modifierTexts.some((line) => line.origin !== "derived" && /^Creates an Arena after using a Mobility Skill\. Interval/i.test(String(line.text ?? "").trim())) ? { soldierArena: (() => {
      const mobilitySetups = (holderSetups || setups).filter((setup) => setup && setup.enabled !== false && setup.role !== "support" && activeNames.has(setup.name) && skillTagsWithSupportChanges(setup.tags || [], setup).has("Mobility"));
      const cooldowns = mobilitySetups.map((setup) => Number(skillTimingSs13[setup.name]?.cooldown) || 0).filter((value) => value > 0);
      const pressSeconds = mobilityPresses?.usesPerSecond > 0 ? 1 / mobilityPresses.usesPerSecond : cooldowns.length ? Math.min(...cooldowns) : null;
      const damaging = [...(skillHitSources || []), ...(damageSources || []).filter((source) => source.status === "modeled" && source.profile?.engine === "skill-dot")];
      const damageReaders = [...new Set([...(activeNames.has("Scorching Beam") ? ["Scorching Beam"] : []), ...damaging.filter((source) => !skillTagsWithSupportChanges(source.setup?.tags || source.profile?.tags || [], source.setup).has("Mobility")).map((source) => source.name || source.setup?.name || source.setupKey)])];
      return { damageReaders, pressSeconds, auraEffectPercent: Number(soldierArenaAuraEffectPercent) || 0 };
    })() } : {}),
    // Equipped active skills by tag (computed above, before the static fold).
    equippedSkillsByTag,
    // Ice Puppet's Ice Cage (src/combat-states.js): best case held; "icePrison" false leaves it out (pact badge audit 2026-10-13).
    icePrison: requestedConditions.icePrison !== false,
    // Every best-case assumption a timed pact / kismet effect reads (src/combat-states.js conditionOn; Config tab list).
    requestedConditions,
    mainUsesPerSecond,
    castsAttack: setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Attack")),
    hasHasten: modifierTexts.some((line) => /^Has Hasten$/i.test(String(line.text).trim())),
    // A support on an active skill that reads the hit's Skill Area bonuses (Berserking Blade: Rampage, Blazing Bullet: Ignition Point;
    // src/support-conditional-batch4.js): the combat-only Skill Area sources (Fervor's added base effect) then move damage (2026-11-05).
    skillAreaReaders: setupsReadSkillArea(setups, activeNames),
    // Their tags (the follower's ally Skill Area buffs check a record's tags against the reading skill: Raging Warcry's is on Attack skills only).
    ...((readers) => readers.length ? { skillAreaReaderTags: readers.map((setup) => [...(setup.tags || [])]) } : {})(setupsReadingSkillArea(setups, activeNames)),
    dealtTypes: new Set(mechanics.penetration?.dealtTypes || []),
    // Whether you deal damage yourself: a Minion's damage does not fire your trigger 1000030 (lines that count it name trigger 1000047).
    ownDamage: Boolean(beam) || skillHitSources.length > 0 || damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "skill-dot" && activeNames.has(source.name)),
    // Damage types the build really deals, for "if you have dealt <Type> Damage recently" (Translucent; core audit batch B2).
    // `dealtTypes` always carries Fire (the penetration ledger's beam / Ignite default), which switched Translucent's
    // "+25% additional Lightning Damage if you have dealt Fire Damage recently" on in builds that deal no Fire (Erika). Fire here
    // needs a Fire source: the beam, an active Fire-tagged skill or hit, added Fire to the build's attacks / spells, or a
    // conversion / gain to Fire (the other types keep the penetration ledger's reading: active skill tags and ailment bases).
    dealtDamageTypes: (() => {
      // Your own damage only: a Summon setup's tags are its Minions' (src/build-mechanics.js ownDealtTypes; Ghost Blade ES audit G6).
      const types = new Set((mechanics.penetration?.ownDealtTypes || mechanics.penetration?.dealtTypes || []).filter((type) => type !== "Fire"));
      const hits = beam || skillHitSources.length > 0;
      const fire = beam || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && setup.role !== "aura" && setup.role !== "support" && (setup.tags || []).includes("Fire"))
        || skillHitSources.some((source) => sourceDealtTypes(source, dealtBySetup).includes("Fire"))
        || (hits && modifierTexts.some((line) => /^Adds [\d.]+ ?[-–] ?[\d.]+ Fire Damage to (?:your )?(?:Attacks and Spells|Spells|Attacks)$|\b(?:to|as(?: extra)?) Fire Damage\b/i.test(String(line.text).trim())));
      if (fire) types.add("Fire");
      for (const line of modifierTexts) { const added = String(line.text).trim().match(/^Adds [\d.]+ ?[-–] ?[\d.]+ (Physical|Cold|Lightning|Erosion) Damage to (?:your )?(?:Attacks and Spells|Spells|Attacks)$/i); if (added && hits) types.add(added[1][0].toUpperCase() + added[1].slice(1).toLowerCase()); }
      // The hit pass's dealt types (2026-11-05): the types a modeled hit really deals.
      if (dealtBySetup) for (const source of skillHitSources) for (const type of dealtBySetup.get(source.setupKey) || []) types.add(type);
      return types;
    })(),
    // Damage types the build's modeled hits deal (Scorching Beam: Fire; generic skill hits: their profile types), for "when
    // hitting an enemy with <Type> Damage" stacking lines (src/line-conditions.js hitsWithType; frost-terra audit 2026-10-13).
    // Slice 2.7: the first Aura's reservation (its global part), else 0 (finding P6 kept): under TLI_POOL_STATS=pool the global's four
    // registered parts read back (the ledger hands each reservation Number(global) || 0, src/engine.js calculateAuraLedger).
    sealedManaCompensationPercent: layeredStatAt(statReader, "sealedManaCompensation", "lineState", { layers: SEALED_MANA_COMPENSATION_LAYERS, legacy: () => aura.entries.find((entry) => entry.reservation)?.reservation.globalCompensationPercent ?? 0, reduce: (extra) => (aura.entries.find((entry) => entry.reservation) ? Number(sealedManaCompensationSum(extra)) || 0 : 0) }),
    // The beam's added types are hit parts of their own (src/scorching-beam-added-damage.js), so its Spell lines count here (chunk 14's High Voltage gap).
    hitTypes: new Set([...(beam ? ["Fire", ...modifierTexts.flatMap((line) => String(line.text).trim().match(/^Adds [\d.]+ ?[-–] ?[\d.]+ (Physical|Cold|Lightning|Erosion) Damage to (?:your )?(?:Attacks and Spells|Spells)$/i)?.[1] ?? []).map((type) => type[0].toUpperCase() + type.slice(1).toLowerCase())] : []), ...skillHitSources.flatMap((source) => sourceDealtTypes(source, dealtBySetup))]),
    // Active modeled Projectile skill hits, for "for each (Spell) Projectile generated recently" stacks (On the Sublime;
    // src/line-conditions.js projectilesGenerated, 2026-10-18).
    projectileSkills: skillHitSources.filter((source) => source.setup?.enabled !== false && activeNames.has(source.setup?.name) && (source.setup?.tags || source.profile?.tags || []).includes("Projectile")).map((source) => ({ name: source.setup.name, spell: (source.setup?.tags || source.profile?.tags || []).includes("Spell") })),
    stats: { strength: stat("strength"), dexterity: stat("dexterity"), intelligence: stat("intelligence"), skillArea: sheetSkillArea.percent, ...(Number(sheetSkillArea.additional) && sheetSkillArea.additional !== 1 ? { skillAreaAdditional: sheetSkillArea.additional } : {}), maxMana: maxManaPool, maxLife: maxLifePool, maxEnergyShield: maxEnergyShieldPool, evasion: combatEvasion, elementalAilmentAvoidance: stat("elementalAilmentAvoidance"),
      // Combat Armor (src/combat-armor.js), the one Armor every per-Armor reader takes: the attribute pool seeds it as the whole attribute 4001
      // (src/attribute-pool-build.js STAT_ATTRS) for the node 114 Armor conversions (Forlorn Crystal 879879104; 2026-11-09).
      armor: armorInCombat.value },
    // The Aura types the game counts (buff tag 5100305; a Focus skill in an Aura slot is not one: W9 step 4, src/unit-buff-set.js isAuraTaggedName).
    auraCount: new Set((aura.entries || []).filter((entry) => activeNames.has(entry.name) && isAuraTaggedName(entry.name)).map((entry) => entry.name)).size,
    // Hero trait audit B2 (2026-10-19): Endless Frenzy's Knockback distance total and Prophecy of Truth's allocated Legendary
    // Medium Talents (talent-panel nodes of type "legendary" with points, replaced nodes left out; slate talents not counted).
    knockbackDistancePercent: knockbackDistanceSources.reduce((sum, item) => sum + item.value, 0),
    knockbackDistanceSources,
    // World Within (src/world-within.js): the effective resistances and the Armor pool (stat sheet, no Aura buffs; provisional).
    // Uncapped resistance totals (above the max-resistance cap): Double Rainbow compares these (user-confirmed 2026-10-27).
    resistanceTotals: Object.fromEntries((resistances?.entries || []).map((entry) => [entry.element, entry.total])),
    // Combat Armor for the per-Armor readers (wiring fix W6b; src/combat-armor.js): the stat sheet's Armor + the active Auras' Armor
    // buffs, Iron Fortification while Aegis of Fire is up, the follower's Fortify Line, Prophecy of Shelter. The town sheet is unchanged.
    combatArmor: armorInCombat,
    // Whether a per-Armor reader is on the build: the follower's Fortify Line badges In calc then (src/follower-model.js).
    armorReaderLive: modifierTexts.some((line) => { const condition = splitCondition(normalizeLineText(String(line.text ?? "")))?.condition; return condition?.key === "perArmor" || (condition?.key === "armorAtLeast" && !condition.params?.exact); }),
    blockReaderLive: modifierTexts.some((line) => ["perBlockChance", "blockChanceAbove"].includes(splitCondition(normalizeLineText(String(line.text ?? "")))?.condition.key)),
    worldWithinInputs: { resistances: Object.fromEntries((resistances?.entries || []).map((entry) => [entry.element, entry.effective])), totals: Object.fromEntries((resistances?.entries || []).map((entry) => [entry.element, entry.total])), armor: layeredStatAt(statReader, "armor", "worldWithin", { legacy: () => resourcePool(sheetTotals, "armor", 0, { defense: true }), reduce: () => resourcePool(sheetTotals, "armor", 0, { defense: true }) }).value },
    // The static held Block Chance bodies (F1): the combat block below adds them.
    ...(staticHeld.block.sources.length ? { staticHeldBlock: staticHeld.block } : {}),
    legendaryMediumTalentsAllocated: (talentPanels || []).reduce((sum, panel) => sum + (panel.allocatedNodes || []).filter((node) => node.rank > 0 && !node.replacedBy && node.type === "legendary").length, 0),
    // Dark Gate on the board (Dark Advance's "if a Dark Gate has been cast recently"; core audit B7, src/minion-cores.js).
    darkGate: darkGateState({ setups, activeNames, modifierTexts }),
    // Modeled Sentry skills on the board (Heat Up's "if Sentry Skill has been cast recently"; core audit B7).
    sentrySkills: skillHitSources.filter((source) => source.profile?.sentry && source.setup?.enabled !== false && activeNames.has(source.setup?.name)).map((source) => source.setup.name),
    blockChance: { attack: block.attackChance || 0, spell: block.spellChance || 0, raw: { attack: block.attackRaw ?? block.attackChance ?? 0, spell: block.spellRaw ?? block.spellChance ?? 0 } },
    // Legendary audit batch 1 (2026-10-22): "… if you have Blocked recently" bodies, and "… while
    // Barrier is active" (Guard keeps Barrier up; src/barrier-sources.js).
    blockRecentlyActive: Boolean(conditions.blockRecentlyActive), barrier: Boolean(conditions.barrier),
    // Lich's Dirge (legendary audit batch 1): the skill board's leftover Energy and its non-Exclusive Support Skills.
    remainingEnergy, nonExclusiveSupports,
    // Enamor's skill-slot rolls (legendary audit batch 2): the active skill board's rows (row 0 = slot 1, the Main Skill's).
    boardSkillRows: skillBoardRows(setups.filter((setup) => setup.enabled !== false && setup.role !== "support"), state.skills.boardSlots, "skills").map((row) => (row ? { name: row.name, tags: row.tags || [] } : null)),
    // Legless Bird's Lament (legendary audit batch 4): "… when equipped with Boots" reads the enabled equipment slots.
    equippedSlots: new Set((equipment?.candidateItems || []).filter((item) => item?.name && !(state.disabledEquipmentSlots || []).includes(item.slot)).map((item) => item.slot)),
    // Chunk 4 (src/hero-trait-modules.js): hero and active skill tags.
    heroId: state.hero.selectedHeroId,
    // The build's follower and its equipped Tartarus Skills (src/follower-model.js, read by src/line-effects.js).
    follower: followerSelection(state),
    activeTags: new Set(setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && setup.role !== "aura" && setup.role !== "support").flatMap((setup) => setup.tags || [])),
    mainIsTerra: Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Terra")),
    // Activation Medium: Terra (Silencing Severance) for the hero-module badges (src/hero-trait-modules.js).
    activationMediumTerra: resolveActivationMediumTerra({ modifierTexts, mainIsTerra: Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Terra")) }),
    // Erika (Wind Stalker; src/erika-wind-stalker.js): the build's Stalker clauses and whether an active Attack skill can
    // Multistrike (support or passive Multistrike chance; Mobility, Channeled and Sentry skills cannot). The planner replaces it
    // with the settled state once the hits are computed (resolveWindStalker).
    // Erika – Lightning Shadow (hero trait audit B5; src/erika-traits.js): the character's Movement Speed total (Wild Lightning).
    movementSpeedPercent: preMovement.percent,
    // The player's movement speed in m/s (src/dummy-target.js playerMoveSpeed, user decision 2026-11-10): 6.5 m/s base × (1 + the stat
    // sheet's increased Movement Speed) × its additional factors; refined after the line resolver with the held conditional lines.
    movementSpeedAdditionalFactor: preMovement.additionalFactor,
    playerMoveSpeed: playerMoveSpeed({ increasedPercent: preMovement.percent, additionalFactor: preMovement.additionalFactor }),
    windStalker: windStalkerState({ heroId: state.hero.selectedHeroId, modifierTexts, hero: state.hero, moving: conditions.moving, movementSpeedPercent: preMovement.percent, skillEffectDurationPercent: stat("skillEffectDuration"),
      multistrikes: (() => {
        const passiveChance = passiveSupportLines(modifierTexts).multistrike.filter((line) => line.kind === "chance").reduce((sum, line) => sum + line.value, 0);
        return skillHitSources.some((source) => { const setup = source.setup || {}; const tags = new Set(setup.tags || source.profile?.tags || []); return activeNames.has(setup.name) && tags.has("Attack") && !tags.has("Mobility") && !tags.has("Channeled") && !source.profile?.sentry && passiveChance + (source.profile?.ownMultistrikeChancePercent || 0) + (setup.supportEffects?.multistrike || []).filter((line) => line.kind === "chance").reduce((sum, line) => sum + line.value, 0) > 0; });
      })() }),
    // Youga – The Ultimate One (src/youga-ultimate-one.js): the build-level Clockwork Core / trait-skill state (no hit rates yet);
    // the planner replaces it with the settled state once the hits are computed (resolveYougaUltimateOne).
    yougaUltimateOne: yougaUltimateOneState({ heroId: state.hero.selectedHeroId, modifierTexts, setups, activeNames, mainSetupKey: yougaMainKey, blockedTangles: yougaBlockedTangles,
      stats: { cooldownRecoverySpeed: stat("cooldownRecoverySpeed"), skillEffectDuration: stat("skillEffectDuration"), skillArea: sheetSkillArea.percent, strength: stat("strength"), dexterity: stat("dexterity"), intelligence: stat("intelligence"),
        afflictionEffectPercent: modifierTexts.reduce((sum, line) => { const match = String(line.text).replace(/\s+/g, " ").trim().match(/^\+(\d+(?:\.\d+)?) ?% Affliction Effect$/i); return sum + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0) },
      conditions: requestedConditions }),
    // Increased Affliction Effect on the character ("+X% Affliction Effect" lines), for "for every +1% Affliction effect" lines
    // (Psychic's Dirge; src/line-conditions.js perAfflictionEffect).
    afflictionEffectPercent: modifierTexts.reduce((sum, line) => { const match = String(line.text).replace(/\s+/g, " ").trim().match(/^\+(\d+(?:\.\d+)?) ?% Affliction Effect$/i); return sum + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0),
    // Chunk 3 (src/combat-states.js): buff, debuff and Blessing facts.
    blessingStacks: Object.fromEntries((earlyBlessings?.entries || []).map((entry) => [entry.name, entry.stacks])),
    // Each Blessing's layers (src/blessing-layers.js; blessing-layer-timers): a periodic-only Blessing's time shares for "at max" / "at least N" lines.
    blessingLayers: Object.fromEntries((earlyBlessings?.entries || []).filter((entry) => entry.layers).map((entry) => [entry.name, { reading: entry.layers.reading, maxStacks: entry.layers.maxStacks, peak: entry.layers.peak, shares: entry.layers.shares, own: entry.ownStacks || 0 }])),
    // Gear uniques round 2 (src/line-conditions.js): each Blessing's max stacks (Providential Grace) and the Max Spell Burst total,
    // read the way src/skill-hit-model.js reads it (Σ "+N Max Spell Burst"; Law of Greed).
    blessingMaxStacks: Object.fromEntries((earlyBlessings?.entries || []).map((entry) => [entry.name, entry.maxStacks])),
    // Slice 2.2: the pass pool's selection under TLI_POOL_STATS=pool (`statReader`: the pass's pool, oracle or pool), compared under oracle.
    maxSpellBurst: maxSpellBurstAt(statReader, "lineState", modifierTexts),
    beamActive: beam,
    // Grudge's Paralysis chance (src/support-effects.js family "paralysis") on each active, modeled skill hit, with that skill's
    // measured hit rate once the planner's first pass has it (calculatePlannerOnce debuffHitRates; src/combat-states.js).
    // Grudge's row (record 369609664) opens on trigger 1000030, your damage of the supported skill: its hits and its damage over time, one event
    // per server tick while the DoT ticks (wiring audit W2 gap 4; 8 T Thornfield audit G4, 2026-11-13), so a skill whose damage is only a DoT
    // (Path of Flames) holds it too; `dotTicksPerSecond` is that share of the event rate. Cripple's fissure stays on the fissure's hits.
    chanceParalysis: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (skillHitSources.some((source) => source.setupKey === setup.setupKey) || damageSources.some((source) => source.status === "modeled" && source.setupKey === setup.setupKey && source.profile?.engine === "skill-dot"))).flatMap((setup) => (setup.supportEffects?.paralysis || []).filter((clause) => !clause.fissure || skillHitSources.some((source) => source.setupKey === setup.setupKey)).map((clause) => ({
      setupKey: setup.setupKey, skill: setup.name, support: clause.support, source: clause.source, text: clause.text, level: clause.level, chancePercent: clause.chancePercent,
      // Cripple's fissure Paralysis needs no Curse and follows the fissure's own hit rate (Demolisher-gated).
      ...(clause.fissure ? { fissure: true, needsCurse: false } : {}),
      hitsPerSecond: debuffHitRates?.get(setup.setupKey)?.[clause.fissure ? "fissureHitsPerSecond" : "hitsPerSecond"] ?? null, firstHitSeconds: debuffHitRates?.get(setup.setupKey)?.firstHitSeconds ?? null,
      ...(clause.fissure ? {} : { dotTicksPerSecond: debuffHitRates?.get(setup.setupKey)?.dotTicksPerSecond ?? 0 })
    }))),
    // Tags of the active damage skills the build uses on the dummy (the beam and every modeled damage source), for "if you
    // have used a <Tag> Skill recently" (chunk 4).
    activeDamageTags: new Set([...(beam ? setups.find((setup) => setup.name === "Scorching Beam")?.tags || [] : []), ...damageSources.filter((source) => source.status === "modeled").flatMap((source) => setups.find((setup) => setup.setupKey === source.setupKey)?.tags || [])]),
    // Damage types dealt by Spell hits (the beam: Fire; spell skill hits: their dealt types), for "When a Spell hit inflicts
    // <Type> Damage" lines (gear-pact batch chunk 3).
    spellHitTypes: new Set([...(beam ? ["Fire"] : []), ...skillHitSources.filter((source) => (source.setup?.tags || []).includes("Spell")).flatMap((source) => sourceDealtTypes(source, dealtBySetup)).filter(Boolean)]),
    mainIsSpell: Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Spell")),
    // The active Main Skill when it is an Attack (the revived Main Attack Skill family, src/line-conditions.js mainAttackCastsRecently).
    mainAttackSkill: resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Attack") ? { name: resolvedMain.name, sentry: (resolvedMain.tags || []).includes("Sentry"), channeled: (resolvedMain.tags || []).includes("Channeled") } : null,
    castsMelee: setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Melee")),
    // "when dealing Spell Damage" (trigger 1000030 with the Spell tag, game records 534745344 / 971831424): your own damage from a Spell skill,
    // its hits or its DoT; a Summon's Minions deal theirs (wiring audit W2 gap 7, 2026-11-03: a Spell-tagged summon held it before).
    // "when casting a Spell Skill" (1000069 with the Spell tag): a Spell you cast, a Spell summon included (it is cast, its Minions deal the damage).
    castsSpell: beam || skillHitSources.some((source) => (source.setup?.tags || []).includes("Spell")) || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && setup.role === "main" && (setup.tags || []).includes("Spell")),
    dealsSpellDamage: beam || skillHitSources.some((source) => (source.setup?.tags || []).includes("Spell")) || damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "skill-dot" && activeNames.has(source.name) && (setups.find((setup) => setup.setupKey === source.setupKey)?.tags || []).includes("Spell")),
    elixirSkill: setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Elixir")),
    // Core audit B8: the active Elixir Skills (src/elixir-model.js) and Warcry Skills with their own cooldown clauses (Storm's
    // Command, src/storm-command.js).
    elixirSetups: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Elixir")).map((setup) => ({ name: setup.name, setupKey: setup.setupKey, level: setup.effectiveLevel, supportClauses: resolveSupportEffects(setup, { specialSupportConfigs: state.skills.specialSupportConfigs || {} }).clauses })),
    // Sage – Licorice Note (hero trait audit B8; src/sage-traits.js): Everlasting Nectar's Max Life / Mana bonuses (increased) and the
    // installed Empower / Curse Skills Pungent Stimulant Salt prepares.
    sageInputs: { maxLifeIncreasedPercent: Number(statsByKey.maxLife?.increased) || 0, maxManaIncreasedPercent: Number(statsByKey.maxMana?.increased) || 0, maxEnergyShield: maxEnergyShieldPool, skillEffectDurationPercent: stat("skillEffectDuration"),
      empowerSkills: empowerSkillsOnBoard,
      empowerModeled: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Empower") && EMPOWER_MODELED_SKILLS.has(setup.name)).map((setup) => setup.name),
      curseSkills: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Curse")).map((setup) => setup.name),
      // The bottles are Active slots 2 and 3 (node 2410; research/hero-sage-chunk1-2026-10-31.md).
      activeSlotElixirs: Object.fromEntries(skillBoardRows(setups.filter((setup) => setup.enabled !== false && setup.role !== "support"), state.skills.boardSlots, "skills").flatMap((row, index) => (row?.tags || []).includes("Elixir") ? [[index + 1, row.name]] : [])),
      // A saved non-Elixir skill in Active slot 2 or 3: the client's picker offers only Elixir Skills (tag 6000420) for the two Scent
      // Bottle slots (encrypted-scripts survey 2026-11-03, finding 5). It stays on the board as saved and is flagged, never a bottle Elixir.
      activeSlotNonElixirs: Object.fromEntries(skillBoardRows(setups.filter((setup) => setup.role !== "support"), state.skills.boardSlots, "skills").flatMap((row, index) => row?.name && (index === 1 || index === 2) && !(row.tags || []).includes("Elixir") ? [[index + 1, row.name]] : [])) },
    // Carino (hero trait audit B9; src/carino-traits.js): the active Projectile skills with a hit model, the increased Attack / Cast /
    // Projectile Speed (Reload Speed, Special Ammo reload chance), the supports on the skill panel (a Special Ammo support there is
    // not consumed) and every enabled skill's Noble supports (Royal Arsenal: expression case 0x58 counts them on all skills).
    carinoInputs: { projectileSetups: skillHitSources.filter((source) => (source.setup?.tags || []).includes("Projectile")).map((source) => ({ setupKey: source.setupKey, name: source.setup?.name || source.name })),
      attackSpeedIncreasedPercent: Number(statsByKey.attackSpeed?.increased) || 0, castSpeedIncreasedPercent: Number(statsByKey.castSpeed?.increased) || 0, projectileSpeedPercent: Number(statsByKey.projectileSpeed?.increased) || 0,
      installedSupportNames: setups.filter((setup) => !setup.traitReplaced).flatMap((setup) => (setup.supports || []).filter((support) => !support.granted).map((support) => support.name)),
      // Their levels: an ammo copy acts in place of a socketed one only above its level (src/carino-traits.js ammoOutlevels).
      installedSupports: setups.filter((setup) => !setup.traitReplaced).flatMap((setup) => (setup.supports || []).filter((support) => !support.granted).map((support) => ({ name: support.name, baseLevel: support.baseLevel, addedLevels: support.addedLevels || 0, effectiveLevel: support.effectiveLevel ?? support.level }))),
      activeNobleSupports: setups.filter((setup) => setup.enabled !== false && !setup.traitReplaced && !setup.itemReplaced).flatMap((setup) => (setup.supports || []).filter((support) => !support.granted && support.enabled !== false && refdataSupportCatalogSs13.find((entry) => entry.name === support.name)?.category === "noble").map((support) => support.name)) },
    // Rehan (hero trait audit B10; src/rehan-traits.js): the Main Skill (the Seething Spirit casts it), the character level ("per 1
    // levels"), Max Life / Energy Shield (Split Form, Hysteria), the Skill Area bonus (Uncontrolled Anger) and the weapon's Attack Speed
    // bonuses before the derived lines (Rampaging's share for the badges; the Burst source reads the final weapon model).
    rehanInputs: { main: resolvedMain && activeNames.has(resolvedMain.name) ? { setupKey: resolvedMain.setupKey, name: resolvedMain.name, tags: resolvedMain.tags || [] } : null, characterLevel: buildCharacterLevel(state),
      maxLife: maxLifePool, maxEnergyShield: maxEnergyShieldPool, skillAreaPercent: sheetSkillArea.percent, attackSpeed: weapon.attackSpeed || null,
      // A Skill Area reader on an active setup (Rampage, Ignition Point): "+X% Skill Area while Berserk is active" then moves damage (G4).
      ...(setupsReadSkillArea(setups, activeNames) ? { skillAreaReaders: true } : {}),
      // A Movement Speed reader on an active setup: the Berserk and per-Rage Movement Speed then move damage (line sweep 2026-11-24).
      ...(setupsReadMovementSpeed(setups, activeNames, modifierTexts) ? { movementSpeedReaders: true } : {}) },
    // Rosa – Unsullied Blade (hero trait audit B11; src/rosa-traits.js): Max Mana (Max Mercury Pts, Utmost Devotion's Mana consumed) and
    // the unsealed share of it (Mystic Mercury and Realm of Mercury read Unsealed Max Mana).
    rosaInputs: { maxMana: maxManaPool, manaUnsealedPercent: manaRemaining },
    warcrySetups: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Warcry")).map((setup) => ({ name: setup.name, setupKey: setup.setupKey, cooldownClauses: (setup.supportEffects?.clauses || []).filter((clause) => clause.family === "cooldown" && Number.isFinite(clause.value)).map((clause) => ({ source: clause.source, text: clause.text, value: clause.value, additional: Boolean(clause.additional) })) })),
    minionsCrit: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "minion"),
    // A modeled Minion whose skills carry the Spell tag (gear affix batch A: "Gains Spell Aggression when Minion Spells land a Critical Strike").
    minionSpellsCrit: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "minion" && (MINION_PROFILES[source.profile.minionKey]?.skills || []).some((skill) => (skill.tags || []).includes("Spell"))),
    // Minions the build keeps out (gear affix batch A: "… when you have N Minion(s)"), per modeled Minion at its summon level.
    // Combo Points per Starter (gear affix batch B; the Combo condition lines read it): the build's lines plus a Combo skill's own
    // supports' "+N Combo Points gained from Combo Starters for the supported skill" (Recuperation; the same field 2012116), the largest
    // consumption of the enabled Combo skills (Combo Damage Enhancement 703848384 gates on field 2012104, the points the Finisher
    // consumed; 2026-11-08, research/build-7t-claim-audit-2026-11-08.md gap 1).
    comboPoints: skillHitSources.filter((source) => source.profile?.cycle && source.setup?.enabled !== false && activeNames.has(source.setup?.name))
      .map((source) => comboPointState(modifierTexts, (source.setup?.supportEffects?.combo || []).filter((line) => line.kind === "points")))
      .reduce((best, item) => item.consumed > best.consumed ? item : best, comboPointState(modifierTexts)),
    minionCount: minionsOut,
    troopMinionCount: troopMinionsOut,
    attackHits: skillHitSources.some((source) => source.profile.weaponScaling || (source.setup?.tags || []).includes("Attack")),
    anyHit: beam || skillHitSources.length > 0,
    // Active Spirit Magus summons and their levels, for Origin of Spirit Magus (src/origin-of-spirit-magus.js).
    // The buff kinds Dual Kismet: Three-Eyed Cat counts (chunk 13): an active Aura, a Focus (a Focus skill, or a kismet / memory that grants one), an Origin (a Magus summon, or a grant line).
    heldBuffKinds: {
      aura: setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Aura")),
      focus: setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Focus")) || modifierTexts.some((line) => /^(?:Gains|Has) Lv\. \d+ Precise: [\w ]+ Focus(?: Buff)?$/i.test(normalizeLineText(String(line.text ?? "")).trim())),
      origin: originGrants({ summons: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && /^Summon \w+ Magus$/.test(setup.name)), modifierTexts }).length > 0
    },
    spiritMagusSummons,
    twoHanded: Boolean(weapon.twoHanded),
    hitErosion: skillHitSources.some((source) => sourceDealtTypes(source, dealtBySetup).includes("Erosion")),
    // Active (activated) Tangles (src/tangle-model.js): attached to the dummy by the Tangle Skills, or every Tangle on the Clockwork
    // Core. Witch of the Night's "Gains 1 stack of Night Feather Entanglement for every 1 active Tangle" (kismet / pact audit 2026-10-21).
    activeTangles: tangles?.setups?.length ? (tangles.activated || 0) + tangles.setups.filter((setup) => setup.clockworkCore).reduce((sum, setup) => sum + (setup.activated || 0), 0) : 0,
    // Dormant Entanglement in the build (Malign Embrace's "for each activated Tangle" line is its added effect; F1 2026-10-27).
    dormantEntanglement: Boolean(tangles?.dormant?.present)
  };
  // Oracle (TLI_POOL_STATS=oracle; unification step 2, slice 2.1b, src/stat-pool.js observe): the line state's stats against the record
  // view (the pass list's record writes, your held buffs × share, the sheet's main stats as seeds), each with the lists it read.
  if (statPool) {
    oracleLineState = lineState;
    STAT_ORACLE_INPUTS.set(lineState, { statTotals, sheetTotals, characterLevel: characterLevelForPools });
    const common = { list: modifierTexts, playerBuffs, stats: oracleSeeds() };
    statPool.observe("maxLife", "lineState.stats", maxLifePool, { ...common, sheet: statTotals, extra: { flat: perAttributePools().maxLife }, base: baseLife(characterLevelForPools) });
    statPool.observe("maxMana", "lineState.stats", maxManaPool, { ...common, sheet: statTotals, extra: { flat: perAttributePools().maxMana }, base: baseMana(characterLevelForPools) });
    statPool.observe("maxEnergyShield", "lineState.stats", maxEnergyShieldPool, { ...common, sheet: statTotals, defense: true, extra: energyShieldPoolExtra({ modifierTexts, totals: statTotals, auraEntries: aura?.entries || [] }) });
    statPool.observe("evasion", "lineState.stats", lineState.stats.evasion, { ...common, sheet: statTotals, defense: true, extra: auraEvasionExtra(aura?.entries || [], activeNames), base: baseEvasion(characterLevelForPools) });
    statPool.observe("armor", "combatArmor", armorInCombat.value, { ...common, sheet: statTotals, defense: true, extra: { flat: armorInCombat.flat, increased: armorInCombat.increased, additional: armorInCombat.additional }, note: "Armor (b): combat Armor" });
    statPool.observe("armor", "worldWithin", lineState.worldWithinInputs.armor, { ...common, sheet: sheetTotals, defense: true, note: "Armor (a): the sheet with no static held lines" });
    statPool.observe("movementSpeed", "lineState.pre", lineState.movementSpeedPercent, { ...common, sheet: statTotals, mods: [1, 3, 4], note: "before the line resolver: the sheet's figure (Wind Stalker, Red Shoes, Carino, Sage read it)" });
    statPool.observe("skillArea", "lineState.stats", stat("skillArea"), { ...common, sheet: statTotals, mods: [1, 3, 4] });
    statPool.observe("sealedManaCompensation", "lineState", lineState.sealedManaCompensationPercent, { ...common, mods: [3], total: "increased", note: "the first Aura's reservation, else 0" });
    statPool.observe("maxSpellBurst", "lineState", lineState.maxSpellBurst, { ...common, mods: [1, 4, 5], total: "final" });
    for (const key of ["strength", "dexterity", "intelligence"]) statPool.observe(key, "sheet", stat(key), { ...common, sheet: statTotals });
    // Focus Buff Effect (§3.15; the Focus buffs' records carry 5100306): the build's "+X% Focus Buff Effect" (src/build-mechanics.js takes
    // the largest of several) against attr 3401 mod 3 on that tag.
    statPool.observe("effect", "focusBuffEffect", collectFocusBuffs({ setups, activeNames, modifierTexts }).effectPercent, { ...common, query: { mine: [5100306] }, mods: [3], total: "increased" });
  }
  ENERGY_SHIELD_POOL_REBUILD.set(lineState, maxEnergyShieldPoolWith);
  DEFENSE_POOL_REBUILD.set(lineState, (lineEffects) => {
    // The per-Blessing-stack Armor lines and Prophecy of Shelter are src/combat-armor.js's own readers (already in armorInCombat).
    const held = (key) => heldConditionalPoolExtra(lineEffects, key, { skipKeys: STATIC_HELD_KEYS, skipEntry: (entry) => combatArmorReadsLine(entry.text) });
    const armorHeld = held("armor"), evasionHeld = held("evasion");
    const any = (item) => item.flat.length + item.increased.length + item.additional.length > 0;
    if (!any(armorHeld) && !any(evasionHeld)) return null;
    const auraEvasion = auraEvasionExtra(aura?.entries || [], activeNames);
    const evasionLegacyExtra = () => ({ flat: [...auraEvasion.flat, ...evasionHeld.flat], increased: evasionHeld.increased, additional: [...auraEvasion.additional, ...evasionHeld.additional] });
    // Slice 2.5: the "held" layer (the held conditional Evasion bodies) registered here, then the rebuild reads auraBuff + held from the pool.
    if (any(evasionHeld)) statReader?.register("evasion", "held", evasionHeld, { key: "rebuild" });
    const evasion = any(evasionHeld) ? layeredStatAt(statReader, "evasion", "rebuild", { layers: ["auraBuff", "held"], legacy: () => resourcePool(statTotals, "evasion", baseEvasion(characterLevelForPools), { defense: true, extra: evasionLegacyExtra() }), reduce: (extra) => resourcePool(statTotals, "evasion", baseEvasion(characterLevelForPools), { defense: true, extra }) }).value : null;
    // Oracle (§3.4 / §3.9): the rebuilds with the held conditional bodies (Armor (c)).
    if (statPool && evasion !== null) statPool.observe("evasion", "rebuild", evasion, { list: modifierTexts, playerBuffs: oracleLineState?.playerBuffs ?? null, stats: oracleSeeds(), sheet: statTotals, defense: true, extra: { flat: [...auraEvasion.flat, ...evasionHeld.flat], increased: evasionHeld.increased, additional: [...auraEvasion.additional, ...evasionHeld.additional] } });
    if (!any(armorHeld)) return { evasion, armor: null };
    // Slice 2.10: the "held" layer registered here; the rebuild reads auraBuff + combatBuff (registered by src/combat-armor.js) + held.
    statReader?.register("armor", "held", armorHeld, { key: "rebuild" });
    const armorLegacyExtra = () => ({ flat: [...armorInCombat.flat, ...armorHeld.flat], increased: [...armorInCombat.increased, ...armorHeld.increased], additional: [...armorInCombat.additional, ...armorHeld.additional] });
    const armorPool = layeredStatAt(statReader, "armor", "rebuild", { layers: ["auraBuff", "combatBuff", "held"], legacy: () => { const extra = armorLegacyExtra(); return { extra, pool: resourcePool(statTotals, "armor", 0, { defense: true, extra }) }; }, reduce: (read) => { const extra = { flat: read.flat, increased: read.increased, additional: read.additional }; return { extra, pool: resourcePool(statTotals, "armor", 0, { defense: true, extra }) }; }, legacyExtra: armorLegacyExtra });
    const { flat, increased, additional } = armorPool.extra;
    const value = armorPool.pool.value;
    if (statPool) statPool.observe("armor", "rebuild", value, { list: modifierTexts, playerBuffs: oracleLineState?.playerBuffs ?? null, stats: oracleSeeds(), sheet: statTotals, defense: true, extra: { flat, increased, additional }, note: "Armor (c): combat Armor with the held bodies" });
    return { evasion, armor: { ...armorInCombat, value, flat, increased, additional, sources: [...flat, ...increased, ...additional] } };
  });
  return lineState;
}

// The character level a build stores (`hero.characterLevel`, 1–100), else the EHP default (100), flagged as assumed (one rule with the
// stat sheet's pools: src/effective-hp.js storedCharacterLevel).
export function buildCharacterLevel(state) {
  return storedCharacterLevel(state);
}

// Conditional support clauses of the active setups (src/support-effects.js), for the exclusive groups and the assumptions.
function supportConditionClauses(planner) {
  const active = planner.activation?.activeNames || new Set();
  return (planner.activation?.setups || []).filter((setup) => setup.enabled !== false && active.has(setup.name))
    .flatMap((setup) => (planner.supportEffects?.[setup.setupKey]?.clauses || []).filter((clause) => clause.family === "conditionalAdditional").map((clause) => ({ ...clause, skill: setup.name, setupKey: setup.setupKey })));
}

// Core audit batch B4: the enemy-debuff cores' states (src/combat-states.js enemyDebuffCores) and Blunt's Injury Buffer, with the
// recount assumptions they add.
const r4 = (value) => Math.round(value * 10000) / 10000;
function enemyDebuffCoreSummary(cores, modifierTexts) {
  const assumptions = [];
  const { selfDelusion = null, juggernaut = null, openWounds = null, escalatingAffliction = null } = cores;
  if (selfDelusion) assumptions.push({ id: "core:selfDelusion", value: selfDelusion.ccCount, text: selfDelusion.active ? `Self-Delusion: ${selfDelusion.ccCount} crowd control type${selfDelusion.ccCount === 1 ? "" : "s"} on the dummy (${selfDelusion.ccTypes.join(", ")}): +${selfDelusion.value}% additional ${selfDelusion.type} Damage (the crowd control the planner applies; user-confirmed 2026-10-18, provisional until an in-game test).` : "Self-Delusion: no crowd control effect on the dummy, so no bonus." });
  if (juggernaut) assumptions.push({ id: "core:juggernaut", value: juggernaut.stacks, text: `Juggernaut: ${juggernaut.reason}. The 5 s / 20 s windows hold the steady stacks from the first hit (provisional).` });
  if (openWounds) assumptions.push({ id: "core:openWounds", value: openWounds.stacks, text: `Open Wounds: ${openWounds.reason}.` });
  if (escalatingAffliction?.perPointPercent != null) assumptions.push({ id: "core:escalatingAffliction", value: escalatingAffliction.perPointPercent, text: `Escalating Affliction: ${escalatingAffliction.perPointPercent}% additional Damage Over Time taken per Affliction point (expected roll${escalatingAffliction.luckyRolls > 1 ? `, Lucky: best of ${escalatingAffliction.luckyRolls}` : ""}; provisional)${escalatingAffliction.maxDamage?.length ? `; Max Damage bonuses on DoT: ${escalatingAffliction.maxDamage.join("; ")}` : ""}.` });
  const injuryBuffer = (modifierTexts || []).filter((line) => line.origin !== "derived" && /^Enemies \+[\d.]+% Injury Buffer$/i.test(String(line.text ?? "").trim()));
  const blunt = injuryBuffer.length ? { percent: r4(injuryBuffer.reduce((sum, line) => sum + Number(String(line.text).match(/\+([\d.]+)%/)[1]) * (line.multiplier ?? 1), 0)), sources: injuryBuffer.map((line) => line.source) } : null;
  if (blunt) assumptions.push({ id: "core:injuryBuffer", value: blunt.percent, text: `Enemies +${blunt.percent}% Injury Buffer (${blunt.sources.join(", ")}): the dummy takes part of each hit later, so the total and the sustained figures are unchanged (No DPS effect); the 5 s window may read a little less in game (not modeled; audit Q8).` });
  return { selfDelusion, juggernaut, openWounds, escalatingAffliction, blunt, assumptions };
}

// The stat sheet's headline dummy figure: the 20-second average.
const dummyTwentySecondDps = (planner) => planner.damagePaths ? planner.damagePaths.twentySeconds.totalDps : planner.recountOpening?.totalDpsApproximation || 0;
// The dummy recount records which resolved combat conditions it ran with, so the Config tab's
// existing condition controls can flip them. It does not choose conditions itself.
function curseSlotAssumptions(planner) {
  const slots = curseSlotSummary(planner);
  if (!slots || (!slots.applied.length && !slots.duplicates.length)) return [];
  const label = (curse) => curse.kind === "skill" ? `${curse.name} (skill bar)` : `${curse.name} (${curse.source})`;
  // Every curse applies; the ones past the limit are listed as a warning (user decision 2026-10-21).
  return [{ id: "curseSlots", value: slots.applied.map((curse) => curse.name).join(", "), text: `Curse slots (${slots.applied.length}/${slots.maximum}, skill bar order, then gear, then pacts; user-confirmed 2026-10-19): ${slots.applied.map((curse, index) => `${index + 1}. ${label(curse)}`).join("; ") || "none"}${slots.overLimit.length ? `. ${slots.warning}: ${slots.overLimit.map(label).join(", ")} past the limit, applied in the calculation (user decision 2026-10-21)` : ""}${slots.duplicates.length ? `. Not applied, no slot taken: ${slots.duplicates.map((curse) => `${label(curse)}, duplicate of ${curse.name} (${curse.duplicateOf})`).join("; ")}` : ""}.` }];
}

function withRecountConditionAssumptions(recount, groups, planner) {
  if (!recount) return recount;
  const conditions = planner.conditions || {};
  const combat = planner.state.combat || {};
  const flag = (id, label, detail = "") => ({ id: `condition:${id}`, value: Boolean(conditions[id]), text: `${label}: ${conditions[id] ? "active" : "inactive"}${detail}.` });
  return { ...recount, assumptions: [...recount.assumptions,
    { id: "conditionMode", value: combat.conditionMode === "manual" ? "manual" : "automatic", text: `Combat conditions: ${combat.conditionMode === "manual" ? "manual" : "automatic"} mode.` },
    ...groups.map((group) => ({ id: `exclusive:${group.group}`, value: group.chosen, text: `${group.group}: ${group.chosen} (${group.pinned ? `chosen on the Config tab; best case: ${group.best}` : "best case on the 20 s dummy figure"}).` })),
    // "Within 3 s after Blur ends" cannot hold while Blur is active (blur-effects.js ignores it then).
    flag("blur", "Blur"), { ...flag("blurRecentlyEnded", "Within 3 s after Blur ends"), ...(conditions.blur && conditions.blurRecentlyEnded ? { value: false, text: "Within 3 s after Blur ends: inactive (Blur is active)." } : {}) },
    // Blur lost and held again (user decision 2026-12-07, src/blur-effects.js): with a remover the after-end damage holds beside Blur active.
    ...(planner.blurEffects?.afterEndHeld ? [{ id: "blurLoss", value: Math.round(planner.blurEffects.afterEndHeld.share * 1e6) / 1e6, text: `Blur lost and held again: ${planner.blurEffects.afterEndHeld.reason}.` }] : []),
    flag("aim", "Aim", conditions.aim && planner.aim?.active ? ` (${planner.aim.uptimeLabel})` : ""),
    flag("idyll", "Idyll", conditions.idyll ? ` (${combat.idyllStacks} stacks)` : ""),
    // Ill Omen (src/ill-omen.js): the training dummy is immune (user-confirmed 2026-12-03), so it is left out.
    ...(planner.illOmen && !planner.illOmen.reapPurification?.active ? [{ id: "illOmen", value: "dummy immune (left out)", text: `${planner.illOmen.main.text} Ominous from ${planner.illOmen.ominousSource}; Cumulative Efficiency ${planner.illOmen.efficiency.percent}%${planner.illOmen.efficiency.capped ? " (capped at 100%)" : ""}.` }] : []),
    // Curse slots (user-confirmed 2026-10-19): skill bar curses in bar order, then gear, then pacts and other triggers.
    ...curseSlotAssumptions(planner),
    // Pressed skills sharing one action timeline (src/planner.js pressRotation, 2026-11-05).
    ...(planner.pressRotation?.assumptions || []),
    // Selena hero traits (Selena traits batch 2026-10-13): the states and provisional readings each trait model ran with.
    ...(planner.singWithTheTide?.assumptions || []), ...(planner.danceOfTheDeep?.assumptions || []),
    // Erika (Wind Stalker) Stalker / Hunting Instinct states (src/erika-wind-stalker.js; provisional readings).
    ...(planner.windStalker?.assumptions || []),
    // Youga – The Ultimate One: Clockwork Core, the trait skills, Recall, Governance and Centralization (src/youga-ultimate-one.js;
    // provisional readings).
    ...(planner.yougaUltimateOne?.assumptions || []),
    // Enemy-debuff cores (core audit batch B4): Self-Delusion's crowd control count, Juggernaut's and Open Wounds' stacks, Escalating
    // Affliction's per-point value and Blunt's Injury Buffer.
    ...(planner.enemyDebuffCores?.assumptions || []),
    // Activation Medium: Terra and The Cycle I Resist (Selena Dance traits, user answers 2026-10-13; src/selena-dance.js).
    ...(planner.activationMediumTerra?.active ? [{ id: "dance:activationMediumTerra", value: planner.activationMediumTerra.additionalPercent, text: `Activation Medium: Terra (Silencing Severance): +${planner.activationMediumTerra.additionalPercent}% additional damage for the Main Terra Skill (hits and its own DoT); it triggers the skill when Terra Charge is at max with the dummy within ${planner.activationMediumTerra.triggerMeters} m (no use time); it seals ${planner.activationMediumTerra.sealPercent}% ${planner.activationMediumTerra.sealsLife ? "Life (Drenched Hem)" : "Mana"}, not reduced by Sealed Mana Compensation (user-confirmed 2026-10-13).` }] : []),
    // Activation Medium: Wind Rhythm recasting a Terra DoT (src/selena-dance.js windRhythmTerraTrigger; provisional).
    ...Object.entries(planner.windRhythmTerra || {}).map(([setupKey, wind]) => ({ id: `windRhythmTerra:${setupKey}`, value: wind.intervalSeconds, text: wind.text })),
    // Activation Medium triggers on other DoT skills (src/trigger-interval.js activationMediumDotTrigger; provisional).
    ...Object.entries(planner.dotTriggers || {}).map(([setupKey, trigger]) => ({ id: `dotTrigger:${setupKey}`, value: trigger.intervalSeconds, text: trigger.text })),
    ...(planner.cycleResist ? [{ id: "dance:cycleResist", value: planner.cycleResist.active ? planner.cycleResist.baseReapSeconds : 0, text: planner.cycleResist.active ? `${planner.cycleResist.text}; Reaping Duration applies (game affix 591569216); it settles every DoT on the dummy (user-confirmed 2026-10-13). Every Critical Strike Rating increase / decrease that reaches the Main Terra counts toward Terra Skill Duration (user-confirmed 2026-10-13).` : "The Cycle I Resist: no Reap (no active Main Terra Skill, or the previous Terra has ended at the recast)." }] : []),
    // Sage – Licorice Note (hero trait audit B8; src/sage-traits.js): the Basic Scent Bottle, Scent of Ambition, Everlasting Nectar.
    ...(planner.lineEffects?.state?.sage?.assumptions || []),
    // Carino (hero trait audit B9; src/carino-traits.js): the ammo cadence, Special Ammo / Magic Shot, Heat Up, Deflection, Evil Ouroboros.
    ...(planner.lineEffects?.state?.carino?.assumptions || []),
    // Rehan (hero trait audit B10; src/rehan-traits.js): the Rage cycle, Burst, Tunnel Vision, the Seething Spirit, Disarmed.
    ...(planner.lineEffects?.state?.rehan?.assumptions || []),
    // Rosa (hero trait audit B11; src/rosa-traits.js): the Holy Domain / Murderous Intent state, the Mercury cycle, Mercury Baptism.
    ...(planner.lineEffects?.state?.rosa?.assumptions || []),
    // Bing (hero trait audit B12; src/bing-traits.js): Blast Nova's bombs (Q-H14), Creative Genius's Whimsy / Ingenuity engine.
    ...(planner.lineEffects?.state?.bing?.assumptions || []),
    // Empower Skill effects on other damage (src/empower-effects.js; frost-terra audit 2026-10-13).
    ...(planner.empowerEffects?.entries || []).map((entry) => ({ id: `empower:${entry.kind}:${entry.setupKey}`, value: entry.value, text: entry.text })),
    // Elixir Effects up on the dummy (core audit B8, src/elixir-model.js): uptime from Charging Progress per second only.
    ...(planner.lineEffects?.combat?.elixir?.setups || []).filter((setup) => setup.uptime > 0).map((setup) => ({ id: `elixir:${setup.setupKey}`, value: setup.uptime, text: elixirSetupText(setup, planner.lineEffects.combat.elixir) })),
    { id: "skillBuiltBuffs", value: "from 0", text: "Own buffs from a skill use build from 0; buffs built over time start full (user rule 2026-12-17); the dummy starts clean." },
    barrierAssumption(planner),
    // Flippable best-case assumptions (bestCaseAssumptions below; the Config tab's "Best-case assumptions" list): Hit or blocked
    // recently, the Ice Cage and the other timed pact / kismet effects, Ill Omen beyond the dummy, the Trait Skill on cooldown.
    ...bestCaseAssumptions(planner),
    // Chunk 4 mechanics on modeled skill hits (provisional readings, listed so they can be checked in game).
    // Config → "Skill use" (user decision 2026-11-29): one line per skill whose cadence the user set.
    ...(planner.hitRateFacts?.pressInputs?.skills || []).filter((item) => item.userSet || item.heldOff).map((item) => ({ id: `skillUse:${item.key}`, value: item.userSet === "every" ? item.userSeconds : item.userSet === "hold" ? "hold" : "never", text: `${item.reason}${item.userSet === "every" ? `: ${Math.round(item.intervalSeconds * 10000) / 10000} s between presses` : ""}.` })),
    // The Main Skill set to Never (Skill use, user decision 2026-12-20): no manual presses, its triggered uses kept.
    ...((() => { const never = planner.hitRateFacts?.pressInputs?.mainNever; return never && !(planner.hitRateFacts.pressInputs.skills || []).some((item) => item.key === never.key) ? [{ id: `skillUse:${never.key}`, value: "never", text: `${never.name} (Main Skill): set to Never on the Config tab (Skill use): no manual presses; its triggered uses stay.` }] : []; })()),
    ...(planner.skillHits || []).flatMap((hit) => [
      // Shotgun volleys (src/shotgun-effect.js): how many of each volley land on the dummy and the linear falloff total.
      // One entry per strike (2026-10-15 hit-count fix): the typed parts of one strike share its volley (strikeKey).
      ...(hit.components || []).filter((component, index, all) => component.shotgun?.count > 1 && !component.addedOnly && !component.splitPart && all.findIndex((other) => !other.addedOnly && !other.splitPart && (other.strikeKey ?? other.key) === (component.strikeKey ?? component.key)) === index).map((component) => {
        const volley = component.shotgun;
        const where = volley.override ? `set by you on the Config tab (best case ${volley.autoReached})` : volley.reach === "fan" ? (volley.nearTarget ? "a fan, standing close; the Distance condition flips it to one at range" : "a fan, standing at range (Distance condition)") : volley.reach === "half" ? "about half aim at the enemy" : "every one lands";
        const basis = component.basis === "observed" ? "observed: Chromatic Shot runs 2026-10-12" : "provisional";
        return { id: `shotgun:${hit.setupKey}:${component.key}`, value: volley.reached, text: `${hit.name} / ${component.label}: ${volley.reached} of ${volley.count} reach the dummy${volley.extraProjectiles ? ` (+${volley.extraProjectiles} projectiles from supports)` : ""} — ${where}. The first hits at 100% and each further one at ${Math.round(volley.factor * 100)}% (linear Shotgun Effect, ×${Math.round(volley.total * 1000) / 1000}; ${basis}).` };
      }),
      // The user's "Projectiles hitting the dummy" count (Config tab, 2026-11-12).
      hit.projectileLanding?.applied ? { id: `projectileHits:${hit.setupKey}`, value: hit.projectileLanding.landed, text: `${hit.name}: ${hit.projectileLanding.landed} of ${hit.projectileLanding.fired} projectiles hit the dummy (set by you; best case ${hit.projectileLanding.auto}).` } : null,
      hit.rate?.multistrike ? { id: `multistrike:${hit.setupKey}`, value: hit.rate.multistrike.expectedExtraAttacks, text: `${hit.name}: Multistrike ${hit.rate.multistrike.chancePercent}% → ${Math.round(hit.rate.multistrike.expectedExtraAttacks * 100) / 100} extra attacks per attack, +${hit.rate.multistrike.incrementPercent}% per Multistrike count (provisional).` } : null,
      hit.rate?.spellBurst ? { id: `spellBurst:${hit.setupKey}`, value: hit.rate.spellBurst.maxSpellBurst, text: `${hit.name}: Spell Burst ${hit.rate.spellBurst.maxSpellBurst} stack(s), fully charged in ${Math.round(hit.rate.spellBurst.fullChargeSeconds * 1000) / 1000} s ${hit.rate.spellBurst.chargeSpeed?.refill ? `on average (the regular charge ${hit.rate.spellBurst.chargeSpeed.refill.regularSeconds} s, 2 s ÷ (1 + Charge Speed) ÷ Π(1 + additional), game manual, refilled by ${hit.rate.spellBurst.chargeSpeed.refill.lines.map((line) => line.source).join(", ")} on ${Math.round(hit.rate.spellBurst.chargeSpeed.refill.usesPerSecond * 100) / 100} uses/s of yours: a 30 Hz walk of the charge, src/spell-burst-refill.js, provisional)` : "(2 s ÷ (1 + Charge Speed) ÷ Π(1 + additional), game manual)"}, activated every ${Math.round(100 / hit.rate.spellBurst.activationsPerSecond) / 100} s = ${hit.rate.spellBurst.activationRule}; each activation is the activating cast + ${hit.rate.spellBurst.automaticCastsPerActivation} automatic cast(s), all cast by Spell Burst (game manual). User-confirmed 2026-10-12: automatic casts neither take up nor add to manual cast time; additional Charge Speed shortens the charge time. User decision 2026-12-02 (SS14 client): the charge caps at full and Spell Burst activates only at a cast that finds it full, so the period is rounded up to whole casts.` } : null
    ].filter(Boolean)),
    // Activation Medium triggers (src/skill-hit-model.js). Rate 1 / max(trigger interval, effective cooldown): user-confirmed
    // 2026-10-12 (Q2: Frost Shield with Activation Medium: Boss fires every 6 s, its cooldown; a Cooldown Recovery roll on the
    // medium lowers the cooldown). First use at the first trigger stays provisional.
    ...(planner.skillHits || []).filter((hit) => hit.rate?.trigger).map((hit) => ({ id: `trigger:${hit.setupKey}`, value: Math.round(hit.rate.trigger.intervalSeconds * 1000) / 1000, text: `${hit.name}: triggered by ${hit.rate.trigger.source.replace(/^Support: /, "")} every ${Math.round(hit.rate.trigger.intervalSeconds * 1000) / 1000} s, ${Math.round(hit.rate.usesPerSecond * 1000) / 1000} uses/s = 1 / max(interval, cooldown${hit.rate.terraDurationSeconds ? ", Terra duration" : ""}); no use time, triggered uses only (no manual-use penalty). Rate user-confirmed 2026-10-12 (Q2: Frost Shield + Boss every 6 s, its cooldown); first use at the first trigger is provisional.` })),
    // Conditional support lines and the state each one was resolved against (src/support-effects.js).
    ...supportConditionClauses(planner).map((clause) => ({ id: `supportCondition:${clause.setupKey}:${clause.support}:${clause.condition}`, value: clause.active === true, text: `${clause.skill} / ${clause.support}: "${clause.text}" — ${clause.active ? "active" : "inactive"} (${clause.conditionText}).` })),
    // Conditional and per-stat passive lines and the state each one was resolved against (src/line-effects.js, chunk 2).
    ...(planner.lineEffects?.lines || []).filter((line) => !line.listedAs).map((line) => ({ id: `lineCondition:${line.source}:${line.text}`, value: line.active, text: `${line.source}: "${line.text}" — ${line.active ? "active" : line.status === "Not on dummy" ? "not on the dummy" : line.status === "Not modeled" ? "not modeled" : "inactive"} (${line.conditionText})${line.active && line.bodies.some((body) => body.derivedText) ? `; applied as ${line.bodies.map((body) => body.derivedText).filter(Boolean).join(", ")}` : ""}${line.provisional ? "; provisional" : ""}.` })),
    // User-confirmed 2026-10-09: Idyll of the Tide stacks persist while the Tide is up.
    movementAssumption(planner)
  ] };
}

// Barrier is automatic: it holds whenever a Guard-supported channeled skill is in the build
// (barrier-sources.js). User-confirmed 2026-10-10: the Barrier from Guard is permanent in the
// SS21 Selena build, so "when having Barrier" lines (A Corner of Divinity's Tenacity Blessing
// gain) count as active for the whole window. Listed here so the assumption is visible.
function barrierAssumption(planner) {
  const sources = (planner.barrierSources || []).filter((source) => source.available).map((source) => source.source);
  const dependents = (planner.blessings?.entries || []).flatMap((blessing) => blessing.gainSources.filter((source) => /Barrier/i.test(source.text)).map((source) => `${blessing.name} Blessing from ${source.source}`));
  const uses = dependents.length ? `; lines that need Barrier: ${dependents.join(", ")}` : "";
  if (!sources.length) return { id: "condition:barrier", value: false, text: `Barrier: inactive (no Guard-supported channeled skill)${uses}.` };
  return { id: "condition:barrier", value: true, text: `Barrier: active (automatic, ${sources.join(", ")}; Guard's Barrier is permanent, user-confirmed 2026-10-10)${uses}.` };
}

// Blocked / hit recently (user decision 2026-10-12): the training dummy never attacks, but blocking and being hit are common
// while mapping and against bosses, so lines that need them are best-case assumptions, switched together by the Blocked
// recently condition. Listed whenever a modeled line or skill depends on them, switched on or off (src/best-case-readers.js).
function hitOrBlockAssumption(planner) {
  // The resolved condition: the "Hit recently" group may have chosen Not hit recently (src/planner.js exclusiveConditionGroups).
  const on = planner.conditions?.blockedRecently ?? requestedCombatConditions(planner.state?.combat || {}).blockedRecently !== false;
  const uses = hitRecentlyReaders(planner);
  if (!uses.length) return null;
  return { id: "condition:blockedRecently", value: on, text: `Hit or blocked recently: ${on ? "active (best-case assumption, user decision 2026-10-12: blocking and being hit are common while mapping and against bosses; the training dummy itself never attacks)" : "inactive (condition off)"}; lines: ${uses.join("; ")}.` };
}


// Best-case assumptions the user can switch off (coordinator design 2026-10-13: one data-driven list with stable ids instead of
// a Config row per effect). Each item carries `toggle` (its condition id; src/combat-condition-mode.js applies the stored
// `combat.bestCaseOverrides`), `label`, `on` (the switch) and `value` (whether it applied). Only the ones that apply to the
// build are listed; the dummy recount assumptions carry the same items. An item's presence never depends on its own switch (bug
// report 2026-12-12): it is read from facts the switch does not change, so one turned off can be turned back on.
export function bestCaseAssumptions(planner) {
  const requested = requestedCombatConditions(planner.state?.combat || {});
  const items = [];
  const hit = hitOrBlockAssumption(planner);
  const off = "Off: left out of the dummy figures";
  // Recently moved / after using a Mobility Skill (user rule 2026-10-14): held in both movement choices.
  for (const item of movementBestCase(planner, requested)) items.push(item);
  // Mark on the dummy (src/mark-effect.js; 2026-10-14): always Marked when the build has a Mark source (duration unsourced).
  const mark = planner.mark;
  if (mark?.sources?.length) {
    const on = requested.targetMarked !== false;
    items.push({ ...configFields({ category: "assumed", source: { kind: "other", name: "Mark" }, effect: mark.active ? `+${Math.round(mark.critDamageTakenPercent * 10) / 10}% crit damage taken` : null }), id: "condition:targetMarked", toggle: "targetMarked", label: "Dummy always Marked", on, value: Boolean(mark.active), note: !on ? off : mark.active ? `Best case: +${Math.round(mark.critDamageTakenPercent * 100) / 100}% additional Critical Strike Damage taken (Mark, ×(1 + ${Math.round(mark.effectPercent * 100) / 100}% Mark Effect))` : `Not applied: ${mark.reason}`,
      text: `Mark on the dummy: ${!on ? "inactive (condition off)" : mark.active ? `${mark.reason}; ${mark.critOnlyLine?.text || ""}` : `not applied: ${mark.reason}`}.` });
  } else {
    // No Mark source: a support whose own hits keep the dummy Marked (Target Projection) reads the same switch.
    const marks = markReaders(planner), on = requested.targetMarked !== false;
    if (marks.length) items.push({ ...configFields({ category: "assumed", source: { kind: "other", name: "Mark" } }), id: "condition:targetMarked", toggle: "targetMarked", label: "Dummy always Marked", on, value: on, note: on ? "Best case: the supported skill's hits keep the dummy Marked" : off, text: `Mark on the dummy: ${on ? "held by the supported skill's own hits (best case)" : "inactive (condition off)"}; lines: ${marks.join("; ")}.` });
  }
  if (hit) items.push({ ...hit, ...configFields({ category: "assumed", source: { kind: "other", name: "Hit or blocked recently" }, notOnDummy: true }), toggle: "blockedRecently", label: "Hit or blocked recently", on: requested.blockedRecently !== false, note: requested.blockedRecently === false ? off : planner.block?.recentlyActive ? "Best case: hit and blocked recently (common in maps and against bosses)" : "Best case: hit recently · no Block chance, so Blocked recently lines stay off" });
  // Centralize (Ronin core) "Consumes half of current Fervor Rating when hit" (src/combat-states.js): best case not hit, its own
  // switch, separate from "Hit or blocked recently". Game recipe 570574 (user decision 2026-10-25): being hit halves the Rating; the
  // "-0.8% additional damage" is additional damage taken from hits (a defence), so the switch now only decides the Fervor halving.
  const centralize = planner.lineEffects?.combat?.centralize;
  if (centralize?.hasFervor) {
    const on = requested.centralizeNotHit !== false;
    const hitText = `${centralize.fixed ? `hit: the fixed ${centralize.heldRating} Fervor Rating refuses the halving (game code 0x14207caf0: no change while a fixed value is held), nothing consumed, ${centralize.rating} left for every Fervor reader` : `hit at ${centralize.heldRating} Fervor Rating: ${centralize.consumed} consumed, ${centralize.rating} left for every Fervor reader (provisional)`}; its "-${centralize.perPointPercent}% additional damage" line is damage taken from hits (game recipe 570574), a defence`;
    items.push({ ...configFields({ category: "assumed", source: { kind: "core", name: "Centralize" } }), id: "condition:centralizeNotHit", toggle: "centralizeNotHit", label: "Centralize: not hit (no Fervor consumed)", on, value: on, note: on ? "Best case: not hit, so no Fervor Rating is consumed" : `Off: ${hitText}`,
      text: `Centralize (${centralize.sources.join(", ")}): ${on ? "not hit (best-case assumption: being hit halves the Fervor Rating), no Fervor Rating consumed; its damage line is a defence (game recipe 570574: additional damage taken from hits)" : hitText}.` });
  }
  // Synthetic Troop Minions (modules and Synthetic Troop summons; user-supplied / user decision 2026-10-21, src/minion-damage-model.js):
  // up to each summon's max out, best case. The switch was "moduleMaxMinions" first; a saved value of it still counts.
  const troops = (planner.minions || []).filter((minion) => minion?.modeled && minion.troopCount);
  if (troops.length) {
    const on = (requested.troopMaxMinions ?? requested.moduleMaxMinions) !== false;
    const counts = troops.map((minion) => `${minion.summon}: ${minion.count}`).join(", ");
    items.push({ ...configFields({ category: "derived", source: { kind: "skill", name: troops[0].summon }, sourceText: counts }), id: "condition:troopMaxMinions", toggle: "troopMaxMinions", label: "Synthetic Troop Minions at their max", on, value: on,
      note: on ? `Best case: ${counts} out (each summon's max, all out before engaging; modules up to 4: user-supplied 2026-10-21, not tested in game)` : `Off: one Minion per summon (${counts})`,
      text: `Synthetic Troop Minions out: ${counts}${on ? " (each summon's max, all summoned before engaging when own buffs are pre-built; modules up to 4 by default: user-supplied 2026-10-21, Google AI Mode answer)" : " (switched off: one per summon)"}.` });
  }
  // Regain events (src/regain-model.js, 2026-10-14): listed when a line reads them ("if you have Regained …", "When Regaining …").
  const regain = planner.lineEffects?.combat?.regain;
  const regainLines = regainReaders(planner);
  if (regain && regainLines.length) {
    const on = requested.regainEvents !== false;
    const because = regain.missingFrom === "self-drain" ? `missing Life / Energy Shield from self-drain (${regain.drains.filter((drain) => drain.active).map((drain) => drain.source).join(", ")})` : regain.missingFrom === "attack crits" ? `triggered on attack Critical Strike (${regain.drivenBy.join(", ")}; user-stated 2026-10-14)` : "missing Life / Energy Shield from hit recently (best case)";
    items.push({ ...configFields({ category: "derived", source: { kind: "other", name: "Regain" }, effect: regain.active ? `${Math.round(regain.ratePerSecond * 100) / 100} Regains/s` : null, sourceText: regain.active ? because : null }), id: "condition:regainEvents", toggle: "regainEvents", label: "Regain events", on, value: regain.active, note: !on ? off : regain.active ? `Best case: Regains every interval (${regain.ratePerSecond}/s) on hit; ${because}` : `Not applied: ${regain.reason}`,
      text: `Regain events: ${!on ? "inactive (condition off)" : regain.active ? `active (best-case assumption: ${regain.reason})` : `not applied: ${regain.reason}`}; lines: ${regainLines.join("; ")}.` });
  }
  // The Life balance (src/life-balance.js, 2026-11-11 build audit G4): listed when the build consumes a share of current Life.
  const balance = planner.lineEffects?.state?.lifeBalance;
  if (consumesCurrentLife(planner)) {
    const on = requested.lifeBalance !== false;
    const pinnedLow = planner.lineEffects?.state?.lowLifeAssumed;
    items.push({ ...configFields({ category: "derived", source: { kind: "other", name: "Life" }, effect: balance?.settled ? `${Math.round(balance.useWeightedLifePercent * 10) / 10}% Life` : null }), id: "condition:lifeBalance", toggle: "lifeBalance", label: "Current Life from the Life balance (consumes against Regain)", on, value: Boolean(balance?.settled),
      note: !on ? "Off: the Life group's Full Life / Low Life choice (every consume reads Max Life or 35%)" : balance?.settled ? `Settled: ${balance.useWeightedLifePercent}% current Life at your uses (consumes read ${balance.consumeWeightedLifePercent}%), Low Life on ${Math.round(balance.lowLifeShare * 10000) / 100}% of uses` : pinnedLow ? "Not applied: Low Life is pinned (the Life group)" : `Not applied: ${planner.lineEffects?.state?.lifeBalanceSkipped || "the uses are measured by the hit pass"}`,
      text: `Life balance: ${!on ? "switched off; the Life group decides current Life" : balance?.settled ? `${balance.text} (frame model from the SS14 client; the Restoration Over Time duration and the Regain gate's denominator are inferred: open questions life-balance-restoration-duration, life-balance-regain-gate)` : pinnedLow ? "Low Life is pinned on the Config tab, so every consume reads 35% of Max Life" : `not settled: ${planner.lineEffects?.state?.lifeBalanceSkipped || "no measured uses"}; the Life group decides current Life`}.` });
  }
  // Stray Bird's Return: the switch of Carino's Evil Ouroboros (its own row below), on any build whose Projectile skills return.
  const returning = returningReaders(planner);
  if (returning.length) {
    // Nether King's chance return (projectileReturn: a share of the uses) is named with its share.
    const on = requested[RETURNING_SWITCH] !== false, names = (planner.skillHits || []).filter((item) => item.strayBirdReturn?.active || item.projectileReturn?.active).map((item) => item.projectileReturn?.active && !item.strayBirdReturn?.active ? `${item.name} (${Math.round(item.projectileReturn.share * 10000) / 100}% of its uses)` : item.name);
    items.push({ ...configFields({ category: "assumed", source: { kind: names.length ? "skill" : "other", name: names.length ? String(names[0]).replace(/ \(.*$/, "") : "Returning projectiles" } }), id: `condition:${RETURNING_SWITCH}`, toggle: RETURNING_SWITCH, label: "Returning projectiles hit the dummy", on, value: names.length > 0, note: !on ? off : names.length ? `Best case: each projectile of ${names.join(", ")} hits the dummy again on its way back` : "Not applied: no Projectile skill here passes through the dummy",
      text: `Returning projectiles: ${!on ? "inactive (condition off)" : names.length ? `${names.join(", ")}: each projectile passes through the dummy and hits it once more on its way back (best case, provisional)` : "no Projectile skill here passes through the dummy (Penetration)"}; lines: ${returning.join("; ")}.` });
  }
  const ice = iceCageAssumption(planner);
  if (ice) items.push(ice);
  // Aegis of Fire up when a hit lands (defence audit 2026-10-13; src/aegis-of-fire.js): Effective HP only, no damage figure.
  const aegis = aegisOfFireAssumption(planner);
  if (aegis) items.push({ ...configFields({ category: "assumed", source: { kind: "skill", name: "Aegis of Fire" } }), ...aegis });
  // Bard Song (Sing with the Tide; hero trait audit B13, src/selena-leftover-traits.js): the bubble cadence on the non-channeled skills,
  // listed when Selena – Sing with the Tide has such a skill. On: applied (the provisional reading); off: they keep their own casts.
  const bard = planner.singWithTheTide?.bardSong;
  if (bard?.selected && (bard.skills || []).length) {
    const on = requested[BARD_SONG_SWITCH] !== false;
    const names = (planner.skillHits || []).filter((hit) => hit.rate?.bardSong?.bound === "bubble").map((hit) => `${hit.name} (a bubble every ${hit.rate.bardSong.bubbleSeconds} s)`);
    items.push({ ...configFields({ category: "assumed", source: { kind: "hero", name: "Sing with the Tide" } }), id: `condition:${BARD_SONG_SWITCH}`, toggle: BARD_SONG_SWITCH, label: "Bard Song cadence (Sing with the Tide)", on, value: on && names.length > 0,
      note: !on ? "Off: the non-channeled skills keep their own casts" : names.length ? `Reading: ${names.join(", ")}; ${bard.detail} (provisional)` : "Not applied: no skill here casts manually (channeled, Mobility, triggered, rate-driven, Combo, Sentry and Terra-bound skills keep their cadence)",
      text: `Bard Song (hero trait audit B13, provisional): ${!on ? "switched off; the non-channeled skills keep their own casts" : names.length ? `${names.join(", ")}; ${bard.detail}` : "no skill takes the bubble cadence in this build"}.` });
  }
  for (const effect of (planner.lineEffects?.combat?.timedEffects || []).filter((item) => item.toggle && item.id !== "icePrison")) {
    if (items.some((item) => item.toggle === effect.id)) continue;
    const on = requested[effect.id] !== false;
    const same = (planner.lineEffects.combat.timedEffects || []).filter((item) => item.id === effect.id);
    const active = same.some((item) => item.active);
    items.push({ ...configFields(effect.config || {}), rowLabel: effect.label, id: `condition:${effect.id}`, toggle: effect.id, label: `${effect.label}${effect.source && effect.source !== effect.label ? ` (${effect.source})` : ""}`, on, value: active, note: !on ? off : active ? `Best case: ${effect.summary}` : `Not applied: ${effect.reason}`,
      text: `${effect.label} (${effect.source}): ${!on ? "inactive (condition off)" : active ? `best case, ${effect.summary || "applied"}` : `not applied: ${effect.reason}`}${on && active ? `; ${effect.reason}` : ""}.` });
  }
  // Ill Omen (src/ill-omen.js; the training dummy is immune, user-confirmed 2026-12-03): a best-case switch only for Reap Purification's
  // provisional continuous reading. Without it the recount assumptions state that the dummy is immune (withRecountConditionAssumptions).
  if (planner.illOmen?.reapPurification?.active) items.push({ ...configFields({ category: "assumed", source: { kind: "other", name: "Ill Omen" } }), id: "condition:illOmen", toggle: "illOmen", label: "Ill Omen with Reap Purification (every stack, a Boss included)", on: requested.illOmen !== false, value: planner.illOmen.main.applied, note: requested.illOmen === false ? off : `Best case: ${planner.illOmen.main.short || "Reap Purification"} (provisional)`, text: `${planner.illOmen.main.text} Ominous from ${planner.illOmen.ominousSource}; Cumulative Efficiency ${planner.illOmen.efficiency.percent}%${planner.illOmen.efficiency.capped ? " (capped at 100%)" : ""}.` });
  // Iris Nourishment (src/minion-damage-model.js): the Trait Skill pressed on cooldown; a trait that auto-triggers it forces it on.
  const nourishment = (planner.minions || []).map((minion) => minion.magus?.nourishment).find(Boolean);
  if (nourishment && !nourishment.autoTrait) items.push({ ...configFields({ category: "choice", source: { kind: "hero", name: "Trait Skill" } }), id: "condition:traitSkillOnCooldown", toggle: "traitSkillOnCooldown", label: "Trait Skill pressed on cooldown (Nourishment)", on: requested.traitSkillOnCooldown !== false, value: requested.traitSkillOnCooldown !== false, note: requested.traitSkillOnCooldown === false ? "Off: never cast, no Nourishment" : `Best case: cast every ${nourishment.traitCooldownSeconds ?? 5} s for Nourishment stacks`, text: `Trait Skill: ${requested.traitSkillOnCooldown !== false ? `best case, cast every ${nourishment.traitCooldownSeconds ?? 5} s for Nourishment stacks` : "never cast (condition off)"}.` });
  // Youga – The Ultimate One (src/youga-ultimate-one.js; provisional readings): the trait skills pressed on cooldown (the same
  // switch as Iris' Trait Skill), Recalled projectiles hitting the dummy, and Clockwork Core's every-Tangle-triggers reading.
  const youga = planner.yougaUltimateOne;
  if (youga?.active) {
    const traitNames = ["vault", "descent", "selves"].map((key) => youga.traitSkills?.[key] ? { vault: "Stasis Vault", descent: "Supreme Descent", selves: "Selves of All Realms" }[key] : null).filter(Boolean);
    if (traitNames.length && !items.some((item) => item.toggle === "traitSkillOnCooldown")) {
      const on = requested.traitSkillOnCooldown !== false;
      items.push({ ...configFields({ category: "choice", source: { kind: "hero", name: traitNames[0] } }), id: "condition:traitSkillOnCooldown", toggle: "traitSkillOnCooldown", label: `Trait Skills pressed on cooldown (${traitNames.join(", ")})`, on, value: on, note: on ? `Best case: each cast at t = 0 and whenever off cooldown${youga.vault ? `; Stasis Vault up ${Math.round(youga.vault.uptime * 1000) / 10}%` : ""}${youga.selves ? `; Selves of All Realms up ${Math.round(youga.selves.uptime * 1000) / 10}%` : ""}` : "Off: never pressed (no Vault, Recall, Chains or Selves)",
        text: `Youga trait skills (${traitNames.join(", ")}): ${on ? "best case, pressed whenever off cooldown (cast at t = 0)" : "never pressed (condition off)"}.` });
    }
    if (youga.core?.applied && youga.traitSkills?.vault && youga.projectile?.canRecall) {
      const on = requested.yougaRecall !== false;
      items.push({ ...configFields({ category: "assumed", source: { kind: "hero", name: "Stasis Vault" } }), id: "condition:yougaRecall", toggle: "yougaRecall", label: "Recalled projectiles hit the dummy", on, value: on && (youga.solved?.recallHitsPerUse || 0) > 0, note: !on ? "Off: Recalls give Centralization but no extra hit" : `Best case: each Recall is one more full-damage hit (${Math.round((youga.solved?.recallHitsPerUse || 0) * 1000) / 1000} per use; Max Recall Count ${youga.projectile.maxRecall}, base 1 once per trajectory: user-supplied 2026-10-18)`,
        text: `Recall (user-supplied 2026-10-18; the return path crossing the dummy is a best case): ${on ? `a projectile the Core fires inside the Stasis Vault (the player's casts fire nothing: user-decided 2026-10-18) that passes through the dummy, touches the vault and is Recalled hits it again at full damage, once per Recall (${Math.round((youga.solved?.recallHitsPerUse || 0) * 1000) / 1000} extra hits per use)` : "Recalled projectiles are not counted as hitting the dummy (condition off)"}.` });
    }
    if (youga.core?.applied) {
      const on = requested.clockworkTangles !== false;
      items.push({ ...configFields({ category: "assumed", source: { kind: "hero", name: "Clockwork Core" } }), id: "condition:clockworkTangles", toggle: "clockworkTangles", label: "Clockwork Core: every Tangle triggers the skill", on, value: on, note: on ? `Reading: ${youga.tangles.max} Tangles on the Core, each casting ${youga.main.name} at its casting interval (Core triggers, no Spell Burst; user-supplied 2026-10-18); only the Core triggers hit: the player's casts only summon or move the Core (user-decided 2026-10-18 from game-code evidence)` : "Off: one use per casting interval (the ordinary Tangle reading)",
        text: `Clockwork Core (user-supplied 2026-10-18): ${on ? `${youga.tangles.max} Tangles attached to the Core each trigger ${youga.main.name} at its casting interval; only these Core triggers hit, the player's casts only summon or move the Core (user-decided 2026-10-18 from game-code evidence); Tangle casts cannot activate Spell Burst` : "one use per casting interval (condition off)"}.` });
    }
  }
  // Tangle cadence (core audit B8, src/tangle-model.js): listed when the build activates 2+ Tangles on the dummy ("You can apply N
  // additional Tangle(s) to enemies", Peculiar Vibe); each activated Tangle triggers the Spell at its casting interval.
  const tangles = planner.tangles;
  if (tangles && tangles.activated > 1 && (tangles.setups || []).some((setup) => !setup.clockworkCore)) {
    const on = requested.tangleTriggers !== false;
    items.push({ ...configFields({ category: "assumed", source: { kind: "other", name: "Tangle" } }), id: "condition:tangleTriggers", toggle: "tangleTriggers", label: "Every activated Tangle triggers its Spell", on, value: Boolean(tangles.triggers?.applied), note: on ? `Reading: ${tangles.activated} Tangles attached to the dummy, each casting the Spell at its casting interval (uses × ${tangles.activated}; manual rule 1001020420, provisional)` : "Off: one use per casting interval",
      text: `Tangle cadence (core audit B8; provisional): ${tangles.triggers?.text || ""}.` });
  }
  // Command (Mighty Guard; src/minion-cores.js commandState): listed when a Command gain line and a Synthetic Troop Minion are present.
  const command = planner.minionCores?.command;
  if (command && (planner.minions || []).some((minion) => minion.modeled && COMMAND_FAMILIES.includes(minion.family))) {
    const on = requested.fullCommand !== false;
    const held = `${command.perSecond} Command per second against a return of ${command.returnPerSecond} + ${command.returnPerPoint} per point (13 + 0.7 per point × Command Return Speed) holds ${command.points} Command`;
    items.push({ ...configFields({ category: "derived", source: { kind: "core", name: "Command" }, effect: on && command.value > 0 ? `+${command.value}% troop damage` : null, sourceText: on ? `${command.points} Command held` : null }), id: "condition:fullCommand", toggle: "fullCommand", label: "Command held (Command per second)", on, value: on && command.value > 0, note: on ? `${held}, +${command.value}% additional damage for Synthetic Troop Minions (game attrs 3620, 3621)` : "Off: no Command held",
      text: `Command (${command.sources.map((item) => item.source ?? item).join(", ")}): ${on ? `${held} × 3% = +${command.value}% additional Synthetic Troop Minion damage (game attrs 3620, 3621, hyperlink 750's 13 / 10 / 7, manual 1001011927; Command Return Speed scaling the per-point part too: user decision 2026-11-23)` : "no Command held (condition off)"}.` });
  }
  // Storm's Command (core audit B8, src/storm-command.js): each Warcry on the board cast whenever its cooldown is ready.
  const warcry = planner.lineEffects?.combat?.warcry;
  if (warcry?.hasWarcries) {
    const on = requested.warcriesOnCooldown !== false;
    items.push({ ...configFields({ category: "choice", source: { kind: "core", name: "Storm's Command" }, effect: warcry.active ? `+${warcry.value}% additional Attack Damage` : null }), id: "condition:warcriesOnCooldown", toggle: "warcriesOnCooldown", label: "Warcries cast on cooldown (Storm's Command)", on, value: Boolean(warcry.active), note: on ? (warcry.active ? `Best case: ${warcry.count} different Warcries cast in the last ${warcry.windowSeconds} s, +${warcry.value}% additional Attack Damage` : `Not applied: ${warcry.reason}`) : "Off: no Warcry cast, no Storm's Command bonus",
      text: `Storm's Command (${warcry.sources.join(", ")}): ${warcry.reason}. The Warcries' own casts are not taken from the main skill's time.` });
  }
  // Cruelty / Precise: Cruelty (skill-mechanics census batch 2; src/aura-effects.js auraOwnStackEffect): the Aura's own stacks.
  const crueltyAuras = (planner.aura?.entries || []).filter((entry) => entry.context !== "town" && /^(?:Precise: )?Cruelty$/.test(entry.name));
  if (crueltyAuras.length || (planner.aura?.entries || []).some((entry) => /^(?:Precise: )?Cruelty$/.test(entry.name))) {
    const on = requested.crueltyStacks !== false;
    const held = crueltyAuras.find((entry) => entry.ownStackEffect);
    items.push({ ...configFields({ category: "derived", source: { kind: "aura", name: (held || crueltyAuras[0])?.name || "Cruelty" }, effect: held ? `${held.ownStackEffect.stacks} / ${held.ownStackEffect.maxStacks ?? held.ownStackEffect.stacks} stacks` : null, uptime: held ? 1 : null }), id: "condition:crueltyStacks", toggle: "crueltyStacks", label: "Cruelty stacks held at the cap", on, value: Boolean(held), note: on ? (held ? `Best case: ${held.ownStackEffect.stacks} stacks × ${held.ownStackEffect.perStackPercent}% = ×${Math.round(held.ownStackEffect.factor * 1e4) / 1e4} additional Aura Effect` : "Not applied") : "Off: no stacks (the Aura's base effect only)",
      text: `Cruelty stacks (game affix 50355540; provisional): ${on ? `${held ? held.ownStackEffect.stacks : 40} stacks held (${held ? held.ownStackEffect.chancePercent : 40}% chance for ${held ? held.ownStackEffect.stacksPerGain : 5} stacks per hit on an Elite; the dummy is a Boss), +${held ? held.ownStackEffect.perStackPercent : 2.5}% additional Aura Effect each, one term` : "none (condition off)"}.` });
  }
  return items;
}

// User rules 2026-10-14: "count those even with standing still because in the real game you are always moving" (recently
// moved lines such as Rushed) and "damage is always active since mobility skills usage is constant with most builds as long as
// they have a mobility skill in their skills somewhere" (after using Mobility Skills lines, Blessing gains). Listed only when a
// modeled line depends on them; each is switched off through combat.bestCaseOverrides.
// The setupKey of the Mobility skill the press rotation presses (the Config tab nests "Moved recently" and "Mobility Skill used recently"
// under its Skill use row; display only): the first pressed skill whose name is on the line state's Mobility list.
function pressedMobilityKey(planner) {
  const names = new Set(planner.lineEffects?.state?.mobilitySkillNames || []);
  return (planner.hitRateFacts?.pressInputs?.skills || []).find((skill) => skill.kind === "pressed" && names.has(skill.name))?.key ?? null;
}

function movementBestCase(planner, requested) {
  const off = "Off: left out of the dummy figures";
  const items = [];
  const moved = movedReaders(planner);
  if (moved.length) {
    const on = requested.movedRecently !== false;
    items.push({ ...configFields({ category: "choice", source: { kind: "other", name: "Movement" }, providedBy: pressedMobilityKey(planner) }), id: "condition:movedRecently", toggle: "movedRecently", label: "Moved recently", on, value: on, note: on ? "Best case: you reposition between attacks, even when standing still is chosen" : off, text: `Moved recently: ${on ? "active (best-case assumption, user rule 2026-10-14: you are always moving in the real game; held even while standing still)" : "inactive (condition off)"}; lines: ${moved.join("; ")}.` });
  }
  const mobility = mobilityReaders(planner);
  if (mobility.length) {
    const on = requested.mobilitySkillUsed !== false;
    const names = planner.lineEffects?.state?.mobilitySkillNames || [];
    const value = on && names.length > 0;
    items.push({ ...configFields({ category: "choice", source: { kind: names.length ? "skill" : "other", name: names[0] || "Mobility Skill" }, providedBy: pressedMobilityKey(planner) }), id: "condition:mobilitySkillUsed", toggle: "mobilitySkillUsed", label: "Mobility Skill used recently", on, value, note: !on ? off : names.length ? `Best case: ${names.join(", ")} used constantly` : "Not applied: no Mobility Skill on the skill board", text: `Mobility Skill used recently: ${!on ? "inactive (condition off)" : names.length ? `active (best-case assumption, user rule 2026-10-14: mobility skill use is constant; ${names.join(", ")} on the skill board)` : "not applied: no Mobility Skill on the skill board"}; lines: ${mobility.join("; ")}.` });
  }
  return items;
}

// Ice Puppet's Ice Cage (pact badge audit 2026-10-13): listed whenever the build has the pact line, switched by the icePrison
// condition (the Config tab's best-case list). Exported for tests.
export function iceCageAssumption(planner) {
  const cages = planner.lineEffects?.combat?.iceCage || [];
  if (!cages.length) return null;
  const on = requestedCombatConditions(planner.state?.combat || {}).icePrison !== false;
  const active = cages.some((cage) => cage.active);
  // Each pulse renews every stack and the stacks multiply (buff 100020, src/ice-cage-ramp.js): the long-run average of that value is held.
  const detail = cages.map((cage) => `${cage.source}: up to ${cage.stacks} × +${cage.perStackPercent}% additional Cold Damage taken, ${cage.heldStacks} on average${cage.active ? ` (+${cage.valuePercent}% applied)` : ` (not applied: ${cage.reason})`}`).join("; ");
  const ramp = active ? iceCageRampText(cages) : "";
  const note = !on ? "Off: the Ice Cage Cold Damage taken is left out" : active ? `Best case: up to ${cages[0].stacks} × +${cages[0].perStackPercent}% Cold Damage taken, multiplied, each pulse renewing them for ${cages[0].layerSeconds} s from a cast at t = 0 in the 5 s / 20 s windows, ${cages[0].heldStacks} on average in sustained figures` : `Not applied: ${cages[0].reason}`;
  return { ...configFields({ category: "derived", source: { kind: "pact", name: "Ice Puppet" }, effect: active ? `${cages[0].heldStacks} Ice Cage stacks` : null }), id: "condition:icePrison", toggle: "icePrison", label: "Ice Cage (Ice Puppet)", on, value: active, note, text: `Ice Cage (Ice Puppet): ${on ? `best case, ${cages[0].heldStacks} stacks on average on a Frostbitten dummy (provisional cast timing)` : "inactive (condition off)"}; ${detail}${ramp ? `; ${ramp}` : ""}.` };
}

function movementAssumption(planner) {
  const idyll = "Idyll of the Tide stacks persist while the Tide is up, so standing still does not reduce them";
  const sources = [...(planner.blessings?.entries || []).flatMap((blessing) => blessing.gainSources.filter((source) => source.movement).map((source) => `${blessing.name} Blessing from ${source.source}`)),
    ...supportConditionClauses(planner).filter((clause) => ["standingStill", "moving"].includes(clause.condition)).map((clause) => `${clause.skill} / ${clause.support} (${clause.condition === "moving" ? "while moving" : "while standing still"})`),
    // Passive lines in the Movement group (Static while standing still, Hare's Agility's stacks on leaving Stand Still; core
    // audit batch B2; Q10, user-confirmed 2026-10-18).
    ...[...new Set((planner.lineEffects?.lines || []).filter((line) => line.group === "movement").map((line) => `${line.source} ("${line.text}", ${line.active ? "active" : "inactive"})`))]];
  if (!sources.length) return { id: "movement", value: "no effect", text: `Moving vs standing still: ${idyll}; no other modeled condition depends on movement, so the recount is the same either way.` };
  const moving = planner.conditions?.moving !== false;
  return { id: "condition:moving", value: moving, text: `Moving vs standing still: ${moving ? "moving" : "standing still"}. Movement-dependent sources: ${sources.join(", ")} (movement buffs at max while moving; standing-still buffs only while standing still); ${idyll}.` };
}

// A support on an active skill that reads the hit's Skill Area bonuses (Berserking Blade: Rampage, Blazing Bullet: Ignition Point;
// src/support-conditional-batch4.js): the combat-only Skill Area sources then move damage (2026-11-05; 3 T Berserking G4, 2026-11-24).
function setupsReadSkillArea(setups, activeNames) {
  return setupsReadingSkillArea(setups, activeNames).length > 0;
}
function setupsReadingSkillArea(setups, activeNames) {
  return setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support.enabled !== false && /bonus(?:es)? and additional bonus(?:es)? to Skill Area/i.test([...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""].join("\n"))));
}

// An active setup whose speed reads the combat Movement Speed (line sweep 2026-11-24): the Mobility attacks' own 75% share (recipe 811059904,
// src/skill-hit-model.js MOVEMENT_ATTACK_SPEED_SKILLS) and any Mobility skill when the build carries "X% of the bonuses for Movement Speed is also
// applied to the Attack and Cast Speed / Cooldown Recovery Speed of Mobility Skills" (records 970091904 / 256691184). The Rehan module's held
// Movement Speed parts read In calc with one (src/rehan-traits.js berserkMove).
function setupsReadMovementSpeed(setups, activeNames, modifierTexts = []) {
  const active = setups.filter((setup) => setup.enabled !== false && setup.role !== "support" && activeNames.has(setup.name));
  if (active.some((setup) => MOVEMENT_ATTACK_SPEED_SKILLS.has(setup.name))) return true;
  // A support's "X% of the bonuses for Movement Speed is also applied to the additional Attack Speed of the skill" (Thunder Spike: Rumbling Thunder,
  // Groundshaker: Wrathful Vault; recipe 811059904, src/support-chunk8.js movementToAttackSpeed): its skill's speed reads the Movement Speed too.
  if (active.some((setup) => (setup.supports || []).some((support) => support.enabled !== false && /bonuses for Movement Speed is also applied to the additional Attack Speed/i.test([...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""].join("\n"))))) return true;
  return modifierTexts.some((line) => MOBILITY_MOVEMENT_SHARE_LINE.test(normalizeLineText(String(line.text ?? "")).trim())) && active.some((setup) => (setup.tags || []).includes("Mobility"));
}

export function calculatePlanner(input) {
  const state = normalizePlannerState(input);
  // Automatic mode compares the exclusive groups on this first pass: its display-only tail (the 5 s variation and the recount timeline) waits
  // and runs only if this pass is still the one shown after them (below), so a build an alternative wins pays the tail once, on the winner
  // (planner performance 2026-11-29). The tail gives the planner a full pass would have returned, as for a winning alternative.
  const automatic = state.combat.conditionMode !== "manual";
  let planner = automatic ? calculatePlannerOnce(state, {}, { skipVariation: true, deferDisplayTail: true, tailLater: true }) : calculatePlannerOnce(state);
  const deferredFirst = automatic ? planner : null;
  const assumptions = [];
  let chosenOverrides = {};
  // The winning alternative whose display-only tail is still owed: it runs once, after the last group, on the planner that stands (a later
  // group's winner replaces it), not once per winning group (planner performance 2026-12-15, option 3).
  let pendingTail = null;
  if (state.combat.conditionMode !== "manual") {
    const pins = exclusiveChoicePins(state.combat);
    for (const group of exclusiveConditionGroups) {
      // A group whose lines the build does not carry is never compared (its pin, a stored switch, applies as before).
      if (group.present && !group.present(planner)) continue;
      // A choice pinned on the Config tab ("Choices that can't both hold"): the pinned option applies (the state already
      // carries it), and the comparison runs without the pin only to mark which option is the best case.
      const keys = [...new Set(group.alternatives.flatMap((option) => Object.keys(option.overrides)))];
      const pinnedKeys = keys.filter((key) => typeof pins[key] === "boolean");
      if (pinnedKeys.length) {
        const unpinned = withoutExclusiveChoicePins(state, pinnedKeys);
        const base = calculatePlannerOnce(unpinned, chosenOverrides, { skipVariation: true });
        const result = compareExclusiveGroup(group, base, unpinned, chosenOverrides);
        if (!result) continue;
        // The matching alternative with the most overrides (the Distance group's 10 m option carries nearTarget false too).
        const pinnedAlternative = result.compared.slice(1).filter((option) => Object.entries(option.overrides).every(([key, value]) => pins[key] === value)).sort((a, b) => Object.keys(b.overrides).length - Object.keys(a.overrides).length)[0];
        assumptions.push({ group: group.label, chosen: (pinnedAlternative || result.compared[0]).label, best: result.best.label, pinned: true, compared: result.compared });
        continue;
      }
      const result = compareExclusiveGroup(group, planner, state, chosenOverrides);
      if (!result) continue;
      const { best, compared } = result;
      chosenOverrides = { ...chosenOverrides, ...best.overrides };
      // The winning candidate is the same pass as a recompute with chosenOverrides (same inputs); only its display-only tail (the 5 s
      // variation and the recount timeline), skipped in the comparison, still has to run (planner performance 2026-11-08), after the last
      // group (pendingTail): the later groups compare on the pass itself, which the tail does not change.
      if (best.planner !== planner) planner = pendingTail = best.planner;
      assumptions.push({ group: group.label, chosen: best.label, best: best.label, compared });
    }
  }
  if (pendingTail && planner === pendingTail) planner = withDisplayTail(planner);
  // The first pass stands: its display-only tail now (a pass with none, which no first pass is, is computed again in full).
  if (deferredFirst && planner === deferredFirst) planner = displayTails.has(planner) ? withDisplayTail(planner) : calculatePlannerOnce(state);
  // The steady figures the safety net of the best-case list compares (hiddenOffSwitches), before the tick engine writes the windows.
  const steadyFigures = switchFigures(planner);
  // Follower buffs the build cannot use (no damage over time / Spell damage / Steep Strike hit) are listed as not applied.
  try { settleFollowerBuffs(planner, plannerEngines(planner)); } catch (error) { planner.warnings.push(`Follower buffs could not be settled (${error?.message || error}).`); }
  // The tick engine drives the recount timeline and the 5 s / 20 s windows (chunk 15, 2026-11-01; src/tick-recount.js): once, on the
  // final pass only. The comparison passes above keep the steady windows, so the exclusive-condition choice stays cheap.
  // On a failure the final pass's metadata-only recount is computed in full (src/tick-recount.js withFullDummyRecount), so the planner's own
  // timeline is shown; if that fails too, no recount (a metadata-only timeline has no series to show).
  try { planner = driveWithTickEngine(planner); } catch (error) { try { planner = withFullDummyRecount(planner); } catch (inner) { planner = { ...planner, dummyRecount: null }; planner.warnings.push(`Dummy recount timeline could not be computed (${inner?.message || inner}).`); } planner.warnings.push(`Tick engine recount could not be run (${error?.message || error}); the planner's own recount timeline is shown.`); }
  let dummyRecount = null;
  try { dummyRecount = withRecountConditionAssumptions(planner.dummyRecount, assumptions, planner); } catch (error) { planner.warnings.push(`Dummy recount assumptions could not be listed (${error?.message || error}).`); }
  let bestCase = [];
  try { bestCase = bestCaseAssumptions(planner); } catch (error) { planner.warnings.push(`Best-case assumptions could not be listed (${error?.message || error}).`); }
  // Each skill's uptime for its hover tooltip (display only, src/skill-uptime.js; user request 2026-11-15): read from this result.
  let uptime = {};
  try { uptime = skillUptimeOf(planner); } catch (error) { planner.warnings.push(`Skill uptimes could not be listed (${error?.message || error}).`); }
  // With the "Hit recently" choice on the Config tab, the "Hit or blocked recently" switch would be a second control on the same key.
  if (assumptions.some((item) => item.group === "Hit recently")) bestCase = bestCase.filter((item) => item.toggle !== "blockedRecently");
  // Likewise the "Mobility presses while standing still" choice and the "Mobility Skill used recently" switch (src/standing-still-break.js).
  if (assumptions.some((item) => item.group === "Mobility presses while standing still")) bestCase = bestCase.filter((item) => item.toggle !== "mobilitySkillUsed");
  try { bestCase = [...bestCase, ...hiddenOffSwitches(state, chosenOverrides, bestCase, assumptions, steadyFigures)]; } catch (error) { planner.warnings.push(`Switched-off assumptions could not be checked (${error?.message || error}).`); }
  return { ...planner, assumptions, dummyRecount, bestCaseAssumptions: bestCase, skillUptime: uptime };
}

// The safety net of the best-case list (2026-12-12): no switch the user turned off may become unreachable while it does something. A stored
// "off" that no row and no choice shows is looked up on the same build with it switched on: it gets a row, switched off, when it is listed
// there or a figure differs. One that nothing on the build reads (a saved build whose gear changed) changes nothing, so it stays hidden; its
// row comes back with the gear. The switches known today keep their own rows (tests/best-case-rows.test.js), so the extra pass runs only for
// such a leftover. Keys that are never a row: "Own buffs built before the fight" (always in the Scenario section) and the choices' keys but the
// two that are also switches.
// (prebuiltSelfBuffs: the retired "Own buffs built before the fight" switch, user rule 2026-12-17; a saved override is ignored, never checked.)
const KEYS_WITHOUT_ROW = new Set(["prebuiltSelfBuffs", ...exclusiveConditionGroups.flatMap((group) => group.alternatives.flatMap((option) => Object.keys(option.overrides)))].filter((key) => key !== "blockedRecently" && key !== "mobilitySkillUsed"));
const switchFigures = (planner) => [planner.damagePaths?.sustained?.totalDps ?? planner.dummyRecount?.steady?.dps ?? 0, dummyTwentySecondDps(planner) || 0];
// A row's label where no list names the switch: its id in words ("followerAffixFortifyLine" → "Follower affix fortify line").
const switchLabel = (id) => id.replace(/([A-Z])/g, (letter) => ` ${letter.toLowerCase()}`).replace(/^./, (letter) => letter.toUpperCase());
function hiddenOffSwitches(state, chosenOverrides, rows, assumptions, figures) {
  const shown = new Set([...rows.map((item) => item.toggle), ...assumptions.flatMap((item) => (item.compared || []).flatMap((option) => Object.keys(option.overrides || {})))]);
  const hidden = Object.entries(state.combat.bestCaseOverrides || {}).filter(([id, on]) => on === false && !shown.has(id) && !KEYS_WITHOUT_ROW.has(id)).map(([id]) => id);
  if (!hidden.length) return [];
  const switchedOn = (ids) => calculatePlannerOnce({ ...state, combat: { ...state.combat, bestCaseOverrides: { ...state.combat.bestCaseOverrides, ...Object.fromEntries(ids.map((id) => [id, true])) } } }, chosenOverrides, { skipVariation: true, deferDisplayTail: true });
  const moved = (planner) => switchFigures(planner).some((value, index) => Math.abs(value - figures[index]) > 1e-9 * Math.max(1, Math.abs(figures[index])));
  const on = switchedOn(hidden), listed = new Map(bestCaseAssumptions(on).map((item) => [item.toggle, item.label]));
  const rest = hidden.filter((id) => !listed.has(id));
  const moving = !rest.length || !moved(on) ? [] : hidden.length === 1 ? rest : rest.filter((id) => moved(switchedOn([id])));
  return hidden.filter((id) => listed.has(id) || moving.includes(id)).map((id) => {
    const label = listed.get(id) ?? switchLabel(id);
    return { id: `condition:${id}`, toggle: id, label, on: false, value: false, note: "Off: left out of the dummy figures", text: `${label}: inactive (condition off).` };
  });
}

// One exclusive group compared on the 20 s dummy figure from `planner` (computed from `state` with `chosenOverrides`).
// Each compared entry carries the condition overrides that select it (the default's are the alternatives' keys negated), so
// the Config tab can pin an option by storing them in combat.bestCaseOverrides.
function compareExclusiveGroup(group, planner, state, chosenOverrides) {
  const alternatives = group.alternatives.filter((option) => option.possible(planner));
  if (!alternatives.length) return null;
  const defaultLabel = typeof group.defaultLabel === "function" ? group.defaultLabel(planner) : group.defaultLabel;
  const defaultOverrides = Object.fromEntries(alternatives.flatMap((option) => Object.entries(option.overrides)).map(([key, value]) => [key, !value]));
  let best = { label: defaultLabel, planner, figure: dummyTwentySecondDps(planner), overrides: {} };
  const compared = [{ label: defaultLabel, twentySecondDps: best.figure, overrides: defaultOverrides }];
  for (const option of alternatives) {
    // The Monte Carlo variation and the recount timeline are display-only, so the comparison skips them; the caller runs them on a
    // winning alternative only (withDisplayTail).
    const candidate = calculatePlannerOnce(state, { ...chosenOverrides, ...option.overrides }, { skipVariation: true, deferDisplayTail: true });
    const figure = dummyTwentySecondDps(candidate), label = option.labelOf ? option.labelOf(planner) : option.label;
    compared.push({ label, twentySecondDps: figure, overrides: option.overrides });
    if (figure > best.figure) best = { label, planner: candidate, figure, overrides: option.overrides };
  }
  return { best, compared };
}

// Pinned exclusive choices in automatic mode: the Config tab stores them in combat.bestCaseOverrides ("Reset to best case"
// clears them); a saved nearTarget false in the conditions applies in automatic mode too (Chromatic Shot run C).
function exclusiveChoicePins(combat = {}) {
  const pins = {};
  if (combat.conditions?.nearTarget === false) pins.nearTarget = false;
  for (const [key, value] of Object.entries(combat.bestCaseOverrides || {})) if (typeof value === "boolean") pins[key] = value;
  return pins;
}

function withoutExclusiveChoicePins(state, keys) {
  const strip = (map = {}) => Object.fromEntries(Object.entries(map).filter(([key]) => !keys.includes(key)));
  return { ...state, combat: { ...state.combat, conditions: strip(state.combat.conditions), bestCaseOverrides: strip(state.combat.bestCaseOverrides) } };
}

// A comparison pass's display-only tail, kept off the result (calculatePlannerOnce deferDisplayTail): planner → () => the planner as a
// full pass would have returned it.
const displayTails = new WeakMap();
function withDisplayTail(planner) {
  const run = displayTails.get(planner);
  if (!run) throw new Error("withDisplayTail: the pass carries no deferred display tail");
  displayTails.delete(planner);
  return run();
}

// The consumption settled at the planner's own final uses (F1 of research/build-4t-berserking-audit-2026-11-29.md, user-approved
// 2026-11-29). Every "… consumed recently" reader and the Life balance read the uses the hit pass measured (hitRateFacts.resource, and
// hitRateFacts.rehan for the Seething Spirit's casts and the Rage cycle), and that pass has no consumption state. A build whose consumption
// feeds its own use rate (the Vorax neck's "+X% Attack Speed for every N Life consumed recently", record 850123584: node 612 on data type
// 10000000, node 306 of attr 60011 mod 3, linear) then read them below its own final rate. So a second pass re-measures its consume uses on
// its own final hits (consumeRemeasures: the hit pass's measurement, on the hits as they stand at the end of the pass) and, when they move,
// runs again on them until they stop moving. A build whose facts hold no consumption (no hitRateFacts.resource) is never re-measured, and
// one whose re-measured use rates agree with the ones it read keeps its first second pass exactly. The test is on the use rates the
// consumption, the Life balance and the Seething Spirit read (consumeUseRate); the whole measurement is fed back, so the Rage cycle's
// rates stay paired with the Attack Speed they were measured at.
// The tolerance is the measurement's own floor, not a tight one: the Life balance places each consume on whole 30 Hz frames with one
// accumulator per stream (src/life-balance.js), so the settled Life level, and with it the consumption and the use rate, steps by about
// 1e-4 relative as the rates move, and the iteration wanders there (2026-11-29: 10 T Frost Spike's use rates between 5e-5 and 6e-4 from the
// fifth pass, 4 T Berserking's between 1e-5 and 4e-4), so 1e-9 is out of reach.
// The passes contract about ×0.1 (4 T Berserking) to ×0.3 (10 T Frost Spike) each, so the first pass within CONSUME_SETTLE_TOLERANCE
// stands; at most CONSUME_SETTLE_MAX_PASSES second passes. Each second pass of such a build defers its display-only tail, which runs once,
// on the pass that stands; a pass that stands after the loop ran carries `consumeSettle` (the passes and each pass's largest relative change).
const consumeRemeasures = new WeakMap();
const CONSUME_SETTLE_TOLERANCE = 1e-3;
const CONSUME_SETTLE_MAX_PASSES = 8;
// The use rates the agreement reads: every value of the resource facts (resourceUseFacts) and the Rehan facts' use rates, not the crit
// share, Burst's crit chance or the Attack Speed they were measured at.
const CONSUME_REHAN_USE_KEYS = new Set(["meleeCasts", "channelStacks", "skillUses", "rangedUses", "attackUses", "hitUses", "mainUses", "spiritMainUses", "attackSteps", "mainStepsPerUse"]);
const consumeUseRate = (path) => path.startsWith(".resource") || (path.startsWith(".rehan.") && CONSUME_REHAN_USE_KEYS.has(path.slice(".rehan.".length)));
// The numbers of a consume-use measurement by path (Maps by key, arrays by index), and its shape (paths, and the non-numeric values but strings).
function consumeLeaves(value, path = "", out = { numbers: new Map(), shape: [] }) {
  if (typeof value === "number") { out.numbers.set(path, value); out.shape.push(path); }
  else if (value instanceof Map) { out.shape.push(`${path}:map`); for (const [key, item] of value) consumeLeaves(item, `${path}<${String(key)}>`, out); }
  else if (Array.isArray(value)) { out.shape.push(`${path}:array`); value.forEach((item, index) => consumeLeaves(item, `${path}[${index}]`, out)); }
  else if (value && typeof value === "object") { for (const key of Object.keys(value)) consumeLeaves(value[key], `${path}.${key}`, out); }
  else out.shape.push(typeof value === "string" ? `${path}:string` : `${path}=${String(value)}`);
  return out;
}
// The largest relative change between the use rates a pass read and the ones re-measured on its final hits (Infinity when the shapes differ).
export function consumeUseChange(read, measured) {
  const a = consumeLeaves(read), b = consumeLeaves(measured);
  if (a.shape.length !== b.shape.length || a.shape.some((item, index) => item !== b.shape[index])) return Infinity;
  let largest = 0;
  for (const [path, x] of a.numbers) {
    if (!consumeUseRate(path)) continue;
    const y = b.numbers.get(path);
    if (Number.isNaN(x) && Number.isNaN(y)) continue;
    const change = Math.abs(x - y) / Math.max(1, Math.abs(x), Math.abs(y));
    largest = Number.isNaN(change) ? Infinity : Math.max(largest, change);
  }
  return largest;
}
// `run(facts, settling)`: the second pass on those facts (settling: with its display-only tail deferred). `fullTail`: the caller asked for it.
// `tailLater` (calculatePlanner's first pass, whose display-only tail waits until the exclusive groups are compared): the pass that stands keeps
// its tail pending, and the settle's own fields are written on the planner that tail gives, as the full tail path writes them.
function settleConsumeUses(facts, run, { fullTail = false, tailLater = false } = {}) {
  // Only a build whose facts hold consumption is re-measured; its first second pass defers its display-only tail too, which then runs once,
  // on the pass that stands (the deferred tail gives the planner a full pass would have returned).
  if (!facts.resource) return run(facts, false);
  const finish = (chosen, after = null) => {
    if (tailLater) {
      const tail = displayTails.get(chosen);
      if (after && tail) displayTails.set(chosen, () => after(tail()));
      else if (after) after(chosen);
      return chosen;
    }
    const result = fullTail ? withDisplayTail(chosen) : chosen;
    return after ? after(result) : result;
  };
  const first = run(facts, true);
  let measured = consumeRemeasures.get(first);
  if (!measured) return finish(first);
  const read = (values) => ({ resource: values.resource, ...(values.rehan ? { rehan: values.rehan } : {}) });
  // The first second pass stands when its use rates did not move: every such build's result is the one it had before the loop.
  let change = consumeUseChange(read(facts), measured);
  if (change <= CONSUME_SETTLE_TOLERANCE) return finish(first);
  const changes = [change];
  let settled = null, latest = null, passes = 1;
  while (passes < CONSUME_SETTLE_MAX_PASSES) {
    const values = { ...read(facts), ...measured };
    const result = run({ ...facts, ...values }, true);
    passes += 1;
    latest = result;
    measured = consumeRemeasures.get(result);
    change = measured ? consumeUseChange(values, measured) : Infinity;
    changes.push(Number.isFinite(change) ? change : null);
    if (change <= CONSUME_SETTLE_TOLERANCE) { settled = result; break; }
    if (!measured) break;
  }
  return finish(settled || latest, (result) => {
    result.consumeSettle = { passes, settled: Boolean(settled), tolerance: CONSUME_SETTLE_TOLERANCE, changes };
    if (!settled) result.warnings = [...(result.warnings || []), `The consumption and the use rate it feeds did not settle within ${CONSUME_SETTLE_MAX_PASSES} second passes (relative changes ${changes.map((value) => value === null ? "n/a" : value.toExponential(2)).join(", ")}); the last pass is shown.`];
    return result;
  });
}

// Hold (Config tab, Skill use; user decision 2026-12-20): the held skill's whole-frame interval from the second pass's own hit. `facts` is the
// measuring pass's (its press classification is replaced, so later passes, the consume settle's included, read the settled interval);
// `passFacts` the facts this second pass runs on. At most HELD_SETTLE_MAX_PASSES extra passes; a warning when the frames do not settle.
const HELD_SETTLE_MAX_PASSES = 3;
function settleHeldUse(facts, passFacts, settling, run) {
  let current = passFacts, result = run(current, settling), passes = 0;
  const finalHit = (planner, key) => (planner?.skillHits || []).find((hit) => hit?.modeled && hit.setupKey === key);
  while (passes < HELD_SETTLE_MAX_PASSES) {
    const held = current.pressInputs?.held, hit = held && finalHit(result, held.key);
    const useSeconds = Number(hit?.rate?.effectiveUseTimeSeconds) || 0;
    if (!held || !(useSeconds > 0)) return result;
    const cooldown = Number(hit.rate?.effectiveCooldownSeconds) || 0;
    const rule = heldPressInterval(useSeconds, { hit, cooldownSeconds: cooldown, action: held.action ?? null });
    // Settled: the pass ran on its own final use time's interval (the A shown is the final hit's).
    if (held.useSource === "final" && Math.abs(rule.intervalSeconds - held.intervalSeconds) < 1e-12) return result;
    const pressInputs = withHeldUseTime(current.pressInputs, useSeconds, cooldown, hit);
    facts.pressInputs = pressInputs;
    current = { ...current, pressInputs };
    result = run(current, settling);
    passes += 1;
  }
  const held = current.pressInputs?.held, hit = held && finalHit(result, held.key);
  const last = hit ? heldPressInterval(Number(hit.rate?.effectiveUseTimeSeconds) || 0, { hit, cooldownSeconds: Number(hit.rate?.effectiveCooldownSeconds) || 0, action: held.action ?? null }) : null;
  if (last && Math.abs(last.intervalSeconds - held.intervalSeconds) > 1e-12) result.warnings = [...(result.warnings || []), `${held.name} held: its whole-frame interval did not settle within ${HELD_SETTLE_MAX_PASSES} passes (${held.frames} frames used, its final use time gives ${last.frames}); the last pass is shown.`];
  return result;
}

function calculatePlannerOnce(input, conditionOverrides = {}, { skipVariation = false, debuffHitRates = null, hitRateFacts = null, deferDisplayTail = false, tailLater = false, turnPasses = new Map() } = {}) {
  const requestedSkipVariation = skipVariation;
  // The damage types each modeled hit really deals, measured by the hit pass (null on the first pass: the profiles' types are read).
  // The press rotation the hit pass's rates set (pressRotation; null on the first pass).
  let pressRotationState = null;
  const dealtBySetup = hitRateFacts?.bySetup ? new Map([...hitRateFacts.bySetup].filter(([, facts]) => Array.isArray(facts?.dealtTypes) && facts.dealtTypes.length).map(([key, facts]) => [key, facts.dealtTypes])) : null;
  const validState = normalizePlannerState(input);
  // Removed Advanced fields (2026-11-12): a saved value no longer applies; the default is read (src/combat-condition-mode.js).
  const removedDefaultsCombat = withRemovedCombatDefaults(validState.combat);
  const normalizedState = removedDefaultsCombat === validState.combat ? validState : { ...validState, combat: removedDefaultsCombat };
  // Pact page limits (src/pact-limits.js; user decision 2026-10-21, a hard game rule): a saved or imported page past the Pact Point
  // budget or the 9 Micro / 4 Medium Destiny install limits keeps everything stored, and the calculation leaves the extra nodes and
  // kismets out (outermost first). The character level is the build's, else 100 (buildCharacterLevel).
  const pactLimits = resolvePactLimits(normalizedState.pacts, buildCharacterLevel(normalizedState));
  const pactState = pactLimits.effectivePacts === normalizedState.pacts ? normalizedState : { ...normalizedState, pacts: pactLimits.effectivePacts };
  // A two-handed weapon in Weapon 1 blocks Weapon 2 (user request 2026-11-22; in game the slot is unusable). A saved or imported
  // build that still holds an enabled Weapon 2 item keeps it stored, and the calculation drops it as a disabled slot is dropped, so
  // every reader (gear lines, base stats, implicits, Energy, level lines, the weapon model) leaves it out.
  const offHandBlock = twoHandedOffHandBlock(applyEquipmentOverrides(gear.items, pactState.equipmentOverrides), pactState.disabledEquipmentSlots);
  const state = offHandBlock?.stored ? { ...pactState, disabledEquipmentSlots: [...pactState.disabledEquipmentSlots, "secondaryHand"] } : pactState;
  // The Life and Mana group choices are manual-mode switches (Config tab); automatic mode resolves them by damage. A saved
  // nearTarget false still applies in automatic mode (Chromatic Shot run C, tests/chromatic-shot-dummy-reference.test.js).
  const requestedBase = requestedCombatConditions(state.combat);
  // A Life / Mana choice pinned on the Config tab (combat.bestCaseOverrides) stays.
  if (state.combat.conditionMode !== "manual") for (const key of ["lowLifeAssumed", "lowManaAssumed"]) if (typeof state.combat.bestCaseOverrides?.[key] !== "boolean") delete requestedBase[key];
  const requestedConditions = { ...requestedBase, ...conditionOverrides };
  const heroMemories = calculateHeroMemories(state.hero);
  const equipped = state.equippedSlateIds ?? slates.slates.map((slate) => slate.id);
  // Thea's Prophecy of Revelation (picked with its slot memory) replaces talents on the 4th activated panel (src/prophecy-of-revelation.js).
  // A trait level of 0 means no lines, and level lines never lift a slot from 0, so the trait lines at no bonus settle it.
  const prophecyOfRevelation = state.hero?.selectedHeroId === "thea-wisdom-of-the-gods" && prophecyOfRevelationInLines(heroTraitStatLines(state, heroMemories.baseTraitLevel, { all: 0, nonBase: 0 }, { artificialMoon: heroMemories.artificialMoon }));
  const talent = resolveTalentCandidate(talents, catalogue, state.talentRanks, state.talents, { prophecyOfRevelation });
  // A bare core-name affix ("Daze" on the captured Pedigree of Gods) is that core: written out in the slate core form, it is applied
  // and deduplicated like any slate core (user request 2026-10-21).
  const resolvedSlate = ((candidate) => ({ ...candidate, setup: { ...candidate.setup, slates: withExpandedBareSlateCores(candidate.setup.slates) } }))(resolveSlateCandidate(slates, equipped, state.slates));
  // Core talents never stack (user rule 2026-10-21; src/granted-core-lines.js resolveCoreCopies): one copy per core name, the talent
  // panel's first, then the placed slates', then belt blends', then other items'. The other copies leave the slates and the item
  // lines every reader sees (their badges read Inactive "core already active from …").
  let equipment = calculateEquipmentCandidate(gear.items, state.equipmentOverrides, snapshots[0], state.disabledEquipmentSlots);
  const coreSlatePlacements = state.slates.placements || slates.capturedPlacements;
  const coreCopies = resolveCoreCopies({
    panelCores: [...talent.activeCores],
    slates: resolvedSlate.setup.slates.filter((item) => equipped.includes(item.id) && coreSlatePlacements?.[item.id]),
    items: equipment.candidateItems.map((item) => ({ item, lines: effectiveGearModifierTexts(item) }))
  });
  const slate = coreCopies.slateAffixes.size ? { ...resolvedSlate, setup: { ...resolvedSlate.setup, slates: withoutInactiveSlateCores(resolvedSlate.setup.slates, coreCopies.slateAffixes) } } : resolvedSlate;
  if (coreCopies.gearLines.size) equipment = calculateEquipmentCandidate(gear.items, state.equipmentOverrides, snapshots[0], state.disabledEquipmentSlots, coreCopies.gearLines);
  const talentSlate = calculateTalentSlateCandidate({ talentSetup: talents, talentRanks: state.talentRanks, slateSetup: slates, equippedSlateIds: equipped, snapshot: snapshots[0], candidateTalentSetup: talent.setup, candidateSlateSetup: slate.setup });
  const offTheBeatenTrackTalent = talent.activeCores.has("Off The Beaten Track");
  // An equipped slate counts only once placed on the board, like every other slate line (levelSources.slates; core audit batch
  // B1, F7: before, an equipped but unplaced Pedigree core still fixed the Support Mana Multiplier).
  const offTheBeatenTrackSlate = slate.setup.slates.some((item) => equipped.includes(item.id) && (state.slates.placements || slates.capturedPlacements)?.[item.id] && slateTalentLines(item).some((effect) => /off the beaten track/i.test(effect)));
  const levelSources = {
    gear: equipment.allItems.filter((item) => !state.disabledEquipmentSlots.includes(item.slot)),
    talents: talent.setup.panels.map((panel) => {
      const source = catalogue[panel.name];
      const allocatedNodes = panel.allocatedNodes.map((node) => {
        const original = source?.nodes.find((entry) => String(entry.coordinate) === String(node.reflectedFrom || node.coordinate));
        return { ...original, ...node, description: node.description || original?.description || "" };
      });
      const points = allocatedNodes.reduce((sum, node) => sum + node.rank, 0);
      // talent.activeCores (src/candidate-sources.js) already drops a core that an Ethereal Prism on this panel replaces (or a
      // captured core replacement); without that check the replaced core's text still reached the text readers (core audit
      // 2026-10-18, research/core-talents-audit-2026-10-18.md).
      const activeCores = (source?.coreTalents || []).filter((core) => points >= core.unlockPoints && state.talents.coreSelections[`${panel.name}:${core.unlockPoints}`] === core.name && talent.activeCores.has(core.name));
      return { ...panel, allocatedNodes, activeCores };
    }),
    slates: slate.setup.slates.filter((item) => equipped.includes(item.id) && (state.slates.placements || slates.capturedPlacements)?.[item.id])
  };
  const pact = calculatePactCandidate(pacts, state.pacts, snapshots[0]);
  const modifierTexts = collectModifierTexts({ equipment, disabledSlots: state.disabledEquipmentSlots, talents: levelSources.talents, slates: levelSources.slates, talentState: state.talents, pactState: state.pacts, heroMemories });
  // The active Ethereal Prism lines for the Blur readers (Phantasmagoria's fixed Blur Rating, record 473158944; build-12t review F1).
  const prismLines = modifierTexts.filter((line) => line.origin === "prism");
  // The pass's line intake (src/line-intake.js, unification step 1 slice 1b): read by the generic hits (slice 2a) and by the late adapters
  // (addLateDamageTakenLine / addLateMechanicsLine, slices 3a / 3b) in pass (the default since slice 6) and shadow (which also compares it
  // with their own direct reading); "call", which never read it, was retired in step 2's slice 2.0c. It keeps the list itself (lines pushed
  // below are read on demand) and compiles nothing here.
  const lineIntake = createLineIntake({ lines: modifierTexts });
  // The pass's stat pool (unification step 2, slice 2.1b; src/stat-pool.js): made in every mode (step 3's slice A.1b retired ledger, which
  // made none). Each switched read site reads it (slices 2.2 to 2.18; pool, the default) or compares it with its own reading (oracle), and
  // under oracle each §3 read site also observes its stat against the record view (a finding per difference, a side channel). The pool is
  // handed to the read sites as a parameter, never on an object the result carries.
  const statPool = createStatPool({ intake: lineIntake, characterStatTotals });
  // The oracle's handle: the pool under TLI_POOL_STATS=oracle only, so pool mode builds none of the oracle's arguments (its read sites, the
  // line state, the line resolver, the skill hits and the Minion model take this handle).
  const statOracle = statPoolMode() === "oracle" ? statPool : null;
  // The speed / crit oracle (unification step 3, slice 3.0b; src/speed-pool.js): TLI_POOL_SPEED=oracle only. The speed and crit read sites
  // set their own value beside the record view (a finding per difference, a side channel); nothing reads it, no figure moves.
  const speedOracle = speedPoolMode() === "oracle";
  // Shielded (buff 353, held while a Shield is in the off-hand: "+15% Defense", "-5% additional Movement Speed"; src/held-weapon-buffs.js,
  // 2026-11-09): your own buff, town and combat (the 25 T panel's Armor Bonus hover lists it under Buff).
  modifierTexts.push(...heldWeaponBuffLines(equipment, state.disabledEquipmentSlots || []));
  // "When you have no Energy Shield" (Dual Kismet: Hatch Out, game affix 916287744, gate 217 Not): Max Energy Shield 0 from the stat lines
  // ("Your Max Energy Shield is fixed at 0" included; src/sealed-mana-compensation.js). Read once, only when a gated line asks.
  let energyShieldGateState = null;
  const noEnergyShieldGate = () => {
    if (energyShieldGateState) return energyShieldGateState;
    // Slice 2.6: the gate's sheet and its pool (the sheet and the per-attribute lines only: no Aura layer, `aura: false`) from the pass pool
    // under TLI_POOL_STATS=pool, compared under oracle.
    const totals = sheetAt(statPool, "hatchOutGate", { list: modifierTexts, planner: { state, heroMemories, equipment }, legacy: () => characterStatTotals({ modifierTexts, state, heroMemories, equipment }, { intake: lineIntake }) });
    // Oracle (§3.5): the gate's pool, the stat lines and the per-attribute lines only (no Aura Energy Shield; no held buffs yet).
    if (statOracle) { const perAttribute = perAttributePoolLines(modifierTexts, totals).maxEnergyShield; statOracle.observe("maxEnergyShield", "hatchOutGate", null, { list: modifierTexts, sheet: totals, defense: true, extra: { flat: perAttribute }, stats: Object.fromEntries(["strength", "dexterity", "intelligence"].map((key) => [key, Number(totals.byKey[key]?.value) || 0])), note: "before the held buffs exist (no record view buffs)" }); }
    return (energyShieldGateState = energyShieldGate(energyShieldPoolAt(statPool, "hatchOutGate", { modifierTexts, totals, aura: false, reduce: (extra) => resourcePool(totals, "maxEnergyShield", 0, { defense: true, extra }) })));
  };
  // Dual Kismet: Hatch Out's "-5 to Aura Skill Level" (game affix 916287744: field 2006400 = p0 on the Aura tag 6000160, behind the same gate
  // as its +30% Sealed Mana Compensation): a level source for Aura skills while the build has no Energy Shield (2026-11-05). Kismet lines are
  // not level sources otherwise (src/skill-level-bonuses.js reads gear, talents and slates).
  // Pact spirit lines are skill level sources too (G6, 2026-11-12; research/build-10t-iris2-erosion-magus-audit-2026-11-12.md): Scale of
  // Original Sin's "+2 Spirit Magus Skill Level" (record 557054: field 2006400 on the Spirit Magus tag 6000330) is the same write as the
  // talent's "+1 Spirit Magus Skill Level". Kismet lines are too (Rosa bug report check 2026-12-07, user-approved: Dual Kismet: God's
  // Fall's "+2 to all skills' level", Mirror Cracks' "-3 to Defensive Skill Level"; a Dual Kismet's lines are in the list once, from the
  // copy that applies, src/kismet-effects.js kismetSlotApplies), each with its own origin so its game id is looked up as a kismet's.
  // A gated line (Dual Kismet: Hatch Out's "-5 to Aura Skill Level … when you have no Energy Shield") is left out of the walk, active or
  // not: its levels come only through gatedLevels below, behind the gate.
  const pageSealed = pageSealedManaCompensation(modifierTexts, { noEnergyShield: () => noEnergyShieldGate().none });
  const gatedLevelLines = new Set(pageSealed.gated.map((entry) => entry.text));
  levelSources.pacts = modifierTexts.filter((line) => line.origin === "pact" || (line.origin === "kismet" && !line.lineEffect && !gatedLevelLines.has(line.text)));
  levelSources.gatedLevels = pageSealed.gated.filter((entry) => entry.active && entry.auraLevels).map((entry) => ({ name: entry.source, text: entry.text, levels: entry.auraLevels, tag: "Aura", note: "no Energy Shield (game affix 916287744, gate 217 Not)" }));
  // Slice 2.14 (src/skill-level-bonuses.js): the level walk's candidates registered in the stat pool now that its pact lines and gated levels
  // are known; every level read site below reads them back (skillLevelAt).
  registerSkillLevelCandidates(statPool, levelSources);
  // Recipe step 3 (2026-10-25, research/recipe-interpreter-step1-2026-10-25.md §15; src/recipe-hit-aggregates.js): the crit and cast-rate
  // ledgers read each line's game recipe where it places the line (always: the TLI_CRIT_PATH / TLI_SPEED_PATH toggles were retired in slice 3.10).
  const critAdjust = critRecipeAdjuster({ modifierTexts, heroMemories, critLineReading, intake: lineIntake });
  const speedAdjust = speedRecipeAdjuster({ modifierTexts, heroMemories, intake: lineIntake });
  // Cores granted outside the panel (core audit batch B1, research/core-talents-audit-2026-10-18.md; Q4, user-confirmed
  // 2026-10-18): a Pedigree of Gods slate core or a "[Core]" gear grant of a core the planner reads by name (Affliction,
  // Subtle Impact, Indifference, True Flame, Fueling, Starfire) joins the panel's core names, once per name.
  const grantedCores = grantedCoreNames(modifierTexts);
  // A core kept from a slate is applied as the panel copy (user rule 2026-10-21), so it joins the core names the models read by name.
  const coreNames = new Set([...talent.activeCores, ...grantedCores.keys(), ...[...coreCopies.active].filter(([, copy]) => copy.kind === "slate").map(([name]) => name)]);
  const offTheBeatenTrackGear = !offTheBeatenTrackTalent && !offTheBeatenTrackSlate && grantedCores.has("Off The Beaten Track");
  const offTheBeatenTrack = offTheBeatenTrackTalent || offTheBeatenTrackSlate || offTheBeatenTrackGear;
  // Follower (2026-10-15; src/follower-model.js): its plain player lines (a named follower's "The Follower and allies have Spell
  // Aggression") join the build's lines as origin "follower", read like the same gear line; its modeled Tartarus Skill buffs are
  // resolved with the other line effects (src/line-effects.js) behind their best-case switches.
  modifierTexts.push(...followerModifierTexts(state));
  // Hero traits (talent batch chunk 4, §6.2): the selected traits' lines join the build's lines (origin "trait"), so plain
  // clauses ("+38% additional damage", Carino: Zealot of War) reach every engine and the hero modules
  // (src/hero-trait-modules.js) read theirs. Selena: Sing with the Tide keeps its dedicated model (src/planner.js Tide
  // conditions, src/scorching-beam-hit.js, src/sea-foam-nocturne.js): none of its lines join, so nothing is counted twice.
  // Non-memory "+N to [Non-Base] Hero Trait Level" lines (src/character-stats.js heroTraitLevelBonus) raise the 45/60/75
  // trait levels, max 5; a memory's own line raises only its slot's trait (user-observed 2026-10-13).
  const traitLevelBonus = heroTraitLevelBonus(modifierTexts);
  // Artificial Moon (src/hero-memory-rules.js artificialMoonGate): the base trait's level is 0 + the base-slot memory's bonus
  // + that memory's own "+N to Hero Trait Level" (user-confirmed 2026-10-13).
  heroMemories.artificialMoonGate = artificialMoonGate(state.hero);
  heroMemories.artificialMoon = heroMemories.artificialMoonGate.active;
  if (state.hero.selectedHeroId !== "selena-sing-with-the-tide") modifierTexts.push(...heroTraitStatLines(state, heroMemories.baseTraitLevel, traitLevelBonus, { artificialMoon: heroMemories.artificialMoon }));
  // Per-level lines ("-1% additional Elemental Damage for every 3 level(s)", Brutality core; talent batch T5): resolved
  // into a plain line every engine reads, with `derivedFrom` naming the original clause (badges). Provisional (Q13):
  // "level" read as character level: the build's `hero.characterLevel` when the state has one, else the EHP default
  // (100), listed as an assumption. Linear in the level (records 639485, 364909824, 890408064: node 119 from the level, no
  // GetFloorInt; the 15 T Homing Frost Bolt panel's Intelligence 622 at level 97 reads 621.57 linear, not 619.12 floored; audit G3).
  const provisionalLineReadings = [];
  const characterLevel = buildCharacterLevel(state);
  for (const line of [...modifierTexts]) {
    // "+3 Strength per 4 level(s)" (False God's Skin stat buff rolls): a flat stat per character-level step.
    const statMatch = String(line.text).match(/^([+-]?\d+(?:\.\d+)?) (Strength|Dexterity|Intelligence) per (\d+) level\(s\)\.?$/i);
    if (statMatch) {
      const steps = characterLevel.level / Number(statMatch[3]);
      const value = Math.round(Number(statMatch[1]) * steps * (line.multiplier ?? 1) * 10000) / 10000;
      const text = `${value >= 0 ? "+" : ""}${value} ${statMatch[2]}`;
      modifierTexts.push({ ...line, text, multiplier: 1, derivedFrom: line.text, lineEffect: { kind: "perLevel" } });
      provisionalLineReadings.push({ id: `perLevel:${line.source}:${statMatch[2]}`, value, text: `${line.source}: "${line.text}" read as ${text} (character level ${characterLevel.level}${characterLevel.stored ? " from the build" : " assumed: the build stores no character level"}).` });
      continue;
    }
    const match = String(line.text).match(/^([+-]?\d+(?:\.\d+)?)% (additional )?(.*?)Damage for every (\d+) level\(s\)\.?$/i);
    if (!match) continue;
    const steps = characterLevel.level / Number(match[4]);
    const value = Math.round(Number(match[1]) * steps * (line.multiplier ?? 1) * 10000) / 10000;
    const text = `${value >= 0 ? "+" : ""}${value}% ${match[2] || ""}${match[3]}Damage`;
    modifierTexts.push({ ...line, text, multiplier: 1, derivedFrom: line.text, lineEffect: { kind: "perLevel" } });
    provisionalLineReadings.push({ id: `perLevel:${line.source}`, value, text: `${line.source}: "${line.text}" read as ${text} (character level ${characterLevel.level}${characterLevel.stored ? " from the build" : " assumed: the build stores no character level"}; "level" read as character level, provisional, talent batch Q13).` });
  }
  // Rotating buffs (Kaleidoscope): each "+X% additional … Damage" is read at its time average X / k by the gear intake
  // (src/gear-unique-modules.js averageRotatingBuffs). Provisional (survey Q5: best case in the 5 s window is open).
  for (const item of equipment.candidateItems || []) {
    if ((state.disabledEquipmentSlots || []).includes(item.slot)) continue;
    for (const row of [...(item.modifiers || []), ...(item.corrosionModifiers || [])]) {
      const rotation = rotatingBuffRow(row);
      if (rotation) provisionalLineReadings.push({ id: `rotatingBuffs:${item.name}`, value: rotation.uptime, text: `${item.name}: the ${rotation.buffs.length} buffs it gains by turns (${rotation.seconds} s each) are read at their time average, 1/${rotation.buffs.length} uptime each: ${rotation.averaged.join("; ")} (provisional; the best case would hold one buff for the whole 5 s window).` });
    }
  }
  // The skill board's Energy (2026-11-22, research/energy-budget-2026-11-22.md; src/skill-energy.js): the character level's Energy
  // (SS14 config_cost_level: 5 at level 1, +1 per level after, so level + 4) and the support sockets' costs (config_skill_slots), for
  // every build at its own level (buildCharacterLevel: the stored level, else 100). Before, every build read the Selena capture's
  // 102 (her level 98). The gear's Energy stays each item's stored value.
  const profile = skillEnergyProfile(skills.energyProfile, buildCharacterLevel(state));
  const setupSources = [...skills.setups, ...(state.skills.customSetups || [])];
  // Item-granted Main Skills (True Flame Immolation, Barrier Burst; src/item-main-skill-replacement.js) join the lookup, so the
  // support filter reads their stone tags; they are not in the skill picker's catalog.
  const catalogSkillsByName = new Map([...refdataSkillCatalogSs13.map((entry) => [entry.name, entry]), ...Object.values(ITEM_GRANTED_SKILLS_SS14).map((entry) => [entry.name, entry])]);
  const catalogSupportsByName = new Map(refdataSupportCatalogSs13.map((entry) => [entry.name, entry]));
  // Supports item lines grant to the Main Skill (src/gear-unique-modules.js; gear-pact batch chunk 4): "The Main Skill is
  // supported by Lv. N X" and Lonesome's single-Ring grant. They join the first enabled main setup at their fixed level and
  // take no support slot. Cataclysm on Scorching Beam keeps its Ignite-ledger path (build-mechanics grantedSupports).
  // Supports granted in turns ("Every 10 s, gains the following effects in turn: …", Wriggling Tango; src/rotating-supports.js): this pass holds the
  // grants of one turn (condition rotatingSupportTurn, the first one without it); rotatingMix below runs the others and mixes the results.
  const rotation = supportRotation(modifierTexts, { isSupport: (name) => catalogSupportsByName.has(name) });
  const rotationTurn = rotation ? requestedConditions.rotatingSupportTurn ?? 0 : 0;
  const itemGrantedSupports = turnGrants(grantedMainSkillSupports(modifierTexts, equipment, state.disabledEquipmentSlots), rotation, rotationTurn);
  // A socketed copy at least as high stands instead of the grant; another turn's support is not listed beside a socketed copy.
  const socketedCopyStands = (grant, ownSupports) => ownSupports.some((support) => support.name === grant.name && (grant.offTurn || (support.level ?? 1) >= grant.level));
  // "Replaces the Main Skill with Lv. N <Skill>" (Immolating World, Necklace of Firebird; src/item-main-skill-replacement.js): the
  // granted skill holds Active slot 1, so the Main Skill support grants land on it (applied below) and on no user setup.
  const itemMainGrant = itemMainSkillGrants(modifierTexts).some((grant) => grant.known);
  // The Main Skill is the Active skill in slot 1 (game manual rule 1001000722; src/skill-board-slots.js boardMainSkill; 2026-11-29). The
  // setups do not exist yet here, so the same board pick runs on the saved setups in the setups' own order (state.skills.setupOrder, which
  // decides slot 1 only where no board slots are saved) under the same Spirit Magus active-slot rule; boardMainSkill on the final setups
  // (resolvedMain below) gives the same setup. An item-granted Main Skill replacement holds slot 1 itself (no user setup is the Main Skill).
  const levelSetupOrder = state.skills.setupOrder || setupSources.map((item) => item.name);
  const levelOrderIndex = (item) => { const key = item.instanceId || item.name; const at = levelSetupOrder.indexOf(key); return at >= 0 ? at : levelSetupOrder.indexOf(item.name) < 0 ? 999 : levelSetupOrder.indexOf(item.name); };
  const earlyBoardSetups = setupSources.map((item) => ({ ...(catalogSkillsByName.get(item.name) || {}), ...item, setupKey: item.instanceId || item.name, enabled: state.skills.setupEnabled?.[item.instanceId || item.name] !== false })).sort((a, b) => levelOrderIndex(a) - levelOrderIndex(b));
  const earlyMainKey = itemMainGrant ? null : boardMainSkill(applyMagusActiveSlotRule(earlyBoardSetups, state.hero?.selectedHeroId), state.skills.boardSlots)?.setupKey ?? null;
  // "The Main Skill is supported by …" grants land on the Main Skill.
  const grantTargetKey = earlyMainKey;
  // Empty skill-board slots for "+N … Skill Level for each empty … Skill Slot" (Necklace of Inverse; src/skill-level-bonuses.js):
  // the board holds 5 skill slots and 4 Aura slots (src/skill-board-slots.js); the Aura slots stand for the Passive Skill slots.
  const boardEnabled = setupSources.filter((item) => state.skills.setupEnabled?.[item.instanceId || item.name] !== false);
  // The Aura-slot rows in board order (row 0 = the first Passive Skill slot), for row-scoped passive grants (Headless Crown).
  const passiveBoardRows = skillBoardRows(boardEnabled.map((item) => ({ ...item, setupKey: item.instanceId || item.name, enabled: true })), state.skills.boardSlots, "auras");
  // A trait skill (src/trait-board-grants.js: Youga's Stasis Vault, Supreme Descent, Selves of All Realms) fills its Active
  // Skill slot, so a slot the user left empty is no longer empty.
  const traitGrantLines = traitBoardGrantLines(modifierTexts);
  const userActiveRows = skillBoardRows(boardEnabled.map((item) => ({ ...item, setupKey: item.instanceId || item.name, enabled: true })), state.skills.boardSlots, "skills");
  const traitFilledRows = (traitGrantLines.slots.length ? emptyRowsFilledByGrants(traitGrantLines, userActiveRows) : 0) + (itemMainGrant && !userActiveRows[0] ? 1 : 0);
  levelSources.emptySkillSlots = { passive: Math.max(0, 4 - boardEnabled.filter((item) => setupBoardTab(item) === "auras").length), active: Math.max(0, 5 - boardEnabled.filter((item) => setupBoardTab(item) === "skills" && item.role !== "support").length - traitFilledRows) };
  // Levels a line derives from the resistances or the sealed Life (chunk 12, src/skill-level-bonuses.js): the first pass's figures.
  levelSources.levelFacts = hitRateFacts?.levelFacts || null;
  // A skill an item (or a support) triggers takes the build's skill level lines from its printed level (user decision 2026-11-16;
  // src/item-triggered-skills.js triggeredSkillLevel): All Skills, Active and its own tag levels, as an active skill that is not the Main
  // Skill. TOWER Sequence and hero trait lines keep the printed level. `line` is the triggering line (null: no line, e.g. a support's record).
  const itemSkillLevel = (name, level, line = null, tags = null) => triggeredSkillLevel({ level, fixed: isFixedLevelTriggerLine(line),
    bonus: ((skill) => { const bonus = skillLevelAt(statPool, `itemTrigger:${name}`, skill, levelSources); observeSkillLevel(statOracle, `itemTrigger:${name}`, skill, bonus, modifierTexts); return bonus; })({ name, role: "item-trigger", tags: tags || catalogSkillsByName.get(name)?.tags || [], isMainSkill: false }) });
  // Auras item lines grant ("You have a Lv. 20 Precise Cruelty.", Lone Walker's Boots' chosen roll; src/gear-unique-modules.js
  // grantedPreciseAuras). User-confirmed 2026-10-13: while the item is equipped the Aura is always active, needs no energy and
  // seals no Mana or Life; it is not a skill-board setup (kept off the board and the setup count). It joins the Aura ledger
  // below (grantedAuraSetups), at the item's fixed level with no supports.
  const allItemGrantedAuras = grantedPreciseAuras(modifierTexts).filter((grant) => catalogSkillsByName.get(grant.name)?.tags?.includes("Aura"));
  // A grant with a Full Mana condition ("… when at Full Mana" / "when not at Full Mana"; legendary audit batch 2) is settled against the
  // Aura ledger's Mana below (conditionalAuraGrants); the unconditional ones are always active.
  const itemGrantedAuras = allItemGrantedAuras.filter((grant) => !grant.condition);
  const grantedSetupFor = (grant) => ({ ...catalogSkillsByName.get(grant.name), name: grant.name, setupKey: `granted:${grant.name}`, role: "aura", granted: true, grantSource: grant.source, grantText: grant.text, grantCondition: grant.condition || null, baseLevel: grant.level, addedLevels: 0, effectiveLevel: grant.level, levelBonusSources: [], supports: [], enabled: true, energyCost: 0 });
  const conditionalGrantedAuras = allItemGrantedAuras.filter((grant) => grant.condition && !itemGrantedAuras.some((item) => item.name === grant.name));
  const grantedAuraSetups = itemGrantedAuras.filter((grant, index, list) => list.findIndex((item) => item.name === grant.name) === index).map((grant) => ({ ...catalogSkillsByName.get(grant.name), name: grant.name, setupKey: `granted:${grant.name}`, role: "aura", granted: true, grantSource: grant.source, grantText: grant.text, baseLevel: grant.level, addedLevels: 0, effectiveLevel: grant.level, levelBonusSources: [], supports: [], enabled: true, energyCost: 0 }));
  // A setup's supports from the stored state (saved setup supports, customSupports, supportOrder, levels, configs, enabled flags
  // under the setup's key) with the occupied support sockets. Shared by the board setups and the trait-granted skills
  // (src/trait-board-grants.js: Youga's trait skills take supports under their own key `trait:<skill>`, 2026-10-15 user answer).
  // `stored` (a hero-trait slot, src/hero-trait-slot-supports.js): { level, config } from hero.heroTraitSupportLevels / Configs in place of
  // the skill-board keys.
  function resolveSetupSupports(setup, setupKey, ownSupports, grants = [], capturedSlotFallback = null, stored = null) {
    const supports = [...ownSupports.filter((support) => !grants.some((grant) => grant.name === support.name)), ...grants.map((grant) => ({ name: grant.name, level: grant.level, granted: true, grantSource: grant.rotating ? turnText(grant.rotating) : grant.source, grantText: grant.text, ...(grant.fixedLevel ? { fixedLevel: true } : {}), ...(grant.rotating ? { rotating: grant.rotating } : {}), ...(grant.offTurn ? { offTurn: true } : {}) }))].map((support) => {
      const key = `${setupKey}:${support.name}`;
      const defaultConfig = defaultConfigurableSupportConfig(support.name, support.effects);
      const savedConfig = normalizeProgressionSupportConfig(support.name, stored ? stored.config : state.skills.specialSupportConfigs[key]);
      const specialConfig = defaultConfig ? { ...defaultConfig, ...(Number.isFinite(support.stars) ? { stars:support.stars } : {}), ...(savedConfig || {}) } : savedConfig;
      const baseLevel = support.granted ? support.level : clampBaseLevel(stored ? stored.level : state.skills.supportLevels[key] ?? support.level ?? 1);
      // An item grant starts at its printed level and takes the build's support level lines like a socketed support (user decision
      // 2026-10-27, in-game panel: the neck's Lv. 10 Wind Projectiles shows its Lv20 value with the build's +10; replaces the
      // 2026-10-13 fixed-level rule). TOWER Sequence grants too since 2026-12-16 (user decision, replacing the 2026-10-27 fixed level): no
      // grant sets `fixedLevel` now; the flag stays honoured for a grant a later rule may fix.
      const sourceBonus = support.fixedLevel ? { total: 0, contributions: [] } : skillLevelAt(statPool, `support:${support.name}`, { ...support, role: "support", tags: ["Support", ...(catalogSupportsByName.get(support.name)?.tags || [])] }, levelSources);
      if (statOracle && !support.fixedLevel) observeSkillLevel(statOracle, `support:${support.name}`, { ...support, role: "support", tags: ["Support", ...(catalogSupportsByName.get(support.name)?.tags || [])] }, sourceBonus, modifierTexts);
      const leveled = { ...support, level: baseLevel, baseLevel, addedLevels: sourceBonus.total, effectiveLevel: baseLevel + sourceBonus.total };
      const effects = supportEffectsAtLevel(leveled, catalogSupportsByName.get(support.name));
      if (progressionSupportTierData(support.name) && specialConfig) effects.push(`Configured T${specialConfig.tier} affix: ${progressionSupportText(support.name,specialConfig)}`);
      return { ...leveled, effects, levelBonusSources: sourceBonus.contributions, enabled: support.granted || stored ? !support.offTurn : state.skills.supportEnabled[key] ?? true,...(specialConfig ? { specialConfig, tier: specialConfig.tier, roll: specialConfig.roll, ...(Number.isFinite(specialConfig.stars) ? { stars: specialConfig.stars, starAdditionalDamagePercent: specialSupportStarBonusFor(support.name, specialConfig.stars) } : {}) } : {}) };
    });
    // A support the game does not allow on this skill (src/support-compatibility.js installedSupportRejected: the support
    // stone's include / exclude tag groups, src/data/skills/support-eligibility-ss13.generated.js) stays saved in state but
    // feeds nothing: `enabled` is derived false here only (state.skills.supportEnabled is never written), `savedEnabled`
    // keeps the user's flag for the support card, and `incompatible` drives the coverage badge. A support granted in turns is filtered too.
    const catalogSkill = catalogSkillsByName.get(setup.name);
    supports.forEach((support, supportIndex) => {
      if ((support.granted && !support.rotating) || !catalogSkill || !installedSupportRejected(catalogSupportsByName.get(support.name), catalogSkill, supports)) return;
      supports[supportIndex] = { ...support, enabled: false, incompatible: true, savedEnabled: support.enabled };
    });
    const hasExplicitSupportOrder = Object.hasOwn(state.skills.supportOrder, setupKey);
    const supportOrder = state.skills.supportOrder[setupKey] || [];
    supports.sort((a, b) => {
      const ai = supportOrder.indexOf(a.name), bi = supportOrder.indexOf(b.name);
      return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
    });
    const enabledSupports = supports.filter((support) => support.enabled && !support.granted);
    const occupiedSlots = Array.from({ length: 5 }, () => false);
    if (hasExplicitSupportOrder) {
      const enabledNames = new Set(enabledSupports.map((support) => support.name));
      supportOrder.slice(0, 5).forEach((name, slot) => { if (enabledNames.delete(name)) occupiedSlots[slot] = true; });
    } else {
      const capturedSlots = Math.max(0, Math.min(5, capturedSlotFallback ?? setup.enabledSupportSlots ?? enabledSupports.length));
      occupiedSlots.fill(true, 0, capturedSlots);
    }
    return { supports, occupiedSlots };
  }
  // The Main Skill for the "Main Skill Level" lines (game records 101080104, 404339744, 183539: field 2006400 on Main Skill 6020000):
  // the slot-1 pick above; another setup takes none.
  const levelMainKey = earlyMainKey;
  const setups = setupSources.map((savedSetup, index) => {
    const setup = { ...(catalogSkillsByName.get(savedSetup.name) || {}), ...savedSetup };
    const setupKey = setup.instanceId || setup.name;
    const levels = state.skills.skillLevels[setupKey] || {};
    const ownSupports = [...setup.supports, ...(state.skills.customSupports[setupKey] || [])];
    // Main-skill grants on the main setup; "All Passive Skill slots are supported by …" grants (gear affix batch C) on every Aura-slot setup.
    const grantFits = (grant) => grant.active && catalogSupportsByName.has(grant.name) && !(grant.name === "Cataclysm" && setup.name === "Scorching Beam") && !socketedCopyStands(grant, ownSupports);
    // Headless Crown's "The first / last N Passive Skill slots …" (legendary audit batch 2): the setup's row among the 4 Aura-slot rows.
    const passiveRow = passiveBoardRows.findIndex((row) => row && (row.instanceId || row.name) === setupKey);
    const rowFits = (grant) => !grant.rows || (grant.rows.first != null ? passiveRow >= 0 && passiveRow < grant.rows.first : grant.rows.last != null ? passiveRow >= 4 - grant.rows.last : true);
    const grants = [...(setupKey === grantTargetKey ? itemGrantedSupports.filter((grant) => !["passive", "tag"].includes(grant.target) && grantFits(grant)) : []), ...(setupBoardTab(setup) === "auras" ? itemGrantedSupports.filter((grant) => grant.target === "passive" && grantFits(grant) && rowFits(grant)) : []),
      ...(setupBoardTab(setup) !== "auras" ? itemGrantedSupports.filter((grant) => grant.target === "tag" && (setup.tags || []).includes(grant.tag) && grantFits(grant)) : [])];
    const { supports, occupiedSlots } = resolveSetupSupports(setup, setupKey, ownSupports, grants, profile.enabledSupportSlotsBySetup[index]);
    // Tags the enabled supports give the skill (game filter `adds`, src/support-compatibility.js supportAddedTagNames; 2026-11-02:
    // Chromatic Shot: Condensed Cold → Cold, so "Cold Skill" lines and "+N Cold Skill Level" reach it). Every later reader of
    // the setup's tags (levels, tag-scoped lines, the hit model) sees them; the support filter keeps reading the catalog skill.
    const supportAddedTags = catalogSkillsByName.has(setup.name) ? supportAddedTagNames({ ...catalogSkillsByName.get(setup.name), tags: setup.tags || [] }, supports) : [];
    // The tags they take away (game filter `removes`; Focused Slash: Behead removes Area; wiring audit gap 7, 2026-11-03).
    const supportRemovedTags = catalogSkillsByName.has(setup.name) ? supportRemovedTagNames({ ...catalogSkillsByName.get(setup.name), tags: setup.tags || [] }, supports) : [];
    const setupTags = supportAddedTags.length || supportRemovedTags.length ? [...(setup.tags || []), ...supportAddedTags].filter((tag) => !supportRemovedTags.includes(tag)) : setup.tags;
    const slots = occupiedSlots.filter(Boolean).length;
    const baseLevel = clampBaseLevel(levels.baseLevel ?? setup.baseLevel);
    // Minion / Synthetic Troop / Spirit Magus Skill Level (talent batch chunk 4): the level of the skill that summons a modeled Minion of that
    // family (modules count as Synthetic Troops), via its tags. "+N Minion Skill Level" (tag 6000340) raises only the skills that summon a
    // Minion (user decision 2026-11-30, no longer every Summon skill): a setup that summons a modeled Minion carries it here (a saved setup
    // named after the Minion's own skill included), any other skill whose stone carries 6000340 through src/skill-level-bonuses.js
    // withStoneLevelTags.
    const summoned = inferDamageProfile(setup);
    const minionFamily = summoned?.engine === "minion" ? (MINION_PROFILES[summoned.minionKey]?.family || null) : null;
    const levelTags = minionFamily ? [...(setupTags || []), "Minion", ...(minionFamily === "module" ? ["Synthetic Troop"] : minionFamily === "spirit-magus" ? ["Spirit Magus"] : [])] : setupTags;
    // Iris 1 / 2: a Spirit Magus in an active skill slot also takes "+N Active Skill Level" lines (user-confirmed 2026-10-19;
    // src/magus-active-slot.js magusTakesActiveSkillLevels). An Aura-slot Magus does not; other heroes leave the setup inactive.
    const activeSlotMagus = magusTakesActiveSkillLevels(setup, state.hero?.selectedHeroId);
    const sourceBonus = skillLevelAt(statPool, `setup:${setupKey}`, { ...setup, tags: levelTags, activeSlotMagus, isMainSkill: setupKey === levelMainKey }, levelSources);
    if (statOracle) observeSkillLevel(statOracle, `setup:${setupKey}`, { ...setup, tags: levelTags, activeSlotMagus, isMainSkill: setupKey === levelMainKey }, sourceBonus, modifierTexts);
    // Core audit B7 (Q11, settled from the game data): "+N Minion / Synthetic Troop / Spirit Magus Skill Level" (game affixes
    // 101080039 / 126530 / 557054) write the skill level field 2006400 on skills with the Minions (6000340) / Synthetic Troop
    // (6000320) / Spirit Magus (6000330) tag, which every Synthetic Troop and Spirit Magus summon stone carries (game stone tags,
    // src/data/skills/support-eligibility-ss13.generated.js; a Module's from its Minion owner record, minion-skill-owners-ss13.generated.js,
    // src/skill-level-bonuses.js stoneTagIdsFor): sourced there.
    const levelTagIds = { minion: 6000340, "synthetic troop": 6000320, "spirit magus": 6000330 };
    const stoneTags = new Set(stoneTagIdsFor(setup.name));
    if (minionFamily) for (const entry of sourceBonus.contributions) {
      const kind = String(entry.text).match(/(Minion|Synthetic Troop|Spirit Magus) Skill Level/i)?.[1]?.toLowerCase();
      if (!kind) continue;
      if (stoneTags.has(levelTagIds[kind])) entry.sourced = `game data: the level line writes field 2006400 on skills tagged ${kind === "minion" ? "Minions" : kind === "synthetic troop" ? "Synthetic Troop" : "Spirit Magus"} (${levelTagIds[kind]}), which ${setup.name} carries`;
      else entry.sourced = `read from the summoned Minion's family: ${setup.name}'s stone tags are not in the linked tables`;
    }
    const addedLevels = levels.addedLevels === 0 && !levels.manualAddedLevels ? sourceBonus.total : levels.addedLevels ?? sourceBonus.total;
    // Module affixes (Programs / Protocols; src/module-protocols.js, 2026-10-28): the setup's saved rows, read by the Minion model.
    const moduleAffixes = savedModuleAffixes(state.skills.moduleProtocols, setupKey, setup.name);
    return { ...setup, ...(supportAddedTags.length || supportRemovedTags.length ? { tags: setupTags, supportAddedTags, ...(supportRemovedTags.length ? { supportRemovedTags } : {}) } : {}), setupKey, baseLevel, addedLevels, ...(activeSlotMagus ? { activeSlotMagus } : {}), ...(moduleAffixes.length ? { moduleAffixes } : {}), levelBonusSources:sourceBonus.contributions, effectiveLevel: baseLevel + addedLevels, supports, enabled: state.skills.setupEnabled[setupKey] !== false, enabledSupportSlots: slots, occupiedSupportSlots: occupiedSlots, energyCost: energyCostForSupportPositions(setup.role, occupiedSlots, profile) };
  });
  // Spirit Magi in active skill slots (user rule 2026-10-19; src/magus-active-slot.js): Iris 1 / 2 only. For other heroes, and for
  // a second copy of a Magus already on the board, the active-slot setup stays on the board but inactive (no Energy, no seal).
  setups.splice(0, setups.length, ...applyMagusActiveSlotRule(setups, state.hero?.selectedHeroId));
  const order = state.skills.setupOrder || setups.map((setup) => setup.name);
  setups.sort((a, b) => (order.indexOf(a.setupKey) < 0 ? order.indexOf(a.name) < 0 ? 999 : order.indexOf(a.name) : order.indexOf(a.setupKey)) - (order.indexOf(b.setupKey) < 0 ? order.indexOf(b.name) < 0 ? 999 : order.indexOf(b.name) : order.indexOf(b.setupKey)));
  // Hero trait board grants (src/trait-board-grants.js; Youga – The Ultimate One): Clockwork Core replaces the second support of
  // a Tanglable skill in Active slot 1; Spacetime Dictator / Conqueror / Overlord put Stasis Vault / Supreme Descent / Selves of
  // All Realms (Lv. 20; the skill takes no energy) in Active slots 2 / 3 / 4. The user's replaced skill or support stays in the
  // list, disabled and marked `traitReplaced`; the stored board is never changed. The trait skills take supports like other
  // skills, stored under their own key `trait:<skill>` (resolveSetupSupports), and those supports cost energy as usual;
  // Clockwork Core's socket costs energy like any support (2026-10-15 user answers).
  const resolveGrantedSupports = (setup) => resolveSetupSupports(setup, setup.setupKey, [...(state.skills.customSupports[setup.setupKey] || [])]);
  // Item Main Skill replacement (src/item-main-skill-replacement.js; 2026-10-26): the granted skill takes Active slot 1 at the item's
  // level + the build's skill level lines (2026-10-28, in-game panel); the user's row-0 setup stays saved and is marked `itemReplaced`. Its supports are the slot's (user-confirmed
  // 2026-10-26 (in game): the Main Skill slot's supports carry over; the replaced setup's
  // key; `item:<skill>` for an empty slot), filtered by the game tag filter on the granted stone; the Main Skill support grants
  // ("The Main Skill is supported by Lv. N X") join it at their fixed level.
  const itemReplacement = applyItemMainSkillReplacement({ setups, boardSlots: state.skills.boardSlots, modifierTexts, profile, resolveGrantedSupports: (granted, supportsKey, replaced) => {
    const saved = replaced ? setupSources.find((item) => (item.instanceId || item.name) === supportsKey) : null;
    const raw = saved ? { ...(catalogSkillsByName.get(saved.name) || {}), ...saved } : null;
    const ownSupports = [...(raw?.supports || []), ...(state.skills.customSupports[supportsKey] || [])];
    const grants = itemGrantedSupports.filter((grant) => !["passive", "tag"].includes(grant.target) && grant.active && catalogSupportsByName.has(grant.name) && !socketedCopyStands(grant, ownSupports));
    return resolveSetupSupports(granted, supportsKey, ownSupports, grants, replaced?.enabledSupportSlots ?? null);
  }, resolveLevel: (granted) => { const bonus = skillLevelAt(statPool, `itemMain:${granted?.name}`, { ...granted, isMainSkill: true }, levelSources); observeSkillLevel(statOracle, `itemMain:${granted?.name}`, { ...granted, isMainSkill: true }, bonus, modifierTexts); return bonus; } });
  if (itemReplacement.summary?.grant) setups.splice(0, setups.length, ...itemReplacement.setups);
  const traitBoard = applyTraitBoardGrants({ setups, boardSlots: state.skills.boardSlots, supportOrder: state.skills.supportOrder, modifierTexts, catalogSkillsByName, profile, resolveGrantedSupports });
  if (traitBoard.summary) setups.splice(0, setups.length, ...traitBoard.setups);
  // A support in a hero trait's support slot (user decision 2026-12-02; src/hero-trait-slot-supports.js): a support of that Trait Skill, a
  // `trait:<skill>` setup with the cast stone's tags kept out of the board setups (no damage, no Energy, no hit path). Its level is the
  // slot's stored level + the build's support level lines; the game's support filter on the stone's tags decides whether it fits.
  const heroTraitSlot = heroTraitSlotSkill({ hero: state.hero, modifierTexts, channeled: state.hero?.selectedHeroId === CHARIOT && chariotDesperation(modifierTexts), pressed: requestedConditions.traitSkillOnCooldown !== false,
    resolveSupport: (setup, { name, level, config }) => resolveSetupSupports(setup, setup.setupKey, [{ name, level }], [], 1, { level, config }).supports[0] });
  // The Main Skill: the Active skill in slot 1 (game manual rule 1001000722; src/skill-board-slots.js boardMainSkill; 2026-11-29), the
  // item-granted replacement when one holds slot 1; an empty slot 1 has none. It replaces the first enabled main-role setup in setup order
  // (the captured Selena loadout first), so a captured Scorching Beam is the Main Skill only in slot 1.
  const boardMain = boardMainSkill(setups, state.skills.boardSlots);
  const energy = calculateAvailableEnergy(equipment.allItems, state.disabledEquipmentSlots, profile.nonEquipmentEnergy);
  energy.nonEquipmentSource = profile.nonEquipmentEnergySource;
  // "+N Max Energy" (Effortless Command, server affix 10014 on row 1204411023; chunk 5, 2026-11-01).
  energy.available += modifierTexts.reduce((sum, line) => sum + Number(String(line.text).match(/^\+(\d+) Max Energy$/i)?.[1] ?? 0) * (line.multiplier ?? 1), 0);
  // Energy never switches a setup off (user decision 2026-10-21; src/engine.js allocateSkillEnergy): every enabled setup is
  // counted and a setup past the budget only carries the "insufficient Energy" warning. The Main Skill is walked first, so the
  // warnings fall on the other setups (the Main Skill: Active slot 1, boardMain above). (2026-10-15 to 2026-10-21 only the Main Skill was kept on; before that a
  // game-log import with no gear Energy switched its Main Skill off.)
  const energyPriorityIndex = (() => {
    return boardMain ? setups.indexOf(boardMain) : null;
  })();
  const allocation = allocateSkillEnergy(setups, energy.available, { priorityIndex: energyPriorityIndex });
  // GetCostValue (record 759880384, Indifference: GetMaxMin(0, (GetCostValue(1) − GetCostValue(0)) ÷ p0 × p1, p2)) as a fact of the pass's
  // intake (unification step 1, slice 4a, shadow: nothing reads it): 1 the board's Energy, 0 the allocated Energy (which index is which is
  // inferred from the record: the remaining Energy is their difference).
  lineIntake.facts.provide("GetCostValue", (index) => (index === 1 ? allocation.availableEnergy : index === 0 ? allocation.knownAllocated : NaN));
  // Lich's Dirge (Pantheon's Elegy; legendary audit batch 1, 2026-10-22): "+2% Aura Effect for each non-Exclusive Support Skill
  // equipped" counts the enabled supports on the enabled skill-board setups whose catalog entry is not Exclusive (exclusiveFor).
  const nonExclusiveSupports = setups.filter((setup) => setup.enabled !== false).flatMap((setup) => (setup.supports || []).filter((support) => support?.name && support.enabled !== false && !catalogSupportsByName.get(support.name)?.exclusiveFor)).length;
  const activeNames = new Set(allocation.allocations.filter((entry) => entry.counted).map((entry) => entry.name));
  // Tyrant's Smoldering Hold (chunk 12): node 243 on the Empower tag 6001230. The corroded "Unable to use Empower Skills" (327066880) sets bCannotCastOtherThanTrigger, so only an
  // Empower an Activation Medium triggers is cast; the uncorroded "Unable to trigger Empower Skills" (993987840) sets bCannotTrigger, so a triggered one is not, and a pressed one is.
  const empowerRule = (pattern) => modifierTexts.some((line) => pattern.test(String(line.text ?? "").trim()));
  const noManualEmpower = empowerRule(/^Unable to use Empower Skills$/i), noTriggeredEmpower = empowerRule(/^Unable to trigger Empower Skills$/i);
  if (noManualEmpower || noTriggeredEmpower) for (const setup of setups) {
    if (!(setup.tags || []).includes("Empower") || setup.role === "support") continue;
    const triggered = (setup.supports || []).some(triggeringActivationMedium);
    if (triggered ? noTriggeredEmpower : noManualEmpower) activeNames.delete(setup.name);
  }
  // A granted Aura is always active (user-confirmed 2026-10-13). The board's own copy of the same Aura, when it is active too,
  // is compared with the granted one in the Aura ledger below; otherwise (switched off on the board) the granted copy stands in.
  // activeNames carries the name either way; the board reads its own allocation, not this set.
  const boardActiveAuraNames = new Set(setups.filter((setup) => setup.role === "aura" && setup.enabled && activeNames.has(setup.name)).map((setup) => setup.name));
  for (const setup of grantedAuraSetups) activeNames.add(setup.name);
  const activation = { profile, setups, energy, allocation, activeNames, traitBoard: traitBoard.summary, itemMainSkill: itemReplacement.summary };
  // Damage sources: every enabled setup that deals damage, with its profile and modeling status
  // (src/skill-damage-profiles.js). Scorching Beam keeps its calibrated path below; skills whose own
  // damage is a DoT status (Wilting Beam) go through src/skill-dot-model.js; the rest are listed as
  // "damage not modeled". The Main Skill is board Active slot 1 (boardMain above).
  const resolvedMain = boardMain;
  // Config → "Skill use" (src/press-schedule.js resolveSkillUse; user decision 2026-11-29): read here for the readers before the Tangles
  // resolve, and again once they do (a Tangle-cast skill takes no choice).
  const skillUseCooldown = (setup) => Number(skillTimingSs13[setup.name]?.cooldown) || 0;
  // On the second pass each "every N s" reads the classification's own interval (max(N, the hit's effective cooldown, its fastest manual use,
  // its press time); collectPressInputs), so every reader of the presses takes the same interval as the hits.
  const withPressIntervals = (use) => {
    if (use.every.size && hitRateFacts?.pressInputs) for (const item of hitRateFacts.pressInputs.skills || []) if ((item.userSet === "every" || item.userSet === "hold") && use.every.has(item.key) && item.intervalSeconds > 0) use.every.set(item.key, item.intervalSeconds);
    // Hold: the skills the classification marks off (pressed or split skills you would press) are the held-off set the readers below take.
    if (use.hold && hitRateFacts?.pressInputs) for (const item of hitRateFacts.pressInputs.skills || []) if (item.heldOff && !item.manualOff && use.byKey.has(item.key)) use.never.add(item.key);
    return use;
  };
  let skillUse = withPressIntervals(resolveSkillUse(state.combat?.skillUse, setups, { mainKey: resolvedMain?.setupKey ?? null, cooldownFor: skillUseCooldown }));
  // Other active skills pressed on the dummy (src/press-schedule.js; Config switch castOtherSkills, default on): the first pass classifies
  // them (hitRateFacts.pressInputs); off, nothing shares the Main Skill's time (the Groundshaker rotation included).
  // The press filler (the skill you press nonstop, whose time the other presses take) is the first pass's pick (pressInputs.fillerKey: the
  // slot-ordered damage skill you press yourself, independent of Main / Non-Main), else the Main Skill (src/press-schedule.js pressRotation).
  const pressFillerKey = hitRateFacts?.pressInputs?.fillerKey ?? resolvedMain?.setupKey ?? null;
  const pressFiller = setups.find((setup) => setup.setupKey === pressFillerKey) || null;
  pressRotationState = pressRotation({ setups, mainKey: pressFillerKey, bySetup: hitRateFacts?.bySetup ?? null, inputs: hitRateFacts?.pressInputs ?? null, main: hitRateFacts?.pressInputs?.main ?? null, enabled: requestedConditions[PRESS_SWITCH] !== false });
  // The filler's share of the action time, for a channeled beam or DoT filler (a skill-hit filler reads its rotation entry).
  const mainPressShare = pressRotationState?.bySetup?.get(pressFillerKey)?.share ?? 1;
  // Activation Medium: Terra (Silencing Severance; src/selena-dance.js resolveActivationMediumTerra, reference data 2026-10-13): on an
  // active Main Terra Skill it adds +30% additional damage, triggers the skill at max Terra Charge and seals 20% Mana (Life with
  // Drenched Hem). "Main Skills cannot be supported by other Activation Mediums": the Main Skill's other Activation Medium
  // supports are switched off for this pass.
  const activationMediumTerra = resolveActivationMediumTerra({ modifierTexts, mainIsTerra: Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Terra")) });
  // Erika – Vendetta's Sting (hero trait audit B5): Leisurely Stroll's "Main Skills cannot be supported by Activation Medium"
  // switches the Main Skill's Activation Medium supports off (the line comes only with the trait picked and its memory installed).
  const erikaActivationMediumBlocked = [];
  if (state.hero.selectedHeroId === VENDETTAS_STING && resolvedMain && modifierTexts.some((line) => line.origin === "trait" && /^Main Skills cannot be supported by Activation Medium$/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim()))) {
    resolvedMain.supports = (resolvedMain.supports || []).map((support) => {
      if (support.enabled === false || !isActivationMedium(support.name)) return support;
      erikaActivationMediumBlocked.push(support.name);
      return { ...support, enabled: false, disabledReason: "Leisurely Stroll: Main Skills cannot be supported by Activation Medium" };
    });
  }
  if (activationMediumTerra.active && resolvedMain) resolvedMain.supports = (resolvedMain.supports || []).map((support) => support.enabled !== false && isActivationMedium(support.name) ? { ...support, enabled: false, disabledReason: "Silencing Severance: Main Skills cannot be supported by other Activation Mediums" } : support);
  // Youga – The Ultimate One (src/youga-ultimate-one.js): "Non-Main Skills cannot be tangled" switches the Tangle supports off on
  // every skill but the Main Skill (Active slot 1, user-stated 2026-10-15; provisional reading: the support has no effect).
  // Clockwork Core's skill is a Tangle Skill whose Tangles all sit on the Core (src/tangle-model.js coreSetupKey).
  const yougaMainKey = state.hero.selectedHeroId === YOUGA_ULTIMATE_ONE ? traitBoard.summary?.clockworkCore?.setupKey ?? skillBoardRows(setups, state.skills.boardSlots, "skills")[0]?.setupKey ?? null : null;
  const yougaBlockedTangles = state.hero.selectedHeroId === YOUGA_ULTIMATE_ONE ? blockNonMainTangles({ modifierTexts, setups, mainSetupKey: yougaMainKey }) : [];
  const yougaCoreKey = traitBoard.summary?.clockworkCore?.applied ? traitBoard.summary.clockworkCore.setupKey : null;
  // Selena (Dance of the Deep; src/selena-dance.js): "Non-Main Terra Skill cannot deal damage" takes other Terra skills off
  // the dummy, and the Terra Charge state (Max Terra Charge Stacks, Artificial Moon's 32% per charge) sets the Terra skills'
  // Terra Charge line. Without these lines the state is the default (1 charge at 26%) and nothing changes.
  // A Terra skill's own support clauses on Terra Charge (Ground Divide: +1 Max Terra Charge, Restoration Speed; frost-terra audit
  // 2026-10-13) join that skill's Terra Charge state only (src/selena-dance.js terraChargesForSetup).
  const buildMaxSpellBurst = maxSpellBurstAt(statPool, "buildMaxSpellBurst", modifierTexts);
  // Icemirror's Mirrored Shade at max stacks (src/combat-states.js; best case, condition mirroredShade) adds Max Terra Charge on
  // the Main Terra Skill the player stands on.
  const mirroredShadeCharges = mirroredShadeTerraChargeLines(modifierTexts, { mainIsTerra: Boolean(resolvedMain && activeNames.has(resolvedMain.name) && (resolvedMain.tags || []).includes("Terra")), requestedConditions });
  const terraLinesFor = (setup) => setup ? [...setupTerraChargeLines({ supportEffects: resolveSupportEffects(setup) }), ...(setup.setupKey && setup.setupKey === resolvedMain?.setupKey ? mirroredShadeCharges : [])] : [];
  const danceOfTheDeep = resolveDanceOfTheDeep({ state, modifierTexts, resolvedMain, activeNames, extraChargeLines: terraLinesFor(resolvedMain), maxSpellBurst: maxSpellBurstAt(statPool, "danceOfTheDeep", modifierTexts) });
  const terraChargesFor = (setup) => setup?.setupKey && setup.setupKey === resolvedMain?.setupKey ? danceOfTheDeep.charges : resolveTerraCharges([...modifierTexts, ...terraLinesFor(setup)], { maxSpellBurst: buildMaxSpellBurst });
  // Copies of one summon (src/summon-copies.js): the copy whose Minions are out, the others resting.
  const copies = summonCopies({ setups, activeNames, conditions: requestedConditions });
  const restCopies = () => { if (copies.groups.length) for (const setup of setups) { const reason = copies.restingReason(setup.setupKey); if (reason) restCopyClauses(setup, reason); } };
  const damageSources = collectSkillDamageSources({ setups, activeNames }).map((source) => source.status === "modeled" && copies.restingReason(source.setupKey) ? { ...source, status: "inactive", reason: copies.restingReason(source.setupKey) } : source).map((source) => source.status === "modeled" && danceBlocksSetup(danceOfTheDeep, setups.find((setup) => setup.setupKey === source.setupKey), resolvedMain)
    ? { ...source, status: "inactive", reason: "Dance of the Deep: Non-Main Terra Skill cannot deal damage" } : source);
  // Module affixes (src/module-protocols.js, 2026-10-28): while a module's Minion is modeled, its Protocols' ally buffs ("Minions
  // summoned by this skill grant … to you and allies", once per buff) join the build's lines, and Cold / Fire / Lightning Protocol
  // read as "When Minions deal damage, inflicts X Infiltration" when the Minions deal that type. The Minion parts are read by the
  // Minion model from setup.moduleAffixes.
  const moduleProtocols = resolveModuleProtocols({ setups, isActive: (setup) => damageSources.some((source) => source.setupKey === setup.setupKey && source.status === "modeled" && source.profile?.engine === "minion"), profileOf: (setup) => MINION_PROFILES[inferDamageProfile(setup)?.minionKey] || null, boardAuras: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name)).map((setup) => setup.name) });
  modifierTexts.push(...moduleProtocols.playerLines, ...moduleProtocols.infiltrationLines);
  // Bing – Blast Nova (hero trait audit B12; src/bing-traits.js): the bombs replace a Non-channeling, Non-Sentry Main Attack Projectile
  // Skill's casts (its hit model gives each bomb's damage, Q-H14). Firepower Coverage (Q-H15, recommended reading, provisional; the
  // user has not answered): "Cannot use Main Skills" is unconditional, so a Main Skill the bombs cannot replace deals no damage of its
  // own, with a warning naming the missing source. Best-case switch `bingFirepowerNoMain` (default on: the penalty applied; off: such a
  // Main Skill keeps its damage).
  const bingBombs = bombsReplaceMain(state.hero.selectedHeroId, modifierTexts, resolvedMain);
  // Node 243 (9521365): bCannotCastOtherThanTrigger, so a Main Skill an Activation Medium casts keeps casting.
  // A medium worded "automatically uses the supported skill" (src/activation-medium-use.js) uses the Main Skill: no trigger.
  const bingMainTriggered = (resolvedMain?.supports || []).some(triggeringActivationMedium);
  const firepowerCoverage = state.hero.selectedHeroId === BING_BLAST_NOVA && modifierTexts.some((line) => line.origin === "trait" && /^Cannot use Main Skills$/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim()))
    ? { mainName: resolvedMain?.name || null, bombs: bingBombs, applied: requestedConditions.bingFirepowerNoMain !== false && Boolean(resolvedMain) && !bingBombs && !bingMainTriggered } : null;
  if (firepowerCoverage?.applied) for (const [index, source] of damageSources.entries()) {
    if (source.setupKey === resolvedMain.setupKey && source.status === "modeled") damageSources[index] = { ...source, status: "inactive", reason: "Firepower Coverage: Cannot use Main Skills (Q-H15, provisional); the bombs need a Non-channeling, Non-Sentry Main Attack Projectile Skill" };
  }
  // A setup's stone-filter tag changes (supportAddedTags / supportRemovedTags) are the skill's own tags for its DoT's tag-scoped lines and
  // recipe plan as for its hits (wiring audit W1 gap 1, 2026-11-03).
  const withSetupTags = (profile, setup) => setup?.supportAddedTags?.length || setup?.supportRemovedTags?.length ? { ...profile, tags: [...skillTagsWithSupportChanges(profile.tags, setup)] } : profile;
  const skillDotSources =damageSources.filter((source) => source.status === "modeled" && source.profile.engine === "skill-dot").map((source) => { const setup = setups.find((item) => item.setupKey === source.setupKey); return { ...source, setup, profile: withSetupTags(source.profile, setup) }; });
  // Ice Lances: Permafrost (Noble) (src/permafrost-terra.js; 2026-11-14): the setups whose hits trigger a Lv. 20 Frost Terra, and whether its DoT
  // reaches the dummy (Dance of the Deep stops a non-Main Terra; a board Frost Terra holds the same DoT buff). The DoT is computed with the hits.
  const permafrostTerra = permafrostTerraState({ setups, activeNames, blocksNonMainTerra: Boolean(danceOfTheDeep.blocksNonMainTerra) });
  const permafrostTerraDots = permafrostTerra.blocked ? 0 : permafrostTerra.carriers.length;
  // Damage-over-time skills an item casts (gear affix batch D, 2026-10-22: "Triggers Lv. 30 Black Hole when moving. Interval: 1.5 s";
  // src/item-triggered-skills.js): with no copy of the skill on the skill board, the item's skill at its level (+ the build's skill level lines, 2026-11-16) runs the skill's own
  // DoT profile while the event holds (the movement group), at most once per its cooldown (the Activation Medium rule: rate =
  // 1 / max(trigger interval, cooldown); provisional). The hit streams follow below (itemTriggerSources).
  const itemDotTriggers = [];
  modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).forEach((line) => {
    const trigger = parseItemTrigger(line.text);
    if (!trigger || trigger.unmodeled || trigger.notOnDummy || !(trigger.intervalSeconds > 0)) return;
    const setup = { ...(catalogSkillsByName.get(trigger.name) || {}), name: trigger.name, role: "item-trigger", ...itemSkillLevel(trigger.name, trigger.level, line), supports: [], setupKey: `item-trigger-dot:${trigger.name}`, instanceId: `item-trigger-dot:${trigger.name}`, enabled: true };
    const profile = inferDamageProfile(setup);
    if (profile?.engine !== "skill-dot" || !Number.isFinite(profile.refreshPerSecond)) return;
    const key = normalizeLineText(String(line.text)).trim();
    if (setups.some((item) => item.name === trigger.name && activeNames.has(item.name))) { itemDotTriggers.push({ key, note: `No DPS effect: ${trigger.name} is on the skill board and is recast at its cooldown already` }); return; }
    const event = itemTriggerEvent(trigger, { moving: requestedConditions.moving !== false, mobilityUsesPerSecond: boardMobilityUses(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null, skillUse), ...(mobilityUsesNote(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null) ? { mobilityUsesNote: mobilityUsesNote(setups, requestedConditions, hitRateFacts.pressInputs.skills) } : {}) });
    if (!event.active) { itemDotTriggers.push({ key, note: `Inactive: ${event.reason}` }); return; }
    if (skillDotSources.some((source) => source.setupKey === setup.setupKey)) return;
    // A record whose node-2320 cast has checkCD false (Black Hole 35981324) does not wait for the skill's cooldown: the item's interval alone
    // (6.6 T Chromatic Shot audit F4; open question item-trigger-check-cooldown); otherwise at most once per the cooldown.
    const ignoresCooldown = itemTriggerChecksCooldown(line) === false;
    const perSecond = ignoresCooldown ? 1 / (event.intervalSeconds ?? trigger.intervalSeconds) : Math.min(1 / (event.intervalSeconds ?? trigger.intervalSeconds), profile.refreshPerSecond);
    skillDotSources.push({ setupKey: setup.setupKey, name: setup.name, role: setup.role, enabled: true, active: true, status: "modeled", reason: `item trigger (${line.source})`, setup, itemTrigger: { ...trigger, source: line.source, text: line.text, reason: event.reason }, profile: { ...profile, refreshPerSecond: perSecond, notes: [...(profile.notes || []), `${trigger.name} ${triggeredLevelLabel(setup)} cast by ${line.source}: every ${trigger.intervalSeconds} s while the event holds (${event.reason}), ${ignoresCooldown ? "its record casts with checkCD false (no cooldown wait)" : "at most once per its cooldown"}: ${Math.round(1 / perSecond * 1000) / 1000} s (provisional).`] } });
    itemDotTriggers.push({ key, note: `Triggered skill: ${trigger.name} ${triggeredLevelLabel(setup)} every ${Math.round(1 / perSecond * 1000) / 1000} s (${event.reason}; the item's interval ${trigger.intervalSeconds} s${ignoresCooldown ? ", its record casts with checkCD false (no cooldown wait)" : " capped by the cooldown"}; provisional)` });
  });
  // Generic spell hits (src/skill-hit-model.js, engine "skill-hit"): computed below once crit, cast speed and the target are resolved.
  // Activation Medium: Terra's "+30% additional damage for the supported skill" on the Main Terra Skill (hits and its own DoT).
  const activationMediumTerraLines = (setupKey) => activationMediumTerra.active && setupKey && setupKey === resolvedMain?.setupKey ? [{ source: "Activation Medium: Terra (Silencing Severance)", text: `+${activationMediumTerra.additionalPercent}% additional damage for the supported skill (reference data Activation_Medium_Terra)`, value: activationMediumTerra.additionalPercent, category: "Additional damage" }] : [];
  // Tangle Skills and Dormant Entanglement (src/tangle-model.js): "+40% additional Tangle Damage for each inactivated Tangle" on
  // the hits and own DoT of each Spell cast as a Tangle; joins the per-setup granted lines with Activation Medium: Terra's.
  // Core audit B8: "You can apply N additional Tangle(s) to enemies" (activated Tangles) and the cadence switch tangleTriggers.
  // Banishment: Tangle (2026-11-02): the modeled Minions the Tangles attach to (counts as `minionCount` in the line-condition state)
  // and each one's Max Life (src/minion-life.js) for the nearest Synthetic Troop's per-80-Life line. One entry per Minion type, at
  // the highest level among its summon setups.
  const tangleMinions = (() => {
    if (!modifierTexts.some((line) => isTangleMinionAttachLine(line.text) || isTangleTroopLifeLine(line.text))) return [];
    const byKey = new Map();
    for (const source of damageSources) {
      if (source.status !== "modeled" || source.profile?.engine !== "minion") continue;
      const setup = setups.find((item) => item.setupKey === source.setupKey);
      const level = setup?.effectiveLevel ?? 20, current = byKey.get(source.profile.minionKey);
      if (!current || level > current.level) byKey.set(source.profile.minionKey, { level, setup });
    }
    const halveTroops = Boolean(troopHalvingSource({ setups, activeNames }));
    return [...byKey].map(([key, { level, setup }]) => {
      const minionProfile = MINION_PROFILES[key];
      // Slice 2.9 (src/stat-pool.js minionMaxLifeAt): the Minion Max Life lines are the pass pool's selection under TLI_POOL_STATS=pool.
      const life = minionMaxLifeAt(statPool, `banishmentTangle:${key}`, { list: modifierTexts, reduce: (lines) => minionMaxLife({ family: minionProfile?.family, level, supports: setup?.supports || [], modifierTexts: lines }) });
      // Oracle (§3.8): the Minion Max Life lines (the Minion tag 5002060 on your writes) against the record view, before the Auras resolve.
      if (statOracle && life) statOracle.observe("minionMaxLife", `banishmentTangle:${key}`, life.value, { list: modifierTexts, attrs: [1001], mods: [3, 4], query: { mine: [5002060] }, requireTag: 5002060, entries: [...life.increased.map((item) => ({ ...item, mod: 3 })), ...life.additional.map((item) => ({ ...item, mod: 4, ...(/^Support: /.test(String(item.source)) ? { model: true } : {}) }))] });
      return { name: minionProfile?.minion || key, key, family: minionProfile?.family || null, troop: isSyntheticTroopFamily(minionProfile?.family), level,
        count: minionCountOut(minionProfile, copies.countLevel(setup?.setupKey, level), modifierTexts, { troopMaxMinions: (requestedConditions?.troopMaxMinions ?? requestedConditions?.moduleMaxMinions) !== false, halveTroops }),
        maxLife: life?.value ?? null, lifeText: life?.text || "" };
    });
  })();
  const tangles = resolveTangles({ setups, activeNames, modifierTexts, coreSetupKey: yougaCoreKey, extraQuantity: yougaTangleQuantityLines(modifierTexts), conditions: { tangleTriggers: requestedConditions.tangleTriggers !== false }, minions: tangleMinions });
  // Config → "Skill use" (user decision 2026-11-29; src/press-schedule.js resolveSkillUse): the skills you press yourself whose cadence the
  // user set to "every N s" or "never". A Mobility skill so set is no holder for the 2026-10-14 best case ("after using Mobility Skills" lines,
  // Mobility-gained Blessings, Pure Heart, Periodic Burst, item triggers on a Mobility use): its windows follow its presses. Other Mobility
  // skills on Auto keep the old rule. `mobilityHolders` are the Mobility skills that still hold it; `mobilityPresses` (only when none does)
  // the set skills' presses a window reads, a window of D s held min(1, D × presses per second) of the time.
  skillUse = withPressIntervals(resolveSkillUse(state.combat?.skillUse, setups, { mainKey: resolvedMain?.setupKey ?? null, tangleKeys: new Set((tangles.setups || []).map((item) => item.setupKey)), cooldownFor: skillUseCooldown }));
  const holderSetups = skillUse.any ? setups.filter((setup) => !skillUse.byKey.has(setup.setupKey)) : setups;
  const mobilityHolders = mobilitySkillNames(holderSetups);
  const mobilityPresses = (() => {
    if (!skillUse.any || mobilityHolders.length) return null;
    const every = [...skillUse.every].map(([key, seconds]) => ({ key, seconds, choice: skillUse.byKey.get(key) })).filter((item) => item.choice?.mobility);
    if (!every.length) return null;
    const usesPerSecond = every.reduce((sum, item) => sum + 1 / item.seconds, 0);
    const attack = every.filter((item) => item.choice.attackMobility);
    return { usesPerSecond, attackUsesPerSecond: attack.reduce((sum, item) => sum + 1 / item.seconds, 0), names: every.map((item) => item.choice.name), attackNames: attack.map((item) => item.choice.name), text: every.map((item) => `${item.choice.name} every ${Math.round(item.seconds * 10000) / 10000} s`).join(", ") };
  })();
  // Night Feather Entanglement's "+3% Cooldown Recovery Speed per stack" (reference data beta values; F2 2026-10-27): a build line for every
  // later Cooldown Recovery Speed reader (skill cooldowns, Youga's Selves of All Realms chain).
  if (tangles.nightFeather?.cooldownLine) modifierTexts.push(tangles.nightFeather.cooldownLine);
  // Overly Modified (core audit B7, src/sentry-cores.js): +30% on a Sentry skill's own damage, −50% on a non-Sentry Active skill's.
  const overlyModified = overlyModifiedState(modifierTexts);
  const overlyLinesFor = (setupKey) => { const line = overlyModified ? overlyModifiedLine(overlyModified, setups.find((setup) => setup.setupKey === setupKey)) : null; return line ? [line] : []; };
  const grantedSetupLines = (setupKey) => [...activationMediumTerraLines(setupKey), ...tangleLinesFor(tangles, setupKey), ...overlyLinesFor(setupKey)];
  const skillHitSources = damageSources.filter((source) => source.status === "modeled" && source.profile.engine === "skill-hit").map((source) => { const profile = withTerraCharges(source.profile, terraChargesFor(setups.find((setup) => setup.setupKey === source.setupKey))); return { ...source, profile: { ...profile, grantedAdditional: [...grantedSetupLines(source.setupKey), ...(profile.gashLine ? [profile.gashLine] : [])] }, setup: setups.find((setup) => setup.setupKey === source.setupKey) }; });
  // Their ground-effect damage over time (Flame / Corrosion / Swamp Terra): skill-DoT profiles for src/skill-dot-model.js.
  const skillHitDotSources = skillHitSources.flatMap((source) => skillHitDotComponents(source.profile).map((profile) => ({ ...source, profile: withSetupTags(profile, setups.find((setup) => setup.setupKey === source.setupKey)) })));
  // Support clauses per resolved setup (src/support-effects.js: leveled values, stars, rolls, Activation Medium lines,
  // per-engine clause statuses). Engines read `setup.supportEffects`; it is resolved again once the blessing model
  // gives the Focus Blessing stack count (Overload).
  // Cataclysm on a hit skill whose ailments are its damage over time (src/cataclysm-hit-ailments.js): settled once the Ignite ledger
  // is compiled (below); the second support resolution reads it for the badge.
  let cataclysmAilments = { setups: [], afflictionPerSecond: 0, bySetupKey: new Map() };
  const sentryMultistrikeGrant = buildGrantsSentryMultistrike(modifierTexts);
  const supportEffectsContext = (setup, focusBlessingStacks) => {
    const profile = inferDamageProfile(setup);
    // Activation Medium: Energy Shield's threshold (src/support-effects.js): always met at Max Energy Shield 0, read only when a clause asks.
    return { noEnergyShield: () => noEnergyShieldGate().none, profile, engine: setup.name === "Scorching Beam" ? "scorching-beam" : profile?.engine ?? null, isMain: Boolean(resolvedMain) && setup.setupKey === resolvedMain.setupKey, hitDot: profile?.engine === "skill-hit" && skillHitDotComponents(profile).length > 0, hitAilment: cataclysmAilments.settled ? cataclysmAilments.bySetupKey.get(setup.setupKey)?.ailments || [] : null, speedType: profile?.engine === "skill-hit" ? skillHitTiming(profile)?.speedType || "cast-speed" : null, specialSupportConfigs: state.skills.specialSupportConfigs || {}, focusBlessingStacks,
      // The hit pass's measured scope types (a converted part's whole chain): the typed clauses' badges (src/support-effects.js clauseStatus).
      measuredDealtTypes: hitRateFacts?.bySetup?.get(setup.setupKey)?.scopeTypes || null,
      // The conditions known before the hit pass (src/support-effects.js `staticConditions`): a clause gated on the dummy's place alone
      // (Thrive in Adversity) settles at this first resolution, so the Empower passes below read it (5 T Iris audit G3, 2026-12-01). The
      // place is the planner's own rule for `conditions` below (within 3 m unless the Distance group says otherwise; its 10 m alternative).
      staticConditions: (() => { const near = requestedConditions.nearTarget !== false; return { nearTarget: near, ...(!near && requestedConditions.distantTenMeters === true ? { distantMeters: DISTANT_TEN_METERS } : {}) }; })(),
      // "Sentries can perform Multistrike" (record 205403328, label 3001510): the Multistrike support's clauses on an Attack Sentry (src/sentry-multistrike.js).
      ...(profile?.sentry && sentryMultistrikeGrant ? { sentryMultistrikeGrant: true } : {}) };
  };
  for (const setup of setups) setup.supportEffects = resolveSupportEffects(setup, supportEffectsContext(setup));
  restCopies();
  // Periodic Burst on a Mobility skill (src/periodic-burst.js; 2026-10-14, provisional): its time-averaged Attack and Cast Speed
  // joins the build's lines before the cast-rate ledger and the weapon Attack Speed model read them.
  const periodicBurst = resolvePeriodicBurst({ setups: skillUse.never.size ? setups.filter((setup) => !skillUse.never.has(setup.setupKey)) : setups, ...(skillUse.every.size ? { pressIntervalFor: (setup) => skillUse.every.get(setup.setupKey) || 0 } : {}), activeNames, mobilitySkillUsed: requestedConditions.mobilitySkillUsed !== false, cooldownFor: (setup) => { const profile = inferDamageProfile(setup); return (profile ? skillHitTiming(profile)?.cooldownSeconds : null) ?? 0; } });
  modifierTexts.push(...periodicBurst.lines);
  // One Cataclysm per setup (its 1 s Effect Cooldown belongs to the support), however many DoT components the skill has.
  const skillDotCataclysmSetups = [...new Map([...skillDotSources, ...skillHitDotSources].map((source) => [source.setupKey ?? source.name, source.setup])).values()];
  let skillDotAfflictionRate = skillDotCataclysmSetups.reduce((sum, setup) => sum + skillDotAfflictionPerSecond(setup), 0);
  // "+X% <Aura name> Aura (Effect)" lines (e.g. Decaying Blessing: +140% Erosion Amplification Aura Effect; a Belt corrosion's
  // "+25% Spell Amplification Aura") raise that aura and its Precise: version only (src/engine.js calculateAuraLedger). Gear Deep
  // Pain lines are read through the gear stat (deepPainAuraEffectPercent), so only other sources' Deep Pain lines come here.
  const namedAuraEffectPercents = {};
  for (const line of modifierTexts) {
    const match = line.text.match(/^\+(\d+(?:\.\d+)?)% (.+?) Aura(?: Effect)?$/i);
    if (!match || /\bAura\b/i.test(match[2]) || (line.origin === "gear" && /^Deep Pain$/i.test(match[2]))) continue;
    namedAuraEffectPercents[match[2]] = (namedAuraEffectPercents[match[2]] || 0) + Number(match[1]) * (line.multiplier ?? 1);
  }
  // Radical Evolution Theory (revived memory; src/origin-of-spirit-magus.js): a share of the Origin of Spirit Magus Effect bonus as
  // that Aura's own Aura Effect.
  for (const item of radicalEvolutionAuraEffects(modifierTexts)) if (item.percent) namedAuraEffectPercents[item.aura] = (namedAuraEffectPercents[item.aura] || 0) + item.percent;
  const prismTalentStats = prismTalentStatSources({ talents: levelSources.talents, talentState: state.talents });
  // Prism "also gain" Sealed Mana Compensation belongs to the talent total shown on the Talents page.
  talentSlate.prismSealedManaCompensationPercent = prismTalentStats.totals.sealedManaCompensationPercent;
  talentSlate.sealedManaCompensationPercent = Math.round((talentSlate.sealedManaCompensationPercent + prismTalentStats.totals.sealedManaCompensationPercent) * 10000) / 10000;
  // Conditional global Aura Effect lines (gear uniques round 2: Hanging Two-Tone Mask, Lone Walker's Boots): resolved before the
  // Aura ledger with the active Aura types and the Distance group (src/conditional-aura-effect.js).
  // Sealed Mana Compensation from hero traits (Silencing Severance "+20% Sealed Mana Compensation"): a character stat like the
  // talent / slate / gear lines, so it joins the global pool the Aura reservations read (frost-terra audit 2026-10-13; before, it
  // was counted on the stat sheet only).
  const traitSealedManaCompensationPercent = modifierTexts.filter((line) => line.origin === "trait").reduce((sum, line) => { const match = normalizeLineText(String(line.text)).replace(/\s+/g, " ").trim().match(/^\+?(\d+(?:\.\d+)?) ?% Sealed Mana Compensation$/i); return sum + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0);
  // Kismet, pact and hero memory lines (game affix 101010133: the same attr 1304 mod 3 write as the talent and gear copies) and Dual Kismet:
  // Hatch Out's +30% when the build has no Energy Shield (src/sealed-mana-compensation.js; 2026-11-05: the pool left them out).
  const pageSealedCompensation = pageSealedManaCompensation(modifierTexts, { noEnergyShield: () => noEnergyShieldGate().none });
  // Slice 2.7 (src/stat-pool.js SEALED_MANA_COMPENSATION_LAYERS): the four hand parts registered as producer layers in the pass pool (oracle
  // and pool), read back and summed in the same order under TLI_POOL_STATS=pool (sealedManaCompensationSum), compared under oracle. Every
  // reader of the global (the Aura ledger, compensatedSeal, the conditional Aura Effect, the support conditions) takes this value.
  const sealedCompensationParts = [
    ["talentSlate", "Talents, slates and prisms", talentSlate.sealedManaCompensationPercent],
    ["gear", "Gear", equipment.candidate["sealedManaCompensationPercent:increased"] || 0],
    ["trait", "Hero traits", traitSealedManaCompensationPercent],
    ["page", "Kismets, pacts and hero memories", pageSealedCompensation.percent]
  ];
  if (statPool) for (const [layer, source, value] of sealedCompensationParts) statPool.register("sealedManaCompensation", layer, { increased: [{ source, text: `${value}% Sealed Mana Compensation`, value }] }, { key: "global" });
  const globalSealedManaCompensationPercent = layeredStatAt(statPool, "sealedManaCompensation", "global", { layers: SEALED_MANA_COMPENSATION_LAYERS, legacy: () => talentSlate.sealedManaCompensationPercent + (equipment.candidate["sealedManaCompensationPercent:increased"] || 0) + traitSealedManaCompensationPercent + pageSealedCompensation.percent, reduce: sealedManaCompensationSum });
  // Oracle (§3.6): the global Sealed Mana Compensation (four hand parts) against attr 1304 mod 3 on the record view (no held buffs yet).
  statOracle?.observe("sealedManaCompensation", "global", globalSealedManaCompensationPercent, { list: modifierTexts, mods: [3], total: "increased", note: "talents and slates (4-dp), gear, traits, kismets / pacts / memories (Hatch Out gated)" });
  // Sealed Mana Compensation works like two buckets (user rule 2026-11-23): one bucket is the sealed Mana from every source, the other
  // the global Sealed Mana Compensation that reduces it. So every percent-of-Max seal that is not an Aura's (Activation Medium: Terra's
  // 20%, record 557073216; the node 130 seals Eeeendless Mana 314310, Insatiable Greed 588396864, Moon Strike: Lunar Eclipse 972991104)
  // is P1% ÷ (1 + this pool), as an Aura's seal is (config_attributes 1304); these seals have no supports, so no Mana Multiplier and no
  // per-Aura local or additional terms (skill-scoped Compensation lines stay on their own skill). A seal moved to Life (Drenched Hem on
  // Activation Medium: Terra) moves the compensated amount, as Seal Conversion does for an Aura (calculateAuraReservation).
  const compensatedSeal = (basePercent) => {
    const denominator = 1 + globalSealedManaCompensationPercent / 100;
    if (denominator <= 0) throw new RangeError("total Sealed Mana Compensation must remain above -100%");
    return { basePercent, compensationPercent: globalSealedManaCompensationPercent, percent: Math.round(basePercent / denominator * 10000) / 10000 };
  };
  // Fixed Support Mana Multiplier: Off The Beaten Track 95% (by name), and a gear line "Support Skill's Mana Multiplier is fixed at
  // N%" (Pantheon's Elegy: Lich's Dirge 88%; legendary audit batch 1). With both, the lower value is used (provisional, open
  // question legendary-fixed-support-multiplier).
  const fixedSupportManaMultiplier = (() => {
    const lines = modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).map((line) => ({ line, match: normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(/^Support Skill's Mana Multiplier is fixed at (\d+(?:\.\d+)?) ?%\.?$/i) })).filter((item) => item.match && Number(item.match[1]) !== 95);
    const values = [...(offTheBeatenTrack ? [95] : []), ...lines.map((item) => Number(item.match[1]))];
    return { percent: values.length ? Math.min(...values) : 100, lines: lines.map((item) => item.line) };
  })();
  const conditionalAura = conditionalAuraEffect(modifierTexts, { auraCount: new Set([...boardActiveAuraNames, ...grantedAuraSetups.map((setup) => setup.name)].filter(isAuraTaggedName)).size, auraEntryCount: new Set([...boardActiveAuraNames, ...grantedAuraSetups.map((setup) => setup.name)]).size, nearTarget: requestedConditions.nearTarget !== false, sealedManaCompensationPercent: globalSealedManaCompensationPercent, nonExclusiveSupports });
  // Precise: Safety in Numbers "+X% Aura Effect for each ally affected by the supported skill, stacking up to 7 time(s)" (record 637226432):
  // your Minions are allies (G13, user decision 2026-11-12; research/build-10t-iris2-erosion-magus-audit-2026-11-12.md), so with modeled
  // Minions the count is the Minions out (the profiles' counts, as the Minion counters read them: minionCountOut), all inside the Aura
  // (best case), up to the support's cap of 7; automatic, listed in the assumptions, the Config allies field shows it. Without Minions the
  // saved Config value as before (other allies are not modeled). Not counted: Elemental Duo's / Socialite's extra Spirit Magi (settled
  // later, with the Minion damage).
  const auraAllies = (() => {
    const levels = new Map();
    for (const source of damageSources) {
      if (source.status !== "modeled" || source.profile?.engine !== "minion") continue;
      const level = copies.countLevel(source.setupKey, setups.find((setup) => setup.setupKey === source.setupKey)?.effectiveLevel ?? 20);
      levels.set(source.profile.minionKey, Math.max(levels.get(source.profile.minionKey) || 0, level));
    }
    const halveTroops = levels.size ? Boolean(troopHalvingSource({ setups, activeNames })) : false;
    const minionsOut = [...levels].reduce((total, [key, level]) => total + minionCountOut(MINION_PROFILES[key], level, modifierTexts, { troopMaxMinions: (requestedConditions?.troopMaxMinions ?? requestedConditions?.moduleMaxMinions) !== false, halveTroops }), 0);
    return minionsOut > 0 ? { derived: true, count: Math.min(7, minionsOut), minionsOut, saved: state.combat.auraAffectedAllies ?? 1 } : { derived: false, count: state.combat.auraAffectedAllies, minionsOut: 0 };
  })();
  const safetyInNumbersActive = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support.enabled !== false && support.name === "Precise: Safety in Numbers"));
  const auraOptions = {
    nearbyElite: requestedConditions.nearbyElite === true, affectedAllies: auraAllies.count,
    // Cruelty / Precise: Cruelty's own stacks held at the cap on the Elite dummy (best-case switch; src/aura-effects.js auraOwnStackEffect).
    crueltyStacks: requestedConditions.crueltyStacks !== false,
    baseSealedPercent: 50, fixedSupportMultiplierPercent: fixedSupportManaMultiplier.percent,
    globalCompensationPercent: globalSealedManaCompensationPercent,
    // "+X% Sealed Mana Compensation for Focus / Spirit Magus Skills" (core audit B7): per Aura carrying the tag (src/engine.js).
    taggedCompensation: modifierTexts.flatMap((line) => { const match = normalizeLineText(String(line.text)).replace(/\s+/g, " ").trim().replace(/^\[[^\]]+\]\s*/, "").match(/^\+?([+-]?\d+(?:\.\d+)?) ?% Sealed Mana Compensation for (Focus|Spirit Magus) Skills$/i); return match ? [{ tag: match[2].replace(/\b\w/g, (letter) => letter.toUpperCase()), percent: Number(match[1]) * (line.multiplier ?? 1), source: line.source, text: line.text }] : []; }),
    globalAuraEffectPercent: (equipment.candidate["auraEffectPercent:increased"] || 0) + (talentSlate.candidateTalent.auraEffectPercent || 0) + (talentSlate.candidateSlate.auraEffectPercent || 0) + (pact.totals.auraEffectPercent || 0) + prismTalentStats.totals.auraEffectPercent + conditionalAura.percent,
    // Per-Aura Sealed Mana Compensation (Lone Walker's conversion) and the conditional part the town context leaves out
    // (src/engine.js calculateAuraLedger; research/frost-terra-panel-compare-2026-10-13.md).
    auraEffectPerSealedManaCompensation: conditionalAura.perSealedManaCompensation,
    conditionalAuraEffectPercent: conditionalAura.conditionalPercent,
    // "-20% additional Deep Pain Sealed Mana Compensation" (e.g. the Scepter TOWER Sequence) comes from the
    // equipped gear, one multiplier per line (game affix 439527584, attr 1304 mod 4); it was a fixed -20 before.
    namedAuraEffectPercents,
    // "+X% Sealed Mana Compensation for <Aura>" / "+X% additional <Aura> Sealed Mana Compensation" (gear affix batch D; src/engine.js).
    namedCompensation: namedAuraSealedManaCompensation(modifierTexts),
    auraGainedEffects: auraGainedEffects(modifierTexts),
    deepPainCompensationPercents: collectNormalizedGearModifiers(equipment.candidateItems).filter((modifier) => modifier.enabled && modifier.stat === "deepPainSealedManaCompensationPercent").map((modifier) => modifier.value),
    deepPainAuraEffectPercent: equipment.candidate["deepPainAuraEffectPercent:increased"] || 0
  };
  const boardAuraSetups = setups.filter((setup) => setup.enabled && setup.role === "aura").map((setup) => ({ ...setup, supports: setup.supports.filter((s) => s.enabled) }));
  // Item-granted Auras (above): one copy per Aura, never two. A board copy that is not active (switched off) gives way to the
  // granted one; when both are active, the copy with the larger effect stays (sum of the ledger's effective values: the board's
  // level and supports against the item's level) and the choice is listed in the assumptions (user, 2026-10-13).
  const grantedAuraChoices = [];
  let auraSetups = boardAuraSetups;
  // Full Mana grants (legendary audit batch 2; Phantom's pool, Compensatory Life): a granted Aura seals no Mana, so the board's
  // ledger (with the unconditional grants) decides Full Mana: at least 95% of Mana unsealed (src/line-conditions.js FULL_MANA_AT_LEAST_PERCENT;
  // the Full Life rule by analogy, provisional). Every non-Aura Mana seal of the bucket counts (nonAuraSeals), after Sealed Mana Compensation.
  // The non-Aura seals of the sealed Mana bucket (user rule 2026-11-23, the two buckets), in the order they join it: Activation Medium:
  // Terra (557073216; Life with Drenched Hem), Eeeendless Mana (314310), Insatiable Greed (588396864), Moon Strike: Lunar Eclipse
  // (972991104), each compensated (compensatedSeal) and gated as below. One list for the Full Mana pre-check and the final bucket, so the
  // two cannot drift. Each item: { key (the aura field), resource, seal, source, extra }.
  const nonAuraSeals = () => {
    const items = [];
    if (activationMediumTerra.active) items.push({ key: "activationMediumTerraSeal", resource: activationMediumTerra.sealsLife ? "life" : "mana", seal: compensatedSeal(activationMediumTerra.sealPercent), source: activationMediumTerra.sealsLife ? activationMediumTerra.sealSource : activationMediumTerra.grantSource });
    // Eeeendless Mana (Youga – Spacetime Illusion; hero trait audit B4): "Seals 25% Max Mana" (record 314310, node 130).
    const endless = state.hero.selectedHeroId === "youga-spacetime-illusion" ? modifierTexts.find((line) => line.origin === "trait" && /^Seals \d+(?:\.\d+)? ?% Max Mana\. Spacetime Illusion no longer has Cast Frequency limitations$/i.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim())) : null;
    const endlessPercent = endless ? Number(normalizeLineText(String(endless.text)).match(/Seals (\d+(?:\.\d+)?)/i)[1]) : 0;
    if (endlessPercent > 0) items.push({ key: "endlessManaSeal", resource: "mana", seal: compensatedSeal(endlessPercent), source: endless.source });
    // Insatiable Greed (Law of Greed and its Vorax Limb: Neck graft; game recipe 588396864 row 1: node 130, P1% of Max Mana; bCalcIncrease
    // untraced: open question insatiable-greed-seal). Each copy seals.
    const greed = modifierTexts.filter((line) => INSATIABLE_GREED_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim()));
    const greedPercent = greed.reduce((sum, line) => sum + Number(normalizeLineText(String(line.text)).replace(/\s+/g, " ").match(INSATIABLE_GREED_LINE)[1]) * (line.multiplier ?? 1), 0);
    if (greedPercent > 0) items.push({ key: "insatiableGreedSeal", resource: "mana", seal: compensatedSeal(greedPercent), source: greed.map((line) => line.source).join(", ") });
    // Moon Strike: Lunar Eclipse's own seal (record 972991104, node 130: "When the supported skill is installed, seal P1% Max Mana"), only
    // while the support is on an enabled setup on the board; each copy seals. The value is the clause's own (the rule in
    // src/support-conditional-batch4.js, `ownSeal`), and its per-Mana-sealed clause then reads the bucket without adding it again.
    const eclipse = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name))
      .flatMap((setup) => (setup.supportEffects?.clauses || []).filter((clause) => clause.recipe === 972991104 && clause.condition === "manaSealed" && Number(clause.ownSeal) > 0 && (setup.supports || []).some((support) => support.enabled !== false && support.name === clause.support)).map((clause) => ({ setup, clause })));
    const eclipsePercent = eclipse.reduce((sum, item) => sum + Number(item.clause.ownSeal), 0);
    if (eclipsePercent > 0) items.push({ key: "lunarEclipseSeal", resource: "mana", seal: compensatedSeal(eclipsePercent), source: [...new Set(eclipse.map((item) => item.clause.source || item.clause.support))].join(", "), extra: { setupKeys: eclipse.map((item) => item.setup.setupKey) } });
    return items;
  };
  const conditionalAuraGrants = [];
  if (conditionalGrantedAuras.length) {
    const preAura = calculateAuraLedger([...boardAuraSetups.filter((setup) => !grantedAuraSetups.some((granted) => granted.name === setup.name)), ...grantedAuraSetups].filter((setup) => activeNames.has(setup.name)), auraOptions);
    // Every non-Aura Mana seal of the bucket counts, as the final state reads it (nonAuraSeals).
    const manaRemaining = Math.max(0, (preAura.manaRemainingPercent ?? 100) - nonAuraSeals().filter((item) => item.resource === "mana").reduce((sum, item) => sum + item.seal.percent, 0));
    const fullMana = manaRemaining >= FULL_MANA_AT_LEAST_PERCENT;
    for (const grant of conditionalGrantedAuras.filter((item, index, list) => list.findIndex((other) => other.name === item.name) === index)) {
      const active = grant.condition === "fullMana" ? fullMana : !fullMana;
      const reason = `${Math.round(manaRemaining * 100) / 100}% Mana unsealed: ${fullMana ? "at" : "not at"} Full Mana (at least ${FULL_MANA_AT_LEAST_PERCENT}% unsealed; provisional)`;
      conditionalAuraGrants.push({ name: grant.name, condition: grant.condition, active, reason, source: grant.source, text: grant.text });
      if (active) { grantedAuraSetups.push(grantedSetupFor(grant)); activeNames.add(grant.name); }
    }
  }
  for (const granted of grantedAuraSetups) {
    const board = auraSetups.find((setup) => setup.name === granted.name && !setup.granted);
    if (!board || !boardActiveAuraNames.has(granted.name)) {
      auraSetups = [...auraSetups.filter((setup) => setup.name !== granted.name), granted];
      grantedAuraChoices.push({ name: granted.name, kept: "granted", text: `${granted.name} Lv.${granted.effectiveLevel} from ${granted.grantSource || "an item"} is active (item grant: always on, no energy, no Mana or Life sealed)${board ? "; the board copy is not active" : ""}.` });
      continue;
    }
    const score = (setup) => Object.values(calculateAuraLedger([setup], auraOptions).entries[0]?.effectiveEffects || {}).reduce((sum, value) => sum + Math.abs(Number(value) || 0), 0);
    const grantedWins = score(granted) > score(board);
    if (grantedWins) auraSetups = [...auraSetups.filter((setup) => setup.name !== granted.name), granted];
    grantedAuraChoices.push({ name: granted.name, kept: grantedWins ? "granted" : "board", text: `${granted.name}: the board copy (Lv.${board.effectiveLevel}) and the item grant (Lv.${granted.effectiveLevel}, ${granted.grantSource || "an item"}) do not stack; the ${grantedWins ? "item grant" : "board copy"} has the larger effect and is the one counted.` });
  }
  const aura = calculateAuraLedger(auraSetups.filter((setup) => activeNames.has(setup.name)), auraOptions);
  // The same Auras as the in-game skill panel shows them (town: no target, no Elite, no combat state): each Aura's own Sealed
  // Mana Compensation, without the conditional Aura Effect lines. For the panel comparison only; damage reads `aura.entries`
  // (the dummy context: Boss within 10 m).
  aura.town = { context: "town", entries: calculateAuraLedger(auraSetups.filter((setup) => activeNames.has(setup.name)), { ...auraOptions, context: "town" }).entries };
  // The sealed Mana bucket (user rule 2026-11-23, the two buckets): every non-Aura seal (nonAuraSeals above: Activation Medium: Terra,
  // Eeeendless Mana, Insatiable Greed, Moon Strike: Lunar Eclipse) joins the reserved totals the Life / Mana states and "for every N%
  // Life / Mana sealed" lines read, reduced by the global Sealed Mana Compensation (supersedes the user-confirmed 2026-10-13 "Sealed Mana
  // Compensation does not reduce the 20%"). With Drenched Hem, Activation Medium: Terra's compensated amount is sealed from Life instead
  // (user-confirmed 2026-11-23), as Seal Conversion moves an Aura's compensated seal.
  for (const item of nonAuraSeals()) {
    const { resource, seal } = item;
    const reserved = Math.min(99.99, aura[`${resource}ReservedPercent`] + seal.percent);
    aura[item.key] = { resource, ...seal, source: item.source, ...(item.extra || {}) };
    aura[`${resource}ReservedPercent`] = Math.round(reserved * 10000) / 10000;
    aura[`${resource}DemandPercent`] = Math.round((aura[`${resource}DemandPercent`] + seal.percent) * 10000) / 10000;
    aura[`${resource}RemainingPercent`] = Math.round((100 - reserved) * 10000) / 10000;
  }
  const lowResources = calculateLowResourceDefenses({ aura, equipment, talents: levelSources.talents, slates: levelSources.slates, memories: heroMemories });
  // Slice 2.13 (src/resistance-model.js resistancesAt): the resistance walk once (its per-Armor closure, the switched Armor (a) site, inside it),
  // its lists registered in the stat pool; planner.resistances is their reduction.
  // `gateArmorPool`: the "when Armor is no lower than N" lines (src/armor-gates.js) read that sheet with the Auras at their town Aura Effect; they
  // are settled again at the final combat and town Armor (settleArmorGates, after the line resolver).
  const resistanceArmorSheet = () => sheetAt(statPool, "resistanceArmorPool", { list: modifierTexts, planner: { state, heroMemories, equipment }, legacy: () => characterStatTotals({ modifierTexts, state, heroMemories, equipment }, { intake: lineIntake }) });
  const resistances = resistancesAt(statPool, collectResistanceSources({ gateArmorPool: () => resourcePool(resistanceArmorSheet(), "armor", 0, { defense: true, extra: auraArmorExtra(aura.town?.entries || []) }).value, traitLines: modifierTexts.filter((line) => line.origin === "trait"), armorPool: () => { const totals = resistanceArmorSheet(); const value = layeredStatAt(statPool, "armor", "resistanceArmorPool", { legacy: () => resourcePool(totals, "armor", 0, { defense: true }), reduce: () => resourcePool(totals, "armor", 0, { defense: true }) }).value; statOracle?.observe("armor", "resistanceArmorPool", value, { list: modifierTexts, sheet: totals, defense: true, note: "Armor (a): the sheet with no static held lines, before combat Armor exists" }); return value; }, equipment, talents: levelSources.talents, slates: levelSources.slates, memories: heroMemories, pact, pactState: state.pacts, talentState: state.talents, aura }));
  // Oracle (§3.12): each element's resistance walk (gear, talents, prisms, cores, slates, memories, traits, the pact totals and nodes, the
  // Auras) against the record view's writes on it and on Elemental 5741 (mod 1; no held buffs yet), its Max apart.
  if (statOracle) for (const entry of resistances.entries || []) {
    const lower = entry.element.toLowerCase(), RESISTANCE_ATTR = { Fire: [5101, 5127], Cold: [5103, 5129], Lightning: [5102, 5128], Erosion: [5401, 5409] }[entry.element];
    if (!RESISTANCE_ATTR) continue;
    statOracle.observe(`${lower}Resistance`, "calculateResistances", entry.total, { list: modifierTexts, attrs: entry.element === "Erosion" ? [RESISTANCE_ATTR[0]] : [RESISTANCE_ATTR[0], 5741], mods: [1], entries: (entry.sources || []).filter((item) => !item.maximum).map((item) => ({ source: item.source, text: item.text, value: item.value, mod: 1 })) });
    statOracle.observe(`max${entry.element}Resistance`, "calculateResistances", entry.uncappedMaximum, { list: modifierTexts, attrs: [RESISTANCE_ATTR[1]], mods: [1], entries: (entry.sources || []).filter((item) => item.maximum).map((item) => ({ source: item.source, text: item.text, value: item.value, mod: 1 })) });
  }
  const plannedAura = calculateAuraLedger(auraSetups, auraOptions);
  aura.planned = { entries: plannedAura.entries, manaReservedPercent: plannedAura.manaReservedPercent, manaDemandPercent: plannedAura.manaDemandPercent, manaRemainingPercent: plannedAura.manaRemainingPercent, lifeReservedPercent: plannedAura.lifeReservedPercent, lifeDemandPercent: plannedAura.lifeDemandPercent, lifeRemainingPercent: plannedAura.lifeRemainingPercent };
  aura.prismTalentSources = prismTalentStats.lines;
  aura.pageSealedManaCompensation = { percent: pageSealedCompensation.percent, sources: pageSealedCompensation.sources, gated: pageSealedCompensation.gated, ...(energyShieldGateState ? { energyShield: energyShieldGateState } : {}) };
  aura.grantedChoices = grantedAuraChoices;
  aura.conditionalGrants = conditionalAuraGrants;
  // The active Auras' buffs on your Minions, allies in the area (G1, 2026-11-12; src/aura-damage.js auraAllyMinionLines, provisional
  // open question aura-ally-minion-scale): Minion damage lines for every modeled Minion (computeMinion below) and Minion Max Life lines
  // (Precise: Radical Order's +10%: the Hero Ranking panel's Minion Life 4,950 = 4,500 × 1.1 on the 10 T Iris build).
  aura.allyMinionLines = auraAllyMinionLines(aura.entries, { classify: classifyMinionLine });
  aura.offTheBeatenTrack = { active: offTheBeatenTrack, source: offTheBeatenTrackTalent ? "Lich talent" : offTheBeatenTrackSlate ? "Divinity Slate / Pedigree" : offTheBeatenTrackGear ? grantedCores.get("Off The Beaten Track") : null, supportSkillLevels: offTheBeatenTrack ? 4 : 0, fixedManaMultiplierPercent: offTheBeatenTrack ? 95 : null };
  // "+1 Ignite limit for Numbed enemies" (Everburn Thunderfire, Illusory Chimera; legendary audit batch 2): while the build keeps the
  // dummy Numbed (the enemy-ailment model's own reading, run here ahead of the build mechanics).
  const numbedIgniteLimitLines = modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).map((line) => normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(/^\+(\d+) Ignite limit for Numbed enemies$/i)).filter(Boolean);
  const numbedIgniteLimit = numbedIgniteLimitLines.length && collectEnemyAilments({ setups, activeNames, modifierTexts, mainName: (activeNames.has("Scorching Beam") ? "Scorching Beam" : resolvedMain?.name) || "Scorching Beam" }).types.some((type) => type.name === "Numbed") ? numbedIgniteLimitLines.reduce((sum, match) => sum + Number(match[1]), 0) : 0;
  const igniteLimit = 1 + (coreNames.has("Starfire") ? 1 : 0) + pact.totals.igniteLimit + equipment.candidateGearIgniteLimit + (talentSlate.candidateTalent.igniteLimit || 0) + (talentSlate.candidateSlate.igniteLimit || 0) + numbedIgniteLimit;
  // The calibrated Scorching Beam path reads its own setup (disabled or absent builds get an inert stub);
  // build-wide mechanics (supports, channeled stacks) follow the resolved main skill. The enabled setup wins over a
  // disabled captured one (a custom Scorching Beam beside the Selena capture).
  const scorchingBeam = findScorchingBeamSetup(setups) || { name: "Scorching Beam", role: "main", enabled: false, supports: [], baseLevel: 20, addedLevels: 0, effectiveLevel: 20, tags: [] };
  const main = scorchingBeam;
  // The skill whose own layers the shared beam / Ignite ledgers carry (its supports' lines, its channel; the other inflicting skills divide them
  // out, src/ailment-applications.js): an active Scorching Beam, else the Main Skill. Before the slot-1 rule (2026-11-29) an active beam was always
  // the Main Skill; a beam in slot 2 keeps its own mechanics and the slot-1 skill's supports stay off its ledgers.
  const ledgerMain = (activeNames.has("Scorching Beam") && scorchingBeam.enabled !== false && scorchingBeam.setupKey ? scorchingBeam : null) || resolvedMain;
  const sourceStacks = talentSlate.disintegrate.candidateAdditionalStacks;
  const equipmentDisintegrateFactor = (1 + Math.max(0, sourceStacks + equipment.additionalIgniteStacksDelta) * 0.26) / (1 + sourceStacks * 0.26);
  const support = calculateSupportCandidate(main.supports, skills.setups[0].supports, { igniteLimit, additionalStacks: Math.max(0, sourceStacks + equipment.additionalIgniteStacksDelta), useEffectiveLevels: state.talents.useCapturedRanks === false });
  const supportFactor = support.igniteFactor;
  const baselineMainLevel = skills.setups[0].effectiveLevel;
  const skillLevelFactor = main.effectiveLevel >= 20 ? skillLevelDamageMultiplier(main.effectiveLevel) / skillLevelDamageMultiplier(baselineMainLevel) : 1;
  const townSupportPrediction = { spellDps: supportValidationBaseline.spellDps * support.spellFactor, igniteDps: supportValidationBaseline.igniteDps * support.townIgniteFactor };
  const capturedAuraFactor = 1.255 * 1.435 * 1.41 * 1.34 * 1.04;
  const currentAuraFactor = aura.entries.reduce((factor, auraEntry) => {
    const effects = auraEntry.baseEffects;
    const damageStats = ["additionalAilmentDamagePercent", "additionalFireDamagePercent", "additionalDamageOverTimePercent", "additionalAreaAilmentDamagePercent"];
    const scaled = damageStats.reduce((result, stat) => result * (1 + (effects[stat] || 0) / 100), 1);
    return factor * scaled * (auraEntry.name === "Precise: Domain Expansion" ? 1.04 : 1);
  }, 1);
  const configuredAuraFactor = currentAuraFactor / capturedAuraFactor;
  const sourceDamageMultiplier = (activeNames.has("Scorching Beam") ? 1 : 0) * talentSlate.factors.damageMultiplier * pact.factors.nonLimitDamageMultiplier * equipment.factors.nonLimitDamageMultiplier * equipmentDisintegrateFactor * igniteLimit / 10 * supportFactor * configuredAuraFactor * skillLevelFactor;
  // Slice 2.11 (src/block-model.js blockAt): the block walk once, its lists registered in the stat pool; planner.block is their reduction.
  const block = blockAt(statPool, collectBlockSources({ equipment, talents: levelSources.talents, slates: levelSources.slates, memories: heroMemories, pact, pactState: state.pacts, talentState: state.talents, traitLines: modifierTexts.filter((line) => line.origin === "trait") }), { blockedRecently: requestedConditions.blockedRecently !== false });
  const barrierSources = guardBarrierSources(heroTraitSlot?.setup ? [...setups, heroTraitSlot.setup] : setups);
  const conditions = { ...requestedConditions, lowLife: lowResources.lowLife, lowMana: lowResources.lowMana, barrier: barrierSources.some(source => source.available) };
  // "Hit or blocked recently" (user decision 2026-10-12): the condition holds as requested, so hit-recently lines apply
  // without Block chance; Blocked recently lines still need Block chance (block.recentlyActive, kept separately).
  conditions.blockedRecently = requestedConditions.blockedRecently !== false;
  conditions.blockRecentlyActive = block.recentlyActive;
  // Moving vs standing still (exclusiveConditionGroups): movement-driven Blessing gains hold while moving.
  conditions.moving = requestedConditions.moving !== false;
  // Within 3 m of the dummy (distance group; best case by default).
  conditions.nearTarget = requestedConditions.nearTarget !== false;
  // The Distance group's 10 m alternative (2026-11-20, 15 T Split Shot G2 / R1; src/dummy-target.js DISTANT_TEN_METERS): set only there.
  if (!conditions.nearTarget && requestedConditions.distantTenMeters === true) { conditions.distantTenMeters = true; conditions.distantMeters = DISTANT_TEN_METERS; }
  if (state.hero.selectedHeroId !== "selena-sing-with-the-tide") {
    for (const condition of ["tideContact", "onTheTide", "waveAria", "idyll"]) conditions[condition] = false;
  }
  for (const [condition, name] of Object.entries({ aim: "Aim", entangledPain: "Entangled Pain", scorch: "Scorch" })) if (!activeNames.has(name)) conditions[condition] = false;
  // Curse slots go in skill bar order (user-confirmed 2026-10-19): the board rows as displayed, then any other setup.
  const curseLimit = calculateCurseLimit({ equipment, talents: levelSources.talents, slates: levelSources.slates, talentState: state.talents, pactState: state.pacts, setups: curseBarOrder(setups, skillBoardRows(setups, state.skills.boardSlots, "skills", { traitGrants: true })).filter(setup => activeNames.has(setup.name)), conditions });
  // The active Auras' ailment / Ignite chance (Ailment Amplification; Flame Focus's is its Focus buff's since W6c, src/focus-buffs.js): the enemy-ailment check reads it with the
  // text lines, as the Ignite ledger and the per-skill chance do.
  const activeAuraEntries = aura.entries.filter((entry) => activeNames.has(entry.name));
  const auraAilmentChance = { ailment: activeAuraEntries.reduce((sum, entry) => sum + (entry.effectiveEffects?.ailmentChancePercent || 0), 0), ignite: activeAuraEntries.reduce((sum, entry) => sum + (entry.effectiveEffects?.igniteChancePercent || 0), 0) };
  // Ailments your Minions keep on the dummy (src/minion-ailment-types.js, 2026-11-03; provisional): resolved below from the first
  // collect (the types you hold yourself) and the hit pass's Minion hits, then every collect holds them on the dummy.
  let minionAilmentHeld = [];
  // Fiery Oath's Scorch on gaining Tenacity Blessing (wiring audit W6a item 2; src/build-mechanics.js): the Blessing model's gain, set after
  // the early Blessing pass below (null before: the wording reading).
  let tenacityGainState = null;
  // Your own event sources for trigger rows (wiring audit W2 gap 3; src/trigger-rows.js): your hits, your DoT (a modeled skill DoT or a
  // skill hit's ground DoT; your ailments come from your hits), your Minions' damage.
  const ownEventSources = { hit: activeNames.has("Scorching Beam") || skillHitSources.length > 0, dot: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "skill-dot" && activeNames.has(source.name)) || skillHitSources.some((source) => skillHitDotComponents(source.profile).length > 0), minion: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "minion") };
  // Scorching Beam: Shockwave reads the beam's casts per second (its explosions = casts/s ÷ Max Channeled Stacks): the measuring pass's final
  // beam cast rate (`hitRateFacts.beamCastsPerSecond`), which is set after the last collection on that pass (2026-11-22).
  const collectMechanics = () => collectBuildMechanics({ cursedAilments, statReader: statPool, otherCurse: Boolean(danceOfTheDeep?.cursed), castsPerSecond: Number(hitRateFacts?.beamCastsPerSecond) || 0, dealtTypesBySetup: dealtBySetup, tenacityGain: tenacityGainState, eventSources: ownEventSources, minionAilmentTypes: minionAilmentHeld, main: ledgerMain || main, setups, activeNames, modifierTexts, specialSupportConfigs: state.skills.specialSupportConfigs || {}, curseLimitMaximum: curseLimit.maximum, skillCurses: curseLimit.active, heroMemories, targetLife: conditions.targetLife !== false, auraAilmentChance, minionsDealDamage: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "minion"), twoHandedWeapon: Boolean(calculateWeaponAttack({ equipment, disabledSlots: state.disabledEquipmentSlots, modifierTexts, intake: lineIntake }).twoHanded), grantedSupportLevelBonus: (name) => skillLevelAt(statPool, `grantedSupport:${name}`, { name, role: "support", tags: ["Support", ...(catalogSupportsByName.get(name)?.tags || [])] }, levelSources).total, triggeredSkillLevel: itemSkillLevel });
  // A cursed dummy's own chance to be Ignited / Traumatized / Wilted (src/curse-model.js CURSE_AILMENT_CHANCE) makes a build with the base damage and no
  // chance inflict the ailment: the skill bar's curses, then the gear-triggered ones once the first collection has read them.
  let cursedAilments = [...new Set(curseLimit.active)].map((name) => CURSE_AILMENT_CHANCE[name]?.ailment).filter(Boolean);
  let mechanics = collectMechanics();
  { const gear = (mechanics.curses.active || []).map((curse) => CURSE_AILMENT_CHANCE[curse?.name]?.ailment).filter((key) => key && !cursedAilments.includes(key)); if (gear.length) { cursedAilments = [...new Set([...cursedAilments, ...gear])]; mechanics = collectMechanics(); } }
  // Minion-inflicted ailments (src/minion-ailment-types.js, 2026-11-03; provisional): the Minions' hits per second from the hit pass.
  // The ailment state sits on the target whoever inflicted it, so they join the enemy-ailment model (src/enemy-ailments.js) once,
  // here: the per-type counters, every "enemy with <Ailment>" / "<Ailment>ed enemies" condition and state-dependent effects read them.
  // Elemental Protocol on an active module (src/module-protocols.js moduleElementalProtocol; G1, 2026-12-01): its own Minion chance counts too.
  // (A curse's chance for the dummy to be inflicted is any attacker's: src/curse-model.js curseAilmentChances, a board curse's prepared cast left out.)
  const minionCursedChance = cursedAilments.length ? (() => {
    const areas = resolveTerrainCurses({ setups, activeNames, modifierTexts, amEvents: hitRateFacts?.amEvents ?? null, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null }).filter((entry) => entry.uptimeExact < 1);
    const chances = curseAilmentChances({ names: [...curseLimit.active, ...(mechanics.curses.active || []).map((curse) => curse?.name)], effectPercent: mechanics.curses.effectPercent, terrain: new Map(areas.map((entry) => [entry.name, { share: entry.uptimeExact }])) });
    return { Ignite: chances.ignite, Trauma: chances.trauma, Wilt: chances.wilt };
  })() : null;
  const minionAilmentRates = minionAilmentRatesNeeded(modifierTexts, { cursed: minionCursedChance, ownChances: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name)).map((setup) => moduleElementalProtocol([setup])?.chances).filter(Boolean) });
  const minionAilmentTypes = minionAilmentRates ? resolveMinionAilmentTypes({ modifierTexts, playerTypes: mechanics.enemyAilments.types.map((type) => type.name), minionHits: hitRateFacts?.minionHits ?? null, cursed: minionCursedChance }) : null;
  if (minionAilmentTypes?.active) { minionAilmentHeld = minionAilmentTypes.types.filter((type) => type.uptime > 0); mechanics = collectMechanics(); }
  // Frostbite your Minions inflict (G5, 2026-11-14; src/minion-frostbite.js, provisional): the Frost Magus's Permafrost Cast and Ice Earthshaker
  // (game affix 4826069) Frostbite the dummy at the Magus's own field 2007015; measured on the hit pass (the Minion cycle's landings, Nourishment
  // stacks and rating), held on the dummy here at its share, built from zero in the windows (combat-states' timed part). A Frostbite of yours
  // keeps the dummy's (one per enemy; the priority between units is open). The ailment state joins the enemy-ailment model like the other
  // Minion types, so the Frostbitten / Frozen readers and the crowd control counters see it.
  const minionFrostbiteRates = minionFrostbiteNeeded(setups, activeNames);
  const minionFrostbite = minionFrostbiteRates ? resolveMinionFrostbite({ facts: hitRateFacts?.minionFrostbite ?? null, playerHolds: (() => { const held = mechanics.enemyAilments.types.find((type) => type.name === "Frostbite" && !type.byMinions); return held ? (held.byFollower ? `the follower (${held.source || "its skill"})` : true) : false; })(), blocked: buildWideAilmentBlock(modifierTexts, "Frostbite") }) : null;
  if (minionFrostbite?.applied) { minionAilmentHeld = [...minionAilmentHeld.filter((type) => !["Frostbite", "Frozen"].includes(type.name)), ...minionFrostbite.types]; mechanics = collectMechanics(); }
  // Nature's Party's Numbed (G8 2026-11-30, user decision; record 1953125 rows 3–4: the Thunder Magus inflicts Numbed, buff 170, through the
  // ailment path on its Nourished hits, one per 0.2 s, 2 s each): settled inside the Minion model (its stacks and Lightning factor), and held
  // here on the dummy as a Minion-inflicted Numbed (buff 170 carries the Ailment tag 5100001), so the per-Ailment-type counters count it
  // (Ailment Termination's "for every type of Ailment on enemy"). Its share is min(1, inflictions/s × 2 s) from the hit pass. Numbed of yours
  // keeps the dummy's (enemy-ailments: a type you hold is not added again).
  const minionNumbedRates = minionNatureNumbedNeeded(setups, activeNames, modifierTexts);
  const minionNumbed = minionNumbedRates && Array.isArray(hitRateFacts?.minionNumbed) ? hitRateFacts.minionNumbed.filter((item) => item.uptime > 0).sort((a, b) => b.uptime - a.uptime)[0] || null : null;
  if (minionNumbed && !buildWideAilmentBlock(modifierTexts, "Numbed")) {
    const natureNumbed = { name: "Numbed", damaging: false, uptime: minionNumbed.uptime, reason: `${minionNumbed.name}'s Numbed (Nature's Party: one infliction per ${minionNumbed.intervalSeconds} s on its Nourished hits, ${minionNumbed.durationSeconds ?? 2} s each), ${Math.round(minionNumbed.uptime * 10000) / 100}% of the time` };
    // A Minion Numbed already held (Elemental Protocol's on a module's random Lightning, G1 2026-12-01, or the build's Minion Numbed chance) is
    // the same buff 170 on the dummy: held while either keeps it (independent shares); Nature's Party's stacks stay the Thunder Magus's own.
    const earlier = minionAilmentHeld.find((type) => type.name === "Numbed");
    minionAilmentHeld = earlier ? minionAilmentHeld.map((type) => type === earlier ? { ...earlier, uptime: Math.round((1 - (1 - earlier.uptime) * (1 - natureNumbed.uptime)) * 1e6) / 1e6, reason: `${natureNumbed.reason}; ${earlier.reason}` } : type) : [...minionAilmentHeld, natureNumbed];
    mechanics = collectMechanics();
  }
  // A gear-triggered Scorch (src/build-mechanics.js curses.gearScorch; gear affix batch D) stands in for the Scorch skill: the Scorch
  // model reads conditions.scorch and curses.scorchDamagePercent (its Lv.20 value × Curse Effect, below).
  if (!activeNames.has("Scorch") && mechanics.curses.gearScorch && requestedConditions.scorch !== false) conditions.scorch = true;
  // Conditional and per-stat passive lines (talent batch chunk 2; src/line-conditions.js, src/line-effects.js): resolved
  // against this pass's state; active ones join modifierTexts as plain derived lines and build-mechanics re-reads them.
  // Blessing stacks for "while <Blessing> is active" and Hasten-at-max-Agility conditions (talent batch chunk 3): the
  // Blessing model on this pass's early facts (any modeled hit holds on-hit gains; Reaping from the build's Reaping
  // lines). The final Blessing model below stays the one the damage ledgers read.
  const mobilityUsed = (mobilityHolders.length > 0 || Boolean(mobilityPresses)) && requestedConditions.mobilitySkillUsed !== false;
  // Thea (hero trait audit B7; src/thea-traits.js): the Divine Blessing cycle as a Blessing gain source, the revived Max Blessing
  // Stacks lines and the max-stack rules (Predicted Justice, the Divine Realm's conversion, Blasphemer's inversion), in both
  // Blessing passes.
  const theaInputs = theaBlessingInputs({ heroId: state.hero.selectedHeroId, modifierTexts, requestedConditions });
  // Witch of the Night (F2, 2026-10-27): Night Feather Entanglement is held at max stacks (= activated Tangles, game recipe 1447677)
  // while a Tangle is active; its "Gains 1 stack of <Blessing> every N s when Night Feather Entanglement reaches max stacks" line
  // (recipe 5583405) is a Blessing gain source (src/blessing-model.js).
  const nightFeatherGainLines = modifierTexts.filter((line) => /^Gains \d+ stacks? of \w+ Blessing every [\d.]+ ?s when Night Feather Entanglement reaches max stacks$/i.test(String(line.text || "").trim()));
  const nightFeatherMax = Boolean(tangles.nightFeather?.active);
  // True Flame Immolation's Blessing cycle (2026-10-28; src/true-flame-blessing-cycle.js): while the item-granted skill is the active
  // Main Skill, each cast consumes the Focus and Tenacity stacks and refills ⌊max × 2.5% × Cooldown Recovery Speed %⌋. The skill's
  // Cooldown Recovery Speed and casts per second come from the hit pass (hitRateFacts.trueFlame); before it, the stat sheet's
  // Cooldown Recovery Speed and no measured casts.
  const trueFlameSetup = setups.find((setup) => setup.itemGranted && setup.name === TRUE_FLAME_IMMOLATION && setup.enabled !== false && activeNames.has(setup.name)) || null;
  const trueFlameCycleInput = trueFlameSetup && !(hitRateFacts?.trueFlame && !(hitRateFacts.trueFlame.castsPerSecond > 0)) ? {
    names: [...TFI_CONSUMED_BLESSINGS], source: TRUE_FLAME_IMMOLATION,
    cooldownRecoveryPercent: hitRateFacts?.trueFlame?.cooldownRecoveryPercent ?? (Number(characterStatTotals({ modifierTexts, state, heroMemories, equipment }, { intake: lineIntake }).byKey.cooldownRecoverySpeed?.value) || 0),
    castsPerSecond: hitRateFacts?.trueFlame?.castsPerSecond ?? null
  } : null;
  // Spell Burst activations per second, for "Gains N stack(s) of <Blessing> when consuming Spell Burst" (record 816003904, trigger 1000303: one
  // gain per activation as a whole, Ingenuity Overload's included; user-confirmed 2026-11-10): every setup's regular activations the hit pass
  // measured, + Bing's Overloads once its state is known (src/bing-traits.js). Null before the hit pass (the gain is held pending it).
  const spellBurstConsumptions = (bing = null) => {
    if (!hitRateFacts?.bySetup) return null;
    const regular = [...hitRateFacts.bySetup.values()].reduce((total, facts) => total + (Number(facts?.spellBurstActivationsPerSecond) || 0), 0);
    // (C1: an Overload empties the charge, so the Main Skill's regular activations are the Whimsy walk's, src/bing-traits.js.)
    const main = bing?.creative?.main, walked = bing?.creative?.cadence?.regularActivationsPerSecond;
    const lost = bing?.creative?.overload?.perSecond > 0 && main?.burstActivationsPerSecond > 0 && Number.isFinite(walked) ? Math.max(0, main.burstActivationsPerSecond - walked) : 0;
    return regular - lost + (Number(bing?.creative?.overload?.perSecond) || 0);
  };
  // A Blessing gained on your own use of a skill (rows on trigger 1000074, matched by their tags): does anything here raise it? Static, so both
  // Blessing passes read the same.
  // The casts Activation Mediums make of the summons (src/summon-casts.js; 2026-12-14): one fact for every reader of a Summon cast (the first Minions and
  // the "recently summoned" lines in the Minion pass, Rising Edge, the Blessings gained on a Summon cast), the same in every Empower resolution.
  const summonCasts = summonMediumCasts({ setups, activeNames, modifierTexts, amEvents: hitRateFacts?.amEvents ?? null, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null, standingStill: requestedConditions.moving === false && !requestedConditions.standStillBroken });
  const summonGain = summonCastGains({ casts: summonCasts, rowsOf: (text) => lineTriggerRows(modifierTexts.find((item) => item.origin !== "derived" && item.text === text) || { text, origin: null })?.rows || [] });
  const ownUseGain = ownUseGains({ setups, activeNames, modifierTexts, mainKey: resolvedMain?.setupKey ?? null, never: skillUse.never, tangleKeys: new Set((tangles.setups || []).map((item) => item.setupKey)),
    traitSkill: state.hero?.selectedHeroId === CHARIOT && requestedConditions.traitSkillOnCooldown !== false ? { name: "Holy Domain", tags: HERO_TRAIT_SUPPORT_SLOTS[CHARIOT].stones.channeled.tags, everySeconds: chariotDomainRecastSeconds(modifierTexts) } : null });
  const ownUseOf = (text) => ownUseGain(text) ?? summonGain(text);
  const earlyBlessings = calculateBlessings({ spellBurstConsumptionsPerSecond: spellBurstConsumptions(), durationSeconds: blessingDurations(modifierTexts), dealsDot: ownEventSources.dot, consumptionCycle: trueFlameCycleInput, nightFeatherMax, minionsDealDamage: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "minion"), elixirCasts: setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Elixir")), extraLines: [...(theaInputs?.lines || []), ...nightFeatherGainLines, ...followerBlessingLines(followerSelection(state), requestedConditions)], capRules: theaInputs?.capRules || null, mobilityUsed, tangleCasts: tangles.setups.length > 0, hitRecently: requestedConditions.blockedRecently !== false, ownUseOf, pactState: state.pacts, talentState: state.talents, equipment, talents: levelSources.talents, slates: levelSources.slates, barrierSources, hasReaping: collectAllReapingSources(modifierTexts).length > 0 || cycleResistReaps(modifierTexts, resolvedMain, activeNames), block, moving: conditions.moving, canHit: activeNames.has("Scorching Beam") || skillHitSources.length > 0, canCrit: activeNames.has("Scorching Beam") || skillHitSources.length > 0, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set, igniteOnTarget: enemyBuffSet(mechanics.enemyAilments)?.holds("Ignite") ?? mechanics.enemyAilments.types.some((type) => type.name === "Ignite") });
  // Fiery Oath (wiring audit W6a item 2, 2026-11-03): "Gaining Tenacity Blessing triggers Lv. N Scorch" reads whether the Blessing model gains
  // Tenacity stacks in the fight (an available gain source), then the curses are collected again; a gear Scorch it adds stands in for the skill.
  if (modifierTexts.some((line) => /^Gaining Tenacity Blessing triggers Lv\. \d+ Scorch/i.test(String(line.text ?? "").trim()))) {
    const tenacity = earlyBlessings.entries.find((entry) => entry.name === "Tenacity");
    const sources = (tenacity?.gainSources || []).filter((source) => source.available);
    tenacityGainState = { gains: sources.length > 0 && (tenacity?.stacks > 0 || Boolean(tenacity?.heldBeforeConsumption)), sources: sources.map((source) => source.source), reason: sources.length ? null : "no available Tenacity Blessing gain source (Blessing model)" };
    mechanics = collectMechanics();
    if (!activeNames.has("Scorch") && mechanics.curses.gearScorch && requestedConditions.scorch !== false) conditions.scorch = true;
  }
  // A Mobility press that moves you breaks standing still (src/standing-still-break.js; user statement 2026-12-05): the second pass reads the
  // measuring pass's presses and use shares (hitRateFacts.standStill, set only in the standing-still alternative with such a press).
  const standStillBreakState = conditions.moving === false && hitRateFacts?.standStill ? standStillBreak({ presses: breakingPresses(hitRateFacts.pressInputs?.skills || [], setups, { isMobility: (setup) => skillTagsWithSupportChanges(setup.tags || [], setup).has("Mobility") }), handShare: hitRateFacts.standStill.handShare, handBySetup: hitRateFacts.standStill.handBySetup }) : null;
  const lineConditionState = buildLineConditionState({ state, requestedConditions, conditions, lowResources, aura, block, mechanics, curseLimit, modifierTexts, equipment, activeNames, setups, resolvedMain, skillHitSources, talentSlate, pact, heroMemories, earlyBlessings, damageSources, countLevelOf: copies.countLevel, debuffHitRates, yougaMainKey, yougaBlockedTangles, talentPanels: levelSources.talents, resistances, tangles, remainingEnergy: allocation.remaining, nonExclusiveSupports, dealtBySetup, lineIntake, statPool: statOracle, statReader: statPool, speedOracle, holderSetups, mobilityPresses, soldierArenaAuraEffectPercent: auraOptions.globalAuraEffectPercent, standStillBreak: standStillBreakState });
  // Oracle (§3.2, §3.15): the beam channel's build-line Max Channeled Stacks (src/build-mechanics.js channel: the plain and ring-slot lines;
  // the main skill's support stacks are its own) and the Curse Effect (mod 3 on the Curse tag 5100301) against the record view.
  if (statOracle) {
    if (activeNames.has("Scorching Beam") && mechanics.channel) { const lineSources = new Set(modifierTexts.map((line) => line.source)); statOracle.observe("maxChanneledStacks", "beamChannel", mechanics.channel.lineMaxStacks, { list: modifierTexts, mods: [1], playerBuffs: lineConditionState.playerBuffs, entries: (mechanics.channel.stackSources || []).filter((item) => item.kind !== "min").map((item) => ({ ...item, mod: 1, ...(lineSources.has(item.source) ? {} : { model: true }) })) }); }
    statOracle.observe("effect", "curseEffect", mechanics.curses?.effectPercent || 0, { list: modifierTexts, query: { mine: [5100301] }, mods: [3], total: "increased", playerBuffs: lineConditionState.playerBuffs, note: "a support's Curse Effect clause (Defile) multiplies in, not a line" });
  }
  // Terrain of Malice curses (src/terrain-curse.js; user decision 2026-12-07, research/vulnerability-terrain-uptime-2026-12-07.md): each one's
  // area holds the curse on the dummy D of every P = max(trigger interval, cooldown), from its first cast; the client removes the area's −1
  // layers when it ends (no linger). A curse whose area outlasts its period (u = 1) keeps the held reading. Its own value (the taken line, Scorch,
  // Entangled Pain, Deepened Curse) follows its own schedule below; the Cursed state (4000560) is the union of every curse on the dummy, held
  // whenever another source keeps one (a gear-triggered curse, a "Curse upon dealing damage" / "are cursed by" line, Dance of the Deep's Crimson
  // Tide, a board curse without Terrain), else the Terrain areas' union share. Provisional: open question terrain-curse-area-end.
  const terrainCurses = resolveTerrainCurses({ setups, activeNames, modifierTexts, amEvents: hitRateFacts?.amEvents ?? null, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null });
  const terrainPartTime = new Map(terrainCurses.filter((entry) => entry.uptimeExact < 1).map((entry) => [entry.name, entry]));
  const curseState = (() => {
    if (!lineConditionState.cursed) return { share: 0, terrainOnly: false, entries: [] };
    const names = [...new Set(lineConditionState.curseSkillNames || [])];
    const otherHeld = mechanics.curses.active.length > 0 || modifierTexts.some((line) => /Curse upon dealing damage|are cursed by/i.test(line.text)) || Boolean(danceOfTheDeep?.cursed) || !names.length || names.some((name) => !terrainPartTime.has(name));
    if (otherHeld) return { share: 1, terrainOnly: false, entries: [] };
    const entries = names.map((name) => terrainPartTime.get(name));
    return { share: terrainUnionShare(entries), terrainOnly: true, entries };
  })();
  // The curses on the dummy join its unit buff set (W8 step 2; stage "curse"): the "cursed" readers query it. A Terrain curse up part of the time
  // carries its uptime as the entry's share (the curse counters, src/line-conditions.js cursesOnEnemy).
  putCurses(lineConditionState.enemyBuffs, { names: lineConditionState.cursed ? lineConditionState.curseSkillNames : [], cursed: Boolean(lineConditionState.cursed), shares: Object.fromEntries([...terrainPartTime].map(([name, entry]) => [name, entry.uptimeExact])) });
  // The curse cast the tick engine replays (W8 step 3, src/tick-layers.js curseLayer): the first curse the slot model keeps (curseLimit), else one "Curse".
  lineConditionState.enemyBuffs?.setSeries?.("Curse", { kind: "cast", skill: curseLimit?.active?.[0] || "Curse" });
  // The Minions' Frostbite on the dummy (src/minion-frostbite.js): src/combat-states.js reads its rating, Cold Damage taken and schedules.
  if (minionFrostbite) lineConditionState.minionFrostbite = minionFrostbite;
  // A chance debuff driven by a skill's hit rate (Grudge's Paralysis): this pass measures the rates (Paralysis held meanwhile,
  // so lines gated on it read alike) and a second pass applies the uptime. Damage taken does not change any hit rate.
  // Thunder Spike: Tremble (src/crit-numbed-buff.js; 2026-10-14, provisional): Numbed Effect while its crit buff is up, at the
  // uptime the supported skill's crit hits per second give (hitRateFacts, measured by the first pass; held before).
  const critNumbedBuffs = resolveCritNumbedBuffs({ setups, activeNames, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set, hitRateFacts: hitRateFacts?.bySetup || null,
    lightningHitters: new Map(skillHitSources.map((source) => [source.setupKey, hitRateFacts?.bySetup?.get(source.setupKey)?.dealsLightning ?? sourceDealtTypes(source, dealtBySetup).includes("Lightning")])) });
  // src/combat-states.js reads plain lines only, so the buff reaches its Numbed through the state (value already × uptime).
  lineConditionState.numbedEffectBuffs = critNumbedBuffs.lines.map((line) => ({ source: line.source, text: line.text, value: Number(line.text.match(/^\+([\d.]+)%/)?.[1]) || 0 }));
  // Thunder Manipulator's Numbed Effect on Lightning crits (src/combat-states.js numbedCritBuff): the build's Lightning crit hits/s.
  lineConditionState.lightningCritHitsPerSecond = hitRateFacts?.bySetup ? [...hitRateFacts.bySetup.values()].reduce((total, facts) => total + (facts?.dealsLightning && Number.isFinite(facts.critHitsPerSecond) ? facts.critHitsPerSecond : 0), 0) : null;
  // The revived Numbed family's own stacks (src/combat-states.js revivedNumbed, chunk 2 2026-11-01): the build's Lightning hits per second.
  lineConditionState.lightningHitsPerSecond = hitRateFacts?.bySetup ? [...hitRateFacts.bySetup.values()].reduce((total, facts) => total + (facts?.dealsLightning && Number.isFinite(facts.hitsPerSecond) ? facts.hitsPerSecond : 0), 0) : null;
  // Numbed held on the dummy from the build's own sources (user decision 2026-12-07; src/numbed-stacks.js): each source's layers at its measured rate,
  // the clean-only chance rolls, the per-attacker store at the dummy's Max Life. Measured on the second pass only (the first holds the cap).
  const numbedStore = Number.isFinite(hitRateFacts?.numbedLightningDps) ? numbedStoreFacts({ modifierTexts, lightningDps: hitRateFacts.numbedLightningDps, perStack: (Number(hitRateFacts.numbedLightningPerStack) || 0) * numbedEffectRescale(hitRateFacts, lineConditionState.numbedEffectBuffs) }) : null;
  if (numbedStore && mechanics.enemyAilments.set?.holds?.("Numbed")) {
    lineConditionState.numbedStore = numbedStore;
    lineConditionState.numbedHeld = resolveNumbedHeld({ setups, activeNames, modifierTexts, set: mechanics.enemyAilments.set, bySetup: hitRateFacts.bySetup, store: numbedStore });
  }
  // Chunk 12 line keys (src/line-conditions.js): the board's Mobility uses (Elegy of Immortality), the held Blur from the first pass
  // (Chain behind the Curtain; Blur is resolved after the line effects) and the Focus skills by board tab (Imperious Verdict).
  lineConditionState.mobilityUsesPerSecond = boardMobilityUses(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null, skillUse);
  if (mobilityUsesNote(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null)) lineConditionState.mobilityUsesNote = mobilityUsesNote(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null);
  lineConditionState.blurHeld = hitRateFacts?.blurHeld || null;
  // Your own Reaps per second from the first pass (Abyssal King Soul's "if you have caused Reaping recently", key reapedRecently).
  if (Number.isFinite(hitRateFacts?.ownReapsPerSecond)) lineConditionState.ownReapsPerSecond = hitRateFacts.ownReapsPerSecond;
  // The same held Blur (buff 220) on your unit buff set (W9 step 2).
  putBlur(lineConditionState.playerBuffs, lineConditionState.blurHeld ? { ...lineConditionState.blurHeld, active: true } : null);
  const focusOnBoard = (tab) => setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.tags || []).includes("Focus") && setupBoardTab(setup) === tab).map((setup) => setup.name);
  lineConditionState.focusSkillsBySlot = { passive: focusOnBoard("auras"), active: focusOnBoard("skills") };
  // Empower and Warcry buffs (census 2026-10-26 #1 / #3 / #7; src/empower-buffs.js): resolved here for Thunderlight Bond's Numbed
  // Effect and Lucky Damage (read by the line effects below); their damage lines join the ledgers with the other Empower effects.
  const empowerBuffContext = { ...(summonCasts.length ? { summonMediumCasts: summonCasts } : {}), ...(hitRateFacts?.mobilityCooldownLines ? { mobilityCooldownLines: hitRateFacts.mobilityCooldownLines } : {}), moving: requestedConditions.moving !== false, mobilityUsesPerSecond: boardMobilityUses(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null, skillUse), ...(mobilityUsesNote(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null) ? { mobilityUsesNote: mobilityUsesNote(setups, requestedConditions, hitRateFacts.pressInputs.skills) } : {}), manaLeftPercent: lineConditionState.manaRemainingPercent ?? 100, mainChanneled: (resolvedMain?.tags || []).includes("Channeled"), focusBlessingStacks: (playerBuffSet(lineConditionState)?.staged("blessing") ? lineConditionState.playerBuffs.stacks("Focus", { stage: "blessing" }) : lineConditionState.blessingStacks?.Focus) || 0, minionCount: (playerBuffSet(lineConditionState)?.level("Minions") ?? lineConditionState.minionCount) || 0, spiritMagi: damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "minion" && source.profile?.family === "spirit-magus"), hitsPerSecond: hitRateFacts?.hitsPerSecond ?? null, ...(hitRateFacts?.demolisherEvents ? { demolisherEvents: hitRateFacts.demolisherEvents } : {}), ...(hitRateFacts?.bySetup ? { hitCooldowns: new Map([...hitRateFacts.bySetup].filter(([, entry]) => entry?.press?.cooldownSeconds > 0).map(([key, entry]) => [key, entry.press.cooldownSeconds])) } : {}), anyHit: activeNames.has("Scorching Beam") || skillHitSources.length > 0, ...(() => { const hasty = followerHastyHowl(followerSelection(state), requestedConditions); return hasty ? { followerHastyHowl: hasty } : {}; })() };
  const empowerEarly = resolveEmpowerEffects({ setups, activeNames, modifierTexts, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null, context: empowerBuffContext, warcriesOnCooldown: requestedConditions.warcriesOnCooldown !== false, itemSkillLevel });
  lineConditionState.numbedEffectBuffs.push(...empowerEarly.numbedEffectBuffs);
  // The Empower model's steady uptimes and the Warcry buffs on your unit buff set (W9 step 2; the Empower skills counted as before).
  putEmpowerBuffs(lineConditionState.playerBuffs, { skills: lineConditionState.sageInputs?.empowerSkills || [], entries: empowerEarly.entries });
  // The Defensive Skills' own buffs at their steady uptime (src/defensive-buffs.js; user rule 2026-11-15): their trigger or the press
  // rotation's interval (the first pass's classification) against their Split duration and cooldown.
  const defensiveBuffs = resolveDefensiveBuffs({ setups, activeNames, modifierTexts, pressInputs: hitRateFacts?.pressInputs?.skills || [], amEvents: hitRateFacts?.amEvents ?? null, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null });
  putDefensiveBuffs(lineConditionState.playerBuffs, defensiveBuffs);
  // The follower's Amplification: Charging Armor on you (buff 12141, a defence; src/follower-model.js followerChargingArmor): its held instances on the
  // ring's cast times, for Effective HP only (Rosa bug report check 2026-12-07, item 4). Absent when the follower carries none.
  const chargingArmor = followerChargingArmor(followerSelection(state));
  // Heart of the Storm's Storm (src/heart-of-the-storm.js; 15 T Split Shot audit G2, 2026-11-20): buff 35095 on your unit buff set at its
  // uptime and Storm Effect (the attribute pool writes its record's Projectile Speed, so Gale reads it once), and its two parts as lines:
  // the Projectile Speed (the hit's display and the legacy reader) and the distance damage at the standing distance (hits only).
  const heartOfTheStorm = resolveHeartOfTheStorm({ modifierTexts, cooldownRecoveryPercent: lineConditionState.cooldownRecoverySpeedPercent, additionalCooldownRecoveryPercent: lineConditionState.additionalCooldownRecoverySpeedPercent, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent,
    standingMeters: conditions.nearTarget !== false ? 0 : (Number.isFinite(conditions.distantMeters) ? conditions.distantMeters : DISTANT_STANDING_METERS),
    usesPerSecond: Number.isFinite(hitRateFacts?.stormSkillUsesPerSecond) ? hitRateFacts.stormSkillUsesPerSecond : null,
    boardHasStormSkill: skillHitSources.some((source) => isStormSkill(source.setup?.tags || source.profile?.tags || [])) });
  if (heartOfTheStorm?.active && heartOfTheStorm.boardHasStormSkill) {
    lineConditionState.playerBuffs?.add?.({ name: "Storm", stage: "item", kind: "item", buff: STORM_BUFF, share: heartOfTheStorm.uptime, uptime: heartOfTheStorm.uptime, effect: heartOfTheStorm.effect, level: 1, tags: [5100310, 5200064], source: heartOfTheStorm.lines[0]?.source ?? "Storm" });
    modifierTexts.push(...heartOfTheStorm.lines);
  }
  { const buffLines = empowerEarly.lines.filter((line) => line.empowerBuff || line.warcryBuff); if (buffLines.length) { modifierTexts.push(...buffLines); mechanics = collectMechanics(); } }
  // Burst of Anger's Elite-hit refreshes and the item chance triggers read the hit pass's hits per second.
  const empowerRates = empowerEarly.entries.some((entry) => entry.skill === "Burst of Anger" || entry.item?.chancePercent != null);
  // Activation Medium: Multistrike (Empower buffs and triggered skill hits) reads the build's Max Multistrike Count event rate.
  const multistrikeTriggered = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supportEffects?.clauses || []).some((clause) => clause.family === "trigger" && clause.kind === "maxMultistrike"));
  // A rate-driven effect (Grudge's Paralysis chance, Tremble's crit buff, the Max Multistrike Count trigger): this pass measures
  // the rates (the effect held meanwhile, so lines gated on it read alike) and a second pass applies the uptime. Damage taken
  // and damage buffs do not change any hit rate.
  // Consumption cores (core audit batch B3, src/consumption-procs.js): Thunderclap / Waiting Attack (Agility) and Stab In The Back
  // (Blur) settle the share of Main Skill casts that find a stack = min(1, gain rate ÷ cast rate) (Q5, user-confirmed 2026-10-18)
  // from the early Blessing model, the Blur sources and the hit pass's measured rates; Agility's held stacks drop with them (Q14).
  let blessingRepentance = null;
  {
    const hasReapingEarly = collectAllReapingSources(modifierTexts).length > 0 || cycleResistReaps(modifierTexts, resolvedMain, activeNames);
    const earlyBlurSources = [...collectBlurSources({ equipment, talents: levelSources.talents, slates: levelSources.slates, setups, prismLines, activeNames, hasReaping: hasReapingEarly, inflictsWilt: enemyBuffSet(mechanics.enemyAilments)?.holds("Wilt", { by: BY_YOU_OR_FOLLOWER }) ?? mechanics.enemyAilments.types.filter((type) => !type.byMinions).some((type) => type.name === "Wilt") }), ...followerBlurSources(followerSelection(state)),
      // Phantom Trace's Blur grant (census item #2; src/support-buff-effects.js).
      ...phantomTraceBlurSources({ setups, activeNames, damageSources, enemyAilments: enemyBuffSet(mechanics.enemyAilments)?.types("Ailment", { by: BY_YOU_OR_FOLLOWER }) ?? mechanics.enemyAilments.types.filter((type) => !type.byMinions).map((type) => type.name), ailmentShare: (name) => enemyBuffSet(mechanics.enemyAilments)?.share(name, { by: BY_YOU_OR_FOLLOWER }) ?? 1 })];
    // Each available Agility gain bound to its game record (2026-12-10, src/blessing-gain-records.js): the gain's rate is read from the record's
    // trigger, chance, interval and once flag (src/consumption-procs.js agilitySourceRate); the line found by its source and text, else the text.
    const blessingLines = modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect);
    const normText = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
    // (A gain can carry its talent's name in front: "Prophet: Legendary Medium Talent: +100% chance …".)
    const bareText = (text) => normText(text).replace(/^.*Talent: /, "");
    const withGainRecords = (entry, textOf = normText) => ({ ...entry, gainSources: (entry.gainSources || []).map((gain) => {
      if (!gain.available) return gain;
      const text = textOf(gain.text);
      const line = blessingLines.find((item) => item.source === gain.source && textOf(item.text) === text) || blessingLines.find((item) => textOf(item.text) === text) || null;
      const record = blessingGainRecord(line || text, entry.name);
      return record ? { ...gain, record } : gain;
    }) });
    const agilityEarly = earlyBlessings.entries.find((entry) => entry.name === "Agility") || null;
    const agilityWithRecords = agilityEarly ? withGainRecords(agilityEarly) : null;
    // The measured event rates a gain's record reads (`measured`: the hit pass's, null before it), with the facts known on every pass.
    const gainFacts = (measured) => ({ ...(measured || {}), ...(measured ? {} : { pending: true }), moveSpeed: lineConditionState.playerMoveSpeed?.metersPerSecond ?? null, moving: conditions.moving !== false, nearTarget: conditions.nearTarget !== false, ...(Number.isFinite(hitRateFacts?.multistrikeEventsPerSecond) ? { multistrikeEventsPerSecond: hitRateFacts.multistrikeEventsPerSecond } : {}), mobilityUsesPerSecond: boardMobilityUses(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null, skillUse), ...(mobilityUsesNote(setups, requestedConditions, hitRateFacts?.pressInputs?.skills ?? null) ? { mobilityUsesNote: mobilityUsesNote(setups, requestedConditions, hitRateFacts.pressInputs.skills) } : {}) });
    lineConditionState.consumption = resolveConsumption({ texts: modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).map((line) => String(line.text ?? "").replace(/\s+/g, " ").trim()),
      agility: agilityWithRecords, blurSources: earlyBlurSources, blurActive: requestedConditions.blur !== false && earlyBlurSources.some((source) => source.available),
      castsPerSecond: hitRateFacts?.consumption?.mainUsesPerSecond ?? lineConditionState.mainUsesPerSecond,
      // A Mobility Skill's Agility gain: used on cooldown (chunk 4): uses/s from the skill records' cooldowns; a skill with none is left out.
      // A per-metre gain reads the player's movement speed (the stat sheet's at this point: the readers before the line resolver do so), a
      // gain on a distant target the Distance group, a Max Multistrike Count gain the hit pass's event rate.
      facts: gainFacts(hitRateFacts?.consumption),
      // Node 623 on a Regain row (W10 step 4a, src/consumption-procs.js regainAgilitySpend): the Regains that spend an Agility stack.
      regainSpends: regainBlessingSpends(modifierTexts) });
    if (lineConditionState.consumption.agilityHeld && lineConditionState.blessingStacks) lineConditionState.blessingStacks.Agility = Math.min(lineConditionState.blessingStacks.Agility ?? 0, lineConditionState.consumption.agilityHeld.stacks);
    // Stab In The Back's cycle on this pass (src/stab-blur-cycle.js): the held Blur the line resolver reads (Blur Rating lines, "while Blur is active")
    // takes this pass's held share, not the measuring pass's (whose Main Skill cast rate was the early estimate).
    const blurCycleNow = lineConditionState.consumption.blur?.cycle;
    if (blurCycleNow && lineConditionState.blurHeld) {
      const old = lineConditionState.blurHeld, oldShare = old.ratingShare ?? old.heldShare ?? 1;
      lineConditionState.blurHeld = { ...old, rating: (oldShare > 0 ? old.rating / oldShare : old.rating) * blurCycleNow.ratingShare, heldShare: blurCycleNow.heldShare, ratingShare: blurCycleNow.ratingShare };
      putBlur(lineConditionState.playerBuffs, { ...lineConditionState.blurHeld, active: true });
    }
    // Banquet (End Night Banquet) while it is up: your Armor fixed at 0 (the combat Armor's readers are linear, so at its share of the time) and both Regain
    // Intervals x0.7 (a Regain rate averaged over the two intervals); its penetration is a derived line (src/combat-states.js).
    const banquetUp = lineConditionState.consumption.banquet?.active ? lineConditionState.consumption.banquet.uptime : 0;
    if (banquetUp > 0) {
      lineConditionState.banquetArmorFactor = 1 - banquetUp;
      const armor = banquetArmor(lineConditionState.combatArmor, lineConditionState);
      if (armor) { lineConditionState.combatArmor = armor; if (lineConditionState.stats) lineConditionState.stats.armor = armor.value; putArmorBuffs(lineConditionState.playerBuffs, armor); }
      const factor = 1 / (1 - banquetUp + banquetUp / (1 + BANQUET.regainInterval / 100));
      for (const stats of [lineConditionState.regainInputs?.stats, lineConditionState.regainInputs?.balanceStats]) if (stats) for (const key of ["lifeRegainInterval", "energyShieldRegainInterval"]) stats[key] = { ...(stats[key] || {}), additional: (stats[key]?.additional ?? 1) * factor };
    }
    // The same held average on your unit buff set (W9 step 2).
    if (lineConditionState.consumption.agilityHeld && lineConditionState.blessingStacks) lineConditionState.playerBuffs?.setStacks("Agility", lineConditionState.blessingStacks.Agility, { stage: "blessing" });
    const lineTexts = blessingLines.map((line) => normText(line.text));
    if (lineTexts.some((text) => REPENTANCE_PATTERNS.gain.test(text))) {
      const entries = earlyBlessings.entries.map((entry) => withGainRecords(entry, bareText));
      const measured = hitRateFacts?.blessingGains ?? null;
      blessingRepentance = { needs: new Set(entries.flatMap((entry) => agilityRecordNeeds(entry))) };
      lineConditionState.repentance = resolveRepentance({ texts: lineTexts, gains: blessingGainEvents(entries, gainFacts(measured)), firstSeconds: measured?.firstDamageSeconds ?? null });
    }
  }
  // Repentance (src/repentance.js): a stack on every gain of any Blessing, so its held stacks read each gain's event rate from its record, as the
  // consumption cores read Agility's, for all three Blessings. Absent on a build without the line.
  const repentanceNeeds = blessingRepentance?.needs ?? null;
  // (a core with no source or no Main Skill reads no rate: no measuring pass for it)
  const consumptionCores = [lineConditionState.consumption.agility, lineConditionState.consumption.blur, lineConditionState.consumption.waitingAttack, lineConditionState.consumption.regainSpend, lineConditionState.consumption.banquet].some((item) => item && item.active !== false);
  // Rate-driven enemy debuffs (core audit batch B4, src/combat-states.js): Juggernaut's stacks follow the player's crit hits per
  // second and Open Wounds' value the Trauma stacks on the dummy; this pass measures both (held at their caps meanwhile).
  // Legendary audit batch 3: Laceration from Trauma (Ralph's Dreadcrest) and damage taken per Wilt stack (Chaos Abyss) read the same pass.
  const rateDebuffCores = modifierTexts.some((line) => line.origin !== "derived" && /a Fire Skill is cast, gains Ash for|Attack Speed for [\d.]+ ?s when Shadows hit enemies|Gains 1 stack of Laceration when inflicting Trauma|additional damage taken \(multiplies\) for enemies for each stack of Wilt they have|for enemies on Critical Strike for [\d.]+ ?s\. Stacks up to \d+ times$|additional Hit Physical Damage taken for every stack of Trauma the enemy has|^When triggering a Critical Strike, gains the following buff|Erosion Damage per stack of Wilt inflicted, stacking up to \d+ times/i.test(String(line.text ?? "")));
  lineConditionState.critHitsPerSecond = hitRateFacts?.critHitsPerSecond ?? null;
  // Your own Melee uses per second (rate.usesBySource.manual of the Melee-tagged hits): Fortitude gains (trigger 1000074; wiring fix W6b).
  lineConditionState.meleeManualUsesPerSecond = Number.isFinite(hitRateFacts?.meleeManualUsesPerSecond) ? hitRateFacts.meleeManualUsesPerSecond : null;
  // Uses by source (wiring audit W2 gap 5, 2026-11-03): the hit pass's tags of the skills you use yourself (1000074 "if you have used a
  // <tag> Skill recently") and the Main Skill's triggered uses (1000060 Feline Stimulant); null before the pass (the readers hold as before).
  lineConditionState.playerUseTags = Array.isArray(hitRateFacts?.playerUseTags) ? new Set(hitRateFacts.playerUseTags) : null;
  lineConditionState.mainTriggeredUsesPerSecond = Number.isFinite(hitRateFacts?.mainTriggeredUsesPerSecond) ? hitRateFacts.mainTriggeredUsesPerSecond : null;
  lineConditionState.mainTriggeredFirstSeconds = Number.isFinite(hitRateFacts?.mainTriggeredFirstSeconds) ? hitRateFacts.mainTriggeredFirstSeconds : null;
  // Before the pass (the measuring pass itself), whether anything can trigger the Main Skill at all, from the build's structure: a trigger
  // clause on its supports (an Activation Medium; not a mere event source, an auto-use or a detail), a Main Skill retrigger line, a
  // trigger-main source (Vendetta) or a Clockwork Core. Feline Stimulant (1000060) reads it there, so a build whose Main Skill is never
  // triggered does not measure its rates with Attack Aggression held (badge movement probe 2026-11-15: Kitty Express on Erika read
  // Inactive while the first pass's Aggression moved the figures ×1.0016). The final pass reads the measured rate.
  if (!hitRateFacts && modifierTexts.some((line) => line.origin !== "derived" && /^Gains 1 stack of Feline Stimulant when triggering a Main Skill$/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim()))) {
    const mainSetup = setups.find((setup) => setup.setupKey === resolvedMain?.setupKey);
    lineConditionState.mainTriggerPossible = Boolean(
      (mainSetup?.supports || []).some((support) => support?.enabled !== false && /Clockwork Core/i.test(String(support.name || "")))
      || (mainSetup?.supportEffects?.clauses || []).some((clause) => clause.family === "trigger" && !["eventSource", "eventDetail", "autoUse"].includes(clause.kind))
      || modifierTexts.some((line) => line.origin !== "derived" && isMainRetriggerLine(line.text))
      // Banishment's Steep Strike trigger casts a Slash-Strike Main Skill (affix 802178624; whether its chance passes 100% the hit pass measures).
      || ((mainSetup?.tags || []).includes("Slash-Strike") && modifierTexts.some((line) => line.origin !== "derived" && isSteepStrikeTriggerLine(line.text)))
      || damageSources.some((source) => source.status === "modeled" && source.profile?.engine === "trigger-main"));
  }
  // Burning Touch (record 648060544; 15 T audit G4): the hit pass's Main Skill uses per second, your own and triggered; null before the pass.
  lineConditionState.mainCastsPerSecond = Number.isFinite(hitRateFacts?.mainCastsPerSecond) ? hitRateFacts.mainCastsPerSecond : null;
  // "+X% … for the next Main Skill (used) every P s" (src/line-conditions.js nextMainSkill; M1 of research/next-loop-action-rows-2026-12-03.md):
  // the hit pass's Main Skill cast instances that happen; null before the pass (the early estimate meanwhile).
  if (Number.isFinite(hitRateFacts?.mainInstancesPerSecond)) lineConditionState.mainInstancesPerSecond = hitRateFacts.mainInstancesPerSecond;
  const nextMainSkillRates = modifierTexts.some((line) => line.origin !== "derived" && /for the next Main Skill(?: used)?/i.test(String(line.text ?? "")));
  const mainCastRates = modifierTexts.some((line) => line.origin !== "derived" && /Spell Aggression Effect for every Main Spell Skill cast recently/i.test(String(line.text ?? "")));
  // A Blessing gained when consuming Spell Burst (record 816003904) reads the hit pass's Spell Burst activations.
  const spellBurstBlessingRates = modifierTexts.some((line) => line.origin !== "derived" && /Blessing when consuming Spell Burst/i.test(String(line.text ?? "")));
  const useSourceRates = modifierTexts.some((line) => line.origin !== "derived" && /if you have used an? (?:Fire|Cold|Lightning|Erosion|Physical|Spell|Attack|Melee|Projectile) Skill recently$|^Gains 1 stack of Feline Stimulant when triggering a Main Skill$|chance to gain a stack of Fortitude when using a Melee Skill$/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim()))
    // Willpower's stacks answer your own uses (wiring fix W6b): the hit pass measures them.
    || setups.some((setup) => setup.enabled !== false && (setup.supports || []).some((support) => support.enabled !== false && (support.name === "Willpower" || (support.effects || []).some((text) => /supported by Lv\. \d+ Willpower/i.test(String(text))))));
  // Heart of the Storm's Storm Effect layers (record 657368704, 1000074): your Attack Horizontal Projectile uses, measured by the hit pass.
  const stormRates = modifierTexts.some((line) => line.origin !== "derived" && /^For each Attack Horizontal Projectile Skill used recently, \+[\d.]+% Storm Effect/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim()));
  // Crowd control by chance (src/combat-states.js, 2026-11-03): your hits and triggered uses per second, measured by the hit pass.
  lineConditionState.ccEventRates = hitRateFacts?.ccEvents ?? null;
  // Crowd control on a skill cast (trigger 1000069 with a skill tag, src/crowd-control-recipes.js: Dazzling Bloom's Blind): each enabled
  // board skill's game stone tags and casts per second (a modeled hit's uses from the hit pass; an Empower cast on its cooldown from
  // src/empower-buffs.js; before the hit pass, not known).
  lineConditionState.ccSkillCasts = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name)).map((setup) => {
    const empower = empowerEarly.entries.find((entry) => entry.skill === setup.name && !entry.item && !entry.superseded && entry.euphoria?.periodSeconds > 0);
    const uses = hitRateFacts?.ccEvents?.usesBySkill?.[setup.name];
    return { name: setup.name, tagIds: skillGameTagsSs13[setup.name]?.tags || [], perSecond: Number.isFinite(uses) && uses > 0 ? uses : empower ? 1 / empower.euphoria.periodSeconds : hitRateFacts?.ccEvents ? 0 : null, firstSeconds: empower?.euphoria?.firstUseSeconds ?? null };
  });
  // Crowd control from support clauses (wiring audit W6a item 1, 2026-11-03; src/crowd-control-recipes.js supportRecipeCrowdControl):
  // each enabled support clause on an active setup whose stone affix applies a crowd control buff, read by its game id on that setup's
  // own events (its hits, its damage events, the Minions it summons; rates from the hit pass's per-setup facts, null before it). The
  // summoner's Command and the Terra Charges a use consumes feed the two chances the recipe table drops (Defense Form, Undertow).
  lineConditionState.supportCrowdControl = supportCrowdControlHolders({ setups: copies.groups.length ? setups.filter((setup) => !copies.restingReason(setup.setupKey)) : setups, activeNames, skillHitSources, damageSources, rates: hitRateFacts?.ccEvents?.bySetup ?? null });
  lineConditionState.frostTerraOnBoard = setups.some((setup) => setup.name === "Frost Terra" && setup.enabled !== false && activeNames.has(setup.name));
  lineConditionState.crowdControlCounters = crowdControlCounterSources({ setups, activeNames, follower: followerSelection(state) });
  const ccChanceRates = crowdControlChanceRatesNeeded(modifierTexts, lineConditionState.supportCrowdControl, lineConditionState.crowdControlCounters);
  // Gemma – Ice-Fire Fusion (B3): the Fire / Cold skills' casts per second the hit pass measured (Frostfire Rampage's 5 casts).
  lineConditionState.fireColdCastsPerSecond = hitRateFacts?.fireColdCastsPerSecond ?? null;
  const frostfireCasts = lineConditionState.heroId === "gemma-ice-fire-fusion" && modifierTexts.some((line) => line.origin === "trait" && /^Enters Frostfire Rampage after casting Fire or Cold Skills/i.test(String(line.text ?? "").trim()));
  lineConditionState.trauma = hitRateFacts?.trauma ?? null;
  lineConditionState.wilt = hitRateFacts?.wilt ?? null;
  // Condition-unread batch 3 (src/line-conditions.js doubleDamageRecently / skillHitsRecently): Double Damage hits and each skill's uses
  // per second the hit pass measured.
  lineConditionState.doubleDamageHitsPerSecond = hitRateFacts?.doubleDamageHitsPerSecond ?? null;
  lineConditionState.usesBySkill = hitRateFacts?.usesBySkill ?? null;
  // Chunk 6: "+X% additional <Type> Damage on Hit. Stacks up to N time(s). Lasts M s" (src/line-conditions.js stacksOnHit).
  lineConditionState.hitsPerSecond = hitRateFacts?.hitsPerSecond ?? null;
  const recentEventRates = modifierTexts.some((line) => line.origin !== "derived" && /when dealing Double Damage recently, up to|per recent hit with Thunder Focus$|Damage on Hit\. Stacks up to \d+ time\(s\)\. Lasts/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim()));
  lineConditionState.fireCastsPerSecond = hitRateFacts?.fireCastsPerSecond ?? null;
  lineConditionState.shadowHitsPerSecond = hitRateFacts?.shadowHitsPerSecond ?? null;
  // Genius Battlegear (census item #8; src/activation-medium-events.js): the hit pass's Spell Burst activations and stacks consumed.
  lineConditionState.spellBurstEvents = hitRateFacts?.amEvents?.spellBurst ?? null;
  // Youga – Spacetime Illusion (hero trait audit B4): the Main Skill's own cast rate, every cast per second and the character's
  // increased Cast Speed the hit pass measured (Eeeendless Mana's rate, the moon's and I'm Out of Mana's stacks, Make it Quick).
  lineConditionState.yougaSpacetime = hitRateFacts?.youga ?? null;
  // Governance's Cooldown Recovery Speed for Mobility Skills (src/youga-ultimate-one.js GOVERNANCE, record 10369301), at the stacks the measuring pass holds:
  // they come from the hits. Read only where another Mobility skill is on the board (Supreme Descent's own cooldown has no damage).
  const governanceRates = modifierTexts.some((line) => /^Gains \d+ stack\(s\) of Governance /i.test(String(line.text ?? "").trim())) && setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && !String(setup.setupKey || "").startsWith("trait:") && (setup.tags || []).includes("Mobility"));
  if (governanceRates && hitRateFacts?.governanceStacks > 0) modifierTexts.push({ text: `+${GOVERNANCE.mobilityCooldownPerStackPercent * hitRateFacts.governanceStacks}% Cooldown Recovery Speed for Mobility Skills`, source: GOVERNANCE.source, origin: "buff", multiplier: 1 });
  // The dummy's Numbed is Erika's own (Charging Tail's carrier and her other Numbed Effect lines reach it, research/hero-erika-lightning-shadow-
  // audit-2026-11-14.md): a source of hers holds it, or her Lightning hits refill it through the per-attacker store (client 0x141ef1180; at the
  // dummy's Max Life it keeps the dummy Numbed only when it adds a stack within a layer's life: src/numbed-stacks.js, 2026-12-07).
  // Her hits deal Lightning Damage after conversion (the store's input, type 5108: client 0x141f54ad0), measured by the hit pass, else her damage types.
  const erikaLightningHits = (state) => Number.isFinite(state.lightningHitsPerSecond) ? state.lightningHitsPerSecond > 0 : Boolean(state.dealtDamageTypes?.has?.("Lightning"));
  const erikaOwnNumbed = (state) => Boolean(enemyBuffSet(state)?.holds("Numbed", { by: BY_YOU }) ?? (state.ownAilments || []).includes("Numbed")) || (Boolean(enemyBuffSet(state)?.holds("Numbed") ?? (state.enemyAilments || []).includes("Numbed")) && (numbedStore ? numbedStore.sustains : erikaLightningHits(state)));
  // Erika – Lightning Shadow / Vendetta's Sting (hero trait audit B5; src/erika-traits.js): Feline Figure's Numbed state (Charging
  // Tail reads the Main Skill's crit chance the hit pass measured) and the Vendetta's Sting state (Incisive's uptime from the
  // measured Vendetta cycle; held at 1 before).
  lineConditionState.felineFigure = felineFigureState({ heroId: lineConditionState.heroId, modifierTexts, movementSpeedPercent: (lineConditionState.movementSpeedPercent || 0) + (hitRateFacts?.erika?.movementSpeedConditionalPercent || 0), otherNumbed: enemyBuffSet(lineConditionState)?.holds("Numbed") ?? (lineConditionState.enemyAilments || []).includes("Numbed"), otherNumbedOwn: erikaOwnNumbed(lineConditionState), ...(lineConditionState.numbedHeld ? { otherStacks: lineConditionState.numbedHeld.stacks } : {}), storeKeeps: numbedStore ? numbedStore.sustains : erikaLightningHits(lineConditionState), ...(numbedStore ? { storeStacks: Math.min(10, numbedStore.layersPerSecond * numbedStore.durationSeconds) } : {}), requestedConditions, mainUsesPerSecond: lineConditionState.mainUsesPerSecond, critChancePercent: hitRateFacts?.erika?.mainCritChancePercent ?? null });
  lineConditionState.erikaVendetta = vendettaStingState({ heroId: lineConditionState.heroId, modifierTexts, blessingStacks: playerBuffSet(lineConditionState)?.staged("blessing") ? lineConditionState.playerBuffs.blessingStacks() : lineConditionState.blessingStacks, requestedConditions, vendetta: hitRateFacts?.erika?.vendetta ?? null });
  lineConditionState.erikaActivationMediumBlocked = erikaActivationMediumBlocked;
  // Thea (hero trait audit B7; src/thea-traits.js): God's Boon's cadence and the Focus it consumes, the Divine Realm, the dummy deemed
  // at Low Life, Desecration. The Focus held drops to its God's Boon cycle average for the line conditions and the Blessing model.
  lineConditionState.thea = theaState({ heroId: lineConditionState.heroId, modifierTexts, requestedConditions, blessings: earlyBlessings,
    facts: { cooldownRecoverySpeedPercent: lineConditionState.cooldownRecoverySpeedPercent, additionalCooldownRecoverySpeedPercent: lineConditionState.additionalCooldownRecoverySpeedPercent, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent, realmCompared: state.combat?.conditionMode !== "manual" && typeof exclusiveChoicePins(state.combat)[INSIDE_REALM_CONDITION] !== "boolean", anyDamage: Boolean(lineConditionState.anyHit || lineConditionState.dealsDamageOverTime || damageSources.some((source) => source.status === "modeled")), dealsErosion: Boolean(lineConditionState.dealtDamageTypes?.has("Erosion") || lineConditionState.hitTypes?.has("Erosion") || (enemyBuffSet(lineConditionState)?.holds("Wilt") ?? (lineConditionState.enemyAilments || []).includes("Wilt"))), life: lineConditionState.life, enemyCrowdControl: (enemyBuffSet(lineConditionState)?.types() ?? lineConditionState.enemyAilments ?? []).filter((name) => ["Frostbite", "Freeze", "Frozen"].includes(name)) } });
  // Sage – Licorice Note (hero trait audit B8; src/sage-traits.js): the Basic Scent Bottle's Elixir joins the Elixir setups (its
  // Functional Ingredient reads the crit hits and Reaps the hit pass measured), with the Elixir Skill Effect lines Scent of Ambition
  // and Everlasting Nectar add; the Ingredients, prepared Empower / Curse and Elixir of Immortality settle in the module.
  lineConditionState.sage = sageState({ heroId: lineConditionState.heroId, hero: state.hero, modifierTexts, boardElixirs: lineConditionState.elixirSetups || [], bottleElixirLevel: (name) => setups.find((setup) => setup.name === name)?.effectiveLevel ?? (catalogSkillsByName.get(name)?.baseLevel ?? 20) + skillLevelAt(statPool, `sageElixir:${name}`, { name, role: "elixir", tags: catalogSkillsByName.get(name)?.tags || [] }, levelSources).total, requestedConditions, moving: Boolean(lineConditionState.moving), moveSpeed: lineConditionState.playerMoveSpeed,
    facts: { anyHit: Boolean(lineConditionState.anyHit), minionsCrit: Boolean(lineConditionState.minionsCrit), critHitsPerSecond: hitRateFacts ? hitRateFacts.critHitsPerSecond ?? null : null, reapsPerSecond: hitRateFacts?.sage ? hitRateFacts.sage.reapsPerSecond : null, hasReaping: collectAllReapingSources(modifierTexts).length > 0 || cycleResistReaps(modifierTexts, resolvedMain, activeNames) },
    inputs: lineConditionState.sageInputs || {} });
  if (lineConditionState.sage?.elixirSetups?.length) { lineConditionState.elixirSetups = [...lineConditionState.sage.elixirSetups, ...(lineConditionState.elixirSetups || [])]; lineConditionState.elixirSkill = true; }
  const sageRates = Boolean(lineConditionState.sage?.needsRates);
  // Carino (hero trait audit B9; src/carino-traits.js): the ammo cadence (Q-H8), Special Ammo and Magic Shot, Heat Up, Deflection, Evil
  // Ouroboros. The use-rate factor and the Heat Up cycle read the Projectile casts per second the hit pass measured (before it, the
  // rate factor is 1 and Heat Up is held at max), so a Carino build with ammo runs the measuring pass.
  lineConditionState.carino = carinoState({ heroId: lineConditionState.heroId, hero: state.hero, modifierTexts, requestedConditions, moving: lineConditionState.moving !== false, moveSpeed: lineConditionState.playerMoveSpeed, facts: hitRateFacts?.carino ?? null,
    inputs: { ...(lineConditionState.carinoInputs || {}), skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent, hasReaping: Boolean(lineConditionState.hasReaping), hitRecently: Boolean(lineConditionState.hitRecently) } });
  const carinoRates = Boolean(lineConditionState.carino?.needsRates);
  // Rehan (hero trait audit B10; src/rehan-traits.js): the Rage cycle (Q-H1), Burst, Tunnel Vision (Q-H15), the Seething Spirit and
  // Disarmed. The cycle reads the uses per second the hit pass measured (before it, Berserk is held), so a Rehan build runs the
  // measuring pass.
  // Hysteria's Rage from Life consumed (2026-11-08 build audit gap 5): the Attack Life consume copies as % of Max Life per Attack use at the
  // planner's current Life, and the skill costs paid in Life per second (src/resource-consumption.js, the same model as the readers below).
  // The current Life the "% of current Life" consumes read: the Life balance's level once settled (below), else the planner's Life state
  // (Full Life: the unsealed Max Life; Low Life: 35% of Max Life).
  const consumeCurrentLife = () => lineConditionState.lifeBalance?.settled ? lineConditionState.lifeBalance.currentLife
    : (lineConditionState.stats?.maxLife || 0) * (lineConditionState.life === "low" ? LOW_LIFE_BELOW_PERCENT : Math.max(0, Math.min(100, lineConditionState.lifeRemainingPercent ?? 100))) / 100;
  // A Fervor source the drains read (Ghost Slaughter's "… while Fervor is active", record 824274: gate 10 on Fervor 4010080), as lifeLostState reads it.
  const fervorHeldForDrains = modifierTexts.some((line) => /^(?:Have|Has|Gains) Fervor(?: when there are enemies Nearby)?$|^(?:\[[^\]]+\] ?)?Has \d+ point\(s\) of fixed Fervor Rating$/i.test(String(line.text ?? "").trim()));
  const rehanLifeConsumeAt = (currentLife) => lineConditionState.heroId && /^rehan/.test(lineConditionState.heroId) && hitRateFacts?.resource ? (() => {
    const maxLife = lineConditionState.stats?.maxLife || 0;
    if (!(maxLife > 0)) return null;
    // The skill-use copies (Blade-dancer's Fingers, record 539780864; 2026-11-11 build audit G2) fire on every use: on the Attack steps the
    // Rage model counts (yours and the Spirit's) like the Attack copies, and on your non-Attack uses as Life consumed per second.
    const skillPercent = skillUseLifeConsumeLines(modifierTexts).reduce((sum, line) => sum + line.percent, 0);
    const percent = attackLifeConsumeLines(modifierTexts).reduce((sum, line) => sum + line.percent, 0) + skillPercent;
    const nonAttackUses = (hitRateFacts.resource.skillUses || []).filter((use) => !use.attack).reduce((sum, use) => sum + use.usesPerSecond * (use.stepsPerUse || 1), 0);
    const costs = resourceConsumption({ setups, activeNames, modifierTexts, uses: { ...hitRateFacts.resource, attackUses: [], skillUses: [] }, maxLife, currentLife, fixedSupportMultiplierPercent: fixedSupportManaMultiplier.percent, hasFervor: fervorHeldForDrains });
    // Ancestral Hate's 30% reads the balance's current Life once settled (G4); before, Max Life (the module's upper bound).
    return { percentOfMaxPerAttackUse: percent * currentLife / maxLife, otherPercentPerSecond: ((costs.skills || []).reduce((sum, skill) => sum + (skill.lifePerSecond || 0), 0) + (costs.drainConsume?.lifePerSecond || 0)) / maxLife * 100 + nonAttackUses * skillPercent * currentLife / maxLife,
      ...(lineConditionState.lifeBalance?.settled ? { currentLifeShare: currentLife / maxLife } : {}) };
  })() : null;
  const settleRehan = () => { const rehanLifeConsume = rehanLifeConsumeAt(consumeCurrentLife()); lineConditionState.rehan = rehanState({ heroId: lineConditionState.heroId, modifierTexts, requestedConditions, facts: hitRateFacts?.rehan ?? null, inputs: { ...(lineConditionState.rehanInputs || {}), ...(rehanLifeConsume ? { lifeConsume: rehanLifeConsume } : {}) } }); };
  settleRehan();
  // The Life balance (2026-11-11 build audit G4; user decision "look at the regain stats"; src/life-balance.js): a build whose consumes take
  // a share of current Life settles its current Life against its Life recovery, frame by frame in the client's order, on the uses the hit
  // pass measured. Every consume, the Life lost readers and the Low Life / Full Life readers take the settled level. Switch `lifeBalance`
  // (default on; off: the Life group's Full Life / Low Life as before); a pinned Low Life (the Life group) keeps the 35% reading.
  if (requestedConditions.lifeBalance !== false && !lineConditionState.lowLifeAssumed && hitRateFacts?.resource && (lineConditionState.stats?.maxLife || 0) > 0) {
    const inputs = lineConditionState.regainInputs?.balanceStats || {};
    const maxLife = lineConditionState.stats.maxLife;
    const regain = requestedConditions.regainEvents !== false ? lifeBalanceRegainFromBuild({ modifierTexts, stats: inputs }) : null;
    // Life Regeneration (attributes 1003 flat + 1004 % of Max Life, × 1002 Life Regeneration Speed; panel "Life Restoration per second").
    const regenerationSpeed = Math.max(0, 1 + (Number(inputs.regenerationSpeedPercent) || 0) / 100) * (Number(inputs.regenerationSpeedAdditional) || 1);
    const regeneration = Math.max(0, ((Number(inputs.regenerationFlat) || 0) + maxLife * (Number(inputs.regenerationPercent) || 0) / 100) * regenerationSpeed);
    const notFullRegeneration = maxLife * notFullRegenerationPercent(modifierTexts) / 100 * regenerationSpeed;
    const hasFervor = modifierTexts.some((line) => /^(?:Have|Has|Gains) Fervor(?: when there are enemies Nearby)?$|^(?:\[[^\]]+\] ?)?Has \d+ point\(s\) of fixed Fervor Rating$/i.test(String(line.text ?? "").trim()));
    const losses = lifeLossStreams({ modifierTexts, ownAilments: lineConditionState.ownAilments || [], hasFervor });
    const tide = modifierTexts.filter((line) => line.origin !== "derived" && /^Non- ?Full Life state will be considered as Low Life$/i.test(String(line.text ?? "").replace(/\s+/g, " ").trim())).map((line) => line.source);
    // Without any Life recovery the consumes have no balance: they would run Life down toward 1 over the fight, at a pace the fight's
    // length decides. That build keeps the Life group's reading, with the reason on the Config tab.
    // Recovery buffs and Burst of Anger's own drain, each while it lasts (src/life-balance.js lifeBalanceBuffs; census item 18, 2026-12-13).
    const recoveryBuffs = lifeBalanceBuffs({ follower: followerRecoveryBuffs(followerSelection(state)), origins: resolveOrigins({ summons: lineConditionState.spiritMagusSummons || [], modifierTexts }).origins, empowers: empowerEarly.entries });
    const regainWith = requestedConditions.regainEvents !== false ? ({ regainPercent, intervalFactor }) => lifeBalanceRegainFromBuild({ modifierTexts, stats: inputs, extraRegainPercent: regainPercent, intervalFactor }) : null;
    const recovers = Boolean(regain) || regeneration > 0 || notFullRegeneration > 0 || recoveryBuffs.some((buff) => buff.regenerationPercent > 0 || (regainWith && buff.regainPercent > 0));
    if (!recovers) lineConditionState.lifeBalanceSkipped = requestedConditions.regainEvents === false ? "Regain events are off and the build has no Life Regeneration" : "the build has no Life Regain and no Life Regeneration, so its consumes would run Life down toward 1 over the fight";
    for (let round = 0; recovers && round < 4; round += 1) {
      const spiritUses = seethingSpiritUses(lineConditionState.rehan, hitRateFacts.resource);
      const consume = currentLifeConsumeStreams({ setups, activeNames, modifierTexts, uses: hitRateFacts.resource, fixedSupportMultiplierPercent: fixedSupportManaMultiplier.percent, spiritAttackUses: seethingSpiritAttackUses(lineConditionState.rehan, hitRateFacts.resource), spiritUses });
      if (!consume.streams.length) break;
      const balance = settleLifeBalance({ maxLife, unsealedPercent: lineConditionState.lifeRemainingPercent ?? 100, streams: [...consume.streams, ...losses], fixedLifePerSecond: consume.fixedLifePerSecond, regain, hitsPerSecond: Number(hitRateFacts.hitsPerSecond) || 0, regenerationPerSecond: regeneration, notFullRegenerationPerSecond: notFullRegeneration, ...(recoveryBuffs.length ? { buffs: recoveryBuffs, regainWith, regenerationSpeed } : {}) });
      if (!balance.settled) break;
      applyLifeBalance(lineConditionState, balance, { tide });
      const before = Number(spiritUses?.usesPerSecond) || 0;
      settleRehan();
      const after = Number(seethingSpiritUses(lineConditionState.rehan, hitRateFacts.resource)?.usesPerSecond) || 0;
      if (Math.abs(after - before) <= 1e-9 * Math.max(1, before)) break;
    }
  }
  const rehanRates = Boolean(lineConditionState.rehan?.needsRates);
  // Rosa (hero trait audit B11; src/rosa-traits.js): High Court Chariot's Holy Domain / Murderous Intent state and Unsullied Blade's
  // Mystic Mercury / Realm of Mercury cycle. The cycle reads the non-Channeled Attack uses per second and the Elemental hit damage the
  // hit pass measured (before it, Mystic Mercury is held and the Realm waits), so an Unsullied Blade build runs the measuring pass.
  // Mana / Life consumed (census #4, src/resource-consumption.js), before Rosa's cycle: Utmost Devotion's Mercury Pts read the Mana
  // consumed by other methods (2026-11-05 build audit gap 5). Current Mana for the "Consumes X% of current Mana when casting a Main Skill"
  // copies: the unsealed Max Mana at Full Mana, 35% of Max Mana under Low Mana (the planner's Mana state, best case).
  {
    const maxMana = lineConditionState.stats?.maxMana || 0;
    const unsullied = lineConditionState.heroId === "rosa-unsullied-blade";
    const hasRosaLine = (pattern) => modifierTexts.some((line) => line.origin === "trait" && pattern.test(cleanRosa(line.text)));
    // Label 3050610 (137394320, set only without Utmost Devotion's 694509760): Mana can only be consumed by Mystic Mercury.
    const consumeBlocked = unsullied && hasRosaLine(ROSA_PATTERNS.manaLock) && !hasRosaLine(ROSA_PATTERNS.devotionMana) ? "Rosa – Unsullied Blade: Mana can only be consumed by Mystic Mercury (no Utmost Devotion)" : null;
    lineConditionState.resourceConsumption = resourceConsumption({ setups, activeNames, modifierTexts, uses: hitRateFacts?.resource || null, maxMana, maxLife: lineConditionState.stats?.maxLife || 0,
      currentLife: consumeCurrentLife(),
      currentMana: maxMana * (lineConditionState.mana === "low" ? LOW_LIFE_BELOW_PERCENT : Math.max(0, Math.min(100, lineConditionState.manaRemainingPercent ?? 100))) / 100, consumeBlocked, fixedSupportMultiplierPercent: fixedSupportManaMultiplier.percent,
      spiritAttackUses: seethingSpiritAttackUses(lineConditionState.rehan, hitRateFacts?.resource), spiritUses: seethingSpiritUses(lineConditionState.rehan, hitRateFacts?.resource), hasFervor: fervorHeldForDrains });
  }
  lineConditionState.rosa = rosaState({ statReader: statPool, heroId: lineConditionState.heroId, modifierTexts, requestedConditions, facts: hitRateFacts?.rosa ?? null,
    inputs: { ...(lineConditionState.rosaInputs || {}), traitSlot: heroTraitSlot, shield: Boolean(lineConditionState.weapon?.shield), enemyAilments: enemyBuffSet(lineConditionState)?.types() ?? lineConditionState.enemyAilments ?? [],
      // Utmost Devotion's Mercury Pts read every Mana consumed (record 694509760: node 612 on data type 10000010): the skill costs and the
      // "Consumes X% of current Mana" copies the consumption model measured (2026-11-05 build audit gap 5).
      otherManaPerSecond: lineConditionState.resourceConsumption?.measured ? Number(lineConditionState.resourceConsumption.manaPerSecond) || 0 : 0 } });
  // Oracle (§3.2): Rosa's No Guard reads the build's Max Channeled Stacks lines with its own filter (no derived, no lineEffect lines;
  // src/rosa-traits.js plainSum and the ring-slot wording), replicated here against the record view's field 2006050.
  if (statOracle && lineConditionState.rosa?.chariot?.noGuard) { const rosaList = modifierTexts.filter((line) => line && line.origin !== "derived" && !line.lineEffect); statOracle.observe("maxChanneledStacks", "rosaNoGuard", buildMaxChanneledStacks(rosaList), { list: rosaList, mods: [1], total: "sum", playerBuffs: lineConditionState.playerBuffs }); }
  const rosaRates = Boolean(lineConditionState.rosa?.needsRates);
  // Combat Block Chance for the block readers (wiring fix W6b, 2026-11-03; research/wiring-audit-producers-2026-11-03.md item 8): the panel
  // block + Aegis of Fire's own buff while it is up (records 468337 / 965147 and the "… while Aegis of Fire is active" lines; best case,
  // src/aegis-of-fire.js) + Rosa's "For every N Murderous Intent …, +X% Attack and Spell Block Chance" (record 5623221: attr 4800 / 4801
  // from GetFemaleKnightEnergy ÷ p0 × p2, linear) at the Holy Domain's held Murderous Intent. The Effective HP view keeps its own reading.
  {
    const aegis = aegisOfFireState({ modifierTexts, activation: { setups, activeNames }, state });
    const rosaBlock = Number(lineConditionState.rosa?.chariot?.moonBlockChance) || 0;
    if (lineConditionState.rosa?.chariot) lineConditionState.rosa.chariot.blockReaderLive = Boolean(lineConditionState.blockReaderLive);
    // The held "+X% Attack Block Chance when holding a Shield" bodies (record 101010561: attr 4800 behind the Shield tag; F1, 2026-11-22).
    const heldBlock = lineConditionState.staticHeldBlock || { attack: 0, spell: 0 };
    // Slice 2.11 (src/block-model.js combatBlockAt): Aegis of Fire's sources, Rosa's block and the static held bodies as stat pool layers; the
    // reduction (join, add, cap at Max Block Chance) is the one this site always ran.
    const { combatBlock, attack, spell, attackRaw, spellRaw } = combatBlockAt(statPool, block, aegis, { rosaPercent: rosaBlock, held: lineConditionState.staticHeldBlock || null });
    // Oracle (§3.10): the block walk's own list (planner.block.sources) and the combat block (it, Aegis of Fire's buff, Rosa's Murderous
    // Intent, the static held bodies) against the record view's 4800 / 4801 writes with your held buffs.
    if (statOracle) for (const [stat, kind, total, extraValue, rosa, held] of [["attackBlockChance", "attackChance", attack, (combatBlock.attackChance || 0) - (block.attackChance || 0), rosaBlock, heldBlock.attack || 0], ["spellBlockChance", "spellChance", spell, (combatBlock.spellChance || 0) - (block.spellChance || 0), rosaBlock, heldBlock.spell || 0]]) {
      const listed = (block.sources || []).filter((item) => (item.stat === kind || item.stat === "bothChance") && Number.isFinite(Number(item.value))).map((item) => ({ source: item.source, text: item.text, value: item.value, mod: 1, ...(item.held ? { model: true } : {}) }));
      statOracle.observe(stat, "planner.block", block[kind] || 0, { list: modifierTexts, mods: [1, 3], entries: listed, playerBuffs: lineConditionState.playerBuffs });
      statOracle.observe(stat, "combatBlock", total, { list: modifierTexts, mods: [1, 3], playerBuffs: lineConditionState.playerBuffs, entries: [...listed,
        ...(extraValue ? [{ source: "Aegis of Fire", text: "Aegis of Fire's block (src/aegis-of-fire.js)", value: extraValue, mod: 1, buff: "Aegis of Fire" }] : []),
        ...(rosa ? [{ source: "Rosa: Murderous Intent", text: "Murderous Intent's Attack and Spell Block (record 5623221)", value: rosa, mod: 1, model: true }] : []),
        ...(held ? [{ source: "Static held block", text: "the static held Block Chance bodies", value: held, mod: 1, model: true }] : [])] });
    }
    if (attack !== lineConditionState.blockChance.attack || spell !== lineConditionState.blockChance.spell) {
      lineConditionState.blockChance = { attack, spell, combat: { aegis: Boolean(aegis.active), rosaPercent: rosaBlock, panel: { attack: block.attackChance || 0, spell: block.spellChance || 0 } } };
      putBlock(lineConditionState.playerBuffs, { attack, spell, aegis: Boolean(aegis.active), rosaPercent: rosaBlock });
    }
    // The uncapped combat chances (Wield My Sword, 2026-12-02): the per-Block-Chance readers read them (src/line-conditions.js rawBlock).
    lineConditionState.blockChance = { ...lineConditionState.blockChance, raw: { attack: attackRaw ?? attack, spell: spellRaw ?? spell } };
  }
  // Bing – Blast Nova's Firepower Coverage (Q-H15): the badge and the switch read it (src/hero-trait-modules.js "bombs").
  lineConditionState.firepowerCoverage = firepowerCoverage;
  // Bing (hero trait audit B12; src/bing-traits.js): Blast Nova's bombs on the Main Skill (Q-H14) and Creative Genius's Whimsy /
  // Ingenuity engine. The bombs read the Main Skill's crit chance and Attack Speed bonus, Creative Genius the Main Skill's casts and
  // Spell Burst activations the hit pass measured (before it, the Overload waits), so a Bing build runs the measuring pass.
  {
    const bingTags = (setup) => new Set(setup?.tags || []);
    lineConditionState.bing = bingState({ heroId: lineConditionState.heroId, modifierTexts, requestedConditions, facts: hitRateFacts?.bing ?? null,
      inputs: { main: resolvedMain ? { name: resolvedMain.name, setupKey: resolvedMain.setupKey, tags: [...bingTags(resolvedMain)], channeled: /channel/.test(inferDamageProfile(resolvedMain)?.useModel?.kind || "") } : null,
        moving: Boolean(lineConditionState.moving) || conditions.standStillBroken === true, buildMaxSpellBurst, mainTriggered: bingMainTriggered, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent,
        // Recipe 117038480's trigger: tags Spell without Burst of Anger's 6101426, or 5200090 (attr tag "Moon Strike": Split 607995).
        dealsSpell: damageSources.some((source) => { if (source.status !== "modeled") return false; const setup = setups.find((item) => item.setupKey === source.setupKey); return setup?.name === "Moon Strike" || (setup?.name !== "Burst of Anger" && bingTags(setup).has("Spell")); }),
        // GetBuffCfgIdCountByTag([5100311]) + ([5100304]) (53529464): the board skills whose buff record carries the Empower or Defensive tag (W9 step 4).
        empowerDefensive: setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (bingTags(setup).has("Empower") || bingTags(setup).has("Defensive")) && empowerOrDefensiveTaggedName(setup.name) && !DEFENSIVE_BUFF_SPLITS[setup.name]?.holder).map((setup) => setup.name), // (Prayer's buff is your Minions')
        // Each one's share of the time held (census C5, 2026-11-15): an Empower Skill at its buff's steady uptime (src/empower-buffs.js,
        // through the unit buff set), a Defensive Skill at its own buff's uptime (src/defensive-buffs.js, stage "defensive").
        empowerDefensiveShares: empowerTagShares(lineConditionState.playerBuffs, { defensive: true }),
        // The Defensive buffs an item alternates (Dual Kismet: Twin Cities, "Every 4s, alternate between gaining Lv. 12 Delayed Pain and Frost
        // Shield for 5s"; buffs 10430 / 10140 carry tag 5100304): src/bing-traits.js heldDefensiveBuffs (10 T claim audit H1, provisional).
        heldDefensiveBuffs: heldDefensiveBuffs(modifierTexts) } });
    if (lineConditionState.bing) lineConditionState.bing.facts = hitRateFacts?.bing ?? null;
  }
  const bingRates = Boolean(lineConditionState.bing?.needsRates);
  // Selena leftovers (hero trait audit B13; src/selena-leftover-traits.js, provisional): Lonely Ensemble's Crimson Shades on the Main
  // Terra's hits (switch crimsonShadeHits) and Red Shoes of Cruelty's damage taken from the Movement Speed bonus; the hero modules
  // (src/hero-trait-modules.js "crimsonShade" / "redShoes") carry the badges and the derived damage-taken line.
  lineConditionState.crimsonShade = crimsonShadeState({ heroId: lineConditionState.heroId, modifierTexts, maxSpellBurst: buildMaxSpellBurst, mainIsTerra: danceOfTheDeep.mainIsTerra, requestedConditions });
  lineConditionState.redShoes = redShoesState({ heroId: lineConditionState.heroId, modifierTexts, mainIsTerra: danceOfTheDeep.mainIsTerra, movementSpeedPercent: lineConditionState.movementSpeedPercent,
    activationMediumTerra, amIntervalSeconds: activationMediumTerra.active ? activationMediumTerraInterval(danceOfTheDeep.charges) : 0 });
  const theaFocus = lineConditionState.thea?.wisdom?.cycle ? lineConditionState.thea.wisdom.cycle.averageFocus : null;
  if (theaFocus !== null && lineConditionState.blessingStacks) { lineConditionState.blessingStacks.Focus = Math.min(lineConditionState.blessingStacks.Focus ?? 0, theaFocus); lineConditionState.playerBuffs?.setStacks("Focus", lineConditionState.blessingStacks.Focus, { stage: "blessing" }); }
  // Lightning Shadow: the hit pass measures her Lightning hits (the store that keeps Feline Figure's Numbed, src/erika-traits.js storeKept).
  const erikaRates = Boolean(lineConditionState.felineFigure?.tail || lineConditionState.felineFigure?.active || lineConditionState.erikaVendetta?.granted);
  const yougaIllusionRates = lineConditionState.heroId === "youga-spacetime-illusion" && modifierTexts.some((line) => line.origin === "trait" && /^The Spacetime Illusion uses your Main Skill once every/i.test(String(line.text ?? "").trim()));
  // Mana / Life consumed recently (census #4, src/resource-consumption.js): a line or an active setup's support reads it, so the hit
  // pass measures the player-cast uses; before that (and without such a line) the model is unmeasured and its lines stay off.
  // Hysteria's "Generate N Rage for every X% Max Life consumed" (record 698202) reads the consumption too (2026-11-08 build audit gap 5).
  const resourceRates = modifierTexts.some((line) => RESOURCE_CONSUMED_LINE.test(String(line.text ?? "")) || /Rage for every [\d.]+% Max Life consumed/i.test(String(line.text ?? ""))) || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support.enabled !== false && (support.effects || []).some((text) => RESOURCE_CONSUMED_LINE.test(String(text)))));
  lineConditionState.evadeChance = evadeChance(lineConditionState.stats?.evasion || 0, EHP_DEFAULTS.enemyLevel);
  // Census item #2 (src/support-effects.js, src/support-buff-effects.js): Electric Overload's crit-buff uptime and Psychic Surge's share
  // of Spell Burst activations read the hit pass's rates.
  const censusSupportRates = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support.enabled !== false && (["Electric Overload", "Psychic Surge", "Modularization: Calibrate"].includes(support.name) || BATCH4_RATE_SUPPORTS.has(support.name) || BATCH5_RATE_SUPPORTS.has(support.name) || CHUNK8_RATE_SUPPORTS.has(support.name))));
  // Census items #8 / #12 (src/activation-medium-events.js): Activation Medium event triggers / sources and Genius Battlegear read the
  // hit pass's event rates.
  const amEventRates = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support.enabled !== false && /^Activation Medium: (?:Spell Burst|Demolisher|Resonance|Track|Instruction)$/.test(support.name || "")))
    || modifierTexts.some((line) => GENIUS_BATTLEGEAR_LINE.test(String(line.text ?? "").replace(/\s+/g, " ").replace(/\s+%/g, "%").trim()));
  // A skill an Activation Medium: Demolisher casts on each Demolisher Charge gained (src/demolisher-events.js; Thea Groundshaker audit F6, 2026-12-13): the
  // hit pass hands the second pass each Demolisher skill's charge (its uses, its restoration), and the buffs read their casts off one walk of them.
  const demolisherEventListener = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && demolisherMediumClause(setup.supportEffects?.clauses));
  // Spell Burst Charge gained on your uses ("+X% chance to immediately gain N stack(s) of Spell Burst Charge when using a skill", record 32278;
  // src/spell-burst-refill.js, 15 T Chain Lightning audit G1): the hit pass measures the uses of yours that raise 1000074 and the refilled hits.
  const spellBurstRefillRates = modifierTexts.some((line) => SPELL_BURST_USE_GAIN.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim()));
  // Demolisher Charges gained on your uses of a tagged skill ("Gains Demolisher Charge when using Sentry Skills. Interval: 0.25s", record 168890;
  // src/demolisher-charge-gains.js, 10 T Hammer of Ash audit G2): the hit pass measures those uses, and the Demolisher hits read the gains.
  const demolisherGainLines = demolisherUseGainLines(modifierTexts);
  const demolisherGainRates = demolisherGainLines.length > 0;
  // Machine's Joy (Moto – Order Calling): stacks from your own hits (src/moto-iris-traits.js joyAverageFactor).
  const motoRates = lineConditionState.heroId === "moto-order-calling" && modifierTexts.some((line) => line?.origin !== "derived" && /additional Overload Effect on hit/i.test(String(line?.text ?? "")));
  // The follower's Numbed alone holds 1 stack (src/combat-states.js followerNumbedOnly): it reads your Lightning hits per second.
  const revivedNumbedRates = modifierTexts.some((line) => line?.origin !== "derived" && /Lightning Damage is dealt, inflicts \d+ stack\(s\) of Numbed|^The Follower inflicts Numbed on the dummy$/i.test(String(line?.text ?? "")));
  const firstPassFacts = modifierTexts.some((line) => isDerivedLevelLine(line.text) || /Affliction Effect for every 1 Blur Rating$|Movement Speed for every point of Blur Rating$|Damage to Attacks and Spells while Blur is active$|^[+-][\d.]+% Crowd Control Effects? and \+[\d.]+% additional Ailment Damage while Blur is active$|^[+-]?[\d.]+% Movement Speed while Blur is active$|^(?:When Dexterity is greater than Strength, )?[+-]?[\d.]+ Evasion while Blur is active\.?$|^While Blur is active, [+-]?[\d.]+% Defense$|^\+\d+ Jump\(s\) when Blur is active$/i.test(String(line.text ?? "").trim()));
  // (Daze's Crowd Control Effect, src/combat-states.js crowdControlEffectBlur, reads the held Blur too: 2026-11-15.)
  // The hit pass also measures the damage types each modeled hit really deals (`dealtTypes`, read on the second pass by every
  // "deals <Type> Damage" reader: 2026-11-05), so any build with a modeled skill hit runs it.
  const dealtTypeRates = skillHitSources.length > 0;
  // Other active skills pressed on the dummy (src/press-schedule.js): the second pass reads their classification (hitRateFacts.pressInputs).
  // A Hold or a Main Skill set to Never (Config tab, Skill use) needs the press classification with the press switch off too.
  const pressRates = (requestedConditions[PRESS_SWITCH] !== false && setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && setup.setupKey !== resolvedMain?.setupKey && setup.role !== "support" && setupBoardTab(setup) === "skills")) || Boolean(skillUse.hold || skillUse.mainNever);
  // Thornfield: Sacrifice (record 778012032 row 3): a stack chance on each Reap of yours, so its held stacks read the Reaps per second the
  // measuring pass found (src/support-conditional-batch4.js sacrificeStacks; 8 T Thornfield audit G2, 2026-11-13).
  // "+X% Movement Speed if you have caused Reaping recently" (Abyssal King Soul, record 118504, key reapedRecently): your Reaps per second.
  const reapRecentRates = modifierTexts.some((line) => /Movement Speed if you have caused Reaping recently$/i.test(String(line.text ?? "").trim()));
  // Blur lost while held (user decision 2026-12-07; src/blur-effects.js): a node 302 remover of Blur (Valerie's refresh, Stab In The Back) with a
  // 1000120 Blur holder (Stealth Stab's after-end damage) reads your Blur gain attempts per second (your own Reaps, the Wilt stacks) and your
  // first Reap from the measuring pass.
  const blurLossLines = blurLossRemoverLines(modifierTexts);
  const blurLossRates = (blurLossLines.refreshGateSeconds != null || blurLossLines.stab) && modifierTexts.some((line) => /after Blur ends$|Stealth Stab/i.test(String(line.text ?? "").trim()));
  const sacrificeRates = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support?.enabled !== false && support?.name === "Thornfield: Sacrifice (Magnificent)"));
  // Scorching Beam: Shockwave (src/build-mechanics.js) reads the measuring pass's beam casts per second.
  // Ground areas' debuffs on the dummy (src/area-debuffs.js): their recast and first cast, measured by the hit pass.
  const areaDebuffRates = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support?.enabled !== false && ["Nether Grasp: Extermination (Noble)", "Frost Terra: Winter's Bite (Noble)"].includes(support?.name)));
  const barrierBuffRates = modifierTexts.some((line) => /\bThrill Barrier\b/i.test(String(line.text ?? "")));
  const shockwaveRates = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.supports || []).some((support) => support?.enabled !== false && support?.name === "Scorching Beam: Shockwave (Magnificent)"));
  const probeDebuffHitRates = !debuffHitRates && (shockwaveRates || areaDebuffRates || barrierBuffRates || sacrificeRates || reapRecentRates || blurLossRates || pressRates || dealtTypeRates || firstPassFacts || revivedNumbedRates ||motoRates || amEventRates || empowerRates || censusSupportRates || lineConditionState.chanceParalysis.length > 0 || critNumbedBuffs.entries.length > 0 || multistrikeTriggered || consumptionCores || Boolean(repentanceNeeds) || governanceRates || rateDebuffCores || frostfireCasts || yougaIllusionRates || erikaRates || sageRates || carinoRates || rehanRates || rosaRates || bingRates || resourceRates || recentEventRates || ccChanceRates || minionAilmentRates || minionFrostbiteRates || minionNumbedRates || useSourceRates || stormRates || spellBurstBlessingRates || mainCastRates || nextMainSkillRates || spellBurstRefillRates || demolisherGainRates || Boolean(trueFlameSetup));
  if (probeDebuffHitRates) skipVariation = true;
  // Census batch 6 (src/minion-sentry-batch6.js): Maniacal Army's Command gain (buff 10960, "+15 Command per second" while its Synthetic
  // Troop Minions deal damage) as a derived Command source line, before the first Command read (src/minion-cores.js commandState).
  modifierTexts.push(...maniacalArmyCommandLines({ setups, activeNames, troopSummon: (setup) => !copies.restingReason(setup.setupKey) && COMMAND_FAMILIES.includes(MINION_PROFILES[inferDamageProfile(setup)?.minionKey]?.family) }));
  // Moto / Iris (hero trait audit B6; src/moto-iris-traits.js): the loadout's trait state, before the line effects (its module
  // entries and best-case switches) and the Minions (their trait inputs); the badges settle after the Minion pass.
  lineConditionState.motoIris = motoIrisState({ heroId: lineConditionState.heroId, modifierTexts, requestedConditions, command: commandAt(statPool, "lineState", { list: [...modifierTexts, ...commandSupportLines(setups, activeNames)], reduce: (lines) => commandState(lines, { full: requestedConditions.fullCommand !== false, minionsCrit: Boolean(lineConditionState.minionsCrit) }) }),
    stats: { maxLife: lineConditionState.stats?.maxLife, maxEnergyShield: lineConditionState.stats?.maxEnergyShield, armor: lineConditionState.worldWithinInputs?.armor }, castSpeedPercent: lineConditionState.castSpeedStatPercent,
    minions: damageSources.filter((source) => source.status === "modeled" && source.profile?.engine === "minion").map((source) => ({ key: source.profile.minionKey, family: source.profile.family, minion: source.profile.minion })),
    summonCasts, traitSupports: state.hero?.heroTraitSupports || {}, traitSlot: heroTraitSlot, playerHitsPerSecond: hitRateFacts?.hitsPerSecond ?? 0,
    facts: { cooldownRecoverySpeedPercent: lineConditionState.cooldownRecoverySpeedPercent, additionalCooldownRecoverySpeedPercent: lineConditionState.additionalCooldownRecoverySpeedPercent, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent } });
  // Focused Slash / Focused Shot: "Gains Fervor when this skill hits" makes an enabled copy a Fervor source for every Fervor reader (chunk 7).
  for (const setup of setups) if (activeNames.has(setup.name) && /^Focused (?:Slash|Shot)$/.test(setup.name)) modifierTexts.push({ text: "Gains Fervor", source: `${setup.name}: Gains Fervor when this skill hits`, origin: "skill", multiplier: 1 });
  modifierTexts.push(...chunk8BuildLines({ setups, activeNames }));
  // Defense Form's Weaken chance reads the summoner's Command (src/crowd-control-recipes.js DROPPED_LOCALS), after the Command source lines.
  // Oracle (§3.7): the Command read here (Moto's and the Command crowd-control rows read the same list at this point).
  if (statOracle) { const list = [...modifierTexts, ...commandSupportLines(setups, activeNames)]; observeCommand(statOracle, "lineState", list, commandState(list, { full: requestedConditions.fullCommand !== false, minionsCrit: Boolean(lineConditionState.minionsCrit) })); }
  if (lineConditionState.supportCrowdControl.some((holder) => holder.reading.rows.some((row) => row.chanceLocal?.kind === "command"))) lineConditionState.commandPoints =commandAt(statPool, "lineState.commandPoints", { list: [...modifierTexts, ...commandSupportLines(setups, activeNames)], reduce: (lines) => commandState(lines, { full: requestedConditions.fullCommand !== false, minionsCrit: Boolean(lineConditionState.minionsCrit) }) })?.points ?? null;
  // The summoner's Command (a resource) as a level on your unit buff set (W9 step 2), where the line state holds it.
  if (lineConditionState.commandPoints !== undefined) lineConditionState.playerBuffs?.setLevel("Command", lineConditionState.commandPoints);
  // The Barriers gained, for the buffs that need one (Thrill Barrier, Hardened Barrier; src/barrier-sources.js barrierGainHold).
  if (barrierBuffRates) {
    const spent = hitRateFacts?.barrierBurst || null;
    const gained = barrierGainRate({ modifierTexts, guardSources: barrierSources, moving: conditions.moving !== false, hitRecently: requestedConditions.blockedRecently !== false, usesPerSecondFor: (key) => hitRateFacts?.guardUses?.[key] ?? null, moveSpeed: lineConditionState.playerMoveSpeed });
    lineConditionState.barrierGains = { sources: (spent?.sources || gained.sources).filter((item) => item.active), refreshes: modifierTexts.some((line) => BARRIER_REFRESH_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/^\[[^\]]+\]\s*/, "").trim())), burst: spent };
  }
  const lineEffects = resolveLineEffects(modifierTexts, lineConditionState, { statPool: statOracle, statReader: statPool });
  settleFollowerRecoveryBadges(lineEffects.follower?.lines, lineConditionState.lifeBalance);
  // The hero-trait slot's badge (src/hero-trait-slot-supports.js traitSlotSupportRead): the Barrier its Guard keeps and the "while Barrier is
  // active" lines the resolver reads for damage.
  if (heroTraitSlot) Object.assign(heroTraitSlot, { barrierHeld: barrierSources.some((source) => source.available && source.setupKey === heroTraitSlot.setup.setupKey), barrierReaders: (lineEffects.lines || []).filter((line) => line.condition === "barrierActive" && line.active && line.status === "In calc").map((line) => ({ text: line.text, source: line.source })) });
  if (heroTraitSlot) settleTraitSlotEntries(lineEffects.lines, heroTraitSlot, () => traitSlotSupportRead(heroTraitSlot, { skill: heroTraitSlot.skill, emptyReason: "", barrierReaders: heroTraitSlot.barrierReaders }));
  // Stab In The Back (game record 112064: trigger 1000069 on the Main tag, gate Blur (state 4000060), node 302 removes Blur, node 624 aFL
  // 57191 bOnlyNextLoopAction / bOnceToSkill; user decision 2026-11-13, 8 T Thornfield audit G7, a user-pasted AI answer agreeing with the
  // records, provisional: open question stab-in-the-back-terra-dot): the cast's "+X% additional damage" reaches that cast's whole skill
  // instance: the Main Skill's own hits, and a Terra's damage over time for that area's life (so the Reaps settling it). Only casts that find
  // Blur take it: share = min(1, Blur gain rate ÷ Main Skill casts per second) (Q5, src/consumption-procs.js settle); Blur's own lines hold
  // blurHeldShare below. One additional line on the Main Skill's own ledger (src/line-conditions.js consumeBlurPerCast: no build-wide line).
  const stabInTheBackLines = (setupKey) => !setupKey || setupKey !== resolvedMain?.setupKey ? [] : (lineEffects.lines || []).filter((entry) => entry.condition === "consumeBlurPerCast" && entry.active && entry.ownSkillOnly).flatMap((entry) => entry.bodies.map((item) => {
    const value = Number(String(item.derivedText || "").match(/^\+?([\d.]+)% additional damage$/i)?.[1]);
    return Number.isFinite(value) && value > 0 ? { source: /Stab In The Back/.test(entry.source) ? entry.source : `${entry.source}: Stab In The Back`, text: `${item.derivedText} for each Main Skill cast that finds Blur (${Math.round((entry.factor ?? 1) * 1000) / 10}% of casts; game record 112064 node 624: the cast's own hits and damage over time; provisional)`, value, category: "Additional damage" } : null;
  })).filter(Boolean);
  // Prophecy of Punishment (Thea – Wisdom of The Gods; src/thea-traits.js): Lucky Damage (label 3000090) for the share of time Focus
  // equals Agility: a part-time Lucky window, which the luck count reads (src/lucky-damage.js luckyRollFraction; a fractional roll count
  // no longer reaches it since the count replaced the rolls).
  const theaLuckyShare = lineConditionState.thea?.wisdom?.punishment?.share || 0;
  if (theaLuckyShare > 0 && lineEffects.combat?.lucky) lineEffects.combat.lucky.partial = [...(lineEffects.combat.lucky.partial || []), { share: theaLuckyShare, source: "Prophecy of Punishment (Focus equals Agility)" }];
  // Thunderlight Bond: "Damage triggers Lucky when buffs are persistent" (uptime 1; src/empower-buffs.js).
  if (empowerEarly.lucky && lineEffects.combat?.lucky) lineEffects.combat.lucky.damageRolls = Math.max(lineEffects.combat.lucky.damageRolls || 1, 2);
  lineEffects.lines.push(...dormantEntanglementLineEntries(tangles, modifierTexts), ...tangleLineEntries(tangles, modifierTexts));
  lineEffects.state = lineConditionState;
  // Aura-added Cast Speed (src/aura-gained-effects.js; Pantheon's Elegy on Precise: Swiftness): the active Aura's added effect,
  // scaled by its Aura Effect (provisional), joins the cast-rate ledger every Cast Speed reader uses.
  // Each source pushed into the cast-rate ledger's castSpeed here is marked with its producer (src/cast-speed-producers.js; slice 3.5: the
  // ledger registers it in that layer of the pass pool under TLI_POOL_SPEED=pool / oracle; no field is added to the source).
  for (const line of auraCastSpeedLines(aura.entries)) { lineEffects.castSpeed.increasedPercent += line.value; lineEffects.castSpeed.sources.push(markCastSpeedSource(line, "auraBuff")); }
  // Periodic Burst's time-averaged Attack and Cast Speed (src/periodic-burst.js): a derived line, which the line resolver leaves
  // out, so its Cast Speed half joins the cast-rate ledger here (the weapon Attack Speed model reads the line itself).
  for (const line of periodicBurst.lines) { const value = Number(line.text.match(/^\+([\d.]+)%/)?.[1]) || 0; lineEffects.castSpeed.increasedPercent += value; lineEffects.castSpeed.sources.push(markCastSpeedSource({ source: line.source, text: line.text, value, origin: "derived" }, "heldBuff")); }
  // The Aura's other added-effect clauses without an Aura stat key (src/aura-gained-effects.js): derived plain lines scaled by its
  // Aura Effect (provisional), read by every engine like a resolved conditional body.
  lineEffects.auraGained = auraGainedEffectLines(aura.entries);
  lineEffects.derived.push(...lineEffects.auraGained);
  if (lineEffects.derived.length) { modifierTexts.push(...lineEffects.derived); mechanics = collectMechanics(); }
  // Held conditional Movement Speed (2026-11-09, user-approved; src/character-stats.js conditionalMovementSpeed): a line whose condition the
  // resolver holds ("+8% Attack Speed, Cast Speed, and Movement Speed when having Hasten", record 30030214) adds its Movement Speed body,
  // which no reader takes, and the derived conditional lines (combat states, the follower, hero modules) theirs, to the stat sheet's
  // figure for every reader from here on (the Mobility attacks' Movement Speed share, Chunk 8's conversions). The readers before the
  // line resolver (Wind Stalker, Red Shoes) keep the stat sheet's figure; Feline Figure (Wild Lightning) takes this pass's held figure on the
  // hit pass (hitRateFacts.erika.movementSpeedConditionalPercent; 2026-11-14).
  // Slice 2.12 (unification step 2; src/stat-pool.js statAt): the four producers are stat pool layers, registered here as snapshots and read back
  // in this order: "held" (the held conditional bodies, conditionalMovementSpeed's walk), "auraBuff" (an active Aura's own Movement Speed),
  // "combatBuff" (Rehan's held Movement Speed, then an Empower buff's part-time Movement Speed); the reduction (the held sum at 3 dp and the
  // additional product, then each later part added and rounded to 3 dp in turn) is the one this site always ran.
  const heldMovementSources = conditionalMovementSpeedSources(lineEffects);
  const auraMovement = [], combatMovement = [];
  // An active Aura's own Movement Speed (Swiftness / Precise: Swiftness: its buff's "+X% Movement Speed", src/data/skills/aura-scaling-ss13.js
  // movementSpeedPercent, already at its Aura Effect) is a combat stat like Precise: Steadfast's Armor (src/combat-armor.js): it joins the
  // held combat figure (indirect-stat remediation F8, 2026-11-22); the town sheet and the readers before the resolver keep the sheet's.
  for (const entry of aura.entries || []) {
    const value = Number(entry.effectiveEffects?.movementSpeedPercent);
    if (!activeNames.has(entry.name) || !Number.isFinite(value) || !value) continue;
    auraMovement.push({ source: `${entry.name} (Aura)`, text: `${value > 0 ? "+" : ""}${Math.round(value * 10000) / 10000}% Movement Speed (Aura buff, at its Aura Effect)`, value, aura: true });
  }
  // Rehan's held Movement Speed (src/rehan-traits.js combatMovementSpeed; line sweep 2026-11-24): "+X% Movement Speed while Berserk is active"
  // (record 101010237) at the Berserk share and the Movement Speed half of "for every N Rage you have" (618976384) at the Rage held, as the
  // module's Skill Area joins the Skill Area pool: increased combat Movement Speed for the readers from here on.
  for (const item of lineConditionState.rehan?.combatMovementSpeed || []) combatMovement.push({ source: item.source, text: item.text, value: item.value, hero: true });
  // An Empower buff's part-time Movement Speed (src/empower-buffs.js kind "movement": Burst of Anger's own Attack Aggression, buff 3411's
  // 200000402 [10], at the Euphoria's uptime, beside its damage and speed halves; reach census follow-up, 2026-11-25): no derived line, so it
  // joins the held combat figure here, increased Movement Speed.
  for (const entry of empowerEarly.entries || []) for (const line of entry.active && !entry.superseded ? (entry.lines || []).filter((item) => item.kind === "movement" && item.average) : []) {
    combatMovement.push({ source: `${entry.skill}: ${line.label || "Euphoria"}`, text: `${line.text} (${line.scope}, at the buff's uptime)`, value: line.average, empower: true });
  }
  const heldMovement = heldMovementAt(statPool, { held: heldMovementSources, aura: auraMovement, combat: combatMovement });
  lineConditionState.movementSpeedSheetPercent = lineConditionState.movementSpeedPercent || 0;
  lineConditionState.movementSpeedConditional = heldMovement;
  if (heldMovement.percent) lineConditionState.movementSpeedPercent = (lineConditionState.movementSpeedPercent || 0) + heldMovement.percent;
  // Haze's "+X% additional Damage per +Y% Movement Speed" (game affix 647724864: node 114 reads the increased Movement Speed at every read)
  // on the combat figure: settled again once the held conditional Movement Speed is in (src/line-effects.js resettleLineEffects).
  if (heldMovement.percent && resettleLineEffects(lineEffects, "perMovementSpeed", lineConditionState, modifierTexts)) mechanics = collectMechanics();
  // The player's movement speed from the combat Movement Speed (user decision 2026-11-10): the per-metre readers from here on (the ring's
  // movement Barrier, Hunting Tempo, Thunder Focus). Carino's Deflection and Sage's Tumbleweed Seed, read above, keep the stat sheet's speed.
  lineConditionState.playerMoveSpeed = playerMoveSpeed({ increasedPercent: lineConditionState.movementSpeedPercent || 0, additionalFactor: (lineConditionState.movementSpeedAdditionalFactor || 1) * (heldMovement.additionalFactor || 1) });
  // Oracle (§3.11): the combat Movement Speed after the line resolver (the sheet's lines and the held conditional, Aura, Rehan and Empower parts).
  if (statOracle) statOracle.observe("movementSpeed", "postResolver", lineConditionState.movementSpeedPercent, { list: modifierTexts, playerBuffs: lineConditionState.playerBuffs, stats: lineConditionState.stats, mods: [1, 3, 4], sheet: STAT_ORACLE_INPUTS.get(lineConditionState)?.statTotals ?? null, entries: heldMovement.sources.map((item) => ({ ...item, mod: item.additional ? 4 : 3, model: true, ...(item.aura ? { buff: String(item.source).replace(/ \(Aura\)$/, "") } : {}) })) });
  // Held combat resistance lines (reach census gap 2026-11-25; src/resistance-model.js addCombatResistanceSources): an Elixir Effect's
  // resistance line (Tenacity Dew's "+4% Max Elemental Resistance", buff 11410 affix 200000008, at the combat Elixir Skill Effect and uptime)
  // and every other held conditional body that is a resistance line join planner.resistances, as the held Movement Speed joins the combat
  // Movement Speed above: the derived conditional lines (a body a reader takes) and the resolver's held bodies with no reader. The readers
  // after this point take them (the level lines' resistance facts, Effective HP); the readers before the resolver (Double Rainbow's totals,
  // World Within) keep calculateResistances's figures.
  // Slice 2.13 (src/resistance-model.js combatResistancesAt): the held combat resistance sources as the stat pool's "held" layer.
  combatResistancesAt(statPool, resistances, [
    ...(lineEffects.derived || []).filter((line) => line?.lineEffect?.conditional).map((line) => ({ source: line.source, text: line.text })),
    ...(lineEffects.lines || []).filter((entry) => entry.active && !entry.ownSkillOnly && !(entry.condition === "armorAtLeast" && entry.params?.exact)).flatMap((entry) => (entry.bodies || []).filter((body) => body.derivedText && !body.readers?.length).map((body) => ({ source: `${entry.source} (${entry.text})`, text: body.derivedText })))
  ]);
  // Oracle (§3.12): the combat resistances (the walk with the held conditional sources) against the record view with your held buffs.
  if (statOracle) for (const entry of resistances.entries || []) {
    const RESISTANCE_ATTR = { Fire: 5101, Cold: 5103, Lightning: 5102, Erosion: 5401 }[entry.element];
    if (!RESISTANCE_ATTR) continue;
    statOracle.observe(`${entry.element.toLowerCase()}Resistance`, "combatSources", entry.total, { list: modifierTexts, playerBuffs: lineConditionState.playerBuffs, attrs: entry.element === "Erosion" ? [RESISTANCE_ATTR] : [RESISTANCE_ATTR, 5741], mods: [1], entries: (entry.sources || []).filter((item) => !item.maximum).map((item) => ({ source: item.source, text: item.text, value: item.value, mod: 1, ...(item.combat ? { model: true } : {}) })) });
  }
  // Held conditional Max Energy Shield (10 T claim audit G3d, 2026-11-09, user-approved best case): "+16% additional Max Energy Shield
  // while moving" (Long Night Sorcerer's Boots) holds under the Movement group's moving, no engine reads the body, so it joins the one
  // Max Energy Shield pool (src/effective-hp.js energyShieldPoolExtra) for the readers from here on (Barrier Burst's Shield).
  {
    const rebuild = ENERGY_SHIELD_POOL_REBUILD.get(lineConditionState);
    const held = heldConditionalPoolExtra(lineEffects, "maxEnergyShield", { skipKeys: STATIC_HELD_KEYS });
    if (rebuild && lineConditionState.stats && (held.flat.length || held.increased.length || held.additional.length)) {
      lineConditionState.stats.maxEnergyShield = rebuild(lineEffects);
      // "Adds <Type> Damage equal to X% of Max Energy Shield …" (record 760948544: node 114 from the final pool) reads the pool with it.
      if (resettleLineEffects(lineEffects, "percentOfPool", lineConditionState, modifierTexts)) mechanics = collectMechanics();
    }
  }
  // Held conditional Armor and Evasion (reach census follow-up, 2026-11-25): "+N Evasion while Blur is active" (records 101010221 / 427747424:
  // attr 4002 mod 1 on Blur's state 4000060) and "While Blur is active, +X% Defense" (884419904: attrs 4001 / 4002 / 1601 mod 3) at Blur's held
  // share join the combat Evasion and Armor (their Max Energy Shield part joins above), and the readers of those settle again.
  {
    const defense = lineConditionState.stats ? DEFENSE_POOL_REBUILD.get(lineConditionState)?.(lineEffects) : null;
    if (defense) {
      if (defense.evasion !== null) { lineConditionState.stats.evasion = defense.evasion; lineConditionState.evadeChance = evadeChance(defense.evasion, EHP_DEFAULTS.enemyLevel); }
      if (defense.armor) defense.armor = banquetArmor(defense.armor, lineConditionState);
      if (defense.armor) { lineConditionState.stats.armor = defense.armor.value; lineConditionState.combatArmor = defense.armor; putArmorBuffs(lineConditionState.playerBuffs, defense.armor); }
      let changed = false;
      for (const key of ["perArmor", "armorAtLeast", "perEvasion", "evadedRecently"]) changed = resettleLineEffects(lineEffects, key, lineConditionState, modifierTexts) || changed;
      if (changed) mechanics = collectMechanics();
    }
  }
  // "+X% … Resistance when Armor is no lower than N" at the final Armor (src/armor-gates.js): in combat the combat Armor, on the town panel its own.
  if (lineConditionState.combatArmor) settleArmorGates(resistances, { combat: lineConditionState.combatArmor.value, town: lineConditionState.combatArmor.townPanel });
  // The Empower / Warcry buff lines settled again once the line effects' derived lines are in (2026-10-27): a trait-derived "+X%
  // Empower Skill Effect" (Sage's Pungent Stimulant Salt) joins only now, after the early pass resolved the buff lines. Changed
  // lines replace the early ones before any damage ledger reads them (tests/hero-traits-b8.test.js).
  {
    const isBuff = (line) => line.empowerBuff || line.warcryBuff;
    const earlyLines = new Set(empowerEarly.lines.filter(isBuff));
    const settled = resolveEmpowerEffects({ setups, activeNames, modifierTexts: modifierTexts.filter((line) => !earlyLines.has(line)), enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null, context: empowerBuffContext, warcriesOnCooldown: requestedConditions.warcriesOnCooldown !== false, itemSkillLevel });
    const lateLines = settled.lines.filter(isBuff), key = (line) => `${line.source}|${line.text}`;
    if ([...earlyLines].map(key).join("\n") !== lateLines.map(key).join("\n")) {
      for (let index = modifierTexts.length - 1; index >= 0; index--) if (earlyLines.has(modifierTexts[index])) modifierTexts.splice(index, 1);
      modifierTexts.push(...lateLines);
      mechanics = collectMechanics();
    }
  }
  modifierTexts.push(...mechanics.syntheticTexts);
  // Active auras' "+X% additional Physical/Erosion Damage" (e.g. Weapon Amplification, Erosion
  // Amplification) reach Trauma / Wilt when the build inflicts them (src/aura-damage.js).
  const auraAilmentDamageTypes = new Set([["trauma", "Physical"], ["wilt", "Erosion"]].filter(([key]) => hasAilmentBase(key, modifierTexts)).map(([, type]) => type));
  for (const source of skillDotSources) auraAilmentDamageTypes.add(source.profile.damageType);
  if (permafrostTerraDots) auraAilmentDamageTypes.add("Cold"); // Ice Lances: Permafrost's Frost Terra DoT (src/permafrost-terra.js)
  for (const source of skillHitSources) for (const type of sourceDealtTypes(source, dealtBySetup)) auraAilmentDamageTypes.add(type);
  modifierTexts.push(...auraDamageModifierTexts(aura.entries, auraAilmentDamageTypes));
  // "Bonus and additional bonus to Spell Damage … also apply to Attack Damage" (Rosa – Unsullied Blade; hero trait audit B2,
  // src/spell-to-attack.js): the Spell damage lines, resolved conditional bodies and Aura lines included, copied to Attack.
  const spellToAttack = spellToAttackLines(modifierTexts);
  if (spellToAttack.copies.length) modifierTexts.push(...spellToAttack.copies);
  for (const line of spellToAttack.sources) {
    const attackSkill = lineConditionState.activeTags?.has?.("Attack");
    // The active Auras' Spell Damage writes reach the Attack hits too (label 3000114 on the scale stage; src/skill-hit-model.js spellScaleStage).
    const spellAuras = aura.entries.filter((entry) => activeNames.has(entry.name) && entry.effectiveEffects?.additionalSpellDamagePercent).map((entry) => entry.name);
    const active = Boolean(attackSkill && (spellToAttack.copies.length || spellAuras.length));
    const reached = [...spellToAttack.copies.map((copy) => copy.text), ...spellAuras.map((name) => `${name}'s additional Spell Damage`)];
    lineEffects.lines.push({ source: line.source, origin: line.origin, text: normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim(), condition: "spellToAttack", params: {}, group: null, active,
      conditionText: !attackSkill ? "no active Attack skill" : !reached.length ? "no Spell Damage line in the build" : `${reached.length} Spell Damage line${reached.length === 1 ? "" : "s"} also reach Attack skills (${reached.join(", ")}; provisional)`,
      provisional: true, factor: null, bodies: spellToAttack.copies.map((copy) => ({ body: copy.derivedFrom, derivedText: copy.text, readers: ["hit"] })), status: active ? "In calc" : "Inactive" });
  }
  // Curse skills whose Lv.20 text is "Cursed enemies +X% additional <Type> Damage taken" (e.g. Corruption:
  // Erosion) become a typed damage-taken line scaled by Curse Effect; Scorch and Entangled Pain keep their
  // dedicated models. The level-20 value is used (no level table is published for these curses).
  // Both published wordings are read (src/curse-effects.js; gear-pact batch G3): "+X% additional <Type> Damage taken by
  // Cursed enemies" (Timid: Hit, Electrocute: Lightning, Vulnerability: Physical) read nothing before 2026-10-12.
  // Timid's "Hit Damage taken" reaches every hit (skill hits; the beam hit ledger below), never a DoT or ailment.
  for (const setup of setups) {
    if (!isCurseSkill(setup) || !activeNames.has(setup.name)) continue;
    // Deepened Curse ("Enemies take X% additional damage if affected by curses inflicted by the supported skill for at least
    // N s"; src/support-effects.js family curseTaken; 2026-10-18): the curse stays on the dummy (curse uptime is continuous), so
    // the debuff holds in sustained figures; the windows start it N s after engagement (the dummy starts clean, the curse lands
    // at t = 0). It is an untyped derived "additional damage taken" line: the generic skill hits read it, and since 2026-11-12 a skill's own
    // DoT too (`allDamageTaken`; record 611820480 row 2: node 101 on the enemy, attr 5720 mod 4, no tag, so all damage; its Reaps settle the
    // DoT; research/build-20t-mind-control-audit-2026-11-12.md G6). The curse is read as staying on the dummy 2 s or more even where the
    // supported curse is cleared and re-inflicted at once (Shackles of Malice's explosion; inferred, open question deepened-curse-survival).
    // Since 2026-11-12 (user-approved) it joins the Ignite ledger's damage-taken bucket, Paralysis's (src/build-mechanics.js
    // addLateDamageTakenLine), so Ignite (the beam's and the generic one), Trauma, Wilt and a skill's own DoT read it there once, and their Reaps.
    // It read No DPS effect before 2026-10-18.
    // A Terrain of Malice curse up part of the time (src/terrain-curse.js): its area is recast every P and the curse is on the dummy D of it, so
    // Deepened Curse's N s restarts with each area and holds D − N of every P (a periodic part from the first cast + N s).
    const terrain = terrainPartTime.get(setup.name) || null;
    for (const line of setup.supportEffects?.curseTaken || []) {
      if (!(line.value > 0)) continue;
      const held = terrain ? Math.max(0, terrain.durationSeconds - line.delaySeconds) : null;
      const schedule = terrain ? terrainCurseSchedule(terrain, line.delaySeconds) : { kind: "steps", points: [[0, 0], [line.delaySeconds, 1]], sustained: 1 };
      const share = terrain ? sustainedLevel(schedule) : 1;
      const value = terrain ? Math.round(line.value * share * 1e8) / 1e8 : line.value;
      const source = `${setup.name}: ${line.support} (curse on the dummy for ${line.delaySeconds} s or more${terrain ? `: ${Math.round(held * 10000) / 10000} s of every ${terrain.periodSeconds} s with Terrain of Malice, ${Math.round(share * 10000) / 100}%` : ""})`;
      if (!(value > 0)) continue;
      const takenLine = { text: `+${value}% additional damage taken`, source, origin: "derived", multiplier: 1, allDamageTaken: true };
      modifierTexts.push(takenLine);
      addLateDamageTakenLine(mechanics, takenLine, activeNames, { intake: lineIntake });
      (lineEffects.combat.timedEffects ||= []).push({ id: `curseTaken:${setup.setupKey}:${line.support}`, label: source, source, text: line.text, target: "enemy", toggle: false, enabled: true, active: true, provisional: Boolean(terrain),
        parts: [{ type: null, reach: "all", percent: line.value, schedule }] });
    }
    // Game mode (research §17): the curse's debuff record at the setup's level; text mode: the Lv.20 reference data value.
    const effect = curseTakenEffect(setup.name, setup.effects?.length ? setup.effects : undefined, setup.effectiveLevel ?? null);
    if (!effect) continue;
    // Sage's Pungent Stimulant Salt: additional effect on the prepared cast of a skill-bar Curse, never a gear-triggered one (src/sage-traits.js).
    const preparedCurse = lineConditionState.sage?.preparedCurseFactor ?? 1;
    const full = curseTakenLine(preparedCurse === 1 ? effect : { ...effect, value: effect.value * preparedCurse }, mechanics.curses.effectPercent);
    // A Terrain of Malice curse up part of the time: the sustained figure holds its value × the uptime (one factor: exact), and a periodic part
    // the windows, the 60 s recount and the loop read on hits, DoT ticks and Reaps (the enemy's damage taken, read at each; Hit Damage taken on
    // hits only).
    // (Eight decimals: the readers parse the text, and the timed part divides by the exact uptime, so a coarser rounding would leave the windows a
    // hair off ×1 where the area is up.)
    const scaled = terrain ? Math.round(full.value * terrain.uptimeExact * 1e8) / 1e8 : null;
    const line = terrain ? { value: scaled, text: `+${scaled}% additional ${effect.type} Damage taken` } : full;
    const source = `${setup.name} curse (${effect.levelSource ? `Lv.${effect.level} value ${effect.value}%` : "Lv.20 value"} × ${1 + mechanics.curses.effectPercent / 100} Curse Effect${preparedCurse === 1 ? "" : ` × ${preparedCurse} prepared cast`}${terrain ? ` × ${Math.round(terrain.uptimeExact * 10000) / 10000} Terrain of Malice uptime` : ""})`;
    modifierTexts.push({ text: line.text, source, origin: "derived", multiplier: 1 });
    if (terrain) (lineEffects.combat.timedEffects ||= []).push({ id: `terrainCurse:${setup.setupKey}`, label: `${setup.name} (Terrain of Malice area)`, source, text: full.text, target: "enemy", toggle: false, enabled: true, active: true, provisional: true,
      parts: [{ type: effect.type === "Hit" ? null : effect.type, reach: effect.type === "Hit" ? "hit" : "all", percent: full.value, schedule: terrainCurseSchedule(terrain) }] });
    if (effect.type === "Hit" && activeNames.has("Scorching Beam")) mechanics.hit.push({ source, bucket: "additional", percent: line.value, text: line.text });
  }
  // Item-granted supports (src/gear-unique-modules.js): their tooltip lines read through the build-mechanics notes.
  for (const line of rotation?.lines || []) mechanics.recognized.set(normalizeLineText(line.text), "Granted supports in turns on the Main Skill (provisional)");
  for (const grant of itemGrantedSupports) {
    if (grant.rotating || (grant.name === "Cataclysm" && activeNames.has("Scorching Beam"))) continue;
    const note = !grant.active ? `Inactive: ${grant.reason}` : !catalogSupportsByName.has(grant.name) ? `Not modeled: ${grant.name} is not a known support` : grant.target === "tag" ? `Granted support: ${grant.name} Lv.${grant.level} on every ${grant.tag} Skill (provisional)` : grant.target === "passive" ? `Granted support: ${grant.name} Lv.${grant.level} on ${grant.rows ? `the ${grant.rows.first != null ? `first ${grant.rows.first}` : `last ${grant.rows.last}`} Passive Skill slots` : "every Passive Skill slot"} (provisional)` : `Granted support: ${grant.name} Lv.${grant.level} on the Main Skill (provisional)`;
    mechanics.recognized.set(normalizeLineText(grant.text), note);
  }
  // Per-stat Double Damage on the beam ("+1% chance to deal Double Damage per 10 Strength, up to +30%"; gear-pact batch
  // chunk 4): build-mechanics reads the flat chances; the stat-sheet total is known here. The beam's Double Damage is one
  // chance pool (manual: chances stack before the roll), so the flat and per-stat parts are recombined into one factor.
  if (activeNames.has("Scorching Beam")) {
    const beamTags = [...(setups.find((setup) => setup.name === "Scorching Beam")?.tags || []), "Channeled"];
    const all = doubleDamageForSkill(modifierTexts, { tags: beamTags, stats: lineConditionState.stats });
    const flat = doubleDamageForSkill(modifierTexts.filter((line) => !/ per \d+ (?:Strength|Dexterity|Intelligence)/i.test(line.text)), { tags: beamTags });
    if (all.factor !== flat.factor) {
      mechanics.hit.push({ source: `Double Damage per stat (${all.sources.filter((line) => / per \d+ /.test(line.text)).map((line) => line.source).join(", ")})`, bucket: "additional", percent: (all.factor / flat.factor - 1) * 100, text: `${Math.round(all.chancePercent * 100) / 100}% total Double Damage chance → ×${Math.round(all.factor * 10000) / 10000} expected (the per-stat part on top of ×${Math.round(flat.factor * 10000) / 10000})` });
      for (const line of all.sources.filter((item) => / per \d+ /.test(item.text))) mechanics.recognized.set(normalizeLineText(line.text), "Double Damage chance per stat (hits)");
    }
  }
  // Focus skills: every Focus buff (board or item-granted, either form) is read whole from its game record in build-mechanics.js
  // (src/focus-buffs.js; W6c 2026-11-03). The hand-kept loop here (the reference data level table's additional damage of Thunder / Ice / Flame
  // Focus, not scaled by Focus Buff Effect, the Precise forms unread) is gone.
  // Pact lines conditional on Full Life (Firewing "+80% Affliction effect at Full Life", "10.5 Affliction inflicted
  // per second on Full Life"): the dummy never attacks and Energy Shield absorbs stray damage, so Full Life holds
  // (assumption; condition fullLife) unless Sealed Life leaves under 95% of Max Life unsealed: Full Life is unsealed,
  // filled Life at least 95% of Max Life (user-confirmed 2026-10-12), so such a build is never at Full Life and the
  // lines are off. They join the pact totals the ledger reads; the Pacts page totals are untouched.
  const fullLifeHolds = atFullLife(lineConditionState);
  const fullLife = { active: requestedConditions.fullLife !== false && fullLifeHolds, sealedOut: !fullLifeHolds && !lineConditionState.lowLifeAssumed && !lineConditionState.lifeBalance?.settled, lifeRemainingPercent: lineConditionState.lifeRemainingPercent, afflictionEffectPercent: 0, afflictionPerSecond: 0, lines: [] };
  for (const line of modifierTexts) {
    let match = line.text.match(/^\+(\d+(?:\.\d+)?)% Affliction effect (?:at|on) Full Life\.?$/i);
    if (match) { fullLife.lines.push({ source: line.source, text: line.text, value: Number(match[1]) * (line.multiplier ?? 1), category: "Affliction effect" }); fullLife.afflictionEffectPercent += Number(match[1]) * (line.multiplier ?? 1); continue; }
    match = line.text.match(/^\+?(\d+(?:\.\d+)?) Affliction inflicted per second (?:at|on) Full Life\.?$/i);
    if (match) { fullLife.lines.push({ source: line.source, text: line.text, value: Number(match[1]) * (line.multiplier ?? 1), category: "Affliction per second" }); fullLife.afflictionPerSecond += Number(match[1]) * (line.multiplier ?? 1); }
  }
  conditions.fullLife = fullLife.active;
  const ledgerPact = fullLife.active && fullLife.lines.length ? { ...pact, totals: { ...pact.totals, afflictionEffectPercent: (pact.totals.afflictionEffectPercent || 0) + fullLife.afflictionEffectPercent, afflictionPerSecond: (pact.totals.afflictionPerSecond || 0) + fullLife.afflictionPerSecond } } : pact;
  if (state.hero.selectedTraits.level45 !== "Wave Aria" || !conditions.tideContact) conditions.waveAria = false;
  conditions.idyll = state.hero.selectedHeroId === "selena-sing-with-the-tide" && state.hero.selectedTraits.level60 === "Idyll of the Tide" && conditions.tideContact !== false && requestedConditions.idyll !== false;
  // Selena (Sing with the Tide) trait state (src/selena-tide.js; Selena traits batch 2026-10-13): trait levels, the Tide Effect
  // scale (Murmurs, Loud Song via Ceaseless Tide, Sea Foam, Undersea Ballad, Chantey of Sinking), the enemy-on-Tide entry, the
  // lines the generic skill hits read and the Artificial Moon lines (base trait Lv5 with an Artificial Moon memory).
  // Bard Song (user-stated 2026-10-13, uncertain: in Bard it turns non-channeled skills into channeled ones; hero trait audit B13 models
  // it from the reference data keyword: 0.8 s channel interval, 4 stacks, one use per bubble; src/selena-leftover-traits.js bardSongState, switch
  // bardSongChannel). The record lists the build's modeled damage skills without a Channeled or Mobility tag; the hit model applies
  // the bubble cadence to those it casts manually (instant skills cannot be told apart in the data).
  const bardSongSkills = damageSources.filter((source) => source.status === "modeled").map((source) => setups.find((setup) => setup.setupKey === source.setupKey)).filter((setup) => setup && !(setup.tags || []).some((tag) => tag === "Channeled" || tag === "Mobility")).map((setup) => setup.name);
  const singWithTheTide = resolveSingWithTheTide({ state, conditions, heroMemories, traitLevelBonus, modifierTexts, channel: mechanics.channel, idyllStacks: state.combat.idyllStacks, bardSongSkills: [...new Set(bardSongSkills)], requestedConditions });
  const { enemyOnTideDamageTakenPercent, waveAriaPercent, idyllPerStackPercent, murmursTideEffectPercent, seaFoamNocturne, tideEffectFactor } = singWithTheTide;
  if (singWithTheTide.artificialMoon.lines.length) modifierTexts.push(...singWithTheTide.artificialMoon.lines);
  const coreTalents = calculateCoreTalents(coreNames, { remainingEnergy: allocation.remaining, blur: false });
  // "The Fire Resistance of Frostbitten enemies is fixed at X%" (Ice to Blaze; hero trait audit B2, src/line-conditions.js key
  // fixedFireResistanceFrostbitten): while the dummy is Frostbitten its Fire Resistance is X, as Fueling fixes it at 0 (no Scorch,
  // Fire's Allure or max-Affliction reduction changes it; penetration still applies). Fueling wins; several lines: the lowest.
  const frostbittenFixedFire = (lineEffects.lines || []).filter((entry) => entry.condition === "fixedFireResistanceFrostbitten" && entry.active).map((entry) => entry.params.value);
  if (!coreTalents.fixesFireResistance && frostbittenFixedFire.length) coreTalents.fixedFireResistancePercent = Math.min(...frostbittenFixedFire);
  const fixedFireResistance = coreTalents.fixesFireResistance ? 0 : coreTalents.fixedFireResistancePercent ?? null;
  // Cooldown and trigger-interval snapping stays implemented (src/skill-hit-model.js, src/trigger-interval.js) behind the internal condition
  // frameSnapCooldowns, no control, off unless a stored state sets it (research and tests only). The Reap toggle (reapFrameSnap, 2026-10-23)
  // is gone since chunk 15 (2026-11-01): the tick engine runs every Reap on whole 1/30 s frames on the recount and the windows, so an old
  // saved key is ignored.
  const frameSnapTimers = requestedConditions.frameSnapCooldowns === true;
  const damageCombat = { ...state.combat, targetFireResistancePercent: fixedFireResistance ?? state.combat.targetFireResistancePercent, idyllStacks: conditions.idyll ? state.combat.idyllStacks : 0 };
  // The follower's Origin Tartarus: Shackles of Malice holds Ill Will on the dummy (src/follower-model.js followerIllWill, 2026-11-12): its
  // Erosion, Cold and Lightning Resistance here (illWillResistance: the flat stat, Elemental Resistance added up to the Max Resistance of 60,
  // before your penetration; the steady uptime), its Fire Resistance through ignitedFireResistance below. Every reader of these (your hits,
  // DoTs, ailments and the Reaps that settle them, your Minions, the follower's own damage) takes it.
  // The follower's resistance debuffs on the dummy (Deep Corrosion, G7 2026-11-30; src/follower-model.js targetResistanceShred): the flat stat
  // lowered by the time-averaged value before Ill Will, so every reader of the dummy's resistance takes it, your Minions and the follower included.
  // Weakened Elements (record 1033360277) writes the dummy's Elemental Resistance (5741): its Cold and Lightning stats lowered here (in the 5741
  // sum with Ill Will's raise, both below the cap of 60), its Fire through ignitedFireResistance's elementalExtra below.
  let elementalShred = 0;
  for (const shred of lineEffects.follower?.resistanceShreds || []) {
    if (shred.type === "Elemental") {
      elementalShred += shred.value;
      for (const type of ["Cold", "Lightning"]) {
        const key = `target${type}ResistancePercent`;
        const base = damageCombat[key] ?? level85DummyDefenses[`${type.toLowerCase()}ResistancePercent`] ?? 30;
        damageCombat[key] = Math.min(base - shred.value, Math.max(base, 60));
      }
      continue;
    }
    const key = `target${shred.type}ResistancePercent`;
    const base = damageCombat[key] ?? level85DummyDefenses[`${shred.type.toLowerCase()}ResistancePercent`] ?? 30;
    damageCombat[key] = base - shred.value;
  }
  const illWill = lineEffects.follower?.illWill || null;
  const illWillBase = illWill ? { Erosion: damageCombat.targetErosionResistancePercent ?? level85DummyDefenses.erosionResistancePercent, Cold: damageCombat.targetColdResistancePercent ?? level85DummyDefenses.coldResistancePercent, Lightning: damageCombat.targetLightningResistancePercent ?? level85DummyDefenses.lightningResistancePercent } : null;
  if (illWill) for (const [type, base] of Object.entries(illWillBase)) damageCombat[`target${type}ResistancePercent`] = illWillResistance(illWill, type, base);
  // Talent nodes (captured or text, src/talent-text-effects.js) and slate copies of Warlord [5,2] inflict Fire Infiltration.
  if (!talent.setup.panels.some((panel) => panel.allocatedNodes.some((node) => node.rank > 0 && node.effects?.inflictsFireInfiltrationAgainstIgnited)) && !(talentSlate.candidateSlate?.inflictsFireInfiltrationAgainstIgnited > 0)) conditions.fireInfiltration = false;
  // That Fire Infiltration's value (buff 3441: affix 101010552 [13], attr 5120 mod 4 "p0 GetEffectScale ×"; GetEffectScale = the caster's attr 3401
  // on the buff's tags × the holder's 3410, SS14 client 0x141d22dd0): 13 × (1 + the caster's "+X% Fire Infiltration Effect", 88778344, mod 3), the
  // value the combat pass gives a held Fire Infiltration off the beam path (src/combat-states.js infiltrationEffectPercent). The beam's hits and
  // Ignite read it (src/scorching-beam-hit.js, src/theoretical-sources.js; reach census follow-up, 2026-11-25: both read a plain 13).
  damageCombat.fireInfiltrationPercent = Math.round(13 * (1 + infiltrationEffectPercent(modifierTexts, "Fire", { heroId: lineConditionState.heroId }) / 100) * 10000) / 10000;
  // Aim charges and uptime are derived from the build (aim-model.js); an explicit
  // aimCharges or a non-sentinel aimUptimePercent in the state is a manual override.
  // "Triggers Lv. 30 Aim while standing still. Interval: 1 s" (gear affix batch D, 2026-10-22; src/item-triggered-skills.js): with no
  // Aim on the skill board, the item casts a Lv. N Aim while standing still (the movement group), every interval when its record's node 2320
  // has checkCD false (39246804; 6.6 T Chromatic Shot audit F4, open question item-trigger-check-cooldown), else at most once per Aim's
  // cooldown (the Activation Medium rule: rate = 1 / max(trigger interval, cooldown); provisional). Its level is the item's + the build's skill level
  // lines (user decision 2026-11-16, itemSkillLevel: Illusory Chimera's Lv. 20 Aim reads Lv. 29 on the 30 T build, as its town panel's Buff
  // factor fits); Aim's buff takes its game level map at that level (src/aim-model.js).
  const boardAim = setups.find((setup) => setup.name === "Aim" && setup.enabled !== false && activeNames.has(setup.name));
  const gearAim = boardAim ? null : modifierTexts.filter((line) => line.origin !== "derived").map((line) => ({ line, trigger: parseItemTrigger(line.text) })).find((item) => item.trigger?.name === "Aim" && item.trigger.intervalSeconds > 0) || null;
  const gearAimEvent = gearAim ? itemTriggerEvent(gearAim.trigger, { moving: conditions.moving }) : null;
  const gearAimSetup = gearAimEvent?.active && requestedConditions.aim !== false ? { ...(catalogSkillsByName.get("Aim") || {}), name: "Aim", role: "item-trigger", ...itemSkillLevel("Aim", gearAim.trigger.level, gearAim.line), supports: [], enabled: true, setupKey: "item-trigger:Aim" } : null;
  if (gearAimSetup) conditions.aim = true;
  const aim = calculateAim(boardAim || gearAimSetup || setups.find((setup) => setup.name === "Aim"), { statReader: statPool, ...(statOracle ? { statPool: statOracle } : {}), enabled: conditions.aim !== false, uptimePercent: state.combat.aimUptimePercent, charges: state.combat.aimCharges, battleStacks: state.combat.aimBattleStacks ?? 3, modifierTexts,
    // Aim's other "this skill" Effect clauses by their records (6 T Corrosive Throw G5): a gated one (Thrive in Adversity) settled at the dummy's distance.
    conditions: { nearTarget: conditions.nearTarget, ...(Number.isFinite(conditions.distantMeters) ? { distantMeters: conditions.distantMeters } : {}) },
    // Its record's node 2320 with checkCD false (39246804, the boots' and Illusory Chimera's): the cast does not wait for Aim's cooldown
    // (6.6 T Chromatic Shot audit F4; src/item-triggered-skills.js itemTriggerChecksCooldown; open question item-trigger-check-cooldown).
    itemTrigger: gearAimSetup ? { source: gearAim.line.source, everySeconds: gearAim.trigger.intervalSeconds, ignoresCooldown: itemTriggerChecksCooldown(gearAim.line) === false, text: `${gearAim.line.source}: every ${gearAim.trigger.intervalSeconds} s while standing still` } : null,
    // Sage's Pungent Stimulant Salt prepares a board Aim (src/sage-traits.js preparedAim; 30 T Serpent Beam audit G6): the prepares as its trigger.
    preparedTrigger: boardAim || !gearAimSetup ? lineConditionState.sage?.preparedAim ?? null : null });
  damageCombat.aimDamagePercent = aim.ailmentDamagePercent;
  damageCombat.aimUptimePercent = aim.uptimePercent;
  damageCombat.aimUptimeLabel = aim.uptimeLabel;
  const curses = curseEffects(setups, mechanics.curses.effectPercent);
  if (!activeNames.has("Scorch") && mechanics.curses.gearScorch) curses.scorchDamagePercent = mechanics.curses.gearScorch.percent;
  else if (activeNames.has("Scorch")) curses.scorchDamagePercent *= lineConditionState.sage?.preparedCurseFactor ?? 1;
  if (activeNames.has("Entangled Pain")) curses.entangledPainDamagePercent *= lineConditionState.sage?.preparedCurseFactor ?? 1;
  // The second effect of Scorch, Vulnerability and Corruption (src/curse-model.js curseAilmentChances; census item 13, 2026-12-13): +10% x Curse Effect
  // chance for the cursed dummy to be Ignited / Traumatized / Wilted, in the attacker's own roll, while that curse is on the dummy (a Terrain of
  // Malice curse at its uptime; the loop by its area).
  curses.ailmentChance = curseAilmentChances({ names: lineConditionState.cursed ? lineConditionState.curseSkillNames || [] : [], effectPercent: mechanics.curses.effectPercent, preparedFactor: lineConditionState.sage?.preparedCurseFactor ?? 1,
    boardNames: activeNames, terrain: new Map([...terrainPartTime].map(([name, entry]) => [name, { share: entry.uptimeExact, schedule: terrainCurseSchedule(entry) }])) });
  // A board Scorch or Entangled Pain with Terrain of Malice up part of the time (src/terrain-curse.js): its dedicated value × the uptime in the
  // sustained figure, and a periodic part for the windows, the 60 s recount and the loop (Scorch: Fire Damage taken; Entangled Pain: Damage Over
  // Time taken). A gear Scorch standing in for no board Scorch keeps its held value.
  for (const [name, key, part] of [["Scorch", "scorchDamagePercent", { type: "Fire", reach: "all", what: "Fire Damage taken" }], ["Entangled Pain", "entangledPainDamagePercent", { type: null, reach: "dot", what: "Damage Over Time taken" }]]) {
    const terrain = activeNames.has(name) ? terrainPartTime.get(name) : null;
    if (!terrain || !(curses[key] > 0)) continue;
    const full = curses[key];
    curses[key] = full * terrain.uptimeExact;
    const setup = setups.find((item) => item.name === name);
    (lineEffects.combat.timedEffects ||= []).push({ id: `terrainCurse:${setup?.setupKey ?? name}`, label: `${name} (Terrain of Malice area)`, source: `${name} curse × ${Math.round(terrain.uptimeExact * 10000) / 10000} Terrain of Malice uptime`, text: `+${Math.round(full * 10000) / 10000}% additional ${part.what}`, target: "enemy", toggle: false, enabled: true, active: true, provisional: true,
      parts: [{ type: part.type, reach: part.reach, percent: full, schedule: terrainCurseSchedule(terrain) }] });
  }
  const memoryEquipment = { ...equipment, candidate: { ...equipment.candidate } };
  for (const [key, value] of Object.entries(heroMemories.totals)) memoryEquipment.candidate[key] = (memoryEquipment.candidate[key] || 0) + value;
  // A channeled Scorching Beam Main Skill loses the other pressed skills' use time from its channel (src/press-schedule.js, castOtherSkills).
  const pressedBeamRate = (rate) => mainPressShare < 1 && pressFiller?.name === "Scorching Beam" ? { ...rate, castsPerSecond: rate.castsPerSecond * mainPressShare, pressShare: mainPressShare } : rate;
  // Slice 3.5: every cast-rate ledger call below takes a handle on the pass pool (src/speed-pool.js castRateHandle; null in ledger mode).
  const beamFirstRateArgs = { speedAdjust, lineSpeed: lineEffects.castSpeed, ceaselessTide: heroMemories.ceaselessTide, main, talentSlate, equipment: memoryEquipment, pact, aimCastSpeedPercent: aim.averageCastSpeedPercent, speedPool: castRateHandle(statPool, "castRate:beamFirst") };
  let beamCastRate = pressedBeamRate(scorchingBeamCastRate(beamFirstRateArgs));
  // Scorching Beam's explosions are hit events of the skill (2026-12-07; src/scorching-beam-explosions.js, research/immolate-explosions-2026-12-07.md):
  // the Split the setup runs sets the cadence (base Split 759831: one at max stacks, every full channel; Immolate's Split 681194: every 3rd
  // channel loop, stacks kept). Every reader of the beam's hits counts them (crit events, the beam's ailment attempts, the hit-pass facts);
  // readers of the beam's uses (casts) do not.
  const beamExplosions = beamExplosionCadence({ supports: main?.supports || [], maxChannelStacks: scorchingBeamBaseHits()?.maxChannelStacks ?? 5 });
  const beamExplosionsPerUse = activeNames.has("Scorching Beam") ? beamExplosions.explosionsPerUse : 0;
  const beamHitEvents = (rate) => (Number(rate?.castsPerSecond) || 0) * (1 + beamExplosionsPerUse);
  // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only). The early sites (the beam's first rate, the first weapon model) run
  // before the pass puts its timed own buffs (Aim at its uptime, Periodic Burst) on your set (putTimedOwnBuffs below): the oracle reads a
  // copy of the line state's set with them put first (as the pass's own set holds them; heldBuffWrites keeps a buff's first entry).
  let earlyOracleBuffs;
  const earlyOracleBuffSet = () => {
    if (earlyOracleBuffs !== undefined) return earlyOracleBuffs;
    const set = lineConditionState.playerBuffs?.clone?.() ?? null;
    if (set) { putTimedOwnBuffs(set, { aim, periodicBurst }); set.list.sort((a, b) => (b.stage === "timed") - (a.stage === "timed")); }
    return (earlyOracleBuffs = set);
  };
  if (speedOracle && activeNames.has("Scorching Beam")) observeCastRate("castRate:beamFirst", beamFirstRateArgs, beamCastRate, { list: modifierTexts, heroMemories, setup: main, isMain: Boolean(main?.setupKey) && main.setupKey === resolvedMain?.setupKey, playerBuffs: earlyOracleBuffSet(), stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent, beforeBlessings: true, note: "before the Blessing model (no Agility term)" });
  // "Adds -99% additional Base Ailment Damage" and "Gains X% - Y% of the added Flat Damage's value as Base Ignite Damage" on the beam's
  // Ignite (Evil Heart Armor, Confusion Elemental Belt): the generic ailments' reading (src/ailment-model.js ailmentBaseSettle) on the
  // beam's added flat damage. Set on mechanics.ignite before the first compile, so every compile, its Reaps and the recount read it.
  const igniteBaseTyped = activeNames.has("Scorching Beam") ? collectAilmentTypedSources("ignite", modifierTexts) : null;
  if (igniteBaseTyped && (igniteBaseTyped.baseAdditional.length || igniteBaseTyped.flatBase.length)) {
    const flatAdded = beamFlatAdded(scorchingBeamAddedDamage({ main, equipment, slates: slate.setup, equippedSlateIds: equipped, talents: talent.setup, pacts: state.pacts, stats: lineConditionState.stats }));
    mechanics.ignite.igniteBaseSettle = {
      baseScale: ailmentBaseSettle(igniteBaseTyped, flatAdded).baseScale,
      scaleLines: igniteBaseTyped.baseAdditional.slice(0, 1).map((line) => ({ source: line.source, text: igniteBaseTyped.baseAdditional.map((item) => item.text).join(" · ") })),
      flatLines: flatAdded ? igniteBaseTyped.flatBase.map((line) => ({ source: line.source, text: line.text, min: flatAdded.min * line.minPercent / 100, max: flatAdded.max * line.maxPercent / 100 })) : []
    };
  }
  // Vile's "When Reaping, +X% additional Reaping Duration for each type of Damaging Ailment the enemy has" (record 8931637: one additional write
  // per damaging-ailment state, so (1 + X%) ^ types) on the Scorching Beam's own Ignite Reaps (per-path badge check F4, user-approved 2026-11-30;
  // research/per-path-badge-check-2026-11-30.md §3.5): read from the same Reaping modifiers the multi-source path uses (the recipe reading,
  // `ailmentTypePower`, or the text reading, `ailmentType`). The Ignite path settles only your Ignite, so one type (a build whose own Trauma or
  // Wilt is modeled takes the multi-source path, which counts its DoTs). Memoised per modifier list length (the lines are pushed, never removed).
  let beamReapAilmentTypeMemo = null;
  const beamReapAilmentType = () => {
    if (beamReapAilmentTypeMemo?.length === modifierTexts.length) return beamReapAilmentTypeMemo.value;
    const read = reapPathMode() === "recipe" ? recipeReapingModifiers(planReapingRecipe(modifierTexts), modifierTexts, []) : collectReapingModifiers(modifierTexts);
    const types = 1;
    const terms = [...(read.ailmentType || []).map((line) => ({ source: line.source, text: line.text, value: line.value, factor: 1 + line.value * types / 100 })), ...(read.ailmentTypePower || []).map((line) => ({ source: line.source, text: line.text, value: line.value, factor: (1 + line.value / 100) ** types }))].filter((term) => term.value);
    const value = terms.length ? { types, terms, factor: terms.reduce((product, term) => product * term.factor, 1) } : null;
    beamReapAilmentTypeMemo = { length: modifierTexts.length, value };
    return value;
  };
  let theoretical = compileScorchingBeamIgniteSources({ curses, extraSources: { ...mechanics.ignite, reapingAilmentType: beamReapAilmentType(), intelligence: mechanics.intelligence, fieryFantasy: coreNames.has("Fiery Fantasy"), chanceToDamage: modifierTexts.filter((line) => CHANCE_TO_DAMAGE.test(String(line.text).trim())) }, coreTalents, enemyOnTideDamageTakenPercent, tideEffectFactor, waveAriaPercent, idyllPerStackPercent, heroMemories, main, setups, activeNames, talentSlate, equipment, pact: ledgerPact, pactState: state.pacts, aura, igniteLimit, combat: damageCombat, conditions, heroId: state.hero.selectedHeroId, useEffectiveSupportLevels: state.talents.useCapturedRanks === false, reapingApplicationAttemptsPerSecond: beamHitEvents(beamCastRate) });
  // Recipe interpreter step 2 for Ignite (user-approved 2026-10-25; src/recipe-ignite-layers.js): the text compile above gives the
  // ledger's lists; the patch places each line-derived entry from its game recipe (text readers for the rest) and every later compile
  // applies it. TLI_IGNITE_PATH=text (dev only) keeps the old ledger.
  const ignitePatch = ignitePathMode() === "recipe" ? computeIgnitePatch(planIgniteRecipe(modifierTexts), theoretical.recipeLists) : null;
  const igniteLedgerHook = ignitePatch ? (key, list) => applyIgnitePatch(ignitePatch, key, list) : null;
  if (igniteLedgerHook) theoretical = compileScorchingBeamIgniteSources({ curses, extraSources: { ...mechanics.ignite, reapingAilmentType: beamReapAilmentType(), intelligence: mechanics.intelligence, fieryFantasy: coreNames.has("Fiery Fantasy"), chanceToDamage: modifierTexts.filter((line) => CHANCE_TO_DAMAGE.test(String(line.text).trim())) }, coreTalents, enemyOnTideDamageTakenPercent, tideEffectFactor, waveAriaPercent, idyllPerStackPercent, heroMemories, main, setups, activeNames, talentSlate, equipment, pact: ledgerPact, pactState: state.pacts, aura, igniteLimit, combat: damageCombat, conditions, heroId: state.hero.selectedHeroId, useEffectiveSupportLevels: state.talents.useCapturedRanks === false, reapingApplicationAttemptsPerSecond: beamHitEvents(beamCastRate), ledgerHook: igniteLedgerHook });
  const canIgnite = activeNames.has("Scorching Beam") && theoretical.totals.baseIgniteDamage.max > 0 && theoretical.totals.applicationChancePercent > 0;
  if (!canIgnite) conditions.fireInfiltration = false;
  // The beam's own Ignite on the dummy's unit buff set (W8 step 2; stage "beam", a real entry beside the enemy-ailment model's): the
  // readers that took `canIgnite` as "the dummy is Ignited" ask it. Every reader of the set after this point sees it (the support state's
  // copy, the per-type count); identical figures on all 17 fixtures (the beam builds' model already lists Ignite).
  if (canIgnite) mechanics.enemyAilments.set.add({ name: "Ignite", source: "Scorching Beam", reason: "the beam's Ignite ledger (src/theoretical-sources.js)", stage: "beam" });
  const beamIgnites = enemyBuffSet(mechanics.enemyAilments)?.holds("Ignite", { stage: "beam" }) ?? canIgnite;
  // "+X% Fire Penetration against Ignited enemies" (records 101010706 / 391400: no tag on your side, the target Ignited) on the beam's hits
  // while the dummy is Ignited (src/build-mechanics.js addIgnitedBeamHitPenetration; reach census gap 1). Before the beam's typed parts and
  // hit read `mechanics.penetration`.
  // Your other Fire damage takes it too, at the same share (reach census follow-up 2, 2026-11-25; src/build-mechanics.js
  // ignitedFirePenetrationOtherLines): a Fire skill DoT and the generic Ignite through `penetration.byType.Fire`, the skill hits through the
  // derived lines (off the beam path src/combat-states.js derives them).
  let ignitedFirePenetration = null, ignitedFireInfiltration = null;
  if (activeNames.has("Scorching Beam")) {
    const ignitedShare = enemyBuffSet(mechanics.enemyAilments)?.share("Ignite") ?? (beamIgnites ? 1 : 0);
    addIgnitedBeamHitPenetration(mechanics, modifierTexts, ignitedShare);
    const beamSetup = resolvedMain?.name === "Scorching Beam" ? resolvedMain : setups.find((setup) => setup.name === "Scorching Beam" && setup.enabled !== false);
    const ignitedLines = ignitedFirePenetrationOtherLines(mechanics, modifierTexts, ignitedShare, { exceptSetupKey: beamSetup?.setupKey ?? null });
    modifierTexts.push(...ignitedLines);
    // The tick engine reads them on the loop from a clean dummy (src/tick-layers.js ignitedPenetrationLayer; reach census follow-up, 2026-11-25).
    if (ignitedLines.length) ignitedFirePenetration = { share: ignitedShare, lines: ignitedLines.map((line) => ({ source: line.source, text: line.text, value: Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0, full: line.ignitedFullValue })) };
    // The beam path's Fire Infiltration (Warlord (5,2) / its slate copy, record 885067264: trigger 1000030 on your Fire damage, tag 5001130, to a
    // target in state 4000130 Ignited; node 301 puts buff 3441 on the dummy) is a debuff on the dummy: 101010552 has no tag, so every Fire damage
    // of yours takes it, not only the beam's (reach census follow-up, 2026-11-25). conditions.fireInfiltration holds it (the beam Ignites and
    // deals Fire); the beam's hits and Ignite keep their own entry, so this copy is the other skills' (`exceptSetupKey`), for their Fire hits
    // and Fire skill DoTs through the typed readers. Pushed after the last collect, as the penetration copy above.
    if (conditions.fireInfiltration) {
      const infiltrationLine = { text: `+${damageCombat.fireInfiltrationPercent}% additional Fire Damage taken`, source: "Fire Infiltration (keyword 10000103) on the Ignited dummy (the Scorching Beam path)", origin: "derived", multiplier: 1, ...(beamSetup?.setupKey ? { exceptSetupKey: beamSetup.setupKey } : {}), lineEffect: { conditional: true, key: "combatState", conditionText: "the beam's Ignite keeps the dummy Ignited and the beam deals Fire Damage (game affix 885067264; provisional)", provisional: true } };
      modifierTexts.push(infiltrationLine);
      // The tick engine reads it on the loop from a clean dummy, at the probability the dummy is Ignited now (src/tick-layers.js
      // ignitedInfiltrationLayer; reach census third follow-ups, 2026-11-25); Weakness Infiltration's share lines lifting it join below. Not where
      // another producer holds Fire Infiltration on the dummy whatever the Ignite (Penetrating, a follower's: on the beam path src/combat-states.js
      // folds it into this copy), so the line stays held there.
      const otherFireInfiltration = (enemyBuffSet(lineConditionState)?.types({ tag: 5200086 }, { stage: "debuff" }) ?? [...(lineEffects.combat?.debuffs?.infiltration || [])]).includes("Fire");
      if (!otherFireInfiltration) ignitedFireInfiltration = { lines: [{ source: infiltrationLine.source, text: infiltrationLine.text, value: damageCombat.fireInfiltrationPercent }] };
    }
  } else {
    // Off the beam path the combat pass derives the same records' copy (src/combat-states.js, `ignitedFullValue`), held at the steady Ignited share
    // from t = 0; the tick engine reads it on the loop from a clean dummy as on the beam path (reach census third follow-ups, 2026-11-25).
    const offBeam = (lineEffects.derived || []).filter((line) => Number.isFinite(line.ignitedFullValue));
    if (offBeam.length) ignitedFirePenetration = { share: Math.max(...offBeam.map((line) => Number(line.ignitedShare) || 0)), lines: offBeam.map((line) => ({ source: line.source, text: line.text, value: Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0, full: line.ignitedFullValue })) };
    // The combat pass's Fire Infiltration from the same Ignited producer (885067264), where it alone holds it (`ignitedInfiltrationFull`): on the
    // loop too it waits for the dummy's Ignite and buff 3441's 10 s (reach census fourth follow-ups, 2026-11-25); Weakness Infiltration's share
    // lines lifting it join below (`offBeam`).
    const offBeamInfiltration = (lineEffects.derived || []).filter((line) => Number.isFinite(line.ignitedInfiltrationFull));
    if (offBeamInfiltration.length) ignitedFireInfiltration = { offBeam: true, lines: offBeamInfiltration.map((line) => ({ source: line.source, text: line.text, value: Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0, full: line.ignitedInfiltrationFull })) };
  }
  // Other damaging ailments (Trauma, Wilt) can also carry Affliction.
  const otherAilmentBase = ["trauma", "wilt"].some((key) => hasAilmentBase(key, modifierTexts));
  // Cataclysm on a hit skill that inflicts Ignite / Trauma / Wilt (game recipe 599597: the supported skill's damage-over-time
  // process, which its ailments' ticks are; src/cataclysm-hit-ailments.js): 8 Affliction per 1 s cooldown while they tick, and those
  // ailments are DoT that Affliction reaches, so the build's own Affliction per second counts for them too. Scorching Beam and the
  // skills with their own DoT component keep their paths.
  cataclysmAilments = cataclysmHitAilments({
    hitSources: skillHitSources, excludedKeys: new Set([...skillHitDotSources.map((source) => source.setupKey), ...setups.filter((setup) => setup.name === "Scorching Beam").map((setup) => setup.setupKey)]),
    modifierTexts, igniteBaseMax: theoretical.totals.baseIgniteDamage.max, igniteGlobalSources: igniteGlobalChanceSources(theoretical), igniteNotIgnitedSources: activeNames.has("Scorching Beam") ? [] : igniteNotIgnitedChanceSources(theoretical),
    auraChancePercent: aura.entries.filter((entry) => activeNames.has(entry.name)).reduce((sum, entry) => sum + (entry.effectiveEffects?.ailmentChancePercent || 0), 0)
  });
  skillDotAfflictionRate += cataclysmAilments.afflictionPerSecond;
  // Cataclysm's 1 s Effect Cooldown is node 6 with calcIncress (recipe 599597): the client divides it by max(0.1, Cooldown Recovery Speed factor) at each check
  // (research/tick-engine-investigation-2026-10-30.md §7; chunk 8), so its 8 Affliction per second scales with general Cooldown Recovery Speed.
  const cataclysmSpeedFactor = Math.max(0.1, Math.max(0, 1 + (lineConditionState.cooldownRecoverySpeedPercent || 0) / 100) * (1 + (lineConditionState.additionalCooldownRecoverySpeedPercent || 0) / 100));
  skillDotAfflictionRate *= cataclysmSpeedFactor;
  // The same adds as node 627 lumps on the rating (research/affliction-negative-rate-2026-12-19.md: Cataclysm 599597 changes resource 6 on the
  // supported skill's DoT damage behind its 1 s gate, not char field 2006467): each setup's +P1 on whole frames of the speed-scaled gate. They are
  // read apart from the continuous sum only where that sum is below 0 (src/affliction-rating.js afflictionFrameWalk; the engine's lumps).
  const cataclysmLumpFrames = speedScaledTimerFrames(1, cataclysmSpeedFactor);
  const afflictionLumps = [...skillDotCataclysmSetups.map((setup) => ({ source: `${setup.name}: Cataclysm`, amount: skillDotAfflictionPerSecond(setup) })), ...cataclysmAilments.setups.map((item) => ({ source: `${item.name}: Cataclysm`, amount: item.afflictionPerSecond }))]
    .filter((lump) => lump.amount > 0).map((lump) => ({ ...lump, frames: cataclysmLumpFrames, intervalSeconds: cataclysmLumpFrames / TICKS_PER_SECOND }));
  const afflictionLumpRate = skillDotAfflictionRate;
  // Fire Explosion (condition-unread batch 3; game recipe 13523221: a 4 s buff of +P1 Affliction Per Second renewed each time the supported
  // skill deals damage, 1 s gate): held while the supported skill's own damage reaches the dummy (the beam, or a modeled damage source).
  const recentDamageAffliction = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name) && (setup.name === "Scorching Beam" || damageSources.some((source) => source.status === "modeled" && source.setupKey === setup.setupKey)))
    .flatMap((setup) => (setup.supportEffects?.affliction || []).filter((line) => line.kind === "recentDamage").map((line) => ({ ...line, skill: setup.name })));
  skillDotAfflictionRate += recentDamageAffliction.reduce((sum, line) => sum + (Number(line.value) || 0), 0);
  // The follower's own Affliction Per Second (Catalyst, record 916010006 on the follower; src/follower-catalyst.js): summed into the dummy's
  // one rating while its DoT ticks (R1.3 / R1.9). Not scaled by your Cooldown Recovery Speed.
  const followerAffliction = followerAfflictionRate(lineEffects.follower, followerSelection(state));
  skillDotAfflictionRate += followerAffliction.perSecond;
  // Batch 1 (2026-10-27): Affliction is a debuff on the dummy (+1% additional damage taken per point, attr 5724, by every DoT), so a hit
  // skill's Ignite / Trauma / Wilt takes the build's Affliction even without Cataclysm (before, only the beam, skill DoTs and
  // Cataclysm-supported hit skills opened the Affliction condition).
  const ownHitAilmentArgs = {
    hitSources: skillHitSources, excludedKeys: new Set(setups.filter((setup) => setup.name === "Scorching Beam").map((setup) => setup.setupKey)),
    modifierTexts, igniteBaseMax: theoretical.totals.baseIgniteDamage.max, igniteGlobalSources: igniteGlobalChanceSources(theoretical), igniteNotIgnitedSources: activeNames.has("Scorching Beam") ? [] : igniteNotIgnitedChanceSources(theoretical), includeUnsupported: true,
    auraChancePercent: aura.entries.filter((entry) => activeNames.has(entry.name)).reduce((sum, entry) => sum + (entry.effectiveEffects?.ailmentChancePercent || 0), 0)
  };
  const hitAilmentInflicters = cataclysmAilments.setups.length ? cataclysmAilments : cataclysmHitAilments(ownHitAilmentArgs);
  // Every hit skill of yours that inflicts Ignite (Cataclysm or not): Fire's Allure's Scorch below.
  const ownHitIgnite = (hitAilmentInflicters === cataclysmAilments ? cataclysmHitAilments(ownHitAilmentArgs) : hitAilmentInflicters).setups.some((item) => item.ailments.includes("ignite"));
  if (!(canIgnite || (activeNames.has("Scorching Beam") && otherAilmentBase) || skillDotSources.length || skillHitDotSources.length || permafrostTerraDots || hitAilmentInflicters.setups.length) || (theoretical.townTooltip.passiveAfflictionPerSecond + skillDotAfflictionRate <= 0 && !initialAfflictionLine(modifierTexts) && !afflictionLumps.length)) conditions.affliction = false;
  // 10 T Barrier Burst triage L1 (2026-11-18): an Ignite whose only chance is "+X% Ignite Chance against enemies that haven't been Ignited" (record
  // 2214789) makes its skill an inflicter (the dummy starts clean), so the Affliction above opens. When it is your only DoT record and another unit
  // keeps the dummy Ignited for good (the follower's Additional Ignite, share 1 on the enemy-ailment model), the gate stays shut after your first
  // Ignite: you hold one record for one Ignite duration, and the rating gains only while you hold one (R1.3), so the steady rating is capped at the
  // rate × that duration (src/affliction-rating.js). Provisional: open question ignite-not-ignited-gate.
  const othersIgnite = othersIgniteHolds({ modifierTexts, minionUptime: mechanics.enemyAilments.types.find((type) => type.name === "Ignite" && type.byMinions)?.uptime ?? 0 });
  const othersIgniteShare = othersIgnite.share;
  const gatedIgniteOnly = !canIgnite && !(activeNames.has("Scorching Beam") && otherAilmentBase) && !skillDotSources.length && !skillHitDotSources.length && !permafrostTerraDots && hitAilmentInflicters.setups.length > 0
    && hitAilmentInflicters.setups.every((item) => item.igniteNotIgnitedOnly && item.ailments.length === 1 && item.ailments[0] === "ignite");
  const afflictionAccrualSeconds = gatedIgniteOnly && othersIgniteShare >= 1 ? theoretical.totals.igniteDurationSeconds ?? 4 : Infinity;
  // Automatic mode derives the dummy's Affliction rating from the build: Affliction per second,
  // capped at 100, reset by Reaps that remove Affliction (affliction-rating.js). Manual mode keeps
  // the configured average. Affliction per second and Reap recovery do not depend on the rating.
  // The follower's Pain Amplification clears come off your rating (one resource on the dummy, research/oq-r1-r2-rea-2026-11-04.md R1.9).
  const followerAfflictionClears = lineEffects.follower?.afflictionClears || [];
  // The signed sums (research/affliction-negative-rate-2026-12-19.md; user-approved 2026-12-19): the total (the lumps folded in at their rate),
  // the continuous part (your field: the passive lines with Magmaskull's negative row, Fire Explosion's buff; the follower's Catalyst), and the
  // node 627 lumps (Cataclysm). No floor: the rating clamps to [0, 100] each frame.
  const afflictionSums = (compiled, less = 0) => {
    const total = compiled.townTooltip.passiveAfflictionPerSecond + skillDotAfflictionRate - less;
    return { afflictionPerSecond: total, continuousPerSecond: total - afflictionLumpRate, lumps: afflictionLumps };
  };
  const resolveAfflictionRating = (compiled, { less = 0, peek = false } = {}) => {
    if (state.combat.conditionMode === "manual") return null;
    const derived = deriveAfflictionRating({ ...afflictionSums(compiled, less), removers: compiled.combat.afflictionRemovers || [], clears: followerAfflictionClears, initialRating: initialAfflictionLine(modifierTexts)?.value ?? 0, ...(Number.isFinite(afflictionAccrualSeconds) ? { accrualSeconds: afflictionAccrualSeconds } : {}) });
    if (peek) return derived;
    damageCombat.afflictionAverage = derived.rating;
    damageCombat.afflictionDerivation = derived.text;
    return derived;
  };
  let afflictionRating = resolveAfflictionRating(theoretical);
  // The share of time the dummy sits at Max Affliction (state 4000900), one reading for every line gated on it (Pain Amplification on a skill's
  // own DoT and on the ailments a skill inflicts, Magmaskull's corroded Max Affliction hit line): the uptime's steady share (src/max-affliction-
  // resistance.js), 1 while the rating holds 100 (no remover or clear; a first-infliction set at a rate of 0 included), 0 with Affliction off.
  // Manual mode reads the configured average (at 100: the whole time). F2 of research/build-frost-terra-ss20-audit-2026-12-19.md: these lines
  // read the share, never a binary gate on the average.
  // A rating held below 100 with no remover (the accrual cap: another unit's Ignite holding the dummy, src/affliction-rating.js) never reaches it.
  const maxAfflictionShareFor = (compiled) => {
    if (!conditions.affliction) return 0;
    if (Number(damageCombat.afflictionAverage) >= 100) return 1;
    if (state.combat.conditionMode === "manual") return 0;
    const share = maxAfflictionUptime({ ...afflictionSums(compiled), removers: compiled.combat.afflictionRemovers || [], clears: followerAfflictionClears }).steadyFraction;
    return share >= 1 ? 0 : share;
  };
  const configuredFor = () => calculateConfiguredCombatDamage(combat, { ...state.combat, afflictionAverage: damageCombat.afflictionAverage, conditions, ...curses, sourceDamageMultiplier, enemyOnTideDamageTakenPercent, tideEffectFactor, waveAriaPercent, idyllPerStackPercent, aimDamagePercent: aim.ailmentDamagePercent, aimUptimePercent: aim.uptimePercent });
  let configured = configuredFor();
  // Fire's Allure (label 3001435, record 15137181: "Inflicts Scorch instead of Ignite", on you) turns every Ignite you inflict into Scorch (buff
  // 131), and record 6775109 writes -P1 Fire Resistance per Scorch stack (GetBuffStack(131)) on enemies within 10 m: any skill of yours that
  // inflicts Ignite applies it, not Scorching Beam alone (30 T Serpent Beam audit G8, 2026-12-18; it read canIgnite, the beam's Ignite only).
  // Your follower's and Minions' Ignite stay Ignite (the label is on you). The stacks keep the existing best case (the Ignite limit).
  const firesAllure = calculateFiresAllure({ active: coreTalents.firesAllure, limit: igniteLimit,
    canApply: canIgnite || ownHitIgnite,
    nearby: conditions.firesAllureNearby !== false, stacks: state.combat.firesAllureScorchStacks,
    baseResistance: state.combat.targetFireResistancePercent, fixedResistance: fixedFireResistance ?? false });
  damageCombat.targetFireResistancePercent = firesAllure.effectiveResistancePercent;
  // Scorch's -20 on the dummy's Cold, Lightning and Erosion Resistance too (src/fires-allure.js): the flat stat, so under Ill Will's Elemental raise and
  // its cap, before penetration, as Fire's. Every reader of these takes it: your hits, DoTs, ailments and their Reaps, your Minions, the follower. Held
  // while the build keeps Scorch on the dummy, as Fire's is outside the beam's own opening.
  if (firesAllure.scorchOtherResistanceReductionPercent > 0) for (const type of ["Cold", "Lightning", "Erosion"]) {
    const key = `target${type}ResistancePercent`;
    if (illWill) { illWillBase[type] -= firesAllure.scorchOtherResistanceReductionPercent; damageCombat[key] = illWillResistance(illWill, type, illWillBase[type]); }
    else damageCombat[key] = (damageCombat[key] ?? level85DummyDefenses[`${type.toLowerCase()}ResistancePercent`] ?? 30) - firesAllure.scorchOtherResistanceReductionPercent;
  }
  // Sun's Embrace "Additionally increases Ignited enemies' Fire Resistance by X%" (src/ignited-fire-resistance.js): while the
  // build keeps the dummy Ignited (Ignite, or Scorch, which carries the Ignited state), the flat Fire Resistance sum above
  // (the dummy's 30% less Scorch and Fire's Allure) is multiplied, before the cap and before penetration (sourced order).
  const ignitedResistance = ignitedFireResistance({ modifierTexts, ignited: beamIgnites || (enemyBuffSet(mechanics.enemyAilments)?.holds("Ignite") ?? mechanics.enemyAilments.types.some((type) => type.name === "Ignite")),
    basePercent: state.combat.targetFireResistancePercent, reductionPercent: firesAllure.resistanceReductionPercent, fixed: fixedFireResistance ?? false,
    elementalRaise: illWill ? { percent: ILL_WILL.elementalPerLayer * illWill.layers, uptime: illWill.uptime } : null, ...(elementalShred ? { elementalExtra: -elementalShred } : {}) });
  damageCombat.targetFireResistancePercent = ignitedResistance.dotPercent;
  damageCombat.ignitedFireResistance = ignitedResistance;
  const hasReaping = Boolean(theoretical.combat.reaping?.sources.some(source => source.minimum.triggersPerSecond > 0))
    || (activeNames.has("Scorching Beam") && otherAilmentBase && collectAllReapingSources(modifierTexts).length > 0)
    || ((skillDotSources.length > 0 || skillHitDotSources.length > 0 || permafrostTerraDots > 0) && (collectAllReapingSources(modifierTexts).length > 0 || skillDotSources.some((source) => source.profile.builtInReaping) || skillHitSources.some((source) => source.profile.builtInReaping)))
    // A hit skill's Ignite / Trauma / Wilt Reaped by your gear, talent or pact Reaps (the damage paths settle it; 30 T Serpent Beam audit G2,
    // 2026-12-18: the early pass counted these Reaps, this one did not, so "when Reaping" Blur and Blessing gains never held).
    || (hitAilmentInflicters.setups.length > 0 && collectAllReapingSources(modifierTexts).length > 0)
    // The Cycle I Resist Reaps on every Main Terra recast (src/selena-dance.js), as the early Blessing model counts it.
    || cycleResistReaps(modifierTexts, resolvedMain, activeNames);
  const blurSources = collectBlurSources({ equipment, talents: levelSources.talents, slates: levelSources.slates, setups, prismLines, activeNames, hasReaping, inflictsWilt: enemyBuffSet(mechanics.enemyAilments)?.holds("Wilt", { by: BY_YOU_OR_FOLLOWER }) ?? mechanics.enemyAilments.types.filter((type) => !type.byMinions).some((type) => type.name === "Wilt") });
  // The follower's Tartarus: Thunder Spike "Grants you Blur when the Shadows of this skill hit" (src/follower-model.js, 2026-10-17).
  blurSources.push(...followerBlurSources(followerSelection(state)));
  // Phantom Trace: "Gains Blur when the supported skill deals Damage Over Time" (census item #2; src/support-buff-effects.js).
  blurSources.push(...phantomTraceBlurSources({ setups, activeNames, damageSources, enemyAilments: enemyBuffSet(mechanics.enemyAilments)?.types("Ailment", { by: BY_YOU_OR_FOLLOWER }) ?? mechanics.enemyAilments.types.filter((type) => !type.byMinions).map((type) => type.name), ailmentShare: (name) => enemyBuffSet(mechanics.enemyAilments)?.share(name, { by: BY_YOU_OR_FOLLOWER }) ?? 1 }));
  conditions.blur = requestedConditions.blur !== false && blurSources.some(source => source.available);
  // Automatic mode resolves Blur active vs within 3 s after it ends (exclusiveConditionGroups); report the resolved pair.
  if (state.combat.conditionMode !== "manual" && conditions.blur) conditions.blurRecentlyEnded = false;
  // Blur lost while held (user decision 2026-12-07; src/blur-effects.js, research/stealth-stab-blur-refresh-2026-12-07.md): the removers' event
  // rates. Valerie's refresh fires on each Blur gain attempt (1000112) at most once per its gate: your own Reaps × their chance (the follower's
  // Reaps raise none of your 1000032), the Wilt stacks, Phantom Trace's ticks (src/consumption-procs.js blurGainRate); a gain with no event on
  // the dummy (evading, Energy Shield charging, defeats) or no modeled rate counts none. Stab In The Back's removals are its casts that find Blur.
  // Before the measuring pass has the rates (its own pass) a Reap gain reads as held (provisional), as the other rate-driven effects.
  const blurLoss = (() => {
    if (!blurLossRates || !conditions.blur) return null;
    const removers = [], unread = [];
    const blurFacts = hitRateFacts?.blurLoss || null;
    if (blurLossLines.refreshGateSeconds != null) {
      const gain = blurGainRate(blurSources, blurFacts ? { reapsPerSecond: Number(hitRateFacts.ownReapsPerSecond) || 0, wiltSuccessesPerSecond: blurFacts.wiltSuccessesPerSecond } : null);
      unread.push(...gain.unmodeled.map((item) => `${item.source}: ${item.unmodeled}`));
      const reapAttempts = gain.modeled.filter((item) => item.trigger === "Reaping").reduce((sum, item) => sum + item.rate, 0);
      if (gain.perSecond > 0) removers.push({ kind: "refresh", gateSeconds: blurLossLines.refreshGateSeconds, attemptsPerSecond: gain.perSecond, reapAttemptsPerSecond: reapAttempts, how: `Valerie's Night Stroll refreshes Blur (node 302) on a Blur gain attempt at most once per ${Math.round(blurLossLines.refreshGateSeconds * 1000) / 1000} s: ${Number.isFinite(gain.perSecond) ? `${Math.round(gain.perSecond * 10000) / 10000} attempts/s` : "attempts held"} (${gain.modeled.map((item) => `${item.source}: ${item.how}`).join("; ")})` });
    }
    const stab = lineConditionState.consumption?.blur;
    if (blurLossLines.stab && stab?.active && stab.castsPerSecond > 0) {
      const removals = (Number(stab.share) || 0) * stab.castsPerSecond;
      // The Main Skill's first cast (the measuring pass's), where a Blur held at engagement is first removed (the after-end damage's opening).
      const firstSeconds = Number(blurFacts?.firstMainCastSeconds);
      if (removals > 0) removers.push({ kind: "consume", removalsPerSecond: removals, ...(Number.isFinite(firstSeconds) ? { firstSeconds } : {}), how: `Stab In The Back removes Blur (node 302) on ${Math.round(removals * 10000) / 10000} Main Skill casts a second that find it` });
    }
    return { removers, unread, unmeasured: !blurFacts };
  })();
  const blurEffects = calculateBlurEffects({ equipment, talents: levelSources.talents, slates: levelSources.slates, prismLines, active: conditions.blur, hasSource: blurSources.some(source => source.available), recentlyEnded: requestedConditions.blurRecentlyEnded === true, loss: blurLoss });
  // Stab In The Back (chunk 4, src/consumption-procs.js blurHeldShare): each Main Skill cast ends Blur, so Blur's damage sources hold that
  // share of the time. A gain rate the planner cannot read keeps Blur held (open question core-consumption-gain-rate).
  const stabBlur = lineConditionState.consumption?.blur;
  // With every Blur gain read, the frame-by-frame cycle (src/stab-blur-cycle.js; user request 2026-12-20): Blur's share of the frames, read after
  // each frame's gains (the time-averaged readers: every path but the Main Skill's own records, src/planner.js stabBlurRecordCorrection).
  const stabCycle = conditions.blur && stabBlur?.cycle ? stabBlur.cycle : null;
  const stabBlurShare = stabCycle ? stabCycle.heldShare : conditions.blur && stabBlur?.active && Number.isFinite(stabBlur.gainPerSecond) ? blurHeldShare(stabBlur.gainPerSecond, stabBlur.castsPerSecond) : 1;
  // A per-Blur-Rating line (the Vorax "+X% additional Damage Over Time for each Blur Rating") at the Rating's average while held (the cycle's
  // ratingShare: a fresh Blur at 100, −10 a second, records 762138 / 481277), the other Blur lines at the held share.
  const stabRatingShare = stabCycle ? stabCycle.ratingShare : stabBlurShare;
  // (The cycle keeps the trigger bus off Blur even when it holds Blur every frame: the loop does not run the removals.)
  if (stabCycle) blurEffects.stabCycle = { findShare: stabCycle.findShare, heldShare: stabCycle.heldShare, ratingShare: stabCycle.ratingShare, heldAt: stabCycle.heldAt, recordAt: stabCycle.recordAt, recordRatingAt: stabCycle.recordRatingAt, castFrames: stabCycle.castFrames, waitFrames: stabCycle.waitFrames, movement: Boolean(stabCycle.movement) };
  if (stabBlurShare < 1 || stabRatingShare < 1) {
    blurEffects.heldShare = stabBlurShare;
    if (stabCycle) blurEffects.ratingShare = stabRatingShare;
    // The after-end damage of a Blur lost and held again is up whether Blur is held or not (its share is its own).
    blurEffects.damageSources = blurEffects.damageSources.map((source) => source.blurLoss ? source : source.perRating && stabCycle ? markPerRating({ ...source, value: source.value * stabRatingShare, source: `${source.source} (held ${Math.round(stabBlurShare * 1000) / 10}% of the time at Rating ${Math.round(stabRatingShare / Math.max(1e-12, stabBlurShare) * 1000) / 10} on average: Stab In The Back)` }) : ({ ...source, value: source.value * stabBlurShare, source: `${source.source} (held ${Math.round(stabBlurShare * 1000) / 10}% of the time: Stab In The Back)` }));
  }
  // Its opening on the 5 s / 20 s windows and the 60 s recount: a buff gained only from your own events on the dummy (a Reap, a Wilt stack)
  // starts at 0 at engagement (the 2026-11-02 rule) and is up from the first removal: level share × P(first removal by t), the part reaching
  // only the paths whose ledgers hold the line (scopeSource). The first removal: with Blur held at engagement (a gain that needs no target,
  // own buffs pre-built), the first Blur gain attempt: your Reaps at one interval of your fastest Reap source in, then every 1 ÷ Reaps/s, each
  // an attempt at its chance, and any other gain as Poisson from t = 0. With Blur not held at engagement, the first attempt gains Blur (node
  // 302 finds no Blur: no removal) and starts the gate, so the first removal is the first attempt after it plus the gate (inferred). Stab In
  // The Back's removals: Poisson from t = 0 at their rate (no fixture carries it with Stealth Stab).
  // (Not on a pass that has no measured rates yet: its windows are not read.)
  if (blurEffects.afterEndHeld && !blurLoss?.unmeasured) {
    const held = blurEffects.afterEndHeld, line = blurEffects.damageSources.find((source) => source.blurLoss);
    const refresh = held.removers.find((remover) => remover.kind === "refresh"), consume = held.removers.find((remover) => remover.kind === "consume");
    const ownReaps = Number(hitRateFacts?.ownReapsPerSecond) || 0, firstReap = Number(hitRateFacts?.blurLoss?.firstOwnReapSeconds);
    const lambda = refresh && Number.isFinite(refresh.attemptsPerSecond) ? refresh.attemptsPerSecond : 0;
    const reapRate = refresh && ownReaps > 0 && Number.isFinite(firstReap) ? Math.min(lambda, refresh.reapAttemptsPerSecond || 0) : 0;
    const chance = reapRate > 0 ? Math.min(1, reapRate / ownReaps) : 0, other = Math.max(0, lambda - reapRate);
    // P(no Blur gain attempt by t).
    const noAttempt = (t) => (reapRate > 0 && t >= firstReap - 1e-9 ? (1 - chance) ** (Math.floor((t - firstReap) * ownReaps + 1e-9) + 1) : 1) * Math.exp(-other * Math.max(0, t));
    // Blur held at engagement on the loop: a gain that needs no target (the trigger bus then leaves Blur the planner's, held from frame 0, own
    // buffs pre-built or not); with only dummy-driven gains the bus builds Blur from 0 (src/blur-sources.js BLUR_TARGET_TRIGGER).
    const prebuilt = blurSources.some((source) => source.available && !BLUR_TARGET_TRIGGER.test(String(source.trigger || "")));
    const gate = refresh?.gateSeconds || 0;
    const frames = Math.ceil(20 * 30), points = [];
    let previousNone = 1;
    const firstPmf = [];
    for (let frame = 0; frame <= frames; frame++) {
      const t = frame / 30;
      let refreshBy = 0;
      if (lambda > 0) {
        const none = noAttempt(t);
        firstPmf.push(previousNone - none);
        previousNone = none;
        // Not pre-built: the first attempt at s gains Blur; the first removal is an attempt after s + gate (the attempts read as Poisson at λ then).
        refreshBy = prebuilt ? 1 - none : firstPmf.reduce((sum, mass, at) => { const wait = t - at / 30 - gate; return wait > 0 ? sum + mass * (1 - Math.exp(-lambda * wait)) : sum; }, 0);
      }
      // Stab In The Back with Blur held at engagement: the first Main Skill cast finds it and removes it (stab-in-the-back-blur-cycle); else Poisson.
      const consumeBy = consume ? (prebuilt && Number.isFinite(consume.firstSeconds) ? (t >= consume.firstSeconds - 1e-9 ? 1 : 0) : 1 - Math.exp(-consume.removalsPerSecond * t)) : 0;
      const level = held.share * (1 - (1 - refreshBy) * (1 - consumeBy));
      points.push([t, level]);
      if (held.share - level < 1e-9 * held.share) break;
    }
    if (points.at(-1)[1] < held.share) points.push([frames / 30 + 1 / 30, held.share]);
    if (line) (lineEffects.combat.timedEffects ||= []).push({ id: "blurLoss:stealthStab", label: "Stealth Stab after Blur ends (from the first removal)", source: line.source, text: line.source, target: "self", toggle: false, enabled: true, active: true, provisional: true,
      parts: [{ type: null, reach: "all", percent: held.percent, schedule: { kind: "steps", points: points.map(([t, level]) => [t, level]), sustained: held.share }, scopeSource: line.source }] });
  }

  // Subtle Impact as an equipped slate's core talent (Pedigree of Gods "<God>: Lv.N Core Talent: Subtle Impact — …"; 2026-10-17,
  // research/patch-ss14/new-build-gap-2026-10-17.md): the same core as the panel's, read the same way while Blur is active and
  // counted once. Before, only the panel's core was read and the slate's line stayed Not modeled. A "[Subtle Impact]" gear
  // grant reads the same way (core audit batch B1; grantedCores above).
  const subtleImpactGrant = talent.activeCores.has("Subtle Impact") ? null : grantedCores.get("Subtle Impact");
  if (conditions.blur && coreNames.has("Subtle Impact")) {
    const subtleImpactLines = calculateCoreTalents(new Set(["Subtle Impact"]), { blur: true }).lines.filter(line => line.source === "Subtle Impact").map((line) => (stabBlurShare < 1 ? { ...line, value: line.value * stabBlurShare } : line));
    coreTalents.lines.push(...(subtleImpactGrant ? subtleImpactLines.map((line) => ({ ...line, source: `Subtle Impact (${subtleImpactGrant})` })) : subtleImpactLines));
    theoretical = compileScorchingBeamIgniteSources({ curses, extraSources: { ...mechanics.ignite, reapingAilmentType: beamReapAilmentType(), intelligence: mechanics.intelligence, fieryFantasy: coreNames.has("Fiery Fantasy"), chanceToDamage: modifierTexts.filter((line) => CHANCE_TO_DAMAGE.test(String(line.text).trim())) }, coreTalents, enemyOnTideDamageTakenPercent, tideEffectFactor, waveAriaPercent, idyllPerStackPercent, heroMemories, main, setups, activeNames, talentSlate, equipment, pact: ledgerPact, pactState: state.pacts, aura, igniteLimit, combat: damageCombat, conditions, heroId: state.hero.selectedHeroId, useEffectiveSupportLevels: state.talents.useCapturedRanks === false, reapingApplicationAttemptsPerSecond: beamHitEvents(beamCastRate), ledgerHook: igniteLedgerHook });
  }
  // Loud Song (Selena with Ceaseless Tide, deemed Loud Song while Bard): "-20% additional Attack and Cast Speed". The cast part
  // is in the cast-rate ledger (src/scorching-beam-cast-rate.js); the attack part reaches the weapon's attack speed here.
  // An active Aura's added Attack Speed (Pantheon's Elegy on Precise: Swiftness; src/aura-gained-effects.js auraAttackSpeedLines, 2026-11-09)
  // joins these weapon-speed lines: the 25 T town panel's Attack Speed Bonus needs it.
  // Aim's record 11773229 writes −16% to attr 6001 (Attack Speed) and 6002 (Cast Speed) untagged: the attack half reaches the weapon
  // Attack Speed at Aim's average uptime (2026-11-20, 15 T Split Shot audit G3; the Cast Speed half is the cast-rate ledger's). The tick
  // engine's aimLayer takes this average back out of an attack's pool and applies the full −16% while Aim is up.
  const aimAttackSpeedLines = aim.active && aim.averageCastSpeedPercent ? [{ text: `${Math.round(aim.averageCastSpeedPercent * 10000) / 10000}% Attack Speed`, source: `Aim (${aim.castSpeedPercent}% Attack and Cast Speed at ${aim.uptimePercent}% uptime)`, origin: "derived", multiplier: 1 }] : [];
  const ceaselessTideWeaponLines = singWithTheTide.ceaselessTide ? [{ text: "-20% additional Attack Speed", source: "Selena: Loud Song (Ceaseless Tide)", origin: "derived", multiplier: 1 }] : [];
  const auraWeaponSpeedLines = auraAttackSpeedLines(aura.entries);
  const weaponSpeedLines = [...ceaselessTideWeaponLines, ...auraWeaponSpeedLines, ...aimAttackSpeedLines];
  // Slice 3.2 (unification step 3; src/speed-pool.js speedListHandle): this weapon model and its two rebuilds below (the Agility Blessing's,
  // the support buffs') hand their Attack Speed and crit rating lists to the pass's pool under TLI_POOL_SPEED=pool / oracle and reduce the
  // read-back (the handle is null under TLI_POOL_SPEED=ledger since slice 3.9: the old path); slice 3.3: their per-hand lists too (each held
  // weapon's own, the Main-Hand lines, the fixed values, Joined Force's sources), and their build-wide lists by producer, each entry
  // registered in the layer of the line it came from (src/speed-pool.js SPEED_WEAPON_LAYERS; `weaponProducers`, the lines added here by
  // hand: "model" Ceaseless Tide, "auraBuff" the Aura lines, "heldBuff" Aim's average and the Agility line, "combatBuff" the support
  // buffs' lines; Rehan's swap below marks its swap list "swap"; every other line "line"). The line state's read keeps the legacy reading.
  const weaponProducers = (agility = [], combat = []) => () => [["combatBuff", combat], ["model", ceaselessTideWeaponLines], ["auraBuff", auraWeaponSpeedLines], ["heldBuff", [...aimAttackSpeedLines, ...agility]]];
  let weaponAttack = calculateWeaponAttack({ equipment, disabledSlots: state.disabledEquipmentSlots, modifierTexts: weaponSpeedLines.length ? [...modifierTexts, ...weaponSpeedLines] : modifierTexts, intake: lineIntake, speedPool: speedListHandle(statPool, "weapon:base", { producers: weaponProducers() }) });
  if (speedOracle) observeWeapon("weapon:base", weaponAttack, { list: modifierTexts, playerBuffs: earlyOracleBuffSet(), stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent, beforeBlessings: true, note: "before the Agility Blessing line (weapon:agility reads it)" });
  // Blessing "on hit" / "on Critical Strike" gains (talent batch T3): any modeled hitting source holds them, not only
  // Scorching Beam: the beam, every modeled spell or attack hit (src/skill-hit-model.js profiles). Crit from that
  // source's own crit chance (spell crit model with the setup's supports; attacks: the weapon model's rating).
  const hittingSetups = skillHitSources.map((source) => source.setup).filter(Boolean);
  const blessingCanHit = activeNames.has("Scorching Beam") || hittingSetups.length > 0;
  // Slice 3.6 (src/speed-pool.js spellCritHandle): every spell crit call below takes a handle on the pass pool (null in ledger mode): its rating
  // terms go through the pool and are read back; a per-setup site's pool key carries the setup.
  const blessingCanCrit = (activeNames.has("Scorching Beam") && scorchingBeamCritical({ critAdjust, main, talentSlate, equipment: memoryEquipment, pact, speedPool: spellCritHandle(statPool, "crit:blessingCanCritBeam") }).criticalChancePercent > 0)
    || skillHitSources.some((source) => source.profile.weaponScaling ? weaponAttack.crit.chancePercent > 0 : scorchingBeamCritical({ critAdjust, main: source.setup, talentSlate, equipment: memoryEquipment, pact, speedPool: spellCritHandle(statPool, "crit:blessingCanCritHit", { key: `crit:blessingCanCritHit#${source.setupKey ?? source.setup?.setupKey ?? source.setup?.name}` }) }).criticalChancePercent > 0);
  // Ethereal Prism core clauses reach the Blessing model like a panel core's text (core audit B7: Commander's Gambit's "-100% additional
  // Tenacity Blessing, Agility Blessing, and Focus Blessing Effect"; the panel cores arrive through levelSources.talents).
  const prismCoreBlessingLines = modifierTexts.filter((line) => line.origin === "core" && line.grantedCore && /\(Ethereal Prism\)/.test(String(line.source))).map((line) => ({ text: line.text, source: line.source }));
  // Miraculous Gain (Miraculous Touch; src/elixir-model.js miraculousGainState, user-supplied 2026-10-19): the Blessings maxed for a
  // share of the time and 10 Main Skill triggers per gain, averaged over the Elixir casts.
  const miraculousGain = miraculousGainState(lineEffects.combat?.elixir || null, modifierTexts);
  const blessingArgs = { spellBurstConsumptionsPerSecond: spellBurstConsumptions(lineConditionState.bing), durationSeconds: blessingDurations(modifierTexts), dealsDot: Boolean(lineConditionState.dealsDamageOverTime), consumptionCycle: trueFlameCycleInput ? { ...trueFlameCycleInput, elixirCastsPerSecond: (lineConditionState.elixirSetups || []).reduce((sum, setup) => sum + (Number(setup.castsPerSecond) || 0), 0) || null } : null, nightFeatherMax, minionsDealDamage: Boolean(lineConditionState.minionsCrit), elixirCasts: Boolean(lineConditionState.elixirSkill), elixirCastsPerSecond: (lineEffects.combat?.elixir?.setups || []).reduce((sum, setup) => sum + (Number(setup.castsPerSecond) || 0), 0) || null, mobilityUsed, tangleCasts: tangles.setups.length > 0, fillShare: miraculousGain?.blessingShare || 0, fillSource: miraculousGain ? "Miraculous Gain (Miraculous Touch)" : null, extraLines: [...lineEffects.blessing, ...(lineEffects.follower?.blessingLines || []),...prismCoreBlessingLines, ...(theaInputs?.lines || []), ...nightFeatherGainLines], capRules: theaInputs?.capRules || null, stackOverrides: { ...(lineConditionState.consumption?.agilityHeld ? { Agility: lineConditionState.consumption.agilityHeld } : {}), ...(theaFocus !== null ? { Focus: { stacks: theaFocus, reason: "God's Boon consumes every Focus stack (Thea – Wisdom of The Gods: its cycle average, Q-H3)" } } : {}) }, stackUsers: new Set((lineEffects.lines || []).filter((line) => line.active && /^blessing/.test(line.condition || "")).map((line) => line.params?.name).filter(Boolean)), stackUserTexts: modifierTexts.map((line) => String(line.text)), hitRecently: requestedConditions.blockedRecently !== false, ownUseOf, pactState: state.pacts, talentState: state.talents, equipment, talents: levelSources.talents, slates: levelSources.slates, barrierSources, hasReaping, block, moving: conditions.moving, canHit: blessingCanHit, canCrit: blessingCanCrit, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set, igniteOnTarget: beamIgnites, spellHitActive: activeNames.has("Scorching Beam") };
  let blessings = calculateBlessings(blessingArgs);
  // Config → "Skill use" (user decision 2026-11-29): a Blessing whose every gain is a use of skills you press yourself (gained when using a
  // Mobility Skill, or a use-gain row such as Kismet: Pale Fox's "when using a Non-Main Skill", trigger 1000074 / 1000069) that no skill on
  // Auto renews follows the set presses: each press renews every stack held (src/blessing-layers.js), so the max is held while they come more
  // often than every duration, else what builds up between lapses; triggered uses count none (the damage-window rule's own reading). Only on a build with a choice set.
  if (skillUse.any) {
    const overrides = skillUseBlessingOverrides(blessings, { skillUse, setups, activeNames, modifierTexts, mainKey: resolvedMain?.setupKey ?? null, tangleKeys: new Set((tangles.setups || []).map((item) => item.setupKey)), mobilityHolders, mobilityPresses });
    if (Object.keys(overrides).length) blessings = calculateBlessings({ ...blessingArgs, stackOverrides: { ...overrides, ...blessingArgs.stackOverrides } });
  }
  // Your unit buff set for the support conditions and the planner result (W9 step 2, src/unit-buff-set.js): the line state's set (the
  // combat pass's held buffs, the Auras, the combat Armor and block, Barrier, the Empower skills, the counts) with the final Blessing pass,
  // Blur, the Elixir buffs, the follower's buffs on you, Aim and Periodic Burst with their series.
  const playerBuffs = lineConditionState.playerBuffs?.clone?.() ?? createPlayerBuffSet();
  putBlessings(playerBuffs, blessings);
  putBlur(playerBuffs, blurEffects);
  // Banishment: Provision moves the Elixir buffs to your Minions (src/combat-states.js, provisional): none is held on you.
  putElixirBuffs(playerBuffs, lineEffects.combat?.elixir?.toMinions ? null : lineEffects.combat?.elixir || null);
  putFollowerBuffs(playerBuffs, lineEffects.follower || null);
  putTimedOwnBuffs(playerBuffs, { aim, periodicBurst });
  // Focus Blessing stacks from the blessing model: Overload's "for each stack of Focus Blessing" lines (B1) on every
  // setup, and the main skill's pending per-stack lines on the beam hit ledger and the Ignite ledger.
  const focusBlessingStacks = playerBuffSet({ playerBuffs })?.staged("blessing") ? playerBuffs.stacks("Focus", { stage: "blessing" }) : blessings.entries.find((entry) => entry.name === "Focus")?.stacks ?? 0;
  // Blessings on the generic hit engines (talent batch T3): the stacks a modeled hit source now gains also act on those
  // hits, as they do on the beam: per-stack additional damage as hit-only lines (Spell-scoped ones for Spells only), and
  // Agility's Attack and Cast Speed on the weapon model's attack speed (spells read it from the cast-rate ledger).
  // DoTs and ailments already take the Blessing lines through the Ignite ledger.
  const blessingHitLines = [
    ...blessings.damageSources.map((line) => ({ text: `${line.value >= 0 ? "+" : ""}${Math.round(line.value * 10000) / 10000}% additional ${line.skillTags ? `${line.skillTags.join(" ")} ` : ""}Hit Damage`, source: `${line.source} (blessing model)`, origin: "derived", multiplier: 1 })),
    ...(blessings.increasedSources || []).map((line) => ({ text: `${line.value >= 0 ? "+" : ""}${Math.round(line.value * 10000) / 10000}% Hit Damage`, source: `${line.source} (blessing model)`, origin: "derived", multiplier: 1 })),
    // A changed base effect "Adds Physical Damage equal to X% of Max Mana to Attacks and Spells" per stack (residual batch):
    // added flat on skill hits and attacks (the beam's added-damage reader takes Fire / Cold / Lightning only).
    ...(blessings.entries || []).filter((entry) => entry.addedPhysicalPercentOfMaxMana > 0).map((entry) => { const value = Math.round(entry.addedPhysicalPercentOfMaxMana / 100 * (lineConditionState.stats?.maxMana || 0) * 10000) / 10000; return { text: `Adds ${value} - ${value} Physical Damage to Attacks and Spells`, source: `${entry.name} Blessing changed base effect (${entry.stacks} stacks × ${entry.baseChange.addedPhysicalPercentOfMaxMana}% of ${Math.round(lineConditionState.stats?.maxMana || 0)} Max Mana)`, origin: "derived", multiplier: 1 }; })
  ];
  // The Agility Blessing's Attack and Cast Speed on the weapon model (a fresh line at each call site, as before; slice 3.3 hands it to the
  // call site's handle as a "heldBuff" line).
  const agilityWeaponLines = () => (blessings.castSpeedPercent > 0 ? [{ text: `+${Math.round(blessings.castSpeedPercent * 10000) / 10000}% Attack and Cast Speed`, source: "Agility Blessing (blessing model)", origin: "derived", multiplier: 1 }] : []);
  const agilityLinesForWeapon = agilityWeaponLines();
  if (blessings.castSpeedPercent > 0) weaponAttack = calculateWeaponAttack({ equipment, disabledSlots: state.disabledEquipmentSlots, modifierTexts: [...modifierTexts, ...weaponSpeedLines, ...agilityLinesForWeapon], intake: lineIntake, speedPool: speedListHandle(statPool, "weapon:agility", { producers: weaponProducers(agilityLinesForWeapon) }) });
  if (speedOracle && blessings.castSpeedPercent > 0 && weaponAttack.mainHand?.weapon) observeWeapon("weapon:agility", weaponAttack, { list: modifierTexts, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
  // Towering Presence (src/towering-presence.js; core audit batch B5): the main-hand weapon's damage and crit rating for Spell skills,
  // as derived entries only the Spell-aware readers use (src/skill-hit-model.js added damage, src/scorching-beam-critical.js flat rating).
  const weaponToSpells = weaponToSpellEntries(modifierTexts, weaponAttack);
  modifierTexts.push(...weaponToSpells.lines);
  const targetCursed = curseLimit.active.length > 0 || mechanics.curses.active.length > 0 || modifierTexts.some((line) => /Curse upon dealing damage|are cursed by/i.test(line.text)) || danceOfTheDeep.cursed;
  // Held conditional Skill Area no engine reads (3 T Berserking G4, 2026-11-24): the combat Skill Area pool the Skill Area readers take
  // (support-conditional-batch4.js skillAreaState). The hero modules' derived lines are left out (Rosa's Baptism and Rehan's Berserk join
  // combatSkillArea below at their own shares), and the static-held keys the stat sheet already folds (src/static-held-stats.js).
  const heldSkillArea = heldConditionalPoolExtra({ ...lineEffects, derived: (lineEffects?.derived || []).filter((line) => line?.lineEffect?.key !== "heroModule") }, "skillArea", { skipKeys: STATIC_HELD_KEYS });
  // Slice 2.15 (supportSkillAreaAt): the support conditions' build-level Skill Area from its producers' layers: the line state's sheet figures,
  // "combatBuff" (Fervor's added base effect, Rosa's Mercury Purged, Rehan's Berserk), "held" (the held conditional bodies, increased and
  // additional), "auraBuff" (an active Aura's crowd-gated Skill Area). Each setup's own supports and own buff stay in its reader (skillAreaState).
  const skillAreaFields = supportSkillAreaAt(statPool, {
    sheet: lineConditionState.stats?.skillArea || 0, sheetAdditional: lineConditionState.stats?.skillAreaAdditional,
    combat: [...[...(lineEffects.combat?.buffs?.fervorSkillArea || []), ...(lineEffects.combat?.buffs?.godOfWarSkillArea || [])].map((item) => ({ source: item.source, value: item.value, text: item.text })),
      ...(lineConditionState.rosa?.purged || []).filter((item) => item.active && /Skill Area/.test(item.body)).map((item) => ({ source: `Baptism: ${item.name} (Mercury Purged)`, value: (Number(String(item.body).match(/([\d.]+)%/)?.[1]) || 0) * (item.uptime ?? 1), text: `${item.body}${item.uptime != null && item.uptime < 1 ? ` × ${Math.round(item.uptime * 1000) / 1000} uptime` : ""} while held` })),
      // 3 T Berserking G4 (2026-11-24): Seething Silhouette's "+45% Skill Area while Berserk is active" (record 14801477) at its Berserk share
      // (src/rehan-traits.js), and every held conditional increased Skill Area line no engine reads (src/character-stats.js
      // heldConditionalPoolExtra; the hero modules' derived lines are left out: Rosa's and Rehan's come in above at their own shares).
      ...(lineConditionState.rehan?.combatSkillArea || []).map((item) => ({ source: item.source, value: item.value, text: item.text })),
      // The follower's ally Skill Area buffs (Raging Warcry 2278685 on the Attack tag, Leap Attack 1593589, Momentum Sweep 1033360266; 4.5 T Berserking,
      // user-approved 2026-11-29; src/follower-model.js followerSkillAreaReading): their time average, the record's tags (skillAreaState admits an
      // item only on a skill carrying them) and the schedule from the follower's first cast the loop reads (src/tick-layers.js).
      ...(lineEffects.follower?.skillArea || []).map((item) => ({ source: item.source, value: item.value, text: item.text, tags: item.tags, full: item.full, schedule: item.schedule, follower: true }))],
    held: heldSkillArea,
    // An active Aura's crowd-gated Skill Area (Precise: Domain Expansion's buff 15193 affix 495834240 [10, 5, 20]: gate node 4 "at least P2
    // enemies within P1 m" with calcCountByRarity, attr 6201 mod 3 = P3 × GetEffectScale; proven): the Boss dummy counts as 5 enemies
    // (src/boss-enemy-count.js), so it holds in combat, at the Aura's effect (src/data/skills/aura-scaling-ss13.js skillAreaCrowdPercent;
    // the plain Domain Expansion's [10, 8, 20] does not hold). Combat only: the town panel has no target (line sweep 2026-11-24).
    aura: (aura.entries || []).filter((entry) => activeNames.has(entry.name) && Number(entry.effectiveEffects?.skillAreaCrowdPercent)).map((entry) => ({ source: `Aura: ${entry.name} / Skill Area (at least 5 enemies)`, value: Number(entry.effectiveEffects.skillAreaCrowdPercent), text: `+${Math.round(entry.effectiveEffects.skillAreaCrowdPercent * 10000) / 10000}% Skill Area when there are at least 5 enemies within 10 m (record 495834240 at the Aura's effect; the Boss dummy counts as 5)` }))
  });
  // The state conditional support lines resolve against (src/support-effects.js resolveCondition): the dummy (one enemy, a
  // Boss within 10 m), its curses, the enemy-ailment model's types, the held weapons, movement and distance groups.
  const supportConditions = {
    // Vendetta's own crit has a reader (G2): Erika's Feline Fury (extra triggers or Excess) on the build.
    vendettaCritReader: Boolean(lineConditionState.erikaVendetta?.extraTrigger || lineConditionState.erikaVendetta?.excess),
    // anyCurse: Shackles of Malice: Defile's badge (src/support-chunk8.js curseEffectOnHit) reads a curse on the dummy (2026-11-13).
    cursed: targetCursed, anyCurse: targetCursed, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyAilmentTypeCount: mechanics.enemyAilments.count,
    // The board's Spirit Magus summons (Friend of Spirit Magi's gate; src/origin-of-spirit-magus.js).
    spiritMagusSummons: lineConditionState.spiritMagusSummons || [],
    // Your unit buff set (W9 step 2): the final Blessing pass, the combat pass's held buffs, Blur, the Empower skills, the counts.
    playerBuffs,
    // The dummy's unit buff set: the enemy-ailment model's entries (as `enemyAilments`, no combat-pass Frozen), with the combat pass's crowd
    // control view, held debuffs and levels from the line state's set, and the curses (W8 step 2).
    enemyBuffs: putCurses(copyCombatHolds(mechanics.enemyAilments.set.clone(), lineConditionState.enemyBuffs), { names: targetCursed ? lineConditionState.curseSkillNames || [] : [], cursed: targetCursed, shares: Object.fromEntries([...terrainPartTime].map(([name, entry]) => [name, entry.uptimeExact])) }),
    maxSpellBurst: maxSpellBurstAt(statPool, "supportConditions", modifierTexts),
    // Turmoil Burst's stacks (record 3195285 row 2, trigger 1000303 with no tag: every Spell Burst you consume adds |Δ Spell Burst Charge|
    // stacks of buff 11921, 4 s, cap 6): Σ over the hit pass's Spell-Bursting setups of activations/s × the charge each consumes (null
    // before the hit pass; 4 T Thea audit G6, 2026-11-23).
    spellBurstStacksConsumedPerSecond: hitRateFacts?.bySetup ? [...hitRateFacts.bySetup.values()].reduce((total, facts) => total + (Number(facts?.spellBurstActivationsPerSecond) || 0) * (Number(facts?.spellBurstStacksPerActivation) || 0), 0) : null,
    // Burst Activation's badge (src/support-effects.js): the uses of yours a Spell Burst refill line rolls on (only on a build with one).
    ...(hitRateFacts?.playerUseStreams ? { spellBurstRefill: { usesPerSecond: hitRateFacts.playerUseStreams.reduce((total, stream) => total + stream.usesPerSecond, 0), names: hitRateFacts.playerUseStreams.map((stream) => stream.name) } } : {}),
    singleEnemy: true, weaponTypes: [weaponAttack.mainHand?.weapon ? weaponAttack.mainHand.type : null, weaponAttack.offHand?.weapon ? weaponAttack.offHand.type : null].filter(Boolean),
    moving: conditions.moving, nearTarget: conditions.nearTarget, ...(Number.isFinite(conditions.distantMeters) ? { distantMeters: conditions.distantMeters } : {}),
    // Life lost (Recklessness's "for every 1% Life lost"): the Life state the passive lines read.
    life: lineConditionState.life, lifeLostPercent: lineConditionState.lifeLostPercent, lifeReason: lineConditionState.lifeReason, lifeLostReason: lineConditionState.lifeLostReason,
    // Big Stride's window and Periodic Burst's Mobility use follow these best-case switches (2026-10-14).
    movedRecently: requestedConditions.movedRecently !== false, mobilitySkillUsed: requestedConditions.mobilitySkillUsed !== false,
    // Gear affix batch C (2026-10-22): Empowered Insight's Empower count, Dual Onslaught's Dual Wielding and Attack Focus's Fervor Rating.
    empowerSkillCount: lineConditionState.sageInputs?.empowerSkills?.length || 0, dualWielding: Boolean(lineConditionState.weapon?.dualWielding),
    fervorRating: lineEffects.combat?.buffs?.fervorRating || 0,
    fervorEffectPercent: lineEffects.combat?.buffs?.fervorEffectPercent || 0,
    // Census item #2 supports (src/support-effects.js resolveCensusCondition): Hasten, Aggression, Blessing stacks, Max Mana, Blur, the
    // dummy's Frostbite Rating, the Mark switch and the hit pass's crit hits per setup.
    hasHasten: Boolean(lineEffects.combat?.buffs?.hasHasten), hasAggression: Boolean(lineEffects.combat?.buffs?.hasAttackAggression || lineEffects.combat?.buffs?.hasSpellAggression),
    blessingStacks: Object.fromEntries((blessings.entries || []).map((entry) => [entry.name, entry.stacks || 0])), maxMana: lineConditionState.stats?.maxMana || 0,
    blurActive: Boolean(blurEffects.active), blurRating: blurEffects.rating || 0, frostbiteRating: lineEffects.combat?.debuffs?.frostbiteRating || 0,
    targetMarked: requestedConditions.targetMarked !== false, critHitsBySetup: hitRateFacts?.bySetup || null,
    // Census items #8 / #12: Activation Medium event rates (src/activation-medium-events.js; null before the hit pass).
    // With no Activation Medium that listens to an event on the board (amEventRates false) nothing is measured: every event source
    // then reads No DPS effect (batch 7, 2026-10-28: Activation Medium: Critical Strike / Channel / Lock On claimed Provisional).
    // An Activation Medium: Demolisher on a Warcry or an Empower buff (src/demolisher-events.js): cast on the charges gained, where they run on the loop.
    ...(demolisherEventListener ? { demolisherEvents: hitRateFacts ? Boolean(hitRateFacts.demolisherEvents) : null } : {}),
    amEvents: hitRateFacts?.amEvents || (amEventRates ? null : { sources: [], instructions: [], instructionsPerSecond: 0, listeners: {} }),
    // Vigor Restitution (src/support-effects.js lifeConsumed): the Mana / Life consumption model (src/resource-consumption.js).
    resourceConsumption: lineConditionState.resourceConsumption || null,
    // Condition-unread batch 3 (src/support-effects.js resolveCensusCondition): the crowd control types on the dummy (Befuddle), own buffs
    // pre-built (Rapid Sweep's Gale stacks), the summoner's Command (the Command supports) and the player's hits per second (Calibrate).
    enemyCrowdControl: lineEffects.combat?.crowdControl || [],
    // Wiring audit W6a item 1: the support clauses' crowd control readings (src/combat-states.js), for their badges.
    supportCrowdControl: lineEffects.combat?.supportCrowdControl || [], prebuiltSelfBuffs: true,
    ...(() => { const command = commandAt(statPool, "supportConditions", { list: [...modifierTexts, ...commandSupportLines(setups, activeNames)], reduce: (lines) => commandState(lines, { full: requestedConditions.fullCommand !== false, minionsCrit: Boolean(lineConditionState.minionsCrit) }) }); if (statOracle) observeCommand(statOracle, "supportConditions", [...modifierTexts, ...commandSupportLines(setups, activeNames)], command); playerBuffs.setLevel("Command", command?.points || 0); return { commandPoints: command?.points || 0, commandReason: !command ? "no Command source (\"+N Command per second\")" : !command.full ? "full Command is switched off (condition \"fullCommand\")" : null }; })(),
    // M1 2026-11-30: a Minion's Energy Shield (Synthetic Troop: Force Field's badge) reaches damage only through Moto's Heroic Sacrifice
    // (record 996398784), read while Charge Calling is pressed with the trait picked (src/minion-damage-model.js troopShield).
    troopShieldReader: Boolean(lineConditionState.motoIris?.chargeCalling?.heroic && lineConditionState.motoIris.chargeCalling.pressed),
    playerHitsPerSecond: Number.isFinite(hitRateFacts?.hitsPerSecond) ? hitRateFacts.hitsPerSecond : null,
    // Skill-mechanics census batch 4 (src/support-conditional-batch4.js): a Frost Terra on the board, the stat sheet's Dexterity and Skill Area,
    // the Mana left unsealed, the build's Projectile Quantity and Max Channeled Stacks lines, and each skill's hits per second (hit pass).
    frostTerraOnBoard: setups.some((setup) => setup.name === "Frost Terra" && setup.enabled !== false && activeNames.has(setup.name)),
    // Ice Lances: Permafrost's triggered Frost Terra (src/permafrost-terra.js): its badge reads whether the DoT reaches the dummy.
    permafrostTerra: { blocked: permafrostTerra.blocked },
    dexterity: lineConditionState.stats?.dexterity || 0, skillAreaPercent: skillAreaFields.skillAreaPercent,
    // The build's "+X% additional Skill Area" (record 717307: attr 6201 mod 4, untagged), the combined additional bucket the Skill Area
    // readers' records read (Rampage 553331072 row 2 fromMod 4, Ignition Point 261391040 "bonus and additional bonus"; F4, 2026-11-22).
    ...(skillAreaFields.skillAreaAdditionalFactor !== 1 ? { skillAreaAdditionalFactor: skillAreaFields.skillAreaAdditionalFactor } : {}),
    // Groundshaker: Frequent Quake's lingering fissure (src/support-hit-count-batch5.js): its area lasts 1.5 s × (1 + Skill Effect Duration).
    skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent || 0,
    // Combat-only increased Skill Area the stat sheet leaves out (2026-11-05, Rosa build audit gap 4; records in research/oq-rosa-build-2026-11-04.md §6):
    // Fervor's added base effect at the held Rating × Fervor Effect, and Baptism: Impassive (buff 81934, 6468653: +60%) while Mercury Purged holds it.
    combatSkillArea: skillAreaFields.combatSkillArea,
    manaRemainingPercent: lineConditionState.manaRemainingPercent ?? 100,
    // The global Sealed Mana Compensation: Moon Strike: Lunar Eclipse's own 10% seal (record 972991104, node 130) takes it (two buckets, 2026-11-23).
    sealedManaCompensationPercent: globalSealedManaCompensationPercent,
    // Lunar Eclipse's own seal is in the sealed Mana bucket above (aura.lunarEclipseSeal), so its clause reads the bucket alone.
    lunarEclipseSealInBucket: Boolean(aura.lunarEclipseSeal),
    projectileQuantityBuild: passiveSupportLines(modifierTexts).quantity.reduce((total, line) => total + (Number(line.value) || 0), 0),
    // Every "+N Max Channeled Stacks" wording, the left / right ring's slot line from its slot (2026-11-12, 20 T Mind Control audit G3).
    // Slice 2.3 (TLI_POOL_STATS=pool): the pass pool's selection, compared under oracle.
    maxChanneledStacksBuild: statAt(statPool, "maxChanneledStacks", "supportConditions", { legacy: () => buildMaxChanneledStacks(modifierTexts),
      pooled: () => { const readings = statPool.readLines("maxChanneledStacks", modifierTexts); return { value: maxChanneledStacksFromReadings(readings), readings }; },
      legacyReadings: () => maxChanneledStacksReadings(modifierTexts) }),
    hitsBySkill: hitRateFacts?.hitsBySkill || null,
    // Each modeled hit skill's own presses per second (rate.usesBySource.manual; wiring fix W6b): Willpower's stack gain (record 905178944,
    // trigger 1000074) answers the player's own uses only.
    manualUsesBySetup: hitRateFacts?.manualUsesBySetup || null,
    // A Mobility press that moves you breaks standing still (src/standing-still-break.js): Willpower's damage gate reads it.
    ...(conditions.standStillBroken === true ? { standStillBroken: true } : {}),
    // Census batch 6 (src/minion-sentry-batch6.js): the build's Minions kept out (Mind Control: Enthrall's links).
    minionsOwned: Number(lineConditionState.minionCount) || 0,
    // Dark Gate on the board and its cooldown (Focus Fire's damage buff, buff 11130; src/minion-cores.js darkGateState).
    darkGate: lineConditionState.darkGate || null,
    // Chunk 8 (src/support-chunk8.js): Tangle Surge's activated Tangles, Honed Edge's weapon, Snipe's Aim, the Movement Speed conversions.
    activeTangles: lineConditionState.activeTangles || 0, movementSpeedPercent: lineConditionState.movementSpeedPercent || 0, playerMoveSpeed: lineConditionState.playerMoveSpeed,
    // Vigilant Guard's Vigilance: a Shield held, the uncapped Block Chances and the "Hit or blocked recently" best case.
    shieldHeld: Boolean(lineConditionState.weapon?.shield), blockRaw: lineConditionState.blockChance?.raw || lineConditionState.blockChance || null, damageTakenRecently: lineConditionState.hitRecently !== false,
    twoHanded: Boolean(weaponAttack.twoHanded), weaponBaseDamage: weaponBaseDamage(weaponAttack.mainHand),
    aimOnBoard: setups.some((setup) => setup.name === "Aim" && setup.enabled !== false && activeNames.has(setup.name)),
    hasProfane: Boolean(lineEffects.combat?.buffs?.hasProfane), deteriorationActive: Boolean(lineEffects.combat?.deterioration),
    hasReapSource: modifierTexts.some((line) => /\bReaps? [\d.]+ ?s\b/i.test(String(line.text ?? ""))),
    // Your Reaps per second (the measuring pass; null before it): Thornfield: Sacrifice's Reap gain (src/support-conditional-batch4.js).
    reapsPerSecond: Number.isFinite(hitRateFacts?.reapsPerSecond) ? hitRateFacts.reapsPerSecond : null,
    splitQuantityBuild: modifierTexts.reduce((total, line) => { const match = String(line.text ?? "").replace(/\s+/g, " ").trim().match(/^\+(\d+(?:\.\d+)?) (?:to )?(?:Parabolic Projectile Splits? quantity|(?:Parabolic Projectile )?Split Quantity)$/i); return total + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0)
  };
  // Oracle (§3.1, §3.2, §3.14): the support conditions' Max Spell Burst, the build's Max Channeled Stacks (field 2006050) and the combat
  // Skill Area (the sheet's lines and the combat-only parts) against the record view with your held buffs.
  if (statOracle) {
    const common = { list: modifierTexts, playerBuffs, stats: lineConditionState.stats };
    statOracle.observe("maxSpellBurst", "supportConditions", supportConditions.maxSpellBurst, { ...common, mods: [1, 4, 5], total: "final" });
    statOracle.observe("maxChanneledStacks", "supportConditions", supportConditions.maxChanneledStacksBuild, { ...common, mods: [1], total: "sum" });
    statOracle.observe("skillArea", "supportConditions", (supportConditions.skillAreaPercent || 0) + (supportConditions.combatSkillArea || []).reduce((sum, item) => sum + (Number(item.value) || 0), 0), { ...common, mods: [1, 3, 4], sheet: STAT_ORACLE_INPUTS.get(lineConditionState)?.statTotals ?? null,
      entries: (supportConditions.combatSkillArea || []).map((item) => ({ ...item, mod: 3, model: true, ...(/^Aura: /.test(String(item.source)) ? { buff: String(item.source).replace(/^Aura: /, "").replace(/ \/ Skill Area.*$/, "") } : {}) })), extra: { additional: heldSkillArea.additional } });
  }
  for (const setup of setups) setup.supportEffects = resolveSupportEffects(setup, { ...supportEffectsContext(setup, focusBlessingStacks), conditions: supportConditions });
  restCopies();
  // The Defensive skills' Duration clauses read In calc where src/defensive-buffs.js times their buff (settleDefensiveDurationBadges; Rosa bug
  // report check 2026-12-07), after the clauses' last resolution.
  settleDefensiveDurationBadges(defensiveBuffs, setups);
  // Typed damage taken that a supported skill inflicts on the enemy (Wilting Beam: Dispirit, Flame Jet: Scorched Earth, Burning
  // Shot: Ignition): a derived enemy debuff line every typed "taken" reader uses (skill hits, skill DoTs, ailments), while an
  // active setup whose own damage is modeled carries it. Uptime 1 (provisional; the debuff refreshes while the skill hits).
  const damagingSetupKeys = new Set(damageSources.filter((source) => source.status === "modeled").map((source) => source.setupKey));
  const lateResistanceLines = [];
  const beamFireInfiltration = Boolean(conditions.fireInfiltration && activeNames.has("Scorching Beam"));
  for (const setup of setups.filter((item) => item.enabled !== false && activeNames.has(item.name) && damagingSetupKeys.has(item.setupKey))) {
    // A Fire / Ignite one also joins the Ignite ledger's damage-taken list (and a Fire one the beam's hits), which the collect never saw: Flame
    // Jet: Scorched Earth's buff 10212 (101010552, untagged Fire damage taken), Burning Shot: Ignition's Ignite damage taken (729697600; reach
    // census follow-up 4, 2026-11-25; src/build-mechanics.js addLateTypedTakenLine).
    for (const line of setup.supportEffects?.targetTaken || []) {
      const takenLine = { text: `+${line.value}% additional ${line.typed} Damage taken`, source: `${setup.name}: ${line.support} (enemy debuff; uptime 1, provisional)`, origin: "derived", multiplier: 1 };
      modifierTexts.push(takenLine);
      addLateTypedTakenLine(mechanics, takenLine, activeNames);
    }
    // Chunk 8 (src/support-chunk8.js): Target Projection's Enhanced Mark and Corrosion Focus: Infection, debuffs the skill's hits hold on the dummy.
    // The beam path's own Fire Infiltration (conditions.fireInfiltration, record 885067264) is a held one too: Weakness Infiltration's holder 3410
    // lifts it (reach census follow-up, 2026-11-25), beside the beam's entry and the other skills' copy above.
    const heldInfiltrationTypes = enemyBuffSet(lineConditionState)?.types({ tag: 5200086 }, { stage: "debuff" }) ?? [...(lineEffects.combat?.debuffs?.infiltration || [])];
    const enemyLines = chunk8EnemyLines(setup, { modifierTexts, nearTarget: conditions.nearTarget !== false, usesPerSecond: hitRateFacts?.bySetup?.get?.(setup.setupKey)?.usesPerSecond ?? null, infiltrationTypes: beamFireInfiltration && !heldInfiltrationTypes.includes("Fire") ? [...heldInfiltrationTypes, "Fire"] : heldInfiltrationTypes,
      // The caster's Infiltration Effect, read as the combat pass reads it for the held line (reach census follow-up 3): yours, or 0 for an
      // Infiltration only the follower keeps (its caster's own Effect; reach census follow-up, 2026-11-25).
      // On the beam path the beam's own Fire Infiltration is yours (conditions.fireInfiltration), whatever the follower also keeps.
      infiltrationEffectPercent: (type) => !(type === "Fire" && beamFireInfiltration) && (lineEffects.combat?.debuffs?.followerInfiltration || []).includes(type) ? 0 : infiltrationEffectPercent(modifierTexts, type, { heroId: lineConditionState.heroId }),
      // The follower's part-time Infiltrations (High Voltage, Blazing Meteor: src/follower-model.js `followerInfiltration`), lifted by the
      // holder's 3410 too.
      followerInfiltration: (lineEffects.derived || []).filter((line) => line.followerInfiltration).map((line) => ({ type: line.followerInfiltration, value: Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0, source: line.source })),
      // Medium Penetration's Infiltration Effect taken (the follower's, record 1033360261) on each type: its factor, which the share's 3410 sums
      // with (reach census third follow-ups, 2026-11-25).
      infiltrationEffectTakenFactor: (type) => (lineEffects.derived || []).filter((line) => line.followerInfiltrationEffectTaken && new RegExp(`^\\+[\\d.]+% additional ${type} Damage taken$`, "i").test(String(line.text))).reduce((factor, line) => factor * (1 + (Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0) / 100), 1) });
    modifierTexts.push(...enemyLines);
    // A Fire share lifting only the beam path's Fire Infiltration (no other held Fire Infiltration under it) waits for the dummy's Ignite on the
    // loop with it (src/tick-layers.js ignitedInfiltrationLayer; reach census third follow-ups, 2026-11-25).
    // Off the beam path the Ignited producer's Fire Infiltration is in the held types; the combat pass marked it the only Fire holder (`offBeam`).
    if (ignitedFireInfiltration && (ignitedFireInfiltration.offBeam || !heldInfiltrationTypes.includes("Fire"))) for (const line of enemyLines.filter((item) => item.infiltrationShare === "Fire" && !item.infiltrationShareBeside)) ignitedFireInfiltration.lines.push({ source: line.source, text: line.text, value: Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0 });
    lateResistanceLines.push(...enemyLines.filter((line) => line.resistanceTypes));
    // An untagged enemy damage-taken debuff (Path of Flames: Spontaneous Combustion, buff 10155: attr 5720 mod 4, no tag; 8 T Thornfield audit G3,
    // 2026-11-13) lands after the last mechanics pass: the DoT / ailment damage-taken bucket and the beam's hits take it here, as Deepened Curse's.
    for (const line of enemyLines.filter((item) => item.allDamageTaken)) addLateDamageTakenLine(mechanics, line, activeNames, { intake: lineIntake });
    // An Infiltration's Effect share (Weakness Infiltration, record 326961760: the holder's 3410 on the Infiltration tag) reaches the Ignite
    // beside its held Infiltration line (reach census gap 4, 2026-11-25; src/build-mechanics.js addLateInfiltrationShare).
    for (const line of enemyLines.filter((item) => item.infiltrationShare)) addLateInfiltrationShare(mechanics, line, { beamFireInfiltration });
  }
  for (const { line, timed } of areaDebuffLines(hitRateFacts?.areaDebuffs)) {
    modifierTexts.push(line);
    if (line.allDamageTaken) addLateDamageTakenLine(mechanics, line, activeNames, { intake: lineIntake });
    else addLateTypedTakenLine(mechanics, line, activeNames);
    (lineEffects.combat.timedEffects ||= []).push(timed);
  }
  // Thornfield: Sacrifice's stacks on the clean dummy (8 T Thornfield audit G2, 2026-11-13; src/support-conditional-batch4.js sacrificeStacks):
  // every gain renews all of them (buff 11762's refresh rule 1). The self-damage gains need no event on the dummy (your Terra's True Damage), so with
  // own buffs built before engaging they are held at engagement, at the cap where they alone renew them: no part then. Otherwise (own buffs not
  // pre-built, or only Reaps of yours gaining them: the 2026-11-02 rule for a buff gained only from the dummy) they build from 0, every gain so far,
  // up to the held level. A timed own-buff part on the skill's DoT (fixed at each application, so the Reaps settle it), sustained the ledger's.
  for (const setup of setups.filter((item) => item.enabled !== false && activeNames.has(item.name))) {
    for (const clause of (setup.supportEffects?.clauses || []).filter((item) => item.condition === "sacrificeStacks" && item.active && item.sacrifice)) {
      // The self-damage gains come from the cast Terra's area (a skill use), so the stacks start at 0 at engagement (skill-built buffs start at 0,
      // user rule 2026-12-17; they were held at engagement with own buffs pre-built).
      const { lifeStacksPerSecond, reapStacksPerSecond, factor, perStackPercent } = clause.sacrifice;
      const sustained = factor - 1, rate = lifeStacksPerSecond + reapStacksPerSecond;
      const level = (time) => Math.min(sustained, (1 + perStackPercent / 100) ** (rate * time) - 1);
      const points = [[0, level(0.5 / 30)]];
      for (let frame = 1; points.at(-1)[1] < sustained; frame += 1) points.push([frame / 30, level((frame + 0.5) / 30)]);
      const source = `${setup.name}: ${clause.support}`;
      (lineEffects.combat.timedEffects ||= []).push({ id: `sacrifice:${setup.setupKey}`, label: `${source} stacks`, source, text: clause.text, target: "self", toggle: false, enabled: true, active: true, provisional: true,
        parts: [{ type: null, reach: "dot", keys: [`skill:${setup.setupKey}`], percent: 100, schedule: { kind: "steps", points, sustained } }] });
    }
  }
  // Empower Skill effects on the build's other damage (src/empower-effects.js; frost-terra audit 2026-10-13): Ice Bond's
  // Euphoria and a skill's hit debuff (Blizzard), scaled by Empower Effect. A hit debuff shared here leaves that skill's own
  // hit ledger (it reads the shared line like every other source).
  const empowerEffects = resolveEmpowerEffects({ setups, activeNames, damagingSetupKeys, hitProfiles: new Map(skillHitSources.map((source) => [source.setupKey, source.profile])), modifierTexts, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null, context: empowerBuffContext, warcriesOnCooldown: requestedConditions.warcriesOnCooldown !== false, itemSkillLevel });
  // The Empower / Warcry buff lines (src/empower-buffs.js) joined the build before the line effects (empowerEarly, so the beam and DoT
  // ledgers read them, as a gear line); the other Empower effects (Ice Bond, hit debuffs) join here. Burst of Anger's Attack Aggression
  // adds nothing when the build already holds Attack Aggression (src/combat-states.js). Their Cast Speed joins the character's.
  modifierTexts.push(...empowerEffects.lines.filter((line) => !(line.empowerBuff || line.warcryBuff)));
  putEmpowerBuffs(playerBuffs, { skills: lineConditionState.sageInputs?.empowerSkills || [], entries: empowerEffects.entries });
  // A debuff a skill's own record puts on the dummy when it hits, scaled by that skill's own Effect lines (6 T Corrosive Throw G2, user decision
  // 2026-11-20; src/skill-hit-debuffs.js): Shadow Shot: Eradicate's buff 11200, "+10% additional Erosion Hit Damage taken" × (1 + Well-Fought
  // Battle's 3 × 13.75%) × (1 + its +198% additional Empower Effect). Held at min(1, duration ÷ use interval); from the skill's first hit in the
  // windows and the 60 s recount (an enemy timed part).
  const skillHitDebuffs = resolveSkillHitDebuffs({ statReader: statPool, ...(statOracle ? { statPool: statOracle } : {}), setups, activeNames, damagingSetupKeys, modifierTexts, bySetup: hitRateFacts?.bySetup ?? null, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent, hitTypes: new Map(skillHitSources.map((source) => [source.setupKey, sourceDealtTypes(source, dealtBySetup)])) });
  if (skillHitDebuffs.lines.length) {
    modifierTexts.push(...skillHitDebuffs.lines);
    (lineEffects.combat.timedEffects ||= []).push(...skillHitDebuffs.timedEffects);
  }
  if ((ownCombatHeld(playerBuffs) ?? lineEffects.combat?.buffs)?.hasAttackAggression) for (let index = modifierTexts.length - 1; index >= 0; index--) if (modifierTexts[index].empowerBuff && /: Attack Aggression \(/.test(String(modifierTexts[index].source))) modifierTexts.splice(index, 1);
  for (const line of empowerEarly.lines.filter((item) => item.kind === "speed" && /^\+[\d.]+% Cast Speed$/.test(item.text))) { const value = Number(line.text.match(/^\+([\d.]+)%/)?.[1]) || 0; lineEffects.castSpeed.increasedPercent += value; lineEffects.castSpeed.sources.push(markCastSpeedSource({ source: line.source, text: line.text, value, origin: "derived" }, "empowerBuff")); }
  for (const source of skillHitSources) if (empowerEffects.sharedDebuffSetupKeys.has(source.setupKey)) source.profile = { ...source.profile, selfDebuffTaken: [] };
  // The main skill's active conditional support lines on the beam hit ledger and the Ignite ledger (the main skill's
  // ailments), like its other "additional damage for the supported skill" lines (src/build-mechanics.js).
  // Census item #2 build-wide support buffs (src/support-buff-effects.js): Empowered Element, Gladiator's Roar, Psychic Surge.
  // Empowered Element's "while the supported skill lasts" (record 446081152 node 292) at that skill's uptime (census C11, 2026-11-15):
  // an Empower buff's steady uptime (the entries above), Aim's; a trait skill has none here (its module resolves after the hits: held).
  const supportSkillUptime = (setup) => {
    if (setup.name === "Aim" && aim) return { uptime: aim.active ? (Number(aim.uptimePercent) || 0) / 100 : 0, reason: aim.active ? `Aim up ${Math.round((Number(aim.uptimePercent) || 0) * 100) / 100}% of the time (src/aim-model.js)` : "Aim inactive" };
    const entry = (empowerEffects.entries || []).find((item) => item.setupKey === setup.setupKey && !item.superseded && !item.item && Number.isFinite(Number(item.uptime)) && item.kind !== "euphoria" && item.kind !== "debuff");
    return entry ? { uptime: Number(entry.uptime), reason: `${setup.name}'s buff up ${Math.round(Number(entry.uptime) * 10000) / 100}% of the time (src/empower-buffs.js)` } : null;
  };
  const supportBuffs = resolveSupportBuffs({ setups, activeNames, ...(skillUse.any ? { skillUseFor: (setup) => skillUse.never.has(setup.setupKey) ? { mode: "never" } : skillUse.every.has(setup.setupKey) ? { mode: "every", seconds: skillUse.every.get(setup.setupKey) } : null } : {}), mobilitySkillUsed: requestedConditions.mobilitySkillUsed !== false, hitRateFacts: hitRateFacts?.bySetup || null, uptimeFor: supportSkillUptime, cooldownFor: (setup) => { const profile = inferDamageProfile(setup); return (profile ? skillHitTiming(profile)?.cooldownSeconds : null) ?? 0; } });
  modifierTexts.push(...supportBuffs.lines);
  // Their Attack Speed reaches the weapon model (Eye of the Gale, wiring fix W6b): the weapon pass above ran before these lines.
  const agilityLinesForSupportBuffs = agilityWeaponLines();
  if (supportBuffs.lines.some((line) => /Attack Speed$/.test(String(line.text)))) weaponAttack = calculateWeaponAttack({ equipment, disabledSlots: state.disabledEquipmentSlots, modifierTexts: [...modifierTexts, ...weaponSpeedLines, ...agilityLinesForSupportBuffs], intake: lineIntake, speedPool: speedListHandle(statPool, "weapon:supportBuffs", { producers: weaponProducers(agilityLinesForSupportBuffs, supportBuffs.lines) }) });
  if (speedOracle && supportBuffs.lines.some((line) => /Attack Speed$/.test(String(line.text))) && weaponAttack.mainHand?.weapon) observeWeapon("weapon:supportBuffs", weaponAttack, { list: modifierTexts, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
  // Their Cast Speed (Eye of the Gale's additional Attack and Cast Speed, wiring fix W6b) joins the cast-rate ledger, as Periodic Burst's.
  for (const line of supportBuffs.lines) { const speed = String(line.text).match(/^\+([\d.]+)% (additional )?Cast Speed$/); if (!speed) continue; const value = Number(speed[1]); if (speed[2]) lineEffects.castSpeed.additionalPercents.push(value); else lineEffects.castSpeed.increasedPercent += value; lineEffects.castSpeed.sources.push(markCastSpeedSource({ source: line.source, text: line.text, value, additional: Boolean(speed[2]), origin: "derived" }, "combatBuff")); }
  // Census batch 6 (src/minion-sentry-batch6.js): Modularization: Cluster's Minion Damage per Minion, Sever's summoner damage and Plague
  // Source's Origin of Erosion as derived build lines; Wicked's Spirit Magus effects reach the Minion pass (batch6MinionContext).
  const batch6Build = batch6BuildLines({ setups, activeNames, originEffectFactor: originEffectFactor(modifierTexts).factor, minionCountFor: (setup) => { const key = inferDamageProfile(setup)?.minionKey; return key && MINION_PROFILES[key] && !copies.restingReason(setup.setupKey) ? minionCountOut(MINION_PROFILES[key], copies.countLevel(setup.setupKey, setup.effectiveLevel ?? 20), modifierTexts, { troopMaxMinions: (requestedConditions.troopMaxMinions ?? requestedConditions.moduleMaxMinions) !== false, halveTroops: Boolean(troopHalvingSource({ setups, activeNames })) }) : 0; } });
  modifierTexts.push(...batch6Build.lines);
  // These lines land after the last mechanics pass: the ledgers that read the collected object take them here.
  for (const line of [...lateResistanceLines, ...supportBuffs.lines, ...batch6Build.lines]) addLateMechanicsLine(mechanics, line, { intake: lineIntake });
  // Indifference's player half (2 T Whirlwind audit G2, user-approved 2026-11-22): record 759880384's untagged attr 5719 mod 4 write (clamp(0,
  // remaining Energy ÷ 5, 50), linear) is your additional damage, so it reaches every path the write reaches. The beam's hit ledger and the
  // Ignite ledger (and the ailments built on it) already read it from the core lines (src/scorching-beam-hit.js, src/theoretical-sources.js),
  // so it joins the build lines the skill hits and skill DoTs read and not the mechanics' beam / Ignite buckets (addLateMechanicsLine). The
  // Minion half is the Minion model's (indifferenceMinion below). The remaining Energy is the board's (src/engine.js allocateSkillEnergy).
  {
    const coreValue = coreTalents.lines.find((line) => line.source === "Indifference")?.value || 0;
    // Slice 4c (TLI_POOL_INTAKE=pass): the value is the record's untagged runtime write (GetCostValue, the provider above), evaluated with
    // the pass's facts, where the intake sees exactly one such write and the core model is active; it is pushed only where the core model
    // pushes it today, at the same place and with the same text and flag. Otherwise (a belt blend's "[Indifference] …" grant, which binds no
    // record: build-10t-iris2-erosion-magus; several copies; a value that is not ===) the core model's value is kept (counted as a fallback).
    // Pass and shadow alike (step 2 slice 2.0c retired "call").
    const value = (() => {
      if (!coreValue) return coreValue;
      const player = lineIntake.dynamic.filter((item) => item.affixId === 759880384 && item.unit === "player" && !item.tags);
      const intake = coreNames.has("Indifference") && player.length === 1 ? lineIntake.dynamicValue(player[0]).value : null;
      if (intake !== coreValue) { noteSwitch("indifferenceFallback"); return coreValue; }
      noteSwitch("indifferencePool");
      return intake;
    })();
    if (value) modifierTexts.push({ text: `+${value}% additional damage`, source: "Indifference core (+1% additional damage per 5 remaining Energy, up to +50%; game record 759880384, its untagged write)", origin: "derived", multiplier: 1, indifference: true });
    // Slice 4a shadow (TLI_POOL_INTAKE=shadow): each of the record's runtime-valued writes, evaluated with the pass's facts, against the core
    // model's value (src/core-talent-model.js; 0 when it pushes no line; `coreValue`, not the selected `value`). A side channel
    // (lineIntakeShadowReport), never the result.
    if (intakeMode() === "shadow") {
      const writes = lineIntake.dynamic.filter((item) => item.affixId === 759880384);
      for (const write of writes) reportStepShadow("facts", { label: "Indifference", line: write.line, field: `indifference:${write.tags ? "minion" : "player"}`, legacy: coreValue, intake: lineIntake.dynamicValue(write).value, nonEmpty: true });
      // The core model's value with no record write in the pass list (a core the intake does not see), or more than one copy's pair.
      // A finding, listed apart (lineIntakeShadowFindings): the value comparison above holds only where the intake sees the record.
      if ((coreNames.has("Indifference") ? 2 : 0) !== writes.length) noteStepFinding("facts", { label: "Indifference", field: "indifference:writes", detail: { coreActive: coreNames.has("Indifference"), writes: writes.length, lines: modifierTexts.filter((line) => /remaining Energy/i.test(String(line?.text ?? "")) && !line.indifference).map((line) => ({ source: line.source, origin: line.origin, text: line.text })) } });
    }
  }
  // Census item #2 typed bodies on the Scorching Beam main (Blazing Scorch's Fire part): its Fire hits and Ignite.
  for (const line of (ledgerMain?.name === "Scorching Beam" ? ledgerMain.supportEffects?.conditionalAdditional || [] : []).filter((item) => item.active && item.typedParts && ["In calc", "Provisional"].includes(item.status))) {
    for (const part of line.typedParts.filter((item) => item.typed === "Fire" && item.value)) {
      const text = `${part.value >= 0 ? "+" : ""}${part.value}% additional Fire Damage (${line.text}) — ${line.conditionText}`;
      mechanics.hit.push({ source: line.source, bucket: "additional", percent: part.value, text });
      mechanics.ignite.additional.push({ source: line.source, text, value: part.value, category: "Additional damage", condition: line.conditionText });
    }
  }
  for (const line of (ledgerMain?.supportEffects?.conditionalAdditional || []).filter((item) => item.active && item.appliedValue && !item.triggeredOnly)) {
    if (ledgerMain.name === "Scorching Beam" && SCORCHING_BEAM_DEDICATED_SUPPORTS.has(line.support)) continue;
    const text = `${line.text} — ${line.conditionText}`;
    mechanics.hit.push({ source: line.source, bucket: "additional", percent: line.appliedValue, text });
    // A hit-only line (Recklessness, game recipe 506943104) stays off the main skill's ailments.
    if (!line.hitOnly) mechanics.ignite.additional.push({ source: line.source, text, value: line.appliedValue, category: "Additional damage", condition: line.conditionText });
  }
  // Overly Modified on Scorching Beam (chunk 4, 2026-11-01): the beam is a non-Sentry Active skill, so game record 734641's −50% is on its
  // hits and on the Ignite it inflicts, as on any other skill's (src/ailment-applications.js); Reaps settle the scaled DoT.
  const beamOverly = overlyModified && activeNames.has("Scorching Beam") ? overlyModifiedLine(overlyModified, setups.find((setup) => setup.name === "Scorching Beam")) : null;
  if (beamOverly) {
    mechanics.hit.push({ source: beamOverly.source, bucket: "additional", percent: beamOverly.value, text: beamOverly.text });
    mechanics.ignite.additional.push({ source: beamOverly.source, text: beamOverly.text, value: beamOverly.value, category: "Additional damage", condition: "Overly Modified, on the cast" });
  }
  // Juggernaut (core audit B4, src/combat-states.js): the enemy's Armor drop. The beam's calibrated cycle already carries the
  // dummy's 30% non-Physical Armor (src/target-hit-mitigation.js), so its Fire hits take the ratio of the Armor factors.
  // The follower's Armor shreds (src/follower-model.js enemyArmourWithFollower, census item #10) join it: one Armor on every hit's target.
  const juggernaut = enemyArmourWithFollower(lineEffects.combat?.enemyDebuffCores?.juggernaut?.active ? lineEffects.combat.enemyDebuffCores.juggernaut : null, lineEffects.follower);
  if (juggernaut && activeNames.has("Scorching Beam") && juggernaut.nonPhysicalArmourPercent !== level85DummyDefenses.nonPhysicalArmourPercent) {
    const percent = ((1 - juggernaut.nonPhysicalArmourPercent / 100) / (1 - level85DummyDefenses.nonPhysicalArmourPercent / 100) - 1) * 100;
    mechanics.hit.push({ source: juggernaut.source || "Juggernaut (Ethereal Prism core)", bucket: "additional", percent, text: juggernaut.text || `Enemy Armor ×${juggernaut.armourScale} (${juggernaut.stacks} stacks): non-Physical Armor mitigation ${level85DummyDefenses.nonPhysicalArmourPercent}% → ${juggernaut.nonPhysicalArmourPercent}% (provisional)`, types: ["Fire", "Cold", "Lightning", "Erosion"] });
  }
  for (const line of mechanics.pendingPerStack || []) {
    const stacks = Math.min(line.cap ?? Infinity, focusBlessingStacks);
    if (!(stacks > 0)) continue;
    const value = Math.round(line.perStack * stacks * 10000) / 10000;
    const text = `${line.text} × ${stacks} Focus Blessing stacks (blessing model)`;
    mechanics.hit.push({ source: line.source, bucket: "additional", percent: value, text });
    mechanics.ignite.additional.push({ source: line.source, text, value, category: "Additional damage" });
  }
  const beamFinalRateArgs = { speedAdjust, lineSpeed: lineEffects.castSpeed, blessings, ceaselessTide: heroMemories.ceaselessTide, main, talentSlate, equipment: memoryEquipment, pact, aimCastSpeedPercent: aim.averageCastSpeedPercent, speedPool: castRateHandle(statPool, "castRate:beamFinal") };
  beamCastRate = pressedBeamRate(scorchingBeamCastRate(beamFinalRateArgs));
  if (speedOracle && activeNames.has("Scorching Beam")) observeCastRate("castRate:beamFinal", beamFinalRateArgs, beamCastRate, { list: modifierTexts, heroMemories, setup: main, isMain: Boolean(main?.setupKey) && main.setupKey === resolvedMain?.setupKey, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
  // Tendonslicer on Scorching Beam (record 13336589: trigger 1000030 on this skill, P1% chance, a P3 s debuff, attr 57201 on damage from "this
  // skill", the skill's own id at write time; path matrix v2 P4): the beam's hits and the Ignite it inflicts (its DoT record keeps the skill's id,
  // src/ailment-record-tags.js) take it, and so the Reaps that settle that Ignite. Uptime 1 − (1 − P1%)^(events in P3 s), one damage event per
  // beam hit event, its explosions included (a lower bound: its Ignite's ticks also raise 1000030), one damage-taken factor (provisional).
  const beamSelfDebuffFactors = [];
  if (ledgerMain?.name === "Scorching Beam") for (const line of ledgerMain.supportEffects?.selfDebuff || []) {
    const uptime = 1 - Math.pow(1 - Math.min(100, Number(line.chancePercent) || 0) / 100, beamHitEvents(beamCastRate) * (Number(line.durationSeconds) || 0));
    const value = Math.round((Number(line.value) || 0) * uptime * 10000) / 10000;
    if (!(value > 0)) continue;
    const text = `${line.text} — uptime ${Math.round(uptime * 10000) / 100}% at ${Math.round(beamHitEvents(beamCastRate) * 1000) / 1000} beam hit events/s (provisional)`;
    mechanics.hit.push({ source: line.source, bucket: "additional", percent: value, text });
    mechanics.ignite.additional.push({ source: line.source, text, value, category: "Additional damage" });
    beamSelfDebuffFactors.push(1 + value / 100);
  }
  // Other skills' Ignites folded into the beam's ledger (below): their own Cataclysm share (batch 1 2026-10-27), a combat-only entry.
  let igniteOwnAfflictionShare = [];
  const compileFinal = (attemptsPerSecond = beamHitEvents(beamCastRate)) => compileScorchingBeamIgniteSources({ curses, extraSources: { ...mechanics.ignite, reapingAilmentType: beamReapAilmentType(), combatAdditional: [...(mechanics.ignite.combatAdditional || []), ...igniteOwnAfflictionShare], intelligence: mechanics.intelligence, fieryFantasy: coreNames.has("Fiery Fantasy"), chanceToDamage: modifierTexts.filter((line) => CHANCE_TO_DAMAGE.test(String(line.text).trim())) }, blurEffects, blessings, coreTalents, enemyOnTideDamageTakenPercent, tideEffectFactor, waveAriaPercent, idyllPerStackPercent, heroMemories, main, setups, activeNames, talentSlate, equipment, pact: ledgerPact, pactState: state.pacts, aura, igniteLimit, combat: damageCombat, conditions, heroId: state.hero.selectedHeroId, useEffectiveSupportLevels: state.talents.useCapturedRanks === false, reapingApplicationAttemptsPerSecond: attemptsPerSecond, ledgerHook: igniteLedgerHook });
  // The Ignite patch's state-settled writes (src/recipe-ignite-layers.js): recipe lines the text ledger never read whose gate the
  // planner settles as the Trauma / Wilt layers do (target Cursed; both Sealed Mana and Life), and the per-ailment-type power (the
  // dummy's ailment count, as src/ailment-model.js reads it). Set before the final compiles.
  if (ignitePatch) ignitePatch.state = {
    targetCursed,
    sealedLifeAndMana: aura.entries.some((entry) => entry.reservation?.resource === "life") && aura.entries.some((entry) => entry.reservation?.resource === "mana"),
    // The ailment types on the dummy (wiring audit gap 2, 2026-11-03): the one enemy-ailment list (src/enemy-ailments.js), your own types at 1 and
    // those only your Minions keep at their uptime, so a non-beam skill's own Ignite counts too (it was left out: only the beam's did).
    enemyAilmentTypes: Math.max(1, enemyBuffSet(mechanics.enemyAilments)?.count() ?? mechanics.enemyAilments.count),
    // The beam's Ignite: its record ticks only on an Ignited target, so a write gated on the target Ignited (the gear copy 391400 of "+X% Fire
    // Penetration against Ignited enemies"; reach census gap 2) holds for it. Off the beam path the line is src/combat-states.js's derived one.
    targetIgnited: Boolean(activeNames.has("Scorching Beam") && beamIgnites)
  };
  theoretical = compileFinal();
  // Blessings and Blur can change Affliction per second or Reap recovery: re-derive once with the final ledger.
  if (afflictionRating) {
    const settled = resolveAfflictionRating(theoretical);
    if (Math.abs(settled.rating - afflictionRating.rating) > 1e-9) { theoretical = compileFinal(); configured = configuredFor(); }
    afflictionRating = settled;
  }
  // Windwalk (Psychic core): "+60% additional Damage Over Time against enemies with Max Affliction. Lasts for 4 s.
  // Only takes effect once on each enemy": a one-shot window on every DoT (and the Reaps that copy it) from the
  // moment the dummy's Affliction is full (automatic mode: the derived first-full time; manual mode: at once when
  // the configured rating is 100). Window averages and the recount apply it; the sustained figure does not.
  // Magmaskull's "Changes the initially inflicted Affliction to N" (user decision 2026-11-04; src/initial-affliction.js): the first infliction puts
  // the dummy at N, once per fight, so max Affliction comes (100 − N) ÷ rate after engagement; the steady rating is unchanged.
  const initialAfflictionText = initialAfflictionLine(modifierTexts);
  const initialAfflictionAt = (rating) => resolveInitialAffliction(initialAfflictionText, { afflictionOn: conditions.affliction !== false, simulated: Boolean(rating), perSecond: rating?.afflictionPerSecond || 0 });
  const timedDotLayers = [];
  for (const line of modifierTexts) {
    const match = line.text.match(/^\+(\d+(?:\.\d+)?)% additional Damage Over Time against enemies with Max Affliction\. Lasts for (\d+(?:\.\d+)?) s\. Only takes effect once on each enemy$/i);
    if (!match || conditions.affliction === false) continue;
    const initial = initialAfflictionAt(afflictionRating);
    const startSeconds = afflictionRating ? (initial?.status === "In calc" ? initial.firstMaxSeconds : afflictionRating.firstFullSeconds) : (Number(damageCombat.afflictionAverage) >= 100 ? 0 : Infinity);
    if (!Number.isFinite(startSeconds)) continue;
    timedDotLayers.push({ source: line.source, text: line.text, value: Number(match[1]), factor: 1 + Number(match[1]) / 100, startSeconds, durationSeconds: Number(match[2]), category: "Additional damage (timed)" });
  }
  const timedDotWindowFactor = (seconds) => !(seconds > 0) ? 1 : timedDotLayers.reduce((factor, layer) => factor * (1 + (layer.factor - 1) * Math.max(0, Math.min(seconds, layer.startSeconds + layer.durationSeconds) - layer.startSeconds) / seconds), 1);
  const trueFlame = calculateCoreTalents(coreNames, { ignited: theoretical.totals.baseIgniteDamage.max > 0 && theoretical.totals.applicationChancePercent > 0, afflictionRating: conditions.affliction !== false ? damageCombat.afflictionAverage : 0, afflictionEffectPercent: theoretical.ledger.filter(line => line.category === "Affliction effect").reduce((sum, line) => sum + line.value, 0), additionalAfflictionEffectFactor: theoretical.ledger.filter(line => line.category === "Additional Affliction effect").reduce((factor, line) => factor * (1 + line.value / 100), 1) });
  coreTalents.lines.push(...trueFlame.lines.filter(line => line.source === "True Flame"));
  // Affliction-driven Fire hit damage on the generic skill hits (2026-10-28; src/affliction-fire-hits.js, game recipes 863429 / 16021013):
  // the True Flame core and Magmaskull's "Affliction gains an additional effect: +X% additional Hit Fire Damage taken". Per skill the own
  // Cataclysm's additional Affliction effect joins (the theoretical ledger's main-skill Cataclysm line is left out of the shared terms).
  const afflictionFireState = afflictionFireHitState({ modifierTexts, trueFlameCore: coreNames.has("True Flame"), ignited: enemyBuffSet(mechanics.enemyAilments)?.holds("Ignite") ?? mechanics.enemyAilments.types.some((type) => type.name === "Ignite"),
    afflictionRating: conditions.affliction !== false ? Number(damageCombat.afflictionAverage) || 0 : 0,
    // A draining rating (research/affliction-negative-rate-2026-12-19.md): the share of frames the dummy has Affliction, for Magmaskull's line.
    ...(conditions.affliction !== false && afflictionRating?.walk ? { afflictionHeldShare: afflictionRating.walk.positiveFraction } : {}),
    // The share at Max Affliction, for Magmaskull's corroded Max Affliction line (record 3968477; F2 of the SS20 Frost Terra audit).
    afflictionAtMaxShare: maxAfflictionShareFor(theoretical),
    afflictionEffectIncreasedPercent: theoretical.ledger.filter((line) => line.category === "Affliction effect").reduce((sum, line) => sum + line.value, 0),
    additionalAfflictionEffect: theoretical.ledger.filter((line) => line.category === "Additional Affliction effect" && !/Cataclysm/.test(String(line.source))).map((line) => ({ source: String(line.source), value: line.value })),
    ignitedBy: { followerSources: othersIgnite.followerSources, minionShare: othersIgnite.minionShare } });
  // The beam's added flat damage by type (batch 7 damage fixes 2026-10-28; src/scorching-beam-added-damage.js): Fire joins the beam's
  // packets; every other type (the Added Cold / Physical / Lightning / Erosion Damage supports at their stone values, and those types added
  // to Spells) is its own hit part after the conversions the generic skill hits apply (the beam's supports and the build's passive lines),
  // with its own ledger (src/scorching-beam-hit.js typed) and dummy mitigation below. Added damage reaches Ignite's base only through a node-381 line (igniteBaseSettle).
  const beamAddedDamage = scorchingBeamAddedDamage({ main, equipment, slates: slate.setup, equippedSlateIds: equipped, talents: talent.setup, pacts: state.pacts, stats: lineConditionState.stats });
  // Magmaskull's two Affliction hit lines on the Scorching Beam's hits (per-path badge check F1, user-approved 2026-11-30;
  // research/per-path-badge-check-2026-11-30.md): record 16021013 (trigger 1000031, mine [Hit 5000003]; node 184, the target holds buff 400;
  // node 101 attr 5107 Fire damage mod 4 = GetMaxMin(0, p0 × the Affliction Effect terms, p1)) and record 3968477 (node 101 attr 5107 mod 4 = p0,
  // mine [Hit], others [state 4000900 Max Affliction]) write additional Fire damage on any hit of yours against such a target, the beam's
  // packets included, as they reach every other Fire hit. The beam's Affliction Effect terms are the beam ledger's own (its Cataclysm
  // included), the set the beam's True Flame reads; True Flame itself reaches the beam through the core model (src/core-talent-model.js), so
  // only the two Magmaskull keys are added here, one additional factor each on the Fire packets (typed added parts of another type are left out),
  // as model entries (no line text, so the recipe placement keeps them as computed here).
  const beamAfflictionFire = activeNames.has("Scorching Beam") && (afflictionFireState.magmaskull.length || afflictionFireState.maxAffliction?.length)
    ? afflictionFireHitLines({ ...afflictionFireState, trueFlameCore: false, additionalAfflictionEffect: theoretical.ledger.filter((line) => line.category === "Additional Affliction effect").map((line) => ({ source: String(line.source), value: line.value })) }, { label: "Scorching Beam" })
    : null;
  // The beam's supports whose line writes one damage type other than Fire ("up to +X% additional Erosion Damage", Passivation, record 201178;
  // "+X% additional Cold Damage for the supported skill"): the Fire packets never take them, the beam's added-damage part of that type does, as a
  // skill hit's part of the type (model entries by type, src/scorching-beam-hit.js). Hits only: the beam's Ignite is Fire.
  const beamTypedSupportClauses = activeNames.has("Scorching Beam") && main?.name === "Scorching Beam" ? (main.supportEffects?.clauses || []).filter((clause) => ["additional", "conditionalTyped"].includes(clause.family) && ["Physical", "Cold", "Lightning", "Erosion"].includes(clause.typed) && clause.value) : [];
  const beamTypedSupportHit = beamTypedSupportClauses.map((clause) => ({ source: `Support: ${clause.support}`, bucket: "additional", percent: clause.value, types: [clause.typed] }));
  const beamAfflictionFireHit = (beamAfflictionFire?.lines || []).map((line) => ({ source: line.source, bucket: "additional", percent: Number(line.text.match(/^([+-]?[\d.]+)%/)[1]), types: ["Fire"] }));
  const beamTypedAdded = activeNames.has("Scorching Beam") ? beamAddedTypedParts(beamAddedDamage, { conversions: [...(main?.supportEffects?.conversion || []), ...passiveSupportLines(modifierTexts).conversion], noConversion: Boolean(trinityState(modifierTexts)?.noConversion) }) : [];
  const hitModifiers = scorchingBeamHitModifiers({ modifierTexts, beamActive: activeNames.has("Scorching Beam"), typedScopes: beamTypedAdded.map((part) => ({ key: part.key, types: part.chain })), recipeState: { targetCursed, sealedLifeAndMana: aura.entries.some((entry) => entry.reservation?.resource === "life") && aura.entries.some((entry) => entry.reservation?.resource === "mana") }, extraSources: beamAfflictionFireHit.length || beamTypedSupportHit.length ? [...mechanics.hit, ...beamAfflictionFireHit, ...beamTypedSupportHit] : mechanics.hit, intelligenceAdjustment: mechanics.intelligence, blurEffects, curses, blessings, aim, coreTalents, enemyOnTideDamageTakenPercent, tideEffectFactor, waveAriaPercent, idyllPerStackPercent, heroMemories, main, talentSlate, equipment, pact, aura, heroId: state.hero.selectedHeroId, conditions, idyllStacks: damageCombat.idyllStacks, fireInfiltrationPercent: damageCombat.fireInfiltrationPercent });
  const levelFactor = main.effectiveLevel >= 20 ? skillLevelDamageMultiplier(main.effectiveLevel) / skillLevelDamageMultiplier(20) : 1;
  // The beam's strikes count only while its setup is on the board and counted (activeNames, the test every beam reader uses): an absent or
  // disabled beam keeps its echoed cast rate but adds no crit events to the ailments' recent-crit readers (ailmentCrit below) and no strikes to
  // the Nether King recent-strike stacks (conditionalSources), which an inactive beam's 5 casts a second had fed (3 T Berserking audit §10).
  const beamCritical = scorchingBeamCritical({ critAdjust, main, talentSlate, equipment: memoryEquipment, pact, modifierTexts, fireResistanceTotalPercent: resistances.entries.find((entry) => entry.element === "Fire")?.total || 0, castsPerSecond: activeNames.has("Scorching Beam") ? beamHitEvents(beamCastRate) : 0, targetHasAilment: canIgnite || (enemyBuffSet(mechanics.enemyAilments)?.count() ?? mechanics.enemyAilments.count) > 0, speedPool: spellCritHandle(statPool, "crit:beam") });
  // "+X% Critical Strike Damage against enemies affected by Ailments" (Warlock (3,4) and its copies) on the beam's own hits (per-path badge check
  // F3, user-approved 2026-11-30; research/per-path-badge-check-2026-11-30.md §3.5): the beam's crit read the town figure
  // (beamCritical.criticalDamagePercent), which leaves the conditional sources out, while the ailment readers and the generic skill hits take
  // them (combatCriticalDamagePercent). Only this line joins the beam's hits (the recent-strike stacks in the same list are another reading),
  // at the share of time the dummy holds an Ailment (the unit buff set's Ailment group, every inflicter; the beam's own Ignite holds it whole).
  const beamAilmentCrit = (() => {
    const sources = (beamCritical.conditionalSources || []).filter((item) => item.stacks == null && /^\+[\d.]+% Critical Strike Damage against enemies affected by Ailments$/i.test(String(item.text || "")));
    if (!sources.length) return null;
    const set = enemyBuffSet(mechanics.enemyAilments);
    const share = set ? Math.max(0, Math.min(1, set.share("Ailment"))) : 1;
    const value = sources.reduce((sum, item) => sum + item.value, 0) * share;
    return value ? { percent: value, share, sources: sources.map(({ source, text, value: full }) => ({ source, text, value: full })) } : null;
  })();
  const beamCriticalDamagePercent = beamCritical.criticalDamagePercent + (beamAilmentCrit?.percent || 0);
  if (speedOracle && activeNames.has("Scorching Beam")) observeSpellCrit("crit:beam", main, beamCritical, { list: modifierTexts, heroMemories, isMain: Boolean(main?.setupKey) && main.setupKey === resolvedMain?.setupKey, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
  const hasSealedLife = aura.entries.some((entry) => entry.reservation?.resource === "life") && aura.entries.some((entry) => entry.reservation?.resource === "mana");
  const ailmentChanceFromAuras = aura.entries.filter((entry) => activeNames.has(entry.name)).reduce((sum, entry) => sum + (entry.effectiveEffects?.ailmentChancePercent || 0), 0);
  const ailmentDurationFromAuras = aura.entries.filter((entry) => activeNames.has(entry.name)).reduce((sum, entry) => sum + (entry.effectiveEffects?.ailmentDurationPercent || 0), 0);
  const ailmentTargets = { trauma: 0, wilt: damageCombat.targetErosionResistancePercent ?? 30 };
  const ailmentDraft = Object.fromEntries(Object.keys(ailmentTargets).map((key) => [key, hasAilmentBase(key, modifierTexts)]));
  const enemyAilmentTypes = Math.max(1, enemyBuffSet(mechanics.enemyAilments)?.count() ?? mechanics.enemyAilments.count);
  // Extra Beams (Scattershot Beam "+2 additional Beams", "+N Beams" lines): every Beam hits the dummy, after the first at
  // the skill's Shotgun falloff, each later Beam keeping 30% (the text's 70% is the share lost; src/scorching-beam-base-hit.js
  // scorchingBeamShotgunFactor; Iris Scattershot run B,
  // 2026-10-12). On Selena the Bard delivery scales its measured residual with the native cycle, so with it.
  const beamCount = 1 + (main.supportEffects?.quantity || []).filter((item) => item.kind === "beams").reduce((total, item) => total + item.value, 0)
    + modifierTexts.reduce((total, line) => { const match = String(line.text).match(/^\+(\d+) Beams?$/i); return total + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0);
  // Mark on the dummy (src/mark-effect.js; 2026-10-14): a build with a Mark source keeps the dummy Marked (best case, the
  // targetMarked switch); its "+10% additional Critical Strike Damage taken" × (1 + Mark Effect) joins every hit's crit share
  // (Scorching Beam's beam and explosion packets too: `beamCritOnlyFactor`; settled after the hits, the beam included).
  // Erika's Artificial Moon (src/erika-wind-stalker.js windStalkerMoonMark; 2026-10-14): a Mark source and +30% Mark Effect while Stalker is held.
  const markState = resolveMark({ modifierTexts, enabled: requestedConditions.targetMarked !== false, nearTarget: conditions.nearTarget !== false, ...(() => { const moon = windStalkerMoonMark(lineConditionState.windStalker) || {}; return empowerEffects.markSources.length ? { ...moon, extraSources: [...(moon.extraSources || []), ...empowerEffects.markSources] } : moon; })() });
  const beamCritOnlyFactor = (beamCritical.critOnlyFactor ?? 1) * (markState.critOnlyLine ? 1 + markState.critOnlyLine.value / 100 : 1);
  // The typed added parts' dummy mitigation relative to the Fire packets (the 49% packet coefficient is the dummy's 30% non-Physical Armor ×
  // 30% Fire Resistance; every consumer scales the cycle by the Fire Resistance's change from 30%): a Cold / Lightning / Erosion part's
  // resistance after its penetration (src/build-mechanics.js penetration.allTypes) over Fire's; Physical has no resistance and meets the
  // dummy's Physical Armor (50%, or Juggernaut's / the follower's lowered Armor). A part whose final type a "You can only deal X Damage"
  // core removes deals 0 (src/damage-type-restriction.js). Armor DMG Mitigation Penetration is not read on the beam (provisional).
  const beamFireResistanceFactor = Math.max(0, 1 - (ignitedResistance.hitPercent - (mechanics.penetration?.firePercent || 0)) / 100);
  const beamTypedParts = beamTypedAdded.map((part) => {
    const ledger = hitModifiers.typed?.[part.key];
    const penetrationPercent = mechanics.penetration?.allTypes?.[part.type]?.percent || 0;
    const resistancePercent = part.type === "Physical" ? 0 : part.type === "Fire" ? ignitedResistance.hitPercent : (damageCombat[`target${part.type}ResistancePercent`] ?? level85DummyDefenses[`${part.type.toLowerCase()}ResistancePercent`] ?? 30);
    const armourPercent = part.type === "Physical" ? Math.max(0, Math.min(80, juggernaut?.armourPercent ?? level85DummyDefenses.armourPercent)) : null;
    const actual = part.type === "Physical" ? 1 - armourPercent / 100 : Math.max(0, 1 - (resistancePercent - (part.type === "Fire" ? (mechanics.penetration?.firePercent || 0) : penetrationPercent)) / 100);
    const targetFactor = !(beamFireResistanceFactor > 0) ? 0 : part.type === "Physical" ? actual / ((1 - level85DummyDefenses.nonPhysicalArmourPercent / 100) * beamFireResistanceFactor) : actual / beamFireResistanceFactor;
    const restricted = Boolean(mechanics.typeRestriction && removesType(mechanics.typeRestriction, part.type));
    return { ...part, damageFactor: restricted ? 0 : ledger?.damageFactor ?? 1, increasedFactor: ledger?.increasedFactor ?? 1, additionalFactor: ledger?.additionalFactor ?? 1, maxDamageFactor: ledger?.maxDamageFactor ?? 1, minDamageFactor: ledger?.minDamageFactor ?? 1, targetFactor, resistancePercent, penetrationPercent: part.type === "Physical" ? 0 : part.type === "Fire" ? (mechanics.penetration?.firePercent || 0) : penetrationPercent, armourPercent, restricted };
  });
  for (const clause of beamTypedSupportClauses) {
    const parts = beamTypedParts.filter((part) => part.chain.includes(clause.typed) && part.damageFactor > 0 && part.targetFactor > 0);
    Object.assign(clause, parts.length ? { status: clause.family === "conditionalTyped" ? "Provisional" : "In calc", reason: `on the beam's ${[...new Set(parts.map((part) => part.chain.join(" → ")))].join(", ")} added-damage hit part only, never its Fire packets or Ignite${clause.family === "conditionalTyped" ? "; full value assumed (the dummy's Life share is not tracked)" : ""}`, consumers: ["scorching-beam"] }
      : { status: "Inactive", reason: `the beam deals no ${clause.typed} damage: its packets and Ignite are Fire, and it has no added ${clause.typed} damage`, consumers: [] });
  }
  // Levels 1–20 read the game rows (config_skill_damage 461 / 462); past 20 the level factor scales the Lv.20 packets.
  // The explosion packet joins the cycle at the Split's cadence (beamExplosions: Immolate's Split 681194 every 3rd use, 2026-12-07; it read
  // "never explodes", bug B5 of 2026-11-04).
  const nativeHitCycle = activeNames.has("Scorching Beam") && main?.effectiveLevel >= 1
    ? scorchingBeamSustainedHits({
      beams: beamCount,
      explodes: beamExplosions.cycleUses > 0,
      explosionCycleUses: beamExplosions.cycleUses || null,
      effectiveLevel: main.effectiveLevel,
      levelFactor,
      damageFactor: hitModifiers.damageFactor,
      maxDamageFactor: hitModifiers.maxDamageFactor,
      minDamageFactor: hitModifiers.minDamageFactor,
      addedFireDamage: beamAddedDamage.raw,
      typedParts: beamTypedParts,
      castsPerSecond: beamCastRate.castsPerSecond,
      criticalChancePercent: beamCritical.criticalChancePercent,
      // Crit-only support lines (Critical Strike Damage Increase) and the Mark weight the crit hits only (B1); never Ignite.
      criticalDamagePercent: (beamCritical.critNoExtraDamage ? 100 : beamCriticalDamagePercent) * beamCritOnlyFactor
    }) : null;
  // Fire penetration ("+X% Fire Penetration", "+X% Elemental and Erosion Resistance Penetration"; build-mechanics.js)
  // lowers the resistance the beam's hits meet; the Ignite ledger applies the same lines through its penetration layer.
  const hitPenetrationPercent = mechanics.penetration?.firePercent || 0;
  const hitTargetFireResistancePercent = ignitedResistance.hitPercent - hitPenetrationPercent;
  // `mitigation` lists the dummy's armour and resistance factors; toTarget applies only the resistance's change from the
  // 30% that the cycle's 49% coefficient already carries (src/target-hit-mitigation.js calibratedBeamTargetFactors).
  const targetMitigation = fireHitMitigation({ fireResistancePercent: hitTargetFireResistancePercent });
  const directHit = { ...hitModifiers, levelFactor, penetrationPercent: hitPenetrationPercent, penetrationSources: mechanics.penetration?.sources || [], beforeResistance: nativeHitCycle?.expectedDps || 0, toTarget: (nativeHitCycle?.expectedDps || 0) * calibratedBeamTargetFactors({ fireResistancePercent: hitTargetFireResistancePercent }).combinedFactor, mitigation: targetMitigation, combatFactor: hitModifiers.ledger.filter((entry) => ["Tide Contact", "On the Tide", "Wave Aria", "Idyll of the Tide", "Entangled Pain", "Scorch", "Fire Infiltration"].includes(entry.source)).reduce((factor, entry) => factor * (1 + entry.percent / 100), 1) };
  directHit.nativeCycle = nativeHitCycle;
  // Pure Heart (Azure Gunslinger; src/pure-heart.js): held at max stacks with an Attack Mobility Skill on the board (mobilitySkillUsed
  // switch); ×1.05 per stack additional Attack Damage on the hits against the Nearby dummy (not ailments).
  // Config → "Skill use" (user decision 2026-11-29): a skill set to Never is no Attack Mobility holder; with every Attack Mobility skill set to
  // "every N s" the stacks follow those presses.
  const pureHeartPresses = (() => {
    if (!skillUse.any) return null;
    const auto = holderSetups.some((setup) => setup.enabled !== false && setup.role !== "support" && (setup.tags || []).includes("Mobility") && (setup.tags || []).includes("Attack"));
    const every = [...skillUse.every].filter(([key]) => skillUse.byKey.get(key)?.attackMobility);
    return auto || !every.length ? null : every.reduce((sum, [, seconds]) => sum + 1 / seconds, 0);
  })();
  const pureHeart = resolvePureHeart({ modifierTexts, setups: skillUse.never.size ? setups.filter((setup) => !skillUse.never.has(setup.setupKey)) : setups, mobilityUsed: requestedConditions.mobilitySkillUsed !== false, nearTarget: conditions.nearTarget !== false, ...(pureHeartPresses !== null ? { pressUsesPerSecond: pureHeartPresses } : {}) });
  // A Mobility skill that is not the Main Skill is pressed for the buff windows it feeds, not nonstop (user decision 2026-11-08;
  // src/press-schedule.js mobilityWindows / mobilityPressInterval), and with the press switch on only for the windows whose buff or line moves
  // a dummy damage figure (user decision 2026-11-23: "only use mobility skills in the damage numbers enough to keep up damage mobility buffs and
  // mobility related damage affixes"; mobilityWindowMovesDamage, judged here from the planner's own readers with the Mobility skill's own
  // damage left out); with none it is not pressed and its own hits and damage over time deal nothing. Its item triggers on Mobility use, and on
  // the first pass a Mobility attack's press interval for its hit model, so the hit pass's facts (Mana consumed, hits and uses per second)
  // already count its presses at that cadence; the second pass reads the same interval from the rotation (pressRotation, `cadence`).
  const pressSwitchOn = requestedConditions[PRESS_SWITCH] !== false;
  // Whether a Mobility trigger's skill deals or boosts damage (the item-trigger classification below: a hit or damage-over-time profile, an
  // Empower buff; a Defensive skill or one with no model does nothing on the dummy).
  const mobilityTriggerDamage = (trigger, line) => {
    const setup = { ...(catalogSkillsByName.get(trigger.name) || {}), name: trigger.name, role: "item-trigger", ...itemSkillLevel(trigger.name, trigger.level, line), supports: [], setupKey: `item-trigger-mobility:${trigger.name}`, instanceId: `item-trigger-mobility:${trigger.name}`, enabled: true };
    const profile = inferDamageProfile(setup);
    if (profile?.engine === "skill-hit" || profile?.engine === "skill-dot" || EMPOWER_BUFF_SPECS[trigger.name]) return { damage: true };
    return { damage: false, damageReason: (setup.tags || []).includes("Defensive") ? `${trigger.name} is a Defensive skill (no damage)` : `${trigger.name} has no modeled damage or buff` };
  };
  // The item triggers on Mobility use: with the switch on a window whatever the presses (they come from these windows: user decision
  // 2026-11-23, so the trigger fires once per its interval once the skill is pressed for it); off, as before (held at the board's Mobility
  // uses at their cooldowns).
  const mobilityItemTriggers = modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).flatMap((line) => {
    const trigger = parseItemTrigger(line.text);
    if (!trigger || trigger.event !== "mobility" || !(trigger.intervalSeconds > 0)) return [];
    // With every Mobility skill set on the Config tab (Skill use; no Auto holder), the trigger fires at most once per its interval and per set press.
    if (skillUse.any && !mobilityHolders.length) { if (requestedConditions.mobilitySkillUsed === false || !mobilityPresses) return []; return [{ name: trigger.name, source: line.source, intervalSeconds: Math.max(trigger.intervalSeconds, 1 / mobilityPresses.usesPerSecond), ...mobilityTriggerDamage(trigger, line) }]; }
    if (pressSwitchOn) return requestedConditions.mobilitySkillUsed === false ? [] : [{ name: trigger.name, source: line.source, intervalSeconds: trigger.intervalSeconds, ...mobilityTriggerDamage(trigger, line) }];
    const event = itemTriggerEvent(trigger, { mobilityUsesPerSecond: boardMobilityUses(setups, requestedConditions, null, skillUse) });
    return event.active ? [{ name: trigger.name, source: line.source, intervalSeconds: event.intervalSeconds ?? trigger.intervalSeconds }] : [];
  });
  // A Blessing the Blessing model holds at max on an event gain (no modeled rate) whose every gain is a skill use, read by the gain line's
  // trigger row (1000074 your uses, 1000069 your casts; src/trigger-rows.js): a press of a Mobility skill whose use fits that row keeps it, so
  // the damage-window rule counts it as a window of that skill (user decision 2026-11-23; the 5 T build's Kismet: Pale Fox "Gains 1 stack(s)
  // of Focus Blessing when using a Non-Main Skill", whose only player-use source there is Groundshaker). Its window is the gap that keeps its stacks
  // (src/press-schedule.js blessingUseWindow: its duration), none when the other uses fitting the row renew it already (the hit pass's player uses
  // where measured, else a hit skill with no cooldown read as covering it and one with a cooldown at 1 ÷ its cooldown). A Blessing with a gain
  // that is no use (hits, crits, being hit, Reaps) stays held by that gain; a Mobility-worded gain is mobilityNeeds' own window.
  // The Blessings as the press windows read them: one the build spends (Agility by a consumption core or a Regain, measured yet or not; Focus by
  // Thea's God's Boon; True Flame Immolation's) is marked `spent`: its window refills it rather than only renewing it (blessingUseWindow).
  const consumption = lineConditionState.consumption || {};
  const agilitySpent = [consumption.agility, consumption.waitingAttack, consumption.regainSpend, consumption.banquet].some((item) => item && item.active !== false);
  const pressBlessings = (blessings?.entries || []).map((entry) => (entry.name === "Agility" && agilitySpent) || (entry.name === "Focus" && lineConditionState.thea?.wisdom?.cycle) || entry.consumptionCycle ? { ...entry, spent: true } : entry);
  const useGainBlessings = !pressSwitchOn ? [] : pressBlessings.filter((entry) => entry.stacks > 0 && entry.layers?.reading === "event").flatMap((entry) => {
    const gains = (entry.gainSources || []).filter((source) => source.available !== false);
    if (!gains.length || gains.some((source) => /Mobility Skill/i.test(String(source.text || "")))) return [];
    const read = gains.map((source) => {
      const text = normalizeLineText(String(source.text || "")).replace(/\s+/g, " ").trim();
      const line = modifierTexts.find((item) => item.origin !== "derived" && normalizeLineText(String(item.text ?? "")).replace(/\s+/g, " ").trim() === text) || { text: source.text, source: source.source, origin: null };
      const rows = (lineTriggerRows(line)?.rows || []).filter((row) => row.trigger === 1000074 || row.trigger === 1000069);
      return { source, rows };
    });
    return read.some((item) => !item.rows.length) ? [] : read.map((item) => ({ entry, ...item }));
  });
  const useEventTags = (item) => setupEventTagIds(item, [], { mainSkill: Boolean(resolvedMain?.setupKey) && item.setupKey === resolvedMain.setupKey });
  // Another skill's player uses per second: the hit pass's (presses, Multistrike repeats, Spell Burst automatic casts) once its hits exist
  // (mobilityOtherUses, set below), else Infinity for a hit skill with no cooldown and 1 ÷ its cooldown otherwise.
  let mobilityOtherUses = null;
  const otherUsesPerSecond = (item) => {
    const measured = mobilityOtherUses?.(item);
    if (Number.isFinite(measured)) return measured;
    // A triggered setup's uses raise 1000060, not a use row's 1000074; a medium that uses the skill (Motionless, Still Attack) leaves them yours.
    if (useTrigger(item, new Set((tangles.setups || []).map((tangle) => tangle.setupKey)))) return 0;
    const cooldown = Number(skillTimingSs13[item.name]?.cooldown) || 0;
    if (cooldown > 0) return 1 / cooldown;
    return skillHitSources.some((source) => source.setupKey === item.setupKey) ? Infinity : 0;
  };
  const useGainWindows = (setup) => {
    if (!useGainBlessings.length) return [];
    const own = useEventTags(setup);
    const out = [];
    for (const { entry, source, rows } of useGainBlessings) {
      if (!rows.some((row) => rowTagsFit(row, own))) continue;
      const text = String(source.text || "");
      const others = setups.filter((item) => item && item.setupKey !== setup.setupKey && item.enabled !== false && activeNames.has(item.name) && item.role !== "support" && setupBoardTab(item) === "skills" && rows.some((row) => rowTagsFit(row, useEventTags(item)))).reduce((sum, item) => sum + otherUsesPerSecond(item), 0);
      const window = blessingUseWindow(entry, text, others);
      if (window) out.push({ kind: "blessing", source: source.source, seconds: window.seconds, label: `${window.label}; "${text}", ${source.source})${others > 0 ? `, the other skills' ${Math.round(others * 10000) / 10000} uses/s beside it` : ""}: ${Math.round(window.seconds * 10000) / 10000} s`, blessing: entry.name, gainText: text });
    }
    return out;
  };
  const mobilityWindowInputs = { periodicBurst: periodicBurst?.entries || [], needs: [...mobilityNeeds(lineEffects.lines || [], pressBlessings, { setups, activeNames, counters: pressSwitchOn && requestedConditions.mobilitySkillUsed !== false }), ...(lineEffects.combat?.arena?.window ? [lineEffects.combat.arena.window] : [])], pureHeart, itemTriggers: mobilityItemTriggers, setupNeeds: useGainBlessings.length ? useGainWindows : null };
  // The readers that decide whether a window moves damage (src/press-schedule.js mobilityWindowMovesDamage), each with the Mobility skill's own
  // damage left out: the player damage the planner models (the beam, the skill hits, skill damage over time, item- and trait-cast hits),
  // Attack hits (Pure Heart), the Movement Speed readers (the Mobility attacks' 75% share, Focus points per metre, Hunting Tempo, the ring's
  // Barrier on Barrier Burst, Wind Stalker, Feline Figure and Wild Lightning, the per-Movement-Speed lines; src/line-coverage.js
  // heldStatLineStatus's list and the per-metre readers) and modeled Minions; a Blessing's stacks by the Blessing model's own status for its
  // gain line (blessings.lineStatus: In calc when its stacks feed something) and its base effect.
  const mobilityMoveCtx = (() => {
    const nameOf = (source) => source.name || source.setup?.name || source.setupKey;
    const hitNames = (self, filter = () => true) => skillHitSources.filter((source) => source.setupKey !== self && filter(source)).map(nameOf);
    const extraDamage = [
      ...modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).map((line) => parseItemTrigger(line.text)).filter((trigger) => trigger?.name && !trigger.unmodeled && !trigger.notOnDummy && trigger.event !== "mobility").map((trigger) => trigger.name),
      ...(lineConditionState.rehan?.burst ? ["Burst (Anger)"] : []),
      ...(lineEffects.hero?.gemma?.coldPulse?.pulsesPerSecond > 0 ? ["Cold Pulse"] : []),
      ...(lineConditionState.thea?.wisdom?.cycle?.periodSeconds > 0 ? ["God's Boon"] : [])
    ];
    const damageReaders = (self) => [...(activeNames.has("Scorching Beam") ? ["Scorching Beam"] : []), ...hitNames(self), ...skillDotSources.filter((source) => source.setupKey !== self).map(nameOf), ...extraDamage];
    const attackReaders = (self) => [...hitNames(self, (source) => skillTagsWithSupportChanges(source.setup?.tags || source.profile?.tags || [], source.setup).has("Attack")), ...(lineConditionState.rehan?.burst ? ["Burst (Anger)"] : [])];
    const movementReaders = (self) => [
      ...hitNames(self, (source) => MOVEMENT_ATTACK_SPEED_SKILLS.has(nameOf(source))).map((name) => `${name} (75% of Movement Speed as Attack Speed)`),
      ...hitNames(self, (source) => Number(source.profile?.focus?.pointsPerMeter) > 0).map((name) => `${name} (Focus Pts per metre)`),
      ...setups.filter((setup) => setup.setupKey !== self && setup.enabled !== false && activeNames.has(setup.name) && (setup.supportEffects?.clauses || []).some((clause) => clause.family === "movementCharges")).map((setup) => `${setup.name} (Hunting Tempo)`),
      ...(resolvedMain?.name === "Barrier Burst" && modifierTexts.some((line) => /chance to gain a Barrier for every [\d.]+ ?m you move/i.test(String(line.text ?? ""))) ? ["the Barrier gained per metre moved (Barrier Burst)"] : []),
      ...(lineConditionState.windStalker?.interest || lineConditionState.windStalker?.catDive ? ["Wind Stalker"] : []),
      ...(lineConditionState.felineFigure?.active || lineConditionState.felineFigure?.wild ? ["Feline Figure / Wild Lightning"] : []),
      ...((lineEffects.lines || []).some((line) => line.condition === "perMovementSpeed" && line.active !== false) ? ["a per-Movement-Speed damage line"] : [])
    ];
    const minionReaders = () => damageSources.filter((source) => source.status === "modeled" && source.profile?.engine === "minion").map(nameOf);
    const ownName = (self) => setups.find((setup) => setup.setupKey === self)?.name || "the Mobility skill";
    const blessingMoves = (name, self, gainText = null) => {
      const entry = (blessings?.entries || []).find((item) => item.name.toLowerCase() === String(name).toLowerCase());
      if (!entry || !(entry.stacks > 0)) return `no ${name} Blessing held`;
      const status = gainText ? blessings?.lineStatus?.get?.(normalizeLineText(String(gainText)).trim()) : null;
      if (status && status !== "In calc") return `the ${entry.name} Blessing's stacks move no damage here (its gain line reads ${status})`;
      // Its base effect (Focus's additional damage, Agility's Attack and Cast Speed) needs damage other than the Mobility skill's own; stacks
      // read only by other lines (Tenacity with a per-stack line) count as their gain line's status says.
      const base = entry.baseEffect || {};
      if (!(Number(base.additionalDamagePerStack) > 0) && !(Number(base.attackAndCastSpeedPerStack) > 0)) return null;
      return damageReaders(self).length ? null : `the ${entry.name} Blessing's stacks move no damage but ${ownName(self)}'s own`;
    };
    return { setups, activeNames, damageReaders, speedReaders: damageReaders, attackReaders, movementReaders, minionReaders, blessingMoves, pureHeartDamage: pureHeart ? pureHeart.damageApplies !== false : true };
  })();
  const mobilityMoves = (window, setup) => mobilityWindowMovesDamage(window, setup, mobilityMoveCtx);
  // The first pass's own Mobility presses (switch on; the second pass reads the classification, hitRateFacts.pressInputs): each pressable
  // Mobility skill but an Empower (its buff waits for the Empower model) by the same damage windows; a hit's cooldown is read as 0 here, as
  // before. A Mobility attack's hits follow its interval; one not pressed gets a share of 0. The readers of Mobility uses below the line
  // effects (the item triggers' hit streams) read these presses; those above them (item damage over time, the Mobility-cast counters, the
  // Empower buffs, the consumption cores) read the board's cooldowns on this pass (the second pass reads the presses).
  const firstPassMobilityRotation = new Map(), firstPassMobility = [];
  if (!hitRateFacts?.pressInputs && pressSwitchOn) {
    const tangleKeys = new Set((tangles.setups || []).map((item) => item.setupKey));
    for (const setup of setups) {
      if (!setup || setup.enabled === false || !activeNames.has(setup.name) || setup.setupKey === resolvedMain?.setupKey || setup.role === "support" || setupBoardTab(setup) !== "skills") continue;
      if (String(setup.setupKey || "").startsWith("item-trigger") || String(setup.setupKey || "").startsWith("trait:")) continue;
      if (!(setup.tags || []).includes("Mobility") || (setup.tags || []).includes("Empower") || setupTrigger(setup, tangleKeys)) continue;
      const profile = inferDamageProfile(setup);
      const hitProfile = profile?.engine === "skill-hit";
      if (!hitProfile && damageSources.some((source) => source.setupKey === setup.setupKey && source.status === "inactive")) continue;
      const split = mobilityWindowSplit(setup, { ...mobilityWindowInputs, moves: mobilityMoves });
      if (!split.windows.length) {
        firstPassMobility.push({ key: setup.setupKey, name: setup.name, kind: "notNeeded", notPressed: true });
        if (hitProfile) firstPassMobilityRotation.set(setup.setupKey, { share: 0, notPressed: true, text: "not pressed: a Mobility skill that keeps up no damage window (user decision 2026-11-23); first pass" });
        continue;
      }
      const cadence = mobilityPressInterval(split.windows, hitProfile ? 0 : Number(skillTimingSs13[setup.name]?.cooldown) || 0);
      firstPassMobility.push({ key: setup.setupKey, name: setup.name, kind: "pressed", intervalSeconds: cadence.intervalSeconds });
      if (hitProfile) firstPassMobilityRotation.set(setup.setupKey, { pressEverySeconds: cadence.intervalSeconds, cadence: true, text: `a Mobility skill pressed for its buffs, not nonstop (user decision 2026-11-08), and only for the damage windows it keeps (user decision 2026-11-23): ${cadence.text}; first pass, before its time from the Main Skill is counted` });
    }
  }
  // Config → "Skill use" (user decision 2026-11-29): on the first pass the user's choices replace the rotation's for the skills they apply to,
  // with the press switch on or off: Never a share of 0, Every N s a hit at max(N, its cooldown) (the second pass reads them from the
  // classification, collectPressInputs).
  if (!hitRateFacts?.pressInputs && skillUse.any) {
    for (const setup of setups) {
      const choice = skillUse.byKey.get(setup.setupKey);
      if (!choice || !activeNames.has(setup.name)) continue;
      const hitProfile = inferDamageProfile(setup)?.engine === "skill-hit";
      const at = firstPassMobility.findIndex((item) => item.key === setup.setupKey);
      const entry = choice.mode === "never" ? { key: setup.setupKey, name: setup.name, kind: "notNeeded", notPressed: true, userSet: "never", ...(choice.heldOff ? { heldOff: choice.heldOff } : {}) } : { key: setup.setupKey, name: setup.name, kind: "pressed", intervalSeconds: skillUse.every.get(setup.setupKey), userSet: choice.mode === "hold" ? "hold" : "every" };
      if (at >= 0) firstPassMobility[at] = entry; else firstPassMobility.push(entry);
      if (!hitProfile) { firstPassMobilityRotation.delete(setup.setupKey); continue; }
      firstPassMobilityRotation.set(setup.setupKey, choice.mode === "never" ? { share: 0, notPressed: true, text: `not pressed: ${skillUseText(setup.name, choice)}; first pass` } : { pressEverySeconds: skillUse.every.get(setup.setupKey), cadence: true, text: `${skillUseText(setup.name, choice)}; first pass, before its time from the Main Skill is counted` });
    }
  }
  // The press classification the readers of Mobility uses take (boardMobilityUses), and the Mobility skills not pressed (their damage over
  // time is left out below, dotCastsPerSecond).
  const mobilityPressSkills = pressSwitchOn ? (hitRateFacts?.pressInputs?.skills ?? (firstPassMobility.length ? firstPassMobility : null)) : null;
  const notPressedMobilityKeys = new Set((mobilityPressSkills || []).filter((item) => item.notPressed).map((item) => item.key));
  for (const key of skillUse.never) notPressedMobilityKeys.add(key);
  // Generic spell hits (src/skill-hit-model.js): every active setup with a "skill-hit" profile. Cast speed reuses
  // the Scorching Beam cast-rate total without its channel-only line (these skills are not channeled); crit reuses
  // the spell crit totals with the setup's own supports (two passes: the crit rate needs the hit rate); the
  // main-stat line is the hit ledger's Intelligence entry; target resistances follow the dummy settings.
  // Weapon Attack Damage skills (src/attack-hit-profiles.js): the equipped weapon(s), attack speed and attack crit from
  // src/weapon-damage-model.js; crit damage reuses the spell crit model's generic Critical Strike Damage total.
  // Skills gear and pact lines trigger (src/item-triggered-skills.js; gear-pact batch chunk 4): a skill-hit stream at the
  // line's level + the build's skill level lines (user decision 2026-11-16, itemSkillLevel), one use per stated interval while the event holds (provisional). Their badges read the notes below.
  const itemTriggerSources = [], itemTriggerNotes = [];
  modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).forEach((line, index) => {
    const trigger = parseItemTrigger(line.text);
    if (!trigger) return;
    const key = normalizeLineText(String(line.text)).trim();
    // The item's Aim (gear affix batch D): read by the Aim model above, not as a hit stream.
    if (trigger.name === "Aim" && !trigger.unmodeled && !trigger.notOnDummy) {
      const aimTargets = activeNames.has("Scorching Beam") || [...skillHitSources, ...skillDotSources].some((source) => (source.setup?.tags || []).some((tag) => tag === "Projectile" || tag === "Beam"));
      itemTriggerNotes.push([key, boardAim ? "No DPS effect: Aim is on the skill board and is recast at its cooldown already" : !gearAimEvent?.active ? `Inactive: ${gearAimEvent?.reason || "the event does not hold"}` : !aimTargets ? "No DPS effect: no Projectile or Beam skill takes Aim's bonus" : `Triggered Aim ${triggeredLevelLabel(gearAimSetup || itemSkillLevel("Aim", trigger.level, line))}: ${aim.uptimeLabel} (src/aim-model.js; provisional)`]);
      return;
    }
    if (trigger.unmodeled) { itemTriggerNotes.push([key, `Not modeled: ${trigger.unmodeled}`]); return; }
    if (trigger.notOnDummy) { itemTriggerNotes.push([key, `Not on dummy: ${trigger.notOnDummy}`]); return; }
    const event = itemTriggerEvent(trigger, { mobilityUsesPerSecond: boardMobilityUses(setups, requestedConditions, mobilityPressSkills, skillUse), ...(mobilityUsesNote(setups, requestedConditions, mobilityPressSkills) ? { mobilityUsesNote: mobilityUsesNote(setups, requestedConditions, mobilityPressSkills) } : {}), moving: conditions.moving, anyHit: activeNames.has("Scorching Beam") || skillHitSources.length > 0, enemyAilments: mechanics.enemyAilments.types.map((type) => type.name), enemyBuffs: mechanics.enemyAilments.set.clone().copyFrom(lineConditionState.enemyBuffs, (entry) => entry.stage === "debuff"), paralysis: lineEffects.combat?.debuffs?.paralysis,
      // Paralysis on its own clock (2026-10-14): Grudge's / Cripple's chance Paralysis and Witch Antelope's turns also inflict it.
      scheduledParalysis: [...(lineEffects.combat?.chanceParalysis?.sources || []).filter((item) => item.active).map((item) => `${item.skill}: ${item.support}`), ...(lineEffects.combat?.timedEffects || []).filter((effect) => effect.id === "witchAntelope" && effect.active).map((effect) => effect.label)] });
    const setup = { ...(catalogSkillsByName.get(trigger.name) || {}), name: trigger.name, role: "item-trigger", ...itemSkillLevel(trigger.name, trigger.level, line), supports: [], setupKey: `item-trigger:${index}:${trigger.name}`, instanceId: `item-trigger:${index}:${trigger.name}`, enabled: true };
    const profile = inferDamageProfile(setup);
    // A Defensive-tagged skill (Stoneskin, Reform; reference data tags) deals no damage: No DPS effect (gear affix audit 2026-10-22).
    if ((!profile || profile.engine !== "skill-hit") && (setup.tags || []).includes("Defensive")) { itemTriggerNotes.push([key, `No DPS effect: ${trigger.name} is a Defensive skill (no damage)`]); return; }
    if (profile?.engine === "skill-dot" && itemDotTriggers.some((item) => item.key === key)) { itemTriggerNotes.push([key, itemDotTriggers.find((item) => item.key === key).note]); return; }
    // An Empower the line triggers on a stated interval is a buff, not a hit stream (src/empower-effects.js; chunk 12).
    if (!profile && EMPOWER_BUFF_SPECS[trigger.name]) { itemTriggerNotes.push([key, event.active ? `Triggered Empower: ${trigger.name} ${triggeredLevelLabel(setup)} every ${Math.round((event.intervalSeconds ?? trigger.intervalSeconds) * 1000) / 1000} s (${event.reason}; provisional)` : `Inactive: ${event.reason}`]); return; }
    if (!profile || profile.engine !== "skill-hit") { itemTriggerNotes.push([key, `Not modeled: ${trigger.name} has no hit model (a buff skill or an unmodeled skill)`]); return; }
    if (!event.active) { itemTriggerNotes.push([key, `Inactive: ${event.reason}`]); return; }
    const useInterval = event.intervalSeconds ?? trigger.intervalSeconds;
    itemTriggerSources.push({ setup, setupKey: setup.setupKey, itemTrigger: { ...trigger, intervalSeconds: useInterval, source: line.source, text: line.text, reason: event.reason }, profile: { ...profile, useModel: { kind: "rate", usesPerSecond: 1 / useInterval, firstUseSeconds: useInterval } } });
    itemTriggerNotes.push([key, `Triggered skill: ${trigger.name} ${triggeredLevelLabel(setup)} every ${Math.round(useInterval * 1000) / 1000} s (${event.reason}; provisional)`]);
  });
  // "+X% chance to trigger Lv. N Frost Shield and Delayed Pain on hit. Cooldown: 4 s" (census 2026-10-26 #2; src/empower-buffs.js
  // parseChanceTriggerPair): the pair's hit skill (Frost Shield) streams at the item's level + the build's skill level lines (2026-11-16), every cooldown + 1 ÷ (hits/s × chance) as
  // the recipe's probability-then-cooldown gate reads (the cooldown before the hit pass); Delayed Pain is Defensive (no damage). The
  // Empower half of such pairs (Bull's Rage and Burst of Anger) is a buff (src/empower-effects.js).
  modifierTexts.filter((line) => line.origin !== "derived" && !line.lineEffect).forEach((line, index) => {
    const pair = parseChanceTriggerPair(line.text);
    if (!pair || !(activeNames.has("Scorching Beam") || skillHitSources.length > 0)) return;
    for (const name of pair.names) {
      const setup = { ...(catalogSkillsByName.get(name) || {}), name, role: "item-trigger", ...itemSkillLevel(name, pair.level, line), supports: [], setupKey: `item-trigger-chance:${index}:${name}`, instanceId: `item-trigger-chance:${index}:${name}`, enabled: true };
      const profile = inferDamageProfile(setup);
      if (!profile || profile.engine !== "skill-hit") continue;
      const h = hitRateFacts?.hitsPerSecond, p = pair.chancePercent / 100;
      const interval = pair.cooldownSeconds + (h > 0 && p > 0 ? 1 / (h * p) : 0);
      itemTriggerSources.push({ setup, setupKey: setup.setupKey, itemTrigger: { name, level: pair.level, event: "hit", intervalSeconds: interval, chancePercent: pair.chancePercent, source: line.source, text: line.text, reason: `${pair.chancePercent}% chance on hit, cooldown ${pair.cooldownSeconds} s (game recipe 607440 shape; provisional)` }, profile: { ...profile, useModel: { kind: "rate", usesPerSecond: 1 / interval, firstUseSeconds: interval } } });
    }
  });
  for (const [key, note] of itemTriggerNotes) mechanics.recognized.set(key, note);
  // Gemma – Frostbitten Heart: Cold Pulse's own hit at the pulse rate (src/gemma-traits.js; game row 90013, stone 400000; chunk 1, 2026-10-31).
  const coldPulseCadence = lineEffects.hero?.gemma?.coldPulse;
  if (coldPulseCadence?.pulsesPerSecond > 0) {
    const setup = { name: "Cold Pulse", role: "item-trigger", tags: [...COLD_PULSE.tags], baseLevel: 1, addedLevels: 0, effectiveLevel: 1, supports: [], setupKey: COLD_PULSE_SETUP_KEY, instanceId: COLD_PULSE_SETUP_KEY, enabled: true };
    itemTriggerSources.push({ setup, setupKey: setup.setupKey, itemTrigger: { name: setup.name, level: 1, event: "hit", intervalSeconds: 1 / coldPulseCadence.pulsesPerSecond, source: "Hero trait: Frostbitten Heart", text: "When dealing Cold Damage, triggers Cold Pulse at the enemy's location", reason: `every ${coldPulseCadence.intervalSeconds} s${coldPulseCadence.blooming ? ", plus Blooming Frost Flower's" : ""} from the first Cold hit` }, profile: coldPulseProfile({ characterLevel: buildCharacterLevel(state).level, usesPerSecond: coldPulseCadence.pulsesPerSecond }) });
  }
  // Thea – Wisdom of The Gods: God's Boon's own hit with each cast (src/thea-gods-boon.js; game row 90020, stone 403001; chunk 1, 2026-11-01).
  const godsBoonCycle = lineConditionState.thea?.wisdom?.cycle;
  if (godsBoonCycle?.periodSeconds > 0) {
    const setup = { name: "God's Boon", role: "item-trigger", tags: [...GODS_BOON.tags], baseLevel: 1, addedLevels: 0, effectiveLevel: 1, supports: [], setupKey: GODS_BOON_SETUP_KEY, instanceId: GODS_BOON_SETUP_KEY, enabled: true };
    itemTriggerSources.push({ setup, setupKey: setup.setupKey, itemTrigger: { name: setup.name, level: 1, event: "use", intervalSeconds: godsBoonCycle.periodSeconds, source: "Hero trait: Wisdom of The Gods", text: "God's Boon: Consumes all Focus Blessings to grant self God's Boon", reason: `every ${godsBoonCycle.periodSeconds} s (the God's Boon cycle; game row ${GODS_BOON.gameRow})` }, profile: godsBoonProfile({ characterLevel: buildCharacterLevel(state).level, usesPerSecond: 1 / godsBoonCycle.periodSeconds, firstUseSeconds: godsBoonCycle.firstBoonSeconds }) });
  }
  // Rehan (hero trait audit B10; src/rehan-traits.js; provisional readings, src/open-questions.js):
  // - Anger's Burst: a triggered hit source (game row 90000; Burst Blast 90003) at its trigger rate in Berserk × the Berserk uptime,
  //   with its own additional damage lines, its level (+10% per tag-matching Skill Level line) and the Berserk-phase Rage lines in
  //   place of the time-averaged ones (it fires only while Berserk); Tunnel Vision's penalty does not reach it.
  // - Ritual of Offering's Disarm: the player's Attack Skills pause for that share of Berserk (a use-rate factor) and read the Rage
  //   lines of their attacking time; not in the measuring pass (it measures the undisarmed rates).
  const rehanSources = [];
  const rehanFinal = lineConditionState.rehan && !probeDebuffHitRates ? lineConditionState.rehan : null;
  // Slice 3.3 (src/speed-pool.js): Rehan's swap is a switched call site (weapon:rehan): its lists go through the pass's pool as the other
  // weapon calls' do, with their producers (the support buffs' lines sit inside `texts`), and its swap list in the "swap" layer: the
  // source's lineSwap.add, Rage-phase lines (`rehanPhase` set; its lineSwap.drop removes every other `rehanPhase` line from `texts`).
  const rehanWeaponArgs = (texts) => { const agility = agilityWeaponLines(); return { equipment, disabledSlots: state.disabledEquipmentSlots, modifierTexts: [...texts, ...weaponSpeedLines, ...agility], intake: lineIntake, speedPool: speedListHandle(statPool, "weapon:rehan", { producers: weaponProducers(agility, supportBuffs.lines), swap: (line) => Boolean(line?.rehanPhase) }) }; };
  const rehanWeaponFor = (texts) => calculateWeaponAttack(rehanWeaponArgs(texts));
  if (lineConditionState.rehan?.burst) {
    const rehan = lineConditionState.rehan = withRehanHits(lineConditionState.rehan, { attackSpeed: weaponAttack.attackSpeed });
    const burstBase = burstProfile({ blast: rehan.burst.blast });
    const burstLevels = skillLevelAt(statPool, "rehanBurst", { name: burstBase.name, role: "support", tags: burstBase.tags }, levelSources);
    observeSkillLevel(statOracle, "rehanBurst", { name: burstBase.name, role: "support", tags: burstBase.tags }, burstLevels, modifierTexts);
    const burstSetup = { name: burstBase.name, role: "item-trigger", tags: burstBase.tags, baseLevel: 1, addedLevels: burstLevels.total, effectiveLevel: 1, levelBonusSources: burstLevels.contributions, supports: [], setupKey: BURST_SETUP_KEY, instanceId: BURST_SETUP_KEY, enabled: true, rehanBurst: true };
    rehanSources.push({ setup: burstSetup, setupKey: BURST_SETUP_KEY, profile: { ...burstBase, useModel: { ...burstBase.useModel, usesPerSecond: rehan.cadence.usesPerSecond, firstUseSeconds: rehan.cadence.inBerserk > 0 ? 1 / rehan.cadence.inBerserk : null, note: `triggered by Anger while Berserk: ${r4(rehan.cadence.inBerserk)}/s in Berserk × ${r4(rehan.rage.uptime * 100)}% uptime = ${r4(rehan.cadence.usesPerSecond)}/s (hero trait audit B10, provisional)` } },
      rehanAdditional: burstAdditionalLines(rehan, { levels: burstLevels.total }), lineSwap: { drop: (line) => Boolean(line.rehanPhase || line.rehanNonBurst), add: rehanPhaseLines(rehan, "berserk") } });
  }
  const rehanPlayer = rehanFinal && rehanFinal.rage.disarmShare > 0 ? { factor: Math.max(1e-9, 1 - rehanFinal.rage.uptime * rehanFinal.rage.disarmShare), add: rehanPhaseLines(rehanFinal, "player") } : null;
  const allHitSources = [...skillHitSources.map((source) => rehanPlayer && (source.setup?.tags || []).includes("Attack") ? { ...source, lineSwap: { drop: (line) => Boolean(line.rehanPhase), add: rehanPlayer.add }, rehanRateFactor: rehanPlayer.factor } : source), ...itemTriggerSources, ...rehanSources];
  // Carino's ammo cycle (hero trait audit B9, Q-H8; src/carino-traits.js): Projectile casts × the share of time they are available.
  const carinoAmmo = lineConditionState.carino;
  const carinoRateEffects = (setup) => carinoAmmo?.rate?.measured && Math.abs((carinoAmmo.rate.factor ?? 1) - 1) > 1e-12 && (setup?.tags || []).includes("Projectile")
    ? { rateFactor: carinoAmmo.rate.factor, rateNote: `Carino ammo: ${carinoAmmo.rate.mode === "heatCycle" ? `the Heat Up cycle (${carinoAmmo.ammo.magazine} ammo casts, ${carinoAmmo.heat?.phaseSeconds} s of Blank Firing, a ${carinoAmmo.ammo.reloadSeconds} s reload)` : `magazine ${carinoAmmo.ammo.magazine}, reload ${carinoAmmo.ammo.reloadSeconds} s, ${carinoAmmo.ammo.burst} cast(s) per reload`} at ${Math.round(carinoAmmo.rate.castsPerSecond * 1000) / 1000} Projectile casts/s: available ${Math.round(carinoAmmo.rate.factor * 10000) / 100}% of the time` } : null;
  // `extra` adds inputs a second pass settles (Erika's Multistrike states, src/erika-wind-stalker.js).
  // Item-granted Main Skills (src/item-main-skill-replacement.js; research/item-granted-main-skill-2026-10-26.md; orchestrator
  // decisions 2026-10-26, provisional readings in src/open-questions.js):
  // - True Flame Immolation: "This skill cannot be used", so its uses are the Main Skill triggers that cast it: Immolating World's
  //   (every 0.6 s / 0.5 s ÷ Cast Speed while the summed Max Blessing stacks are at least 20; src/main-skill-retriggers.js) plus the
  //   other Main Skill triggers and Miraculous Gain's; no cooldown. Per cast 233 × the Focus + Tenacity stacks consumed (SS14 text;
  //   the SS13 row reads all Blessings, open), Cold converted to Fire. Stacks consumed = (Max Focus + Max Tenacity) ×
  //   min(1, 2.5% × Cooldown Recovery Speed %): the refill after each cast (full at 40% or more; provisional below 40%). The
  //   Blessing-per-stack lines keep the Blessing model's held stacks.
  // - Barrier Burst: 75% × the full Barrier Shield (src/barrier-sources.js barrierShieldValue) per cast; cast by Necklace of
  //   Firebird on taking damage with a Barrier (being-hit best case 'Hit or blocked recently'), so one cast per Barrier gained
  //   (barrierGainRate), at most one per its 0.4 s cooldown. Without a Barrier source it is inactive. The other Main Skill
  //   triggers add no casts (tag 6000415 excluded; God of Machines's Dirge open). The replaced Main Skill's Guard Barrier is gone.
  // First use: one trigger interval in (gear-triggered skills, CLAUDE.md first-use rule).
  // Dual Kismet: Hunter's Hand (src/main-skill-retriggers.js): the player's uses of Attack Horizontal Projectile skills, measured by
  // the first hit pass below (null until then); the Main Skill is then computed again with them.
  let attackProjectileUses = null;
  // Banishment: Shadow Strike (src/main-skill-retriggers.js, affix 151352640): the Attack Mobility skills' cast instances per second, measured by
  // the first hit pass below (null until then); the Main Skill is then computed again with them.
  let attackMobilityUses = null;
  const itemMainSkillProfile = (source, { castSpeedFactor = 1, miraculous = null, guardUses = null } = {}) => {
    const setup = source.setup, entry = ITEM_GRANTED_SKILLS_SS14[setup?.name];
    if (!entry) return null;
    const blessingEntries = blessings?.entries || [];
    const maxOf = (name) => Number(blessingEntries.find((item) => item.name === name)?.maxStacks) || 0;
    const totalMax = blessingEntries.reduce((sum, item) => sum + (Number(item.maxStacks) || 0), 0);
    const retrigger = mainSkillRetriggers(modifierTexts, { moving: conditions.moving, maxBlessingStacks: totalMax, castSpeedFactor, channeled: false, cooldownSeconds: 0, manualUsesPerSecond: 0, mainSkillName: setup.name, attackProjectileUses });
    const from = `${setup.itemGranted?.item || "an item"}: Lv. ${setup.effectiveLevel} ${setup.name} replaces the Main Skill`;
    if (setup.name === "True Flame Immolation") {
      const miraculousUses = miraculous?.usesPerSecond > 0 ? miraculous.usesPerSecond : 0;
      const usesPerSecond = retrigger.usesPerSecond + miraculousUses;
      const immolating = retrigger.sources.find((item) => /Max Blessing Stack/i.test(item.text));
      const hunterFirst = retrigger.components.length ? Math.min(...retrigger.components.map((item) => item.firstUseSeconds)) : null;
      const otherUses = usesPerSecond - retrigger.components.reduce((total, item) => total + item.usesPerSecond, 0);
      const firstUseSeconds = [immolating?.usesPerSecond > 0 ? 1 / immolating.usesPerSecond : otherUses > 1e-12 ? 1 / otherUses : null, hunterFirst].filter((value) => value !== null).reduce((least, value) => least === null ? value : Math.min(least, value), null);
      const focus = maxOf("Focus"), tenacity = maxOf("Tenacity");
      const triggers = [...retrigger.sources.map((item) => `${item.source}: ${item.reason}${item.usesPerSecond > 0 ? ` (${r4(item.usesPerSecond)}/s)` : ""}`), ...(miraculousUses ? [`${miraculous.label}: ${r4(miraculousUses)}/s`] : [])];
      const reason = usesPerSecond > 0 ? null : immolating ? `no casts: ${immolating.reason}` : "no casts: no Main Skill trigger casts it (it can only be triggered through Immolating World)";
      // The Blessing cycle (src/true-flame-blessing-cycle.js; 2026-10-28): the stacks found at each cast, from this skill's own
      // Cooldown Recovery Speed (the hit model's cooldown factor) and casts per second; a Blessing the build cannot gain (or one the
      // Blessing model converts away) is consumed at 0. Before the hit pass: the Blessing model's cycle (stat-sheet Cooldown Recovery).
      const cycleFor = (cdrPercent) => trueFlameBlessingCycle({
        blessings: TFI_CONSUMED_BLESSINGS.map((name) => { const item = blessingEntries.find((blessing) => blessing.name === name); return { name, maxStacks: item?.consumptionCycle ? Number(item.maxStacks) || 0 : 0, otherGains: (item?.gainSources || []).filter((gain) => gain.available && !gain.cycle).map((gain) => ({ source: gain.source, text: gain.text })) }; }),
        cooldownRecoveryPercent: cdrPercent, castsPerSecond: usesPerSecond, elixirCastsPerSecond: blessings?.consumptionCycle?.elixirCastsPerSecond ?? null });
      const build = (cdrPercent) => {
        const cycle = cycleFor(cdrPercent ?? blessings?.consumptionCycle?.cooldownRecoveryPercent ?? 0);
        const stacks = cycle.consumedPerCast;
        const summary = { kind: "trueFlameImmolation", item: setup.itemGranted?.item || null, level: setup.effectiveLevel, usesPerSecond, firstUseSeconds, maxFocus: focus, maxTenacity: tenacity, maxBlessingStacks: totalMax, refillShare: cycle.refillShare, cooldownRecoveryPercent: cdrPercent, stacksConsumed: stacks, basePerCast: entry.hit.perStack * stacks, cycle: cycle.entries, triggers, reason };
        const note = `${from}. Main Skill triggers (no manual casts: "This skill cannot be used"): ${triggers.join("; ") || "none"} = ${r4(usesPerSecond)} casts/s. Per cast ${entry.hit.perStack} Cold × ${r4(stacks)} Focus + Tenacity stacks consumed = ${r4(entry.hit.perStack * stacks)}, converted to Fire. ${cycle.text} (refill rounded down, other gains continuous: provisional).`;
        return { ...source.profile, runtimeBaseValues: { hit: entry.hit.perStack * stacks }, useModel: { kind: "rate", usesPerSecond, firstUseSeconds, note }, warnings: [...(source.profile.warnings || []), ...(reason ? [`True Flame Immolation: inactive — ${reason}.`] : [])], itemMainSkill: summary };
      };
      return { profile: build(null), refill: (cooldownFactor) => build((Math.max(0, Number(cooldownFactor) || 1) - 1) * 100), summary: (profile) => profile.itemMainSkill };
    }
    // Barrier Burst.
    const hitRecently = requestedConditions.blockedRecently !== false;
    const gain = barrierGainRate({ modifierTexts, guardSources: barrierSources || [], moving: conditions.moving !== false, hitRecently, usesPerSecondFor: (key) => guardUses?.get(key) ?? null, moveSpeed: lineConditionState.playerMoveSpeed });
    // One cast per Barrier, no new Barrier while one is held (10 T claim audit G4, 2026-11-09; src/barrier-sources.js barrierBurstCastRate):
    // a gain is lost while a Barrier waits for damage taken, the cooldown (0.4 s ÷ the skill's Cooldown Recovery Speed: the hit model's
    // cooldown factor, read on the second pass) or its removal 0.1 s after the cast. Damage taken: the build's "Takes N True Damage every
    // X s" (record 969115264), else every frame (the being-hit best case).
    const damageEverySeconds = selfDamageIntervalSeconds(modifierTexts) ?? 1 / 30;
    const buildBurst = (cooldownFactor) => {
      const cooldown = entry.timing.cooldown / Math.max(1e-9, Number(cooldownFactor) || 1);
      const castRate = hitRecently ? barrierBurstCastRate({ sources: gain.sources.filter((item) => item.active), cooldownSeconds: cooldown, damageEverySeconds }) : null;
      const usesPerSecond = hitRecently ? castRate.castsPerSecond : 0;
      const stats = lineConditionState.stats || {};
      const shield = barrierShieldValue({ maxLife: stats.maxLife, maxEnergyShield: stats.maxEnergyShield, modifierTexts });
      const perCast = entry.hit.barrierPercent / 100 * shield.shield;
      const reason = usesPerSecond > 0 ? null : !hitRecently ? "no casts: it is cast upon taking damage and 'Hit or blocked recently' is off" : gain.sources.length ? `no casts: no Barrier is gained (${gain.sources.map((item) => `${item.source}: ${item.reason}`).join("; ")})` : "no casts: the build has no Barrier source (Guard on a channeled skill, a movement or taking-damage Barrier line)";
      const excluded = retrigger.sources.map((item) => `${item.source}: ${item.reason}`);
      const summary = { kind: "barrierBurst", item: setup.itemGranted?.item || null, level: setup.effectiveLevel, usesPerSecond, firstUseSeconds: usesPerSecond > 0 ? 1 / usesPerSecond : null, barrierPerSecond: gain.perSecond, barrierSources: gain.sources, barrierGainsLostPerSecond: castRate?.lostPerSecond ?? 0, damageEverySeconds, cooldownSeconds: cooldown, shield: shield.shield, shieldBase: shield.base, shieldBonus: { increasedPercent: shield.bonus.increased, additionalFactor: shield.bonus.additional, sources: shield.bonus.sources }, maxLife: stats.maxLife || 0, maxEnergyShield: stats.maxEnergyShield || 0, basePerCast: perCast, otherTriggers: excluded, reason };
      const note = `${from}. Cast by Necklace of Firebird when taking damage with a Barrier (being-hit best case), one per Barrier gained: ${gain.sources.map((item) => `${item.source} ${r4(item.perSecond)}/s (${item.reason})`).join("; ") || "no Barrier source"}; no new Barrier while one is held (damage taken every ${r4(damageEverySeconds)} s, the ${r4(cooldown)} s cooldown, the removal 0.1 s after the cast: ${r4(castRate?.lostPerSecond ?? 0)} gains/s lost; G4, 30 Hz frames) = ${r4(usesPerSecond)} casts/s (provisional). Per cast ${entry.hit.barrierPercent}% × Barrier Shield ${r4(shield.shield)} (20% × (Max Life ${r4(stats.maxLife || 0)} + Max Energy Shield ${r4(stats.maxEnergyShield || 0)})${shield.bonus.increased ? ` × (1 + ${r4(shield.bonus.increased)}%)` : ""}${shield.bonus.additional !== 1 ? ` × ${r4(shield.bonus.additional)}` : ""}) = ${r4(perCast)} Fire.${excluded.length ? ` Other Main Skill triggers: ${excluded.join("; ")}.` : ""}`;
      // User-confirmed in game 2026-11-09 ("It can spell burst"; 10 T claim audit G1): Barrier Burst activates Spell Burst under the manual's
      // rules (src/skill-hit-model.js spellBurstUserConfirmed), against the records (label 3001604). Every cast, an automatic one too, deals
      // 75% of fight resource 23, which only Necklace of Firebird's row 4 writes, at each Barrier gained (the affix catalog has no other
      // writer); the removal 0.1 s after a cast leaves it, so the automatic casts read the last Barrier gained in full.
      return { ...source.profile, spellBurstUserConfirmed: true, runtimeBaseValues: { hit: perCast }, useModel: { kind: "rate", usesPerSecond, firstUseSeconds: summary.firstUseSeconds, note }, warnings: [...(source.profile.warnings || []), ...(reason ? [`Barrier Burst: inactive — ${reason}.`] : [])], itemMainSkill: summary };
    };
    return { profile: buildBurst(1), refill: (cooldownFactor) => buildBurst(cooldownFactor), summary: (item) => item.itemMainSkill };
  };
  const scopedAttackSpeedFor = scopedAttackSpeedAdjuster({ modifierTexts, weaponLineKind: classifyWeaponAttackLine });
  // Insatiable Greed (game recipe 588396864 row 2, src/skill-hit-model.js INSATIABLE_GREED_LINE): only a build carrying it hands each hit its
  // increased Attack Speed pool (so every other build's result is unchanged).
  const insatiableGreed = modifierTexts.some((line) => INSATIABLE_GREED_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim()));
  // W9 step 3 (src/attribute-pool-build.js): with TLI_POOL_HIT=pool the build's attribute pool (record writes, held buffs, stat totals,
  // conversion records) under every generic skill hit's pool; built once per pass, none on the ledger path.
  let attributePool;
  const attributePoolFor = () => (attributePool ??= hitPoolMode() === "pool" ? buildAttributePool({ modifierTexts, playerBuffs, stats: lineConditionState.stats, conversions: poolConversionMode(), movementSpeedPercent: lineConditionState.movementSpeedPercent, seal: true }) : null);
  // The extra inputs each hit source was last computed with (the hero, Erika and Carino passes below), so the hit pass's Spell Burst refill
  // (15 T Chain Lightning audit G1) can compute a hit again with them.
  // Every computation of a source merges the extras it was last computed with (G1 of the 6 T Corrosive Throw audit, 2026-11-20: Stray Bird's
  // Return recomputed a hit with its own input alone and dropped Wind Stalker's states), so no later pass drops another mechanic's input. A
  // copy of a source (a Carino Special Ammo variant) names its original in `extraOrigin`; `record: false` marks a probe or a variant, which
  // reads the merged extras without becoming the source's last ones (Youga's window states, the variants). Every hit computation goes
  // through here (tests/hit-recompute-extras.test.js checks the source).
  const lastHitExtra = new Map();
  // Banishment's Steep Strike Bonus Effect on the board (its line in the modifier list; src/main-skill-retriggers.js), read by the Main Skill's hit.
  const steepTriggerSpec = steepStrikeTriggerSpec(modifierTexts);
  // Streams folded into a stored hit after it is computed (the Spacetime Illusion's casts, the Seething Spirit's casts, Carino's Special Ammo and
  // Heat Up): each is a fold a source registers (`registerStreamFold`), applied again to every later computation of that source, so a recompute
  // (the hit pass's Spell Burst refill) keeps them (P1 of research/remediation-plumbing-2026-11-21.md, 2026-11-22). A copy of a source (`extraOrigin`,
  // a Special Ammo variant) is the fresh hit the fold is computed from, so it takes none.
  const streamFolds = new Map();
  const registerStreamFold = (source, fold) => { streamFolds.set(source, [...(streamFolds.get(source) || []), fold]); };
  const computeSkillHit = (source, ownExtra = {}, options = {}) => {
    const hit = computeFreshSkillHit(source, ownExtra, options);
    // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only): the hit's own speed and crit beside the record view.
    if (speedOracle && source.setup) observeHit(hit, { setup: source.setup, list: source.lineSwap ? [...modifierTexts.filter((line) => !source.lineSwap.drop(line)), ...source.lineSwap.add] : modifierTexts, isMain: Boolean(resolvedMain?.setupKey) && source.setup.setupKey === resolvedMain.setupKey, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent, heroMemories });
    if (source.extraOrigin) return hit;
    return (streamFolds.get(source) || []).reduce((folded, fold) => fold(folded), hit);
  };
  const computeFreshSkillHit = (source, ownExtra = {}, { record = true } = {}) => {
    const origin = source.extraOrigin || source;
    let extra = { ...(lastHitExtra.get(origin) || {}), ...ownExtra };
    if (record) lastHitExtra.set(origin, extra);
    const setup = source.setup;
    // Rehan (hero trait audit B10): a source's own Rage-phase lines (Burst and the Seething Spirit: Berserk; a disarmed player: the
    // attacking time) in place of the time-averaged ones, with the weapon model they give.
    const sourceTexts = source.lineSwap ? [...modifierTexts.filter((line) => !source.lineSwap.drop(line)), ...source.lineSwap.add] : modifierTexts;
    const sourceWeapon = source.lineSwap && source.profile.weaponScaling ? rehanWeaponFor(sourceTexts) : weaponAttack;
    // Channel skills (src/skill-hit-profiles.js useModel "channel") keep the channel-only speed line.
    const noChannelTalent = source.profile.channeled ? talentSlate : { ...talentSlate, candidateTalent: { ...(talentSlate.candidateTalent || {}), channeledAttackAndCastSpeedPercent: 0 }, candidateSlate: { ...(talentSlate.candidateSlate || {}), channeledAttackAndCastSpeedPercent: 0 } };
    const castRateKey = setup.setupKey ?? source.setupKey ?? setup.name;
    const speedArgs = { speedAdjust, lineSpeed: lineEffects.castSpeed, blessings, ceaselessTide: heroMemories.ceaselessTide, main: setup, talentSlate: noChannelTalent, equipment: memoryEquipment, pact, aimCastSpeedPercent: aim.averageCastSpeedPercent, speedPool: castRateHandle(statPool, "castRate:hit", { key: `castRate:hit#${castRateKey}` }) };
    const speed = scorchingBeamCastRate(speedArgs);
    // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only): every hit's cast rate, kept for its hit's own observation. The
    // hit model reads it on every speed type: a cast-speed or fixed hit's speed factor, and on any hit the Sentry Cast Frequency, the
    // Spell cast-to-charge lines and Bing's machines (src/skill-hit-model.js).
    const oracleCastHit = speedOracle;
    const oracleSpeedType = oracleCastHit ? skillHitTiming(source.profile)?.speedType || "cast-speed" : null;
    const oracleCommon = oracleCastHit ? { list: modifierTexts, heroMemories, setup, isMain: Boolean(resolvedMain?.setupKey) && setup.setupKey === resolvedMain.setupKey, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent, ...(oracleSpeedType === "attack-speed" ? { note: "an attack hit: its cast rate is read only by the Sentry Cast Frequency, the Spell cast-to-charge lines and Bing's machines" } : {}) } : null;
    if (oracleCastHit) observeCastRate(`castRate:hit:${setup.setupKey ?? source.setupKey ?? setup.name}`, speedArgs, speed, { ...oracleCommon, keep: setup.setupKey ?? source.setupKey ?? setup.name });
    const speedFactor = speed.baseRate > 0 ? speed.castsPerSecond / speed.baseRate : 1;
    // increasedPercent / additionalFactor: the two Cast Speed layers, for Play Safe's Cast Speed → Spell Burst Charge Speed (src/skill-hit-model.js).
    const castSpeed = { factor: speedFactor, increasedPercent: speed.increasedPercent, additionalFactor: speedFactor / Math.max(1e-9, Math.max(0, 1 + speed.increasedPercent / 100)), sources: [{ source: "Cast Speed total (planner cast-rate ledger)", text: `+${Math.round(speed.increasedPercent * 100) / 100}% increased, +${Math.round(speed.additionalPercent * 100) / 100}% additional${speed.ceaselessTideSpeedFactor !== 1 ? ", ×0.8 Ceaseless Tide" : ""}`, value: Math.round((speedFactor - 1) * 10000) / 100 }] };
    // The character's Cast Speed without the setup's own support lines (Quick Decision), for Play Safe (user decision 2026-10-19).
    const characterSpeedArgs = { speedAdjust, lineSpeed: lineEffects.castSpeed, blessings, ceaselessTide: heroMemories.ceaselessTide, main: { ...setup, supports: [] }, talentSlate: noChannelTalent, equipment: memoryEquipment, pact, aimCastSpeedPercent: aim.averageCastSpeedPercent, speedPool: castRateHandle(statPool, "castRate:hitCharacter", { key: `castRate:hitCharacter#${castRateKey}` }) };
    const characterSpeed = scorchingBeamCastRate(characterSpeedArgs);
    if (oracleCastHit) observeCastRate(`castRate:hitCharacter:${setup.setupKey ?? source.setupKey ?? setup.name}`, characterSpeedArgs, characterSpeed, { ...oracleCommon, setup: characterSpeedArgs.main, note: "the character's Cast Speed without the setup's own supports (Play Safe, user decision 2026-10-19)" });
    const characterSpeedFactor = characterSpeed.baseRate > 0 ? characterSpeed.castsPerSecond / characterSpeed.baseRate : 1;
    castSpeed.character = { increasedPercent: characterSpeed.increasedPercent, additionalFactor: characterSpeedFactor / Math.max(1e-9, Math.max(0, 1 + characterSpeed.increasedPercent / 100)) };
    const intelligenceLine = hitModifiers.ledger.find((entry) => /^Total Intelligence/.test(entry.source));
    // Selena (Sing with the Tide): the Tide Effect buff's All Damage writes and the Bard Channeled Skill penalty reach every
    // generic hit (src/selena-tide.js hitLines); Scorching Beam keeps its own hit ledger (src/scorching-beam-hit.js).
    const afflictionFire = afflictionFireHitLines(afflictionFireState, { ownAdditionalPercent: cataclysmEffectPercent(setup), label: setup.name });
    const hitOnlyLines = [...blessingHitLines, ...singWithTheTide.hitLines, ...(pureHeart?.hitLines || []), ...afflictionFire.lines];
    // A buff for the character's "other skills" (Ice Bond's Euphoria, src/empower-effects.js) skips the skill that grants it.
    const ownLines = sourceTexts.some((line) => line.exceptSetupKey === setup.setupKey) ? sourceTexts.filter((line) => line.exceptSetupKey !== setup.setupKey) : sourceTexts;
    const common = { ...(source.profile?.ownAreaDebuff ? { skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent || 0 } : {}), rotation: pressRotationState?.bySetup?.get(source.setupKey) || firstPassMobilityRotation.get(source.setupKey) || null, spellTagOnAttack: spellToAttack.sources.length > 0, measuredDealtTypes: hitRateFacts?.bySetup?.get(source.setupKey)?.scopeTypes || null, setup, profile: stabInTheBackLines(source.setupKey).length ? { ...source.profile, grantedAdditional: [...(source.profile.grantedAdditional || []), ...stabInTheBackLines(source.setupKey)] } : source.profile, modifierTexts: hitOnlyLines.length ? [...ownLines, ...hitOnlyLines] : ownLines, castSpeed, burstChargeTrigger: resolvedMain?.setupKey && source.setupKey === resolvedMain.setupKey ? solidRiverTriggers(modifierTexts)[0] || null : null, takenConversion: lineEffects.hero?.takenConversion || null, movedRecently: requestedConditions.movedRecently !== false, multistrikeEventsPerSecond: hitRateFacts?.multistrikeEventsPerSecond ?? null,luckyDamageRolls: lineEffects.combat?.lucky?.damageRolls || 1, luckyState: lineEffects.combat?.lucky || null, deterioration: lineEffects.combat?.deterioration || null, auraEntries: aura.entries.filter((entry) => activeNames.has(entry.name)), aim, intelligenceAdditionalPercent: intelligenceLine?.percent || 0, mainStatPoints: mechanics.intelligence?.removed ? null : lineEffects.state?.stats || null, intelligenceSource: intelligenceLine?.source || null, target: { resistancePercent: { Fire: damageCombat.targetFireResistancePercent, Cold: damageCombat.targetColdResistancePercent ?? 30, Lightning: damageCombat.targetLightningResistancePercent ?? 30, Erosion: damageCombat.targetErosionResistancePercent ?? 30 }, ...(juggernaut ? { armourPercent: juggernaut.armourPercent, nonPhysicalArmourPercent: juggernaut.nonPhysicalArmourPercent } : {}), frostbiteRating: Number(enemyBuffSet(lineConditionState)?.level("Frostbite") ?? lineEffects.combat?.debuffs?.frostbiteRating) || 0 }, targetCursed,
      // Curses on the dummy (skill curses within the limit + gear-triggered curses) and the enemy-ailment model's types, for
      // components gated on a Cursed target (Shackles of Malice) and triggers gated on an ailment (Ice Focus: Frostbite).
      targetCurseCount: curseLimit.active.length + mechanics.curses.active.length, enemyAilments: mechanics.enemyAilments,
      // "+X% additional damage applied to Life" (talent and slate totals + the other origins' lines): one summed term (src/damage-to-life.js).
      damageToLife: damageToLifeTerm({ talentSlate, otherLines: mechanics.damageToLife || [], targetLife: conditions.targetLife !== false }) };
    // A Tangle-fired cast's crit takes the Tangle routine's tag (Old Grudge's "+N Tangle Critical Strike Rating", record 1378893).
    const critMain = tangleCastCritMain(setup, tangles);
    const critFor = (castsPerSecond, strikeCritChancePercent = null) => scorchingBeamCritical({ critAdjust, main: critMain, talentSlate, equipment: memoryEquipment, pact, modifierTexts: sourceTexts, fireResistanceTotalPercent: resistances.entries.find((entry) => entry.element === "Fire")?.total || 0, castsPerSecond, targetHasAilment: canIgnite || (enemyBuffSet(mechanics.enemyAilments)?.count() ?? mechanics.enemyAilments.count) > 0, strikeCritChancePercent, speedPool: spellCritHandle(statPool, "crit:hit", { key: `crit:hit#${castRateKey}` }) });
    // Scorch (curse-model.js): cursed enemies take additional Fire damage; Entangled Pain is damage over time only.
    common.extraTaken = [...(conditions.scorch ? [{ source: "Scorch curse", text: `+${curses.scorchDamagePercent}% additional Fire Damage taken (Scorch on the dummy)`, value: curses.scorchDamagePercent, types: ["Fire"] }] : []), ...singWithTheTide.takenLines];
    // Distance (exclusive group "Distance"): a projectile fan lands every projectile standing close, one at range (src/shotgun-effect.js).
    common.nearTarget = conditions.nearTarget !== false;
    // Standing still (the Movement group): an Activation Medium that uses the skill continuously while standing still recasts a held-entity skill
    // (src/skill-hit-model.js autoRecast; 10 T Hammer of Ash audit G3).
    // The "broken" pass (src/standing-still-break.js): a Mobility press moves you, so no standing-still auto-use recasts during it.
    common.standingStill = conditions.moving === false && conditions.standStillBroken !== true;
    // "Projectiles hitting the dummy" (Config tab; user decision 2026-11-12): the user's landing count for this setup's projectile
    // volleys, absent = automatic (best case). It wins at either distance (src/skill-hit-model.js landedOverride).
    { const saved = state.combat.projectileHits?.[source.setupKey]; common.projectileHits = Number.isInteger(saved) && saved >= 1 ? saved : null; }
    // Fervor from your unit buff set (W9 step 2: the Rating a level, Fervor Effect on its entry), else the combat pass's `buffs`.
    { const held = ownCombatHeld(playerBuffs) ?? lineEffects.combat?.buffs; common.fervor = { rating: held?.fervorRating || 0, effectPercent: held?.fervorEffectPercent || 0 }; }
    // Recipe gates the state settles on generic skill hits (Lich (6,3) both-sealed +10%; F6 2026-10-27, as the beam ledger at recipeState).
    // "+N Jump(s) when Blur is active" (record 600024: field 2006111 on Blur's state 4000060) reaches Chain Lightning's Jumps at Blur's held
    // share (src/support-hit-count-batch5.js chainLightningJumps); set only on a build with the line.
    if (modifierTexts.some((line) => /^\+\d+ Jump\(s\) when Blur is active$/i.test(String(line?.text ?? "").replace(/\s+/g, " ").trim()))) common.blurHeldShare = ownBlurHeldShare(lineConditionState);
    // "+N Horizontal Projectile Penetration(s) while Blur is (not) active" on a skill whose damage reads its Penetration (Blazing Bullet,
    // src/penetration-quantity.js): this pass's own Blur (your final buff set), so no measuring pass is needed.
    if (source.profile?.penetrationAdditional && modifierTexts.some(isBlurPenetrationLine)) common.blurHeldShare = ownBlurHeldShare({ playerBuffs });
    common.recipeState = { targetCursed, sealedLifeAndMana: aura.entries.some((entry) => entry.reservation?.resource === "life") && aura.entries.some((entry) => entry.reservation?.resource === "mana") };
    common.attributePool = attributePoolFor();
    common.lineIntake = lineIntake;
    // The pass's stat pool (TLI_POOL_STATS=oracle observes the hit's Max Spell Burst and Max Channeled Stacks on the call's own list).
    if (statOracle) common.statPool = statOracle;
    // Slices 2.2 / 2.3: the pass's pool for the hit's switched reads (Max Spell Burst, Max Channeled Stacks), under oracle and pool.
    common.statReader = statPool;
    // Slice 3.7 (src/speed-pool.js hitLevelHandle; null in ledger mode): the hit's own speed and crit terms through the pass pool, keyed by this source's setup.
    common.speedPool = hitLevelHandle(statPool, { key: castRateKey });
    common.extraCritOnly = markState.critOnlyLine ? [markState.critOnlyLine] : [];
    // Youga – The Ultimate One's first-pass effects (src/youga-ultimate-one.js yougaPreEffects: the Spell Burst rules and the
    // Clockwork Core lines that need no hit rate); the settled effects arrive through `extra` (resolveYougaUltimateOne).
    // Core audit B8: an ordinary Tangle Skill with 2+ activated Tangles uses × activated (src/tangle-model.js tangleHitEffects).
    const yougaPre = yougaPreEffects(lineConditionState.yougaUltimateOne, setup.setupKey), tangleCadence = tangleHitEffects(tangles, setup.setupKey);
    common.heroEffects = yougaPre && tangleCadence ? { ...yougaPre, ...tangleCadence } : yougaPre || tangleCadence;
    // Carino (hero trait audit B9; src/carino-traits.js): the ammo cycle's use-rate factor on Projectile skills (Q-H8), once the
    // measuring pass has the cast rate; Evil Ouroboros's returning hits and a Special Ammo cast's bonus lines arrive through `extra`.
    const carinoFactor = carinoRateEffects(setup);
    if (carinoFactor) common.heroEffects = common.heroEffects ? { ...common.heroEffects, rateFactor: (common.heroEffects.rateFactor || 1) * carinoFactor.rateFactor, rateNote: [common.heroEffects.rateNote, carinoFactor.rateNote].filter(Boolean).join("; ") } : carinoFactor;
    if (extra.carinoRecall || extra.carinoAdditional?.length) {
      // A hero's own effects passed in `extra` (Youga's settled states) replace common.heroEffects below, so the returning hit and the Special
      // Ammo lines join them there; a hero Recall already in them keeps its place (one returning-hit component per hit).
      const into = extra.heroEffects || common.heroEffects || {};
      const joined = { ...into, ...(extra.carinoRecall && !(extra.heroEffects && into.recall) ? { recall: extra.carinoRecall } : {}), ...(extra.carinoAdditional?.length ? { additional: [...(into.additional || []), ...extra.carinoAdditional] } : {}) };
      if (extra.heroEffects) extra = { ...extra, heroEffects: joined }; else common.heroEffects = joined;
    }
    const { carinoRecall: _carinoRecall, carinoAdditional: _carinoAdditional, ...plainExtra } = extra;
    extra = plainExtra;
    // Rehan (hero trait audit B10): Burst's own additional damage lines; Disarmed's use-rate factor on the player's Attack Skills.
    if (source.rehanAdditional?.length) common.heroEffects = { ...(common.heroEffects || {}), additional: [...(common.heroEffects?.additional || []), ...source.rehanAdditional] };
    if (Number.isFinite(source.rehanRateFactor) && source.rehanRateFactor !== 1) common.heroEffects = { ...(common.heroEffects || {}), rateFactor: (common.heroEffects?.rateFactor || 1) * source.rehanRateFactor, rateNote: [common.heroEffects?.rateNote, `Rehan – Disarmed (Ritual of Offering): the player's Attack Skills pause for ${r4((1 - source.rehanRateFactor) * 100)}% of the time (provisional)`].filter(Boolean).join("; ") };
    // Gemma: Three-Chambered Heart's Advanced Elemental Impact on the Main Skill's hits (game record 5941629).
    if (lineEffects.hero?.gemma?.advancedElementalImpact && setup.setupKey && setup.setupKey === resolvedMain?.setupKey) common.heroEffects = { ...(common.heroEffects || {}), advancedElementalImpact: lineEffects.hero.gemma.advancedElementalImpact };
    // Bing (hero trait audit B12; src/bing-traits.js): Blast Nova's bombs, Creative Genius's Ingenuity Overload casts and Contingency
    // Inspiration Machines, on the Main Skill only.
    const bingEffects = lineConditionState.bing?.heroEffects && setup.setupKey && setup.setupKey === lineConditionState.bing.mainSetupKey ? lineConditionState.bing.heroEffects : null;
    if (bingEffects) common.heroEffects = { ...(common.heroEffects || {}), ...bingEffects };
    // Selena (hero trait audit B13; src/selena-leftover-traits.js): Bard Song on the player's non-channeled, non-Mobility skills (the hit
    // model keeps triggered, rate-driven and Sentry skills on their own use model); Lonely Ensemble's Crimson Shades on the Main Terra.
    const bardEffects = singWithTheTide.bardSong?.heroEffects && setup.role !== "item-trigger" && !setup.rehanBurst && !(setup.tags || []).some((tag) => tag === "Channeled" || tag === "Mobility") ? singWithTheTide.bardSong.heroEffects : null;
    if (bardEffects) common.heroEffects = { ...(common.heroEffects || {}), bardSong: bardEffects };
    const shadeEffects = lineConditionState.crimsonShade?.heroEffects && setup.setupKey && setup.setupKey === resolvedMain?.setupKey ? lineConditionState.crimsonShade.heroEffects : null;
    if (shadeEffects) common.heroEffects = { ...(common.heroEffects || {}), crimsonShade: shadeEffects };
    // Lines for triggered skills (Hair-trigger, src/combat-states.js; core audit batch B3): applied by the hit model to triggered uses.
    common.triggeredSkillAdditional = lineEffects.combat?.buffs?.triggeredSkillAdditional || [];
    common.frameSnap = frameSnapTimers;
    // Census batch 6: the skills on the board (Scorching Pulse's Flame Core retrigger; src/minion-sentry-batch6.js).
    common.boardSkillNames = new Set(setups.filter((item) => item.enabled !== false && activeNames.has(item.name)).map((item) => item.name));
    // Chunk 9: the stat sheet's increased Movement Speed (the Mobility attacks' own 75% share, recipe 811059904) and Archery Bond's held "Projectile Quantity is fixed at 1".
    common.movementSpeedPercent = lineConditionState.movementSpeedPercent || 0;
    common.moveSpeed = lineConditionState.playerMoveSpeed;
    common.projectileQuantityFixed = empowerEffects.entries.some((entry) => entry.projectileFixed && entry.active);
    common.tagSpeedLines = empowerEffects.entries.flatMap((entry) => (entry.active ? (entry.lines || []).filter((line) => line.kind === "tagSpeed").map((line) => ({ tags: line.tags, source: `${entry.skill}: Euphoria`, text: line.text, value: line.average })) : []));
    // Tangle casts are triggered (Hair-trigger; user-supplied 2026-10-19, Google AI Mode answer, not tested in game).
    common.tangleSkill = (tangles.setups || []).some((item) => item.setupKey === setup.setupKey);
    // The planner's Main Skill (Sweeping Fury's 1000033 row needs Main Skill 6020000; every custom board skill has the "main" role).
    common.isMainSkill = Boolean(resolvedMain?.setupKey) && setup.setupKey === resolvedMain.setupKey;
    // Spell Burst Charge gained on your uses (src/spell-burst-refill.js; 15 T Chain Lightning audit G1): the uses of yours that raise 1000074,
    // measured by the hit pass (hitRateFacts.playerUseStreams, present only on a build with a refill line).
    if (hitRateFacts?.playerUseStreams) common.spellBurstUseStreams = hitRateFacts.playerUseStreams;
    // Demolisher Charges gained on your uses of a tagged skill (src/demolisher-charge-gains.js; 10 T Hammer of Ash audit G2): the hit pass's use
    // streams, on every Demolisher skill.
    // The "broken" pass (src/standing-still-break.js): a Sentry an auto-use medium recasts while standing still (Motionless) casts nothing
    // during a Mobility press that moves you, so its uses give no charge then.
    if (hitRateFacts?.demolisherUseStreams && source.profile?.demolisher) common.demolisherChargeGains = demolisherChargeGains(demolisherGainLines, conditions.standStillBroken === true ? hitRateFacts.demolisherUseStreams.map((stream) => stream.autoRecastSeconds > 0 ? { ...stream, usesPerSecond: 0 } : stream) : hitRateFacts.demolisherUseStreams);
    // The walk of the Demolisher Charges and the casts they trigger (src/demolisher-events.js): this pass's feedback (Raging Warcry's restoration).
    if (demolisherEventListener && source.profile?.demolisher) {
      if (!hitRateFacts) common.demolisherWalk = true;
      else if (hitRateFacts.demolisherEvents) common.demolisherEvents = { skills: hitRateFacts.demolisherEvents.skills, feedback: demolisherFeedback(empowerEffects.entries) };
    }
    // Miraculous Gain's Main Skill triggers (user-supplied 2026-10-19): extra uses of the Main Skill.
    common.extraTriggeredUses = miraculousGain?.mainSkillUsesPerSecond > 0 && setup.setupKey === resolvedMain?.setupKey ? { usesPerSecond: miraculousGain.mainSkillUsesPerSecond, label: "Miraculous Gain triggers", note: miraculousGain.text } : null;
    // Main Skill triggers from legendary lines (src/main-skill-retriggers.js; legendary audit batch 2, provisional): extra full uses.
    // An item-granted Main Skill takes its uses from triggers only (itemMainSkillProfile below), so it is skipped here.
    if (setup.setupKey && setup.setupKey === resolvedMain?.setupKey && !setup.itemGranted) {
      const cooldownSeconds = skillHitTiming(source.profile)?.cooldownSeconds || 0;
      const retrigger = mainSkillRetriggers(modifierTexts, { moving: conditions.moving, maxBlessingStacks: (blessings?.entries || []).reduce((sum, entry) => sum + (Number(entry.maxStacks) || 0), 0), castSpeedFactor: common.castSpeed?.factor || 1, channeled: (setup.tags || []).includes("Channeled"), cooldownSeconds, manualUsesPerSecond: cooldownSeconds > 0 ? 1 / cooldownSeconds : 0, mainSkillName: setup.name, attackProjectileUses, attackMobilityUses, mainShadowStrike: skillTagsWithSupportChanges(setup.tags || [], setup).has("Shadow Strike") });
      if (retrigger.usesPerSecond > 0) {
        const label = retrigger.sources.filter((item) => item.active).map((item) => `${item.source}: ${item.text}`).join("; ");
        common.extraTriggeredUses = { components: [...(common.extraTriggeredUses?.components || []), ...retrigger.components], usesPerSecond: (common.extraTriggeredUses?.usesPerSecond || 0) + retrigger.usesPerSecond, label: [common.extraTriggeredUses?.label, `Main Skill triggers (${label}; provisional)`].filter(Boolean).join(" + "), note: [common.extraTriggeredUses?.note, retrigger.sources.filter((item) => item.active).map((item) => item.reason).join("; ")].filter(Boolean).join("; ") };
      }
      // Nether King's Divinity: Banishment's Steep Strike Bonus Effect (affix 802178624; src/main-skill-retriggers.js): read in the hit model, which
      // knows the skill's Steep Strike chance and its own casts (3 T Berserking audit G1).
      if (steepTriggerSpec) common.steepStrikeTrigger = steepTriggerSpec;
    }
    // Item-granted Main Skill (src/item-main-skill-replacement.js; 2026-10-26): a rate model from its triggers and the runtime base.
    const itemMain = setup.itemGranted ? itemMainSkillProfile(source, { castSpeedFactor: common.castSpeed?.factor || 1, miraculous: common.extraTriggeredUses, guardUses: extra.itemMainGuardUses || null }) : null;
    if (itemMain) { common.profile = itemMain.profile; common.extraTriggeredUses = null; }
    const { itemMainGuardUses: _itemMainGuardUses, ...restExtra } = extra;
    extra = restExtra;
    Object.assign(common, extra);
    // Insatiable Greed: node 114 reads the increased Attack Speed (attr 6001 mod 3) with the reader's query, so the character's increased
    // Attack Speed (the weapon model's pool: untagged and "Attack and Cast Speed" lines, the held Aura / Aim / Blessing / support-buff lines)
    // plus the tag-scoped lines this skill's tags reach; not the setup's own support lines (inferred, as Play Safe's character Cast Speed).
    if (insatiableGreed) {
      // Slice 3.4 (src/speed-pool.js scopedSpeedAt / chargePoolAt): under TLI_POOL_SPEED=pool / oracle the scoped lines and the pool's two
      // terms go through the pass pool under this setup's key and are read back (no pool, or ledger: today's values).
      const scopedKey = setup.setupKey ?? source.setupKey ?? setup.name;
      const scoped = scopedSpeedAt(statPool, "scoped:insatiableGreed", scopedKey, (sourceTexts === modifierTexts ? scopedAttackSpeedFor : scopedAttackSpeedAdjuster({ modifierTexts: sourceTexts, weaponLineKind: classifyWeaponAttackLine }))(skillTagsWithSupportChanges(source.profile.tags || setup.tags || [], setup)));
      common.attackSpeedToChargePool = chargePoolAt(statPool, "chargePool:insatiableGreed", scopedKey, { weaponIncreased: sourceWeapon?.attackSpeed?.increasedPercent, scopedIncreased: scoped.increased });
      // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only): the pool beside the record view with the setup's query.
      if (speedOracle) observeChargePool(`insatiableGreed:${setup.setupKey ?? source.setupKey ?? setup.name}`, { weaponAttackSpeed: sourceWeapon?.attackSpeed, scopedLines: scoped.lines, pool: common.attackSpeedToChargePool, setup, tags: source.profile.tags || setup.tags || [], isMain: Boolean(resolvedMain?.setupKey) && setup.setupKey === resolvedMain.setupKey, list: sourceTexts, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
    }
    if (source.profile.weaponScaling) {
      common.weapon = sourceWeapon; common.attackSpeed = sourceWeapon.attackSpeed;
      // Tag-scoped Attack Speed (W6 follow-up, 2026-11-03; src/recipe-hit-aggregates.js scopedAttackSpeedAdjuster): the lines that write
      // Attack Speed on skill tags reach this attack by its tags with its supports' tag changes (Rapid Advance makes Split Shot Channeled,
      // so "+3% Attack and Cast Speed for Channeled Skills" speeds it up).
      // Slice 3.4: the scoped lines through the pass pool under this setup's key (src/speed-pool.js scopedSpeedAt), every attack hit.
      const scopedSpeed = scopedSpeedAt(statPool, "scoped:hit", setup.setupKey ?? source.setupKey ?? setup.name, (sourceTexts === modifierTexts ? scopedAttackSpeedFor : scopedAttackSpeedAdjuster({ modifierTexts: sourceTexts, weaponLineKind: classifyWeaponAttackLine }))(skillTagsWithSupportChanges(source.profile.tags || setup.tags || [], setup)));
      if (scopedSpeed.lines.length && sourceWeapon.attackSpeed) {
        const base = sourceWeapon.attackSpeed, increasedPercent = base.increasedPercent + scopedSpeed.increased, additionalFactor = base.additionalFactor * scopedSpeed.additional.reduce((factor, value) => factor * Math.max(0, 1 + value / 100), 1);
        common.attackSpeed = { ...base, increasedPercent, additionalFactor, sources: [...base.sources, ...scopedSpeed.lines], factor: (base.weaponAttacksPerSecond || 0) * Math.max(0, 1 + increasedPercent / 100) * additionalFactor };
      }
      // Spell-only crit damage ("+X% Spell Critical Strike Damage" talents/slates) does not reach attacks.
      // Alternate dual wielding (user-confirmed 2026-10-14): each hand's chance by the same rule (sourceWeapon.crit.hands).
      // Lucky per crit determination (research/lucky-crit-mechanics-2026-10-27.md, verdict A): a weapon crit with part-time terms
      // converts each time state on its own (src/crit-time-states.js), and a part-time Lucky grant holds its share of the time.
      const attackLucky = (states) => { const rolls = lineEffects.combat?.lucky?.critRolls || 1, luckyShare = lineEffects.combat?.lucky?.critPartialShare || 0; return (1 - luckyShare) * luckyChanceOverStates(states, rolls) + luckyShare * luckyChanceOverStates(states, Math.max(2, rolls)); };
      const attackChance = (spell, weaponCrit) => attackLucky(spell.lineCrit?.sentryRating ? [{ weight: 1, plainChancePercent: Math.min(100, weaponCrit.rating * (1 + (weaponCrit.increasedRatingPercent + spell.lineCrit.sentryRating) / 100) / Math.max(1e-9, 1 + weaponCrit.increasedRatingPercent / 100) / 100) }] : weaponCrit.states || [{ weight: 1, plainChancePercent: weaponCrit.chancePercent }]);
      // "per recent non-Critical Strike" stacks (2026-10-15) count the attack's own non-crit hits (its weapon crit chance).
      const attackCrit = (castsPerSecond) => { const spellFirst = critFor(castsPerSecond); const spell = spellFirst.conditionalSources.some((item) => item.nonCrit) ? critFor(castsPerSecond, attackChance(spellFirst, sourceWeapon.crit)) : spellFirst; const spellOnly = spell.spellOnlyCriticalDamagePercent || 0; return { ...spell, criticalDamagePercent: spellOnly ? Math.max(100, spell.criticalDamagePercent - spellOnly) : spell.criticalDamagePercent, combatCriticalDamagePercent: spellOnly ? spell.combatCriticalDamagePercent - spellOnly : spell.combatCriticalDamagePercent, criticalChancePercent: attackChance(spell, sourceWeapon.crit), hands: sourceWeapon.crit.hands ? sourceWeapon.crit.hands.map((hand) => ({ ...hand, criticalChancePercent: attackChance(spell, hand) })) : null, rating: sourceWeapon.crit.rating, attackCrit: sourceWeapon.crit }; };
      const first = calculateSkillHit({ ...common, crit: attackCrit(0) });
      // Recent-strike stacks count crit events: every landing hit event (SS14 client R-b, 2026-11-04; was the determinations, 2026-10-27).
      return calculateSkillHit({ ...common, crit: attackCrit(first.rate.critEventsPerSecond ?? first.rate.hitsPerSecond) });
    }
    const first = calculateSkillHit({ ...common, crit: critFor(0) });
    // True Flame Immolation's stacks consumed follow the skill's Cooldown Recovery Speed (the hit model's cooldown factor).
    if (itemMain?.refill) common.profile = itemMain.refill(first.rate.cooldownFactor);
    const settled = calculateSkillHit({ ...common, crit: critFor(first.rate.critEventsPerSecond ?? first.rate.hitsPerSecond) });
    return itemMain ? { ...settled, itemMainSkill: itemMain.summary(common.profile) } : settled;
  };
  let skillHits = allHitSources.map((source) => computeSkillHit(source));
  // Dual Kismet: Hunter's Hand: the player's uses of the enabled board skills tagged Attack + Horizontal (game tags 6001090 / 6001111;
  // gear / pact triggered skills and triggered uses do not count, provisional) set its trigger rate; the Main Skill is computed again.
  if (modifierTexts.some((line) => line.origin !== "derived" && !line.lineEffect && HUNTERS_HAND_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim()))) {
    const qualifying = skillHits.map((hit, index) => ({ hit, setup: allHitSources[index]?.setup })).filter(({ hit, setup }) => setup && setup.role !== "item-trigger" && !setup.rehanBurst && isAttackHorizontalProjectile(setup.tags || []) && hit?.rate?.playerUsesPerSecond > 0);
    const firsts = qualifying.map(({ hit }) => hit.rate.firstUseSeconds).filter((value) => Number.isFinite(value) && value >= 0);
    attackProjectileUses = { usesPerSecond: qualifying.reduce((total, { hit }) => total + hit.rate.playerUsesPerSecond + ownMultistrikeRepeats(hit), 0), firstUseSeconds: firsts.length ? Math.min(...firsts) : null, skills: qualifying.map(({ setup }) => setup.name) };
    const mainIndex = allHitSources.findIndex((source) => source.setup?.setupKey && source.setup.setupKey === resolvedMain?.setupKey);
    if (mainIndex >= 0) {
      const mainSetup = allHitSources[mainIndex].setup;
      const recomputed = mainSetup.itemGranted && mainSetup.name === "Barrier Burst" ? skillHits[mainIndex] : computeSkillHit(allHitSources[mainIndex]);
      const hunter = mainSkillRetriggers(modifierTexts.filter((line) => HUNTERS_HAND_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim())), { mainSkillName: mainSetup.name, channeled: !mainSetup.itemGranted && (mainSetup.tags || []).includes("Channeled"), attackProjectileUses }).sources.filter((item) => !item.active);
      // Active, but the Main Skill's cooldown (or one-at-a-time ground effect) already sets its rate: triggers fill only the gap to 1 ÷ cooldown.
      if (!hunter.length && !(recomputed.notes || []).some((note) => /uses\/s by the player/.test(note))) hunter.push({ source: "Dual Kismet: Hunter's Hand", reason: "the Main Skill's cooldown already sets its use rate (triggers only fill the gap up to 1 ÷ cooldown)" });
      skillHits[mainIndex] = hunter.length ? { ...recomputed, notes: [...(recomputed.notes || []), ...hunter.map((item) => `${item.source}: Main Skill trigger inactive — ${item.reason}.`)] } : recomputed;
    }
  }
  // Banishment: Shadow Strike (src/main-skill-retriggers.js, affix 151352640): every cast instance of an Attack Mobility skill (1000069 on
  // [Mobility, Attack]: your presses at the press rotation's cadence, Spell Burst's automatic casts and triggered casts; not Multistrike repeats,
  // which make no new instance) triggers the Main Shadow Strike skill twice; the Main Skill is computed again with that rate. The Main Skill's own
  // casts are left out (the record has no notMine guard: an Attack Mobility Main Skill would trigger itself; open question
  // banishment-shadow-strike-trigger). Skills with no modeled hit are not counted.
  if (modifierTexts.some((line) => line.origin !== "derived" && !line.lineEffect && SHADOW_STRIKE_TRIGGER_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim()))) {
    const mainIndex = allHitSources.findIndex((source) => source.setup?.setupKey && source.setup.setupKey === resolvedMain?.setupKey);
    const qualifying = skillHits.map((hit, index) => ({ hit, setup: allHitSources[index]?.setup, index })).filter(({ hit, setup, index }) => setup && index !== mainIndex && setup.role !== "item-trigger" && !setup.rehanBurst && hit?.modeled && isAttackMobility(skillTagsWithSupportChanges(setup.tags || [], setup)));
    const instances = (hit) => Math.max(0, (Number(hit.rate?.usesPerSecond) || 0) - (Number(hit.rate?.usesBySource?.multistrikeRepeat) || 0));
    const live = qualifying.filter(({ hit }) => instances(hit) > 0);
    const firsts = live.map(({ hit }) => hit.rate.firstUseSeconds).filter((value) => Number.isFinite(value) && value >= 0);
    attackMobilityUses = { usesPerSecond: live.reduce((total, { hit }) => total + instances(hit), 0), firstUseSeconds: firsts.length ? Math.min(...firsts) : null, skills: live.map(({ setup }) => setup.name) };
    if (mainIndex >= 0 && !allHitSources[mainIndex].setup.itemGranted) skillHits[mainIndex] = computeSkillHit(allHitSources[mainIndex]);
  }
  // Barrier Burst (item-granted Main Skill): a Guard Barrier follows its channeled skill's uses (every 5), which the pass above measured.
  const barrierBurstIndex = allHitSources.findIndex((source) => source.setup?.itemGranted && source.setup.name === "Barrier Burst");
  if (barrierBurstIndex >= 0 && (barrierSources || []).length) skillHits[barrierBurstIndex] = computeSkillHit(allHitSources[barrierBurstIndex], { itemMainGuardUses: new Map(skillHits.map((hit) => [hit.setupKey, hit.rate?.usesPerSecond || 0])) });
  // Erika (Wind Stalker; src/erika-wind-stalker.js): Stalker, Cat's Punches' initial Multistrike Count, Cat's Scratch and Hunting
  // Instinct (Cat's Night Safari) act on the Multistrike sequences. Their stacks follow the hits' Max Multistrike Count events, so
  // the multistriking hits are computed again with the settled states (the sequence timing does not depend on them).
  const windStalker = lineConditionState.windStalker ? resolveWindStalker({ state: lineConditionState.windStalker, hits: skillHits }) : null;
  if (windStalker) {
    skillHits = skillHits.map((hit, index) => { const effects = windStalker.effectsFor(hit); return effects ? computeSkillHit(allHitSources[index], { multistrikeEffects: effects }) : hit; });
    // The badges and the line-effect entries read the settled state (src/hero-trait-modules.js).
    lineConditionState.windStalker = windStalker;
    const settled = resolveHeroModules(modifierTexts.filter((line) => line.origin === "trait"), lineConditionState).entries.filter((entry) => entry.module === "stalker");
    lineEffects.lines = [...lineEffects.lines.filter((entry) => entry.module !== "stalker"), ...settled];
  }
  // Youga – The Ultimate One (src/youga-ultimate-one.js): the trait skills' uptimes, Recall, Centralization and Governance follow
  // the supported skill's hit and crit rates, so that skill (and any cooldown-bound skill, for the crit cooldown reduction) is
  // computed again with the settled effects. The 5 s / 20 s windows follow the trait skills' cast schedule (t = 0, then on
  // cooldown): the supported skill's damage in each state relative to the sustained one, as a steps part.
  // The dummy's state the Alternate Spacetime readers settle against (skill-mechanics census batch 2): crowd control types, the Trauma
  // model's steady stacks (the probe pass's facts), Numbed stacks and the Curse limit.
  const dummyBuffs = enemyBuffSet(lineConditionState);
  const yougaTarget = { crowdControlTypes: dummyBuffs?.crowdControlTypes() ?? lineEffects.combat?.crowdControl ?? [],
    crowdControlCount: dummyBuffs ? dummyBuffs.crowdControlCount() : (lineEffects.combat?.crowdControl || []).reduce((total, type) => total + Number(lineEffects.combat?.crowdControlShares?.[type] ?? 1), 0), traumaStacks: hitRateFacts?.trauma?.steadyActiveStacks ?? 0, numbedStacks: (dummyBuffs ? dummyBuffs.level("Numbed") : lineEffects.combat?.debuffs?.numbedStacks) || 0, curseSlots: curseLimit?.maximum ?? 1,
    frostbite: { rating: (dummyBuffs ? dummyBuffs.level("Frostbite") : lineEffects.combat?.debuffs?.frostbiteRating) || 0, effectPercent: lineEffects.combat?.debuffs?.frostbiteEffectPercent || 0, effectFactor: lineEffects.combat?.debuffs?.frostbiteEffectFactor ?? 1 } };
  const yougaUltimateOne = lineConditionState.yougaUltimateOne ? resolveYougaUltimateOne({ state: lineConditionState.yougaUltimateOne, hits: skillHits, target: yougaTarget }) : null;
  const yougaTimedParts = [];
  if (yougaUltimateOne) {
    skillHits = skillHits.map((hit, index) => { const effects = yougaUltimateOne.effectsFor(hit); return effects ? computeSkillHit(allHitSources[index], { heroEffects: effects }) : hit; });
    const mainIndex = skillHits.findIndex((hit) => hit.key === yougaUltimateOne.mainHitKey);
    const sustainedDps = mainIndex >= 0 ? skillHits[mainIndex].combat.dps : 0;
    if (yougaUltimateOne.windowStates.length && sustainedDps > 0) {
      const cache = new Map();
      const dpsAt = (at) => { const key = JSON.stringify(at); if (!cache.has(key)) cache.set(key, computeSkillHit(allHitSources[mainIndex], { heroEffects: yougaUltimateOne.effectsAt(at) }, { record: false }).combat.dps); return cache.get(key); };
      const points = yougaUltimateOne.windowStates.map(({ time, at }) => [time, dpsAt(at) / sustainedDps - 1]);
      if (points.some(([, level]) => Math.abs(level) > 1e-12)) yougaTimedParts.push({ id: `youga:${yougaUltimateOne.mainHitKey}`, type: null, reach: "hit", keys: [yougaUltimateOne.mainHitKey], percent: 100, schedule: { kind: "steps", points, sustained: 0 } });
    }
    // The badges and the line-effect entries read the settled state (src/hero-trait-modules.js).
    lineConditionState.yougaUltimateOne = yougaPlainState(yougaUltimateOne);
    const settled = resolveHeroModules(modifierTexts.filter((line) => line.origin === "trait"), lineConditionState).entries.filter((entry) => /^youga/.test(entry.module || ""));
    lineEffects.lines = [...lineEffects.lines.filter((entry) => !/^youga/.test(entry.module || "")), ...settled];
    // A support's "+N Jumps for the supported skill" on the Clockwork Core skill raises I Will Hunt You Down's Max Recall Count, which the
    // support effects (resolved above, before this model) could not see: re-status that clause from the solved Recall, so the stored result
    // matches the tooltip rule (src/skill-coverage.js refineSupportClause). Status only (research/ice-lances-jump-support-2026-12-01.md).
    const recall = yougaUltimateOne.core?.applied ? yougaUltimateOne.projectile : null;
    const coreSetup = recall ? setups.find((setup) => setup.setupKey === yougaUltimateOne.core.setupKey) : null;
    for (const clause of coreSetup?.supportEffects?.clauses || []) {
      if (clause.family !== "supportJumps" || !(recall.jumps?.sources || []).some((line) => (line.source === `Support: ${clause.support}` || line.source === clause.source) && line.text === clause.text)) continue;
      const read = recall.recallBonus > 0 && (yougaUltimateOne.solved?.recallHitsPerUse || 0) > 0;
      Object.assign(clause, read
        ? { status: "In calc", reason: `+${recall.recallBonus} Max Recall Count from ${recall.jumps.total} Jump${recall.jumps.total === 1 ? "" : "s"} (I Will Hunt You Down): ${recall.maxRecall} Recalls per projectile, each a full hit on the dummy; the Jump itself needs another enemy`, consumers: ["youga-recall"], damage: true }
        : { status: "Not on dummy", reason: "a Jump goes to another enemy; no Recall bonus reads it in this build", consumers: [], damage: false });
    }
  }
  // Stray Bird's Return (2026-10-28, provisional; open question first-aember-crafting lists it): "Normal Projectiles will return after
  // reaching their max range and will hit enemies on their path again". As Carino's Evil Ouroboros: on one dummy only a projectile
  // that passes through it reaches its max range, so a Horizontal Projectile skill with Penetration (≥ 1, or the item's Stray Bird
  // keyword "Attack Horizontal Projectiles always Penetrate" on an Attack) hits it once more on the way back as a full hit, with the
  // "+X% additional Returning Projectile Damage" lines (game recipe 775506, tag 6001114 Projectile return) on that hit only. Best case:
  // the dummy stands on the return path (the same switch as Carino's, carinoReturningHits). Carino's own model takes precedence.
  const strayClean = (line) => String(line?.text || "").replace(/\s+/g, " ").trim();
  // Every return of a projectile through the dummy (this one and Carino's below) takes the "+X% additional Returning Projectile Damage"
  // lines: records 775506 and 956328064's third write are attr 5719 mod 4 on [Projectile return 6001114, Projectile 6001110], with no Attack or
  // Horizontal tag and no item gate (the Stray Bird hover's "for Attack Horizontal Projectiles" is narrower than the record), each its own factor.
  // Stray Bird's "Attack Horizontal Projectiles always Penetrate" (956328064's label 3001036 on [Attack, Horizontal]) lets those skills pass
  // through the dummy whatever their Penetration, for either return. Banishment's Projection grants the same label with no tag at 5 stacks
  // (affix 270587072 row 3, src/nether-king-authority.js): "Horizontal Projectiles always Penetrate", any Horizontal Projectile skill.
  const returningLines = modifierTexts.map((line) => ({ line, match: strayClean(line).match(/^\+(\d+(?:\.\d+)?)% additional Returning Projectile Damage(?: for Attack Horizontal Projectiles)?$/i) }))
    .filter(({ match }) => match).map(({ line, match }) => ({ source: line.source, text: strayClean(line), value: Number(match[1]) * (line.multiplier ?? 1) }));
  const alwaysPenetrateLabels = modifierTexts.map((line) => strayClean(line).match(/^(Attack )?Horizontal Projectiles always Penetrate$/i)).filter(Boolean).map((match) => ({ attackOnly: Boolean(match[1]) }));
  const passesThrough = (setup, mechanics) => {
    const tags = new Set(setup?.tags || []), own = mechanics.penetration.total >= 1;
    const label = tags.has("Horizontal") && tags.has("Projectile") && alwaysPenetrateLabels.some((item) => !item.attackOnly || tags.has("Attack"));
    return { passes: own || label, byLabel: !own && alwaysPenetrateLabels.length > 0 };
  };
  const alwaysPenetrateText = alwaysPenetrateLabels.some((item) => item.attackOnly) ? "Stray Bird: Attack Horizontal Projectiles always Penetrate" : "Banishment's Projection: Horizontal Projectiles always Penetrate";
  const strayLine = modifierTexts.some((line) => /^Normal Projectiles will return after reaching their max range and will hit enemies on their path again$/i.test(strayClean(line)));
  // "X% chance for Attack Horizontal Projectiles to return" (Nether King node, record 763512704; Ghost Blade ES audit G8, user decision
  // 2026-12-16): rows on 1000074 (your use) and 1000060 (a triggered use), `mine` [Attack 6001090, Horizontal 6001111], gate 188 at p0, node
  // 624 (bOnlyNextLoop, bOnlyNextLoopAction) adds label 3001050 ("projectiles can return", the label Stray Bird's 248940 and Evil
  // Ouroboros's 51118504 hold outright) to that cast's next loop action (proven at the data level). Each copy is its own row and gate, so a
  // use returns at 1 − Π(1 − p); every use of yours rolls it (presses, Multistrike repeats, Spell Burst casts, triggered uses: the hit
  // model's uses), and a return through the dummy is the Stray Bird return on that share of the uses (a fresh hit state per return, client
  // research/oq-r3-r4-rea-2026-11-04.md; the whole way back, inferred as Stray Bird's). Inferred: a Sentry's casts are its own unit's
  // (record 30560's rows on 1000074 reach Ghost Blade's Sentry through node 111), so a Sentry skill's projectiles do not roll it, and the
  // deploy cast's next loop action fires none. Open question projectile-return-chance.
  const returnChanceLines = modifierTexts.map((line) => ({ line, match: strayClean(line).match(/^\+?(\d+(?:\.\d+)?)% chance for Attack Horizontal Projectiles to return$/i) }))
    .filter(({ match }) => match).map(({ line, match }) => ({ source: line.source, text: strayClean(line), value: Number(match[1]) * (line.multiplier ?? 1) }));
  const returnChanceShare = 1 - returnChanceLines.reduce((product, line) => product * (1 - Math.min(1, Math.max(0, line.value / 100))), 1);
  const returnChance = returnChanceLines.length ? { share: returnChanceShare, lines: returnChanceLines.map((line) => ({ source: line.source, text: line.text, value: line.value })), setups: [] } : null;
  const returnSwitchOff = requestedConditions.carinoReturningHits === false;
  if (returnChance) returnChance.reason = probeDebuffHitRates ? "measuring pass" : lineConditionState.carino?.returning ? "Carino's Evil Ouroboros return is modeled instead (every projectile returns)" : returnSwitchOff ? "the returning-projectiles switch is off" : strayLine ? "Stray Bird's Return already returns every projectile" : null;
  const strayReturn = !probeDebuffHitRates && !lineConditionState.carino?.returning && !returnSwitchOff && (strayLine || returnChanceShare > 0);
  if (strayReturn) {
    skillHits.forEach((hit, index) => {
      const source = allHitSources[index], tags = new Set(source?.setup?.tags || []);
      // The chance rows read the use's event tags: the skill's own and its supports' tag changes (wiring audit W1).
      const eventTags = strayLine ? tags : skillTagsWithSupportChanges(source?.setup?.tags || [], source?.setup);
      if (!hit?.modeled || !eventTags.has("Projectile")) return;
      const skip = (reason) => { if (!strayLine) returnChance.setups.push({ setupKey: hit.setupKey, name: hit.name, active: false, reason }); };
      if (!strayLine && !(eventTags.has("Attack") && eventTags.has("Horizontal"))) return skip("not an Attack Horizontal Projectile skill");
      if (!strayLine && hit.profile?.sentry) return skip("a Sentry's attacks are its own casts, not your uses (inferred: record 30560's use rows reach the Sentry through node 111)");
      const mechanics = projectileMechanics(source.setup, modifierTexts);
      const through = passesThrough(source.setup, mechanics), penetrates = through.passes;
      const strike = hit.components.find((component) => !component.addedOnly);
      const strikeKey = strike ? strike.strikeKey ?? strike.key : null;
      if (mechanics.recallBlock) return skip(`cannot return: ${mechanics.recallBlock}`);
      if (!penetrates) return skip("its projectiles stop at the dummy (no Penetration), so they never reach their max range");
      if (!strikeKey) return skip("no projectile hit group");
      // The return path (src/returning-projectiles.js, 2026-11-20 R1): Stray Bird's states no distance, read as the whole way back.
      const path = returnPathHit({ skill: source.setup?.name ?? hit.name, returnPercent: 100, standingMeters: standingMetersOf(lineConditionState), rangePercent: projectileRangePercent(modifierTexts) });
      if (!path.hits) return skip(path.reason);
      const additional = returningLines;
      const share = strayLine ? 1 : returnChanceShare;
      const passText = mechanics.penetration.total >= 1 ? `${mechanics.penetration.total} Penetration` : alwaysPenetrateText;
      const recall = strayLine
        ? { recallsPerProjectile: 1, shareOfUses: 1, hitsFactor: 1, strikeKey, additional, note: `Stray Bird's Return (provisional): each projectile passes through the dummy (${passText}), returns from its max range and hits it once more` }
        : { recallsPerProjectile: 1, shareOfUses: share, hitsFactor: share, shareWhere: "that roll the return", strikeKey, additional, note: `${returnChanceLines.length} × "X% chance for Attack Horizontal Projectiles to return" (${returnChanceLines.map((line) => `${line.value}%, ${line.source}`).join("; ")}; record 763512704, label 3001050; provisional, open question projectile-return-chance): ${Math.round(share * 10000) / 100}% of your uses return; each such projectile passes through the dummy (${passText}), returns from its max range and hits it once more` };
      const returned = computeSkillHit(source, { carinoRecall: recall });
      if (strayLine) returned.strayBirdReturn = { active: true, alwaysPenetrate: through.byLabel, returningAdditional: additional.map((line) => line.text) };
      else {
        returned.projectileReturn = { active: true, share, alwaysPenetrate: through.byLabel, returningAdditional: additional.map((line) => line.text) };
        returnChance.setups.push({ setupKey: hit.setupKey, name: hit.name, active: true, share, alwaysPenetrate: through.byLabel, reason: `${Math.round(share * 10000) / 100}% of its uses return through the dummy (${passText}); ${path.reason}` });
      }
      skillHits[index] = returned;
    });
  }
  // Deterioration's shared count on the dummy (6 T Corrosive Throw D2, 2026-11-20; research/build-6t-corrosive-throw-deterioration-2026-11-20.md
  // §3): Blight (record 450575264) reads every buff-180 instance the dummy holds, from every caster and skill (0x141d16f40 counts key 0), not the
  // inflicting skill's own. Each hit's applications per second do not depend on Blight, so the Deterioration hits are computed once more with
  // every skill's applications (`deteriorationShared`, kept by later recomputes). Notes and fields set on a hit after its computation (Hunter's
  // Hand's notes, Stray Bird's state) are kept. The cap of 99 instances (D3) is settled on the same total. Carino's returns and the Seething Spirit's casts, computed below, are not in the count.
  const settleSharedDeterioration = () => {
    const deterioration = lineEffects.combat?.deterioration;
    if (!deterioration) return;
    const appliers = skillHits.map((hit, index) => ({ hit, index })).filter(({ hit }) => hit?.modeled && hit.deterioration?.applicationsPerSecond > 0);
    if (!appliers.length) return;
    const total = appliers.reduce((sum, { hit }) => sum + hit.deterioration.applicationsPerSecond, 0);
    // Blight reads the count; the cap of 99 (D3) is on every skill's instances together, so it is settled on the total too.
    if (!deterioration.takenPerStack?.length && !(total * (deterioration.heldSeconds ?? 1) > (deterioration.maxInstances ?? Infinity))) return;
    const shared = { applicationsPerSecond: total, sources: appliers.map(({ hit }) => ({ name: hit.name, applicationsPerSecond: hit.deterioration.applicationsPerSecond })) };
    for (const { hit, index } of appliers) {
      const fresh = computeSkillHit(allHitSources[index], { deteriorationShared: shared });
      const kept = Object.fromEntries(Object.keys(hit).filter((key) => !(key in fresh)).map((key) => [key, hit[key]]));
      const notes = [...(fresh.notes || []), ...(hit.notes || []).filter((note) => !(fresh.notes || []).includes(note) && !/: Deterioration/.test(note))];
      skillHits[index] = { ...fresh, ...kept, notes };
    }
  };
  settleSharedDeterioration();
  // Carino (hero trait audit B9; src/carino-traits.js; provisional readings, src/open-questions.js):
  // - Evil Ouroboros: a Horizontal Projectile skill with at least 1 Penetration passes through the dummy, reaches its max range and
  //   returns, hitting it once more (the hit model's returning-hit component, as Youga's Recall; best-case switch carinoReturningHits).
  // - Special Ammo: a share of the Projectile casts consume one (or, under Magic Shot, several) Special Ammo and gain the slot
  //   supports' hit effects with the "if a Special Ammo is consumed" lines: each support set is a variant hit (the support at Lv. 20
  //   added to the setup), and the hit's per-use damage is the cast-weighted mix. Their ailment / DoT effects are not modeled.
  const carinoFinal = lineConditionState.carino && !probeDebuffHitRates ? lineConditionState.carino : null;
  if (carinoFinal) {
    const projectileIndexes = skillHits.map((hit, index) => hit.modeled && (allHitSources[index].setup?.tags || []).includes("Projectile") ? index : -1).filter((index) => index >= 0);
    const returning = carinoFinal.returning;
    const recallFor = new Map();
    if (returning) {
      returning.setups = [];
      for (const index of projectileIndexes) {
        const hit = skillHits[index], source = allHitSources[index];
        const mechanics = projectileMechanics(source.setup, modifierTexts);
        const strike = hit.components.find((component) => !component.addedOnly);
        const strikeKey = strike ? strike.strikeKey ?? strike.key : null;
        // The return path (src/returning-projectiles.js, 2026-11-20 R1): back over returning.percent of the shot's range, so it passes the dummy
        // only when the standing distance lies on it (Split Shot: 7.5–30 m; close 0 m and Distant 6 m miss, 10 m hits).
        const path = returnPathHit({ skill: source.setup?.name ?? hit.name, returnPercent: returning.percent, standingMeters: standingMetersOf(lineConditionState), rangePercent: projectileRangePercent(modifierTexts) });
        const through = passesThrough(source.setup, mechanics);
        if (path.known && returning.on && !mechanics.recallBlock && through.passes && strikeKey) returning.readsDistance = true;
        const reason = !returning.on ? "the returning-projectiles switch is off" : mechanics.recallBlock ? `cannot return: ${mechanics.recallBlock}` : !through.passes ? "its projectiles stop at the dummy (no Penetration), so they never reach their max range" : !strikeKey ? "no projectile hit group" : !path.hits ? path.reason : "";
        returning.setups.push({ setupKey: hit.setupKey, name: hit.name, active: !reason, penetration: mechanics.penetration.total, ...(through.byLabel ? { alwaysPenetrate: true } : {}), ...(!reason && returningLines.length ? { returningAdditional: returningLines.map((line) => line.text) } : {}), ...(path.known ? { returnPath: { rangeMeters: path.rangeMeters, fromMeters: path.fromMeters } } : {}), reason: reason || `${through.byLabel ? alwaysPenetrateText : `${mechanics.penetration.total} Penetration`}: each projectile passes through the dummy, returns over ${returning.percent}% of its range and hits it again as a full hit; ${path.reason}` });
        if (reason) continue;
        const recall = { recallsPerProjectile: 1, shareOfUses: 1, hitsFactor: 1, strikeKey, additional: returningLines, note: `Evil Ouroboros (hero trait audit B9, provisional): each projectile passes through the dummy (${through.byLabel ? alwaysPenetrateText : `${mechanics.penetration.total} Penetration`}), returns over ${returning.percent}% of its range and hits it once more as a full hit (best case: the dummy on the return path)` };
        recallFor.set(index, recall);
        skillHits[index] = computeSkillHit(source, { carinoRecall: recall });
      }
    }
    const special = carinoFinal.special;
    if (special?.variants?.length) {
      const catalogSkill = (name) => catalogSkillsByName.get(name);
      for (const index of projectileIndexes) {
        const base = skillHits[index], source = allHitSources[index];
        if (!(base.combat?.perUse > 0)) continue;
        let perUse = 0, perUseBefore = 0, weightSum = 0;
        const parts = [], skipped = new Set();
        for (const variant of special.variants) {
          const grants = variant.names.filter((name) => {
            const rejected = installedSupportRejected(catalogSupportsByName.get(name), catalogSkill(source.setup.name), source.setup.supports || []);
            if (rejected) skipped.add(name);
            return !rejected;
          }).map((name) => ({ name, level: SPECIAL_AMMO_LEVEL, source: "Carino: Special Ammo", text: `Special Ammo: ${name} (Lv. ${SPECIAL_AMMO_LEVEL})`, active: true }));
          // A slot that outlevels the socketed copy replaces it on that cast (client reload component; encrypted-scripts survey 2026-11-03).
          const replaced = new Set(grants.filter((grant) => special.eligible.some((slot) => slot.name === grant.name && slot.replaces)).map((grant) => grant.name));
          const variantSetup = grants.length ? { ...source.setup, supports: [...(source.setup.supports || []).filter((support) => support.granted || !replaced.has(support.name)), ...resolveSetupSupports(source.setup, source.setup.setupKey, [], grants).supports.map((support) => ({ ...support, specialAmmo: true }))] } : source.setup;
          if (grants.length) variantSetup.supportEffects = resolveSupportEffects(variantSetup, { ...supportEffectsContext(variantSetup, focusBlessingStacks), conditions: supportConditions });
          // A bullet whose support does not fit this skill is spent with no effect, and earns no "if a Special Ammo is consumed" line.
          const additional = grants.length ? variant.additional : variant.additional.filter((line) => !line.needsCounted);
          const hit = computeSkillHit({ ...source, setup: variantSetup, extraOrigin: source }, { carinoAdditional: additional, ...(recallFor.has(index) ? { carinoRecall: recallFor.get(index) } : {}) }, { record: false });
          perUse += variant.weight * (hit.combat?.perUse || 0);
          perUseBefore += variant.weight * (hit.combat?.perUseBeforeTarget || 0);
          weightSum += variant.weight;
          parts.push({ names: variant.names, applied: grants.map((grant) => grant.name), weight: variant.weight, perUse: hit.combat?.perUse || 0 });
        }
        perUse += (1 - weightSum) * base.combat.perUse;
        perUseBefore += (1 - weightSum) * (base.combat.perUseBeforeTarget || 0);
        const factor = perUse / base.combat.perUse;
        const factorBefore = base.combat.perUseBeforeTarget > 0 ? perUseBefore / base.combat.perUseBeforeTarget : factor;
        // A fold (registerStreamFold): a later computation of the source keeps it, at the same factor (P1, 2026-11-22).
        const fold = (hit) => {
          hit.combat = { ...hit.combat, perUse: hit === base ? perUse : hit.combat.perUse * factor, perUseBeforeTarget: hit === base ? perUseBefore : (hit.combat.perUseBeforeTarget || 0) * factorBefore, dps: hit.combat.dps * factor, dpsBeforeTarget: (hit.combat.dpsBeforeTarget || 0) * factorBefore, fiveSecondAverageDps: hit.combat.fiveSecondAverageDps * factor, twentySecondAverageDps: hit.combat.twentySecondAverageDps * factor };
          hit.carinoSpecialAmmo = { factor, share: weightSum, parts, skipped: [...skipped] };
          hit.notes = [...(hit.notes || []), `${hit.name}: Special Ammo (hero trait audit B9, provisional): ${Math.round(weightSum * 10000) / 100}% of the casts consume Special Ammo (${parts.map((part) => `${part.names.join(" + ")} ${Math.round(part.weight * 10000) / 100}%`).join(", ")}) and gain the supports' hit effects at Lv. ${SPECIAL_AMMO_LEVEL} with the "if a Special Ammo is consumed" lines: per-use damage ×${Math.round(factor * 10000) / 10000}${skipped.size ? `; ${[...skipped].join(", ")} cannot support ${hit.name} (not applied)` : ""}; their ailment / DoT effects are not modeled.`];
          return hit;
        };
        registerStreamFold(source, fold);
        fold(base);
      }
    }
    // Heat Up's writes on the ailments Projectile Skills inflict (src/carino-traits.js heatAilmentScale).
    const heatScale = heatAilmentScale(carinoFinal);
    if (heatScale.length) for (const index of projectileIndexes) { const fold = (hit) => { hit.ownAilmentScale = [...(hit.ownAilmentScale || []), ...heatScale]; return hit; }; registerStreamFold(allHitSources[index], fold); fold(skillHits[index]); }
    // The badges read the settled returning state (src/hero-trait-modules.js "ouroboros").
    if (returning) {
      const settled = resolveHeroModules(modifierTexts.filter((line) => line.origin === "trait" && !line.lineEffect), lineConditionState).entries.filter((entry) => entry.module === "ouroboros");
      lineEffects.lines = [...lineEffects.lines.filter((entry) => entry.module !== "ouroboros"), ...settled];
    }
  }
  // Rehan (hero trait audit B10; src/rehan-traits.js; provisional): the Seething Spirit casts the Main Skill at the player's own use rate
  // for it (× Fury's Onslaught's -30%) while Berserk (Ritual of Offering: always; Fury's Onslaught: while the Main Skill is used within
  // every 2 s), each a full use with the Berserk lines, Ritual's +X% and Fury's offset (Starfall Wasteland: +1 Projectile Quantity and
  // Penetration, its returning projectiles); its uses join the Main Skill's hit, and its hits are applications of that skill's ailments
  // (they read your lines, as its damage does; inferred). Then the badges read the settled Burst / Spirit state.
  if (lineConditionState.rehan) {
    const rehan = lineConditionState.rehan, spirit = rehan.spirit;
    let spiritHit = null, spiritReturning = null;
    const mainIndex = spirit ? skillHits.findIndex((hit) => hit.setupKey === spirit.mainSetupKey) : -1;
    if (rehanFinal && spirit?.active && mainIndex >= 0) {
      // The Spirit is its own caster: its source is its own (no extraOrigin), so it inherits none of the player's hit extras (a gear return such
      // as Stray Bird's on the Spirit's projectiles is not read; its Starfall Wasteland return is its own recall below).
      const source = { ...allHitSources[mainIndex], lineSwap: { drop: (line) => Boolean(line.rehanPhase), add: rehanPhaseLines(rehan, "berserk") }, rehanRateFactor: null };
      const effects = { additional: spirit.additional, extraModifierTexts: spirit.extraLines };
      // The Spirit's own hit rolls no Banishment Steep Strike of its own: its casts' 1000069 reaches your affix component, so their successes are
      // your triggered casts, read on the Main Skill's hit below (3 T Berserking audit K1).
      let hit = computeSkillHit(source, { heroEffects: effects, steepStrikeTrigger: null });
      if (spirit.returning) {
        const projectiles = projectileMechanics(source.setup, [...modifierTexts, ...spirit.extraLines]);
        const strike = (hit.components || []).find((component) => !component.addedOnly);
        const strikeKey = strike ? strike.strikeKey ?? strike.key : null;
        const reason = !spirit.returning.on ? "switched off" : projectiles.recallBlock ? `cannot return: ${projectiles.recallBlock}` : !(source.setup?.tags || []).includes("Horizontal") ? "not a Horizontal Projectile skill" : !(projectiles.penetration.total >= 1) ? "its projectiles stop at the dummy (no Penetration)" : !strikeKey ? "no projectile hit group" : "";
        spiritReturning = { active: !reason, reason, penetration: projectiles.penetration.total };
        if (!reason) hit = computeSkillHit(source, { steepStrikeTrigger: null, heroEffects: { ...effects, recall: { recallsPerProjectile: spirit.returning.percent / 100, shareOfUses: 1, hitsFactor: spirit.returning.percent / 100, strikeKey, additional: [], note: `Starfall Wasteland (hero trait audit B10, provisional): ${spirit.returning.percent}% of the Spirit's projectiles pass through the dummy (${projectiles.penetration.total} Penetration), return and hit it again` } } });
      }
      // Your own uses only (record 826807424: trigger 1000074, which a triggered use never raises; 3 T Berserking audit G9): the Main Skill's uses
      // less its triggered ones (Activation Medium, item, outside and Banishment triggers).
      // Not cut by your press share (3 T Berserking audit K2, user decision 2026-11-24): with label 3050021 (Fury's Onslaught) behaviour tree 234394
      // loops FindThreat → TryDecideAttackToUse → SendAttackCommand at the Spirit's own Attack Speed with no wait of its own (the 2026-11-12
      // note; read), so your presses of another skill do not slow it: your own uses × full ÷ press-shared manual rate (pressShareUndone).
      const usesPerSecond = ((hit.rate?.usesPerSecond || 0) - (hit.rate?.usesBySource?.triggered || 0)) * pressShareUndone(hit) * spirit.speedFactor * spirit.presence * rehan.rage.uptime;
      // A Combo Main Skill: the Spirit's casts and yours share one Combo sequence and one Combo Point counter (SS14 client 0x141dee5a0 /
      // 0x141defa80: a ghost's Combo step uses the skill owner's step map and fight resource 22; config_ghost 10100 takes its skills from its
      // master; user decision 2026-11-28 "go with your finding", research/spectral-slash-overshoot-2026-11-28.md §4.1; provisional, open
      // question rehan-spirit-shared-combo). Three regimes by time share: both casting (the Spirit present while you attack), you alone
      // (out of Berserk, or the Spirit away) and the Spirit alone (you Disarmed). Your hit walks the shared sequence at your and the Spirit's
      // rates while each casts (src/combo-shared-sequence.js) and hands the walk's Spirit part to the Spirit's hit; both are recorded, so a
      // later computation of either keeps them.
      const mainHit = skillHits[mainIndex];
      if (usesPerSecond > 0 && hit.modeled && mainHit?.modeled && mainHit.combo && mainHit.rate?.cycleSteps?.some((step) => step.finisher) && mainHit.rate.usesPerSecond > 0) {
        const present = spirit.presence * rehan.rage.uptime, disarm = Math.max(0, Math.min(1, rehan.rage.disarmShare || 0));
        const playerShare = Math.max(1e-9, rehan.rage.playerShare ?? 1);
        const shares = { shared: present * (1 - disarm), youAlone: Math.max(0, playerShare - present * (1 - disarm)), ghostAlone: present * disarm };
        const yourUses = mainHit.rate.usesPerSecond;
        const comboShared = { activeRates: { you: yourUses / playerShare, ghost: usesPerSecond / present }, uses: { you: yourUses, ghost: usesPerSecond }, shares };
        skillHits[mainIndex] = computeSkillHit(allHitSources[mainIndex], { comboShared });
        const ghost = skillHits[mainIndex].combo?.shared?.ghost;
        if (ghost) hit = computeSkillHit(source, { comboShared: { resolved: ghost } });
      }
      const perUse = hit.combat?.perUse || 0, perUseBefore = hit.combat?.perUseBeforeTarget || 0;
      spiritHit = { modeled: Boolean(hit.modeled) && usesPerSecond > 0, inactiveReason: hit.inactiveReason || null, usesPerSecond, perUse, dps: usesPerSecond * perUse };
      // Banishment's Steep Strike Bonus Effect on the Spirit's casts (3 T Berserking audit K1, user decision 2026-11-24): the SS14 cast routine
      // 0x141df2c00 raises 1000069 through 0x142417e30, which forwards it to the master's affix component with ghost 10100's flags (proven, REA
      // 2026-11-24); record 802178624 row 1 has no Spirit exclusion, and the Spirit's instance carrying Main 6020000 and Steep Strike 5006010 is
      // inferred. So each Spirit cast that launches a Steep Strike rolls your trigger, and a success is your triggered cast (node 2320 on your
      // affix). The Main Skill's hit is computed again with them (recorded, so a later recompute keeps them).
      const spiritSteepShare = Math.max(0, Math.min(1, Number(hit.steepStrike?.share) || 0));
      if (steepTriggerSpec && spiritHit.modeled && spiritSteepShare > 0 && skillHits[mainIndex]?.rate?.steepRetrigger) {
        skillHits[mainIndex] = computeSkillHit(allHitSources[mainIndex], { steepTriggerOtherCasts: { source: "Seething Spirit", castsPerSecond: usesPerSecond, steepShare: spiritSteepShare, steepCastsPerSecond: usesPerSecond * spiritSteepShare } });
      }
      if (spiritHit.modeled) {
        // A fold (registerStreamFold): the Spirit's casts join the Main Skill's stored hit, and a later computation of it keeps them (P1, 2026-11-22).
        const spiritOwn = hit;
        const fold = (hit) => {
          const playerUses = hit.rate?.usesPerSecond || 0, totalUses = playerUses + usesPerSecond, dps = (hit.combat?.dps || 0) + spiritHit.dps;
          hit.rehanSpirit = { ...spiritHit, playerUsesPerSecond: playerUses, hitsPerUse: spiritOwn.rate?.hitsPerUse || 0 };
          hit.rate = { ...hit.rate, usesPerSecond: totalUses, hitsPerSecond: (hit.rate?.hitsPerSecond || 0) + usesPerSecond * (spiritOwn.rate?.hitsPerUse || 0) };
          if (hit.ailmentInputs) hit.ailmentInputs = { ...hit.ailmentInputs, hitsPerSecond: (hit.ailmentInputs.hitsPerSecond || 0) + usesPerSecond * (spiritOwn.rate?.hitsPerUse || 0) };
          hit.combat = { ...hit.combat, perUse: totalUses > 0 ? dps / totalUses : hit.combat.perUse, dps, dpsBeforeTarget: (hit.combat?.dpsBeforeTarget || 0) + usesPerSecond * perUseBefore, fiveSecondAverageDps: (hit.combat?.fiveSecondAverageDps || 0) + spiritHit.dps, twentySecondAverageDps: (hit.combat?.twentySecondAverageDps || 0) + spiritHit.dps };
          hit.modeled = true;
          hit.notes = [...(hit.notes || []), `Seething Spirit (hero trait audit B10, provisional): +${r4(usesPerSecond)} casts/s of ${hit.name} (your use rate without the press share × ${spirit.speedFactor} × ${r4(spirit.presence * 100)}% presence × ${r4(rehan.rage.uptime * 100)}% Berserk uptime), ${r4(perUse)} per cast with the Berserk lines${spirit.additional.length ? ` and ${spirit.additional.map((line) => `${line.value}%`).join(", ")} additional` : ""} = ${r4(spiritHit.dps)} DPS; its hits count as applications of this skill's ailments.`];
          return hit;
        };
        registerStreamFold(allHitSources[mainIndex], fold);
        fold(skillHits[mainIndex]);
      }
    }
    const burstHit = skillHits.find((hit) => hit.setupKey === BURST_SETUP_KEY) || null;
    if (burstHit) burstHit.ownAilmentScale = burstAilmentScale(rehan, { levels: rehanSources[0]?.setup?.addedLevels || 0 });
    lineConditionState.rehan = withRehanHits(rehan, { burstHit: burstHit ? { modeled: Boolean(burstHit.modeled), inactiveReason: burstHit.inactiveReason || null, usesPerSecond: burstHit.rate?.usesPerSecond || 0, dps: burstHit.combat?.dps || 0 } : null, spiritHit, spiritReturning });
    const rehanModules = new Set(["rage", "burst", "spirit"]);
    const settled = resolveHeroModules(modifierTexts.filter((line) => (line.origin === "trait" || line.origin === "memory") && !line.lineEffect), lineConditionState).entries.filter((entry) => rehanModules.has(entry.module));
    lineEffects.lines = [...lineEffects.lines.filter((entry) => !rehanModules.has(entry.module)), ...settled];
  }
  // Elemental Impact (2026-10-15 patch update): its condition (Fire, Cold and Lightning dealt) follows the hit model's final parts
  // (own types, conversions, added flat damage), so the badge, the skill's own DoT and its ailments read what the hits dealt.
  for (const hit of skillHits.filter((item) => item.modeled)) {
    const clauses = (setups.find((setup) => setup.setupKey === hit.setupKey)?.supportEffects?.clauses || []).filter((clause) => clause.family === "allElementalAdditional");
    if (!clauses.length) continue;
    const dealt = (hit.components || []).filter((component) => (component.roll?.min || 0) + (component.roll?.max || 0) > 0).map((component) => component.type);
    const { active, missing } = allElementalState(dealt);
    for (const clause of clauses) Object.assign(clause, { active, status: active ? "In calc" : "Inactive", reason: active ? `the hits deal Fire, Cold and Lightning (own types, conversions, added flat damage); applies to the Elemental hit parts and the skill's own Elemental damage over time; "recently" is held while the skill is used continuously` : `the supported skill doesn't deal all three Elemental types (missing: ${missing.join(", ")})`, consumers: active ? ["skill-hit"] : [] });
  }
  // Spacetime Illusion (src/hero-trait-modules.js; provisional): extra Main Skill uses at the Illusion's rate, each a full
  // use of the Main Skill ("considered your castings"); "Unable to cast the Main Skill" removes the player's own uses.
  // An item-triggered skill that computes no damage here (weapon restriction, no weapon damage): its line reads Inactive.
  for (const source of itemTriggerSources) {
    const hit = skillHits.find((item) => item.setupKey === source.setupKey);
    if (!hit?.modeled) mechanics.recognized.set(normalizeLineText(String(source.itemTrigger.text)).trim(), `Inactive: ${source.setup.name} deals no damage here${hit?.inactiveReason ? ` (${hit.inactiveReason})` : " (no weapon damage or no hits)"}`);
  }
  // Scorching Beam's hits apply and take the Mark like the generic hits (2026-10-14); Minion hits take it once settled.
  // A follower Mark source (Forking Thunder's spear) is held by the follower's own hits (G10, 2026-11-12).
  const mark = settleMark(markState, [...skillHits, ...(nativeHitCycle ? [{ modeled: true, name: "Scorching Beam", crit: { chancePercent: beamCritical.criticalChancePercent } }] : [])], markState?.sources?.some((line) => line.origin === "follower") ? followerDamageSources(followerSelection(state)) : []);
  // The Mark on the dummy (buff 330, Marked 4010010) joins its unit buff set (W8 step 2; an entry only: its readers keep `mark`).
  if (mark?.active && lineConditionState.enemyBuffs?.add) lineConditionState.enemyBuffs.add({ name: "Mark", source: "Mark (src/mark-effect.js)", reason: mark.reason || null, stage: "debuff" });
  // A Combo skill's own Mark (Spectral Slash: Mark, buff 11340; src/skill-hit-model.js ownMark) joins the set as its own record: no Marked
  // state, no Mark tag, so the Mark readers never count it; its share is the time it is on the dummy.
  for (const hit of skillHits) if (hit.modeled && hit.ownMark && lineConditionState.enemyBuffs?.add) lineConditionState.enemyBuffs.add({ name: hit.ownMark.name, buff: hit.ownMark.buff, source: hit.name, reason: `+${hit.ownMark.percent}% additional damage taken from ${hit.name} (applied by its Combo Starter 1 hit, ${hit.ownMark.seconds ? `for ${hit.ownMark.seconds} s` : "removed after the sequence's last Finisher"})`, share: hit.ownMark.timeShare, stage: "debuff" });
  // The Mark's series for the tick engine (W8 step 3, src/tick-layers.js markLayer): its chance per crit from the crit source.
  { const critSource = mark?.sources?.find((item) => item.on === "crit"); if (critSource && lineConditionState.enemyBuffs?.setSeries) lineConditionState.enemyBuffs.setSeries("Mark", { kind: "chance", on: "crit", chancePercent: critSource.chancePercent, source: critSource.source ?? null }); }
  let illusion = lineEffects.hero?.illusion;
  const illusionIndex = illusion ? skillHits.findIndex((hit) => hit.modeled && hit.setupKey === resolvedMain?.setupKey) : -1;
  // Hero trait audit B4 (src/youga-spacetime.js): the Illusion state settled with this pass's Main Skill cast rate and the
  // character's increased Cast Speed (Eeeendless Mana's rate, Make it Quick); the moon's and I'm Out of Mana's stacks keep the
  // measuring pass's rates (they are lines the hits already read).
  let yougaIllusionFacts = null;
  if (illusionIndex >= 0) {
    // A fold (registerStreamFold): the Illusion's uses join the Main Skill's stored hit, settled again on a later computation of it (the hit pass's
    // Spell Burst refill), which keeps them (P1 of research/remediation-plumbing-2026-11-21.md, 2026-11-22).
    const fold = (illusionHit) => {
      const ownCastsPerSecond = Math.max(0, (illusionHit.rate.usesPerSecond || 0) - (illusionHit.rate.spellBurst?.extraUsesPerSecond || 0));
      const mainSetup = setups.find((setup) => setup.setupKey === illusionHit.setupKey);
      const illusionSpeedArgs = mainSetup ? { speedAdjust, lineSpeed: lineEffects.castSpeed, blessings, ceaselessTide: heroMemories.ceaselessTide, main: { ...mainSetup, supports: [] }, talentSlate, equipment: memoryEquipment, pact, aimCastSpeedPercent: aim.averageCastSpeedPercent, speedPool: castRateHandle(statPool, "castRate:illusionCharacter") } : null;
      const characterSpeed = mainSetup ? scorchingBeamCastRate(illusionSpeedArgs) : null;
      if (speedOracle && characterSpeed) observeCastRate("castRate:illusionCharacter", illusionSpeedArgs, characterSpeed, { list: modifierTexts, heroMemories, setup: illusionSpeedArgs.main, isMain: Boolean(resolvedMain?.setupKey) && mainSetup.setupKey === resolvedMain.setupKey, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent, note: "the Spacetime Illusion's character Cast Speed (supports emptied)" });
      // A cooldown-bound skill's rate is no casting action (the Illusion's default limit, src/youga-spacetime.js illusionRate).
      yougaIllusionFacts = { playerCastsPerSecond: ownCastsPerSecond, castActionPerSecond: (illusionHit.rate.cooldownSeconds || 0) > 0 ? null : ownCastsPerSecond, castSpeedIncreasedPercent: characterSpeed?.increasedPercent ?? null, castsPerSecond: hitRateFacts?.youga?.castsPerSecond ?? null };
      illusion = resolveIllusionState(modifierTexts.filter((line) => (line.origin === "trait" || line.origin === "memory") && !line.lineEffect), { ...lineConditionState, yougaSpacetime: yougaIllusionFacts }) || illusion;
      const stream = settleIllusionStream({ hit: illusionHit, illusion, telepathy: illusion.telepathy });
      const totalRate = stream.totalRate;
      illusionHit.illusion = { ...illusion, playerUsesPerSecond: stream.playerUsesPerSecond, ownCastsPerSecond, illusionUsesPerSecond: stream.illusionUsesPerSecond, perUseBefore: illusionHit.combat.perUse, spellBurst: stream.spellBurst };
      illusionHit.rate = { ...illusionHit.rate, usesPerSecond: totalRate, hitsPerSecond: totalRate * (illusionHit.rate.hitsPerUse || 0) };
      illusionHit.combat = { ...illusionHit.combat, perUse: stream.perUse, dps: stream.dps, fiveSecondAverageDps: stream.dps, twentySecondAverageDps: stream.dps };
      illusionHit.notes = [...(illusionHit.notes || []), `Spacetime Illusion: +${Math.round(illusion.usesPerSecond * 1000) / 1000} Main Skill uses/s (provisional; windows use the steady rate)${stream.note ? `; ${stream.note}` : ""}`];
      // The badges read the settled Illusion state (src/hero-trait-modules.js).
      const settled = resolveHeroModules(modifierTexts.filter((line) => (line.origin === "trait" || line.origin === "memory") && !line.lineEffect), { ...lineConditionState, yougaSpacetime: { ...yougaIllusionFacts, castsPerSecond: yougaIllusionFacts.castsPerSecond } }).entries.filter((entry) => entry.module === "illusion");
      lineEffects.lines = [...lineEffects.lines.filter((entry) => entry.module !== "illusion"), ...settled];
      return illusionHit;
    };
    registerStreamFold(allHitSources[illusionIndex], fold);
    fold(skillHits[illusionIndex]);
  }
  const modeledSkillHits = skillHits.filter((hit) => hit.modeled);
  // Crimson Gash's Gash (official patch notes: "+12% additional Terra Skill Damage (multiplies), −40% Terra Charge Recovery Speed,
  // up to 8 stacks, lasts 3 s"). The recovery penalty is in the Terra Charge interval (src/selena-dance.js settleGash); the damage is
  // src/selena-dance.js gashDamageLine, on the Terra's hits and its own DoT (buff 35112 holds affix 145146720; user decision 2026-10-31).
  const mainGash = terraChargesFor(resolvedMain)?.gash;
  for (const line of modifierTexts.filter((item) => GASH_GAIN_TEXT.test(normalizeLineText(String(item.text)).trim()))) {
    const recovery = `Gash: ${GASH.recoveryPercent}% Terra Charge Recovery Speed per stack × ${mainGash?.stacks ?? 0} held on average (up to ${GASH.maxStacks}, every gain renewing them all for ${GASH.durationSeconds} s) in the Terra Charge interval`;
    mechanics.recognized.set(normalizeLineText(String(line.text)).trim(), `${recovery}; its +${GASH.additionalPercent}% additional Terra Skill Damage per stack (multiplies) reaches Terra skills' hits and their own damage over time`);
  }
  // Minions (src/minion-damage-model.js): one calculation per Minion type whose skills are active (a setup of any of
  // the Minion's skills activates it). Minion-named lines only (build lines and the hero's traits); the player's
  // damage layers never apply (manual rule 1001011821). The summon level is the highest of its active setups.
  const minionTarget = { resistancePercent: { Fire: damageCombat.targetFireResistancePercent, Cold: damageCombat.targetColdResistancePercent ?? 30, Lightning: damageCombat.targetLightningResistancePercent ?? 30, Erosion: damageCombat.targetErosionResistancePercent ?? 30 }, ...(juggernaut ? { armourPercent: juggernaut.armourPercent, nonPhysicalArmourPercent: juggernaut.nonPhysicalArmourPercent } : {}) };
  const traitLines = heroTraitStatLines(state, heroMemories.baseTraitLevel, traitLevelBonus, { artificialMoon: heroMemories.artificialMoon });
  // Commander's Gambit (core audit B7, src/minion-cores.js): your held Blessings on the Minions at three times your max stacks.
  const commanderGambit = commanderGambitState(modifierTexts, blessings);
  // Bond (Boss / Burning Aggression; src/minion-cores.js bondState) and Orders' Summon Skill Cast Speed (summonCastSpeed).
  // Bond builds from 0 in the windows (user decision 2026-11-30; src/minion-cores.js bondState).
  const minionBond = bondState(modifierTexts);
  const minionSummonCast = summonCastSpeed(modifierTexts);
  // Warden's Breastpin and its Vorax grafts (legendary audit batch 8; F5 2026-12-14, research/build-6t-punisher-audit-2026-12-14.md): "75% of
  // Critical Strike Rating and Critical Strike Damage are also applied to Minions" (record 760155: node 111 hands row 1 to the Minions; its two
  // node 126 rows read you, the summoner). The rating row takes your increased part alone (fromMod 3 into mod 3: no base 500, no flat rating);
  // the damage row your final Critical Strike Damage (fromMod 5 into mod 1), the base 150% (config_attributes 4803) included. Each copy is its
  // own write, so copies add. Your plain lines only, conditional ones the resolver made active included: the Minion's read of your attribute
  // takes tag-scoped lines by the Minion skill's tags, which is not settled (open question minion-crit-share-scope).
  const critShares = modifierTexts.flatMap((line) => { const match = String(line.text ?? "").replace(/\s+/g, " ").trim().match(MINION_CRIT_SHARE_LINE); return match ? [{ source: line.source || "Warden's Breastpin", percent: Number(match[1]) }] : []; });
  const critShare = critShares.reduce((total, line) => total + line.percent, 0);
  const critShareSource = [...new Set(critShares.map((line) => line.source))].join(", ");
  const minionCritShareLines = critShare > 0 ? ["Rating", "Damage"].flatMap((kind) => {
    const total = modifierTexts.reduce((sum, line) => { if (line.origin === "derived" && !line.lineEffect) return sum; const match = normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim().match(new RegExp(`^([+-]\\d+(?:\\.\\d+)?)% Critical Strike ${kind}$`, "i")); return sum + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0);
    if (kind === "Rating") return total ? [{ kind: "critRating", value: total * critShare / 100, additional: false, source: critShareSource, text: `${critShare}% of your +${Math.round(total * 100) / 100}% Critical Strike Rating applied to Minions (your increased part: base and flat rating stay yours; provisional)` }] : [];
    // "Critical Strikes cannot deal additional damage" (Silent Aria, record 861697408) fixes your Critical Strike Damage at 100%.
    const final = modifierTexts.some((line) => CRIT_NO_EXTRA_DAMAGE_LINE.test(String(line.text ?? "").trim())) ? 100 : Math.max(0, BASE_CRITICAL_STRIKE_DAMAGE + total);
    return [{ kind: "critDamage", value: final * critShare / 100, additional: false, source: critShareSource, text: `${critShare}% of your ${Math.round(final * 100) / 100}% Critical Strike Damage applied to Minions (${final === 100 ? "fixed at 100%" : `the base ${BASE_CRITICAL_STRIKE_DAMAGE}% included`}; provisional)` }];
  }) : [];
  // Command (Mighty Guard; src/minion-cores.js commandState): full Command on Synthetic Troop Minions (best case, switch fullCommand).
  const minionCommand = commandAt(statPool, "minions", { list: [...modifierTexts, ...commandSupportLines(setups, activeNames)], reduce: (lines) => commandState(lines, { full: requestedConditions.fullCommand !== false, minionsCrit: Boolean(lineConditionState.minionsCrit) }) });
  if (statOracle) observeCommand(statOracle, "minions", [...modifierTexts, ...commandSupportLines(setups, activeNames)], minionCommand);
  // Isomorphic Arms (src/minion-cores.js isomorphicArmsState; user-supplied 2026-10-19): the main-hand weapon's damage and affixes on
  // the Minions (not its base attack speed or base crit rating).
  const mainHandItem = (equipment?.candidateItems || []).find((item) => item.slot === "mainHand" && !(state.disabledEquipmentSlots || []).includes(item.slot)) || null;
  const isomorphicArms = isomorphicArmsState(modifierTexts, { weaponAttack, itemTexts: mainHandItem ? effectiveGearModifierTexts(mainHandItem) : [], classify: classifyMinionLine, localKind: weaponLocalLineKind,
    minionSkills: damageSources.filter((source) => source.status === "modeled" && source.profile?.engine === "minion").flatMap((source) => (MINION_PROFILES[source.profile.minionKey]?.skills || []).map((skill) => skill.name)) });
  // Comradeship (Aromatic belt blend; src/minion-cores.js comradeshipState, belt blend audit 2026-10-21, provisional): the belt's affixes on
  // the Minions, read like Isomorphic Arms' weapon affixes.
  const beltItem = (equipment?.candidateItems || []).find((item) => item.slot === "belt" && !(state.disabledEquipmentSlots || []).includes(item.slot)) || null;
  const comradeship = comradeshipState(modifierTexts, { beltName: beltItem?.name || null, itemTexts: beltItem ? effectiveGearModifierTexts(beltItem) : [], classify: classifyMinionLine });
  // Moto / Iris (hero trait audit B6; src/moto-iris-traits.js): each Minion's trait inputs (Overload, Charge Calling, Nourishment's
  // extras, the Vigilant state, Merging Stream's Origins), the Spirit Magi first (Nourishing Spring Rain's troops read them).
  const motoIris = lineConditionState.motoIris || null;
  const mergingOrigins = motoIris?.vigilant?.merging && !motoIris.vigilant.merging.noOriginLine ? mergingStreamOrigins({ summons: lineConditionState.spiritMagusSummons || [], modifierTexts }) : null;
  // Census batch 6 (src/minion-sentry-batch6.js): the summoner's stats and states the Minion support clauses and module lines read.
  const minionBatch6 = batch6MinionContext({ setups, activeNames, modifierTexts, stats: lineEffects.state?.stats || lineConditionState.stats || {}, blessings, darkGate: lineConditionState.darkGate,
    commandPoints: minionCommand?.points || 0, enemyAilments: enemyBuffSet(mechanics.enemyAilments)?.types() ?? mechanics.enemyAilments.types.map((type) => type.name), minionsOwned: Number(lineConditionState.minionCount) || 0,
    wicked: batch6Build.wicked });
  // Indifference's Minion half (G4, 2026-11-12; research/build-10t-iris2-erosion-magus-audit-2026-11-12.md): record 759880384 writes attr 5719
  // mod 4 twice with the same clamp(0, (max - used Energy) ÷ 5, 50), the second on the Minion tag 5002060, so the Minions take "+1% additional
  // Minion Damage for every 5 remaining Energy, up to +50%" at the board's Energy left, the value the player half reads (src/core-talent-model.js;
  // no GetFloorInt: linear). Its raw line is then read, not "unread", in the Minion model.
  const indifferenceValue = coreTalents.lines.find((line) => line.source === "Indifference")?.value || 0;
  // Tidewell's Water Area (G9, 2026-11-12; research/build-10t-iris2-erosion-magus-audit-2026-11-12.md): "Spell Skills of the allies within the
  // Water Area have a +20% chance to deal Double Damage": your Minions are allies, so their Spell skills take the chance you hold (the
  // follower buff's time-averaged line), best case: the area sits on the dummy and the Minions stand in it (inferred position; open question
  // follower-tidewell-minion-allies).
  const tidewellMinionLines = modifierTexts.filter((line) => line.origin === "buff" && /Tidewell/.test(String(line.source || "")) && /^\+[\d.]+% chance for Spells to deal Double Damage$/i.test(String(line.text ?? "").trim()))
    .map((line) => ({ kind: "doubleDamage", skillTag: "Spell", value: Number(String(line.text).match(/[\d.]+/)[0]) * (line.multiplier ?? 1), source: line.source, text: `${String(line.text).trim()} (the Minions' Spell skills: allies inside the follower's Water Area, best case; provisional)` }));
  const indifferenceMinion = indifferenceValue ? { line: { kind: "additional", value: indifferenceValue, source: "Indifference core (its Minion half)", text: `+${indifferenceValue}% additional Minion Damage (+1% per 5 remaining Energy: ${Math.round(allocation.remaining * 100) / 100} left, up to +50%; game record 759880384, its write on the Minion tag)` }, texts: modifierTexts.filter((line) => /^(?:\[Indifference\]\s*)?\+1% additional damage and \+1% additional Minion Damage for every 5 remaining Energy/i.test(String(line.text ?? "").trim())).map((line) => line.text) } : null;
  // Your Frostbite Rating field, which Summon Frost Magus shares with its Magus (game affix 11905909; src/minion-frostbite.js): read only by a
  // Minion whose skills inflict Frostbite.
  const minionFrostbiteInput = minionFrostbiteRates ? { ownerField: ownerFrostbiteField(modifierTexts, { typeGroups: damageTypeGroups(lineConditionState.dealtDamageTypes || lineConditionState.dealtTypes) }) } : null;
  // The options of each group's last run (a later run with one more input repeats them).
  const minionRuns = new Map();
  const computeMinion = (group, options = {}) => {
    minionRuns.set(group, options);
    const { profile, sources } = group, { extraMinions = null, minionsOwned = null, bondDeaths = null, ...heroInput } = options;
    const minionSetups = sources.map((source) => setups.find((setup) => setup.setupKey === source.setupKey)).filter(Boolean);
    // Main stats of the summoning skill (manual keyword text: "+0.5% additional Skill Damage and Minion Damage" per point;
    // "This includes … the damage of Minions summoned by the skill"; several main stats add). Stat-sheet totals (provisional:
    // the beam's pooled Intelligence ledger is not used for Minions).
    const summonStats = [...new Set(minionSetups.flatMap((setup) => (setup.tags || []).filter((tag) => ["Strength", "Dexterity", "Intelligence"].includes(tag))))];
    const summonStatPercent = mechanics.intelligence?.removed ? 0 : summonStats.reduce((sum, stat) => sum + 0.5 * (Number(lineEffects.state?.stats?.[stat.toLowerCase()]) || 0), 0);
    const mainStatLine = summonStatPercent ? [{ text: `+${Math.round(summonStatPercent * 10000) / 10000}% additional Minion Damage`, source: `Main stats of the summoning skill (${summonStats.join(" + ")}; 0.5% per point)`, origin: "derived", multiplier: 1 }] : [];
    // Trait lines reach the Minions as `traitLines` (raw); a trait's resolved conditional Minion body (Radiation Field's "for
    // every Aura affecting you and your Minions"; hero trait audit B2) is a derived line the raw text does not carry, so it joins.
    // World Within (Iris; hero trait audit B2, src/world-within.js): this Magus's Enhanced-skill chance from its element's resistance
    // (Rock Magus: Armor) joins its trait lines; the raw line is read here, so it leaves the Minion model's unread list.
    const worldWithin = (lineEffects.lines || []).find((entry) => entry.condition === "worldWithin");
    const worldChance = worldWithin?.active ? worldWithinChances(worldWithin.params, lineConditionState.worldWithinInputs)[profile.minion] : null;
    const profileTraitLines = worldWithin ? [...traitLines.filter((line) => !WORLD_WITHIN_LINE.test(normalizeLineText(String(line.text ?? "")).replace(/\s+/g, " ").trim())),
      ...(worldChance?.chance > 0 ? [{ text: `+${worldChance.chance}% chance for Spirit Magi to use an Enhanced Skill`, source: `${worldWithin.source} (World Within: ${worldChance.stat === "Armor" ? `${worldChance.value} Armor` : `${worldChance.value}% ${worldChance.stat} Resistance`})`, origin: "trait", multiplier: 1 }] : [])] : traitLines;
    return calculateMinion({ ...(statOracle ? { statPool: statOracle } : {}), statReader: statPool, profile, level: Math.max(1, ...minionSetups.map((setup) => setup.effectiveLevel ?? 20)), modifierTexts:[...modifierTexts.filter((line) => line.origin !== "trait" || (line.lineEffect?.conditional && classifyMinionLine(line.text))), ...mainStatLine], traitLines: profileTraitLines, target: minionTarget, timelineSeconds: 60, setups: minionSetups,
      // Iris Nourishment: the Trait Skill is pressed whenever off cooldown (best case, default on); the combat condition
      // "traitSkillOnCooldown" set to false never presses it (user run A, 2026-10-12).
      traitSkill: requestedConditions.traitSkillOnCooldown === false ? "none" : "cooldown",
      // Synthetic Troop Minions (modules and summons, 2026-10-21): a summon is a skill use, so in the windows they come out one summon at a time
      // (skill-built buffs start at 0, user rule 2026-12-17), the sustained figure at the max (src/minion-damage-model.js calculateMinion's warm
      // opening); "troopMaxMinions" off (or a saved "moduleMaxMinions" off) reads one Minion per summon.
      ...(copies.groups.length ? { countLevel: copies.countLevel(minionSetups[0]?.setupKey, null) } : {}), ...(summonCasts.length ? { summonCasts } : {}), ...(bondDeaths ? { bondDeaths } : {}), troopMaxMinions: (requestedConditions.troopMaxMinions ?? requestedConditions.moduleMaxMinions) !== false,
      // "Minions deal X% additional damage to Life" (one 1 + Σ term, research §16) needs damage reaching target Life, as the player's.
      targetLife: conditions.targetLife !== false,
      // The Marked dummy (src/mark-effect.js, settled above): its crit-damage-taken reaches the Minion hits' crit share (2026-10-14).
      extraCritOnly: [...(mark?.active && mark.critOnlyLine ? [mark.critOnlyLine] : []), ...(lineConditionState.sage?.ingredientRead?.["Razor Leaf"]?.active ? [{ source: "Razor Leaf (Basic Scent Bottle)", text: lineConditionState.sage.ingredientRead["Razor Leaf"].body, value: lineConditionState.sage.ingredientRead["Razor Leaf"].value }] : [])],
      // Conditional lines the shared resolver reads (src/line-effects.js) are not "unread" Minion lines (core audit B7).
      handledTexts: [...lineEffects.lines.map((line) => line.text), ...(indifferenceMinion?.texts || [])],
      extraLines: [...(aura.allyMinionLines?.damage || []), ...(indifferenceMinion ? [indifferenceMinion.line] : []), ...tidewellMinionLines, ...(commanderGambit?.lines || []), ...(blessings.minionLines || []), ...minionCritShareLines, ...(COMMAND_FAMILIES.includes(profile.family) ? minionCommand?.lines || [] : []), ...(isomorphicArms?.lines || []), ...(comradeship?.lines || [])], bond: minionBond, summonCastSpeed: minionSummonCast,
      // The resolved Scorch curse on the dummy (as for skill hits); derived debuff lines arrive through modifierTexts.
      // Selena: the enemy-on-Tide entry is a target attribute (5720), so Minion hits take it too (src/selena-tide.js takenLines).
      extraTaken: [...(conditions.scorch ? [{ source: "Scorch curse", text: `+${curses.scorchDamagePercent}% additional Fire Damage taken (Scorch on the dummy)`, value: curses.scorchDamagePercent, types: ["Fire"] }] : []), ...singWithTheTide.takenLines],
      heroTraits: minionHeroTraits(motoIris, { family: profile.family, setupKeys: minionSetups.map((setup) => setup.setupKey), mainSetupKey: resolvedMain?.setupKey ?? null, merging: mergingOrigins, ...heroInput }), batch6: Number.isFinite(minionsOwned) ? { ...minionBatch6, minionsOwned } : minionBatch6, lifeLines: aura.allyMinionLines?.life || [], ...(extraMinions ? { extraMinions } : {}), ...(minionFrostbiteInput ? { frostbite: minionFrostbiteInput } : {}) });
  };
  const minionGroups = groupMinionSources(damageSources);
  const magusGroups = minionGroups.filter((group) => group.profile.family === "spirit-magus");
  const results = new Map();
  // Vigilant Breeze (Q-H13): without Happiest Reunion one Magus is Merged: the one whose merging gains the most (best case).
  const vigilantHeld = Boolean(motoIris?.vigilant?.held);
  const mergedOf = new Map();
  if (vigilantHeld && magusGroups.length > 1 && !motoIris.vigilant.allMerged) {
    const apart = magusGroups.map((group) => computeMinion(group, { merged: false, magiCount: magusGroups.length }));
    const together = magusGroups.map((group) => computeMinion(group, { merged: true, magiCount: magusGroups.length }));
    const gains = magusGroups.map((_, index) => (together[index]?.combat?.dps || 0) - (apart[index]?.combat?.dps || 0));
    const best = gains.indexOf(Math.max(...gains));
    magusGroups.forEach((group, index) => { mergedOf.set(group, index === best); results.set(group, index === best ? together[index] : apart[index]); });
  } else for (const group of magusGroups) { mergedOf.set(group, vigilantHeld); results.set(group, computeMinion(group, { merged: vigilantHeld, magiCount: magusGroups.length })); }
  // Extra Spirit Magi within the map cap (one per Magus skill + the "+N to Max Spirit Magi In Map" lines): Socialite's "+N Max Summonable
  // Spirit Magi" per Magus skill (B6, provisional) and a summon support's "+N to Max Summonable Minions for the supported skill"
  // (Elemental Duo, record 200000390: field 2006100 on the supported skill; G3 2026-11-12, the 10 T Iris panel's Max Summonable Minions
  // 2.0 and Max Omni Spirit Magus 3.0). The free map slots go to the Magi with the highest DPS per Magus; Happiest Reunion's "for every
  // Spirit Magus there is" then counts the Magi out, not the Magus skills.
  // Wicked (G2 2026-11-30; research/build-22t-iris-thunder-magus-audit-2026-11-30.md): "+1 to Max Spirit Magi In Map when a Minion summoned
  // by the supported skill exists" (record 881771264: gate node 4, its own Minions out, then field 2006100 +P1 on the Spirit Magus group tag
  // 6000330) adds its slots while that summon's Magus is out; "The number of Max Summonable Minions of the supported skill is fixed at 1"
  // (record 657002432: node 336 sets the summon's field 2006100) leaves that summon no extra Magus. No per-skill cap of 2 holds: the client's
  // per-skill cap (0x142046cb0, traced 2026-11-23 for the 6 T Trog audit) reads field 2006100 with the skill's tags and runtime extras, halved
  // by label 3016001, with no constant clamp; the 2 is the panel row 150041's display clamp. The 22 T panel's Max Omni Spirit Magus 4.0 =
  // two Magus skills + Socialite's +1 + Wicked's +1.
  const groupClauses = (group, kind) => group.sources.map((source) => setups.find((setup) => setup.setupKey === source.setupKey)).filter(Boolean)
    .flatMap((setup) => (setup.supportEffects?.clauses || []).filter((clause) => clause.batch6 && clause.kind === kind && ["In calc", "Provisional"].includes(clause.status)));
  const wickedMapSlots = magusGroups.reduce((total, group) => results.get(group)?.modeled ? total + groupClauses(group, "mapCapWhenOut").reduce((max, clause) => Math.max(max, Number(clause.value) || 0), 0) : total, 0);
  const fixedSummonable = (group) => { const fixed = groupClauses(group, "summonableFixed").map((clause) => Number(clause.value)).filter(Number.isFinite); return fixed.length ? Math.min(...fixed) : null; };
  const socialite = motoIris?.growing;
  const socialiteWant = socialite?.summonable > 0 && socialite.mapCap > 0 ? socialite.summonable : 0;
  const mapSlots = (socialite?.mapCap || 0) + (motoIris?.vigilant?.mapCap || 0) + wickedMapSlots;
  const supportSummonable = (group) => {
    const found = group.sources.map((source) => setups.find((setup) => setup.setupKey === source.setupKey)).filter(Boolean).flatMap((setup) => (setup.supportEffects?.clauses || []).filter((clause) => clause.family === "minionCount" && clause.value > 0));
    return { count: found.length ? Math.max(...found.map((clause) => clause.value)) : 0, sources: [...new Set(found.map((clause) => clause.support))] };
  };
  const wantsOf = (useFixed) => magusGroups.map((group) => {
    const fixed = useFixed ? fixedSummonable(group) : null, room = fixed === null ? Infinity : Math.max(0, fixed - 1);
    const support = supportSummonable(group), fromSocialite = Math.min(socialiteWant, room);
    return { group, socialite: fromSocialite, support: { ...support, count: Math.min(support.count, room - fromSocialite) } };
  }).filter((item) => item.socialite + item.support.count > 0);
  const placeExtras = (wants) => {
    const placed = new Map();
    if (!(mapSlots > 0) || !wants.length) return placed;
    let slots = Math.min(wants.reduce((total, item) => total + item.socialite + item.support.count, 0), mapSlots);
    const ranked = wants.filter((item) => results.get(item.group)?.modeled).sort((a, b) => (results.get(b.group).combat.perMinionDps || 0) - (results.get(a.group).combat.perMinionDps || 0));
    for (const item of ranked) {
      if (slots <= 0) break;
      const extra = Math.min(item.socialite + item.support.count, slots);
      slots -= extra;
      const fromSocialite = Math.min(item.socialite, extra);
      placed.set(item.group, { socialite: fromSocialite, support: extra - fromSocialite, sources: item.support.sources });
    }
    return placed;
  };
  const magusExtras = placeExtras(wantsOf(true));
  const magiOut = magusGroups.length + [...magusExtras.values()].reduce((total, item) => total + item.socialite + item.support, 0);
  // The badges of Wicked's two clauses follow what they did here: In calc where the map slot it adds is filled, or where the fixed count kept
  // a want of its own summon out of a slot another Magus took; else No DPS effect with the reason.
  const extrasPlaced = magiOut - magusGroups.length;
  for (const group of magusGroups) {
    for (const clause of groupClauses(group, "mapCapWhenOut")) {
      const used = results.get(group)?.modeled && extrasPlaced > mapSlots - wickedMapSlots;
      Object.assign(clause, used ? { status: "In calc", reason: `+${clause.value} Spirit Magi map slot while ${group.profile.minion} is out (record 881771264): ${magiOut} Spirit Magi out, map cap ${magusGroups.length + mapSlots} (one per Magus skill + ${mapSlots}; src/planner.js)` }
        : { status: "No DPS effect", reason: results.get(group)?.modeled ? `no other summon fills the extra map slot (${magiOut} Spirit Magi out, map cap ${magusGroups.length + mapSlots}; record 881771264)` : `no ${group.profile.minion} out (record 881771264 gates on this summon's own Minion)` });
    }
    for (const clause of groupClauses(group, "summonableFixed")) {
      const unfixed = placeExtras(wantsOf(false)).get(group);
      const kept = Boolean(unfixed && unfixed.socialite + unfixed.support > 0);
      Object.assign(clause, kept ? { status: "In calc", reason: `${group.profile.minion} fixed at ${clause.value} (record 657002432): its Max Summonable lines take no map slot, which another Magus fills (src/planner.js)` }
        : { status: "No DPS effect", reason: `${group.profile.minion} fixed at ${clause.value} (record 657002432); without it the free map slots would still go to the Magi with the highest DPS per Magus` });
    }
  }
  // The Minions you have once the extra Magi are out (G3 2026-11-30): the line state counted one Magus per Magus skill, so Wicked's "for each
  // Minion you have" reads the final count; every Magus group is recomputed when it moves and a Wicked per-Minion line is held.
  const ownedFinal = (Number(lineConditionState.minionCount) || 0) + (magiOut - magusGroups.length);
  const ownedMoved = ownedFinal !== (Number(lineConditionState.minionCount) || 0) && Boolean(minionBatch6?.wicked?.perMinion);
  for (const group of magusGroups) {
    const extra = magusExtras.get(group);
    if (!extra && !ownedMoved && (magiOut === magusGroups.length || !motoIris?.vigilant?.reunion)) continue;
    results.set(group, computeMinion(group, { merged: mergedOf.get(group), magiCount: magiOut, ...(ownedMoved ? { minionsOwned: ownedFinal } : {}), ...(extra?.socialite ? { extraCount: extra.socialite } : {}), ...(extra?.support ? { extraMinions: { count: extra.support, sources: extra.sources } } : {}) }));
  }
  const magiResults = magusGroups.map((group) => results.get(group)).filter((minion) => minion?.modeled && minion.magus);
  const magiFacts = magiResults.length ? { present: true, maxGrowth: Math.max(...magiResults.map((minion) => minion.magus.growth || 0)), maxEnhancedChance: Math.max(...magiResults.map((minion) => minion.magus.enhancedChancePercent || 0)) } : null;
  for (const group of minionGroups) if (!results.has(group)) results.set(group, computeMinion(group, { magi: magiFacts }));
  // Bond is yours, not one Minion's: each death of any Minion takes it (record 8090973 row 2; src/minion-lives.js), so beside a Synthetic Troop that
  // Overload Program defeats, every other Minion reads the Bond those deaths leave.
  if (minionBond.canObtain && minionGroups.length > 1 && [...results.values()].some((minion) => minion?.cycle?.lives)) {
    const spanOf = (minion) => minion.cycle.lives ? minion.cycle.lives.all : [{ from: minion.cycle.summonCastSeconds, until: Infinity }];
    const before = new Map(results);
    for (const group of minionGroups) {
      const others = minionGroups.filter((item) => item !== group).map((item) => before.get(item)).filter(Boolean);
      results.set(group, computeMinion(group, { ...minionRuns.get(group), ...(mergedOf.has(group) ? { merged: mergedOf.get(group) } : {}), bondDeaths: { sampleSeconds: Math.max(...[...before.values()].map((minion) => minion?.cycle?.lives?.sampleSeconds || 0)), deaths: others.flatMap((minion) => minion.cycle.lives ? minion.cycle.lives.all.map((life) => life.until) : []), out: others.flatMap(spanOf) } }));
    }
  }
  const minions = minionGroups.map((group) => results.get(group)).filter(Boolean);
  // Empower (Alchemist core; src/minion-cores.js): one Spirit Magus in the map, the strongest kept (best case).
  const spiritMagiLimit = applySpiritMagiLimit(minions, modifierTexts);
  // Moto / Iris (B6): the Minions' results settle the module badges (src/moto-iris-traits.js b6LineStatus).
  if (motoIris) {
    motoIris.minions = minions.map((minion) => ({ key: minion.minionKey, name: minion.name, family: minion.family, modeled: minion.modeled, dps: minion.combat?.dps || 0, count: minion.count, heroTraits: minion.heroTraits, magus: minion.magus, ...(minion.frostbite ? { frostbite: minion.frostbite } : {}) }));
    // The Minions' Frostbite on the dummy (src/minion-frostbite.js): Nature's Party's Frost badge reads whether it reached the dummy.
    if (minionFrostbite) motoIris.minionFrostbite = minionFrostbite;
    const settled = resolveHeroModules(modifierTexts.filter((line) => (line.origin === "trait" || line.origin === "memory") && !line.lineEffect), lineConditionState).entries.filter((entry) => B6_MODULE_KEYS.has(entry.module));
    lineEffects.lines = [...lineEffects.lines.filter((entry) => !B6_MODULE_KEYS.has(entry.module)), ...settled];
  }
  const modeledMinions = minions.filter((minion) => minion.modeled);
  // The Main Skill's Minion, else the first modeled Minion: a board whose damage is only Spirit Magi has no Main Skill (the
  // summons keep the Aura role), and its Minion then drives the schedule below like a Minion main skill (2026-10-21: a new Iris
  // build with one Erosion Magus had no recount). It sets the schedule only when no hit, DoT or beam of the player's does.
  const mainMinion = modeledMinions.find((minion) => minion.setupKeys.includes(resolvedMain?.setupKey)) || modeledMinions[0] || null;
  // Per-skill ailment application (src/ailment-applications.js): Scorching Beam at its cast rate and every modeled
  // spell hit at its hit rate, each with its own chance, "cannot inflict" block and scoped layers; src/ailment-model.js
  // pools the streams per ailment on the target (strongest applications for Trauma, independent stacks for Wilt).
  const applierCandidates = collectAilmentApplierCandidates({
    beam: activeNames.has("Scorching Beam") ? { setup: main, castsPerSecond: beamHitEvents(beamCastRate), critChancePercent: beamCritical.criticalChancePercent } : null,
    skillHits: modeledSkillHits.map((hit) => ({ hit, setup: allHitSources.find((source) => source.setupKey === hit.setupKey)?.setup }))
  });
  // "−X% All Resistance when the enemy has max Affliction" on every DoT of a resisted type (user decision 2026-10-21): the Ignite
  // path's sources (any origin) and its uptime rule (src/max-affliction-resistance.js), with the build's whole Affliction per second
  // (skill DoTs' own included, as the derived rating) and the same full-Affliction removers. A Fire DoT takes none while a core fixes
  // the Fire Resistance (Fueling).
  const maxAfflictionResistanceInfo = (() => {
    const all = theoretical.combat?.maxAfflictionAllResistance;
    if (!conditions.affliction || !all?.reductionPercent) return null;
    const uptime = maxAfflictionUptime({ ...afflictionSums(theoretical), removers: theoretical.combat.afflictionRemovers || [], clears: followerAfflictionClears });
    return { reductionPercent: all.reductionPercent, sources: all.sources, ...uptime };
  })();
  // The share of time the dummy sits at Max Affliction (state 4000900): Pain Amplification on the ailments a skill inflicts (src/ailment-applications.js
  // ownAilmentStateLines) and on a skill's own DoT (src/skill-dot-model.js, through skillDotShared). maxAfflictionShareFor above.
  const maxAfflictionShare = maxAfflictionShareFor(theoretical);
  const maxAfflictionResistanceFor = (damageType) => {
    if (damageType === "Fire" && theoretical.combat?.maxAfflictionAllResistance?.fireResistanceFixed) return null;
    if (!maxAfflictionResistanceInfo) return maxAfflictionResistanceInfo;
    const reduction = maxAfflictionResistanceInfo.reductionPercent;
    // Fire: the reduction is a flat 5101 write (record 371197, mod 1), inside the sum Sun's Embrace multiplies (record 11868477, mod 4) and Ill Will /
    // Weakened Elements raise toward the cap (src/ignited-fire-resistance.js): stat = (base + Σ flat) × Π(1 + additional), then the cap, then
    // penetration. The applied change is the transformed stat's change, with or without Ill Will, as the Scorching Beam path reads it
    // (src/theoretical-sources.js dotFlatChange). Every Fire DoT on the dummy takes the same transformed resistance (the generic Ignite and a Fire
    // skill DoT alike: damageCombat.targetFireResistancePercent is the transformed dotPercent for both).
    if (damageType === "Fire") {
      if (!ignitedResistance.transformsFlat) return maxAfflictionResistanceInfo;
      const change = ignitedResistance.dotFlatChange(reduction);
      return change === reduction ? maxAfflictionResistanceInfo : { ...maxAfflictionResistanceInfo, reductionPercent: change, ...(illWill ? { illWill: true } : {}) };
    }
    // Ill Will raises Cold / Lightning inside the capped sum, so a type at its cap keeps less (or none) of this flat reduction.
    if (!illWill || !["Cold", "Lightning"].includes(damageType)) return maxAfflictionResistanceInfo;
    const change = illWillResistance(illWill, damageType, illWillBase[damageType] + reduction) - illWillResistance(illWill, damageType, illWillBase[damageType]);
    return change === reduction ? maxAfflictionResistanceInfo : { ...maxAfflictionResistanceInfo, reductionPercent: change, illWill: true };
  };
  // Recipe interpreter step 2 (user-approved 2026-10-25; src/recipe-trauma-layers.js): the Trauma path places each modifier line from
  // its game recipe, the text readers only for the lines the recipe cannot place. TLI_TRAUMA_PATH=text (dev only) runs the old path.
  const traumaPlan = traumaPathMode() === "recipe" ? planTraumaRecipe(modifierTexts) : null;
  // The same for Wilt, skill DoTs and the damage-path Reaping (2026-10-25; src/recipe-dot-layers.js). TLI_WILT_PATH / TLI_DOT_PATH /
  // TLI_REAP_PATH=text (dev only) run the old readers.
  const wiltPlan = wiltPathMode() === "recipe" ? planWiltRecipe(modifierTexts) : null;
  const reapPlan = reapPathMode() === "recipe" ? planReapingRecipe(modifierTexts) : null;
  const sharedFor = (key, resistance) => buildAilmentSharedLayers({ theoretical, modifierTexts, conditions, combat: damageCombat, hasSealedLife, targetCursed, ailmentKey: key, targetResistancePercent: resistance, penetration: mechanics.penetration, maxAfflictionResistance: maxAfflictionResistanceFor(key === "ignite" ? "Fire" : key === "wilt" ? "Erosion" : "Physical"),
    ...(key === "wilt" && wiltPlan ? recipeSharedOptions(wiltPlan) : { rewriteLists: key === "trauma" && traumaPlan ? (lists) => rewriteTraumaShared(traumaPlan, lists) : null }) });
  // Cataclysm's "Affliction grants an additional X% effect to the supported skill" (game recipe 943784: attr 5724 additional on the
  // supported skill's tag) on that skill's own ailments (src/cataclysm-hit-ailments.js). Batch 1 (2026-10-27): the shared layers no longer
  // carry the main skill's Cataclysm (src/ailment-shared.js supportedAfflictionEffectFactor), so every applier takes its own: the beam's
  // generic Trauma / Wilt the ledger's (installed or item-granted), any other skill its own setup's (installed or granted).
  const withCataclysmEffect = (appliers, shared) => appliers.map((applier) => {
    if (applier.beam) {
      const factor = Number(shared?.supportedAfflictionEffectFactor) || 1;
      if (factor === 1) return applier;
      const line = shared.supportedAfflictionLines?.[0];
      return { ...applier, additionalAfflictionEffectFactor: factor, additionalAfflictionEffectSource: { source: line?.source || "Support: Cataclysm", text: `Affliction grants an additional ${Math.round((factor - 1) * 10000) / 100}% effect to the supported skill (its own ailments)`, value: (factor - 1) * 100 } };
    }
    const percent = cataclysmAilments.bySetupKey.get(applier.setupKey)?.additionalAfflictionEffectPercent || cataclysmEffectPercent(setups.find((setup) => setup.setupKey === applier.setupKey));
    if (!percent) return applier;
    return { ...applier, additionalAfflictionEffectFactor: 1 + percent / 100, additionalAfflictionEffectSource: { source: `Support: Cataclysm (${applier.name})`, text: `Affliction grants an additional ${percent}% effect to the supported skill (its own ailments)`, value: percent } };
  });
  const appliersFor = (key, shared) => withCataclysmEffect(ailmentAppliersFor({ ailmentKey: key, candidates: applierCandidates, modifierTexts, shared, overlyModified, maxAfflictionShare, igniteStacks: igniteLimit, channeledAilmentLine: singWithTheTide.channeledLine, mainSetupKey: ledgerMain?.setupKey ?? null, auraChancePercent: ailmentChanceFromAuras, curseChance: curses.ailmentChance[key] ?? null }), shared);
  // "Gains X% - Y% of the added Flat Damage's value as Base <Ailment> Damage" (game node 381; Evil Heart Armor, Confusion Elemental
  // Belt; legendary audit batch 6): the main skill's added flat damage per hit, after added damage effectiveness, summed over its
  // first strike's parts and the added-only parts riding on it (provisional reading of "the added Flat Damage's value"). The beam's
  // Ignite ledger reads the same lines (igniteBaseSettle above); a Scorching Beam Main Skill is its own hit, not the next skill's.
  const ailmentFlatAdded = (() => {
    if (resolvedMain?.name === "Scorching Beam" && activeNames.has("Scorching Beam")) return beamFlatAdded(beamAddedDamage);
    const hit =modeledSkillHits.find((item) => item.setupKey === resolvedMain?.setupKey) || modeledSkillHits[0];
    const parts = hit?.components || [];
    if (!parts.length) return null;
    const strike = parts[0].strikeKey;
    const own = parts.filter((part) => part.strikeKey === strike || String(part.key || "").startsWith("added:"));
    const range = own.reduce((total, part) => ({ min: total.min + (part.added?.min || 0), max: total.max + (part.added?.max || 0) }), { min: 0, max: 0 });
    return range.max > 0 ? range : null;
  })();
  // Dress Licker (Gemma – Flame of Pleasure, chunk 1, 2026-10-31): Physical Damage taken in Purgatory is taken as Fire, DoT ticks too: the
  // client's target-factor stage (0x141de6ca0) runs the taken conversion in every damage mode, the DoT tick's included. The share × the
  // Fire side (Fire Resistance after its penetration, its taken lines) replaces the Physical side, as src/skill-hit-model.js does on hits.
  const withTakenConversion = (shared) => {
    const conversion = lineEffects.hero?.takenConversion;
    if (!conversion || !(conversion.share > 0)) return shared;
    const fire = sharedFor("ignite", damageCombat.targetFireResistancePercent);
    const side = (layers) => (layers.additionalDamageTakenPercents || []).reduce((factor, value) => factor * (1 + value / 100), 1) * Math.max(0, 1 - ((layers.targetResistancePercent || 0) - (layers.penetrationPercent || 0)) / 100);
    const physical = side(shared);
    return physical > 0 ? { ...shared, takenConversionFactor: 1 - conversion.share + conversion.share * side(fire) / physical } : shared;
  };
  // "for each Critical Strike dealt recently" (Aeterna Martyr, src/ailment-model.js recentCritStacks) counts every crit event of yours: the
  // beam's (its casts × its chance) and each modeled skill's crit events (rate.critEventsPerSecond: every landing hit of a critting group
  // raises them, SS14 client R-b, research/oq-aeterna-stack-modes-2026-11-04.md; was the determinations before 2026-11-04). The beam's alone
  // left out Nether Grasp (bug B4, 2026-11-04; research/selena-trauma-gap-2026-11-04.md §7).
  const otherCritEventsPerSecond = modeledSkillHits.reduce((sum, hit) => sum + (hit.rate?.critEventsPerSecond ?? hit.rate?.hitsPerSecond ?? 0) * Math.max(0, Math.min(100, hit.crit?.chancePercent || 0)) / 100, 0);
  const ailmentCrit = otherCritEventsPerSecond > 0 ? { ...beamCritical, critsPerSecond: (beamCritical?.critsPerSecond || 0) + otherCritEventsPerSecond, beamCritsPerSecond: beamCritical?.critsPerSecond || 0, skillCritsPerSecond: otherCritEventsPerSecond } : beamCritical;
  const ailments = Object.fromEntries(Object.entries(ailmentTargets).map(([key, resistance]) => {
    const shared = key === "trauma" ? withTakenConversion(sharedFor(key, resistance)) : sharedFor(key, resistance);
    const recipePlan = key === "trauma" ? traumaPlan : key === "wilt" ? wiltPlan : null;
    const ailment = calculateAilment({
      ailmentKey: key, modifierTexts, shared, crit: ailmentCrit, appliers: appliersFor(key, shared), combat: damageCombat, flatAdded: ailmentFlatAdded,
      auraChancePercent: ailmentChanceFromAuras, auraDurationPercent: ailmentDurationFromAuras, enemyAilmentTypes, fieryFantasy: coreNames.has("Fiery Fantasy"),
      inputs: recipePlan ? traumaAilmentInputs(recipePlan) : null, curseChance: curses.ailmentChance[key] ?? null
    });
    return [key, recipePlan ? { ...ailment, recipe: traumaPlanSummary(recipePlan, shared.recipe) } : key === "trauma" || key === "wilt" ? { ...ailment, recipe: { mode: "text" } } : ailment];
  }));
  // Ignite from other skills. With Scorching Beam igniting, their successes join the calibrated Ignite ledger as
  // success-equivalent attempts at the beam's chance (their Ignites are given the beam's layers: provisional).
  // Without it, Ignite goes through the generic ailment model with the ledger's base, duration, stack limit and
  // stacks per application; several active stacks are the run's strongest applications (shared timer, user-confirmed 2026-10-19).
  const igniteShared = sharedFor("ignite", damageCombat.targetFireResistancePercent);
  // One Ignite-chance computation for every inflicting skill (src/ailment-applications.js skillAilmentChance):
  // the ledger's build-wide entries (Volcano Kismets, gear, talents, slates, pacts, auras) plus the skill's own
  // scoped lines. For Scorching Beam this reproduces theoretical.totals.applicationChancePercent exactly
  // (tests/ignite-chance-paths.test.js).
  // User-confirmed in game (2026-10-11): Flame Jet and Fire Burst apply Ignite when the build has Ignite
  // chance and some base Ignite, so non-beam hitting skills are Ignite appliers like the beam.
  // "+X% Ignite Chance against enemies that haven't been Ignited" (record 2214789; 10 T Barrier Burst triage L1, 2026-11-18): off the beam path each
  // applier also carries its chance while the dummy is not Ignited (notActiveChancePercent); the beam keeps its ledger's own reading.
  const igniteAppliers = withCataclysmEffect(ailmentAppliersFor({ ailmentKey: "ignite", candidates: applierCandidates, modifierTexts, shared: igniteShared, overlyModified, maxAfflictionShare, igniteStacks: igniteLimit, channeledAilmentLine: singWithTheTide.channeledLine, mainSetupKey: ledgerMain?.setupKey ?? null, globalChanceSources: igniteGlobalChanceSources(theoretical), notActiveChanceSources: activeNames.has("Scorching Beam") ? [] : igniteNotIgnitedChanceSources(theoretical), curseChance: curses.ailmentChance.ignite ?? null }), igniteShared);
  const applies = (applier) => !applier.blocked && applier.applicationsPerSecond > 0 && (applier.chancePercent ?? 0) > 0;
  let igniteAttemptsPerSecond = beamHitEvents(beamCastRate);
  let igniteChanceForRecount = null;
  const extraIgniteAppliers = canIgnite ? igniteAppliers.filter((applier) => !applier.beam && applies(applier)) : [];
  if (extraIgniteAppliers.length) {
    const mainChance = theoretical.totals.applicationChancePercent;
    igniteAttemptsPerSecond += extraIgniteAppliers.reduce((sum, applier) => sum + applier.applicationsPerSecond * applier.chancePercent / mainChance, 0);
    // Each stream's own "Affliction grants an additional X% effect to the supported skill" (Cataclysm, game recipe 943784: the supported
    // skill only; batch 1 2026-10-27): the ledger carries the beam's; the other skills' shares of the attempts take their own instead,
    // as one combat factor Σ shareᵢ × Fᵢ ÷ F_beam with F(C) = 1 + rating × 1% × (1 + Affliction effect) × shared additional × C
    // (provisional: the shares are attempt shares at the beam's chance, as the fold itself).
    const supportedOnly = (line) => /^Support: Cataclysm\b/.test(line.source || "");
    const affliction = theoretical.ledger.filter((line) => line.category === "Additional Affliction effect");
    const sharedAdditional = affliction.filter((line) => !supportedOnly(line)).reduce((factor, line) => factor * (1 + line.value / 100), 1);
    const beamOwn = affliction.filter(supportedOnly).reduce((factor, line) => factor * (1 + line.value / 100), 1);
    const effectPercent = theoretical.ledger.filter((line) => line.category === "Affliction effect").reduce((sum, line) => sum + line.value, 0);
    const rating = conditions.affliction !== false ? Math.max(0, Math.min(100, Number(damageCombat.afflictionAverage) || 0)) : 0;
    const F = (own) => 1 + rating * AFFLICTION_DAMAGE_PER_POINT * (1 + effectPercent / 100) * sharedAdditional * own;
    const shares = [{ weight: beamHitEvents(beamCastRate), own: beamOwn }, ...extraIgniteAppliers.map((applier) => ({ weight: applier.applicationsPerSecond * applier.chancePercent / mainChance, own: Number(applier.additionalAfflictionEffectFactor) > 0 ? Number(applier.additionalAfflictionEffectFactor) : 1, name: applier.name }))];
    const total = shares.reduce((sum, item) => sum + item.weight, 0);
    const factor = total > 0 && rating > 0 ? shares.reduce((sum, item) => sum + item.weight * F(item.own), 0) / (total * F(beamOwn)) : 1;
    if (Math.abs(factor - 1) > 1e-12) igniteOwnAfflictionShare = [{ source: "Other skills' Ignite: own Cataclysm Affliction effect", text: `Other skills' shares of the Ignite Damage take their own Cataclysm additional Affliction effect, not the beam's (×${Math.round(factor * 1e6) / 1e6} at Affliction ${Math.round(rating * 100) / 100}; provisional)`, value: (factor - 1) * 100, condition: "Affliction on the dummy" }];
    // Bard's −20% sits in the ledger for the beam's Ignite; the shares of skills that are not Channeled do not take it (game affix 311410880).
    if (singWithTheTide.channeledLine) {
      const bard = 1 + singWithTheTide.channeledLine.value / 100;
      const channeledWeight = shares.reduce((sum, item) => sum + (!item.name || applierCandidates.some((candidate) => candidate.name === item.name && (candidate.tags || []).includes("Channeled")) ? item.weight : 0), 0);
      const bardFactor = total > 0 ? (channeledWeight * bard + (total - channeledWeight)) / (total * bard) : 1;
      if (Math.abs(bardFactor - 1) > 1e-12) igniteOwnAfflictionShare = [...igniteOwnAfflictionShare, { source: "Other skills' Ignite: no Bard penalty", text: `Other skills' shares of the Ignite Damage are not Channeled, so Bard's ${singWithTheTide.channeledLine.value}% leaves them (×${Math.round(bardFactor * 1e6) / 1e6})`, value: (bardFactor - 1) * 100, condition: "Bard state" }];
    }
    // Tendonslicer on the beam (record 13336589: damage from "this skill") sits in the ledger for the beam's Ignite; the other skills' shares take
    // their own skill's copy instead (their DoT records keep their own skill's id; `selfDebuff` scale sources), not the beam's (2026-11-22).
    const beamTendon = beamSelfDebuffFactors.reduce((product, factor) => product * factor, 1);
    const ownTendon = (item) => !item.name ? beamTendon : (extraIgniteAppliers.find((applier) => applier.name === item.name)?.scaleSources || []).filter((line) => line.selfDebuff).reduce((product, line) => product * line.factor, 1);
    const tendonFactor = total > 0 ? shares.reduce((sum, item) => sum + item.weight * ownTendon(item), 0) / (total * beamTendon) : 1;
    if (Math.abs(tendonFactor - 1) > 1e-12) igniteOwnAfflictionShare = [...igniteOwnAfflictionShare, { source: "Other skills' Ignite: own Tendonslicer", text: `Other skills' shares of the Ignite Damage take their own skill's Tendonslicer debuff, not the beam's (×${Math.round(tendonFactor * 1e6) / 1e6}; provisional)`, value: (tendonFactor - 1) * 100, condition: "Tendonslicer debuff" }];
    theoretical = compileFinal(igniteAttemptsPerSecond);
    if (afflictionRating) { afflictionRating = resolveAfflictionRating(theoretical); configured = configuredFor(); }
    // The continuous recount attempts once per beam use and leaves the explosion's roll out (src/dummy-recount-inputs.js beamUsesOnly; the tick
    // engine rolls it on the exploding use's frame), so the beam's explosions leave the pooled attempts here.
    igniteChanceForRecount = Math.min(100, mainChance * (igniteAttemptsPerSecond - beamCastRate.castsPerSecond * beamExplosionsPerUse) / beamCastRate.castsPerSecond);
  }
  const igniteBaseLines = theoretical.ledger.filter((line) => line.category === "Base Ignite" && !line.beamSettle);
  const igniteBase = { min: igniteBaseLines.reduce((sum, line) => sum + (line.value || 0), 0), max: igniteBaseLines.reduce((sum, line) => sum + (line.max ?? line.value ?? 0), 0) };
  const igniteFlatBase = Boolean(ailmentFlatAdded) && collectAilmentTypedSources("ignite", modifierTexts).flatBase.length > 0;
  // The ledger's extra stacks without its "Support: …" lines: a support's extra stack ("Additional Ignite", record 483321632 on [this skill]) is
  // the supported skill's own, which each applier carries in `extraStacks` (src/ailment-applications.js); the ledger's are Scorching Beam's.
  const buildWideIgniteStacks = Math.max(0, theoretical.ledger.filter((line) => line.category === "Additional Ignite stacks inflicted" && !/^Support: /.test(line.source || "")).reduce((sum, line) => sum + (Number(line.value) || 0), 0));
  if (!canIgnite && (igniteBase.max > 0 || igniteFlatBase) && igniteAppliers.some((applier) => !applier.beam && applierAttempts(applier))) {
    ailments.ignite = { ...calculateAilment({
      ailmentKey: "ignite", modifierTexts, shared: igniteShared, crit: ailmentCrit, appliers: igniteAppliers.filter((applier) => !applier.beam), combat: damageCombat, flatAdded: ailmentFlatAdded,
      auraChancePercent: ailmentChanceFromAuras, auraDurationPercent: ailmentDurationFromAuras, enemyAilmentTypes, fieryFantasy: coreNames.has("Fiery Fantasy"),
      // The not-Ignited chance reaches the attempts that find the dummy Ignited by no one: in the steady figure, the share another unit (the
      // follower, your Minions) leaves it un-Ignited (`notActiveOthersShare`).
      overrides: { chance: combineAilmentChance(igniteGlobalChanceSources(theoretical)), base: igniteBase, durationSeconds: theoretical.totals.igniteDurationSeconds, stackLimit: igniteLimit, stacksPerApplication: 1 + buildWideIgniteStacks, stacking: "strongest", skipTypedDamage: true, notActiveOthersShare: othersIgniteShare, notActiveMinionShare: othersIgnite.minionShare, notActiveFollowerSources: othersIgnite.followerSources },
      // The typed layers the Ignite ledger does not hold (crit-only, recent crits, crit-damage conversion, double damage, base from
      // flat) from the game recipes too (TLI_IGNITE_PATH; src/recipe-trauma-layers.js AILMENT_RECIPE.ignite).
      inputs: ignitePathMode() === "recipe" ? ailmentInputs(planAilmentRecipe(modifierTexts, "ignite")) : null, curseChance: curses.ailmentChance.ignite ?? null
    }), genericIgnite: true, notes: ["Ignite from a skill other than Scorching Beam: generic ailment model with the Ignite ledger's base, duration, stack limit and layers (provisional; no in-game run yet)."] };
  }
  // The dummy starts clean: its hits meet the 30% setting until the first success, then the Scorch / Ignited resistance
  // (Sun's Embrace alone: the Ignited state is one stack's worth; with Fire's Allure the change follows the Scorch stacks).
  const ignitedHitChange = canIgnite && ignitedResistance.applies && ignitedResistance.hitPercent !== ignitedResistance.unmultipliedPercent;
  // "+X% Fire Penetration against Ignited enemies" on the hits (src/build-mechanics.js addIgnitedBeamHitPenetration; records 101010706 / 391400:
  // the target Ignited) holds only once the beam's Ignite has landed: the clean dummy's opening resistance leaves it out (reach census gap 1).
  const ignitedHitPenetrationPercent = canIgnite ? (mechanics.penetration?.sources || []).filter((line) => line.condition === "target Ignited").reduce((sum, line) => sum + (Number(line.value) || 0), 0) : 0;
  const beamScorch = (canIgnite && firesAllure.active && firesAllure.resistanceReductionPercent > 0) || ignitedHitChange ? {
    active: true,
    baseResistancePercent: state.combat.targetFireResistancePercent - (hitPenetrationPercent - ignitedHitPenetrationPercent),
    activeResistancePercent: ignitedResistance.hitPercent - hitPenetrationPercent,
    applicationChancePercent: theoretical.totals.applicationChancePercent,
    durationSeconds: theoretical.totals.igniteDurationSeconds,
    activeStacks: firesAllure.activeStacks || 1,
    stacksPerApplication: 1 + theoretical.totals.additionalInflictedStacks
  } : null;
  const bardDelivery = estimateBardBeamDelivery({
    heroId: state.hero.selectedHeroId,
    beamActive: activeNames.has("Scorching Beam"),
    sourceScale: nativeHitCycle ? nativeHitCycle.expectedDps / (scorchingBeamSustainedHits({ damageFactor: 0.8 }).expectedDps) : 0,
    nativeCycle: nativeHitCycle,
    targetFireResistancePercent: hitTargetFireResistancePercent,
    conditions,
    scorch: beamScorch
  });
  // The beam's dummy delivery on every hero: Selena's calibrated Bard delivery, else the native cycle as delivered
  // (no Bard residual; src/scorching-beam-delivery.js estimateNeutralBeamDelivery). Recount, windows and projection read it.
  const beamDelivery = bardDelivery || estimateNeutralBeamDelivery({ heroId: state.hero.selectedHeroId, beamActive: activeNames.has("Scorching Beam"), nativeCycle: nativeHitCycle, targetFireResistancePercent: hitTargetFireResistancePercent, conditions, scorch: beamScorch });
  const combatProjection = combineBeamAndIgnite(beamDelivery, theoretical.combat.expectedActiveIgnite, theoretical.combat.reaping);
  const recountWindowSeconds = 20;
  // Other skills' Ignite successes fold into the beam's per-use chance (success-equivalent; src/ailment-applications.js).
  const pooledIgnite = (ignite) => igniteChanceForRecount == null || !ignite ? ignite : { ...ignite, applicationChancePercent: igniteChanceForRecount, notIgnitedApplicationChancePercent: Math.min(100, (ignite.notIgnitedApplicationChancePercent ?? ignite.applicationChancePercent) * (igniteAttemptsPerSecond - beamCastRate.castsPerSecond * beamExplosionsPerUse) / beamCastRate.castsPerSecond) };
  const recountIgnite = pooledIgnite(theoretical.combat.expectedActiveIgnite) || { mode: "one-stack", baseRange: { min: 0, max: 0 }, expectedBaseDamage: 0, expectedDps: 0, applicationChancePercent: 0, durationSeconds: 4, maximumActiveStacks: 1 };
  const recountInputs = { delivery: beamDelivery, nativeCycle: nativeHitCycle, strongestOneStack: recountIgnite, reaping: theoretical.combat.reaping };
  // Display-only and shadow passes must not stop the planner: a failure becomes a warning and a null figure.
  const shadowWarnings = [];
  const guarded = (label, compute) => {
    try { return compute(); } catch (error) { shadowWarnings.push(`${label} could not be calculated (${error?.message || error}); it is left blank.`); return null; }
  };
  // Channeled stacks need a skill use (one per paid channel step), so they ramp from the minimum over the window on every path (skill-built
  // buffs start at 0, user rule 2026-12-17; src/gain-start.js). The ramp multiplies the beam, the DoTs and the Reaps that settle them (1 without
  // Supercharge); the sustained figure keeps the full channel.
  const coldStartRamp = (seconds) => mechanics.channelRamp(seconds, beamCastRate.castsPerSecond);
  // Timed and stacking effects (src/timed-effects.js; pact scripted-effects batch 2026-10-13): Ice Cage, Melting Flames, Witch
  // Antelope's Paralysis, Bitter Thunder, Numbed, … Every ledger holds their sustained value; the 5 s / 20 s windows and the
  // recount scale each source by the time average of its factor (a cast at t = 0; debuffs from zero on the clean dummy). On a
  // DoT the factor multiplies the window average (the DoT's own build-up and the effect's clock are taken as independent;
  // provisional). The beam is a Fire hit, Ignite a Fire DoT.
  // Erika's Multistrike states over time (Stalker's build-up, Hunting Instinct's cycle) reach each multistriking hit (keyed parts).
  // Each part carries its side (`target`: "enemy" a debuff on the dummy, "self" the attacker's own buff): the tick engine snapshots the attacker's
  // side at each DoT application (tick-ailment-snapshot, chunk 15 session 3) and reads the dummy's side every tick.
  const sided = (parts, target) => parts.map((part) => ({ ...part, target: part.target ?? target }));
  // A skill-hit debuff's windows start at that skill's first hit of this pass (src/skill-hit-debuffs.js).
  settleSkillHitDebuffStarts(skillHitDebuffs, skillHits);
  // Recent-crit stacks on an ailment (Aeterna Martyr, record 928891904: 1000030 with crit tag 5001010, node 306 4 s, up to 4; src/ailment-model.js
  // recentCritStacks): the dummy starts clean, so the stacks count your crit events since each source's first hit (R3 of research/remediation-held-
  // buffs-2026-11-21.md, 2026-11-22): Poisson(Σ crits/s × min(t − first hit, window)), capped, E[(1 + v)^S], the planner's own reading over time; the
  // attacker's own buff (side "self"; src/dummy-recount-inputs.js does not carry a part's side to the loop today, so the loop reads it on each
  // tick like every other timed part). Each line one part on its ailment, ×1 on the sustained figure.
  const recentCritSources = [
    // The beam's crit events as the steady figure counts them (ailmentCrit), from its first cast's end.
    { rate: (ailmentCrit === beamCritical ? beamCritical?.critsPerSecond : ailmentCrit?.beamCritsPerSecond) || 0, first: beamCastRate.castsPerSecond > 0 ? 1 / beamCastRate.castsPerSecond : 0 },
    ...(ailmentCrit === beamCritical ? [] : modeledSkillHits).map((hit) => ({ rate: (hit.rate?.critEventsPerSecond ?? hit.rate?.hitsPerSecond ?? 0) * Math.max(0, Math.min(100, hit.crit?.chancePercent || 0)) / 100, first: Number.isFinite(hit.rate?.firstUseSeconds) ? Math.max(0, hit.rate.firstUseSeconds) : 0 }))
  ].filter((item) => item.rate > 0);
  const recentCritParts = Object.values(ailments).filter((ailment) => ailment.modeled && ailment.combat?.recentCritStacks?.length && recentCritSources.length).flatMap((ailment) => ailment.combat.recentCritStacks.map((line) => {
    const factorAt = (time) => {
      const mean = recentCritSources.reduce((sum, item) => sum + item.rate * Math.max(0, Math.min(line.windowSeconds, time - item.first)), 0);
      let factor = 0, probability = Math.exp(-mean), cumulative = 0;
      for (let count = 0; count < line.cap; count++) { factor += line.perStack ** count * probability; cumulative += probability; probability *= mean / (count + 1); }
      return factor + line.perStack ** line.cap * Math.max(0, 1 - cumulative);
    };
    const end = Math.max(...recentCritSources.map((item) => item.first)) + line.windowSeconds;
    const points = [];
    // One point per 1/30 s frame, the level at that tick (the engine reads each tick's time), until the last source's window is full.
    for (let frame = 0; frame / 30 <= end + 1e-9; frame++) points.push([frame / 30, factorAt(frame / 30) - 1]);
    line.timedFromFirstCrit = true; // the recount and the loop read it from the first crits (the census and the views see it)
    return { type: null, reach: "dot", keys: [ailment.key], percent: 100, target: "self", source: line.source, schedule: { kind: "steps", points, sustained: line.factor - 1 } };
  }));
  // A follower buff's periodic part (R1, src/follower-model.js periodicPartsOf) reaches the paths whose ledgers hold its derived line: your skill hits,
  // the DoTs and ailments, the beam and its Ignite (a Minion that holds it keeps the time average: not keyed). A part no path holds is dropped.
  const holdsSource = (value, source) => JSON.stringify(value ?? null).includes(JSON.stringify(source));
  const followerScopeKeys = new Map(), followerScoped = [];
  const followerTimedPart = (part, target) => {
    if (!part.scopeSource) return [part];
    followerScoped.push({ part, target });
    if (!followerScopeKeys.has(part.scopeSource)) followerScopeKeys.set(part.scopeSource, [
      ...modeledSkillHits.filter((hit) => hit.key && holdsSource(hit.components, part.scopeSource)).map((hit) => hit.key),
      ...Object.values(ailments).filter((ailment) => ailment.modeled && (holdsSource(ailment.shared?.ledger, part.scopeSource) || holdsSource(ailment.ledger, part.scopeSource))).map((ailment) => ailment.key),
      ...(directHit && holdsSource(directHit.ledger, part.scopeSource) ? ["beam"] : []),
      ...(canIgnite && holdsSource(theoretical?.ledger, part.scopeSource) ? ["ignite"] : [])
    ]);
    const keys = followerScopeKeys.get(part.scopeSource);
    const { scopeSource: _scope, ...rest } = part;
    return keys.length ? [{ ...rest, keys }] : [];
  };
  // A Mobility press that moves you breaks standing still (src/standing-still-break.js; user statement 2026-12-05). This pass is the still state.
  // Two "broken" passes give each source's value out of it: condition standStillBroken true (every standing-still effect off, the throws at
  // their moving penalty, no Motionless recast: during the press) and "after" (only the lines that take time to come back off: just after it,
  // for the longest way back among them, src/standing-still-break.js breakWindowSeconds). A source whose uses take your time deals nothing in
  // the press (the rotation share already takes it): only the way back. Sustained: one factor per source (damagePaths below); the 5 s / 20 s
  // windows and the 60 s recount: a timed part per source on the press frames.
  const standStillMix = (() => {
    const standBreak = lineConditionState.standStillBreak;
    if (!standBreak?.active || conditions.standStillBroken) return null;
    const after = breakWindowSeconds(lineEffects.lines || []);
    const handOf = (setupKey) => (standBreak.handBySetup?.[setupKey] ?? standBreak.handShare) >= 0.5;
    // The pressed skill's own hits land in its press: a source of the break when a standing-still line (any damage) or its own Willpower reads it.
    const lineReaders = (lineEffects.lines || []).some((entry) => entry.condition === "standingStill" && entry.active && !entry.params?.outlastsBreak);
    const pressedReads = (setupKey) => standBreak.presses.some((item) => item.key === setupKey) && (lineReaders || (setups.find((setup) => setup.setupKey === setupKey)?.supportEffects?.clauses || []).some((clause) => clause.condition === "standingStill" && clause.multiplies && clause.active));
    const anyFree = modeledSkillHits.some((hit) => hit.setupKey && (!handOf(hit.setupKey) || pressedReads(hit.setupKey))) || (standBreak.handShare < 0.5 && Object.values(ailments).some((item) => item?.modeled));
    // What the broken passes turn off: the standing-still lines, Willpower's damage, an auto-use medium's Sentry recasts, Firepower Coverage's
    // moving penalty. With none of them, or when every source's uses take your time and no line takes time to come back, no broken pass.
    const readers = (lineEffects.lines || []).some((entry) => entry.condition === "standingStill" && entry.active && !entry.params?.outlastsBreak)
      || setups.some((setup) => (setup.supportEffects?.clauses || []).some((clause) => clause.condition === "standingStill" && clause.multiplies && clause.active))
      || modeledSkillHits.some((hit) => hit.rate?.autoRecast)
      || Boolean(lineConditionState.bing?.blastNova?.bombsActive && modifierTexts.some((line) => /additional Bomb Throwing Speed while moving$/i.test(String(line.text ?? "").trim())));
    if (!readers || (!(after.seconds > 0) && !anyFree)) return { after, sources: [] };
    const brokenPass = (mode) => calculatePlannerOnce(input, { ...conditionOverrides, standStillBroken: mode }, { skipVariation: true, debuffHitRates, hitRateFacts, deferDisplayTail: true });
    let press = null, back = null;
    try { press = anyFree ? brokenPass(true) : null; back = after.seconds > 0 ? brokenPass("after") : null; }
    catch (error) { return { error: `The standing-still break could not be computed (${error?.message || error}); the still figures are shown.`, sources: [] }; }
    const ratio = (pass, read, still) => !pass ? 1 : still > 0 ? (Number(read(pass)) || 0) / still : 1;
    const sources = [];
    for (const hit of modeledSkillHits) {
      const still = Number(hit.combat?.dps) || 0;
      if (!(still > 0) || !hit.key) continue;
      const read = (pass) => (pass.skillHits || []).find((item) => item.modeled && item.setupKey === hit.setupKey)?.combat?.dps;
      sources.push({ key: hit.key, setupKey: hit.setupKey, name: hit.name, ratioPress: ratio(press, read, still), ratioAfter: ratio(back, read, still), hand: handOf(hit.setupKey), ...(standBreak.presses.some((item) => item.key === hit.setupKey) ? { inPress: true } : {}) });
    }
    for (const [name, ailment] of Object.entries(ailments).filter(([, item]) => item?.modeled && item.key)) {
      const still = Number(ailment.combat?.steadyDps) || 0;
      if (!(still > 0)) continue;
      const read = (pass) => pass.ailments?.[name]?.combat?.steadyDps;
      // A DoT's value is fixed at its application (tick-ailment-snapshot), so it follows its appliers: applied by uses that take your time, it
      // is applied only outside the press (the hit pass's damage-weighted share of such uses).
      sources.push({ key: ailment.key, name: ailment.key, ratioPress: ratio(press, read, still), ratioAfter: ratio(back, read, still), hand: standBreak.handShare >= 0.5 });
    }
    return { break: standBreak, after, shares: breakShares(standBreak, after.seconds), sources: breakMix(standBreak, sources, after.seconds) };
  })();
  const standStillParts = (standStillMix?.sources || []).map((source) => source.part).filter(Boolean);
  // Supports granted in turns (src/rotating-supports.js): this pass is the first turn. Each other turn is a whole planner pass of its own (its own
  // measuring pass, consumption settle and standing-still mix), so its sustained figures are a build's with those supports granted for good. The
  // ledgers here keep the first turn's values: the windows and the recount read each source at the value of the turn that is on, the sustained
  // figure is the mean of the turns' results (meanSustained, damagePaths below). `turnPasses` keeps the passes over a settling build's second passes.
  const rotatingSetup = rotation && resolvedMain && activeNames.has(resolvedMain.name) ? resolvedMain : null;
  const rotatingSupportsRead = (rotatingSetup?.supports || []).some((support) => support.rotating ? !support.incompatible : rotation.turns.some((turn) => turn.grants.some((grant) => grant.name === support.name)));
  const rotatingMix = (() => {
    if (!rotatingSupportsRead || rotationTurn > 0 || conditions.standStillBroken || probeDebuffHitRates) return null;
    const passes = rotation.turns.map((_, turn) => {
      if (turn > 0 && !turnPasses.has(turn)) turnPasses.set(turn, calculatePlannerOnce(input, { ...conditionOverrides, rotatingSupportTurn: turn }, { skipVariation: true, deferDisplayTail: true }));
      return turn > 0 ? turnPasses.get(turn) : null;
    }).slice(1);
    const values = (own, read) => [Number(own) || 0, ...passes.map((pass) => Number(read(pass)) || 0)];
    const sources = [
      ...modeledSkillHits.filter((hit) => hit.key).map((hit) => ({ key: hit.key, values: values(hit.combat?.dps, (pass) => (pass.skillHits || []).find((item) => item.modeled && item.key === hit.key)?.combat?.dps) })),
      ...Object.entries(ailments).filter(([, ailment]) => ailment?.modeled && ailment.key).map(([name, ailment]) => ({ key: ailment.key, values: values(ailment.combat?.steadyDps, (pass) => pass.ailments?.[name]?.combat?.steadyDps) })),
      ...modeledMinions.map((minion) => ({ key: minion.key, values: values(minion.combat?.dps, (pass) => (pass.minions || []).find((item) => item.modeled && item.key === minion.key)?.combat?.dps) })),
      ...(activeNames.has("Scorching Beam") ? [{ key: "beam", values: values(sustainedBeamDps(beamDelivery, nativeHitCycle), (pass) => pass.damagePaths?.sustained?.beamDps) }] : []),
      ...(canIgnite ? [{ key: "ignite", values: values(theoretical.combat.expectedActiveIgnite?.expectedDps, (pass) => pass.theoretical?.combat?.expectedActiveIgnite?.expectedDps) }] : [])
    ];
    // A source known by its row only (a Main Skill trigger's net row, Mercury Baptism).
    const row = (key, own) => values(own, (pass) => (pass.damagePaths?.sustained?.hits || []).find((item) => item.key === key)?.dps);
    return { passes, values, row, parts: turnParts(rotation, sources) };
  })();
  const rotatingRowFactor = (key, own, seconds) => rotatingMix ? turnFactor(rotation, rotatingMix.row(key, own), seconds) : 1;
  if (rotatingMix) for (const line of rotation.lines) provisionalLineReadings.push({ id: `rotatingSupports:${line.source}`, value: line.seconds, text: `${line.source}: the supports it grants the Main Skill change every ${line.seconds} s. The sustained figure is the mean of the turns, each a whole result of its own; the windows and the recount start with the first turn (${line.turns[0].map((grant) => `Lv.${grant.level} ${grant.name}`).join(", ")}) at engagement (provisional, open question rotating-main-skill-supports).` });
  const timedParts = [...(lineEffects.combat?.timedEffects || []).filter((effect) => effect.active).flatMap((effect) => sided((effect.parts || []).flatMap((part) => followerTimedPart(part, effect.target ?? "enemy")), effect.target ?? "enemy")), ...recentCritParts, ...sided(windStalker?.timedParts || [], "self"), ...sided(yougaTimedParts, "self"), ...sided(empowerTimedParts(empowerEffects.entries, skillHits), "self"), ...standStillParts, ...(rotatingMix?.parts || [])];
  const beamShare = { hit: true, types: { Fire: 1 } }, igniteShare = { hit: false, types: { Fire: 1 } };
  // A part keyed to the beam or its Ignite (`keys` "beam" / "ignite") reaches them: their shares carry the key when a part is read against them
  // (2026-12-07; before, only the hits' and DoTs' shares carried one, so a keyed part never reached the beam paths). The recount's shares stay
  // keyless (the readers take the map key).
  const beamShareKeyed = { ...beamShare, key: "beam" }, igniteShareKeyed = { ...igniteShare, key: "ignite" };
  const withTimedEffects = (opening) => {
    if (!opening || !timedParts.length) return opening;
    const beam = opening.beamDps * timedWindowFactor(timedParts, beamShareKeyed, opening.seconds), ignite = opening.igniteDps * timedWindowFactor(timedParts, igniteShareKeyed, opening.seconds), reap = opening.reapingDps * timedWindowFactor(timedParts, igniteShareKeyed, opening.seconds);
    return { ...opening, beamDps: beam, igniteDps: ignite, reapingDps: reap, totalDpsApproximation: opening.totalDpsApproximation + (beam - opening.beamDps) + (ignite - opening.igniteDps) + (reap - opening.reapingDps) };
  };
  const withColdStartRamp = (opening) => {
    const factor = opening ? coldStartRamp(opening.seconds) : 1;
    if (!opening || factor === 1) return opening;
    return { ...opening, beamDps: opening.beamDps * factor, igniteDps: opening.igniteDps * factor, reapingDps: opening.reapingDps * factor, totalDpsApproximation: opening.totalDpsApproximation * factor, channelRamp: factor };
  };
  const recountFiveSeconds = withTimedEffects(withColdStartRamp(guarded("5-second recount estimate", () => estimateFiveSecondOpening({ ...recountInputs, seconds: 5 }))));
  const recountOpening = withTimedEffects(withColdStartRamp(guarded("20-second recount estimate", () => estimateFiveSecondOpening({ ...recountInputs, seconds: recountWindowSeconds }))));
  const computeRecountVariation = () => guarded("Recount variation", () => simulateFiveSecondVariation({ delivery: beamDelivery, nativeCycle: nativeHitCycle, ignite: recountIgnite, reaping: theoretical.combat.reaping, criticalChancePercent: beamCritical.criticalChancePercent, criticalDamagePercent: beamCriticalDamagePercent * beamCritOnlyFactor, seconds: recountWindowSeconds }));
  const recountVariation = skipVariation ? null : computeRecountVariation();
  // Damage paths for every modeled ailment plus independent Reaping sources.
  // The established Ignite path (with its own Reaping) is kept unchanged when no
  // other ailment is modeled.
  // Skill DoT sources (Wilting Beam): the skill's own damage over time, refreshed at the main-skill use rate.
  const targetResistanceFor = (type) => type === "Physical" ? 0 : type === "Fire" ? damageCombat.targetFireResistancePercent : type === "Erosion" ? (damageCombat.targetErosionResistancePercent ?? 30) : (damageCombat[`target${type}ResistancePercent`] ?? 30);
  // A DoT profile's recast cadence (below), shared with its Terra Charge line: a cast consumes the charges gained since the last
  // one, up to Max Terra Charge Stacks (src/selena-dance.js; 1 at the default max, so the line is unchanged then).
  // Activation Medium: Terra triggers the Main Terra Skill each time its charges refill to max (no use time; reference data).
  // Activation Medium: Wind Rhythm on a recast Terra DoT (Frost Terra): the Terra is recast at each trigger, every cooldown ÷
  // ((1 + CDR + share × Cast Speed) × additional Cast Speed) with the skill's own Cast Speed (src/selena-dance.js
  // windRhythmTerraTrigger; the creator's calc v0.3, user-provided 2026-10-13; provisional). Activation Medium: Terra switches it off.
  const dotCastRateArgs = (source) => ({ speedAdjust, lineSpeed: lineEffects.castSpeed, blessings, ceaselessTide: heroMemories.ceaselessTide, main: source.setup, talentSlate, equipment: memoryEquipment, pact, aimCastSpeedPercent: aim.averageCastSpeedPercent, speedPool: castRateHandle(statPool, "castRate:dot", { key: `castRate:dot#${source.setupKey ?? source.setup?.name}` }) });
  const dotCastRate = (source) => scorchingBeamCastRate(dotCastRateArgs(source));
  // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only): each read of a DoT's cast rate observed beside the record view.
  const observedDotCastRate = (source) => {
    const rate = dotCastRate(source);
    if (speedOracle) observeCastRate(`castRate:dot:${source.setupKey ?? source.setup?.name}`, dotCastRateArgs(source), rate, { list: modifierTexts, heroMemories, setup: source.setup, isMain: Boolean(resolvedMain?.setupKey) && source.setupKey === resolvedMain.setupKey, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
    return rate;
  };
  // Generalized 2026-10-13 (src/trigger-interval.js activationMediumDotTrigger): any skill-DoT skill an Activation Medium triggers
  // (interval, cooldown or Boss / Elite wording) takes its use rate from the trigger, 1 / max(trigger interval, the skill's own
  // cooldown after Cooldown Recovery Speed); channeled DoTs are never triggered. Wind Rhythm on a recast Terra keeps its own entry
  // (windRhythmTerra, figures unchanged); the others are listed as dotTriggers.
  const windRhythmTerra = new Map();
  const dotTriggers = new Map();
  const buildCooldownLines = buildCooldownRecoveryLines(modifierTexts);
  const windRhythmFor = (source) => {
    if (activationMediumTerra.active && source.setupKey === resolvedMain?.setupKey) return null;
    if (source.profile.recast) {
      if (!windRhythmTerra.has(source.setupKey)) windRhythmTerra.set(source.setupKey, windRhythmTerraTrigger({ setup: source.setup, castRate: observedDotCastRate(source), modifierTexts, frameSnap: frameSnapTimers }));
      if (windRhythmTerra.get(source.setupKey)) return windRhythmTerra.get(source.setupKey);
    }
    if (!dotTriggers.has(source.setupKey)) {
      // A Terra's Split cooldown is its Terra Charge gain (no use cooldown); other DoT skills use their game Split cooldown.
      const cooldownSeconds = source.profile.recast ? 0 : Number(skillTimingSs13[source.setup?.name]?.cooldown) || 0;
      const trigger = activationMediumDotTrigger({ setup: source.setup, castRate: observedDotCastRate(source), cooldownLines: buildCooldownLines, cooldownSeconds, channeled: Boolean(source.profile.channeled), frameSnap: frameSnapTimers });
      dotTriggers.set(source.setupKey, trigger ? { ...trigger, text: `${source.setup.name}: triggered by ${trigger.medium} every ${Math.round(trigger.triggerIntervalSeconds * 10000) / 10000} s${trigger.castSpeedScaled ? " (Cast Speed share and Cooldown Recovery Speed applied; the creator's calc v0.3; provisional)" : ""}; uses per second = 1 / max(${Math.round(trigger.triggerIntervalSeconds * 10000) / 10000} s, cooldown ${Math.round(trigger.effectiveCooldownSeconds * 10000) / 10000} s) = ${Math.round(trigger.castsPerSecond * 10000) / 10000} (no use time; rate rule user-confirmed 2026-10-12 for Activation Medium: Boss; the trigger on a DoT skill is provisional). Triggered only, so the manual-use penalty does not apply.` } : null);
    }
    return dotTriggers.get(source.setupKey);
  };
  const dotCastsPerSecondOwn = (source) => activationMediumTerra.active && source.setupKey === resolvedMain?.setupKey && source.profile.recast ? 1 / activationMediumTerraInterval(terraChargesFor(source.setup)) : windRhythmFor(source) ? windRhythmFor(source).castsPerSecond : source.profile.refreshPerSecond ?? ((rate) => source.profile.recast ? source.profile.recast.perSecond(rate.baseRate > 0 ? rate.castsPerSecond / rate.baseRate : 1) : rate.castsPerSecond * 0.333 / (source.profile.castIntervalSeconds || 0.333))(observedDotCastRate(source));
  // A channeled DoT Main Skill (Wilting Beam) loses the other pressed skills' use time from its channel; a recast Terra Main Skill keeps its
  // recast while it fits the time left, else it is capped to that time (src/press-schedule.js, castOtherSkills; triggered recasts are free).
  // The Main Terra's casts on Activation Medium: Terra when Gash leaves them unevenly spaced (src/selena-dance.js gashWalk).
  const dotCastPattern = (source) => activationMediumTerra.active && source.setupKey === resolvedMain?.setupKey && source.profile.recast && !skillUse.every.has(source.setupKey)
    ? gashCastPattern(terraChargesFor(source.setup)) : null;
  const dotCastsPerSecond = (source) => {
    // A Mobility skill the rotation does not press (user decision 2026-11-23: nothing it keeps up moves damage) casts no damage over time.
    if (notPressedMobilityKeys.has(source.setupKey)) return 0;
    // A skill set to "every N s" on the Config tab (Skill use) casts at most once per N s (its cooldown already in the interval).
    if (skillUse.every.has(source.setupKey)) return Math.min(dotCastsPerSecondOwn(source), 1 / skillUse.every.get(source.setupKey));
    const own = dotCastsPerSecondOwn(source);
    if (!(mainPressShare < 1) || source.setupKey !== pressFillerKey || source.profile.refreshPerSecond != null || windRhythmFor(source) || (activationMediumTerra.active && source.profile.recast)) return own;
    if (!source.profile.recast) return own * mainPressShare;
    const timing = skillTimingSs13[source.setup?.name] || skillTimingSs13[source.name];
    const rate = observedDotCastRate(source);
    const useTime = (Number(timing?.useTime) || 1) / (timing?.speedType === "cast-speed" && rate.baseRate > 0 ? rate.castsPerSecond / rate.baseRate : 1);
    return Math.min(own, mainPressShare / Math.max(1e-9, useTime));
  };
  // First application of the Main Skill's triggered DoT (user decision 2026-10-22): Activation Medium: Terra fires at max Terra
  // Charge, full at engagement (Terra Charge restores over time, no skill use: skill-built buffs start at 0 only for a skill-use gain,
  // user rule 2026-12-17); an "Always
  // attempts to trigger" medium (Wind Rhythm, Boss / Elite, Perpetual Motion) fires at engagement. null keeps the first application
  // one interval in (a manual cast at its use time, an "every X s" medium X s in). The windows (src/skill-dot-model.js) and the
  // recount's use schedule (below) start there; other DoTs keep one interval in (the recount schedules only the Main Skill).
  const dotFirstApplication = (source) => {
    if (!resolvedMain || source.setupKey !== resolvedMain.setupKey) return null;
    if (activationMediumTerra.active && source.profile.recast) return 0;
    return windRhythmFor(source)?.startsReady ? 0 : null;
  };
  // A skill DoT's shared layers, with its modifier lines placed from the game recipes (TLI_DOT_PATH; src/recipe-dot-layers.js).
  const skillDotPlans = new Map();
  const skillDotShared = (source) => {
    const plan = dotPathMode() === "recipe" ? planSkillDotRecipe(modifierTexts, source.profile) : null;
    const shared = buildAilmentSharedLayers({ theoretical, modifierTexts, conditions, combat: damageCombat, hasSealedLife, targetCursed, ailmentKey: "wilt", targetResistancePercent: targetResistanceFor(source.profile.damageType), damageType: source.profile.damageType, penetration: mechanics.penetration, maxAfflictionResistance: maxAfflictionResistanceFor(source.profile.damageType), ...recipeSharedOptions(plan) });
    skillDotPlans.set(source.setupKey, { plan, shared });
    return source.profile.damageType === "Physical" ? withTakenConversion(shared) : shared;
  };
  // Frost Terra: Cohesion / Winter's Bite (skill-mechanics census batch 2; src/terra-supports.js): settled on a recast Terra's DoT from
  // its recast interval and the Terra Charges a cast consumes.
  const terraSupportCache = new Map();
  const terraSupportsFor = (source) => {
    if (!source.profile?.recast) return { lines: [], dropsChargeLine: false, notes: [] };
    if (!terraSupportCache.has(source.setupKey)) {
      const interval = 1 / Math.max(1e-9, dotCastsPerSecond(source)), minimum = windRhythmFor(source) ? 0 : 1;
      const charges = terraChargesAtInterval(terraChargesFor(source.setup), interval, { minimum });
      terraSupportCache.set(source.setupKey, terraSupportEffects(source.setup, { intervalSeconds: interval, chargesConsumed: terraChargesConsumed(charges, interval, { minimum }), damageType: source.profile.damageType }));
    }
    return terraSupportCache.get(source.setupKey);
  };
  // Bard's −20% on a channeled skill's own DoT (game affix 311410880: attr 5719 on [Channeled, Bard]; src/selena-tide.js channeledLine, Sing with the Tide only).
  const bardDotLines = (source) => singWithTheTide.channeledLine && (source.profile?.tags || []).includes("Channeled") ? [singWithTheTide.channeledLine] : [];
  // Gash on a Terra's own DoT, at the stacks its recast cadence holds (src/selena-dance.js gashDamageLine).
  const gashDotLines = (source, interval, minimum = 1) => { if (!(source.profile?.tags || []).includes("Terra") || !(interval > 0)) return []; const line = gashDamageLine(terraChargesAtInterval(terraChargesFor(source.setup), interval, { minimum })); return line ? [line] : []; };
  // A DoT skill's own "+X% additional damage for this skill for every N Max Life, up to +C%" (Thornfield, game record 683267456, 2026-11-13;
  // src/skill-damage-profiles.js maxLifeAdditional): min(C, X × Max Life ÷ N), linear (node 119, no GetFloorInt), on the character's Max Life
  // (the stat sheet's pool, attribute 1001: the full pool, Sealed Life not taken off). One additional factor on the skill's damage.
  const maxLifeDotLines = (source) => {
    const rule = source.profile?.maxLifeAdditional;
    if (!rule) return [];
    const maxLife = Math.max(0, Number(lineConditionState.stats?.maxLife) || 0);
    const value = Math.min(rule.capPercent, rule.percent * maxLife / rule.perMaxLife);
    if (!(value > 0)) return [];
    const r4 = (number) => Math.round(number * 10000) / 10000;
    return [{ source: `${source.name}: Max Life`, text: `+${r4(value)}% additional damage for this skill (${rule.percent}% for every ${rule.perMaxLife} Max Life: ${r4(maxLife)} Max Life${value >= rule.capPercent ? `, capped at +${rule.capPercent}%` : ""}; game record ${rule.record}, node 119 on Max Life, linear)`, value, category: "Additional damage" }];
  };
  // Stab In The Back's cycle on the Main Skill's own records (src/stab-blur-cycle.js; user request 2026-12-20, "Model stab in the back"): each cast
  // that finds Blur removes it (record 112064 lists node 302 before node 624; the cast's records are built after it), so a record the cast builds
  // reads Blur as the cycle stands then, not Blur's time share. The cast's own record (a buff area's creation layer included) is built in the
  // engine's Trigger / Skill stage, before that frame's damage events and the gains they raise (cycle.recordAt, RECORD_READS: the engine's order,
  // R4's tick-dot-state-order); a buff area's re-added layer after Approaching Nightfall reads the table at its own check (src/approaching-nightfall.js
  // and the loop, src/tick-ailments.js). Its Blur lines (on or off together: R, the value with Blur held over the value without) at that share, by
  // one correcting additional line over the ledger's time share. A channel is one cast instance for its whole channel: it keeps the time share.
  // Provisional: open question stab-in-the-back-blur-cycle.
  const STAB_BLUR_LEDGER = new Set(["Configured Blur state", "Blur active"]);
  const FRAMES_PER_SECOND_STAB = 30;
  const stabBlurRecordDot = (source, args) => {
    const dot = calculateSkillDot(args);
    const cycle = blurEffects.stabCycle;
    if (!cycle || !resolvedMain || source.setupKey !== resolvedMain.setupKey || !dot?.modeled || (source.profile?.tags || []).includes("Channeled")) return dot;
    const held = cycle.heldShare, ratingShare = cycle.ratingShare ?? held;
    if (!(held > 0) || !(ratingShare > 0)) return dot;
    const isBlur = (line) => STAB_BLUR_LEDGER.has(line?.confidence);
    // A per-Blur-Rating line (blurEffects.damageSources `perRating`) the ledger holds at the Rating's average share, the others at the held share.
    const perRating = new Set(blurEffects.damageSources.filter((item) => item.perRating).map((item) => item.source));
    const full = (line) => (Number(line.value) || 0) / (perRating.has(line.source) ? ratingShare : held);
    const increased = dot.ledger?.increased || [], additional = [...(dot.ledger?.additional || []), ...(dot.ledger?.combatAdditional || [])];
    const increasedTotal = increased.reduce((sum, line) => sum + (Number(line.value) || 0), 0);
    const blurIncreased = increased.filter(isBlur), blurAdditional = additional.filter(isBlur);
    const increasedNow = blurIncreased.reduce((sum, line) => sum + (Number(line.value) || 0), 0);
    const rest = 100 + increasedTotal - increasedNow;
    if ((!increasedNow && !blurAdditional.some((line) => Number(line.value))) || !(rest > 0)) return dot;
    // What the ledger holds (each Blur line at its share), and the value of a record built with Blur held at Rating r (÷ 100).
    const current = (rest + increasedNow) / rest * blurAdditional.reduce((factor, line) => factor * (1 + (Number(line.value) || 0) / 100), 1);
    const at = (r) => (rest + blurIncreased.reduce((sum, line) => sum + full(line) * (perRating.has(line.source) ? r : 1), 0)) / rest
      * blurAdditional.reduce((factor, line) => factor * (1 + full(line) * (perRating.has(line.source) ? r : 1) / 100), 1);
    const heldTable = cycle.recordAt || cycle.heldAt, ratingTable = cycle.recordRatingAt || heldTable;
    // A record built o frames after the cast: Blur off (1), or held at the Rating's average then (linear in the Rating with one per-Rating line).
    const values = heldTable.map((share, offset) => (1 - share) + (share > 1e-12 ? share * at(Math.min(1, ratingTable[offset] / share)) : 0));
    const area = Boolean(source.profile?.dot?.buffArea || source.profile?.dot?.areaLayers);
    // A layered area (Thornfield's buff 11760, one record for every held layer): the record is read again when a layer is added or one ends while
    // another is held (R1.7), so the creation layer reads Blur again from such a rebuild on (src/area-dot-layers.js areaLayerRecordShare).
    const layered = dot.areaLayers?.gapFrames > 0 ? areaLayerRecordShare(dot.areaLayers, FRAMES_PER_SECOND_STAB / dot.areaLayers.gapFrames, values, dot.areaLayers.removalTicks) : null;
    const target = layered ?? values[0];
    const correction = target / current;
    const r4 = (value) => Math.round(value * 10000) / 10000;
    const ratio = at(1);
    const records = { ratio, base: target, values, share: ratio > 1 ? (target - 1) / (ratio - 1) : 0, heldShare: held, ratingShare, area, varies: area && values.some((value) => Math.abs(value - target) > 1e-9 * target) };
    if (Math.abs(correction - 1) < 1e-12) return { ...dot, stabBlurRecords: records };
    const line = { source: "Stab In The Back: Blur at this cast's own records", text: `${r4((correction - 1) * 100)}% additional damage: Blur's lines on this DoT (×${r4(ratio)} with Blur held at Rating 100) at ×${r4(target)} when the Main Skill cast builds its record (${layered !== null ? "its layered area's record, built right after the cast removes Blur and read again when a layer is added or one ends while another is held" : area ? "its buff area's creation layer, right after the cast removes Blur, before that frame's Blur gains" : "right after the cast removes Blur, before that frame's Blur gains"}), not the time shares (held ${r4(held * 100)}%, Rating ${r4(ratingShare * 100)}% of 100; game record 112064: node 302 removes Blur on the cast; src/stab-blur-cycle.js; provisional)`, value: (correction - 1) * 100, category: "Additional damage" };
    return { ...calculateSkillDot({ ...args, extraAdditional: [...(args.extraAdditional || []), line] }), stabBlurRecords: records };
  };
  const skillDotArgs = (source) => ({
    setup: source.setup, profile: source.profile, modifierTexts,
    shared: skillDotShared(source),
    auraEntries: aura.entries.filter((entry) => activeNames.has(entry.name)),
    // A profile with its own cadence (a cooldown-bound area) uses it; a Terra recasts whenever a Terra Charge is available
    // (profile.recast, src/skill-damage-profiles.js; Cast Speed only for a cast-speed use time); a channel refreshes at
    // the channel rate. Channel profiles with a per-additional-max-stack line read the build's channel stacks
    // (src/build-mechanics.js follows the resolved main skill's supports, so other setups keep the base count).
    // The channel rate is the DoT setup's own (its Quick Decision), not the Scorching Beam setup's (B5).
    castsPerSecond: dotCastsPerSecond(source), firstApplicationSeconds: dotFirstApplication(source), castPattern: dotCastPattern(source), crit: beamCritical, aim, triggered: Boolean(windRhythmFor(source)), lucky: lineEffects.combat?.lucky || null, dotTicksPerSecond: DOT_TICKS_PER_SECOND, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent || 0, maxAfflictionShare,
    extraAdditional: [...grantedSetupLines(source.setupKey).filter((line) => !line.increased), ...stabInTheBackLines(source.setupKey), ...bardDotLines(source), ...maxLifeDotLines(source), ...gashDotLines(source, 1 / Math.max(1e-9, dotCastsPerSecond(source)), windRhythmFor(source) ? 0 : 1), ...(windRhythmFor(source) || (tangles.setups || []).some((item) => item.setupKey === source.setupKey) ? (lineEffects.combat?.buffs?.triggeredSkillAdditional || []).filter((line) => !line.increased) : []), ...(source.profile.extraAdditional || []).map((line) => { if (!(source.profile.recast && /Terra Charge/.test(line.source || ""))) return line; if (terraSupportsFor(source).dropsChargeLine) return null; const interval = 1 / Math.max(1e-9, dotCastsPerSecond(source)), minimum = windRhythmFor(source) ? 0 : 1; const charges = terraChargesAtInterval(terraChargesFor(source.setup), interval, { minimum }); return terraChargeLine(line, charges, terraChargesConsumed(charges, interval, { minimum })); }).filter(Boolean), ...terraSupportsFor(source).lines, ...(source.profile.perAdditionalMaxStackAdditionalPercent && source.setupKey === resolvedMain?.setupKey && mechanics.channel.additionalMaxStacks > 0 ? [{ source: `${source.name}: additional Max Channeled Stacks`, text: `+${source.profile.perAdditionalMaxStackAdditionalPercent}% additional damage for every +1 additional Max Channeled Stack(s) (${mechanics.channel.additionalMaxStacks} additional; skill text)`, value: source.profile.perAdditionalMaxStackAdditionalPercent * mechanics.channel.additionalMaxStacks, category: "Additional damage" }] : [])]
  });
  const skillDots = skillDotSources.map((source) => stabBlurRecordDot(source, skillDotArgs(source)));
  // Ground-effect DoTs of generic spell hits (src/skill-hit-profiles.js skillHitDotComponents): a status refreshed
  // while the dummy stands in the area (refresh rate from the profile), with the skill's Terra Charge line.
  skillDots.push(...skillHitDotSources.filter((source) => modeledSkillHits.some((hit) => hit.setupKey === source.setupKey)).map((source) => calculateSkillDot({
    setup: source.setup, profile: source.profile, modifierTexts,
    shared: skillDotShared(source),
    auraEntries: aura.entries.filter((entry) => activeNames.has(entry.name)),
    // A DoT laid by every use of a cast skill (Corrosive Shot's Corrosion Terra) is applied at the hit's own use rate.
    castsPerSecond: source.profile.refreshPerSecond ?? modeledSkillHits.find((hit) => hit.setupKey === source.setupKey)?.rate.usesPerSecond ?? 0, crit: beamCritical, aim, lucky: lineEffects.combat?.lucky || null, dotTicksPerSecond: DOT_TICKS_PER_SECOND, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent || 0, maxAfflictionShare, extraAdditional: [...grantedSetupLines(source.setupKey).filter((line) => !line.increased), ...stabInTheBackLines(source.setupKey), ...bardDotLines(source), ...gashDotLines(source, modeledSkillHits.find((hit) => hit.setupKey === source.setupKey)?.profile?.useModel?.durationSeconds || 6), ...(source.profile.extraAdditional || [])]
  })));
  // A skill's own debuff that its first hit finds missing (hit.ownMark / hit.ownAreaDebuff `cleanUntil`): that hit without it, on the windows and the loop.
  for (const hit of skillHits) for (const own of [hit.ownMark, hit.ownAreaDebuff]) if (hit.modeled && hit.key && own && Number.isFinite(own.cleanUntil)) timedParts.push({ type: null, reach: "hit", keys: [hit.key], percent: own.percent, target: "enemy", schedule: { kind: "steps", points: [[0, 0], [own.cleanUntil + 1 / 60, 1]], sustained: 1 } });
  // Banquet from Agility gained on the dummy alone: none until Agility has climbed to its max once (its penetration as a factor on each hit's armour factor).
  const banquet = lineConditionState.consumption?.banquet;
  if (banquet?.active && banquet.startSeconds > 0) for (const hit of skillHits) if (hit.modeled && hit.key) {
    const added = BANQUET.armorPenetration * banquet.uptime / 100, rest = (hit.primary?.armourFactor || 0) - added;
    if (rest > 0) timedParts.push({ type: null, reach: "hit", keys: [hit.key], percent: added / rest * 100, target: "self", schedule: { kind: "steps", points: [[0, 0], [(hit.rate?.firstUseSeconds || 0) + banquet.startSeconds, 1]], sustained: 1 } });
  }
  // Impale's stacks on the clean dummy (hit.impale; Hound's Fangs: Bone Piercer).
  for (const hit of skillHits) if (hit.modeled && hit.key && hit.impale?.hit) timedParts.push({ type: null, reach: "hit", keys: [hit.key], percent: hit.impale.hit.percent, target: "enemy", schedule: hit.impale.hit.schedule });
  // A skill's own stacks from 0 (hit.ownHitStacks; Wilt Spike): on its hits, and on the ailment it inflicts where no other skill applies that one (fixed at
  // each application: the attacker's side).
  for (const hit of skillHits) if (hit.modeled && hit.key && hit.ownHitStacks) {
    timedParts.push({ type: null, reach: "hit", keys: [hit.key], percent: hit.ownHitStacks.hit.percent, target: "self", schedule: hit.ownHitStacks.hit.schedule });
    for (const key of hit.ownHitStacks.ailments) { const appliers = (ailments[key]?.appliers || []).filter((item) => !item.blocked && item.applicationsPerSecond > 0); if (ailments[key]?.modeled && appliers.length && appliers.every((item) => item.setupKey === hit.setupKey)) timedParts.push({ type: null, reach: "dot", keys: [key], percent: hit.ownHitStacks.ailment.percent, target: "self", schedule: hit.ownHitStacks.ailment.schedule }); }
  }
  // Each cast of an uneven cycle at its own Gash, on the loop (src/selena-dance.js castPatternSchedule; the sustained figure reads them in its uptime).
  for (const dot of skillDots) if (dot.castPattern) timedParts.push({ type: null, reach: "dot", keys: [dot.key], percent: 100, target: "self", schedule: castPatternSchedule(dot.castPattern, dot.firstApplicationSeconds) });
  // The follower's periodic parts on the skill DoTs that hold their derived line (R1; the hits, ailments and beam are keyed above).
  for (const { part, target } of followerScoped) {
    const keys = skillDots.filter((dot) => dot.modeled && dot.key && holdsSource(dot.ledger, part.scopeSource)).map((dot) => dot.key);
    const { scopeSource: _scope, ...rest } = part;
    if (keys.length) timedParts.push({ ...rest, target: rest.target ?? target, keys });
  }
  // Ice Lances: Permafrost (Noble) (src/permafrost-terra.js; 2026-11-14, review §3 G3): the Lv. 20 Frost Terra its gate triggers on the
  // supported skill's hit, every 1.5 s at most (record 888393792), as a skill DoT of its own: stone 1551 (no support of the supported skill,
  // the build's lines by its tags), its 10 s area holding the 2 s status, +40% per Terra Charge consumed. A triggered cast: the Fervor line
  // "additional damage when the skill is triggered" and Overly Modified (an Active skill's cast) reach it, as on the triggered DoTs above.
  const permafrostBase = inferDamageProfile({ name: "Frost Terra" });
  // Its level: the record's Lv. 20 + the build's skill level lines for its tags (user decision 2026-11-16: a node-2320 cast, as an item's trigger).
  const permafrostLevels = permafrostTerra.carriers.length ? itemSkillLevel("Frost Terra", PERMAFROST_TERRA_LEVEL, null, permafrostBase?.tags || []) : null;
  if (!permafrostTerra.blocked && permafrostBase?.engine === "skill-dot") for (const carrier of permafrostTerra.carriers) {
    const trigger = permafrostTrigger(modeledSkillHits.find((hit) => hit.setupKey === carrier.setupKey), triggeredLevelLabel(permafrostLevels));
    if (!trigger) continue;
    const setup = permafrostTerraSetup(carrier, permafrostBase, permafrostLevels);
    const chargeLine = permafrostTerraChargeLine(terraChargesFor(setup), trigger.intervalSeconds);
    const source = { setupKey: setup.setupKey, name: setup.name, setup, profile: permafrostTerraProfile(permafrostBase, trigger, carrier, chargeLine) };
    const overly = overlyModified ? overlyModifiedLine(overlyModified, setup) : null;
    const dot = calculateSkillDot({
      setup, profile: source.profile, modifierTexts, shared: skillDotShared(source),
      auraEntries: aura.entries.filter((entry) => activeNames.has(entry.name)),
      castsPerSecond: trigger.castsPerSecond, firstApplicationSeconds: trigger.firstApplicationSeconds, crit: beamCritical, aim, triggered: true, lucky: lineEffects.combat?.lucky || null, dotTicksPerSecond: DOT_TICKS_PER_SECOND, skillEffectDurationPercent: lineConditionState.skillEffectDurationPercent || 0, maxAfflictionShare,
      extraAdditional: [...(chargeLine ? [chargeLine] : []), ...(overly ? [overly] : []), ...(lineEffects.combat?.buffs?.triggeredSkillAdditional || []).filter((line) => !line.increased)]
    });
    dot.triggeredBy = source.profile.triggeredBy;
    dot.notes?.push(trigger.text);
    skillDots.push(dot);
  }
  for (const dot of skillDots) { const wind = windRhythmTerra.get(dot.setupKey) || dotTriggers.get(dot.setupKey); if (wind) dot.notes?.push(wind.text); }
  for (const dot of skillDots) dot.notes?.push(...(terraSupportCache.get(dot.setupKey)?.notes || []));
  for (const dot of skillDots) { const item = skillDotPlans.get(dot.setupKey); dot.recipe = item?.plan ? dotPlanSummary(item.plan, item.shared) : { mode: "text" }; }
  for (const dot of skillDots) ailments[dot.key] = dot;
  // Supports granted in turns: a skill's own damage over time, modeled after rotatingMix's other sources (fixed at each application: target "self").
  if (rotatingMix) timedParts.push(...turnParts(rotation, skillDots.filter((dot) => dot.modeled && dot.key).map((dot) => ({ key: dot.key, values: rotatingMix.values(dot.combat?.steadyDps, (pass) => pass.ailments?.[dot.key]?.combat?.steadyDps) }))));
  // Ill Will on the loop (2026-11-12, user-approved): the windows and the recount start it at the follower's first Shackles of Malice hit,
  // each hit holding the crowd control types on the clean dummy then (the combat pass's schedules), for 4 s (src/follower-model.js
  // illWillTimedParts). Each part's percent comes from the sources' steady resistance factor by type and reach (DPS-weighted; the beam
  // and its Ignite read the Fire figures). The beam's steady-path openings above are taken before it (the engine's windows carry it).
  if (illWill) {
    const slots = {};
    const add = (type, reach, factor, weight) => { if (!type || !(factor > 0) || !(weight > 0)) return; const slot = ((slots[type] ||= {})[reach] ||= { sum: 0, weight: 0 }); slot.sum += 100 * factor * weight; slot.weight += weight; };
    for (const ailment of Object.values(ailments).filter((item) => item?.modeled)) add(ailment.damageType, "dot", ailment.steps?.resistanceFactor, ailment.combat?.steadyDps || 1);
    for (const hit of modeledSkillHits) for (const component of hit.components || []) add(component.type, "hit", component.resistanceFactor, (component.perUse || 0) * (hit.rate?.usesPerSecond || 1) || 1);
    if (activeNames.has("Scorching Beam")) add("Fire", "hit", beamFireResistanceFactor, 1);
    const nets = Object.fromEntries(Object.entries(slots).map(([type, reaches]) => [type, Object.fromEntries(Object.entries(reaches).map(([reach, slot]) => [reach, slot.sum / slot.weight]))]));
    if (canIgnite && !nets.Fire?.dot) (nets.Fire ||= {}).dot = 100 - (damageCombat.targetFireResistancePercent - (mechanics.penetration?.firePercent || 0));
    const schedules = Object.fromEntries(Object.entries(lineEffects.combat?.triggerHolds?.crowdControl || {}).map(([type, entry]) => [type, entry?.schedule || null]));
    const stats = { ...illWillBase, ...(fixedFireResistance == null ? { Fire: ignitedResistance.withoutRaise.dotPercent } : {}) };
    timedParts.push(...sided(illWillTimedParts(illWill, { stats, nets, schedules, levelAt: scheduleLevelAt }), "enemy"));
  }
  // Hair-trigger (core audit batch B3): In calc where a modeled skill is triggered (an Activation Medium, a gear / pact trigger, a
  // Wind Rhythm Terra recast, a Tangle Skill's Tangle casts; not Spell Burst casts: user-supplied 2026-10-19, Google AI Mode
  // answer, not tested in game); otherwise nothing takes it.
  for (const entry of (lineEffects.lines || []).filter((line) => line.condition === "hairTrigger" && line.active)) {
    const tangleKeys = new Set((tangles.setups || []).map((item) => item.setupKey));
    const triggeredNames = [...modeledSkillHits.filter((hit) => hit.rate?.trigger || String(hit.setupKey || "").startsWith("item-trigger:") || hit.setupKey === BURST_SETUP_KEY || tangleKeys.has(hit.setupKey)).map((hit) => hit.name || hit.setupKey), ...skillDotSources.filter((source) => windRhythmFor(source) || tangleKeys.has(source.setupKey)).map((source) => source.name)];
    if (triggeredNames.length) entry.conditionText = `${entry.conditionText}; triggered: ${[...new Set(triggeredNames)].join(", ")}`;
    else { entry.active = false; entry.status = "Inactive"; entry.conditionText = `${entry.conditionText}; no triggered skill in the build (an Activation Medium, a gear / pact trigger, Wind Rhythm or a Tangle Skill; Spell Burst casts are not triggered)`; }
  }
  // Spell lines a Spell skill's own DoT applied (src/skill-dot-model.js) read as in calc in the coverage badges.
  for (const dot of skillDots.filter((item) => item.modeled)) for (const text of new Set(dot.spellLineTexts || [])) mechanics.recognized.set(text, [mechanics.recognized.get(text), `Spell Damage (${dot.name} damage over time)`].filter(Boolean).join("; "));
  const afflictionPerSecondTotal = theoretical.townTooltip.passiveAfflictionPerSecond + skillDotAfflictionRate;
  // Below 0 the continuous part and the lumps go to the engine apart (the Cataclysm adds as +P1 on their gate, src/tick-ailments.js); otherwise
  // the folded total, as before.
  const afflictionRecountSums = afflictionSums(theoretical);
  const afflictionDrains = afflictionRecountSums.continuousPerSecond < 0;
  // Magmaskull's first infliction on the final Affliction state (src/initial-affliction.js): its badge, and the recount's opening when In calc.
  const initialAffliction = initialAfflictionAt(afflictionRating);
  // Built-in Reaps on max channeled stacks, at the skill's use rate. The channel starts at startStacks (base 1 +
  // Min Channeled Stacks; user-observed 2026-10-10: 1, and 3 with Channel Preparation Lv16) and gains one stack
  // per use; after the max-stack Reap it restarts at startStacks (provisional: the restart convention the planner
  // used from 0 before, now from the observed start). One Reap per (max − start + 1) uses, never faster than its
  // cooldown; the first one waits for the opening channel to reach max ((max − start) uses after the first).
  // research/wilting-beam-test-2026-10-10.md compares this with the in-game runs and the other readings.
  const builtInReaps = skillDots.filter((dot) => dot.modeled && dot.builtInReaping).map((dot) => {
    const { maxStacks, startStacks = 1 } = mechanics.channel;
    const usesPerTrigger = Math.max(1, maxStacks - startStacks + 1);
    return { ...dot.builtInReaping, usesPerTrigger, usesPerSecond: dot.applicationsPerSecond, startStacks, maxStacks, firstTriggerUses: usesPerTrigger - 1 };
  });
  // Built-in Reaps of generic spell hits (Scorching Pulse: one Reap per use at the skill's interval; reaping-model "skill use").
  builtInReaps.push(...modeledSkillHits.filter((hit) => hit.builtInReaping).map((hit) => hit.builtInReaping));
  // The follower (src/follower-model.js, 2026-10-17; provisional): Origin Tartarus: Scorching Pulse's Reap of every DoT on the
  // dummy (its own Reaping Duration, not yours), and the follower's own damage as its own source in the windows and the recount.
  // Breakthrough: Rising Heat reads your Reaping Recovery Speed (the increased total the Reaping model uses, Feline Steps' per-
  // Blessing share included); the follower's Reap line and Rising Heat's badge then show the settled figures.
  const followerRecoveryExtra = blessingRecoverySources(equipment, blessings).map((line) => ({ source: line.source, text: line.text, value: line.value }));
  const followerReapingRecovery = (reapPlan ? recipeReapingModifiers(reapPlan, modifierTexts, followerRecoveryExtra) : collectReapingModifiers(modifierTexts, followerRecoveryExtra)).recovery.reduce((sum, line) => sum + line.value, 0);
  const followerReaps = followerReapSources(followerSelection(state), requestedConditions, { reapingRecoverySpeedPercent: followerReapingRecovery });
  builtInReaps.push(...followerReaps);
  // Follower Reaps that settle your DoT join the built-in Reaps (the same fact the damage paths use, hasReaping: gear, talent, pact and
  // other Reap lines, built-in Reaps, The Cycle I Resist).
  settleFollowerReaps(lineEffects.follower, followerReaps, followerReapingRecovery, lineEffects.combat?.timedEffects || []);
  const followerDamage = followerDamageSources(followerSelection(state), { resistanceFor: targetResistanceFor });
  if (lineEffects.follower) lineEffects.follower.damageSources = followerDamage;
  // The Cycle I Resist (Selena Dance of the Deep; src/selena-dance.js resolveCycleResist): a Reap on every Main Terra recast while
  // the previous Main Terra lasts. The recast interval is the Main Terra's own cadence: a DoT Terra's (Activation Medium: Terra's
  // trigger when granted), or a skill-hit Terra's use rate (recast on expiry, so nothing is left to Reap). The Terras last 6 s
  // (reference data, Frost Terra / Thornfield; a skill-hit Terra's useModel duration).
  const mainTerraDot = skillDots.find((dot) => dot.modeled && dot.setupKey === resolvedMain?.setupKey && (dot.profile?.tags || []).includes("Terra"));
  const mainTerraHit = modeledSkillHits.find((hit) => hit.setupKey === resolvedMain?.setupKey && (hit.profile?.tags || []).includes("Terra"));
  const mainTerraRate = mainTerraDot?.applicationsPerSecond || mainTerraHit?.rate?.usesPerSecond || 0;
  const terraDotKeys = skillDots.filter((dot) => dot.modeled && dot.setupKey === resolvedMain?.setupKey && (dot.profile?.tags || []).includes("Terra")).map((dot) => dot.key);
  const cycleResist = resolveCycleResist({ modifierTexts, mainIsTerra: Boolean(mainTerraDot || mainTerraHit), castIntervalSeconds: mainTerraRate > 0 ? 1 / mainTerraRate : 0, baseTerraSeconds: mainTerraHit?.profile?.useModel?.durationSeconds || 6, mainSupportClauses: resolvedMain?.supportEffects?.clauses || [], terraDotKeys });
  if (cycleResist?.reap) builtInReaps.push(cycleResist.reap);
  // Youga – Spacetime Elapse (hero trait audit B4; src/hero-trait-modules.js resolveSpacetimeState): To Myself in Another
  // Spacetime's Reap of every DoT, once per its interval while the dummy is in Twisted Spacetime (always, with DoT on it).
  const spacetime = lineEffects.hero?.spacetime || null;
  if (spacetime?.toMyselfReap) builtInReaps.push(spacetime.toMyselfReap);
  // Support Reaps (chunk 4): Double Thrusts: Cutthroat "Reaps X s of Damage Over Time when the supported skill hits. Only Reaps
  // <Ailment> Damage dealt by the supported skill": one Reap per hit of that skill, of its share of the ailment (provisional).
  for (const hit of modeledSkillHits) {
    const setup = setups.find((item) => item.setupKey === hit.setupKey);
    for (const line of (setup?.supportEffects?.reaping || []).filter((item) => item.kind === "onHit" && item.value > 0)) {
      const hitsPerSecond = hit.rate.hitsPerSecond || 0;
      if (!(hitsPerSecond > 0)) continue;
      const share = ailments[line.ailment]?.appliers?.find((applier) => applier.setupKey === hit.setupKey)?.share ?? 0;
      builtInReaps.push({ source: `${hit.name}: ${line.support}`, trigger: "skill use", baseDurationSeconds: line.value, baseRecoverySeconds: 1 / hitsPerSecond, usesPerSecond: hitsPerSecond, dotKeys: [line.ailment], dotShares: { [line.ailment]: share }, supportReap: true, note: `${line.text}: one Reap per hit (${Math.round(hitsPerSecond * 100) / 100}/s) of this skill's ${Math.round(share * 1000) / 10}% share of ${line.ailment} (provisional)` });
    }
  }
  // Wilting Beam: Rapid Completion "For every +1 Beam the supported skill has, +X% additional Reaping Recovery Speed for Reaping
  // triggered when this skill reaches max channeled stacks": Beams added by its supports and "+N Beams" lines (provisional sum).
  for (const reap of builtInReaps.filter((item) => item.trigger === "max channeled stacks")) {
    const dot = skillDots.find((item) => item.builtInReaping && item.builtInReaping.source === reap.source);
    const setup = dot ? setups.find((item) => item.setupKey === dot.setupKey) : null;
    const perBeam = (setup?.supportEffects?.reaping || []).filter((item) => item.kind === "recoveryPerBeam").reduce((total, item) => total + item.value, 0);
    if (!perBeam) continue;
    const beams = (setup.supportEffects.quantity || []).filter((item) => item.kind === "beams").reduce((total, item) => total + item.value, 0) + modifierTexts.reduce((total, line) => { const match = String(line.text).match(/^\+(\d+) Beams?$/i); return total + (match ? Number(match[1]) * (line.multiplier ?? 1) : 0); }, 0);
    reap.additionalRecoveryFactor = 1 + perBeam * beams / 100;
    reap.note = `${reap.note || ""} Rapid Completion: +${perBeam}% additional Reaping Recovery Speed × ${beams} added Beams (provisional).`.trim();
  }
  // Skills a line casts on your Reaps (src/reap-triggered-casts.js): read once from the records; their Reap sources are built per window below.
  const reapCastLines = collectReapCastLines(modifierTexts);
  // The recount's use schedule follows the resolved main skill (its hit or its own DoT), not whichever secondary
  // skill's hits happen to be modeled first (2026-10-11: Speed Phantom / Corrosion Focus hits beside a Wilting Beam main).
  const mainHit = modeledSkillHits.find((hit) => hit.setupKey === resolvedMain?.setupKey) || null;
  const mainDot = skillDots.find((dot) => dot.modeled && dot.setupKey === resolvedMain?.setupKey) || null;
  const scheduleHit = mainHit || (mainDot ? null : modeledSkillHits[0] || null);
  // Vendetta / Endless Vendetta (src/vendetta-model.js): triggers of the Main Skill's modeled hit, reported as the net gain over
  // plain attacking (the Main Skill's own rate is already counted above).
  const triggerLayers = new Map();
  const triggerSkills = calculateVendettaTriggers({ sources: damageSources.filter((source) => source.status === "modeled" && source.profile.engine === "trigger-main"), setups, resolvedMain, skillHits: modeledSkillHits, weaponAttack, modifierTexts, erika: lineConditionState.erikaVendetta, hasHasten: Boolean((ownCombatHeld(playerBuffs) ?? lineEffects.combat?.buffs)?.hasHasten),
    // Bard Song (hero trait audit B13): the trigger skill's own cast becomes a Bard Song bubble in the Bard state.
    bardSong: singWithTheTide.bardSong?.heroEffects || null,
    // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only): Vendetta's own crit beside the record view.
    onCrit: speedOracle ? (facts) => observeVendettaCrit(facts, { list: modifierTexts, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent }) : null,
    // The trigger skill's own supports (9 T Double Thrusts audit G1 / G2): the hit model's support reader on the trigger setup (its
    // supports key, trait:Vendetta), as an attack-speed skill with the trigger profile's tags. Its use time also takes the Attack Speed lines
    // scoped to tags it carries (2026-11-13, the audit's follow-up): the Auras' Melee Attack Speed (Precise: Fearless, record 707968: attr 6001
    // mod 3 with no tag, so no restriction leaves Vendetta out) and the build's tag-scoped Attack Speed lines, as the Main Skill's hit reads them.
    // Slice 3.8 (TLI_POOL_SPEED=pool / oracle): the scoped lines go through the pass pool under the trigger setup's key (scoped:vendetta), and
    // Vendetta's own speed and crit terms by producer (hitLevelHandle on the trigger setup; each line's producer marked in triggerLayers).
    speedPoolFor: (setup) => hitLevelHandle(statPool, { key: setup?.setupKey ?? null }), layerOf: (line) => triggerLayers.get(line) ?? "unmarked",
    setupSupports: (setup, spec) => {
      const tags = new Set(skillTagsWithSupportChanges(spec.tags, setup)), speedType = spec.timing?.speedType || "attack-speed";
      const own = supportLayers(setup, { dealtTypes: [], skillTags: tags, profile: spec, speedType });
      const auraSpeed = auraTagLines(aura.entries.filter((entry) => activeNames.has(entry.name)), tags, speedType).speed;
      const scoped = speedType === "attack-speed" ? scopedSpeedAt(statPool, "scoped:vendetta", setup.setupKey ?? spec.name, scopedAttackSpeedFor(tags)).lines.map((line) => ({ source: line.source, text: line.text, value: line.value, additional: line.additional })) : [];
      for (const [layer, lines] of [["support", own.castSpeed], ["auraBuff", auraSpeed], ["scoped", scoped], ["support", own.critRating || []]]) for (const line of lines) triggerLayers.set(line, layer);
      // Speed / crit oracle (src/speed-pool.js; TLI_POOL_SPEED=oracle only): the trigger skill's own speed lines with its own query.
      if (speedOracle) observeVendetta(setup, spec, { weaponAttack, lines: [...own.castSpeed, ...auraSpeed, ...scoped], list: modifierTexts, playerBuffs, stats: lineConditionState.stats, movementSpeedPercent: lineConditionState.movementSpeedPercent });
      return { ...own, castSpeed: [...own.castSpeed, ...auraSpeed, ...scoped] };
    } });
  const modeledTriggers = triggerSkills.filter((trigger) => trigger.modeled);
  // A trigger-main cycle with no manual time left (Vendetta cast back to back: cycle = its cast sequence) replaces every use of the Main
  // Skill by a triggered one, once per cast, so the Main Skill's own Attack / Cast Speed moves no figure (its hands DPS cancels in the net
  // gain). Its supports' speed clauses read No DPS effect (badge only, after the effects are applied: 2026-11-30, Double Thrusts: Restless
  // on the 9 T Double Thrusts build; research/noble-magnificent-audit-2026-11-30.md).
  for (const trigger of modeledTriggers) {
    const rate = trigger.rate || {};
    if (!(rate.cycleSeconds > 0) || !(rate.sequenceSeconds > 0) || rate.cycleSeconds - rate.sequenceSeconds > 1e-9 || !trigger.main?.setupKey) continue;
    const mainSetup = setups.find((setup) => setup.setupKey === trigger.main.setupKey);
    for (const clause of mainSetup?.supportEffects?.clauses || []) {
      if (!["speed", "censusSpeed"].includes(clause.family) || !["In calc", "Provisional"].includes(clause.status)) continue;
      Object.assign(clause, { status: "No DPS effect", reason: `${trigger.name} is cast back to back (cycle ${Math.round(rate.cycleSeconds * 10000) / 10000} s = its cast), so every ${trigger.main.name} use is one it triggers: ${trigger.main.name}'s own speed moves no figure (was: ${clause.reason || clause.status})`, consumers: [] });
    }
  }
  // A Minion main skill (e.g. a Module's Overstrike): the player casts nothing on the dummy, so the schedule runs at the
  // Minion's basic-skill rate and starts at its first hit; the Minion's own hits arrive as scheduled events.
  const minionBasicRate = mainMinion ? mainMinion.skills.find((item) => item.role === "basic")?.steadyUsesPerSecond || 1 : 0;
  const mainUsesPerSecond = activeNames.has("Scorching Beam") ? beamCastRate.castsPerSecond : scheduleHit?.rate.usesPerSecond || mainDot?.applicationsPerSecond || skillDots.find((dot) => dot.modeled)?.applicationsPerSecond || minionBasicRate || 0;
  const otherAilments = Object.values(ailments).filter((ailment) => ailment.modeled);
  // Ill Omen (src/ill-omen.js; user 2026-10-13 "add Ill Omen to the main DPS stat"): with Ominous on the enemy, a best-case
  // combat condition adds True Damage = (DoT + Reaping) × the Elite-loop factor to every window and the recount. The
  // training dummy itself never triggers it; the condition is listed in the recount assumptions and can be switched off.
  const illOmen = resolveIllOmen({ modifierTexts, activeNames, dance: danceOfTheDeep, conditions, enabled: requestedConditions.illOmen !== false });
  conditions.illOmen = Boolean(illOmen?.main.applied);
  // Timed effects on the other sources (timedParts above): a DoT by its damage type, a skill hit by its per-type components, a
  // Minion's hit by its skill's type. Ice Cage: one stack per second from t = 0, one factor each (src/ice-cage-ramp.js).
  // The source key lets a timed part reach one skill's DoT only (`keys`: Thornfield: Sacrifice's stacks); parts without keys ignore it.
  const dotShare = (key) => ({ hit: false, types: ailments[key]?.damageType ? { [ailments[key].damageType]: 1 } : key === "ignite" ? { Fire: 1 } : {}, key });
  const minionEventShare = (minion) => { const types = new Map((minion.skills || []).map((item) => [item.name, item.type])); return (event) => ({ hit: true, types: types.get(event.skill) ? { [types.get(event.skill)]: 1 } : {}, ...(rotatingMix?.parts.some((part) => part.keys.includes(minion.key)) ? { key: minion.key } : {}) }); };
  const minionWindowDps = (minion, seconds) => {
    if (!timedParts.length) return seconds === 5 ? minion.combat.fiveSecondAverageDps : minion.combat.twentySecondAverageDps;
    const share = minionEventShare(minion);
    // Exact over the Minion's own events (the timed factor at each landing time).
    return (minion.events || []).filter((event) => event.time < seconds).reduce((total, event) => total + event.damage * sourceFactorAt(timedParts, share(event), event.time), 0) / seconds;
  };
  // Rosa – Unsullied Blade (hero trait audit B11; src/rosa-traits.js, provisional): Mercury Baptism re-deals its record share of the
  // non-Channeled Attack Elemental hit damage as True Damage while the Realm exists; each window reads its own hit figures.
  const rosaBaptism = (seconds) => lineConditionState.rosa?.mercury?.baptism ? mercuryBaptismSource(lineConditionState.rosa, modeledSkillHits.map((hit) => ({ dps: seconds === 5 ? hit.combat.fiveSecondAverageDps : seconds === 20 ? hit.combat.twentySecondAverageDps : hit.combat.dps,
    components: hit.components, setupTags: setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || [], kind: hit.profile?.useModel?.kind }))) : null;
  // Supports granted in turns: Mercury Baptism's record follows the hits of the turn that is on (the loop carries it as an averaged source).
  if (rotatingMix) { const baptism = rosaBaptism(0); if (baptism) timedParts.push(...turnParts(rotation, [{ key: baptism.key, values: rotatingMix.row(baptism.key, baptism.dps) }])); }
  // Approaching Nightfall (src/approaching-nightfall.js) is run on the damage paths: an Ignite-only beam build carrying it takes them too, so its
  // Ignite and Reaps answer the affix as every other DoT does.
  const nightfallLine = approachingNightfall(modifierTexts);
  const damagePaths = (() => {
    if (!otherAilments.length && !modeledSkillHits.length && !modeledMinions.length && !modeledTriggers.length && !((nightfallLine || rotatingSupportsRead) && canIgnite) && !(rotatingSupportsRead && activeNames.has("Scorching Beam"))) return null;
    const igniteDps = (seconds) => seconds === 5 ? recountFiveSeconds?.igniteDps || 0 : seconds === 20 ? recountOpening?.igniteDps || 0 : theoretical.combat.expectedActiveIgnite?.expectedDps || 0;
    const ailmentDps = (ailment, seconds) => seconds === 5 ? ailment.combat.fiveSecondAverageDps : seconds === 20 ? ailment.combat.twentySecondAverageDps : ailment.combat.steadyDps;
    // What a Reap settles: the held stacks (no expiry-tick remainder, SS14 client 2026-11-03; src/ailment-model.js reapBasisDps).
    const reapBasisDps = (ailment, seconds) => ailment.combat.reapBasisDps?.[seconds === 5 || seconds === 20 ? seconds : 0] ?? ailmentDps(ailment, seconds);
    const typedReapPercent = (ailment) => ailment.sources.typed.reapingDuration.reduce((sum, line) => sum + line.value, 0);
    // Pooled over every inflicting skill (ailment-model.js combat.successesPerSecond).
    // A held store (one rank) counts the applications that land only: a strictly weaker one raises no success event (SS14 client, research/
    // oq-r1-r2-rea-2026-11-04.md R1.2; bug B1, 2026-11-04). combat.landedPerSecond / expectedActiveIgnite.landedPerSecond.
    const heldIgniteLanded = theoretical.combat.expectedActiveIgnite?.landedPerSecond;
    const igniteSuccessesPerSecond = !canIgnite ? 0 : Number.isFinite(heldIgniteLanded) ? heldIgniteLanded : theoretical.totals.applicationChancePercent / 100 * igniteAttemptsPerSecond;
    const landedOf = (ailment) => Number.isFinite(ailment?.combat?.landedPerSecond) ? ailment.combat.landedPerSecond : ailment?.combat?.successesPerSecond || 0;
    // "Reaps … when inflicting an Ailment" (trigger 1000150, event tag Ailment 5100001; wiring audit W2 gap 2, 2026-11-03): an ailment's
    // success only. A skill's own DoT is not one: its buff records carry DoT 5100309 and skill 5100310 but not 5100001, which Ignite 130,
    // Trauma 160 and Wilt 150 carry (config_char_buff; the link from the record's tags to the event is inferred, open question
    // reap-inflict-skill-dot).
    const successfulApplicationsPerSecond = Math.max(...otherAilments.filter((ailment) => !ailment.skillDot).map(landedOf), igniteSuccessesPerSecond);
    // "Inflicting Ignite" Reaps count Ignite successes only (a Trauma or Wilt success is not an Ignite); a generic Ignite
    // (another skill's, ailment-model.js) is one of otherAilments.
    const successesByAilment = { ignite: Math.max(igniteSuccessesPerSecond, ailments.ignite?.modeled && !canIgnite ? landedOf(ailments.ignite) : 0), trauma: ailments.trauma?.modeled ? landedOf(ailments.trauma) : 0, wilt: ailments.wilt?.modeled ? landedOf(ailments.wilt) : 0 };
    // Parity with the Ignite path (research/damage-path-switch-2026-10-12.md §6 stage 1):
    // (A) the per-Blessing-stack Reaping Recovery Speed (Feline Steps) the Ignite ledger counts;
    // (B) a full-Affliction Reap settles Ignite with the max-Affliction resistance reduction in full (every other DoT of a resisted
    //     type too, user decision 2026-10-21: its window figure ÷ the window's resistance scale × the full-reduction scale);
    // (C) Reaps settle the Ignite path's steady active Ignite (its basis in every window; the window-average basis is a
    //     separate, undecided change, §6 stage 3).
    const extraRecoverySources = blessingRecoverySources(equipment, blessings).map((line) => ({ source: line.source, text: line.text, value: line.value }));
    // "+X% Ignite Reaping Duration" (6008 with the Ignite tag) on the damage paths' Reaps of the beam's Ignite (the recipe reading; the
    // text path had none there).
    const igniteTypedReapPercent = reapPlan ? recipeReapingModifiers(reapPlan, modifierTexts).typedDuration.ignite.reduce((sum, line) => sum + line.value, 0) : 0;
    const igniteReaping = theoretical.combat.reaping;
    // A Reap is True Damage: every DoT it settles drops the build's "damage applied to Life" lines (patch notes 2026-10-15;
    // src/true-damage.js). Each DoT ledger takes those lines from the Ignite ledger, so one scale serves them all.
    const reapTrueDamage = trueDamageSettleScale(theoretical.ledger || []);
    const steadyReapedIgnite =igniteReaping?.activeDotDps ? (igniteReaping.activeDotDps.min + igniteReaping.activeDotDps.max) / 2 : (theoretical.combat.expectedActiveIgnite?.expectedDps || 0);
    // (5) An application-triggered source the Ignite path times over the window (estimateApplicationReapingOpening) keeps
    // that timing on its Ignite share: factor = timed ÷ steady of the same Ignite-path source (matched by trigger and base
    // duration / recovery: the two parsers name a pact source differently, e.g. "Fire Swordsman" vs "Fire Swordsman: …").
    const applicationTiming = (seconds) => {
      const opening = seconds === 5 ? recountFiveSeconds : seconds === 20 ? recountOpening : null;
      const factors = new Map();
      for (const item of opening?.reapingBySource || []) if (item.timed && item.steadyDps > 0) factors.set(`${item.trigger}|${item.baseDurationSeconds}|${item.baseRecoverySeconds}`, item.dps / item.steadyDps);
      return factors.size ? (source, dot) => dot.key === "ignite" ? factors.get(`${source.trigger}|${source.baseDurationSeconds}|${source.baseRecoverySeconds}`) ?? 1 : 1 : null;
    };
    // Approaching Nightfall (revived memory affix, record 10140181; src/approaching-nightfall.js; 2026-11-12, 20 T Mind Control audit G5): every Reap
    // of yours settles its percent of what the DoTs still hold, then removes every DoT until its next application. A window's DoTs, Reaps and the
    // settlement are the steady cycle's (the tick engine runs the windows and the recount).
    const nightfall = nightfallLine;
    // Each DoT on the cycle: its applications and, per second, what one held application (a shared timer) or one stack (independent) deals. After a
    // removal a shared-timer ailment holds one fresh application, not the steady strongest one (×averageApplication over the steady held base); a
    // skill's DoT and the beam's Ignite keep their steady held figure.
    const nightfallDot = (dot) => {
      const steadyHeld = dot.reapDps ?? dot.dps;
      if (dot.key === "ignite" && canIgnite) return { applicationsPerSecond: igniteAttemptsPerSecond, chance: Math.min(100, theoretical.totals.applicationChancePercent ?? 100) / 100, notActiveChance: Math.min(100, theoretical.totals.notIgnitedApplicationChancePercent ?? theoretical.totals.applicationChancePercent ?? 100) / 100, durationSeconds: theoretical.totals.igniteDurationSeconds ?? 4, unitDps: steadyHeld };
      const ailment = ailments[dot.key];
      if (!ailment) return null;
      const timing = { applicationsPerSecond: ailment.applicationsPerSecond || 0, chance: ailment.skillDot ? 1 : Math.min(100, ailment.chancePercent ?? 100) / 100, durationSeconds: ailment.durationSeconds || 0 };
      // A linked skill DoT comes back the next frame (Mind Control), a persistent buff area's at the area's next check (src/area-dot-layers.js; F1 of
      // research/build-frost-terra-ss20-audit-2026-12-19.md, user decision 2026-12-19).
      // Stab In The Back's cycle (stabBlurRecordDot): each re-added layer's record reads Blur at its own check.
      if (ailment.skillDot) return { ...timing, unitDps: steadyHeld, skillDot: true, ...(ailment.profile?.linked ? { relink: true } : ailment.areaReadd ? { areaReadd: { checks: ailment.areaReadd.checks, lifeFrames: ailment.areaReadd.lifeFrames } } : {}), ...(Number.isFinite(ailment.firstApplicationSeconds) ? { firstApplicationSeconds: ailment.firstApplicationSeconds } : {}), ...(ailment.stabBlurRecords?.varies ? { blurRecords: { values: ailment.stabBlurRecords.values, base: ailment.stabBlurRecords.base } } : {}) };
      const steadyBase = ailment.combat?.reapBasisDps?.[0] ?? ailment.combat?.steadyDps ?? 0, factor = ailment.combat?.factor ?? 0, average = ailment.combat?.averageApplication ?? 0;
      const limit = Math.max(1, Number(ailment.stackLimit) || 1), perApplication = Math.max(1, Number(ailment.stacksPerApplication) || 1);
      const independent = ailment.combat?.stacking === "independent";
      const one = average * factor * (independent ? 1 : Math.min(limit, perApplication));
      const unitDps = steadyBase > 0 && one > 0 ? steadyHeld * Math.min(1, one / steadyBase) : steadyHeld;
      return independent ? { ...timing, unitDps: steadyBase > 0 && one > 0 ? steadyHeld * one / steadyBase : steadyHeld / limit, independent: true, limit, stacksPerApplication: perApplication } : { ...timing, unitDps };
    };
    const withNightfall = (dots, reaping) => {
      // Nothing to answer without a Reap of yours, nothing to remove without a DoT.
      if (!reaping.sources.some((source) => !source.follower && source.reapsPerSecond > 0) || !dots.some((dot) => dot.dps > 0)) return { dots, reaping };
      const cycleDots = dots.filter((dot) => dot.dps > 0).map((dot) => ({ key: dot.key, reapDps: dot.reapDps ?? dot.dps, ...nightfallDot(dot) }));
      const cycle = nightfallSteadyCycle({ dots: cycleDots, sources: reaping.sources, percent: nightfall.percent, afflictionPerSecond: afflictionPerSecondTotal });
      // A DoT keeps its steady figure × what the cycle deals with the Reaps over what it deals without any, so the cycle's own DoT timing (one
      // timer or its stacks, whole frames) moves nothing on its own.
      const unreaped = nightfallSteadyCycle({ dots: cycleDots, sources: [], percent: 0, afflictionPerSecond: afflictionPerSecondTotal });
      const dealtRatio = (key) => unreaped.dots[key]?.dps > 0 ? cycle.dots[key].dps / unreaped.dots[key].dps : 1;
      const sources = reaping.sources.map((source, index) => ({ ...source, reapsPerSecond: cycle.sources[index].reapsPerSecond, reapingDps: cycle.sources[index].reapingDps, withoutNightfall: { reapsPerSecond: source.reapsPerSecond, reapingDps: source.reapingDps } }));
      const settle = { source: nightfall.source, text: nightfall.text, percent: nightfall.percent, dps: cycle.settleDps, removalsPerSecond: cycle.removalsPerSecond };
      return {
        dots: dots.map((dot) => cycle.dots[dot.key] ? { ...dot, dps: dot.dps * dealtRatio(dot.key), withoutNightfall: { dps: dot.dps }, heldShare: cycle.dots[dot.key].heldShare } : dot),
        reaping: { ...reaping, sources, nightfall: settle, reapingDps: sources.reduce((sum, source) => sum + source.reapingDps, 0) + settle.dps }
      };
    };
    const window = (seconds) => {
      // The channel ramp scales the beam and every DoT; a timed DoT layer (Windwalk) scales DoTs and their Reaps only,
      // never beam or skill hits. The recount window figures (beam, Ignite) already carry the channel ramp.
      const channelRamp = coldStartRamp(seconds);
      const dotRamp = channelRamp * timedDotWindowFactor(seconds);
      // Timed effects: the window's time average of each source's factor (1 when sustained or without one).
      const timedDot = (key) => timedWindowFactor(timedParts, dotShare(key), seconds);
      const igniteReapDps = steadyReapedIgnite * dotRamp * timedWindowFactor(timedParts, igniteShareKeyed, seconds);
      const baseDots = [...otherAilments.map((ailment) => ({ key: ailment.key, name: ailment.name, dps: ailmentDps(ailment, seconds) * dotRamp * timedDot(ailment.key), reapDps: reapBasisDps(ailment, seconds) * dotRamp * timedDot(ailment.key), fullAfflictionDps: reapBasisDps(ailment, seconds) * dotRamp * timedDot(ailment.key) * ailment.fullAfflictionScale * (ailment.fullAfflictionResistanceScale ?? 1) / (ailment.maxAfflictionWindowScale?.[seconds] || 1), typedDurationPercent: typedReapPercent(ailment) })),
        ...(canIgnite ? [{ key: "ignite", name: "Ignite", dps: igniteDps(seconds) * timedDotWindowFactor(seconds), reapDps: igniteReapDps, fullAfflictionDps: igniteReapDps * (theoretical.combat.fullAfflictionScale || 1) * (theoretical.combat.fullAfflictionResistanceScale || 1), typedDurationPercent: igniteTypedReapPercent }] : [])]
        .map((dot) => ({ ...dot, skillDot: Boolean(ailments[dot.key]?.skillDot), trueDamageScale: reapTrueDamage.scale }));
      // Scorching Pulse's stacks build from 0 on the clean start (src/follower-model.js scorchingPulseStacks): the 5 s / 20 s windows
      // read the window averages for your Reaping Duration line and the follower's own Reap; the sustained figure the steady count.
      const reapWindow = seconds === 5 || seconds === 20;
      const windowModifierTexts = reapWindow && modifierTexts.some((line) => line.followerReapWindow) ? modifierTexts.map((line) => line.followerReapWindow ? { ...line, text: `+${Math.round(line.followerReapWindow.percent[seconds] * 10000) / 10000}% Reaping Duration` } : line) : modifierTexts;
      const windowReaps = reapWindow ? builtInReaps.map((reap) => Number.isFinite(reap.ownDurationWindows?.[seconds]) ? { ...reap, ownDurationPercent: reap.ownDurationWindows[seconds] } : reap) : builtInReaps;
      // The Reaps' Reaping Duration / Recovery Speed lines and their line-granted sources come from the recipes (src/recipe-dot-layers.js;
      // TLI_REAP_PATH=text: a modeled Trauma's recipe lines only, as before).
      const recipeReaping = reapPlan ? recipeReapingModifiers(reapPlan, windowModifierTexts, extraRecoverySources) : traumaPlan && ailments.trauma?.modeled ? traumaReapingModifiers(traumaPlan, windowModifierTexts, extraRecoverySources) : null;
      // A removing full-Affliction Reap that fires on the first frame the rating reads 100 settles the DoT pass of the frame before (src/tick-frames.js
      // fullAfflictionReapRead; research/reap-settle-short-gap-2026-12-20.md): each DoT's Affliction damage per point and its max-Affliction
      // resistance at none ÷ at full. The derived rating only (manual mode keeps the settle at 100).
      const fullAfflictionSettle = state.combat.conditionMode === "manual" ? null : Object.fromEntries(baseDots.map((dot) => {
        if (dot.key === "ignite") return [dot.key, { perPoint: (theoretical.combat.fullAfflictionScale || 1) > 1 ? theoretical.combat.afflictionPerPoint || 0 : 0, noneOverFull: Number.isFinite(theoretical.combat.fullAfflictionNoneResistanceScale) && theoretical.combat.fullAfflictionResistanceScale > 0 ? theoretical.combat.fullAfflictionNoneResistanceScale / (theoretical.combat.fullAfflictionResistanceScale || 1) : 1 }];
        const ailment = ailments[dot.key], recount = ailment?.maxAfflictionResistance?.recount;
        return [dot.key, { perPoint: (ailment?.fullAfflictionScale ?? 1) > 1 ? ailment.afflictionPerPoint || 0 : 0, noneOverFull: recount?.ratioAtFull > 0 ? recount.ratioAtNone / recount.ratioAtFull : 1 }];
      }));
      const reapingArgs = { modifierTexts: windowModifierTexts, dots: baseDots, extraSources: windowReaps, extraRecoverySources, successfulApplicationsPerSecond, successesByAilment, afflictionPerSecond: afflictionPerSecondTotal, damagingAilmentTypes: baseDots.filter((dot) => dot.dps > 0 && !dot.skillDot).length, sourceDotScale: canIgnite ? applicationTiming(seconds) : null, modifiers: recipeReaping, fullAfflictionSettle };
      let baseReaping = calculateMultiSourceReaping(reapingArgs);
      // A skill a line casts on your Reaps (src/reap-triggered-casts.js; 9 T Serpent Beam audit G1, record 96616504): your other Reaps a second (the
      // follower's are its own) through each line's chance and gate give its casts, and each cast's Reap joins the sources (the others do not move:
      // every source keeps its own timer).
      if (reapCastLines.length) {
        const ownReaps = ownReapsPerSecond(baseReaping.sources);
        baseReaping = calculateMultiSourceReaping({ ...reapingArgs, extraSources: [...windowReaps, ...reapCastLines.map((entry) => reapCastSource(entry, ownReaps))] });
      }
      // Approaching Nightfall (src/approaching-nightfall.js): each Reap of yours settles a share of the remaining DoT and removes every DoT until its
      // next application; the window's DoTs and Reaps are the steady cycle's.
      const { dots, reaping } = nightfall ? withNightfall(baseDots, baseReaping) : { dots: baseDots, reaping: baseReaping };
      // Sustained: the beam as delivered (src/scorching-beam-delivery.js sustainedBeamDps), as the windows and the recount deal it.
      const beamDps = seconds === 5 ? recountFiveSeconds?.beamDps || 0 : seconds === 20 ? recountOpening?.beamDps || 0 : sustainedBeamDps(beamDelivery, nativeHitCycle) * channelRamp;
      // Generic spell hits (src/skill-hit-model.js): no channel ramp; a cooldown-bound skill's window counts whole uses.
      const hits = [
        ...modeledSkillHits.map((hit) => ({ key: hit.key, name: `${hit.name} hits`, skillHit: true, dps: (seconds === 5 ? hit.combat.fiveSecondAverageDps : seconds === 20 ? hit.combat.twentySecondAverageDps : hit.combat.dps) * timedWindowFactor(timedParts, hitTypeShares(hit), seconds) })),
        // Minions (src/minion-damage-model.js): their cycle's hits from the summon cast on; windows follow the scheduled events.
        ...modeledMinions.map((minion) => ({ key: minion.key, name: `${minion.name} (Minion)`, minion: true, dps: seconds === 5 || seconds === 20 ? minionWindowDps(minion, seconds) : minion.combat.dps })),
        // Main Skill triggers (src/vendetta-model.js): the net gain of the triggered uses over the attacks their casts replace.
        ...modeledTriggers.map((trigger) => ({ key: trigger.key, name: `${trigger.name} (triggers ${trigger.main.name}; net)`, trigger: true, dps: (seconds === 5 ? trigger.combat.fiveSecondAverageDps : seconds === 20 ? trigger.combat.twentySecondAverageDps : trigger.combat.dps) * (seconds ? rotatingRowFactor(trigger.key, trigger.combat.dps, seconds) : 1) })),
        // The follower's own damage (src/follower-model.js followerDamageSources): from its first cast on.
        ...followerDamage.map((source) => ({ key: source.key, name: source.name, follower: true, dps: followerWindowDps(source, seconds) })),
        // Mercury Baptism (Rosa – Unsullied Blade, hero trait audit B11): True Damage from the recorded hits.
        ...(() => { const baptism = rosaBaptism(seconds); return baptism ? [{ key: baptism.key, name: baptism.name, trueDamage: true, dps: baptism.dps * (seconds ? rotatingRowFactor(baptism.key, rosaBaptism(0)?.dps, seconds) : 1) }] : []; })()
      ];
      // Ill Omen True Damage from the damage that builds stacks (DoT and Reaping; hits do not).
      const stackBuildingDps = dots.reduce((sum, dot) => sum + dot.dps, 0) + reaping.reapingDps;
      const illOmenWindowDps = illOmenDps(illOmen, stackBuildingDps);
      // Spacetime Turbulence (Youga – Spacetime Elapse, hero trait audit B4, Q-H6; src/youga-spacetime.js): each move re-deals the
      // recorded share of the DoT and Reaping damage; a window releases the moves inside it (the recount times them exactly).
      const turbulenceFactor = spacetime?.turbulence ? spacetime.spacetime.windowFactor(seconds) : 0;
      const turbulence = turbulenceFactor > 0 ? { dps: stackBuildingDps * turbulenceFactor, basisDps: stackBuildingDps, factor: turbulenceFactor, intervalSeconds: spacetime.intervalSeconds, sustainedShare: spacetime.sustainedShare } : null;
      const totalDps = beamDps + hits.reduce((sum, hit) => sum + hit.dps, 0) + dots.reduce((sum, dot) => sum + dot.dps, 0) + reaping.reapingDps + illOmenWindowDps + (turbulence?.dps || 0);
      return { seconds, beamDps, hits, dots, reaping, illOmen: illOmen ? { dps: illOmenWindowDps, basisDps: stackBuildingDps, factor: illOmen.main.factor } : null, turbulence, totalDps, totalDamage: seconds ? totalDps * seconds : null };
    };
    return { sustained: window(0), fiveSeconds: window(5), twentySeconds: window(20), channel: mechanics.channel };
  })();
  // The standing-still break's sustained mix (standStillMix above): each source's still figure × its factor 1 − f + f × broken ÷ still. The Reaps
  // that settle a broken DoT keep the still DoT (not mixed).
  if (damagePaths?.sustained && standStillMix?.sources?.length) {
    const sustained = damagePaths.sustained;
    const byKey = new Map(standStillMix.sources.map((source) => [source.key, source]));
    let delta = 0;
    const mix = (row) => { const source = byKey.get(row.key); if (!source || source.factor === 1) return row; const dps = row.dps * source.factor; delta += dps - row.dps; return { ...row, dps, standStill: { stillDps: row.dps, factor: source.factor, ratioPress: source.ratioPress, ratioAfter: source.ratioAfter, pressShare: source.pressShare, afterShare: source.afterShare } }; };
    damagePaths.sustained = { ...sustained, hits: sustained.hits.map(mix), dots: sustained.dots.map(mix) };
    damagePaths.sustained.totalDps = sustained.totalDps + delta;
  }
  // Supports granted in turns: the sustained window is the mean of the turns' own (src/rotating-supports.js).
  const firstTurnSustained = damagePaths?.sustained?.totalDps ?? null;
  if (damagePaths?.sustained && rotatingMix) damagePaths.sustained = meanSustained([damagePaths.sustained, ...rotatingMix.passes.map((pass) => pass.damagePaths?.sustained || {})], rotation);
  // Reaping Agony's badges (src/follower-model.js): In calc where its Reap settles a DoT of yours on the sustained figure.
  settleReapingAgonyBadges(lineEffects.follower, damagePaths?.sustained?.reaping || null);
  // Skills a line casts on your Reaps (src/reap-triggered-casts.js): each line's casts and badge on the sustained figure (left out with none).
  const reapTriggeredCasts = reapCastLines.length ? reapCastReport(reapCastLines, damagePaths?.sustained?.reaping || null) : null;
  // Hasty Howl's badge (src/follower-model.js): In calc where one of your Warcries reads it.
  settleHastyHowlBadge(lineEffects.follower, empowerEffects?.entries || []);
  // Ignite-only builds (no damagePaths): the same Ill Omen definition, factor × (DoT + Reaping), on the Ignite path's 5 s / 20 s
  // windows, with Ignite as the DoT and the Ignite Reaps as the Reaping (src/ill-omen.js). The recount already adds it.
  const igniteIllOmen = !damagePaths && illOmen?.main.factor > 0 ? (() => {
    const window = (opening) => {
      if (!opening) return null;
      const basisDps = (opening.igniteDps || 0) + (opening.reapingDps || 0);
      return { seconds: opening.seconds, basisDps, igniteDps: opening.igniteDps || 0, reapingDps: opening.reapingDps || 0, dps: illOmenDps(illOmen, basisDps) };
    };
    return { factor: illOmen.main.factor, fiveSeconds: window(recountFiveSeconds), twentySeconds: window(recountOpening) };
  })() : null;
  // Dummy recount timeline, shadow mode (research/dummy-recount-spec-2026-10-09.md, phase 1): computed
  // beside today's figures from the same resolved conditions and read by none of them yet. The
  // exclusive-condition comparison passes skip it. The channel is passed on every path; the recount
  // ramps it only when own buffs are not pre-built (as the 5 s / 20 s windows do).
  const computeDummyRecount = () => guarded("Dummy recount timeline", () => {
    const inputs = collectDummyRecountInputs({
      delivery: beamDelivery, nativeCycle: nativeHitCycle,
      // Other skills' Ignite successes fold into the beam's per-use chance (success-equivalent, ailment-applications.js).
      ignite: canIgnite ? pooledIgnite(theoretical.combat.expectedActiveIgnite) : null, igniteReaping: theoretical.combat.reaping,
      igniteFullAfflictionScale: theoretical.combat.fullAfflictionScale, igniteAfflictionRating: conditions.affliction ? damageCombat.afflictionAverage : 0, igniteAfflictionPerPoint: theoretical.combat.afflictionPerPoint,
      // Hit ailments need a hitting main skill (applications > 0); skill DoTs carry their own rate, and one that lands with its skill's hits
      // starts at that skill's first use.
      ailments: damagePaths ? otherAilments.filter((ailment) => ailment.applicationsPerSecond > 0).map((ailment) => { const hit = ailment.skillDot ? modeledSkillHits.find((item) => item.setupKey === ailment.setupKey && Math.abs(item.rate.usesPerSecond / ailment.applicationsPerSecond - 1) < 1e-9) : null; return hit ? { ...ailment, firstUseSeconds: hit.rate.firstUseSeconds } : ailment; }) : [], multiReaping: damagePaths ? damagePaths.twentySeconds.reaping : null, channel: mechanics.channel,
      castsPerSecond: mainUsesPerSecond, afflictionPerSecond: afflictionDrains ? afflictionRecountSums.continuousPerSecond : afflictionPerSecondTotal, ...(afflictionDrains && afflictionLumps.length ? { afflictionLumps } : {}), ...(followerAffliction.perSecond > 0 ? { afflictionLate: [{ perSecond: followerAffliction.perSecond, fromSeconds: followerAffliction.firstSeconds, source: "follower Catalyst" }] } : {}),
      // Magmaskull's first infliction (src/initial-affliction.js): the engine and the continuous recount start the rating at it.
      initialAffliction: initialAffliction?.status === "In calc" ? initialAffliction : null,
      // The follower's Affliction clears (Pain Amplification): the engine and the continuous recount take them off the rating.
      afflictionClears: followerAfflictionClears,
      // Generic spell hits: constant expected damage per use at the skill's own rate (src/skill-hit-model.js).
      skillHits: [
        ...modeledSkillHits.map((hit) => ({ key: hit.key, label: `${hit.name} hits`, perUse: hit.combat.perUse, rate: hit.rate.usesPerSecond, firstUseSeconds: hit.rate.firstUseSeconds, provisional: hit.rate.hitsPerUseBasis === "provisional" ? hit.rate.hitsPerUseNote : null })),
        // Main Skill triggers: one net lump per cycle at the end of its sequence (provisional shape; src/vendetta-model.js).
        ...modeledTriggers.map((trigger) => ({ key: trigger.key, label: `${trigger.name} (triggers ${trigger.main.name}; net)`, perUse: trigger.combat.netPerCycle, rate: 1 / trigger.combat.cycleSeconds, firstUseSeconds: trigger.rate.lastTriggerSeconds, provisional: `net gain of ${trigger.rate.repeats} triggered ${trigger.main.name} use${trigger.rate.repeats > 1 ? "s" : ""} over the attacks the cast replaces, placed at the end of each ${Math.round(trigger.combat.cycleSeconds * 100) / 100} s cycle` })),
        // The follower's own damage (src/follower-model.js): a steady source from its first cast on.
        ...followerDamage.map((source) => ({ key: source.key, label: source.name, perUse: source.perUse, rate: source.usesPerSecond, firstUseSeconds: source.firstUseSeconds, provisional: source.text })),
        // Mercury Baptism (Rosa – Unsullied Blade, hero trait audit B11): its average rate (Realm share ÷ 0.5 s) and record per Baptism.
        ...(() => { const baptism = rosaBaptism(0); return baptism ? [{ key: baptism.key, label: baptism.name, perUse: baptism.perUse, rate: baptism.usesPerSecond, firstUseSeconds: baptism.usesPerSecond > 0 ? 1 / baptism.usesPerSecond : null, provisional: baptism.text }] : []; })()
      ],
      // Minions (src/minion-damage-model.js): explicit hit events of the Minion cycle (specials on cooldown, basic filler).
      scheduledHits: modeledMinions.map((minion) => { const share = minionEventShare(minion); return { key: minion.key, label: `${minion.name} (Minion)`, events: timedParts.length ? minion.events.map((event) => ({ ...event, timedShare: share(event) })) : minion.events, steadyDps: minion.combat.dps }; }),
      // Timed effects (src/timed-effects.js): each part's clock, and the share of each DoT (and the Reaps settling it), skill
      // hit, the beam and its Ignite.
      timedEffects: recountTimedEffects(timedParts, Object.fromEntries([...otherAilments.map((ailment) => [ailment.key, dotShare(ailment.key)]), ...modeledSkillHits.map((hit) => [hit.key, hitTypeShares(hit)]), ["beam", beamShare], ["ignite", igniteShare]])),
      // A hit skill drives the use schedule: its opening cast completes after its use time (Flame Jet run 2026-10-11).
      // A triggered Main Skill DoT ready at engagement (dotFirstApplication above: Activation Medium: Terra with pre-built Terra
      // Charge, Wind Rhythm) starts its schedule at that first application (user decision 2026-10-22).
      firstUseSeconds: !activeNames.has("Scorching Beam") && scheduleHit && mainUsesPerSecond === scheduleHit.rate.usesPerSecond ? scheduleHit.rate.firstUseSeconds : !activeNames.has("Scorching Beam") && !scheduleHit && mainDot && mainUsesPerSecond === mainDot.applicationsPerSecond && Number.isFinite(mainDot.firstApplicationSeconds) ? mainDot.firstApplicationSeconds : !activeNames.has("Scorching Beam") && !scheduleHit && mainMinion && mainUsesPerSecond === minionBasicRate ? mainMinion.cycle.firstHitSeconds : null,
      critChancePercent: beamCritical.criticalChancePercent, timedDotLayers,
      // Automatic mode: the clean dummy's Affliction builds from 0 (and drops on removing Reaps) over the timeline.
      // The tick engine (src/tick-recount.js, chunk 15) runs the Reaps on whole 1/30 s frames on the final pass; this timeline is continuous.
      options: { afflictionModel: afflictionRating ? "simulated" : "configured" }
    });
    if (!inputs) return null;
    if (illOmen?.main.factor > 0) inputs.illOmen = { factor: illOmen.main.factor, label: "Ill Omen" };
    // Approaching Nightfall (src/approaching-nightfall.js): the tick engine settles and removes the DoTs on each Reap of yours (src/tick-engine.js
    // nightfallOnReap). The continuous recount (src/dummy-recount.js) does not read it.
    if (damagePaths?.sustained?.reaping?.nightfall && nightfallLine) inputs.nightfall = { percent: nightfallLine.percent, label: "Approaching Nightfall", source: nightfallLine.source };
    if (spacetime?.turbulence && damagePaths) {
      inputs.turbulence = { label: "Spacetime Turbulence", intervalSeconds: spacetime.intervalSeconds, recordPercent: spacetime.recordPercent, bonusPercent: spacetime.bonusPercent, speedUpPercent: spacetime.speedUp?.perSecondPercent || 0, speedUpMaxStacks: spacetime.speedUp?.maxStacks || 0, turbulenceSeconds: spacetime.turbulenceSeconds };
      inputs.assumptions.push({ id: "spacetimeTurbulence", value: Math.round(spacetime.sustainedShare * 10000) / 10000, text: `Spacetime Turbulence (Youga – Spacetime Elapse; Q-H6, provisional): Twisted Spacetime is recast every ${spacetime.intervalSeconds} s while DoT ticks and never ends; each move re-deals ${Math.round(spacetime.sustainedShare * 10000) / 100}% (steady) of the DoT and Reaping damage dealt since the last move to the dummy, the only enemy within, at once.` });
    }
    if (afflictionRating && conditions.affliction) inputs.assumptions.push({ id: "afflictionRating", value: Math.round(afflictionRating.rating * 1000) / 1000, text: `Dummy Affliction (automatic): ${afflictionRating.text} Windows build it from 0 on a clean dummy.` });
    for (const item of pact.levelAssumptions || []) inputs.assumptions.push({ id: `pactLevel:${item.spirit}`, value: item.level, text: item.text });
    // Provisional line readings of talent batch chunk 1 (Q13): per-level lines and "additional damage for Weapons".
    inputs.assumptions.push(...provisionalLineReadings);
    for (const choice of grantedAuraChoices) inputs.assumptions.push({ id: `grantedAura:${choice.name}`, value: choice.kept, text: choice.text });
    if (auraAllies.derived && safetyInNumbersActive) inputs.assumptions.push({ id: "safetyInNumbersAllies", value: auraAllies.count, text: `Precise: Safety in Numbers counts your Minions as allies affected by the Aura: ${auraAllies.minionsOut} Minion${auraAllies.minionsOut === 1 ? "" : "s"} out, all inside the Aura (best case), ${auraAllies.count} counted (up to 7; user decision 2026-11-12). The Config allies value is not used while Minions are out.` });
    if (modeledSkillHits.some((hit) => hit.rate?.speedType === "attack-speed")) for (const line of weaponAttack.additional.filter((item) => item.provisional)) inputs.assumptions.push({ id: `weaponsDamage:${line.source}`, value: line.value, text: `${line.source}: "${line.text}" applied to every Weapon Attack Damage hit (provisional, talent batch Q13).` });
    for (const minion of modeledMinions) inputs.assumptions.push(...minion.assumptions);
    if (inputs.hits && nativeHitCycle?.beams > 1) inputs.assumptions.push({ id: "beams", value: nativeHitCycle.beams, text: `${nativeHitCycle.beams} Beams hit the dummy, beam ticks and explosions alike: the first at 100%, each further one keeping 30% (×${Math.round(nativeHitCycle.shotgunFactor * 1000) / 1000}; skill text "beams and explosions can hit the same enemy", "Shotgun Effect falloff coefficient 70%", the share lost by the client's repeat multiplier, user decision 2026-11-05).` });
    if (fullLife.active && fullLife.lines.length) inputs.assumptions.push({ id: "fullLife", value: true, text: `Full Life assumed on the dummy (it does not attack; Energy Shield absorbs stray damage): ${fullLife.lines.map((line) => `${line.source}: ${line.text}`).join("; ")}` });
    else if (fullLife.sealedOut && fullLife.lines.length) inputs.assumptions.push({ id: "fullLife", value: false, text: `Not at Full Life: Sealed Life leaves ${Math.round(fullLife.lifeRemainingPercent * 100) / 100}% of Max Life unsealed, under the 95% Full Life needs (user-confirmed 2026-10-12), so these lines are off: ${fullLife.lines.map((line) => `${line.source}: ${line.text}`).join("; ")}` });
    // `inputs` is read only, for src/tick-ledger.js: the tick engine compiles its ailments from the values resolved here. No figure reads it.
    // Only this pass's metadata (planner performance 2026-12-15, option 2): every computeDummyRecount result is the final pass's, whose
    // timeline, windows and 20 s recount src/tick-recount.js driveWithTickEngine replaces with the engine's; it keeps the labels, Ill Omen's
    // and Turbulence's metadata, the options, the assumptions and `steady`, read from the inputs. The continuous recount itself is computed
    // only when read (steadyWindows.dummyRecount, steadyRecount) or when the engine fails (withFullDummyRecount).
    return { ...calculateDummyRecount(inputs, { metadataOnly: true }), inputs };
  });
  const dummyRecount = skipVariation ? null : computeDummyRecount();
  const warnings = [...(standStillMix?.error ? [standStillMix.error] : []), ...aura.entries.flatMap(entry => entry.unsupportedSupportEffects.map(line => `${entry.name} / ${line.source}: ${line.text} — not modeled.`)), ...talent.warnings, ...slate.warnings, ...heroMemories.unsupported.filter(line => /^Revived mechanic:/.test(line.text)).map(line => `${line.source}: ${line.text} — not modeled.`)];
  if (main.effectiveLevel < 1 || Object.keys(state.skills.skillLevels).map((key) => state.skills.customSetups.find((setup) => setup.instanceId === key)?.name || key).some((name) => name !== "Scorching Beam" && !auraScalingSs13[name]) || Object.keys(state.skills.supportLevels).some((key) => !modeledSupportNames.some((name) => key === `Scorching Beam:${name}`))) warnings.push("Some level changes are saved but lack full damage progression data. Scorching Beam levels 1–40, the documented supports, and all Aura-tag skill levels are modeled.");
  if (Object.values(state.skills.customSupports).some((entries) => entries.length)) warnings.push("Custom support effects are audit text; only their Energy allocation is modeled.");
  // Bing – Blast Nova's Firepower Coverage (Q-H15, provisional): the penalty applies to a Main Skill the bombs cannot replace.
  // Rehan – Tunnel Vision (Q-H15, provisional): the penalty applies to every skill but Burst; a build whose Burst deals nothing reads
  // only the penalty.
  const rehanWarning = lineConditionState.rehan;
  if (rehanWarning?.tunnel?.on && !rehanWarning.burstHit?.modeled) warnings.push(`Tunnel Vision (Rehan – Anger): "-${rehanWarning.tunnel.percent}% additional damage for non-Burst skills" is applied (Q-H15, provisional), and Burst, the damage source it favours, deals no damage here (${rehanWarning.burstHit?.inactiveReason || "no Attack Skill hits the dummy while Berserk, or no weapon damage"}), so this build's dummy figures leave out its main damage source. Switch it off under the best-case assumptions to compare.`);
  if (firepowerCoverage?.applied) warnings.push(`Firepower Coverage (Bing – Blast Nova): "Cannot use Main Skills" is applied (Q-H15, provisional), so ${firepowerCoverage.mainName || "the Main Skill"} deals no damage of its own, and the bombs that replace it need a Non-channeling, Non-Sentry Main Attack Projectile Skill (hero trait audit B12), so this build's dummy figures leave out its main damage source. Switch it off under the best-case assumptions to compare.`);
  if (state.skills.customSetups.some((setup) => (setup.role !== "aura" || !auraScalingSs13[setup.name]) && !damageSources.some((source) => source.name === setup.name && source.status === "modeled"))) warnings.push("Some catalog skill setups are saved and allocated Energy, but their damage formulas are not modeled yet.");
  for (const source of damageSources.filter((item) => item.status === "not modeled")) warnings.push(`${source.name}: its own damage is not modeled (${source.reason}).`);
  for (const dot of skillDots) for (const note of dot.notes || []) warnings.push(note);
  for (const hit of skillHits) warnings.push(...(hit.warnings || []), ...(hit.notes || []));
  for (const trigger of triggerSkills) warnings.push(...(trigger.warnings || []), ...(trigger.notes || []));
  for (const minion of minions) warnings.push(...(minion.warnings || []), ...(minion.notes || []));
  // Alias setups of a Minion (its summon skill, a Spirit Magus's Empower skill) say which Minion they activate.
  for (const source of damageSources) if (source.status === "modeled" && source.profile?.alias && source.profile.note) warnings.push(source.profile.note);
  if (state.disabledEquipmentSlots.length || Object.keys(state.equipmentOverrides).length) warnings.push("Equipment estimate includes recognized modifiers and Energy changes; unique mechanics and level changes are not fully modeled.");
  warnings.push("Support estimates use the reference data's multiplicative additional-damage rule and SS13 tooltip effects. Isolated town-sheet states for Guard, Refracted Prism, and some Ignite effects remain unresolved; see the support validation report.");
  warnings.push(...theoretical.warnings);
  warnings.push(...shadowWarnings);
  const shadowWarningsEnd = warnings.length;
  warnings.push(...(pact.levelAssumptions || []).map((item) => item.text));
  if (pactLimits.excludedNodes.length || pactLimits.excludedKismets.length) warnings.push(`Pact page over the game's limits (Pact Points ${pactLimits.points.allocated}/${pactLimits.points.budget} at ${pactLimits.points.levelText}; Micro Fates ${pactLimits.micro.installed}/${pactLimits.micro.limit}; Medium Destinies ${pactLimits.medium.installed}/${pactLimits.medium.limit}): ${pactLimits.excludedNodes.length} node${pactLimits.excludedNodes.length === 1 ? "" : "s"} and ${pactLimits.excludedKismets.length} kismet${pactLimits.excludedKismets.length === 1 ? "" : "s"} not counted (outermost first).`);
  for (const item of beamAddedDamage.unmodeled) warnings.push(`${item.source}: ${item.text} — added Fire Damage is not included in the Scorching Beam estimate.`);
  const { channelRamp: _channelRamp, ...mechanicsSummary } = mechanics;
  // "You can only deal Cold Damage" (Extreme Coldness; src/damage-type-restriction.js): what the restriction removed, for the badge
  // and the working. Each engine applies its own −100% line; this only lists them.
  const typeRestriction = mechanics.typeRestriction || null;
  const damageTypeRestriction = typeRestriction ? {
    type: typeRestriction.type, label: typeRestriction.label, sources: typeRestriction.sources,
    removed: [
      ...(activeNames.has("Scorching Beam") && removesType(typeRestriction, "Fire") ? [{ kind: "beam", name: "Scorching Beam hits", type: "Fire" }] : []),
      ...(theoretical?.totals?.baseIgniteDamage?.max > 0 && (igniteAppliers || []).some((applier) => applier.chancePercent > 0) && removesType(typeRestriction, "Fire") ? [{ kind: "ailment", name: "Ignite", type: "Fire" }] : []),
      ...skillHits.filter((hit) => hit.typeRestriction?.removedTypes?.length && hit.rate?.usesPerSecond > 0).flatMap((hit) => hit.typeRestriction.removedTypes.map((type) => ({ kind: "hit", name: hit.name, type, keptTypes: hit.typeRestriction.keptTypes }))),
      ...skillDots.filter((dot) => dot.typeRestriction && dot.applicationsPerSecond > 0).map((dot) => ({ kind: "dot", name: dot.name, type: dot.damageType })),
      ...Object.values(ailments || {}).filter((ailment) => ailment?.typeRestriction && ailment.key !== "ignite" && ailment.base?.max > 0).map((ailment) => ({ kind: "ailment", name: ailment.name, type: ailment.damageType }))
    ]
  } : null;
  settleSummonSupportBadges(minions, setups, { minionAilments: minionAilmentTypes });
  settleSummonMediumBadges(setups, summonCasts, { minions, empowerEntries: empowerEffects.entries, blessings });
  const supportEffects = Object.fromEntries(setups.map((setup) => [setup.setupKey, setup.supportEffects]));
  // Core audit batch B4 (src/combat-states.js): the enemy-debuff cores' readings for the working and the recount assumptions.
  const enemyDebuffCores = enemyDebuffCoreSummary(lineEffects.combat?.enemyDebuffCores || {}, modifierTexts);
  // The skill DoTs a trigger casts (Wind Rhythm on a Terra, the Activation Medium triggers, Activation Medium: Terra, a support's triggered
  // Terra such as Ice Lances: Permafrost's): none is a use of yours.
  const triggeredDotKeys = () => new Set([...[...windRhythmTerra].filter(([, value]) => value).map(([key]) => key), ...[...dotTriggers].filter(([, value]) => value).map(([key]) => key), ...(activationMediumTerra.active && resolvedMain?.setupKey ? [resolvedMain.setupKey] : []), ...(skillDots || []).filter((dot) => dot.triggeredBy).map((dot) => dot.setupKey)]);
  // Every skill's uses of yours (trigger 1000074 with no tag: presses, Multistrike repeats, Spell Burst automatic casts, each Combo step, each
  // channel loop step): the modeled hits (a Focus skill's strikes are 1000060), the beam's casts, a DoT-only skill's applications unless a
  // trigger casts it (a channel's applications are its loop steps), and a pressed skill with no modeled hit (Thunder Spike under Extreme
  // Coldness) at its press interval (src/press-schedule.js). Triggered uses never raise it. Read by "Consumes X% of current Life on skill use"
  // (record 539780864; 2026-11-11 build audit G2) and the Spell Burst refill (record 32278; 15 T Chain Lightning audit G1).
  const playerSkillUses = (triggeredKeys, pressSkills) => {
    const skillUses = [];
    for (const hit of skillHits) {
      if (!hit.modeled || !hit.setupKey) continue;
      const tags = setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || [];
      if (tags.includes("Focus")) continue;
      const source = hit.rate?.usesBySource;
      const usesPerSecond = source ? (Number(source.manual) || 0) + (Number(source.multistrikeRepeat) || 0) + (Number(source.spellBurstAuto) || 0) : Number(hit.rate?.pressedUsesPerSecond ?? hit.rate?.playerUsesPerSecond) || 0;
      const steps = hit.rate?.useModel === "combo cycle" ? Math.max(1, (hit.profile?.cycle?.steps?.length || 1) - 1 + (Number(hit.combo?.finishersPerCycle) || 1)) : 1;
      skillUses.push({ setupKey: hit.setupKey, name: hit.name, usesPerSecond, stepsPerUse: steps, attack: tags.includes("Attack"), from: steps > 1 ? `player uses × ${steps} Combo steps` : "player uses" });
    }
    const usedKeys = new Set(skillUses.map((use) => use.setupKey));
    const beamUseSetup = activeNames.has("Scorching Beam") ? setups.find((setup) => setup.name === "Scorching Beam") : null;
    if (beamUseSetup && !usedKeys.has(beamUseSetup.setupKey) && beamCastRate.castsPerSecond > 0) { skillUses.push({ setupKey: beamUseSetup.setupKey, name: beamUseSetup.name, usesPerSecond: beamCastRate.castsPerSecond, stepsPerUse: 1, attack: false, from: "beam casts" }); usedKeys.add(beamUseSetup.setupKey); }
    for (const dot of skillDots || []) if (dot.modeled && dot.setupKey && !usedKeys.has(dot.setupKey) && !triggeredKeys.has(dot.setupKey) && dot.applicationsPerSecond > 0) { skillUses.push({ setupKey: dot.setupKey, name: dot.name, usesPerSecond: dot.applicationsPerSecond, stepsPerUse: 1, attack: false, from: "DoT applications" }); usedKeys.add(dot.setupKey); }
    for (const item of pressSkills || []) if (item.kind === "pressed" && item.intervalSeconds > 0 && !usedKeys.has(item.key)) { const tags = setups.find((setup) => setup.setupKey === item.key)?.tags || []; skillUses.push({ setupKey: item.key, name: item.name, usesPerSecond: 1 / item.intervalSeconds, stepsPerUse: 1, attack: tags.includes("Attack"), from: `pressed every ${Math.round(item.intervalSeconds * 10000) / 10000} s` }); usedKeys.add(item.key); }
    return skillUses;
  };
  // A hit's own uses: the Seething Spirit's casts folded into the Main Skill's stored hit (the second pass only, rehanFinal) are the Spirit's,
  // not yours, so a measurement reads the hit's uses before that fold (the first pass has none: there it is rate.usesPerSecond).
  const foldFreeUses = (hit) => hit?.rehanSpirit ? Number(hit.rehanSpirit.playerUsesPerSecond) || 0 : hit?.rate?.usesPerSecond || 0;
  // Rehan (hero trait audit B10): the uses per second the Rage cycle reads (Melee Attack casts and channel stacks, every skill use
  // and hitting use, Ranged and Attack uses with their crits, the Main Skill's uses), Burst's crit chance and the Attack Speed bonus
  // they were measured at (the Rage share of it is corrected per phase).
  // Measured on the hit pass's hits (the facts block below) and again on a second pass's final hits (settleConsumeUses).
  const measureRehanUses = () => {
    const beamCasts = activeNames.has("Scorching Beam") ? beamCastRate.castsPerSecond || 0 : 0;
    const rehan = { meleeCasts: 0, channelStacks: 0, skillUses: beamCasts, rangedUses: 0, attackUses: 0, attackCritUses: 0, hitUses: beamCasts, mainUses: 0, spiritMainUses: 0, attackSteps: 0, mainStepsPerUse: 1, mainIsAttack: false };
    for (const hit of skillHits.filter((item) => item.modeled && item.setupKey !== BURST_SETUP_KEY)) {
      const tags = new Set(setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || []);
      const uses = foldFreeUses(hit), kind = hit.profile?.useModel?.kind;
      // Your own uses (the triggered ones raise 1000069 and 1000060, never 1000070 or 1000074: SS14 client, research/use-events-rea-2026-11-04.md;
      // 3 T Berserking audit G9): the Melee Attack cast cost (434583584, 1000070), the Seething Spirit's refresh (826807424, 1000074) and the
      // Attack consume copies (200000005, 1000074) read them; the hit-driven rates keep every use.
      const own = uses - (hit.rate?.usesBySource?.triggered || 0);
      rehan.skillUses += uses; rehan.hitUses += uses;
      // Each Combo step is its own skill instance (its own Split): a Combo cycle is (steps − 1 + Finishers) Melee casts and Attack uses
      // (2026-11-08 build audit gaps 4 and 5).
      const steps = hit.rate?.useModel === "combo cycle" ? Math.max(1, (hit.profile?.cycle?.steps?.length || 1) - 1 + (Number(hit.combo?.finishersPerCycle) || 1)) : 1;
      if (tags.has("Melee") && tags.has("Attack")) {
        if (kind === "channel") rehan.channelStacks += uses;
        else { rehan.meleeCasts += own * steps; if (kind === "channel-release") rehan.channelStacks += uses * (hit.channel?.maxStacks || 0); }
      }
      if (tags.has("Attack") && !tags.has("Focus")) rehan.attackSteps += own * steps;
      if (hit.setupKey === resolvedMain?.setupKey) { rehan.mainStepsPerUse = steps; rehan.mainIsAttack = tags.has("Attack"); }
      if (tags.has("Ranged")) rehan.rangedUses += uses;
      if (tags.has("Attack")) { rehan.attackUses += uses; rehan.attackCritUses += uses * Math.max(0, Math.min(100, hit.crit?.chancePercent || 0)) / 100; }
      if (hit.setupKey === resolvedMain?.setupKey) { rehan.mainUses += own; rehan.spiritMainUses += own * pressShareUndone(hit); }
    }
    for (const dot of (skillDots || []).filter((item) => item.modeled && !skillHits.some((hit) => hit.modeled && hit.setupKey === item.setupKey))) rehan.skillUses += dot.applicationsPerSecond || 0;
    const burstHit = skillHits.find((hit) => hit.setupKey === BURST_SETUP_KEY);
    return { ...rehan, burstCritChance: burstHit ? Math.max(0, Math.min(100, burstHit.crit?.chancePercent || 0)) / 100 : 0, attackIncreasedPercent: weaponAttack.attackSpeed?.increasedPercent || 0,
      rageAttackSpeedPercent: (lineConditionState.rehan?.averageBodies || []).find((item) => item.key === "attackSpeedPerRage")?.value || 0 };
  };
  // Mana / Life consumed recently (census #4, src/resource-consumption.js): each setup's player-cast uses per second; triggered
  // DoT casts (Wind Rhythm, Activation Mediums, Activation Medium: Terra) pay no cost (provisional).
  // Measured on the hit pass's hits (the facts block below) and again on a second pass's final hits (settleConsumeUses); `pressSkills`
  // is the press rotation's skills (pressInputs.skills) the pass read.
  const measureResourceUses = (pressSkills) => {
    // A support's triggered skill DoT (Ice Lances: Permafrost's Frost Terra, src/permafrost-terra.js: node 2320, a triggered cast) is no use of yours.
    const triggeredKeys = triggeredDotKeys();
    // The Main Skill's every use (player and triggered; record 266457104's triggers 1000074 and 1000060), for the "Consumes X% of
    // current Mana when casting a Main Skill" copies (2026-11-05 build audit gap 1).
    const mainResourceHit = resolvedMain?.setupKey ? skillHits.find((hit) => hit.modeled && hit.setupKey === resolvedMain.setupKey) : null;
    const mainResourceDot = resolvedMain?.setupKey && !mainResourceHit ? (skillDots || []).find((dot) => dot.modeled && dot.setupKey === resolvedMain.setupKey) : null;
    const mainResourceUses = resolvedMain?.name === "Scorching Beam" ? beamCastRate.castsPerSecond || 0 : mainResourceHit ? foldFreeUses(mainResourceHit) : Number(mainResourceDot?.applicationsPerSecond) || 0;
    // The Attack skills' player uses (trigger 1000074: presses, Multistrike repeats) and their skill instances per use (a Combo cycle:
    // each step its own instance, steps − 1 + Finishers), for "Consumes X% of current Life when you use Attack Skills" (record 200000005).
    // A Focus skill's strikes come from its Focus Pts, not a use of yours: node 2320 casts them through TriggerSkill (1000060, never
    // 1000074; proven, research/attack-life-consume-2026-11-09.md §4).
    const attackUses = skillHits.filter((hit) => { const tags = setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || []; return hit.modeled && hit.setupKey && tags.includes("Attack") && !tags.includes("Focus"); }).map((hit) => {
      const source = hit.rate?.usesBySource;
      const usesPerSecond = source ? (Number(source.manual) || 0) + (Number(source.multistrikeRepeat) || 0) + (Number(source.spellBurstAuto) || 0) : Number(hit.rate?.pressedUsesPerSecond ?? hit.rate?.playerUsesPerSecond) || 0;
      const steps = hit.rate?.useModel === "combo cycle" ? Math.max(1, (hit.profile?.cycle?.steps?.length || 1) - 1 + (Number(hit.combo?.finishersPerCycle) || 1)) : 1;
      return { setupKey: hit.setupKey, name: hit.name, usesPerSecond, stepsPerUse: steps, from: steps > 1 ? `player uses × ${steps} Combo steps` : "player uses" };
    });
    // Every skill's player uses (trigger 1000074) for "Consumes X% of current Life on skill use" (record 539780864; playerSkillUses above).
    const skillUses = playerSkillUses(triggeredKeys, pressSkills);
    // Every instance of a skill that raises 1000074 or 1000060 (record 134953, "N% of current Life will be consumed when the supported skill is
    // cast", Recklessness: rows on both, "this skill"; plumbing note C1): the 1000074 uses above (presses, Multistrike repeats, Spell Burst
    // automatic casts, × Combo steps) plus the triggered uses (a hit's triggered share; a triggered DoT-only skill's applications).
    // Measured only for a build that carries such a support (the other builds' facts stay as they were).
    const castUses = setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && castsConsumeCurrentLife(setup)) ? new Map() : null;
    const addCast = (key, value, from) => { if (!castUses || !key || !(value > 0)) return; const entry = castUses.get(key) || { usesPerSecond: 0, from: [] }; entry.usesPerSecond += value; entry.from.push(from); castUses.set(key, entry); };
    for (const use of skillUses) addCast(use.setupKey, use.usesPerSecond * (use.stepsPerUse || 1), use.from);
    for (const hit of skillHits) if (hit.modeled && hit.setupKey) addCast(hit.setupKey, Number(hit.rate?.usesBySource?.triggered) || 0, "triggered uses");
    for (const dot of skillDots || []) if (dot.modeled && dot.setupKey && triggeredKeys.has(dot.setupKey) && !skillHits.some((hit) => hit.modeled && hit.setupKey === dot.setupKey)) addCast(dot.setupKey, Number(dot.applicationsPerSecond) || 0, "triggered DoT casts");
    return resourceUseFacts({ skillHits, skillDots: skillDots || [], beamSetupKey: activeNames.has("Scorching Beam") ? setups.find((setup) => setup.name === "Scorching Beam")?.setupKey ?? null : null, beamCastsPerSecond: beamCastRate.castsPerSecond || 0, triggeredKeys,
      main: resolvedMain ? { setupKey: resolvedMain.setupKey ?? null, name: resolvedMain.name, usesPerSecond: mainResourceUses } : null, attackUses, skillUses, castUses });
  };
  if (probeDebuffHitRates) {
    // Other active skills pressed on the dummy (src/press-schedule.js, castOtherSkills): each one classified from this pass's models, and
    // how the Main Skill uses your time (a beam or DoT channel, a cast skill, a cooldown- or Terra-bound one, or not cast by you). Computed first
    // (the Spell Burst refill below reads the pressed skills), set on the facts where it always was.
    // The other skills' player uses the use-gain Blessing windows subtract (useGainWindows above): this pass's hits (presses, Multistrike
    // repeats, Spell Burst automatic casts: trigger 1000074), the beam's casts, an untriggered skill DoT's applications.
    mobilityOtherUses = (item) => {
      const ownHit = skillHits.find((hit) => hit?.modeled && hit.setupKey === item.setupKey);
      if (ownHit) { const source = ownHit.rate?.usesBySource; return source ? (Number(source.manual) || 0) + (Number(source.multistrikeRepeat) || 0) + (Number(source.spellBurstAuto) || 0) : Number(ownHit.rate?.pressedUsesPerSecond ?? ownHit.rate?.playerUsesPerSecond) || 0; }
      if (item.name === "Scorching Beam" && activeNames.has("Scorching Beam")) return Number(beamCastRate.castsPerSecond) || 0;
      const dot = (skillDots || []).find((entry) => entry?.modeled && entry.setupKey === item.setupKey && !entry.triggeredBy);
      return dot ? Number(dot.applicationsPerSecond) || 0 : null;
    };
    const pressInputs = (() => {
      // How a skill uses your time (a beam or DoT channel, a cast skill, a cooldown- or Terra-bound one, or not cast by you).
      const useOf = (key) => {
        const setup = setups.find((item) => item.setupKey === key);
        const hit = skillHits.find((item) => item.modeled && item.setupKey === key);
        const dot = (skillDots || []).find((item) => item.setupKey === key);
        const dotSource = skillDotSources.find((source) => source.setupKey === key);
        const model = String(hit?.rate?.useModel || "");
        return !key || !setup ? null
          : setup.name === "Scorching Beam" && activeNames.has("Scorching Beam") ? { kind: "beam", timeBound: true }
          // A Tangle Skill (Spell Tangle, Banishment: Tangle) is cast by its Tangles at their casting interval, not by your presses.
          : (tangles.setups || []).some((item) => item.setupKey === key) ? { kind: "free", reason: "cast by its Tangles" }
          : hit ? (hit.rate?.trigger || /^trigger rate/.test(model) || !(hit.rate?.fullManualUsesPerSecond > 0) ? { kind: "free", reason: hit.rate?.trigger ? `triggered by ${hit.rate.trigger.source}` : "its casts come from a trigger, not your presses" } : { kind: "hit", timeBound: !/^(terra|sentry)/.test(model) })
          : dot && dotSource ? (windRhythmFor(dotSource) || (activationMediumTerra.active && dotSource.profile.recast) ? { kind: "free", reason: "recast by its Activation Medium" } : { kind: "dot", timeBound: !dotSource.profile.recast })
          : { kind: "free", reason: "it has no modeled casts of yours" };
      };
      // The press filler (item 7 of the 6.6 T Chromatic Shot batch, 2026-11-29): the skill you press nonstop, whose time the other pressed
      // skills take, is the slot-ordered damage skill you press yourself: the first board Active slot holding a modeled hit or damage over
      // time that is not triggered (an Activation Medium, Preparation, Clockwork Core, a Tangle or a hit model's own trigger) and is not a
      // Mobility skill other than the Main Skill (those are pressed for their windows; the Main Skill is exempt from the window rule, user
      // decision 2026-11-23), independent of Main / Non-Main. The Main Skill stays slot 1 for every Main /
      // Non-Main reader (src/skill-board-slots.js boardMainSkill). With none, the Main Skill keeps the place (its kind says whether it takes
      // time). Open question main-skill-slot-one.
      // A skill whose uses its cooldown binds cannot be pressed nonstop, so it is never the filler (user-approved fix 2026-12-01): a hit
      // whose effective cooldown is longer than its effective use time (the press schedule's own "on its cooldown" rule), or a damage over
      // time skill with a stone cooldown that its applications already wait on. With no other candidate the Main Skill keeps the place.
      const cooldownBound = (key) => {
        const hit = skillHits.find((item) => item.modeled && item.setupKey === key);
        if (hit) return (Number(hit.rate?.effectiveCooldownSeconds) || 0) > (Number(hit.rate?.effectiveUseTimeSeconds) || 0) + 1e-9;
        const setup = setups.find((item) => item.setupKey === key);
        const cooldown = Number(skillTimingSs13[setup?.name]?.cooldown) || 0;
        const dot = (skillDots || []).find((item) => item.setupKey === key && item.applicationsPerSecond > 0);
        return cooldown > 0 && Boolean(dot) && 1 / dot.applicationsPerSecond + 1e-9 >= cooldown;
      };
      const tangleSet = new Set((tangles.setups || []).map((item) => item.setupKey));
      const boardRows = skillBoardRows(setups.filter((setup) => setup.role !== "support"), state.skills.boardSlots, "skills", { traitGrants: true });
      const fillerSetup = boardRows.find((setup) => setup && setup.enabled !== false && activeNames.has(setup.name) && setup.role !== "aura"
        && !String(setup.setupKey || "").startsWith("item-trigger") && !String(setup.setupKey || "").startsWith("trait:") && (setup.setupKey === resolvedMain?.setupKey || !(setup.tags || []).includes("Mobility"))
        // Config → Skill use (user decision 2026-12-20): the held skill and a Main Skill set to Never are pressed by your choice, not the filler.
        && setup.setupKey !== skillUse.hold?.key && setup.setupKey !== skillUse.mainNever?.key
        && !setupTrigger(setup, tangleSet) && ["beam", "hit", "dot"].includes(useOf(setup.setupKey)?.kind) && !cooldownBound(setup.setupKey));
      const mainKey = fillerSetup?.setupKey ?? resolvedMain?.setupKey ?? null;
      const main = useOf(mainKey);
      // The Main Skill beside another filler, when it is cast without you (recast by its Activation Medium, its Tangles, a trigger): none of
      // your time (one it does not cast at all, a buff in slot 1, keeps its own press classification).
      const mainUse = mainKey !== (resolvedMain?.setupKey ?? null) ? useOf(resolvedMain?.setupKey ?? null) : null;
      const freeKeys = mainUse?.kind === "free" && mainUse.reason !== "it has no modeled casts of yours" ? new Map([[resolvedMain.setupKey, mainUse.reason]]) : new Map();
      // `fillerKey` only where the filler is not the Main Skill (the other builds' results are unchanged).
      return { main, ...(mainKey !== (resolvedMain?.setupKey ?? null) ? { fillerKey: mainKey } : {}), ...collectPressInputs({ setups, activeNames, mainKey, skillHits, empowerEntries: empowerEffects?.entries || [], aim, elixirSetups: lineEffects.combat?.elixir?.setups || [], periodicBurst: periodicBurst?.entries || [],
        mobilityNeeds: mobilityWindowInputs.needs, pureHeart, mobilityItemTriggers, tangleKeys: new Set((tangles.setups || []).map((item) => item.setupKey)), ownTimeKeys: new Set((triggerSkills || []).map((item) => item.setupKey ?? item.key).filter(Boolean)), skillDots: skillDots || [], freeKeys, inactiveReasons: new Map(damageSources.filter((source) => source.status === "inactive" && source.setupKey).map((source) => [source.setupKey, source.reason || "inactive"])),
        // A buff skill whose buff nothing reads (the skill badge's rule, src/skill-coverage.js idleBuffReason) is not pressed.
        idleBuff: (name) => idleBuffReason({ activation: { activeNames, setups }, skillHits, skillDots, minions, ailments, theoretical, mechanics, mark, aim, igniteAppliers, empowerEffects }, name), modifierTexts, castSpeedFactor: beamCastRate.baseRate > 0 ? beamCastRate.castsPerSecond / beamCastRate.baseRate / (beamCastRate.pressShare || 1) : 1,
        // The damage-window rule for the Mobility skills (switch on; user decision 2026-11-23): each window judged by the readers above.
        damageWindows: pressSwitchOn, moves: mobilityMoves, mobilitySetupNeeds: mobilityWindowInputs.setupNeeds, ...(skillUse.any || skillUse.mainNever ? { skillUse } : {}) }) };
    })();
    // The press rotation the second pass applies (2 T Whirlwind audit G3, user-approved 2026-11-22): this pass computed the hits without it,
    // so a pressed Main Skill's uses, hits and crits read its full manual rate (Whirlwind 8.4355 attacks/s for the 7.0296 it keeps with Blink
    // pressed every 6 s), and every fact the second pass reads from them (Rehan's Burst trigger and Rage, Burning Touch, the consume and gain
    // counters, crowd control, the Spell Burst streams) ran ahead of the hits. The rotation from the same inputs the second pass reads (so the
    // share is the same number) is set here, and each hit it changes is computed again with it (its extras and folds kept) before any fact
    // reads the hits. `bySetup[...].press` keeps the full manual rate (`fullManualUsesPerSecond`), the rotation's own input. A beam or DoT Main
    // Skill's casts are not rescaled here (no fixture presses beside one; listed as a residual in the note).
    if (!pressRotationState) {
      const factRotation = pressRotation({ setups, mainKey: pressInputs?.fillerKey ?? resolvedMain?.setupKey ?? null, inputs: pressInputs, main: pressInputs?.main ?? null, enabled: requestedConditions[PRESS_SWITCH] !== false });
      if (factRotation?.bySetup?.size) {
        pressRotationState = factRotation;
        skillHits = skillHits.map((hit, index) => hit?.modeled && hit.setupKey && !hit.rate?.rotation && factRotation.bySetup.has(hit.setupKey) && allHitSources[index] ? computeSkillHit(allHitSources[index]) : hit);
      }
    }
    // Spell Burst Charge gained on your uses (src/spell-burst-refill.js; 15 T Chain Lightning audit G1, 2026-11-18): the uses above (each
    // Combo step a use) are the streams the refill lines roll on, and every Spell-Bursting hit is computed again with them (and the extra
    // inputs it was last computed with) before any fact reads the hits, so its Spell Burst activations (the Focus gain on consuming Spell
    // Burst, Activation Medium: Spell Burst), hits, crits and Lightning hits are the refilled ones; the second pass reads the same streams.
    let playerUseStreams = null;
    if (spellBurstRefillRates) {
      playerUseStreams = playerSkillUses(triggeredDotKeys(), pressInputs?.skills || []).filter((use) => use.usesPerSecond > 0).map((use) => ({ setupKey: use.setupKey, name: use.name, usesPerSecond: use.usesPerSecond * (use.stepsPerUse || 1), from: use.from }));
      skillHits = skillHits.map((hit, index) => hit?.modeled && hit.rate?.spellBurst && allHitSources[index] ? computeSkillHit(allHitSources[index], { spellBurstUseStreams: playerUseStreams }) : hit);
    }
    // Demolisher Charges gained on your uses of a tagged skill (src/demolisher-charge-gains.js; 10 T Hammer of Ash audit G2, user-approved
    // 2026-12-04): the uses above that raise 1000074 (a using Activation Medium's casts are yours: Motionless, user-confirmed 2026-11-11), each
    // with the skill's tags after its supports' tag changes; every Demolisher hit is computed again with the gains before any fact reads it (its
    // share, its charges consumed: Activation Medium: Demolisher's events); the second pass reads the same streams.
    // The Mobility presses that move you in the standing-still alternative (src/standing-still-break.js): their break is read on the second pass.
    const standStillPresses = conditions.moving === false ? breakingPresses(pressInputs?.skills || [], setups, { isMobility: (setup) => skillTagsWithSupportChanges(setup.tags || [], setup).has("Mobility") }) : [];
    let demolisherUseStreams = null;
    if (demolisherGainRates) {
      demolisherUseStreams = playerSkillUses(triggeredDotKeys(), pressInputs?.skills || []).filter((use) => use.usesPerSecond > 0).map((use) => { const setup = setups.find((item) => item.setupKey === use.setupKey); const recast = skillHits.find((hit) => hit?.modeled && hit.setupKey === use.setupKey)?.rate?.autoRecast; return { setupKey: use.setupKey, name: use.name, usesPerSecond: use.usesPerSecond * (use.stepsPerUse || 1), tags: [...skillTagsWithSupportChanges(setup?.tags || [], setup)], ...(recast && standStillPresses.length ? { autoRecastSeconds: recast.intervalSeconds } : {}) }; });
      skillHits = skillHits.map((hit, index) => hit?.modeled && hit.profile?.demolisher && allHitSources[index] ? computeSkillHit(allHitSources[index], { demolisherChargeGains: demolisherChargeGains(demolisherGainLines, demolisherUseStreams) }) : hit);
    }
    const rates = new Map(lineConditionState.chanceParalysis.map((item) => {
      const hit = skillHits.find((entry) => entry.setupKey === item.setupKey && entry.modeled);
      // Trigger 1000030 (Grudge): the setup's hits and its own DoT's damage events, one per server tick while it ticks (its uptime), from its first
      // application (8 T Thornfield audit G4, 2026-11-13).
      const dot = (skillDots || []).find((entry) => entry.setupKey === item.setupKey && entry.modeled && entry.applicationsPerSecond > 0);
      const dotTicksPerSecond = dot ? DOT_TICKS_PER_SECOND * Math.min(1, Number(dot.combat?.uptime ?? 1)) : 0;
      const dotFirst = dot ? dot.firstApplicationSeconds ?? 1 / dot.applicationsPerSecond : null;
      const hitFirst = hit ? hit.rate.firstUseSeconds ?? null : null;
      const firsts = [hitFirst, dotFirst].filter(Number.isFinite);
      // The fissure (Groundshaker) lands once per use that consumes a Demolisher Charge: uses/s × that share.
      return [item.setupKey, { hitsPerSecond: (hit ? hit.rate.hitsPerSecond || 0 : 0) + dotTicksPerSecond, dotTicksPerSecond, fissureHitsPerSecond: hit ? (hit.rate.usesPerSecond || 0) * (hit.rate.demolisherShare || 0) : 0, firstHitSeconds: firsts.length ? Math.min(...firsts) : null }];
    }));
    // Thunder Spike: Numb (Magnificent) (record 705160704: a chance on each hit of the supported skill's Shadows; src/planner.js resolveNumbedHeld,
    // Rosa bug report check 2026-12-07): the setup's Shadow landings a second, each Shadow strike group once (its landing events, not the
    // 1 + 30% × (N − 1) damage weight), measured only on a setup that carries such a support.
    const shadowNumbSetups = new Set(setups.filter((setup) => setup.enabled !== false && (setup.supports || []).some((support) => support.enabled !== false && shadowNumbedChance([...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""].join("\n")))).map((setup) => setup.setupKey));
    const shadowLandingsPerSecond = (hit) => {
      const perStrike = new Map();
      for (const component of hit.components || []) if (/:shadow(?::|$)/.test(String(component.strikeKey || "")) && Number(component.perUse) > 0) perStrike.set(component.strikeKey, Math.max(perStrike.get(component.strikeKey) || 0, landingsPerUse(component)));
      return (Number(hit.rate?.usesPerSecond) || 0) * [...perStrike.values()].reduce((total, value) => total + value, 0);
    };
    // Tremble's crit buff (crit hits per second, Lightning hits) and Activation Medium: Multistrike (the build's Max Multistrike
    // Count events per second over every modeled multistriking hit).
    const bySetup = new Map(skillHits.filter((hit) => hit.modeled).map((hit) => [hit.setupKey, {
      ...(shadowNumbSetups.has(hit.setupKey) ? { shadowLandingsPerSecond: shadowLandingsPerSecond(hit) } : {}),
      // Crit events: every landing hit event × the crit share (SS14 client R-b, 2026-11-04; determinations × chance before).
      critHitsPerSecond: (hit.rate.critEventsPerSecond ?? hit.rate.hitsPerSecond ?? 0) * Math.max(0, Math.min(100, hit.crit?.chancePercent || 0)) / 100,
      dealsLightning: (hitDealtTypes(hit) || (hit.components || []).map((component) => component.type)).includes("Lightning"),
      // The damage types the hit really deals (its parts with damage after conversion, weapon / added Elemental damage, Trinity and
      // "-100% … Physical Damage"), for every reader of "deals Hit <Type> Damage" on the second pass (2026-11-05; null: no part with damage).
      dealtTypes: hitDealtTypes(hit),
      scopeTypes: hitDealtTypes(hit, { chain: true }),
      // What the press rotation reads (pressRotation): the use model, the player's presses, the use time, the cooldown and the Charge cadence.
      press: { model: hit.rate?.useModel, triggered: Boolean(hit.rate?.trigger), manualUsesPerSecond: hit.rate?.fullManualUsesPerSecond ?? hit.rate?.usesBySource?.manual ?? 0, useTimeSeconds: hit.rate?.effectiveUseTimeSeconds ?? null, cooldownSeconds: hit.rate?.effectiveCooldownSeconds ?? 0, demolisherEverySeconds: hit.rate?.demolisherEverySeconds ?? null, ...(hit.rate?.demolisherReadySeconds ? { demolisherReadySeconds: hit.rate.demolisherReadySeconds } : {}), dps: hit.combat?.dps ?? 0 },
      // Rumbling Thunder (census batch 2): the setup's uses per second (one True Body hit per use).
      usesPerSecond: hit.rate?.usesPerSecond || 0,
      // Census batch 4 (src/support-conditional-batch4.js): the setup's hits per second (Icebound Beam: Frostbitten's debuff stacks).
      hitsPerSecond: hit.rate?.hitsPerSecond || 0,
      // A skill's own buff gained on its Steep Strikes (Berserking Blade's 947447, src/support-conditional-batch4.js): the hit's Steep Strike share.
      ...(Number.isFinite(hit.steepStrike?.share) ? { steepShare: hit.steepStrike.share } : {}),
      // Psychic Surge (census item #2): the setup's Spell Burst activations per second.
      spellBurstActivationsPerSecond: hit.rate?.spellBurst?.activationsPerSecond || 0,
      // Turmoil Burst (record 3195285 row 2: 1000303 adds |Δ Spell Burst Charge| stacks of buff 11921): the charge each activation consumes.
      spellBurstStacksPerActivation: hit.rate?.spellBurst?.maxSpellBurst || 0
    }]));
    // A skill that can never fire (src/skill-hit-model.js inactiveReason: a weapon restriction the held weapon fails, a trigger whose ailment
    // the build never inflicts) is measured: every rate 0, so a reader of its hits or crits (Tremble's Numbed Effect, the crit-hit buffs of
    // src/support-effects.js, src/support-buff-effects.js) reads 0 instead of holding it as "not measured yet" (15 T Chain Lightning audit G3,
    // 2026-11-18: Thunder Spike on a Wand). It deals nothing, so it deals no type.
    for (const hit of skillHits) {
      if (hit.modeled || !hit.inactiveReason || !hit.setupKey || bySetup.has(hit.setupKey)) continue;
      bySetup.set(hit.setupKey, { inactive: hit.inactiveReason, critHitsPerSecond: 0, dealsLightning: false, dealtTypes: null, scopeTypes: null,
        press: { model: hit.rate?.useModel, triggered: false, manualUsesPerSecond: 0, useTimeSeconds: null, cooldownSeconds: 0, demolisherEverySeconds: null, dps: 0 },
        usesPerSecond: 0, hitsPerSecond: 0, spellBurstActivationsPerSecond: 0, spellBurstStacksPerActivation: 0 });
    }
    const facts = { ...(shockwaveRates ? { beamCastsPerSecond: activeNames.has("Scorching Beam") ? Number(beamCastRate.castsPerSecond) || 0 : 0 } : {}), bySetup, multistrikeEventsPerSecond: skillHits.filter((hit) => hit.modeled).reduce((sum, hit) => sum + (hit.rate?.multistrike?.maxCountEventsPerSecond || 0), 0) };
    // Numbed's per-attacker store (src/numbed-stacks.js; client 0x141ef1180 fills it with your hits' Lightning Damage after conversion, type 5108):
    // each modeled hit's DPS × its Lightning parts' share of the per-use damage, measured only on a build whose dummy holds Numbed (or Feline Figure's).
    // (A source the hit pass settles, High Voltage on a hit that deals Lightning after conversion, is not on the set yet: any Numbed line counts.)
    const numbedPossible = mechanics.enemyAilments.set?.holds?.("Numbed") || lineConditionState.felineFigure?.active || modifierTexts.some((line) => /\bNumbed\b/i.test(String(line?.text ?? "")))
      || setups.some((setup) => setup.enabled !== false && activeNames.has(setup.name) && [...(allSkillEffectsSs13[setup.name] || []), ...(setup.effects || []), ...(setup.supports || []).filter((support) => support.enabled !== false).flatMap((support) => [...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""])].some((text) => /\bNumbed\b/i.test(String(text))));
    // The store's input depends on Numbed itself (Lightning Damage taken per stack): this pass holds its own stack count, so each Lightning part's
    // DPS is read without its Numbed taken line (`numbedLightningDps`, at 0 stacks) and that line's value per stack is kept (`numbedLightningPerStack`,
    // the part-weighted share added per stack): src/planner.js resolveNumbedHeld solves the held stacks and the store's input together.
    if (numbedPossible) {
      const passStacks = Number(lineEffects.combat?.debuffs?.numbedStacks) || 0;
      let base = 0, perStack = 0;
      for (const hit of skillHits.filter((item) => item.modeled)) {
        let all = 0;
        for (const component of hit.components || []) { const value = Number(component.perUse); if (Number.isFinite(value) && value > 0) all += value; }
        if (!(all > 0)) continue;
        for (const component of hit.components || []) {
          const value = Number(component.perUse);
          if (component.type !== "Lightning" || !Number.isFinite(value) || value <= 0) continue;
          const numbedTaken = (component.taken || []).filter((line) => /^Numbed \(keyword 762/.test(String(line.source))).reduce((total, line) => total + (Number(line.value) || 0), 0);
          const atZero = (Number(hit.combat?.dps) || 0) * value / all / (1 + numbedTaken / 100);
          base += atZero;
          if (passStacks > 0) perStack += atZero * numbedTaken / 100 / passStacks;
        }
      }
      facts.numbedLightningDps = base;
      facts.numbedLightningPerStack = perStack;
      // This pass's Numbed Effect and the crit buffs it held before they were measured (Thunder Spike: Tremble, src/crit-numbed-buff.js): the next
      // pass rescales the per-stack share to its measured buffs.
      facts.numbedEffectPercent = Number(lineEffects.combat?.debuffs?.numbedEffectPercent) || 0;
      // (The supported skills' crit buffs alone, as the next pass reads them before the Empower buffs join the list.)
      facts.numbedEffectBuffs = (critNumbedBuffs.lines || []).reduce((total, line) => total + (Number(String(line.text).match(/^\+([\d.]+)%/)?.[1]) || 0), 0);
    }
    facts.pressInputs = pressInputs;
    // A Mobility press that moves you breaks standing still (src/standing-still-break.js; user statement 2026-12-05): only in the standing-still
    // alternative and with such a press, each modeled source's share of uses that take your time (your presses, an auto-use's casts, their
    // Multistrike repeats and Spell Burst automatic casts) for the second pass's readers. Absent otherwise, so no other build is re-read.
    if (standStillPresses.length) {
      const handBySetup = {};
      let handDps = 0, totalDps = 0;
      for (const hit of skillHits) {
        if (!hit.modeled || !hit.setupKey) continue;
        const uses = Number(hit.rate?.usesPerSecond) || 0, by = hit.rate?.usesBySource;
        // A Sentry or Terra deals its damage on its own clock (the held entity), whoever cast it: never "hand".
        const held = /^(terra|sentry)/.test(String(hit.rate?.useModel || ""));
        const hand = !held && uses > 0 && by ? Math.max(0, Math.min(1, ((Number(by.manual) || 0) + (Number(by.multistrikeRepeat) || 0) + (Number(by.spellBurstAuto) || 0)) / uses)) : 0;
        handBySetup[hit.setupKey] = Math.round(hand * 1e6) / 1e6;
        const dps = Number(hit.combat?.dps) || 0;
        handDps += dps * hand; totalDps += dps;
      }
      for (const dot of skillDots || []) if (dot?.modeled) totalDps += Number(dot.dps) || 0;
      facts.standStill = { handShare: totalDps > 0 ? Math.round(handDps / totalDps * 1e6) / 1e6 : 1, handBySetup };
    }
    // The uses of yours the Spell Burst refill rolls on (src/spell-burst-refill.js), for the second pass (only on a build with a refill line).
    if (playerUseStreams) facts.playerUseStreams = playerUseStreams;
    if (demolisherUseStreams) facts.demolisherUseStreams = demolisherUseStreams;
    // Census items #8 / #12 (src/activation-medium-events.js): each setup's Activation Medium event rates and Spell Burst activations.
    if (amEventRates) {
      const beamSetup = activeNames.has("Scorching Beam") ? setups.find((setup) => setup.name === "Scorching Beam") : null;
      facts.amEvents = amEventFacts({ setups, activeNames, skillHits, beam: beamSetup ? { setupKey: beamSetup.setupKey, castsPerSecond: beamCastRate.castsPerSecond || 0, hitEventsPerSecond: beamHitEvents(beamCastRate), critChancePercent: beamCritical?.criticalChancePercent || 0 } : null,
        cooldownFor: (setup) => { const profile = inferDamageProfile(setup); return (profile ? skillHitTiming(profile)?.cooldownSeconds : null) ?? 0; },
        maxSpellBurst: maxSpellBurstAt(statPool, "amEvents", modifierTexts) });
      statOracle?.observe("maxSpellBurst", "amEvents", maxSpellBurstTotal(modifierTexts), { list: modifierTexts, mods: [1, 4, 5], total: "final", playerBuffs });
    }
    // The Demolisher Charges as events (src/demolisher-events.js): only where every source's charge runs on the loop; else the listeners keep their
    // cooldown reading (a throw's bombs, a proc pressed once per charge).
    if (demolisherEventListener) {
      const charged = skillHits.filter((hit) => hit?.modeled && hit.rate?.demolisherShare > 0);
      if (charged.length && charged.every((hit) => hit.rate.demolisherWalk && demolisherChargeOnLoop(hit))) {
        facts.demolisherEvents = { skills: charged.map((hit) => ({ ...hit.rate.demolisherWalk, name: hit.name, tags: [...skillTagsWithSupportChanges(setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || [], setups.find((setup) => setup.setupKey === hit.setupKey))] })) };
        Object.defineProperty(facts.demolisherEvents, "feedback", { value: demolisherFeedback(empowerEffects.entries) });
      }
    }
    // Juggernaut (B4): the player's crit hits per second (the beam's and every modeled skill hit's; Minion crits are not counted).
    // Open Wounds (B4): the Trauma model's steady stacks, stack rate, duration and limit.
    {
      const beamHits = activeNames.has("Scorching Beam") ? beamHitEvents(beamCastRate) : 0;
      facts.critHitsPerSecond = beamHits * Math.max(0, Math.min(100, beamCritical?.criticalChancePercent || 0)) / 100 + [...bySetup.values()].reduce((sum, item) => sum + item.critHitsPerSecond, 0);
      // Empower buffs (src/empower-buffs.js): every hit per second on the dummy (Burst of Anger's Elite refreshes, item chance triggers).
      facts.hitsPerSecond = beamHits + skillHits.filter((hit) => hit.modeled).reduce((sum, hit) => sum + (hit.rate?.hitsPerSecond || 0), 0);
      // Crowd control by chance (src/combat-states.js, 2026-11-03): your hits per second (trigger 1000033) and the triggered uses
      // per second (trigger 1000060, inferred: a use not cast by you, and a Tangle Skill's casts not cast by Spell Burst).
      if (ccChanceRates) {
        const tangleKeys = new Set((tangles.setups || []).map((item) => item.setupKey));
        const modeled = skillHits.filter((hit) => hit.modeled);
        const firsts = modeled.map((hit) => hit.rate?.firstUseSeconds).filter(Number.isFinite);
        // Your DoT's damage events (trigger 1000030; wiring audit W2 gap 4, 2026-11-03): each of your ticking DoTs (a modeled skill DoT,
        // the beam's Ignite, an ailment you inflict) raises one per server tick (src/trigger-rows.js DOT_TICKS_PER_SECOND; provisional,
        // open question dot-damage-trigger-events). The first one lands with the DoT's first application.
        const ownDots = [...(skillDots || []).filter((dot) => dot.modeled && dot.applicationsPerSecond > 0).map((dot) => dot.firstApplicationSeconds ?? 1 / dot.applicationsPerSecond),
          ...(canIgnite ? [null] : []), ...Object.values(ailments || {}).filter((ailment) => ailment?.modeled && !ailment.skillDot && ailment.combat?.successesPerSecond > 0).map(() => null)];
        const dotFirsts = ownDots.filter(Number.isFinite);
        facts.ccEvents = { hitsPerSecond: facts.hitsPerSecond, firstHitSeconds: firsts.length ? Math.min(...firsts) : null,
          dotTicksPerSecond: ownDots.length * DOT_TICKS_PER_SECOND, firstDamageSeconds: [...firsts, ...dotFirsts].length ? Math.min(...firsts, ...dotFirsts) : null,
          // A cast of a tagged skill (1000069): every modeled hit's uses, the beam's casts and a DoT-only skill's casts, one per application
          // (wiring audit W2 gap 7, 2026-11-03: Wilting Beam's 3.0 casts/s were missing).
          usesBySkill: (() => {
            const out = modeled.reduce((map, hit) => { map[hit.name] = (map[hit.name] || 0) + (hit.rate?.usesPerSecond || 0); return map; }, {});
            const hitKeys = new Set(modeled.map((hit) => hit.setupKey));
            if (activeNames.has("Scorching Beam")) out["Scorching Beam"] = (out["Scorching Beam"] || 0) + (beamCastRate.castsPerSecond || 0);
            for (const dot of (skillDots || []).filter((item) => item.modeled && !hitKeys.has(item.setupKey) && item.applicationsPerSecond > 0)) { const name = setups.find((setup) => setup.setupKey === dot.setupKey)?.name || dot.name; out[name] = (out[name] || 0) + dot.applicationsPerSecond; }
            return out;
          })(),
          triggeredUsesPerSecond: modeled.reduce((sum, hit) => { const uses = hit.rate?.usesPerSecond || 0; return sum + (tangleKeys.has(hit.setupKey) ? uses * (1 - (hit.rate?.spellBurst?.share || 0)) : triggeredUsesOf(hit)); }, 0) };
      }
      // Minion hits per second (src/minion-ailment-types.js; crowd control on Minion damage, trigger 1000047): each Minion type's skills
      // in its cycle, × the Minions out; its Lightning hits (a Minion Numbed chance) apart.
      if (minionAilmentRates || ccChanceRates) facts.minionHits = (minions || []).filter((minion) => minion.modeled !== false).map((minion) => { const hits = (filter) => (minion.skills || []).filter((skill) => skill.inCycle !== false && filter(skill)).reduce((sum, skill) => sum + (Number(skill.steadyUsesPerSecond) || 0) * (Number(skill.hitsPerUse) || 0), 0) * (Number(minion.count) || 1); const summons = setups.filter((setup) => (minion.setupKeys || []).includes(setup.setupKey)), protocol = moduleElementalProtocol(summons), blockedAilments = summonAilmentBlocks(summons); return { name: minion.name, ...(blockedAilments.length ? { blockedAilments } : {}), hitsPerSecond: hits(() => true), lightningHitsPerSecond: hits((skill) => minionSkillCarries(skill, "Lightning")), ...(minion.ailmentDurationFactors ? { durationFactors: minion.ailmentDurationFactors } : {}), ...(protocol ? { ownChance: protocol.chances, ownChanceSource: `${protocol.source}, game affix ${protocol.affix}`, randomElementHitsPerSecond: hits((skill) => Boolean(skill.randomElement) && !minionSkillCarries(skill, "Lightning")), randomShare: protocol.randomShare } : {}) }; });
      if (ccChanceRates && facts.ccEvents) facts.ccEvents.minionHitsPerSecond = (facts.minionHits || []).reduce((sum, item) => sum + item.hitsPerSecond, 0);
      // The Minions' Frostbite (src/minion-frostbite.js, G5): each inflicting Minion's landings, rating and hold over its cycle.
      if (minionFrostbiteRates) facts.minionFrostbite = (minions || []).filter((minion) => minion.modeled !== false && minion.frostbite).map((minion) => ({ key: minion.minionKey, name: minion.name, ...minion.frostbite }));
      // Nature's Party's Numbed (G8): the Thunder Magus's inflictions per second (one per its interval at most) × the 2 s duration.
      if (minionNumbedRates) facts.minionNumbed = (minions || []).filter((minion) => minion.modeled !== false && minion.heroTraits?.party?.magus === "Thunder" && minion.heroTraits.party.inflictedStacks > 0).map((minion) => ({ key: minion.minionKey, name: minion.name, intervalSeconds: minion.heroTraits.party.intervalSeconds ?? 0.2, durationSeconds: minion.heroTraits.party.numbedDurationSeconds ?? 2, uptime: Math.min(1, minion.heroTraits.party.inflictedStacks) }));
      // The Minions' first hit (1000047 crowd control starts there in the 5 s / 20 s windows; wiring audit W2 gap 7, 2026-11-03: read in
      // src/combat-states.js and never written, so it started at t = 0).
      if (ccChanceRates && facts.ccEvents) { const minionFirsts = (minions || []).filter((minion) => minion.modeled !== false).map((minion) => minion.cycle?.firstHitSeconds).filter(Number.isFinite); facts.ccEvents.minionFirstHitSeconds = minionFirsts.length ? Math.min(...minionFirsts) : null; }
      // Per setup (wiring audit W6a item 1, 2026-11-03): a support clause's "this skill" crowd control counts its own setup's events only:
      // the setup's hits (the beam's casts), its DoT's damage events (one per server tick while it ticks), its triggered uses and the
      // hits of the Minions it summons (src/combat-states.js holdRows).
      if (ccChanceRates && facts.ccEvents && lineConditionState.supportCrowdControl?.length) {
        const bySetup = {};
        const entry = (key) => (bySetup[key] ??= { hitsPerSecond: 0, firstHitSeconds: null, dotTicksPerSecond: 0, firstDamageSeconds: null, triggeredUsesPerSecond: 0, minionHitsPerSecond: 0, minionFirstHitSeconds: null });
        const earliest = (a, b) => (Number.isFinite(a) ? (Number.isFinite(b) ? Math.min(a, b) : a) : Number.isFinite(b) ? b : null);
        const tangleKeys = new Set((tangles.setups || []).map((item) => item.setupKey));
        for (const hit of skillHits.filter((item) => item.modeled && item.setupKey)) {
          const own = entry(hit.setupKey), uses = hit.rate?.usesPerSecond || 0;
          own.hitsPerSecond += hit.rate?.hitsPerSecond || 0;
          own.firstHitSeconds = earliest(own.firstHitSeconds, hit.rate?.firstUseSeconds);
          own.triggeredUsesPerSecond += tangleKeys.has(hit.setupKey) ? uses * (1 - (hit.rate?.spellBurst?.share || 0)) : triggeredUsesOf(hit);
        }
        if (activeNames.has("Scorching Beam")) for (const setup of setups.filter((item) => item.name === "Scorching Beam")) { const own = entry(setup.setupKey); own.hitsPerSecond += beamHitEvents(beamCastRate); own.firstHitSeconds = earliest(own.firstHitSeconds, 0); }
        for (const dot of (skillDots || []).filter((item) => item.modeled && item.setupKey && item.applicationsPerSecond > 0)) { const own = entry(dot.setupKey); own.dotTicksPerSecond += DOT_TICKS_PER_SECOND; own.firstDamageSeconds = earliest(own.firstDamageSeconds, dot.firstApplicationSeconds ?? 1 / dot.applicationsPerSecond); }
        for (const minion of (minions || []).filter((item) => item.modeled !== false)) {
          const hits = (minion.skills || []).filter((skill) => skill.inCycle !== false).reduce((sum, skill) => sum + (Number(skill.steadyUsesPerSecond) || 0) * (Number(skill.hitsPerUse) || 0), 0) * (Number(minion.count) || 1);
          for (const key of minion.setupKeys || []) { const own = entry(key); own.minionHitsPerSecond += hits; own.minionFirstHitSeconds = earliest(own.minionFirstHitSeconds, minion.cycle?.firstHitSeconds); }
        }
        for (const own of Object.values(bySetup)) own.firstDamageSeconds = earliest(own.firstDamageSeconds, own.firstHitSeconds);
        facts.ccEvents.bySetup = bySetup;
      }
      // Condition-unread batch 3 (src/line-conditions.js): Double Damage hits per second (each modeled skill hit's hits × its Double
      // Damage chance) and each skill's uses per second (by name; "per recent hit with Thunder Focus").
      facts.doubleDamageHitsPerSecond = skillHits.filter((hit) => hit.modeled).reduce((sum, hit) => sum + (hit.rate?.hitsPerSecond || 0) * (hit.doubleDamageChancePercent || 0) / 100, 0);
      facts.usesBySkill = skillHits.filter((hit) => hit.modeled).reduce((map, hit) => { map[hit.name] = (map[hit.name] || 0) + (hit.rate?.usesPerSecond || 0); return map; }, {});
      // Uses by source (wiring audit W2 gap 5, 2026-11-03): the Main Skill's triggered uses (1000060 with the Main Skill tag: Activation
      // Medium, item and outside triggers, the hero's Main Skill triggers) and the tags of the skills you use yourself (1000074 "if you have
      // used a <tag> Skill recently": a skill with player uses, the beam, a DoT-only skill no trigger casts).
      {
        const mainHit = skillHits.find((hit) => hit.modeled && hit.setupKey === resolvedMain?.setupKey) || null;
        const mainTriggers = triggerSkills.filter((trigger) => trigger.modeled && trigger.main?.setupKey === resolvedMain?.setupKey).reduce((sum, trigger) => sum + (trigger.rate?.triggersPerSecond || 0), 0);
        facts.mainTriggeredUsesPerSecond = (mainHit?.rate?.usesBySource?.triggered || 0) + mainTriggers;
        // The first triggered Main Skill use (Feline Stimulant's opening, src/combat-states.js; line sweep 2026-11-24): Banishment's Steep Strike
        // casts one Wait after the skill's first use, an Activation Medium trigger's first use, an outside trigger one interval in.
        const triggeredFirsts = [
          ...(mainHit?.rate?.steepRetrigger?.usesPerSecond > 0 && Number.isFinite(mainHit.rate.steepRetrigger.firstUseSeconds) ? [mainHit.rate.steepRetrigger.firstUseSeconds] : []),
          ...(mainHit?.rate?.trigger && Number.isFinite(mainHit.rate.firstUseSeconds) ? [mainHit.rate.firstUseSeconds] : []),
          ...triggerSkills.filter((trigger) => trigger.modeled && trigger.main?.setupKey === resolvedMain?.setupKey && trigger.rate?.triggersPerSecond > 0).map((trigger) => Number.isFinite(trigger.rate.firstUseSeconds) ? trigger.rate.firstUseSeconds : 1 / trigger.rate.triggersPerSecond)
        ];
        facts.mainTriggeredFirstSeconds = triggeredFirsts.length ? Math.min(...triggeredFirsts) : null;
        // Every Main Skill use, your own and triggered (1000074 and 1000060 on the Main tag; Burning Touch, record 648060544): the hit's
        // measured uses (a Spacetime Illusion's casts raise both on you too: 0x142417e30, 15 T audit G4) and the triggers. A channel's 1000074
        // comes per paid loop step, not per use (src/trigger-bus.js), so a channelled Main Skill keeps the early rate (null).
        facts.mainCastsPerSecond = mainHit && !/^channel \(/.test(String(mainHit.rate?.useModel || "")) ? (mainHit.rate?.usesPerSecond || 0) + mainTriggers : null;
        // The Main Skill's cast instances that happen (the "next Main Skill every P s" lines, src/line-conditions.js nextMainSkill; node 624
        // rows on 1000069 with the Main tag write on the first Main instance after each interval: research/next-loop-action-rows-2026-12-03.md
        // M1, user decision 2026-12-03): the Main hit's uses (presses, Spell Burst automatic casts, Multistrike strikes, its own triggered uses)
        // less those a trigger-main cycle displaces (its uses that take your hands, over the cycle's cast share: a Vendetta cast back to back
        // leaves none), plus the trigger-main casts. Unlike mainCastsPerSecond, a displaced press is not counted. A channel is one instance
        // per channel: null there (the early estimate stays). Each trigger-main cast counts once (Feline Fury's extra triggered uses per cast
        // not counted: open).
        if (nextMainSkillRates) facts.mainInstancesPerSecond = mainHit && !/^channel \(/.test(String(mainHit.rate?.useModel || "")) ? (() => {
          const uses = mainHit.rate?.usesPerSecond || 0;
          const handsUses = mainHit.rate?.playerUsesPerSecond > 0 && !mainHit.rate?.bombs ? Math.max(0, uses - (mainHit.rate?.handsFree?.usesPerSecond || 0)) : 0;
          const castShare = Math.min(1, triggerSkills.filter((trigger) => trigger.modeled && trigger.main?.setupKey === resolvedMain?.setupKey && trigger.rate?.cycleSeconds > 0).reduce((sum, trigger) => sum + (trigger.rate.sequenceSeconds || 0) / trigger.rate.cycleSeconds, 0));
          return Math.max(0, uses - handsUses * castShare) + mainTriggers;
        })() : null;
        const hitKeys = new Set(skillHits.filter((hit) => hit.modeled).map((hit) => hit.setupKey));
        const dotTriggered = new Set([...[...windRhythmTerra].filter(([, value]) => value).map(([key]) => key), ...[...dotTriggers].filter(([, value]) => value).map(([key]) => key), ...(activationMediumTerra.active && resolvedMain?.setupKey ? [resolvedMain.setupKey] : []), ...(skillDots || []).filter((dot) => dot.triggeredBy).map((dot) => dot.setupKey)]);
        const used = [...skillHits.filter((hit) => hit.modeled && (hit.rate?.playerUsesPerSecond || 0) > 0).map((hit) => hit.setupKey), ...(activeNames.has("Scorching Beam") ? setups.filter((setup) => setup.name === "Scorching Beam").map((setup) => setup.setupKey) : []),
          ...(skillDots || []).filter((dot) => dot.modeled && dot.applicationsPerSecond > 0 && !hitKeys.has(dot.setupKey) && !dotTriggered.has(dot.setupKey)).map((dot) => dot.setupKey)];
        facts.playerUseTags = [...new Set(used.flatMap((key) => setups.find((setup) => setup.setupKey === key)?.tags || []))];
      }
      // Census batch 4 (Shadow Swamp: Overlapping Waves, "hit by Shadow Shot recently"): each skill's hits per second, by name.
      facts.hitsBySkill = skillHits.filter((hit) => hit.modeled).reduce((map, hit) => { map[hit.name] = (map[hit.name] || 0) + (hit.rate?.hitsPerSecond || 0); return map; }, {});
      // Heart of the Storm (record 657368704 on 1000074 with [Attack, Horizontal, Projectile]): your uses of those skills (presses, your own
      // Multistrike repeats, Spell Burst automatic casts; a triggered use raises 1000060, not counted).
      if (stormRates) facts.stormSkillUsesPerSecond = skillHits.filter((hit) => hit.modeled && hit.rate?.usesBySource && isStormSkill(setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || [])).reduce((total, hit) => total + (hit.rate.usesBySource.manual || 0) + ownMultistrikeRepeats(hit) + (hit.rate.usesBySource.spellBurstAuto || 0), 0);
      facts.meleeManualUsesPerSecond = skillHits.filter((hit) => hit.modeled && hit.rate?.usesBySource && (setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || []).includes("Melee")).reduce((total, hit) => total + (hit.rate.usesBySource.manual || 0) + ownMultistrikeRepeats(hit), 0);
      facts.manualUsesBySetup = Object.fromEntries(skillHits.filter((hit) => hit.modeled && hit.setupKey && hit.rate?.usesBySource).map((hit) => [hit.setupKey, (hit.rate.usesBySource.manual || 0) + ownMultistrikeRepeats(hit)]));
      const trauma = ailments?.trauma;
      if (trauma?.modeled) facts.trauma = { steadyActiveStacks: trauma.combat?.steadyActiveStacks ?? 0, stackRate: (Number.isFinite(trauma.combat?.landedPerSecond) ? trauma.combat.landedPerSecond : trauma.combat?.successesPerSecond || 0) * (trauma.stacksPerApplication || 1), durationSeconds: trauma.durationSeconds, stackLimit: trauma.stackLimit };
      // Laceration (record 11240125: a stack per Trauma landed, 1000150, renewing them all for 5 s) builds from your first Trauma (R2, 2026-11-22):
      // each applier's share of the landings, its attempts and their chance to land, and its first use (src/combat-states.js lacerationOnTrauma), only on a build
      // that gains it.
      if (trauma?.modeled && facts.trauma && modifierTexts.some((line) => /^Gains 1 stack of Laceration when inflicting Trauma$/i.test(String(line.text ?? "").trim()))) {
        const live = (trauma.appliers || []).filter((applier) => !applier.blocked && applier.applicationsPerSecond > 0 && applier.chancePercent > 0);
        const weight = (applier) => applier.applicationsPerSecond * Math.min(100, applier.chancePercent);
        const total = live.reduce((sum, applier) => sum + weight(applier), 0);
        const firstOf = (applier) => { const hit = skillHits.find((item) => item.setupKey === applier.setupKey && item.modeled); const dot = (skillDots || []).find((item) => item.setupKey === applier.setupKey && item.modeled); return applier.beam ? (beamCastRate.castsPerSecond > 0 ? 1 / beamCastRate.castsPerSecond : 0) : Number.isFinite(hit?.rate?.firstUseSeconds) ? Math.max(0, hit.rate.firstUseSeconds) : Number.isFinite(dot?.firstApplicationSeconds) ? Math.max(0, dot.firstApplicationSeconds) : 0; };
        // At a one-rank limit a weaker Trauma does not land (mode 6): the landed share of the successes, the same for every applier.
        const landedShare = trauma.combat?.successesPerSecond > 0 && Number.isFinite(trauma.combat?.landedPerSecond) ? Math.min(1, trauma.combat.landedPerSecond / trauma.combat.successesPerSecond) : 1;
        if (total > 0) facts.trauma.landingSources = live.map((applier) => ({ name: applier.name, share: weight(applier) / total, firstSeconds: firstOf(applier), attemptsPerSecond: applier.applicationsPerSecond, chance: Math.min(1, landedShare * applier.chancePercent / 100) }));
      }
      // Chaos Abyss (legendary audit batch 3): the Wilt model's steady stacks on the dummy.
      const wilt = ailments?.wilt;
      if (wilt?.modeled) facts.wilt = { steadyActiveStacks: wilt.combat?.steadyActiveStacks ?? null, stackLimit: wilt.stackLimit ?? null, stackRate: wilt.combat?.stackRate ?? null };
    }
    // Gemma – Ice-Fire Fusion: Fusion Energy per second from the active Fire / Cold skills (modeled skill hits' uses, the beam's casts,
    // modeled skill DoTs' applications): one per Fire or Cold tag on each use (688680704 rows 3 to 6, keyword 600: both tags add 2).
    // Rows 3 to 6 run on 1000074 (a use of yours) and 1000060 (a triggered use), each on the Cold tag 6001010 or the Fire tag 6001030, with
    // no once-a-frame flag and no 1000069 row: every use of every kind adds one per tag the use carries (its stone tags with the supports'
    // tag changes, src/support-compatibility.js setupEventTagIds). 36 T Gemma audit G1 (2026-11-30): beside the modeled uses, a triggered
    // skill's own casts count where its hit model binds the use to a standing Sentry or ground effect (Ice Bond under Activation Medium:
    // Spell Burst: every max(event interval, effective cooldown), not every 8 s; a recast while the Sentry stands read as a cast, inferred,
    // open question fusion-energy-triggered-casts), and a triggered skill with no modeled hit or DoT (a curse, a summon) casts every
    // max(its trigger's interval, its cooldown ÷ the plain Cooldown Recovery Speed) (src/empower-buffs.js buffTiming, the Defensive rule).
    if (frostfireCasts) {
      const round = roundLife;
      const setupOf = (setupKey) => setups.find((setup) => setup.setupKey === setupKey) || null;
      const fireCold = (setupKey) => { const setup = setupOf(setupKey); return setup ? fusionEnergyPerUseIds(setupEventTagIds(setup)) : 0; };
      const countedKeys = new Set(), sources = [];
      const add = (setupKey, name, usesPerSecond, from) => { const tags = fireCold(setupKey); if (!(tags > 0) || !(usesPerSecond > 0)) return; sources.push({ setupKey, name, usesPerSecond, energyPerUse: tags, from }); };
      const beamSetup = activeNames.has("Scorching Beam") ? setups.find((setup) => setup.name === "Scorching Beam") : null;
      if (beamSetup) { countedKeys.add(beamSetup.setupKey); add(beamSetup.setupKey, beamSetup.name, beamCastRate.castsPerSecond || 0, "beam casts"); }
      // An Activation Medium event trigger's casts: every max(event interval, effective cooldown) (the hit's own when modeled).
      const triggeredCasts = (setup, hit) => {
        const clauses = setup?.supportEffects?.clauses || [];
        const trigger = clauses.find((clause) => clause.family === "trigger" && clause.kind === "amEvent");
        if (!trigger) return null;
        const event = amEventInterval(trigger, facts.amEvents, setup.setupKey);
        if (!event || !(event.intervalSeconds > 0)) return null;
        const cooldown = hit ? Number(hit.rate?.effectiveCooldownSeconds) || 0 : buffTiming({ name: setup.name, clauses: clauses.filter((clause) => clause.family !== "trigger"), modifierTexts, cooldownSeconds: Number(skillTimingSs13[setup.name]?.cooldown) || 0, mobility: skillTagsWithSupportChanges(setup.tags || [], setup).has("Mobility") }).cooldownSeconds || 0;
        const period = Math.max(event.intervalSeconds, cooldown);
        return { usesPerSecond: 1 / period, from: `triggered by ${trigger.support || "its Activation Medium"} every max(${round(event.intervalSeconds)} s, cooldown ${round(cooldown)} s)` };
      };
      for (const hit of skillHits.filter((item) => item.modeled && item.setupKey)) {
        countedKeys.add(hit.setupKey);
        const rate = hit.rate || {};
        const modeled = rate.usesPerSecond || 0;
        // A triggered skill whose hit model binds its uses to a standing Sentry / ground effect (Ice Bond: one use per 8 s) still casts at
        // every trigger; before its trigger is measured (the measuring pass) its modeled uses are not its casts.
        const trig = triggeredCasts(setupOf(hit.setupKey), hit);
        if (trig && trig.usesPerSecond > (rate.trigger ? modeled : 0)) add(hit.setupKey, hit.name, trig.usesPerSecond, trig.from);
        else add(hit.setupKey, hit.name, modeled, "modeled uses");
      }
      for (const dot of (skillDots || []).filter((item) => item.modeled && item.setupKey && !countedKeys.has(item.setupKey))) { countedKeys.add(dot.setupKey); add(dot.setupKey, dot.name, dot.applicationsPerSecond || 0, "DoT applications"); }
      for (const setup of setups) {
        if (!setup?.setupKey || countedKeys.has(setup.setupKey) || setup.enabled === false || !activeNames.has(setup.name) || setup.role === "aura" || setup.role === "support") continue;
        const trig = triggeredCasts(setup, null);
        if (!trig) continue;
        countedKeys.add(setup.setupKey);
        add(setup.setupKey, setup.name, trig.usesPerSecond, trig.from);
      }
      facts.fireColdCastsPerSecond = sources.reduce((total, item) => total + item.usesPerSecond * item.energyPerUse, 0);
      facts.fusionEnergySources = sources;
    }
    // Ash (legendary audit batch 7: "Every N time(s) a Fire Skill is cast, gains Ash"): the active Fire skills' casts per second.
    {
      const fire = (setupKey) => (setups.find((setup) => setup.setupKey === setupKey)?.tags || []).includes("Fire");
      const hitKeys = new Set();
      let casts = activeNames.has("Scorching Beam") ? beamCastRate.castsPerSecond || 0 : 0;
      for (const hit of skillHits.filter((item) => item.modeled && fire(item.setupKey))) { hitKeys.add(hit.setupKey); casts += hit.rate?.usesPerSecond || 0; }
      for (const dot of (skillDots || []).filter((item) => item.modeled && !hitKeys.has(item.setupKey) && fire(item.setupKey))) casts += dot.applicationsPerSecond || 0;
      facts.fireCastsPerSecond = casts;
    }
    // Frantic Shadow (legendary audit batch 7: "N% chance to gain +X% Attack Speed for T s when Shadows hit enemies"): the Shadows'
    // hits per second (each Shadow Strike use's Shadow weight × uses per second).
    facts.shadowHitsPerSecond = skillHits.filter((hit) => hit.modeled && hit.shadows?.weight > 0).reduce((sum, hit) => sum + hit.shadows.weight * (hit.rate?.usesPerSecond || 0), 0);
    // Youga – Spacetime Illusion (hero trait audit B4): the Main Skill's own cast rate, every cast per second (your skills' uses
    // with the Illusion's and Spell Burst's, the beam's casts, modeled skill DoTs' applications) and the increased Cast Speed.
    // Erika (hero trait audit B5): the Main Skill's crit chance (Charging Tail, Feline Fury) and the Vendetta cycle (Incisive).
    if (erikaRates) {
      const mainHit = skillHits.find((hit) => hit.modeled && hit.setupKey === resolvedMain?.setupKey) || null;
      const mainCrit = mainHit ? hitCritChances(mainHit) : null;
      const vendetta = triggerSkills.find((trigger) => trigger.setupKey && /^trait:/.test(trigger.setupKey)) || triggerSkills[0] || null;
      // Feline Fury's rolls read Vendetta's own crit (G2; src/vendetta-model.js vendettaCritChances), the Main Skill's as before for the rest.
      const crit = vendetta?.modeled && vendetta.erika?.crit ? vendetta.erika.crit : mainCrit;
      facts.erika = {
        mainCritChancePercent: mainCrit ? mainCrit.effective : 0,
        // Wild Lightning (296792512: node 114 from attr 41 Σ increased, re-read at every read) on the combat Movement Speed: the held
        // conditional lines this pass added after the line resolver (conditionalMovementSpeed), which Feline Figure reads before it.
        ...(lineConditionState.felineFigure?.active ? { movementSpeedConditionalPercent: lineConditionState.movementSpeedConditional?.percent || 0 } : {}),
        vendetta: vendetta ? (vendetta.modeled ? { modeled: true, cycleSeconds: vendetta.rate.cycleSeconds, sequenceSeconds: vendetta.rate.sequenceSeconds, repeatTimes: vendetta.rate.repeatTimes, critEffectivePercent: crit?.effective ?? 0, critRawPercent: crit?.raw ?? 0 } : { modeled: false, reason: vendetta.inactiveReason || null }) : null
      };
    }
    if (yougaIllusionRates && yougaIllusionFacts) {
      const hitKeys = new Set();
      let casts = activeNames.has("Scorching Beam") ? beamCastRate.castsPerSecond || 0 : 0;
      for (const hit of skillHits.filter((item) => item.modeled)) { hitKeys.add(hit.setupKey); casts += hit.rate?.usesPerSecond || 0; }
      for (const dot of (skillDots || []).filter((item) => item.modeled && !hitKeys.has(item.setupKey))) casts += dot.applicationsPerSecond || 0;
      facts.youga = { ...yougaIllusionFacts, castsPerSecond: casts };
    }
    // Sage (hero trait audit B8): the Reaps per second Sword Lily Leaf reads (Husk reads facts.critHitsPerSecond).
    if (sageRates) {
      const reapSources = damagePaths?.sustained?.reaping?.sources || theoretical.combat.reaping?.sources || [];
      facts.sage = { reapsPerSecond: reapSources.reduce((sum, source) => sum + (source.reapsPerSecond || 0), 0) };
    }
    // Thornfield: Sacrifice: every Reap of yours (trigger 1000032), the sources' Reaps per second.
    if (sacrificeRates) {
      const reapSources = damagePaths?.sustained?.reaping?.sources || theoretical.combat.reaping?.sources || [];
      facts.reapsPerSecond = reapSources.reduce((sum, source) => sum + (source.reapsPerSecond || 0), 0);
    }
    // Abyssal King Soul's Movement Speed (record 118504, trigger 1000032): your own Reaps per second, the follower's left out (they fire no line of yours).
    if (reapRecentRates || blurLossRates) {
      const reapSources = damagePaths?.sustained?.reaping?.sources || theoretical.combat.reaping?.sources || [];
      // (The Ignite path's sources carry their rate as minimum.triggersPerSecond, the damage paths' as reapsPerSecond.)
      const ownRates = reapSources.filter((source) => !source.follower && source.holder !== "follower").map((source) => Number(source.reapsPerSecond ?? source.minimum?.triggersPerSecond) || 0).filter((rate) => rate > 0);
      facts.ownReapsPerSecond = ownRates.reduce((sum, rate) => sum + rate, 0);
      // The Blur removers' opening (src/blur-effects.js): your first Reap, read as one interval of your fastest Reap source in (provisional), and
      // the Wilt stacks a second ("Gains Blur per N stacks of Wilt inflicted").
      // The Main Skill's first cast (Stab In The Back's first removal): its DoT's first application (one interval in without a set one), else its hit's.
      const mainDotSource = blurLossLines.stab ? skillDotSources.find((source) => source.setupKey === resolvedMain?.setupKey) : null;
      const mainCastRate = mainDotSource ? dotCastsPerSecond(mainDotSource) : 0;
      const firstMainCastSeconds = mainDotSource ? (dotFirstApplication(mainDotSource) ?? (mainCastRate > 0 ? 1 / mainCastRate : null)) : blurLossLines.stab ? modeledSkillHits.find((hit) => hit.setupKey === resolvedMain?.setupKey)?.rate?.firstUseSeconds ?? null : null;
      if (blurLossRates) facts.blurLoss = { firstOwnReapSeconds: ownRates.length ? 1 / Math.max(...ownRates) : null, wiltSuccessesPerSecond: ailments.wilt?.modeled ? ailments.wilt.combat?.successesPerSecond || 0 : 0, ...(Number.isFinite(firstMainCastSeconds) ? { firstMainCastSeconds } : {}) };
    }
    // Carino (hero trait audit B9): every modeled Projectile skill's uses per second (one ammo per cast, Q-H8), measured without the
    // ammo factor (this pass applies none).
    if (rehanRates) facts.rehan = measureRehanUses();
    if (governanceRates) facts.governanceStacks = yougaUltimateOne?.governanceStacks || 0;
    const mobilityLines = mobilityCooldownLines(modifierTexts);
    if (mobilityLines.length) facts.mobilityCooldownLines = mobilityLines;
    // Rosa – Unsullied Blade (hero trait audit B11): the non-Channeled Attack uses per second (Mystic Mercury's Pts, the Realm's Mana)
    // and their Elemental hit damage per second by type (Mercury Baptism's record and its Infiltration), measured without the Realm.
    // Game records 408551264, 581621760: both open on trigger 1000074 alone, a player's use (triggered uses are 1000060; chunk 1 note).
    if (rosaRates) {
      const rosa = { attackUses: 0, elementalByType: { Fire: 0, Cold: 0, Lightning: 0 } };
      for (const hit of skillHits.filter((item) => item.modeled)) {
        const tags = new Set(setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || []);
        const kind = hit.profile?.useModel?.kind;
        if (!tags.has("Attack") || tags.has("Channeled") || kind === "channel" || kind === "channel-release") continue;
        rosa.attackUses += Number.isFinite(hit.rate?.playerUsesPerSecond) ? hit.rate.playerUsesPerSecond : hit.rate?.usesPerSecond || 0;
        const total = (hit.components || []).reduce((sum, component) => sum + (Number(component.perUse) || 0), 0);
        for (const component of hit.components || []) if (component.type in rosa.elementalByType && total > 0) rosa.elementalByType[component.type] += (hit.combat?.dps || 0) * (Number(component.perUse) || 0) / total;
      }
      facts.rosa = rosa;
    }
    // Bing (hero trait audit B12): the Main Skill's crit chance (Big Bang Pack's Spare Bombs) and Attack Speed bonus (the badge), its
    // uses per second (Flash of Brilliance) and Spell Burst activations (Inspiration Overflow), and whether it can activate Spell Burst
    // (Ingenuity Overload), measured without the Overload casts (this pass applies none).
    if (bingRates) {
      const mainHit = skillHits.find((hit) => hit.setupKey && hit.setupKey === resolvedMain?.setupKey) || null;
      facts.bing = {
        bombCritChance: mainHit ? Math.max(0, Math.min(100, mainHit.crit?.chancePercent || 0)) / 100 : null, bombBonusFactor: mainHit?.rate?.bombs?.bonusFactor ?? null,
        main: mainHit ? { name: mainHit.name, usesPerSecond: mainHit.rate?.usesPerSecond || 0, canSpellBurst: !mainHit.rate?.overloadBurstBlock && Boolean(mainHit.modeled), spellBurstBlock: mainHit.modeled ? mainHit.rate?.overloadBurstBlock || null : mainHit.inactiveReason || "it deals no modeled hit",
          burstActivationsPerSecond: mainHit.rate?.spellBurst?.activationsPerSecond || 0, burstStacks: mainHit.rate?.spellBurst?.maxSpellBurst || 0 } : null,
        // Mind Domain's Whimsy from 0 on the loop (census C3): your first Spell hit and the Spell hits' keys, which the Whimsy's timed part reaches.
        firstSpellHitSeconds: (() => { const firsts = skillHits.filter((hit) => hit.modeled && (hit.profile?.tags || []).includes("Spell")).map((hit) => hit.rate?.firstUseSeconds).filter(Number.isFinite); return firsts.length ? Math.min(...firsts) : null; })(),
        spellHitKeys: skillHits.filter((hit) => hit.modeled && (hit.profile?.tags || []).includes("Spell")).map((hit) => hit.key)
      };
    }
    if (carinoRates) facts.carino = { projectileUsesPerSecond: skillHits.filter((hit) => hit.modeled && (setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || []).includes("Projectile")).reduce((sum, hit) => sum + (hit.rate?.usesPerSecond || 0), 0) };
    // Consumption cores (src/consumption-procs.js): the Main Skill's cast rate and the event rates their stack gains read.
    // True Flame Immolation (src/true-flame-blessing-cycle.js): its casts per second and its own Cooldown Recovery Speed, which set the
    // Blessing cycle the second pass holds.
    if (barrierBuffRates) {
      // Each Guard's channel uses: a hit's, a damage-over-time channel's applications, the Scorching Beam's casts (a hero trait's slot has none: no gain read).
      facts.guardUses = Object.fromEntries(barrierSources.flatMap(({ setupKey }) => {
        const name = setups.find((setup) => setup.setupKey === setupKey)?.name;
        const uses = name === "Scorching Beam" ? beamCastRate.castsPerSecond : skillHits.find((item) => item.modeled && item.setupKey === setupKey)?.rate?.usesPerSecond ?? (skillDots || []).find((item) => item.modeled && item.setupKey === setupKey)?.applicationsPerSecond;
        return uses > 0 ? [[setupKey, uses]] : [];
      }));
      // Its casts beyond the necklace's own (Spell Burst's automatic ones, an Ingenuity Overload's) do not each have a Barrier of their own.
      const burst = skillHits.find((item) => item.modeled && item.itemMainSkill?.kind === "barrierBurst" && item.rate?.usesPerSecond > 0), summary = burst?.itemMainSkill;
      const walk = summary ? barrierBurstCastRate({ sources: summary.barrierSources.filter((item) => item.active), cooldownSeconds: summary.cooldownSeconds, damageEverySeconds: summary.damageEverySeconds }) : null;
      if (walk) facts.barrierBurst = { sources: summary.barrierSources, heldShare: walk.heldShare, autoShare: Math.max(0, 1 - summary.usesPerSecond / burst.rate.usesPerSecond) };
    }
    if (areaDebuffRates) {
      facts.areaDebuffs = setups.filter((setup) => setup.enabled !== false && activeNames.has(setup.name)).flatMap((setup) => {
        const dot = (skillDots || []).find((item) => item.modeled && item.setupKey === setup.setupKey && item.applicationsPerSecond > 0);
        if (!dot) return [];
        const intervalSeconds = 1 / dot.applicationsPerSecond, hit = skillHits.find((item) => item.modeled && item.setupKey === setup.setupKey);
        const cast = { setupKey: setup.setupKey, name: setup.name, intervalSeconds, firstSeconds: dot.firstApplicationSeconds ?? hit?.rate?.firstUseSeconds ?? intervalSeconds };
        const fan = (setup.supportEffects?.clauses || []).find((clause) => clause.condition === "terraCentre" && clause.recipe === EXTERMINATION_RECORD && clause.active);
        const bite = terraSupportCache.get(setup.setupKey)?.debuff;
        return [...(fan ? [{ ...cast, support: fan.support, percent: fan.value, type: null, lifeSeconds: EXTERMINATION_AREA_SECONDS }] : []),
          ...(bite ? [{ ...cast, ...bite, lifeSeconds: TERRA_LIFE_SECONDS * Math.max(0, 1 + (lineConditionState.skillEffectDurationPercent || 0) / 100) }] : [])];
      });
    }
    if (trueFlameSetup) {
      const flame = skillHits.find((hit) => hit.setupKey === trueFlameSetup.setupKey)?.itemMainSkill || null;
      facts.trueFlame = { castsPerSecond: flame?.usesPerSecond || 0, cooldownRecoveryPercent: flame?.cooldownRecoveryPercent ?? (hitRateFacts?.trueFlame?.cooldownRecoveryPercent ?? 0) };
    }
    const blessingEventFacts = (consumptionNeeds) => {
      const modeledHits = skillHits.filter((hit) => hit.modeled);
      const beamHits = activeNames.has("Scorching Beam") ? beamHitEvents(beamCastRate) : 0;
      const reapSources = damagePaths?.sustained?.reaping?.sources || theoretical.combat.reaping?.sources || [];
      return {
        mainUsesPerSecond: mainUsesPerSecond || 0,
        hitsPerSecond: beamHits + modeledHits.reduce((sum, hit) => sum + (hit.rate.hitsPerSecond || 0), 0),
        critHitsPerSecond: beamHits * Math.max(0, Math.min(100, beamCritical?.criticalChancePercent || 0)) / 100 + [...bySetup.values()].reduce((sum, item) => sum + item.critHitsPerSecond, 0),
        reapsPerSecond: reapSources.reduce((sum, source) => sum + (source.reapsPerSecond || 0), 0),
        wiltSuccessesPerSecond: ailments.wilt?.modeled ? ailments.wilt.combat?.successesPerSecond || 0 : 0,
        // What an Agility gain's record needs beside the totals (2026-12-10, src/consumption-procs.js recordRowRate), only for a build whose gains read it.
        ...(consumptionNeeds.has("nonCrit") ? { critEventsPerSecond: beamHits + modeledHits.reduce((sum, hit) => sum + (Number(hit.rate.critEventsPerSecond ?? hit.rate.hitsPerSecond) || 0), 0) } : {}),
        ...(consumptionNeeds.has("tags") ? { hitsByTag: (() => { const out = {}; for (const hit of modeledHits) for (const tag of new Set(setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || [])) out[tag] = (out[tag] || 0) + (hit.rate.hitsPerSecond || 0); if (beamHits) for (const tag of new Set(setups.find((setup) => setup.name === "Scorching Beam")?.tags || [])) out[tag] = (out[tag] || 0) + beamHits; return out; })() } : {}),
        ...(consumptionNeeds.has("dot") ? { dotTicksPerSecond: ownEventSources.dot ? 30 : 0 } : {}),
        // The Regain pools (src/regain-model.js) a Regain spend reads (W10 step 4a, src/consumption-procs.js regainAgilitySpend).
        // A Regain lands on a hit event: a cast's hits land together, a channel's one per step, an area's one per tick of each part ("N ticks
        // (every X s over Y s)", the parse of src/tick-plain-skills.js areaEffects), a Combo cycle's one per step (the tick engine's hit records);
        // the beam's casts included.
        ...(lineConditionState.consumption.regainSpend || consumptionNeeds.has("regain") ? { regainPools: Object.fromEntries(Object.values(lineEffects.combat?.regain?.pools || {}).map((pool) => [pool.key, { active: Boolean(pool.active), ratePerSecond: Number(pool.ratePerSecond) || 0 }])),
          hitEventsPerSecond: beamHits + modeledHits.reduce((sum, hit) => {
            const uses = Number(hit.rate.usesPerSecond) || 0, model = String(hit.rate.useModel || "");
            const perUse = hit.rate.terraDurationSeconds > 0 ? (hit.components || []).reduce((total, component) => total + (Number(String(component.hitsDetail ?? "").match(/^([\d.]+) ticks \(every [\d.]+ s over [\d.]+ s\)/)?.[1]) || 1), 0)
              : /^channel \(/.test(model) ? Number(hit.rate.hitsPerUse) || 1 : model === "combo cycle" ? hit.profile?.cycle?.steps?.length || 1 : 1;
            return sum + uses * perUse;
          }, 0) } : {})
      };
    };
    if (consumptionCores) facts.consumption = blessingEventFacts(new Set(lineConditionState.consumption.agilityNeeds || []));
    // Repentance (src/repentance.js): the same facts for every Blessing's gains, your own Reaps and your first hit or DoT application.
    if (repentanceNeeds) {
      const reaps = damagePaths?.sustained?.reaping?.sources || theoretical.combat.reaping?.sources || [];
      const firsts = [...(activeNames.has("Scorching Beam") ? [0] : []), ...skillHits.filter((hit) => hit.modeled && hit.rate?.hitsPerSecond > 0).map((hit) => hit.rate.firstUseSeconds), ...(skillDots || []).filter((dot) => dot.modeled && dot.applicationsPerSecond > 0).map((dot) => dot.firstApplicationSeconds)].filter(Number.isFinite);
      facts.blessingGains = { ...blessingEventFacts(repentanceNeeds), ownReapsPerSecond: reaps.filter((source) => !source.follower && source.holder !== "follower").reduce((sum, source) => sum + (Number(source.reapsPerSecond ?? source.minimum?.triggersPerSecond) || 0), 0), firstDamageSeconds: firsts.length ? Math.max(0, Math.min(...firsts)) : null };
    }
    // Chunk 12: what the derived level lines and the Blur Rating lines read, resolved after them on this pass.
    // Life sealed is clamped at 100% (Rosa bug report check 2026-12-07, item 1's side finding): the Auras' summed seal can pass 100% in the
    // planner (every Aura stays counted, user decision 2026-10-21) where the game refuses an Aura past the cap (open question mana-seal-over-100),
    // and Phantom's "For every 16% Life Sealed when at Full Mana, Main Skill's level +1" (record 183539, node 119 from source 37) gave +12 at a
    // 203% seal; source 37's own cap is not traced.
    if (firstPassFacts) {
      facts.levelFacts = { resistances: Object.fromEntries((resistances.entries || []).map((entry) => [entry.element, { total: entry.total, effective: entry.effective }])), lifeSealedPercent: Math.min(100, Math.max(0, 100 - (aura.lifeRemainingPercent ?? 100))), fullMana: (aura.manaRemainingPercent ?? 100) >= FULL_MANA_AT_LEAST_PERCENT };
      facts.blurHeld = blurEffects.active ? { rating: blurEffects.rating * (blurEffects.ratingShare ?? blurEffects.heldShare ?? 1), effectPercent: blurEffects.effectPercent || 0, ...(blurEffects.heldShare != null ? { heldShare: blurEffects.heldShare } : {}), ...(blurEffects.ratingShare != null ? { ratingShare: blurEffects.ratingShare } : {}) } : null;
    }
    if (resourceRates) facts.resource = measureResourceUses(facts.pressInputs?.skills || []);
    // The consumption settles at the second pass's own uses (settleConsumeUses): a build whose consumption feeds its own use rate (the
    // Vorax neck's Attack Speed per Life consumed) is computed again on its final uses until they stop moving; every other build returns
    // the first second pass unchanged.
    const runPass = (passFacts, settling) => calculatePlannerOnce(input, conditionOverrides, settling ? { skipVariation: true, debuffHitRates: rates, hitRateFacts: passFacts, deferDisplayTail: true, turnPasses } : { skipVariation: requestedSkipVariation, debuffHitRates: rates, hitRateFacts: passFacts, deferDisplayTail, turnPasses });
    // A held skill (Config tab, Skill use: Hold) is pressed every heldPressInterval(A) (whole frames of its held action) with A its own FINAL use time (the second pass's hit,
    // which holds what the measuring pass does not: the Realm of Mercury's +20% on Rosa), so the second pass runs again on that A until the
    // whole frames stop moving (settleHeldUse); a build with no Hold runs as before.
    return settleConsumeUses(facts, facts.pressInputs?.held ? (passFacts, settling) => settleHeldUse(facts, passFacts, settling, runPass) : runPass, { fullTail: !requestedSkipVariation && !deferDisplayTail, tailLater });
  }
  // Skills an item (or a support) triggers whose value the calculation reads at their level (user decision 2026-11-16, itemSkillLevel): the
  // level-line badges count them as users (src/line-coverage.js). Listed only when the build has one, so other results stay as they were.
  const itemTriggeredEntry = (kind, name, levels, trigger, fixedLevel) => ({ kind, name, tags: [...(catalogSkillsByName.get(name)?.tags || [])], baseLevel: levels.baseLevel ?? levels.level, addedLevels: levels.addedLevels ?? 0, effectiveLevel: levels.effectiveLevel ?? levels.level, fixedLevel: Boolean(fixedLevel), source: trigger?.source ?? null, text: trigger?.text ?? null });
  const itemTriggeredSkills = [
    ...itemTriggerSources.filter((source) => source.setup?.levelBonusSources && skillHits.some((hit) => hit.setupKey === source.setupKey && hit.modeled)).map((source) => itemTriggeredEntry("hit", source.setup.name, source.setup, source.itemTrigger, source.setup.fixedLevel)),
    ...skillDotSources.filter((source) => source.itemTrigger && (skillDots || []).some((dot) => dot.setupKey === source.setupKey)).map((source) => itemTriggeredEntry("dot", source.setup.name, source.setup, source.itemTrigger, source.setup.fixedLevel)),
    ...(gearAimSetup && aim.active ? [itemTriggeredEntry("aim", "Aim", gearAimSetup, { source: gearAim.line.source, text: gearAim.line.text }, gearAimSetup.fixedLevel)] : []),
    ...(permafrostLevels && (skillDots || []).some((dot) => String(dot.setupKey || "").startsWith("permafrost-terra:")) ? [{ ...itemTriggeredEntry("dot", "Frost Terra", permafrostLevels, { source: "Ice Lances: Permafrost (Noble)", text: null }, false), tags: [...(permafrostBase?.tags || [])] }] : []),
    ...(empowerEffects.entries || []).filter((entry) => entry.item && entry.active && !entry.superseded).map((entry) => itemTriggeredEntry(entry.kind === "warcry" ? "warcry" : "empower", entry.skill, entry, entry.item, isFixedLevelTriggerLine({ origin: "gear", text: entry.item.text }))),
    ...(mechanics.curses.active || []).filter((curse) => curse.cast && (curseTakenEffect(curse.name) || ["Entangled Pain", "Scorch"].includes(curse.name))).map((curse) => itemTriggeredEntry("curse", curse.name, curse, curse, isFixedLevelTriggerLine(curse)))
  ];
  const { effectivePacts: _effectivePacts, ...pactLimitsSummary } = pactLimits;
  // The follower's Affliction lines (Catalyst) take their badge from what they change: In calc where the rating would differ without them,
  // No DPS effect where the dummy's Affliction is already at 100 (or pinned there) without them.
  if (followerAffliction.lines.length) {
    const without = afflictionRating ? resolveAfflictionRating(theoretical, { less: followerAffliction.perSecond, peek: true }) : null;
    const status = !(followerAffliction.perSecond > 0) ? { status: "No DPS effect", reason: followerAffliction.reason }
      : !afflictionRating ? { status: "No DPS effect", reason: "the Config tab sets the dummy's Affliction by hand (manual mode)" }
      : conditions.affliction === false ? { status: "No DPS effect", reason: `${followerAffliction.reason}; no damage of yours reads the dummy's Affliction` }
      : without && Math.abs(without.rating - afflictionRating.rating) < 1e-9 ? { status: "No DPS effect", reason: `${followerAffliction.reason}; the dummy's Affliction is ${Math.round(afflictionRating.rating * 100) / 100} without it (${initialAffliction?.status === "In calc" ? "the first infliction sets it to 100" : "your own rate fills it"}), so it changes nothing here` }
      : { status: "In calc", reason: `${followerAffliction.reason}; the dummy's Affliction ${Math.round((without?.rating ?? 0) * 100) / 100} → ${Math.round(afflictionRating.rating * 100) / 100}` };
    for (const item of followerAffliction.lines) Object.assign(item.entry, status);
  }
  // A Mobility press that moves you breaks standing still (src/standing-still-break.js): what it takes off on this build (the readers), for the
  // exclusive group "Mobility presses while standing still" and the Config tab. Only on a build with such a break.
  const standStillSummary = lineConditionState.standStillBreak ? {
    ...lineConditionState.standStillBreak,
    ...(standStillMix?.after ? { afterSeconds: standStillMix.after.seconds, afterSource: standStillMix.after.source, afterText: standStillMix.after.text } : {}),
    ...(standStillMix?.shares ? { shares: standStillMix.shares } : {}),
    sources: (standStillMix?.sources || []).map(({ part, ...rest }) => rest),
    readers: (standStillMix?.sources || []).filter((source) => source.factor < 1 - 1e-12).map((source) => `${source.name}: ×${Math.round(source.ratioPress * 1e4) / 1e4} in a press (${Math.round(source.pressShare * 1e6) / 1e4}% of the time), ×${Math.round(source.ratioAfter * 1e4) / 1e4} on the way back (${Math.round(source.afterShare * 1e6) / 1e4}%): sustained ×${Math.round(source.factor * 1e6) / 1e6}`)
  } : null;
  // Supports granted in turns: what each turn grants on this build, read from that turn's own pass (the badges, the granted-supports list).
  const rotatingSummary = rotation ? (() => {
    const passes = [null, ...(rotatingMix?.passes || [])];
    const turns = rotation.turns.map((turn, index) => {
      const supports = passes[index]?.activation?.setups?.find((setup) => setup.setupKey === resolvedMain?.setupKey)?.supports || resolvedMain?.supports || [];
      return { index, share: turn.share, sustainedDps: index ? passes[index]?.damagePaths?.sustained?.totalDps ?? null : firstTurnSustained, supports: turn.grants.map((grant) => {
        const entry = supports.find((support) => support.name === grant.name), own = entry?.rotating && !entry.incompatible;
        const reason = !resolvedMain ? "no Main Skill in Active slot 1" : !rotatingSetup ? `${resolvedMain.name} is off` : !catalogSupportsByName.has(grant.name) ? "not a known support" : entry?.incompatible ? `cannot support ${resolvedMain.name} in game (${supportRuleText(catalogSupportsByName.get(grant.name))})` : own ? null : "another copy at least as high supports the Main Skill";
        return { name: grant.name, level: grant.level, effectiveLevel: own ? entry.effectiveLevel : null, source: grant.source, text: grant.text, on: turnText(grant), applied: Boolean(own && rotatingSetup), ...(reason ? { reason } : {}) };
      }) };
    });
    const reasons = [...new Set(turns.flatMap((turn) => turn.supports.filter((support) => support.reason).map((support) => `${support.name}: ${support.reason}`)))];
    return rememberTurnPlanners({ setupKey: resolvedMain?.setupKey ?? null, skill: resolvedMain?.name ?? null, active: turns.some((turn) => turn.supports.some((support) => support.applied)), cycleSeconds: rotation.cycleSeconds, lines: rotation.lines.map(({ text, source, seconds }) => ({ text, source, seconds })), turns, ...(reasons.length ? { reason: reasons.join("; ") } : {}) }, passes);
  })() : null;
  const result = { ...(copies.groups.length ? { summonCopies: copies.groups } : {}), ...(rotatingSummary ? { rotatingSupports: rotatingSummary } : {}), ...(standStillSummary ? { standStillBreak: standStillSummary } : {}), ...(chargingArmor ? { followerChargingArmor: chargingArmor } : {}), ...(offHandBlock?.stored ? { offHandBlocked: { mainHand: offHandBlock.mainHand.name, stored: offHandBlock.stored.name, reason: `${offHandBlock.stored.name} kept in Weapon 2 but not counted: Weapon 1 (${offHandBlock.mainHand.name}) is two-handed` } } : {}), ...(skillHitDebuffs.entries.length ? { skillHitDebuffs: skillHitDebuffs.entries } : {}), ...(heartOfTheStorm ? { heartOfTheStorm: (({ lines, ...rest }) => ({ ...rest, lines: lines.map((line) => line.text) }))(heartOfTheStorm) } : {}), ...(returnChance ? { projectileReturnChance: returnChance } : {}), ...((() => { const readers = [...(heartOfTheStorm?.readsDistance ? ["Heart of the Storm"] : []), ...(lineConditionState.carino?.returning?.readsDistance && lineConditionState.carino.returning.on ? ["Evil Ouroboros"] : [])]; return readers.length ? { standingDistanceReaders: readers } : {}; })()), pressRotation: pressRotationState ? { assumptions: pressRotationState.assumptions, bySetup: Object.fromEntries(pressRotationState.bySetup) } : null, state, playerBuffs, playerMoveSpeed: lineConditionState.playerMoveSpeed || null, prophecyOfRevelation, minionAilmentTypes, ...(minionFrostbite ? { minionFrostbite: (({ schedules, types, ...rest }) => rest)(minionFrostbite) } : {}), beamTypedTypes: [...new Set(beamTypedAdded.flatMap((part) => part.chain))], levelFacts: hitRateFacts?.levelFacts || null,pactLimits: pactLimitsSummary, moduleProtocols: moduleProtocols.modules, coreCopies: { active: Object.fromEntries([...coreCopies.active].map(([name, copy]) => [name, { kind: copy.kind, source: copy.source, label: copy.label }])), duplicates: coreCopies.duplicates.map(({ name, kind, source, activeFrom, affix, lines, slot, slateId }) => ({ name, kind, source, activeFrom, affix: affix ?? null, lines: lines ?? null, slot: slot ?? null, slateId: slateId ?? null })) }, damageTypeRestriction, enemyDebuffCores, weaponToSpells, critNumbedBuffs, periodicBurst, hitRateFacts, modifierTexts, lineEffects, follower: lineEffects.follower, mechanics: mechanicsSummary, supportEffects, afflictionRating, initialAffliction, cataclysmAilments: cataclysmAilments.setups, afflictionFireHits: { state: afflictionFireState, bySetup: { ...Object.fromEntries(skillHits.filter((hit) => hit.setupKey).map((hit) => { const setup = setups.find((item) => item.setupKey === hit.setupKey); return [hit.setupKey, setup ? afflictionFireHitLines(afflictionFireState, { ownAdditionalPercent: cataclysmEffectPercent(setup), label: setup.name }).entries : []]; })), ...(beamAfflictionFire?.entries.length && main?.setupKey ? { [main.setupKey]: beamAfflictionFire.entries } : {}) }, ...(beamAfflictionFire?.entries.length ? { beam: { setupKey: main?.setupKey ?? null, entries: beamAfflictionFire.entries, typedParts: beamTypedParts.some((part) => part.added?.min > 0 || part.added?.max > 0) } } : {}) }, ailments, igniteAppliers, igniteAttemptsPerSecond, skillDots, skillHits, triggerSkills, minions, minionCores: { commanderGambit, spiritMagiLimit, darkGate: lineConditionState.darkGate, bond: { canObtain: minionBond.canObtain, maxStacks: minionBond.maxStacks, intervalSeconds: minionBond.intervalSeconds, prebuilt: minionBond.prebuilt, any: minionBond.any, lineCounts: Object.fromEntries(Object.entries(minionBond.sources).map(([key, list]) => [key, list.length])) }, summonCastSpeed: minionSummonCast, overlyModified, isomorphicArms: isomorphicArms ? { weapon: isomorphicArms.weapon, read: isomorphicArms.read || [], unread: isomorphicArms.unread, lines: isomorphicArms.lines.length, reason: isomorphicArms.reason } : null, comradeship: comradeship ? { belt: comradeship.belt, read: comradeship.read, unread: comradeship.unread, ...(comradeship.neutral?.length ? { neutral: comradeship.neutral } : {}), lines: comradeship.lines.length, reason: comradeship.reason } : null, command: minionCommand ? { perSecond: minionCommand.perSecond, returnPerSecond: minionCommand.returnPerSecond, returnPerPoint: minionCommand.returnPerPoint, full: minionCommand.full, points: minionCommand.points, value: minionCommand.value, sources: minionCommand.sources.map((item) => item.source), gated: minionCommand.gated || [] } : null }, weaponAttack, damageSources, mainSkill: resolvedMain, timedDotLayers, fullLife, damagePaths, dummyRecount, firesAllure, lowResources, resistances, curseLimit, resolvedSlates: slate.setup.slates, netherKingAuthority: slate.setup.netherKingAuthority || null, blessings, aim, block, barrierSources, blurSources, blurEffects, effectiveTargetFireResistancePercent: damageCombat.targetFireResistancePercent, ...(ignitedResistance.lines.length ? { ignitedFireResistance: { applies: ignitedResistance.applies, ignited: ignitedResistance.ignited, reading: ignitedResistance.reading, multiplier: ignitedResistance.multiplier, unmultipliedPercent: ignitedResistance.unmultipliedPercent, dotPercent: ignitedResistance.dotPercent, hitPercent: ignitedResistance.hitPercent, capped: ignitedResistance.capped } } : {}), coreTalents, murmursTideEffectPercent, seaFoamNocturne, tideEffectFactor, singWithTheTide, danceOfTheDeep, windStalker, yougaUltimateOne: yougaPlainState(yougaUltimateOne), mark, pureHeart: pureHeartWithPresses(pureHeart, hitRateFacts?.pressInputs?.skills), activationMediumTerra, cycleResist, ...(reapTriggeredCasts ? { reapTriggeredCasts } : {}), illOmen, tangles, miraculousGain, igniteIllOmen, windRhythmTerra: Object.fromEntries([...windRhythmTerra].filter(([, value]) => value)), dotTriggers: Object.fromEntries([...dotTriggers].filter(([, value]) => value)), empowerEffects, defensiveBuffs, ...(terrainCurses.length ? { terrainCurses, curseState: { share: curseState.share, terrainOnly: curseState.terrainOnly } } : {}), heroMemories, support, townSupportPrediction, talentSlate, equipment, pact, activation, aura, igniteLimit, igniteRecipe: ignitePatchSummary(ignitePatch), skillLevelFactor, sourceDamageMultiplier, theoretical, directHit, beamCastRate, beamCritical, beamAddedDamage, nativeHitCycle, bardDelivery, beamDelivery, combatProjection, recountFiveSeconds, recountOpening, recountVariation, configured, conditions, ...(auraAllies.derived && safetyInNumbersActive ? { auraAllies } : {}), ...(itemTriggeredSkills.length ? { itemTriggeredSkills } : {}), ...(ignitedFirePenetration ? { ignitedFirePenetration } : {}), ...(ignitedFireInfiltration ? { ignitedFireInfiltration } : {}), ...(beamAilmentCrit && activeNames.has("Scorching Beam") ? { beamAilmentCrit } : {}), ...(heroTraitSlot ? { heroTraitSlot: { heroId: heroTraitSlot.heroId, skill: heroTraitSlot.skill, stone: heroTraitSlot.stone, tags: heroTraitSlot.tags, support: heroTraitSlot.supportName, baseLevel: heroTraitSlot.support?.baseLevel ?? null, effectiveLevel: heroTraitSlot.support?.effectiveLevel ?? null, fits: heroTraitSlot.fits, active: heroTraitSlot.active, reason: heroTraitSlot.reason, barrierHeld: Boolean(heroTraitSlot.barrierHeld), barrierReaders: heroTraitSlot.barrierReaders || [] } } : {}), warnings: [...new Set(warnings)] };
  // A second pass of a build whose consumption the hit pass measured: its consume uses again, on its own final hits (settleConsumeUses). With
  // Disarmed (Ritual of Offering, rehanPlayer) the player's Attack hits carry this pass's own use-rate factor and player-phase lines, which the
  // Rage cycle applies again to the rates it reads, so its Rehan facts stay the hit pass's (no fixture has it; the Disarmed uses are the
  // consumption's own, so the resource facts are re-measured).
  if (hitRateFacts?.resource) consumeRemeasures.set(result, { resource: measureResourceUses(hitRateFacts.pressInputs?.skills || []), ...(hitRateFacts.rehan ? { rehan: rehanPlayer ? hitRateFacts.rehan : measureRehanUses() } : {}) });
  // A comparison pass (deferDisplayTail, final pass only): the display-only tail runs later, on the winner only, from this pass's own
  // values (nothing it reads is reassigned after this point), and gives the planner a full pass would have returned: the two tail
  // fields in their places, and a tail warning where the full pass lists it (after the other recount estimates' warnings).
  if (deferDisplayTail && skipVariation && !probeDebuffHitRates) displayTails.set(result, () => {
    const before = shadowWarnings.length;
    const tail = { recountVariation: computeRecountVariation(), dummyRecount: computeDummyRecount() };
    const extra = shadowWarnings.slice(before);
    return { ...result, ...tail, ...(extra.length ? { warnings: [...new Set([...warnings.slice(0, shadowWarningsEnd), ...extra, ...warnings.slice(shadowWarningsEnd)])] } : {}) };
  });
  return result;
}
