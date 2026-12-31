// How much steady damage a second the build takes before it dies: for 5 s from full, and nonstop (user request 2026-12-31). Display only: the Effective HP
// banner's "Survive for 5 s" / "Survive nonstop" (src/effective-hp.js). One hit is that banner's own guaranteed figure.
//
// The damage is a stream of small even hits, one a 1/30 s server frame. It goes to the banner's pools in the banner's order (a Barrier takes half of each hit until
// it is spent, Energy Shield before Life, Mana before Life at its share) and meets the recovery the planner already models:
//   - Life and Energy Shield Regain (src/regain-model.js, src/life-balance.js: a share of what is missing, sealed Life included, once an interval of whole frames),
//     while you hit something. The pool is missing something here whatever the "Hit or blocked recently" switch says; the "Regain events" switch turns them off.
//   - Life Regeneration, "when Life is not full" regeneration, the recovery buffs of the Life balance (a part-time one at its average), an active Aura's own.
//     Origin of Ice restores its share of Max Energy Shield too (record 101010433: attributes 1004 and 1605 alike).
//   - Energy Shield charging only where the build keeps it going through damage (energyShieldCharge below).
//   - Against you: the build's own drains of current Life and Energy Shield (the Life balance's streams).
// Injury Buffer (game text): its share of a hit comes off in 8 parts, one every 0.5 s over the next 4 s. So it helps for 5 s and changes nothing nonstop.
// Every damage type meets the same pools, so the stream is solved once, after mitigation; a type's figure is its guaranteed hit × that ÷ the pool.
import { hasActiveReaping } from "./damage-path-views.js";
import { formatRecountInteger } from "./dummy-recount-panel.js";
import { followerRecoveryBuffs } from "./follower-model.js";
import { t } from "./i18n.js";
import { LIFE_BALANCE_FRAME_SECONDS, lifeBalanceBuffs, lifeBalanceRegain, lifeBalanceRegainFromBuild, lifeLossStreams, notFullRegenerationPercent } from "./life-balance.js";
import { resolveOrigins } from "./origin-of-spirit-magus.js";
import { resolveRegain } from "./regain-model.js";

const FRAMES = Math.round(1 / LIFE_BALANCE_FRAME_SECONDS);
const INJURY_BUFFER_PARTS = 8, INJURY_BUFFER_STEP = FRAMES / 2;
const EPS = 1e-9;

/** One frame's recovery of a pool. `settled`: the nonstop walk, where what comes later (Restoration Over Time, the charge's start) is already running. */
function recover(pool, frame, settled) {
  const { regain } = pool;
  let gain = pool.perSecond + (pool.current < pool.full ? pool.notFullPerSecond || 0 : 0) + (settled || frame >= (pool.chargeFrom || 0) ? pool.chargePerSecond || 0 : 0);
  gain /= FRAMES;
  pool.timer -= 1;
  if (regain && pool.timer <= 0 && pool.current < pool.max - EPS && (regain.gateBelowFraction === null || pool.current < regain.gateBelowFraction * pool.full - EPS)) {
    const amount = regain.amountFraction * (pool.full - pool.current), later = settled ? 0 : amount * regain.toRestorationShare;
    gain += amount - later;
    if (later) for (let at = frame; at < frame + regain.restorationFrames; at += 1) pool.later[at] = (pool.later[at] || 0) + later / regain.restorationFrames;
    pool.timer = regain.intervalFrames;
  }
  gain += pool.later[frame] || 0;
  pool.current = Math.max(0, Math.min(pool.max, pool.current * Math.max(0, 1 - (pool.drainPerSecond || 0) / FRAMES) + gain));
  if (pool.current >= pool.max - EPS) pool.later = []; // Full: the active restorations end (manual 1001012522).
}

/**
 * Whether the pools outlast `perSecond` damage (after mitigation) for `seconds`. From full, or `settled`: from empty at the moment of a Regain, with nothing
 * delayed. The pools recover most when they are empty, so a stream they outlast from there is one they outlast for good, and no larger one is.
 */
