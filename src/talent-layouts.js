// The talent trees as the point rules (src/talent-rules.js) see them under a state's prisms. Pure; one reading for the Talents tab's clicks (src/app.js
// changeTalentRank) and the damage changes (src/damage-change.js withTalentPoint).
import { allProfessionTalentCatalogueSs13 } from "./data/talents/all-profession-trees-ss13.generated.js";
import { inverseImageReflectedCoordinates, prismTalentNodes } from "./prism-crafting.js";

export const professionTreeLayoutsAllSs13 = Object.fromEntries(Object.entries(allProfessionTalentCatalogueSs13).map(([name,panel]) => [name,{ nodes:panel.nodes, edges:panel.edges.filter(([x1,y1,x2,y2]) => Math.abs(x1-x2)<=1 && Math.abs(y1-y2)<=1) }]));

/** Every tree's nodes and edges, under the prism installed in it. */
export function talentLayouts(talents) {
  const layouts={...professionTreeLayoutsAllSs13};
  for(const [name,id] of Object.entries(talents.installedPrisms||{})) {
    const graph=layouts[name],coordinate=talents.installedPrismNodes?.[name];
    const prism=(talents.prismInventory||[]).find((item)=>item.id===id);
    if(!graph||!coordinate||!prism)continue;
    layouts[name]={...graph,nodes:prismTalentNodes(graph.nodes,prism,coordinate)};
  }
  return layouts;
}

/** What the point rules take for a tree beside the node and the ranks. */
export function talentRuleArgs(talents, panel) {
  const layouts=talentLayouts(talents),prism=(talents.prismInventory||[]).find((item)=>item.id===talents.installedPrisms?.[panel]);
  const prismCoordinate=talents.installedPrisms?.[panel]?talents.installedPrismNodes?.[panel]:null;
  return { panel,graph:layouts[panel],layouts,prismCoordinate,prerequisiteFreeCoordinates:inverseImageReflectedCoordinates(prism,prismCoordinate) };
}
