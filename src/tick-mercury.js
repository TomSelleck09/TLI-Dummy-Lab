// Rosa – Unsullied Blade on the tick loop: Mystic Mercury, the Realm of Mercury and Mercury Baptism from 0 Mercury Pts (user-approved 2026-12-21;
// research/rosa-frost-spike-rereview-2026-12-21.md F4; the user rule of 2026-12-17, a state a skill use builds starts at 0 at engagement).
//
// The rules are the steady cycle's own (src/rosa-traits.js mercuryUse / mercuryStep, the same rows), fed by the loop: every use of yours of a
// non-Channeled Attack skill (trigger 1000074: not a triggered cast, not a Focus skill's strike; mercuryUsesOf) grants its Pts where it lands, at the
// skill's live speed or its held cadence; the drain, the Baptism's 0.5 s and the Realm's end run frame by frame. So the Realm opens on the use that
// fills the Pts, closes and refills where the uses do not hold it, and everything it gates follows:
//   - its additional Attack Speed (on each attack skill's live speed, not on casts another use triggers) and Elemental Damage, Boundless Sanctuary, the per-Pt line of Utmost Devotion,
//     Mystic Mercury's own Elemental line (in full before the Realm, its retained share in it) and the moon's stacks, on every hit part that holds the
//     line, and on a DoT's record at its application;
//   - Mercury Baptism: the loop's own Elemental damage of the hits it records, dealt inside the Realm since the last Baptism (the record is cleared when
//     the Realm ends), × its share, on the frame it is cast; it replaces the steady stream the loop carried from 0 s;
//   - the Infiltration only Baptism holds (planner.mercuryInfiltration), 10 s from each Baptism.
// The sustained figure keeps the closed form's time averages.
//
// Not placed: the static streams' rate (a triggered cast's rate, a held skill's whole frames) at the slower Attack Speed before the Realm; the
// Infiltration on an ailment; Minions' and the follower's own damage (the lines are yours; an Infiltration on a Minion's hit stays held).
import { baptismRecorded, BAPTISM_KEY, KEYWORDS, mercuryInfiltrated, mercuryMoonStacks, mercuryRealmBonus, mercuryStart, mercuryStep, mercuryUse, mercuryUsesOf, rosaClauseKey, UNSULLIED } from "./rosa-traits.js";
import { plainUseKind } from "./tick-plain-skills.js";
import { heldPressInterval } from "./press-schedule.js";

const TICKS_PER_SECOND = 30, FRAME_SECONDS = 1 / TICKS_PER_SECOND;
const LAYER = "mercury";
/** The Realm's buff on the loop: its share of the run and of the 5 s / 20 s windows (run.buffs, src/skill-uptime.js). */
export const REALM_BUFF = "rosa:realm";

// Each clause's body at the state now, as the percent it writes.
const LEVELS = {
  realm: (m, state) => mercuryRealmBonus(state, m.rules),
  sanctuaryEnemy: (m, state) => state.realm ? m.sanctuaryPercent : 0,
  devotionPer: (m, state, t, per) => per * state.pts,
  cleanseElemental: (m, state, t, per) => per * (state.realm ? m.retain : 1),
  moonSpeed: (m, state, t) => m.moon ? ((1 + m.moon.perStack / 100) ** mercuryMoonStacks(state, m.rules, t) - 1) * 100 : 0
};
const PER = { devotionPer: /^([\d.]+)% additional Elemental Damage for every Mercury Pt/i, cleanseElemental: /\+([\d.]+)% additional Elemental Damage$/i };

// The uses of yours among one hit's use events on the loop: 1 for a skill only you use, less on a stream merged with triggered casts.
function ownUseShare(hit, tags) {
  const own = mercuryUsesOf(hit, tags), { rate } = hit;
  if (!(own > 0) || !(rate?.usesPerSecond > 0)) return 0;
  const kind = plainUseKind(hit);
  // A Combo cycle raises one use event a step, Banishment's triggered casts are an action of their own.
  const events = kind === "cycle" ? rate.usesPerSecond * Math.max(1, rate.cycleSteps?.length || hit.profile?.cycle?.steps?.length || 1)
    : rate.usesPerSecond - (kind === "cast" ? rate.steepRetrigger?.usesPerSecond || 0 : 0);
  return events > 0 ? Math.min(1, own / events) : 0;
}

// The share of a hit's use events on the loop whose pace follows its own Attack Speed: all but the triggered casts merged into its stream (the 800b
// Rosa's Frost Spike is cast by the leaps alone, at the leaps' whole frames: share 0).
function speedBoundShare(hit) {
  const { rate } = hit, triggered = Number(rate?.usesBySource?.triggered) || 0, apart = rate?.steepRetrigger?.usesPerSecond || 0, events = (rate?.usesPerSecond || 0) - apart;
  return events > 0 ? Math.max(0, Math.min(1, 1 - Math.max(0, triggered - apart) / events)) : 0;
}