export function survives(input, perSecond, { seconds, settled = false }) {
  const pool = (spec) => ({ ...spec, current: settled ? 0 : spec.max, timer: 0, later: [] });
  const shield = pool(input.energyShield), life = pool(input.life), hit = perSecond / FRAMES, delayed = settled ? 0 : input.injuryBuffer, passed = [];
  let mana = settled ? 0 : input.mana.amount, barrier = settled ? 0 : input.barrier;
  for (let frame = 0; frame < Math.round(seconds * FRAMES); frame += 1) {
    if (frame || !settled) {
      const absorbed = Math.min(barrier, hit / 2);
      barrier -= absorbed;
      passed[frame] = hit - absorbed;
      let damage = passed[frame] * (1 - delayed);
      if (delayed) for (let part = 1; part <= INJURY_BUFFER_PARTS; part += 1) damage += (passed[frame - part * INJURY_BUFFER_STEP] || 0) * delayed / INJURY_BUFFER_PARTS;
      const onShield = Math.min(shield.current, damage);
      const onMana = Math.min(mana, (damage - onShield) * input.mana.share);
      shield.current -= onShield; mana -= onMana; damage -= onShield + onMana;
      if (damage > life.current + EPS) return false; // "more than the current Life" kills (attribute 1001's text).
      life.current = Math.max(0, life.current - damage);
    }
    recover(shield, frame, settled);
    recover(life, frame, settled);
  }
  return true;
}

function largest(holds) {
  if (!holds(1e-3)) return 0;
  let low = 1e-3, high = 1;
  while (holds(high) && high < 1e30) { low = high; high *= 2; }
  for (let step = 0; step < 50; step += 1) { const middle = (low + high) / 2; if (holds(middle)) low = middle; else high = middle; }
  return low;
}

/** The largest damage a second after mitigation the pools take for 5 s and for good. (Longer than 5 s is never more than 5 s.) */
export function solveMaxDamageTaken(input) {
  const five = largest((value) => survives(input, value, { seconds: 5 }));
  return { five, nonstop: Math.min(five, largest((value) => survives(input, value, { seconds: 20, settled: true }))) };
}

// Energy Shield charging (game text and attributes 1602 / 1604 / 1607): it starts after 2 s without damage, restores 20% of Max Energy Shield a second (× Charge
// Speed) and stops when you take damage, so a steady stream leaves none. Counted only on a build with both a line that starts it at once on something the build
// does in the fight and one that keeps damage from interrupting it for N s (or at all): N of every Interval s. That the start comes once per Interval, and from
// one Interval in, is inferred: open question max-damage-taken-energy-shield-charge. The starts on Low Energy Shield or on a Block are not counted.
const CHARGE_BASE_PERCENT = 20;
const RECENTLY_SECONDS = 4; // "started recently": record 103010160, duration 4.
const CHARGE_STARTS = [
  [/^When Reaping ?, .*starts charging\b/i, (planner) => hasActiveReaping(planner)],
  [/^Immediately starts Charging Energy Shield on attack Critical Strike\b/i, (planner) => (planner.lineEffects?.combat?.regain?.enablers || []).some((item) => item.pool === "energyShield" && item.active)],
  [/^When consuming Spell Burst, immediately starts Charging Energy Shield\b/i, (planner) => (planner.skillHits || []).some((hit) => hit.modeled && hit.rate?.spellBurst?.activationsPerSecond > 0)],
  [/^Immediately starts Charging Energy Shield when Tangle casts a skill\b/i, (planner) => (planner.tangles?.setups || []).length > 0]
];
const CHARGE_PROTECTED = [[/^Energy Shield Charge started recently cannot be interrupted by damage$/i, () => RECENTLY_SECONDS], [/^Energy Shield Charge cannot be interrupted$/i, () => Infinity],
  [/cannot be interrupted (?:by damage for|within) (\d+(?:\.\d+)?) ?s\b/i, (match) => Number(match[1])]];
