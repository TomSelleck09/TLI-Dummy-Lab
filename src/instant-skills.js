// The instant skills: no attacking or casting action, so pressing one takes none of your time (scripts/build-instant-skills.mjs reads the Splits;
// SS14 client 0x142079a00). Read by the press rotation (src/press-schedule.js) and Selena's Bard Song (src/selena-leftover-traits.js).
import { instantSkillsSs14, instantSkillVariantsSs14 } from "./data/skills/instant-skills-ss14.generated.js";

/** Whether the setup's skill is instant, an enabled support's own Split first. */
export function isInstantSetup(setup) {
  const variants = instantSkillVariantsSs14[setup?.name];
  const picked = variants && (setup.supports || []).find((support) => support?.enabled !== false && Object.hasOwn(variants, support.name));
  return picked ? variants[picked.name].instant : Object.hasOwn(instantSkillsSs14, setup?.name ?? "");
}