export function mercuryLayer(ctx) {
  if (!ctx.isLive(LAYER)) return;
  const { planner } = ctx, m = planner.lineEffects?.state?.rosa?.mercury;
  if (!m?.active || !m.measured || !m.rules || !(m.realmShare > 0)) return;
  const setups = planner.activation?.setups || [];
  const tagsOf = (hit) => setups.find((setup) => setup.setupKey === hit.setupKey)?.tags || hit.profile?.tags || [];

  // One state a run (a world), from engagement.
  const runs = new WeakMap(), logs = new WeakMap();
  const runOf = (world) => { let run = runs.get(world); if (!run) { runs.set(world, run = { state: mercuryStart(), record: 0, started: false, casts: [] }); logs.set(world.bySource, run.casts); } return run; };
  const now = (world) => world.frame * FRAME_SECONDS;

  // The uses that grant Pts.
  const users = [];
  for (const target of ctx.targets) {
    const share = ownUseShare(target.hit, tagsOf(target.hit));
    if (!(share > 0)) continue;
    users.push(target.hit.name);
    target.onUse.push({ kind: "run", ownUse: true, run: (world) => { const run = runOf(world); if (!m.rules.manaLocked) run.state.mana = 100; run.started = true; mercuryUse(run.state, m.rules, now(world), share); } });
  }
  if (!users.length) return;

  // The lines each clause writes, by source and body (src/hero-trait-modules.js derives them).
  const bodies = [];
  for (const entry of planner.lineEffects?.lines || []) {
    if (entry.module !== "mercury" || !entry.active) continue;
    const key = rosaClauseKey(entry.text, { heroId: UNSULLIED }), level = LEVELS[key];
    if (!level) continue;
    const per = PER[key] ? Number(String(entry.text).match(PER[key])?.[1]) || 0 : 0;
    for (const { derivedText } of entry.bodies || []) if (derivedText) bodies.push({ source: entry.source, text: derivedText, speed: /Attack Speed$/i.test(derivedText), amount: (world) => level(m, runOf(world).state, now(world), per) });
  }
  const infiltration = planner.mercuryInfiltration?.lines || [];
  const infiltrated = (world) => mercuryInfiltrated(runOf(world).state, now(world)) ? 1 : 0;
  const read = new Set();
  // A line out of every part that holds it and back at its level. The hit's own ledger lists its primary part's lines only, so the parts are asked. The
  // per-use damage outside the components (not a Deterioration part) follows a line every component holds.
  const live = (target, layer, { source, text }, amount) => {
    const lists = layer === "taken" ? ["taken"] : ["additional", "combatAdditional"], own = (line) => line.source === source && line.text === text;
    const components = target.parts.filter((part) => target.componentOf(part));
    const holders = components.filter((part) => lists.some((name) => (target.componentOf(part)[name] || []).some(own)));
    if (!holders.length) return;
    const held = lists.flatMap((name) => target.componentOf(holders[0])[name] || []).find(own), value = Number(held.value) || 0;
    if (!value) return;
    const line = { layer, source, text, value, liveKey: LAYER };
    if (!target.claim(LAYER, (entry) => own(entry) && (entry.layer === "taken") === (layer === "taken")).length) { target.takeOut(line); ctx.reported(LAYER).lines.push({ layer, source, text, value }); }
    const rest = holders.length === components.length && layer !== "taken" ? target.parts.filter((part) => !target.componentOf(part) && !/^deterioration\b/.test(String(part.key))) : [];
    for (const part of rest) part.base /= 1 + value / 100;
    target.addModifier(line, { parts: [...holders, ...rest].map((part) => part.key), steadyAmount: value, amount });
    read.add(target.hit.name);
  };
  for (const target of ctx.targets) {
    for (const body of bodies) {
      if (!body.speed) { live(target, "additional", body, body.amount); continue; }
      const bound = speedBoundShare(target.hit);
      if (!target.speedKey || !(bound > 0)) continue;
      for (const source of (target.attackSources || []).filter((item) => item.source === body.source && item.text === body.text && Number(item.value))) {
        // On a merged stream the triggered casts keep their rate: its pace moves by the speed-bound share of the speed's own ratio.
        const steady = 1 + Number(source.value) / 100, amount = bound < 1 ? (world) => ((bound * (1 + body.amount(world) / 100) / steady + 1 - bound) * steady - 1) * 100 : body.amount;
        target.addSpeed(LAYER, { source: source.source, text: source.text }, { layer: source.additional ? "additional" : "increased", steadyAmount: Number(source.value), amount });
      }
    }
    for (const line of infiltration) live(target, "taken", line, (world) => (line.full ?? line.value) * infiltrated(world));
  }
  // The same lines on a DoT: the attacker's at each application (src/tick-ailments.js dotStateLines), the Infiltration at each tick on a skill's own DoT.
  const damage = bodies.filter((body) => !body.speed);
  if (damage.length) (ctx.dotStateGates ??= []).push({ liveKey: LAYER, lines: damage, level: (line) => damage.find((body) => body.source === line.source && body.text === line.text).amount });
  if (infiltration.length) ctx.mercuryInfiltration = { lines: infiltration, ignited: infiltrated, text: "Mercury Baptism's Infiltration, 10 s from each, read at each tick" };

  // Mercury Baptism's record: the hits it reads and the Elemental share of each one's damage, the steady figure's own (baptismRecorded).
  const recorded = m.baptism && (planner.damagePaths?.sustained?.hits || []).some((row) => row.key === BAPTISM_KEY)
    ? ctx.targets.map(({ hit }) => ({ key: hit.key, share: baptismRecorded({ components: hit.components, setupTags: tagsOf(hit), kind: hit.profile?.useModel?.kind }) })).filter((item) => item.share > 0) : [];
  // Utmost Devotion's Pts from the Mana consumed by other methods run from the first use of yours, at the steady rate (not an event schedule).
  const { otherPtsPerSecond } = m.rules, idle = otherPtsPerSecond > 0 ? { ...m.rules, otherPtsPerSecond: 0 } : m.rules;
  ctx.samplers.push((world) => {
    const run = runOf(world), { state } = run, t = now(world);
    if (!m.rules.manaLocked) state.mana = 100;
    // A frame inside the Realm (it opens on a use, before the frame's hits) is recorded.
    if (state.realm) for (const { key, share } of recorded) run.record += share * (world.bySource[key]?.[world.frame - 1] || 0);
    if (recorded.length) state.recorded = run.record > 0;
    if (state.realm) world.buffs.set(REALM_BUFF, { stacks: 1, startFrame: world.buffs.get(REALM_BUFF)?.startFrame ?? world.frame, expiryFrame: Infinity });
    if (mercuryStep(state, run.started ? m.rules : idle, t, FRAME_SECONDS)) { run.casts.push({ bin: world.frame - 1, damage: run.record * m.baptism.recordPercent / 100 }); run.record = 0; }
    if (!state.realm) { run.record = 0; if (world.buffs.delete(REALM_BUFF)) world.buffExpiries.set(REALM_BUFF, (world.buffExpiries.get(REALM_BUFF) || 0) + 1); }
  });
  if (recorded.length) {
    ctx.derived.push({
      key: BAPTISM_KEY, label: planner.dummyRecount?.timeline?.labels?.[BAPTISM_KEY] || "Mercury Baptism (True Damage)", factor: 0, builders: recorded.map((item) => item.key),
      reason: `${m.baptism.recordPercent}% of the Elemental damage the recorded hits deal inside the Realm, every ${m.baptism.intervalSeconds} s from its opening`,
      build: (bySource, bins) => { const series = new Float64Array(bins); for (const { bin, damage: dealt } of logs.get(bySource) || []) series[bin] += dealt; return series; }
    });
  }
  // A held skill's whole frames at the Attack Speed without the Realm: said where they differ (the loop keeps the Realm's).
  const heldUse = planner.hitRateFacts?.pressInputs?.held, realmSpeed = 1 + (Number(m.cycle?.realmBonusPercent) || 0) / 100;
  const slower = heldUse?.useSeconds > 0 ? heldPressInterval(heldUse.useSeconds * realmSpeed, { cooldownSeconds: heldUse.cooldownSeconds, action: heldUse.action ?? null }) : null;
  const slowerNote = slower && slower.intervalSeconds > heldUse.intervalSeconds + 1e-9 ? `; ${heldUse.name} held would take ${slower.frames} frames a use before the Realm for ${heldUse.frames} (not placed)` : "";
  ctx.reported(LAYER).events = `0 Mercury Pts at engagement: ${KEYWORDS.mysticMercury.pts} a use of ${[...new Set(users)].join(", ")}${otherPtsPerSecond > 0 ? `, ${Math.round(otherPtsPerSecond)} a second from the other Mana consumed (from the first use)` : ""}; at ${m.maxPts} the Realm opens, and with it its bonuses, ${m.moon ? "the moon's stacks, " : ""}Mercury Baptism and its Infiltration; the drain and the Baptisms run frame by frame (on ${[...read].join(", ") || "no hit"})${slowerNote}`;
}
