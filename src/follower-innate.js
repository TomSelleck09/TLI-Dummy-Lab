// What a follower has by itself (2026-12-30, user-approved; research/open-questions-client-2026-12-30.md question 4). Its NPC record (config_npc 5040010 to
// 5040041, one list on all 32) holds 19 affixes, and its creation puts them on it as it puts its letter affixes on (SS14 client 0x141fa58b0, 0x141d428e0:
// proven). Read from the generated list, so no number is typed here:
//   - +400% additional Attack Speed (649800) and +200% additional Cast Speed (106144): its use times (src/follower-model.js cadencePass), by the Split's
//     speed type (client 0x141f564d0, 0x141f55e80: proven). Not on a Warcry (a type of its own) nor an instant skill. Open question follower-attack-speed.
//   - +30% additional Trauma Reaping Duration (44313, attr 6008 on the Trauma tag): its own Reaps of a Trauma, yours included (the follower is the
//     reaper: src/follower-model.js followerReapSources).
// Not read, because nothing in the follower's model takes it:
//   - Ignite +30% additional Affliction effect (134892): the damage of its own Ignite is not modeled (it stands for the Ignited state only).
//   - +180% Melee and +50% Spell Skill Area (101010178, 101010603), Shadow tracking area (3174): its skills are read as reaching the dummy anyway.
//   - +20% Attack Speed while it Multistrikes (101010509): it has no Multistrike.
//   - Damage from main stats (817194112) and Damage Enhancement (283700064): both read fields nothing fills on a follower.
//   - Life regeneration, Movement Speed, Invincibility, immune to Numbed, the Sentry limit of 4 (it deploys one), Shock settling, the no-owner row.
import { followerInnateAffixes } from "./data/followers/follower-innate-affixes.generated.js";

const writesOf = (attr, mod) => followerInnateAffixes.flatMap((affix) => affix.writes).filter((write) => write.attr === attr && write.mod === mod);
const untagged = (attr) => Object.freeze(writesOf(attr, 4).filter((write) => !write.tags).map((write) => write.value));
/** Additional Speed percents by the Split's speed type; a type that is not here takes none. */
export const INNATE_ADDITIONAL_SPEED = Object.freeze({ "attack-speed": untagged(6001), "cast-speed": untagged(6002) });
const TRAUMA_TAG = 5100006;
/** Factor on the Reaping Duration of the follower's own Reaps, by the DoT they settle. */
export const INNATE_REAPING_DURATION = Object.freeze({ trauma: writesOf(6008, 4).filter((write) => write.tags?.length === 1 && write.tags[0] === TRAUMA_TAG).reduce((factor, write) => factor * (1 + write.value / 100), 1) });
