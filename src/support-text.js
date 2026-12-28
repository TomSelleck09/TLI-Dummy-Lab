// A support's own text as the readers of ailment wordings take it: its stored effect lines and the progression table's base effect.
import { supportProgressionSs13 } from "./data/skills/support-progression-ss13.generated.js";

export const supportText = (support) => [...(support.effects || []), supportProgressionSs13[support.name]?.baseEffect || ""].join("\n");

const INFLICTS = /Inflicts (Frostbite|Numbed) when the supported skill deals Hit (\w+) Damage/gi;
/**
 * The ailments a summon's supports make its Minions inflict on every hit of the type ("Inflicts Numbed when the supported skill deals Hit Lightning
 * Damage", record 15846133: node 108, the chance +100 on "this skill", which the Minion skills carry; F4 of research/build-howling-gale-audit-2026-12-27.md).
 * They are the Minions' inflictions, at the Minions' own hits. { Frostbite: 100, Numbed: 100, sources } or null.
 */
export function summonInflictions(setups = []) {
  const out = { chances: {}, sources: [] };
  for (const setup of setups || []) if (setup && (setup.tags || []).includes("Summon")) for (const support of setup.supports || []) if (support?.enabled !== false)
    for (const match of supportText(support).matchAll(INFLICTS)) if (match[2] === (match[1] === "Numbed" ? "Lightning" : "Cold")) { out.chances[match[1]] = 100; out.sources.push(`${setup.name}: ${support.name}`); }
  return out.sources.length ? out : null;
}
