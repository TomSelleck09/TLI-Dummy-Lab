// Buffs your own side gives its allies that reach the follower (2026-12-30; research/open-questions-client-2026-12-30.md, question 6).
//
// Target set 9 of an affix filter (and 20, the same without the hidden test) is every unit on the holder's side but the holder, at any distance
// (client 0x141ad1420), and the follower takes your side at its creation: so a buff a Minion of yours gives "to you and allies" is on the follower
// too (one inferred link: which component the walked list holds). What the follower's model reads of such a buff is its speeds: Attack Speed
// (attr 6001), Cast Speed (6002) and Cooldown Recovery Speed (6007), untagged, by the buff's own records, so nothing is keyed to a name.
//
// Every record of gamedata-2026-10-31 whose set 9 / 20 node gives one of the three, in the catalogs:
//   - module affixes (the holder is the Minion): Agile Protocol 8610845 (buff 11630, +30% Attack and Cast Speed) and Source Code: Overclock
//     Composition 16001821 (buff 11660, +20% Cooldown Recovery Speed): read here. Source Code: Agility Pulse 1994013 gives the Agility Blessing
//     (buff 320), which the planner models for no one yet.
//   - the follower's own (545933696 Spell Aggression, 916010019 and 1033360294 Hasten, 1033360295 Spell Aggression, 1033360299 Attack Aggression):
//     its copy comes through set 1, itself; its cast time does not read them (open question follower-attack-speed). Blink's 12172341 leaves it out.
// Your Auras reach allies by their Splits, not by an affix set: not read on the follower.
import { affixRecipe } from "./recipe-interpreter.js";

const SPEED_ATTRIBUTES = Object.freeze({ 6001: "attackSpeed", 6002: "castSpeed", 6007: "cooldownRecovery" });

/**
 * The speeds `allyBuffs` ([{ buff, source, to, affixes: [[affix, args]] }], src/module-protocols.js resolveModuleProtocols) put on the follower:
 * { attackSpeed, castSpeed, cooldownRecovery: { increased, additional (a factor) }, sources: [{ buff, source, key, percent, additional }] }, or null
 * without one. A buff counts once, whoever gives it (every such buff's record caps at 1).
 */
export function followerAllySpeeds(allyBuffs = []) {
  const speeds = Object.fromEntries(Object.values(SPEED_ATTRIBUTES).map((key) => [key, { increased: 0, additional: 1 }])), sources = [], seen = new Set();
  for (const item of allyBuffs) {
    if (seen.has(item.buff) || !(item.to || []).includes("allies")) continue;
    seen.add(item.buff);
    for (const [affix, args = []] of item.affixes || []) for (const row of affixRecipe(affix)?.r || []) for (const write of row.e || []) {
      const key = write.n === 101 && !write.tg ? SPEED_ATTRIBUTES[write.a] : null, percent = Number(args[Number(String(write.v).match(/^p(\d+)$/)?.[1])]);
      if (!key || !percent || !(write.m === 3 || write.m === 4)) continue;
      if (write.m === 3) speeds[key].increased += percent; else speeds[key].additional *= 1 + percent / 100;
      sources.push({ buff: item.buff, source: item.source, key, percent, additional: write.m === 4 });
    }
  }
  return sources.length ? { ...speeds, sources } : null;
}
