// Saved slates store their lines as text. Before 2026-11-01 the talent catalog carried reference data's wording, which drops the "+" on a
// non-whole value ("1.25% Energy Shield Regain"; game template "+$P1$%", research/talents-chunk3-2026-11-01.md F1). The catalog has
// its "+" back, so on load (src/planner-state.js normalizePlannerState) a saved line takes it too: the readers that want "+X" read
// the line, the slate editor finds its option, and the Max Active Divinity key matches. Only a clause the catalog signs changes;
// the value stays as saved, so a rolled line keeps its roll.
import { allProfessionTalentCatalogueSs13 } from "./data/talents/all-profession-trees-ss13.generated.js";

const mask = (text) => text.replace(/\d+(?:\.\d+)?/g, "#");
const SIGNED = new Set(Object.values(allProfessionTalentCatalogueSs13).flatMap((tree) => tree.nodes || [])
  .flatMap((node) => String(node.description || "").split(" | "))
  .filter((clause) => clause.startsWith("+"))
  .map((clause) => mask(clause.slice(1))));

const LINE = /^(.*?(?:Micro|Medium|Legendary Medium) Talent: )(.+)$/s;
const signedClause = (clause) => (/^\d/.test(clause) && SIGNED.has(mask(clause)) ? `+${clause}` : clause);

// Core talents whose catalog text gained a line the reference pages had left out (scripts/build-core-server-lines.mjs, 2026-12-31). A copy saved before
// holds the old text, which matches no Pedigree option any more (src/pedigree-slots.js would clear it), so on load it takes the line too.
const COMPLETED_CORES = new Set(["Knowledgeable"]);
const CORE_CLAUSES = new Map(Object.values(allProfessionTalentCatalogueSs13).flatMap((tree) => tree.coreTalents || []).filter((core) => COMPLETED_CORES.has(core.name)).map((core) => [core.name, core.description.split(" | ")]));
const CORE_LINE = /^(.*?Core Talent: ([^—]+?) — )(.+)$/s;
function completeCoreLine(affix) {
  const match = affix.match(CORE_LINE), full = match && CORE_CLAUSES.get(match[2]);
  const old = full && match[3].split(" · ");
  return full && old.length < full.length && old.every((clause, index) => clause === full[index]) ? `${match[1]}${full.join(" · ")}` : affix;
}

/** One saved slate line with the catalog's "+" on each clause, or a core's text with the line it lacked (the same string when nothing changes). */
export function signSlateLine(affix) {
  if (typeof affix === "string" && affix.includes("Core Talent: ")) return completeCoreLine(affix);
  const match = typeof affix === "string" ? affix.match(LINE) : null;
  return match ? `${match[1]}${match[2].split(" · ").map(signedClause).join(" · ")}` : affix;
}

const signList = (list) => (Array.isArray(list) ? list.map(signSlateLine) : list);

/** A saved slate inventory with every talent line as the catalog holds it (the same array when nothing changes). */
export function signSavedSlateLines(inventory) {
  if (!Array.isArray(inventory)) return inventory;
  let changed = false;
  const next = inventory.map((slate) => {
    const affixes = signList(slate?.affixes);
    const groups = slate?.affixGroups ? Object.fromEntries(Object.entries(slate.affixGroups).map(([group, list]) => [group, signList(list)])) : slate?.affixGroups;
    if (JSON.stringify(affixes) === JSON.stringify(slate?.affixes) && JSON.stringify(groups) === JSON.stringify(slate?.affixGroups)) return slate;
    changed = true;
    return { ...slate, affixes, ...(groups ? { affixGroups: groups } : {}) };
  });
  return changed ? next : inventory;
}
