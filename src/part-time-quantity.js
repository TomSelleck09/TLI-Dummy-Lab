// Projectile Quantity you have for a share of the time (God of War's Blessing from Miraculous Gain, src/miraculous-gain.js). What it is worth is no line's
// value: a skill's own volley sets it (its falloff, its limits, the distance, the user's count), so the hit is computed again with it and takes the
// difference at its share, as one additional line. The windows and the tick loop read the same difference from engagement (`partTimeQuantity`, a timed part in
// src/planner.js). A skill whose landings on the dummy depend on its Skill Area (Thunderbolt Overload) takes the buff's Skill Area in the same state: its hit
// already holds the mean of both states' landings (src/thunderbolt-overload-landings.js areaStates), so only what else the projectiles move is a line there.
// Not read: ailments the added projectiles would inflict, and copies of a hit computed apart (Carino's Special Ammo).
import { calculateSkillHit } from "./skill-hit-model.js";
import { skillTagsWithSupportChanges } from "./support-compatibility.js";

// The same buff on a skill with landings: the hit with it (its Skill Area held, its projectiles in the lines) against the hit without it.
function withPartTimeLandings(hit, args, line, { quantity, share }, source, settleSetup) {
  const area = hit.landings.input.area, part = area.partTime.find((item) => item.part === "godOfWar");
  const state = (setup, on) => ({ ...setup, supportEffects: { ...setup.supportEffects, landingArea: { ...area, increasedPercent: area.increasedPercent + (on ? part?.percent || 0 : 0), partTime: area.partTime.filter((item) => item !== part) } } });
  const off = calculateSkillHit({ ...args, setup: state(args.setup, false) }), on = calculateSkillHit({ ...args, setup: state(settleSetup(args.setup), true), modifierTexts: [...args.modifierTexts, ...(quantity > 0 ? [line] : [])] });
  const ratio = (Number(on?.combat?.dps) || 0) / off.combat.dps, percent = (ratio - 1) * 100, rest = (off.combat.dps * (1 + (ratio - 1) * share) / hit.combat.dps - 1) * 100;
  if (Math.abs(percent) < 1e-7) return hit;
  const extra = { source, text: `${line.text} ${Math.round(share * 1000) / 10}% of the time, beside its landings (provisional)`, value: rest, townValue: 0 };
  const settled = Math.abs(rest) < 1e-7 ? hit : { ...calculateSkillHit({ ...args, profile: { ...args.profile, grantedAdditional: [...(args.profile.grantedAdditional || []), extra] } }), ...(hit.itemMainSkill ? { itemMainSkill: hit.itemMainSkill } : {}) };
  return { ...settled, partTimeQuantity: { source, quantity, skillAreaPercent: part?.percent || 0, ratio, percent, share } };
}

/**
 * @param {object} hit a hit as the planner computed it
 * @param {object} args the calculateSkillHit arguments it came from
 * @param {{ quantity: number, share: number }} state the projectiles while it is up, and its share of the time
 * @param {string} source its name on the hit's ledger
 * @param {(setup: object) => object} [settleSetup] the setup with a support that counts the added projectiles (Split Shot: Collaboration) settled again
 */
export function withPartTimeQuantity(hit, args, { quantity, share }, source, settleSetup = (setup) => setup) {
  const own = Number(hit?.combat?.dps) || 0, { setup, profile } = args;
  if (!(quantity > 0 || hit?.landings) || !(share > 0) || !(own > 0) || !skillTagsWithSupportChanges(profile?.tags || setup.tags || [], setup).has("Projectile")) return hit;
  const line = { text: `+${quantity} Projectile Quantity`, source, origin: "buff", multiplier: 1 };
  if (hit.landings) return withPartTimeLandings(hit, args, line, { quantity, share }, source, settleSetup);
  const more = calculateSkillHit({ ...args, setup: settleSetup(setup), modifierTexts: [...args.modifierTexts, line] });
  const ratio = (Number(more?.combat?.dps) || 0) / own, percent = (ratio - 1) * 100;
  if (Math.abs(percent) < 1e-7) return hit;
  const extra = { source, text: `${line.text} ${Math.round(share * 1000) / 10}% of the time: ×${Math.round(ratio * 1e4) / 1e4} while up (provisional)`, value: percent * share, townValue: 0 };
  return { ...calculateSkillHit({ ...args, profile: { ...profile, grantedAdditional: [...(profile.grantedAdditional || []), extra] } }),
    ...(hit.itemMainSkill ? { itemMainSkill: hit.itemMainSkill } : {}), partTimeQuantity: { source, quantity, ratio, percent, share } };
}
