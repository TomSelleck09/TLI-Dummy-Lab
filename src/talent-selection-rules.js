export const talentFamiliesSs13 = {
  "God of Might":["The Brave","Onslaughter","Warlord","Warrior"],
  "Goddess of Hunting":["Marksman","Bladerunner","Druid","Assassin"],
  "Goddess of Knowledge":["Magister","Arcanist","Elementalist","Prophet"],
  "God of War":["Shadowdancer","Ronin","Ranger","Sentinel"],
  "Goddess of Deception":["Shadowmaster","Psychic","Warlock","Lich"],
  "God of Machines":["Machinist","Steel Vanguard","Alchemist","Artisan"]
};
export const godTalentTreesSs13=Object.keys(talentFamiliesSs13);
export const classTalentTreesSs13=Object.values(talentFamiliesSs13).flat();

export function talentOptionsForSlot(slot,selectedTrees) {
  const source=slot===0 ? godTalentTreesSs13 : slot===1 ? (talentFamiliesSs13[selectedTrees[0]] || []) : classTalentTreesSs13;
  const occupied=new Set(selectedTrees.filter((_,index)=>index!==slot));
  return source.filter((name)=>!occupied.has(name));
}

// The tree picker's content for one slot (user request 2026-12-12): slot 1 the six gods, slot 2 the chosen god's class trees, slots 3
// and 4 every god's class trees, one group per god. A tree another slot holds stays in its place with takenSlot = that slot's number
// (1-4, 0 when free): the picker shows it disabled.
export function talentPickerGroups(slot,selectedTrees) {
  const tree=(name)=>{ const taken=selectedTrees.findIndex((picked,index)=>index!==slot&&picked===name); return {name,takenSlot:taken+1}; };
  if(slot===0) return {mode:"gods",groups:[{name:"",trees:godTalentTreesSs13.map(tree)}]};
  const families=slot===1 ? godTalentTreesSs13.filter((name)=>name===selectedTrees[0]) : godTalentTreesSs13;
  return {mode:slot===1?"family":"classes",groups:families.map((name)=>({name,trees:talentFamiliesSs13[name].map(tree)}))};
}

export function normalizeTalentTreeSelection(value,fallback=["Goddess of Deception","Psychic","Warlord","Lich"]) {
  const input=Array.isArray(value) ? value : fallback;
  const result=["","","",""];
  if(input[0]==="")return result;
  result[0]=godTalentTreesSs13.includes(input[0]) ? input[0] : fallback[0];
  result[1]=talentFamiliesSs13[result[0]].includes(input[1]) ? input[1] : (result[0]===fallback[0] && talentFamiliesSs13[result[0]].includes(fallback[1]) ? fallback[1] : "");
  for (const slot of [2,3]) if (classTalentTreesSs13.includes(input[slot]) && !result.includes(input[slot])) result[slot]=input[slot];
  return result;
}
