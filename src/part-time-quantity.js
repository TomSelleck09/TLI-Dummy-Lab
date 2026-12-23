// Projectile Quantity you have for a share of the time (God of War's Blessing from Miraculous Gain, src/miraculous-gain.js). What it is worth is no line's
// value: a skill's own volley sets it (its falloff, its limits, the distance, the user's count), so the hit is computed again with it and takes the
// difference at its share, as one additional line. The windows and the tick loop read the same difference from engagement (`partTimeQuantity`, a timed part in
// src/planner.js). Not read: ailments the added projectiles would inflict, and copies of a hit computed apart (Carino's Special Ammo).
import { calculateSkillHit } from "./skill-hit-model.js";
import { skillTagsWithSupportChanges } from "./support-compatibility.js";

/**
 * @param {object} hit a hit as the planner computed it
 * @param {object} args the calculateSkillHit arguments it came from
 * @param {{ quantity: number, share: number }} state the projectiles while it is up, and its share of the time
 * @param {string} source its name on the hit's ledger
 * @param {(setup: object) => object} [settleSetup] the setup with a support that counts the added projectiles (Split Shot: Collaboration) settled again
 */
export function withPartTimeQuantity(hit, args, { quantity, share }, source, settleSetup = (setup) => setup) {
  const own = Number(hit?.combat?.dps) || 0, { setup, profile } = args;
  if (!(quantity > 0) || !(share > 0) || !(own > 0) || !skillTagsWithSupportChanges(profile?.tags || setup.tags || [], setup).has("Projectile")) return hit;
  const line = { text: `+${quantity} Projectile Quantity`, source, origin: "buff", multiplier: 1 };
  const more = calculateSkillHit({ ...args, setup: settleSetup(setup), modifierTexts: [...args.modifierTexts, line] });
  const ratio = (Number(more?.combat?.dps) || 0) / own, percent = (ratio - 1) * 100;
  if (Math.abs(percent) < 1e-7) return hit;
  const extra = { source, text: `${line.text} ${Math.round(share * 1000) / 10}% of the time: ×${Math.round(ratio * 1e4) / 1e4} while up (provisional)`, value: percent * share, townValue: 0 };
  return { ...calculateSkillHit({ ...args, profile: { ...profile, grantedAdditional: [...(profile.grantedAdditional || []), extra] } }),
    ...(hit.itemMainSkill ? { itemMainSkill: hit.itemMainSkill } : {}), partTimeQuantity: { source, quantity, ratio, percent, share } };
}