export function energyShieldCharge(planner, speed = null) {
  const texts = (planner.modifierTexts || []).filter((line) => line.origin !== "derived").flatMap((line) => String(line.text ?? "").split(/\r?\n/)).map((text) => text.replace(/\s+/g, " ").trim().replace(/^\[[^\]]+\] ?/, ""));
  if (texts.some((text) => /^Cannot Charge Energy Shield$/i.test(text))) return null;
  const starts = texts.filter((text) => CHARGE_STARTS.some(([pattern, happens]) => pattern.test(text) && happens(planner)));
  const seconds = Math.max(0, ...texts.flatMap((text) => CHARGE_PROTECTED.flatMap(([pattern, read]) => { const match = text.match(pattern); return match ? [read(match)] : []; })));
  if (!starts.length || !seconds) return null;
  const interval = Math.min(...starts.map((text) => Number(text.match(/Interval: (\d+(?:\.\d+)?) ?s/i)?.[1]) || 0));
  const percent = CHARGE_BASE_PERCENT * Math.max(0, 1 + (Number(speed?.value) || 0) / 100) * (Number(speed?.additional) || 1) * (seconds >= interval ? 1 : seconds / interval);
  return percent > 0 ? { percent, fromSeconds: interval } : null;
}

/** The solver's input from a planner result and its Effective HP model; null without the line-condition state (a planner stand-in in a test). */
export function maxDamageTakenInput(planner, ehp) {
  const state = planner.lineEffects?.state, combat = planner.lineEffects?.combat?.regain;
  if (!state || !ehp) return null;
  const modifierTexts = planner.modifierTexts || [], stats = state.regainInputs?.stats || {}, balance = state.regainInputs?.balanceStats || {};
  const regains = Boolean(state.anyHit) && combat?.enabled !== false;
  const maxLife = ehp.pools.life.value, maxShield = ehp.pools.energyShield.value;
  const sum = (list, read) => list.reduce((total, item) => total + (Number(read(item)) || 0), 0);
  // The recovery buffs at their average over a minute.
  const buffs = lifeBalanceBuffs({ follower: followerRecoveryBuffs(state.follower), origins: resolveOrigins({ summons: state.spiritMagusSummons || [], modifierTexts }).origins, empowers: planner.empowerEffects?.entries || [] })
    .map((buff) => ({ ...buff, share: Array.from({ length: 600 }, (_, step) => (buff.heldAt(step / 10) ? 1 : 0)).reduce((total, held) => total + held, 0) / 600 }));
  const speed = Math.max(0, 1 + (Number(balance.regenerationSpeedPercent) || 0) / 100) * (Number(balance.regenerationSpeedAdditional) || 1);
  const auras = planner.aura?.entries || [];
  const lifePercent = (Number(balance.regenerationPercent) || 0) + sum(buffs, (buff) => buff.share * buff.regenerationPercent) + sum(auras, (entry) => entry.effectiveEffects?.lifeRegenerationPercentPerSecond);
  const pools = resolveRegain({ modifierTexts, stats, anyHit: true }).pools;
  const losses = lifeLossStreams({ modifierTexts, ownAilments: state.ownAilments || [], hasFervor: (combat?.drains || []).some((drain) => drain.active && /while Fervor is active/i.test(drain.text)) });
  const drain = (streams) => sum(streams, (stream) => stream.percentOfCurrent / 100 * stream.eventsPerSecond);
  const charge = energyShieldCharge(planner, ehp.totals?.byKey?.energyShieldChargeSpeed);
  return {
    energyShield: { max: maxShield, full: maxShield, regain: regains ? lifeBalanceRegain({ regainPercent: pools.energyShield.amountPercent, intervalSeconds: pools.energyShield.intervalSeconds, toRestorationPercent: Number(balance["game:regainToRestorationOverTime"]?.value) || 0 }) : null,
      perSecond: maxShield / 100 * sum(buffs, (buff) => /^Origin of Ice/.test(buff.source) ? buff.share * buff.regenerationPercent : 0), drainPerSecond: drain(losses.filter((stream) => /and Energy Shield/i.test(stream.text))),
      chargePerSecond: charge ? maxShield * charge.percent / 100 : 0, chargeFrom: Math.round((charge?.fromSeconds || 0) * FRAMES) },
    life: { max: ehp.pools.usableLife, full: maxLife, regain: regains ? lifeBalanceRegainFromBuild({ modifierTexts, stats: balance, extraRegainPercent: sum(buffs, (buff) => buff.share * buff.regainPercent), intervalFactor: buffs.reduce((product, buff) => product * (1 - buff.share * (1 - (buff.intervalFactor ?? 1))), 1) }) : null,
      perSecond: ((Number(balance.regenerationFlat) || 0) + sum(auras, (entry) => entry.effectiveEffects?.lifeRegenerationPerSecond) + maxLife * lifePercent / 100) * speed - maxLife * sum(buffs, (buff) => buff.share * buff.drainPercent) / 100, notFullPerSecond: maxLife * notFullRegenerationPercent(modifierTexts) / 100 * speed,
      drainPerSecond: drain(state.lifeBalance?.settled ? state.lifeBalance.streams : losses) },
    mana: { amount: ehp.pools.manaBeforeLife?.unsealedMana || 0, share: (ehp.pools.manaBeforeLife?.percent || 0) / 100 },
    barrier: ehp.pools.barrier?.shield || 0, injuryBuffer: Math.min(1, (ehp.injuryBufferPercent || 0) / 100)
  };
}

