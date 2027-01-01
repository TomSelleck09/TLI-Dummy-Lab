import { attributedFigure, damagePathRows, recountRows, sourceAttribution } from "./sidebar-skill-damage.js";
import { CHAINS } from "./youga-ultimate-one.js";

// What a map monster or boss takes of a dummy figure on a Sun's Embrace build (2026-12-31; research/reap-size-2026-12-31.md): the dummy's own 30%
// is Elemental Resistance, which the line never multiplies; theirs is Fire Resistance, which it does (src/ignited-fire-resistance.js `monster`). So
// the Fire part of the figure deals less to them. Read by the kill times only (src/stats-sidebar.js); every shown figure stays the dummy's. 1 on
// every other build. Each row reads its own steady resistance factor; a beam's added damage of another type is read as Fire.
const RECOUNT_SECONDS = 60;

/** Row key → what a monster takes of it, as a share of the dummy's; null where the two are alike. */
function rowFactors(planner) {
  const reading = planner?.ignitedFireResistance, monster = reading?.monster;
  if (!monster || (monster.hitPercent === reading.hitPercent && monster.dotPercent === reading.dotPercent)) return null;
  const change = monster.atMaxAffliction || { monster: { hit: 0, dot: 0 }, dummy: { hit: 0, dot: 0 } };
  const factor = (net) => Math.max(0, 1 - net / 100);
  // A target's factor after `pen`, `share` of the time at max Affliction.
  const met = (base, atMax, pen, share) => (1 - share) * factor(base - pen) + share * factor(base + atMax - pen);
  const at = (reach, pen, share) => { const own = met(reading[`${reach}Percent`], change.dummy[reach], pen, share); return own > 0 ? met(monster[`${reach}Percent`], change.monster[reach], pen, share) / own : 1; };
  const mean = (parts) => { const total = parts.reduce((sum, part) => sum + part.weight, 0); return total > 0 ? parts.reduce((sum, part) => sum + part.weight * part.factor, 0) / total : 1; };
  const hitShare = planner.maxAfflictionHits?.share || 0;
  const hitPart = (part) => part.type === "Fire" ? at("hit", part.penetrationPercent || 0, hitShare) : 1;
  const hit = (item) => mean((item?.components || []).map((part) => ({ weight: part.perUse || 0, factor: hitPart(part) })));
  // A damage over time at its share of max Affliction, or at `share` (a full-Affliction Reap's: 1 less its fires just short of it).
  const dot = (key, share = null) => {
    const ailment = (planner.ailments || {})[key], modeled = ailment?.modeled;
    if (modeled && ailment.damageType !== "Fire") return 1;
    if (!modeled && key !== "ignite") return 1;
    const beam = planner.theoretical?.combat?.maxAffliction;
    return at("dot", modeled ? ailment.steps?.penetrationPercent || 0 : beam?.penetrationPercent ?? fireIgnitePenetration(planner), share ?? ((modeled ? ailment.maxAfflictionResistance : beam)?.steadyFraction || 0));
  };
  const reaps = (planner.damagePaths?.sustained?.reaping || planner.theoretical?.combat?.reaping)?.sources || [];
  const own = (key, perDot) => {
    if (key === "beam") return at("hit", planner.directHit?.penetrationPercent || 0, hitShare);
    const reap = /^reap:(\d+)$/.exec(key);
    if (reap) {
      const source = reaps[Number(reap[1])], share = source?.trigger === "full Affliction" ? 1 - (source.shortSettle?.shortShare || 0) : null;
      return perDot?.length ? mean(perDot.map((item) => ({ weight: item.damage || 0, factor: dot(item.key, share) }))) : planner.damagePaths ? 1 : dot("ignite", share);
    }
    const skillHit = (planner.skillHits || []).find((item) => item.key === key);
    if (skillHit) return hit(skillHit);
    const minion = (planner.minions || []).find((item) => item.key === key);
    if (minion) return mean((minion.skills || []).map((skill) => ({ weight: skill.steadyDps || 0, factor: hitPart(skill) })));
    const follower = (planner.follower?.damageSources || []).find((item) => item.key === key);
    return follower ? follower.type === "Fire" ? at(follower.area?.dot ? "dot" : "hit", 0, 0) : 1 : dot(key);
  };
  return { own, hit, mean };
}
const fireIgnitePenetration = (planner) => (planner.theoretical?.combat?.ledger || []).filter((line) => line.category === "Fire penetration").reduce((sum, line) => sum + (line.value || 0), 0);

/**
 * { sustained, perUse }: the share of the Sustained figure and of one use of the skill a monster takes. `setupKey`: the skill of the one use;
 * `skillOnly`: Sustained is that skill's own damage, else the whole build's.
 */
export function monsterDamageShare(planner, setupKey = null, { skillOnly = false } = {}) {
  const factors = rowFactors(planner);
  if (!factors) return { sustained: 1, perUse: 1 };
  const paths = planner.damagePaths?.sustained;
  const rows = (paths ? damagePathRows(paths) : recountRows(planner.dummyRecount?.timeline, RECOUNT_SECONDS)).filter((row) => row.dps > 0);
  // What follows other rows (Spacetime Turbulence, Approaching Nightfall's settlement, Chains of Enslavement) takes their mean.
  const follows = (key) => key === "turbulence" || key === "reap:nightfall" || key === CHAINS.key;
  const firm = rows.filter((row) => !follows(row.key)).map((row) => ({ ...row, factor: factors.own(row.key, row.perDot) }));
  const dots = firm.filter((row) => !/^(?:hit|minion|follower|trigger):|^beam$/.test(row.key));
  const meanOf = (list) => factors.mean(list.map((row) => ({ weight: row.dps, factor: row.factor })));
  const all = rows.map((row) => ({ ...row, factor: !follows(row.key) ? firm.find((item) => item.key === row.key).factor : row.key === CHAINS.key ? meanOf(firm) : meanOf(dots) }));
  let sustained = meanOf(all);
  if (skillOnly && setupKey) {
    const resolve = sourceAttribution(planner), dealt = attributedFigure(rows, resolve, setupKey).value;
    if (dealt > 0) sustained = attributedFigure(all.map((row) => ({ ...row, dps: row.dps * row.factor })), resolve, setupKey).value / dealt;
  }
  const hit = (planner.skillHits || []).find((item) => item.setupKey === setupKey && item.modeled);
  return { sustained, perUse: hit?.combat?.perUse > 0 ? factors.hit(hit) : sustained };
}
