import { normalizePercentageText } from "./percentage-text.js";
import { BASE_PLAYER_MOVE_SPEED } from "./dummy-target.js";
import { gainStartsFull } from "./gain-start.js";

// Guard on a channeled skill grants Barrier. User-confirmed 2026-10-10: in the SS21 Selena build the
// Barrier from Guard is permanent, so it is treated as always available (no uptime factor). The planner
// lists it as an automatic condition in dummyRecount.assumptions (planner.js barrierAssumption).
export function guardBarrierSources(setups = []) {
  return setups.filter(setup => setup.enabled !== false && setup.tags?.includes("Channeled") && setup.supports?.some(support => support.name === "Guard" && support.enabled !== false)).map(setup => ({
    source: `Guard support · ${setup.name}`,
    trigger: "Every 5 uses of the supported skill",
    setupKey: setup.setupKey || setup.instanceId || setup.name,
    available: true
  }));
}

// Barrier (reference data Barrier help; game hyperlink 720): "Gains a Shield equal to 20% of the sum of Max Life and Max Energy Shield,
// absorbing 50% of the Hit Damage taken. Cannot gain another Barrier when a Barrier is present."
export const BARRIER_SHIELD_PERCENT = 20;
const stripName = (text) => text.replace(/^\[[^\]]+\]\s*/, "").replace(/^(?:[A-Z][\w' ]+: )+(?=[+-]?\d|Immune)/, (prefix) => /\bbase effect of\b/i.test(prefix) ? prefix : "");
const clean = (line) => stripName(normalizePercentageText(String(line?.text || "")).replace(/\s+/g, " ").trim());

/** "Adds X% [of] Armor to Barrier Shield" (record 101140009: node 114 from the final Armor into attr 6225 mod 1 on the Barrier Shield tag 5100203, linear). */
export const ARMOR_TO_BARRIER_SHIELD = /^Adds (\d+(?:\.\d+)?)% (?:of )?Armor to Barrier Shield$/i;
/** "+X% Barrier Shield" / "+X% additional Barrier Shield" lines (game attrs 42200 Barrier Shield Bonus, 42201 Additional Bonus), and the Armor share above. */
export function barrierShieldBonus(modifierTexts = []) {
  let increased = 0, additional = 1, armorPercent = 0;
  const sources = [];
  for (const line of modifierTexts) {
    if (line.origin === "derived") continue;
    const match = clean(line).match(/^([+-]\d+(?:\.\d+)?)% (additional )?Barrier Shield$/i);
    if (!match) {
      const armor = clean(line).match(ARMOR_TO_BARRIER_SHIELD);
      if (armor) { armorPercent += Number(armor[1]) * (Number.isFinite(line.multiplier) ? line.multiplier : 1); sources.push({ source: line.source, text: line.text }); }
      continue;
    }
    const value = Number(match[1]) * (Number.isFinite(line.multiplier) ? line.multiplier : 1);
    if (match[2]) additional *= 1 + value / 100; else increased += value;
    sources.push({ source: line.source, text: line.text });
  }
  return { increased, additional, sources, ...(armorPercent ? { armorPercent } : {}) };
}

/**
 * The full Barrier Shield: (20% × (Max Life + Max Energy Shield) + X% of Armor) × (1 + Barrier Shield %) × Π(1 + additional Barrier Shield): the game's
 * own panel formula 91039 adds attr 6225 on tag 5100203 to the 20% shares before the bonuses.
 * Shared by the defence view (src/effective-hp.js) and Barrier Burst's damage (src/planner.js, item-granted Main Skill).
 * @returns {{ shield: number, base: number, bonus: { increased, additional, sources } }}
 */
export function barrierShieldValue({ maxLife = 0, maxEnergyShield = 0, armor = 0, modifierTexts = [], bonus = null } = {}) {
  const shieldBonus = bonus || barrierShieldBonus(modifierTexts);
  const base = BARRIER_SHIELD_PERCENT / 100 * (Math.max(0, Number(maxLife) || 0) + Math.max(0, Number(maxEnergyShield) || 0)) + (shieldBonus.armorPercent || 0) / 100 * Math.max(0, Number(armor) || 0);
  return { shield: base * Math.max(0, 1 + shieldBonus.increased / 100) * shieldBonus.additional, base, bonus: shieldBonus };
}

/**
 * How often the build gains a Barrier, for Barrier Burst's cast rate (Necklace of Firebird: "When you have a Barrier, triggers the
 * Main Skill upon taking damage, then removes Barrier"; game affix 322245). Provisional (open question barrier-burst-rate): with
 * the being-hit best case each Barrier is spent by the next damage taken, so the casts follow the Barrier gains:
 *   - Guard on a channeled skill: one per 5 uses of that skill (`usesPerSecondFor(setupKey)`, the hit pass's rate);
 *   - "X% chance to gain a Barrier for every N m you move" while moving: X% × the player's movement speed ÷ N (`moveSpeed`, src/dummy-target.js playerMoveSpeed: 6.5 m/s base × the
 *     build's Movement Speed; user decision 2026-11-10);
 *   - "X% chance to gain a Barrier when taking damage. Interval: N s" while being hit: one per N s (damage taken often enough);
 *   - "Gains Barrier every N s" (Shrink Back, record 464003424): one per N s;
 *   - "Gains Barrier while standing still. Interval: N s" (record 711722112: gate 4000700 and node 206 at N s) in the standing-still choice: one per N s;
 *   - "If you have recently moved more than N m, gains Barrier when using a Mobility skill" (record 293619: trigger 1000074 on a Mobility Skill, node 610 on
 *     the metres of the last 4 s) while moving that far: one per Mobility use of yours (`mobilityUsesPerSecond`).
 * "on defeat" needs a kill (not on the dummy); "upon casting a Defensive Skill" is not read.
 * @returns {{ perSecond: number, sources: { source, text, perSecond, active, reason }[] }}
 */
export function barrierGainRate({ modifierTexts = [], guardSources = [], moving = true, hitRecently = true, usesPerSecondFor = () => null, moveSpeed = BASE_PLAYER_MOVE_SPEED, mobilityUsesPerSecond = 0 } = {}) {
  const sources = [];
  for (const guard of guardSources) {
    const uses = usesPerSecondFor(guard.setupKey);
    const perSecond = Number.isFinite(uses) && uses > 0 ? uses / 5 : 0;
    sources.push({ source: guard.source, text: guard.trigger, perSecond, active: perSecond > 0, skillUse: true, reason: perSecond > 0 ? `${Math.round(uses * 1000) / 1000} uses/s ÷ 5` : "the supported skill's use rate is not modeled" });
  }
  for (const line of modifierTexts) {
    if (line.origin === "derived") continue;
    const text = clean(line);
    let match = text.match(/^\+?(\d+(?:\.\d+)?)% chance to gain a Barrier for every ([\d.]+) ?m you move$/i);
    if (match) {
      const perSecond = moving ? Math.min(1, Number(match[1]) / 100) * moveSpeed.metersPerSecond / Number(match[2]) : 0;
      sources.push({ source: line.source, text: line.text, perSecond, active: perSecond > 0, movement: true, reason: moving ? `moving at ${moveSpeed.text}: ${match[1]}% per ${match[2]} m` : "standing still (Movement group)" });
      continue;
    }
    match = text.match(/^\+?(\d+(?:\.\d+)?)% chance to gain a Barrier when taking damage\. Interval: ([\d.]+) ?s\.?$/i);
    if (match) {
      const perSecond = hitRecently && Number(match[1]) > 0 ? 1 / Number(match[2]) : 0;
      sources.push({ source: line.source, text: line.text, perSecond, active: perSecond > 0, reason: hitRecently ? `taking damage (being-hit best case): one per ${match[2]} s` : "not taking damage ('Hit or blocked recently' is off)" });
      continue;
    }
    // "Gains Barrier every N s" (Pedigree of Gods core Shrink Back; game record 464003424: gate node 206 at N s, then node 301 adds
    // buff 350, the Barrier, to the holder; no other condition): one Barrier every N s (2026-11-09, 10 T claim audit G2).
    match = text.match(/^Gains (?:a )?Barrier every ([\d.]+) ?s$/i);
    if (match && Number(match[1]) > 0) {
      const perSecond = 1 / Number(match[1]);
      sources.push({ source: line.source, text: line.text, perSecond, active: true, fixedPhase: true, reason: `one every ${match[1]} s (game record 464003424: a ${match[1]} s timer adds the Barrier)` });
      continue;
    }
    match = text.match(/^Gains Barrier while standing still\. Interval: ([\d.]+) ?s\.?$/i);
    if (match && Number(match[1]) > 0) {
      sources.push({ source: line.source, text: line.text, perSecond: moving ? 0 : 1 / Number(match[1]), active: !moving, movement: true, reason: moving ? "moving (Movement group)" : `standing still: one every ${match[1]} s` });
      continue;
    }
    match = text.match(/^If you have recently moved more than ([\d.]+) ?m, gains Barrier when using a Mobility skill$/i);
    if (match) {
      const far = moving && moveSpeed.metersPerSecond * 4 > Number(match[1]), uses = Number(mobilityUsesPerSecond) || 0;
      sources.push({ source: line.source, text: line.text, perSecond: far ? uses : 0, active: far && uses > 0, movement: true, skillUse: true, reason: !moving ? "standing still (Movement group)" : !far ? `${match[1]} m not moved in 4 s at ${moveSpeed.text}` : uses > 0 ? `${Math.round(uses * 1000) / 1000} Mobility uses/s` : "no Mobility Skill used" });
    }
  }
  return { perSecond: sources.reduce((sum, item) => sum + item.perSecond, 0), sources };
}

/**
 * Barrier Burst's casts per second when each Barrier gives one cast (10 T claim audit G4, 2026-11-09). Game text (hyperlink 720): no new
 * Barrier is gained while one is held. Necklace of Firebird (record 322245) casts on the next damage taken (row 2, with Barrier Burst's
 * cooldown checked) and removes the Barrier 0.1 s after the cast (row 3: Wait [0, 10000000] = 0.1 s); a gain that lands while a Barrier
 * is held, waiting for a damage event, the cooldown or the removal, is lost. Run on whole 30 Hz frames over `seconds`:
 *   - each source fires every 1 ÷ perSecond s (on the nearest frame); a `fixedPhase` source (Shrink Back's 1 s timer, record 464003424,
 *     `inCdOnCreating`) first fires one period in, the others are averaged over their phase (a period's worth of frame offsets, at most 30);
 *   - damage taken every `damageEverySeconds` from 0 s ("Takes 10 True Damage every 0.1s", record 969115264, `inCdOnCreating` false), or
 *     every frame (the being-hit best case);
 *   - the cooldown is an elapsed check on whole frames (ceil), as the tick engine's timers;
 *   - the rate is the steady state: the casts in the second `seconds` of a run twice as long (no opening).
 * `spellBurstFillSeconds` (the full Spell Burst charge time T; user decision 2026-12-02, research/spell-burst-rounding-2026-12-02.md): Spell
 * Burst activates only at a cast that finds the charge full (gate 0x142081b20; the charge caps at full; the Spell Burst step's only caller is
 * the cast routine), so on these same cast frames an activation is the first cast at least ceil(30 T) frames after the previous one
 * (`activationsPerSecond`; null without it).
 * @returns {{ heldShare: number (the Barrier's share of the time), castsPerSecond: number, gainsPerSecond: number, lostPerSecond: number, activationsPerSecond: number|null }}
 */
export function barrierBurstCastRate({ sources = [], cooldownSeconds = 0, damageEverySeconds = 1 / 30, removalSeconds = 0.1, seconds = 60, spellBurstFillSeconds = null } = {}) {
  const FPS = 30, frames = Math.round(seconds * FPS), runFrames = 2 * frames;
  const periodic = sources.filter((source) => Number(source.perSecond) > 0).map((source) => ({ period: FPS / Number(source.perSecond), fixedPhase: Boolean(source.fixedPhase) }));
  const fillFrames = Number(spellBurstFillSeconds) > 0 ? Math.max(1, Math.ceil(Number(spellBurstFillSeconds) * FPS - 1e-9)) : null;
  if (!periodic.length || frames <= 0) return { castsPerSecond: 0, gainsPerSecond: 0, lostPerSecond: 0, activationsPerSecond: fillFrames ? 0 : null };
  const cdFrames = Math.max(0, Math.ceil(cooldownSeconds * FPS - 1e-9));
  const tickFrames = Math.max(1, Math.round(damageEverySeconds * FPS));
  const removalFrames = Math.max(0, Math.round(removalSeconds * FPS));
  const free = periodic.filter((source) => !source.fixedPhase);
  // Phase combinations: each free source steps through up to 30 offsets in its period (offsets of several free sources move together).
  const steps = free.length ? Math.max(1, Math.min(30, Math.round(Math.max(...free.map((source) => source.period))))) : 1;
  let casts = 0, gains = 0, lost = 0, activations = 0, heldFrames = 0;
  for (let step = 0; step < steps; step++) {
    const schedule = periodic.map((source) => ({ period: source.period, next: source.fixedPhase ? source.period : source.period * step / steps }));
    let held = false, removeAt = -1, lastCast = -Infinity, lastActivation = -Infinity;
    for (let frame = 0; frame < runFrames; frame++) {
      const counted = frame >= frames;
      if (frame === removeAt) { held = false; removeAt = -1; }
      for (const source of schedule) {
        while (Math.round(source.next) <= frame) {
          if (Math.round(source.next) === frame) { if (held) { if (counted) lost++; } else { held = true; if (counted) gains++; } }
          source.next += source.period;
        }
      }
      if (held && removeAt < 0 && frame % tickFrames === 0 && frame - lastCast >= cdFrames) {
        if (counted) casts++;
        if (fillFrames && frame - lastActivation >= fillFrames) { if (counted) activations++; lastActivation = frame; }
        lastCast = frame; removeAt = frame + removalFrames; if (removalFrames === 0) { held = false; removeAt = -1; }
      }
      if (held && counted) heldFrames++;
    }
  }
  const total = steps * frames / FPS;
  return { heldShare: heldFrames / (steps * frames), castsPerSecond: casts / total, gainsPerSecond: gains / total, lostPerSecond: lost / total, activationsPerSecond: fillFrames ? activations / total : null };
}

// Thrill Barrier (buff 35034, affix 83499: +20% additional Elemental Damage) and Hardened Barrier (35035, 991760: +20% additional Physical Damage): both writes
// hold only while you have a Barrier (tag 4011900). Illusory Chimera's line (record 7588029) gives both for P1 s each time a Barrier is gained: trigger 1000110
// on the Barrier tag 5100203, a layer added. The Barrier (buff 350) lasts 10 s and is refused while one is held (a refused add raises nothing), so a gain comes
// once a Barrier has ended, not at the offered rate (buff effects census item 8, 2026-12-13). "Refreshes Barrier when gaining Barrier" (713248064: trigger
// 1000112, before the cap check) removes the held one, so every offer is a gain.
export const BARRIER_SECONDS = 10;
export const BARRIER_REFRESH_LINE = /^Refreshes Barrier when gaining Barrier$/i;
/**
 * How long buffs given for `seconds` at each Barrier gain hold, with the Barrier they need. The dummy never hits you, so a Barrier runs its 10 s.
 * The wait after it ends is the first of the sources' offers: Guard counts its 5 uses from then on (record 668782592), a chance per metre is memoryless,
 * a timer runs on (its phase uniform).
 * @param {object} gains { sources (barrierGainRate's active ones), refreshes, burst: null|{ heldShare, autoShare } (Barrier Burst spends each Barrier) }
 * @returns {{ share: number, held: number, cycleSeconds: number|null }} the buffs' share of the time, the Barrier's, and the time between two gains
 */
export function barrierGainHold(gains, seconds) {
  const sources = (gains?.sources || []).filter((item) => item.perSecond > 0);
  if (!sources.length) return { share: 0, held: 0, cycleSeconds: null };
  // Barrier Burst is cast with the Barrier it spends: its casts read the buffs, its Spell Burst's automatic ones at the Barrier's share of the time.
  if (gains.burst) return { share: 1 - gains.burst.autoShare * (1 - gains.burst.heldShare), held: gains.burst.heldShare, cycleSeconds: null };
  if (gains.refreshes) { const union = (life) => 1 - sources.reduce((off, item) => off * (1 - Math.min(1, life * item.perSecond)), 1); return { share: union(Math.min(seconds, BARRIER_SECONDS)), held: union(BARRIER_SECONDS), cycleSeconds: null }; }
  const late = (item, time) => /^Guard support/.test(item.source || "") ? (time * item.perSecond < 1 ? 1 : 0)
    : /^\+?(?!100%)[\d.]+% chance to gain a Barrier for every/i.test(item.text || "") ? Math.exp(-item.perSecond * time) : Math.max(0, 1 - time * item.perSecond);
  const longest = Math.max(...sources.map((item) => 10 / item.perSecond)), steps = 2000;
  let wait = 0;
  for (let step = 0; step < steps; step++) wait += sources.reduce((product, item) => product * late(item, (step + 0.5) * longest / steps), 1) * longest / steps;
  const cycleSeconds = BARRIER_SECONDS + wait;
  return { share: Math.min(seconds, BARRIER_SECONDS) / cycleSeconds, held: BARRIER_SECONDS / cycleSeconds, cycleSeconds };
}

/** The Barrier gains barrierGainRate reads. */
export const BARRIER_GAIN_LINE = /^\+?[\d.]+% chance to gain a Barrier (?:for every|when taking damage)|^Gains (?:a )?Barrier (?:every|while standing still)|gains Barrier when using a Mobility skill$/i;
/** Lines that read whether you have a Barrier (tag 4011900) and are no Barrier Burst: "… while Barrier is active", a Blessing gained "when having Barrier". */
export const BARRIER_READER_LINE = /\bwhile Barrier is active$|\bwhen having Barrier$/i;
/**
 * Your Barrier for the lines and Blessing gains that need one (2026-12-28; before, only Guard's counted): the share of the time any source in force holds
 * it. Guard's is held throughout (user-confirmed 2026-10-10, open question guard-barrier-gates); any other lasts 10 s, is refused while one is held, and
 * waits for the next gain (barrierGainHold). Guard's own list stays apart: Barrier Burst's casts read it (barrierGainRate).
 * @param {object} p { guardSources, gains (barrierGainRate's sources), refreshes, burst (barrierGainHold's) }
 * @returns {null|{ share, waitSeconds, guard: boolean, startsFull: boolean, movement: boolean, sources: string[], gains: string[], reason: string }} null with no source in force;
 *   `startsFull`: some source needs no skill use, so the Barrier is up at engagement (user rule 2026-12-17)
 */
export function barrierInForce({ guardSources = [], gains = [], refreshes = false, burst = null } = {}) {
  const guards = guardSources.filter((source) => source.available), others = gains.filter((item) => item.active && !/^Guard support/.test(item.source || ""));
  if (!guards.length && !others.length) return null;
  const startsFull = others.some((item) => !item.skillUse && gainStartsFull({ text: item.text })), movement = others.some((item) => item.movement);
  const gainLines = others.map((item) => String(item.text));
  const names = [...new Set([...guards, ...others].map((item) => item.source))];
  if (guards.length) return { share: 1, waitSeconds: 0, guard: true, startsFull, movement, sources: names, gains: gainLines, reason: "Guard on a channeled skill keeps it up (user-confirmed 2026-10-10)" };
  const hold = barrierGainHold({ sources: others, refreshes, burst }, BARRIER_SECONDS), offered = others.reduce((sum, item) => sum + item.perSecond, 0);
  const waitSeconds = hold.cycleSeconds !== null ? hold.cycleSeconds - BARRIER_SECONDS : burst || hold.held < 1 ? 1 / offered : 0;
  return { share: hold.held, waitSeconds, guard: false, startsFull, movement, sources: names, gains: gainLines, reason: others.map((item) => `${item.source}: ${item.reason}`).join("; ") };
}
/**
 * The stacks a Blessing holds on average when every gain of it is `stacks` every `everySeconds` while you have a Barrier ("Gains N stack(s) of Tenacity
 * Blessing every N s when having Barrier", record 589220864: node 206 behind the Barrier's tag): the max while the Barrier is back, and the next stack in,
 * before the Blessing runs out (each gain renews every stack), else built anew in each Barrier.
 */
export function barrierGatedStacks({ hold, everySeconds, stacks = 1, maxStacks, durationSeconds }) {
  if (!hold || !(everySeconds > 0) || !(maxStacks > 0)) return 0;
  const gains = Math.max(1, Math.ceil(BARRIER_SECONDS / everySeconds - 1e-9)), last = (gains - 1) * everySeconds, cycle = BARRIER_SECONDS + hold.waitSeconds;
  if (hold.guard || (hold.share < 1 && cycle - last < durationSeconds) || hold.waitSeconds + everySeconds < durationSeconds) return maxStacks;
  let sum = 0;
  for (let gain = 0; gain < gains; gain++) sum += Math.min(maxStacks, stacks * (gain + 1)) * (gain < gains - 1 ? everySeconds : Math.min(durationSeconds, cycle - last));
  return sum / cycle;
}

/**
 * How a Blessing gained only under a Barrier your own skill uses give (Guard) builds from the fight's start (skill-built buffs start at 0, user rule
 * 2026-12-17): the first Barrier after Guard's 5 counted uses, the first stack with it, one more every `everySeconds`. The points of a "steps" schedule
 * (src/timed-effects.js), the level as a share of the max. Null where the Barrier is up at engagement or its uses are not measured.
 */
export function barrierBlessingOpening({ hold, guardUses = null, everySeconds, stacks = 1, maxStacks }) {
  const uses = Object.values(guardUses || {}).filter((perSecond) => perSecond > 0);
  if (!hold?.guard || hold.startsFull || !uses.length || !(everySeconds > 0) || !(maxStacks > 0)) return null;
  const first = 5 / Math.max(...uses);
  return Array.from({ length: Math.ceil(maxStacks / stacks) }, (_, gain) => [first + gain * everySeconds, Math.min(1, stacks * (gain + 1) / maxStacks)]);
}

/** The shortest "Takes N True Damage every X s" interval among the lines (record 969115264's form), or null. */
export function selfDamageIntervalSeconds(modifierTexts = []) {
  let best = null;
  for (const line of modifierTexts) {
    if (line.origin === "derived") continue;
    const match = clean(line).match(/^Takes [\d.]+ True Damage every ([\d.]+) ?s$/i);
    if (match && Number(match[1]) > 0) best = best === null ? Number(match[1]) : Math.min(best, Number(match[1]));
  }
  return best;
}