/** { input, five, nonstop, types: { [type]: { five, nonstop } }, recovery, notes } for the banner (types: damage a second before mitigation), or null. */
export function maxDamageTaken(planner, ehp) {
  const input = maxDamageTakenInput(planner, ehp);
  if (!input) return null;
  const solved = solveMaxDamageTaken(input);
  const raw = (item, value) => (Number.isFinite(item.guaranteed) ? item.guaranteed * value / ehp.pools.total : Infinity);
  return { input, ...solved, types: Object.fromEntries(ehp.types.map((item) => [item.type, { five: raw(item, solved.five), nonstop: raw(item, solved.nonstop) }])), recovery: recoveryText(input), notes: assumptionTexts(input) };
}

const number = (value, digits = 2) => String(Math.round(value * 10 ** digits) / 10 ** digits);
/** The recovery counted as one line, in the shown language. */
export function recoveryText({ energyShield, life }) {
  const lifePerSecond = life.perSecond + life.notFullPerSecond, shieldRegain = energyShield.max > 0 && energyShield.regain;
  const list = [
    shieldRegain && t("Energy Shield Regain, {percent}% of the missing {pool} every {seconds} s", { percent: number(energyShield.regain.amountFraction * 100), pool: formatRecountInteger(energyShield.max), seconds: number(energyShield.regain.intervalSeconds) }),
    energyShield.chargePerSecond > 0 && t("Energy Shield charging, {value} a second", { value: formatRecountInteger(energyShield.chargePerSecond) }),
    energyShield.perSecond > 0 && t("Energy Shield regeneration, {value} a second", { value: formatRecountInteger(energyShield.perSecond) }),
    life.regain && t("Life Regain, {percent}% of missing Life every {seconds} s", { percent: number(life.regain.amountFraction * 100), seconds: number(life.regain.intervalSeconds) }),
    lifePerSecond > 0 && t("Life Regeneration, {value} a second", { value: formatRecountInteger(lifePerSecond) })
  ].filter(Boolean).join("; ");
  if (!list) return t("Recovery counted: none.");
  return shieldRegain || life.regain ? t("Recovery counted while you are hitting: {list}.", { list }) : t("Recovery counted: {list}.", { list });
}

/** The assumptions behind the two figures, for "How this is calculated". */
function assumptionTexts({ energyShield, life, injuryBuffer }) {
  return [
    t("Survive for 5 s and nonstop: steady damage in small even hits, before your resistances and other damage reduction. Evasion, block, avoidance and a Barrier gained later are not counted."),
    t("Recovery from other lines (when Blocking, on a Critical Strike, on defeat) and Mana recovery are not counted."),
    energyShield.max > 0 && (energyShield.chargePerSecond > 0 ? t("Energy Shield charging is counted: your build starts it at once and keeps damage from stopping it (provisional).")
      : t("Energy Shield charging is not counted: it needs 2 s without damage and stops when you take damage.")),
    injuryBuffer > 0 && t("Injury Buffer takes its share of each hit over the next 4 s: that helps for 5 s and changes nothing nonstop."),
    energyShield.drainPerSecond + life.drainPerSecond > 0 && t("Your own drains of current Life and Energy Shield count against you.")
  ].filter(Boolean);
}
