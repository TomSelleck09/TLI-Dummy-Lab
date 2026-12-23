import { effectiveGearModifierTexts } from "./engine.js";
import { normalizePercentageText } from "./percentage-text.js";
import { FIXED_BLUR_RATING } from "./blur-sources.js";
import { slateTalentLines } from "./nether-king-authority.js";

// Blur lost while it is held (user decision 2026-12-07, "Yes both on"; research/stealth-stab-blur-refresh-2026-12-07.md). Every node 302
// removal of Blur's buff 220 raises "losing one layer" (1000120) with Blur's tags (SS14 client 0x141f71a20, reason 1; proven), even when a
// fresh Blur is held again in the same call. The removers that fire while Blur is held:
//   Valerie's Night Stroll (records 537278 / 63845): trigger 1000112 (a Blur applied to you, raised in the add before its cap check) behind
//     gate 206 (1 s, whole frames), node 302 on buff 220: a Blur gain attempt at most once per gate removes the held Blur and a new one is
//     added in the same call (the refresh). Inferred: the per-type gate 0x141f71dc0 does not count Blur (its type 1 reads −1) and the 1000112
//     listener runs synchronously inside the add (open question blur-refresh-stealth-stab).
//   Stab In The Back (record 112064): node 302 on each Main Skill cast that finds Blur (src/consumption-procs.js).
// The 1000120 Blur-tag holder that moves damage is Stealth Stab (record 336253: one buff, refreshed while alive, +P2% additional damage, no
// tags, for P1 s). Its share of the time: E[min(X, N)] ÷ E[X] over the interval X between removals. Refresh: X = T + Exp(λ), the gate T
// (whole frames) then a wait for the next Blur gain attempt (λ a second), so E[min(X, N)] = T + (1 − e^{−λ(N − T)}) ÷ λ for N ≥ T (N ÷ … for
// N < T) and E[X] = T + 1 ÷ λ. Stab In The Back: periodic removals at r a second, min(1, N × r). Several removers: 1 − Π(1 − share), read
// as independent (provisional).
export const BLUR_REFRESH_LINE = /^Refreshes Blur upon gaining Blur\b/i;
export const STAB_IN_THE_BACK_LINE = /loses Blur after casting a Main Skill/i;
const FRAME = 1 / 30;

/** The removers' parse of the build's lines: Valerie's refresh gate (seconds, whole frames) and whether Stab In The Back is on the build. */
export function blurLossRemoverLines(lines = []) {
  let refreshGateSeconds = null, stab = false;
  for (const line of lines) {
    const text = String(line?.text ?? line ?? "").replace(/\s+/g, " ").trim();
    if (BLUR_REFRESH_LINE.test(text)) {
      const gate = Number(text.match(/Interval: ?([\d.]+) ?s/i)?.[1]);
      const seconds = Number.isFinite(gate) && gate > 0 ? Math.ceil(gate / FRAME - 1e-9) * FRAME : 1;
      refreshGateSeconds = refreshGateSeconds == null ? seconds : Math.min(refreshGateSeconds, seconds);
    }
    if (STAB_IN_THE_BACK_LINE.test(text)) stab = true;
  }
  return { refreshGateSeconds, stab };
}

/** One remover's share of the time an N s "after Blur ends" buff is up. */
export function blurLossRemoverShare(remover, seconds) {
  const N = Math.max(0, Number(seconds) || 0);
  if (!(N > 0) || !remover) return 0;
  if (remover.kind === "refresh") {
    const T = Math.max(0, Number(remover.gateSeconds) || 0), lambda = Number(remover.attemptsPerSecond);
    if (lambda === Infinity) return Math.min(1, N / Math.max(T, FRAME));
    if (!(lambda > 0)) return 0;
    const held = N <= T ? N : T + (1 - Math.exp(-lambda * (N - T))) / lambda;
    return Math.max(0, Math.min(1, held / (T + 1 / lambda)));
  }
  const rate = Number(remover.removalsPerSecond);
  return rate > 0 ? Math.min(1, N * rate) : 0;
}

/** Combined share of several removers (1 − Π(1 − share), independent: provisional). */
export function blurLossShare(removers = [], seconds) {
  return 1 - (removers || []).reduce((rest, remover) => rest * (1 - blurLossRemoverShare(remover, seconds)), 1);
}

// `prismLines`: the active Ethereal Prism lines (modifierTexts origin "prism"): Phantasmagoria's "Has 120 point(s) of fixed Blur Rating"
// (record 473158944) and any prism Blur line (build-12t review F1, 2026-11-30).
// `loss`: the removers that end Blur while it is held ({ removers: [{ kind: "refresh", gateSeconds, attemptsPerSecond, how } | { kind:
// "consume", removalsPerSecond, how }], unmeasured?, unread? }, src/planner.js): with Blur active they hold Stealth Stab's after-end damage at
// its share of the time (blurLossShare), beside the Blur-active sources.
/** Marks a Blur damage source whose value follows the Blur Rating (a non-enumerable `perRating`, kept off the planner result). */
export function markPerRating(entry) {
  return Object.defineProperty(entry, "perRating", { value: true, enumerable: false });
}

export function calculateBlurEffects({ equipment, talents = [], slates = [], active = false, recentlyEnded = false, hasSource = false, prismLines = [], loss = null } = {}) {
  const texts = [], ratingGainSources = [];
  const add = (text, source, multiplier = 1) => texts.push({ text: normalizePercentageText(text), source, multiplier });
  for (const item of equipment?.candidateItems || []) for (const text of effectiveGearModifierTexts(item)) {
    add(text, item.name);
    const gain = text.match(/^Grants ([\d.]+) Blur Rating per second when equipped in the right Ring slot$/i);
    if (gain && item.slot === "rightRing") ratingGainSources.push({ source: item.name, value: Number(gain[1]) });
  }
  for (const panel of talents) for (const node of panel.allocatedNodes || []) if (node.rank > 0 && !node.replacedBy) for (const text of (node.description || "").split("|")) add(text.trim(), panel.name, node.rank * (node.inverseEffectMultiplier ?? 1));
  // Selected cores (talent batch T4): the Warlock core Daze and the Shadowmaster core Stealth Stab are Blur effects
  // too. Daze is one state (a boolean below), so a Daze slate plus the Daze core still count once (cores never stack, user rule 2026-10-21; Q7).
  for (const panel of talents) for (const core of panel.activeCores || []) for (const text of (core.description || "").split("|")) add(text.trim(), `${panel.name} core: ${core.name}`);
  for (const slate of slates) for (const text of slateTalentLines(slate)) add(text.replace(/^.*:\s*/, ""), slate.name);
  for (const line of prismLines) for (const text of String(line.text ?? "").split("\n")) if (text.trim()) add(text.trim(), line.source, line.multiplier ?? 1);
  // Blur Effect can close a longer modifier: Valerie's Night Stroll (corroded) "Refreshes Blur upon gaining
  // Blur , Interval: 1s. +49% Blur Effect" is one line, so the clause after a sentence break counts too.
  const effectPercent = texts.reduce((sum, line) => sum + (Number(line.text.match(/(?:^|[.;]\s+)([+-]?[\d.]+)% Blur Effect$/i)?.[1]) || 0) * line.multiplier, 0);
  // A fixed Blur Rating ("Has 120 points of fixed Blur Rating", src/blur-sources.js FIXED_BLUR_RATING) replaces the held 100, past
  // that cap like a fixed Fervor Rating (legendary audit batch 1; the highest fixed value is used: provisional).
  const fixedRatings = texts.map((line) => Number(line.text.match(FIXED_BLUR_RATING)?.[1])).filter((value) => value > 0);
  const rating = active ? (fixedRatings.length ? Math.max(...fixedRatings) : 100) : 0;
  const damageSources = [], movementSources = [];
  // Stealth Stab (Shadowmaster core): each clause by its own text (batch 7 badge fixes, 2026-10-28: the after-Blur damage keyed on the
  // "-15% additional damage taken while Blur is active" clause, so that defence clause moved the damage). `stealth`: an after-Blur
  // damage line (the Blur group compares its window, src/planner.js); `stealthTaken`: the damage-taken clause (defence only).
  // A line naming the core with neither clause ("[Stealth Stab]" alone) keeps both at the core's values; copies count once (the largest).
  let stealth = false, stealthTaken = false, afterEndPercent = 0, afterEndSeconds = 0, refresh = false, daze = false;
  for (const line of texts) {
    if (line.multiplier <= 0) continue;
    const dot = line.text.match(/^Blur gains an additional effect:\s*\+([\d.]+)% (additional )?Damage Over Time for (?:each|every 1) Blur Rating$/i);
    // `perRating` (not enumerable: no result field): its value follows the Blur Rating (Stab In The Back's cycle reads it at the Rating's average,
    // src/stab-blur-cycle.js).
    if (dot && active) damageSources.push(markPerRating({ source: line.source + " · Blur", value: Number(dot[1]) * line.multiplier * rating * (1 + effectPercent / 100), additional: Boolean(dot[2]) }));
    if (/\bDaze\b|additional Ailment Damage while Blur is active/i.test(line.text)) daze = true;
    const body = line.text.replace(/^\[[^\]]+\]\s*/, "");
    const afterEndLine = body.match(/(?:^|\s)\+([\d.]+)% additional damage for ([\d.]+) ?s after Blur ends$/i);
    const takenLine = /additional damage taken while Blur is active/i.test(body);
    if (afterEndLine) { stealth = true; afterEndPercent = Math.max(afterEndPercent, Number(afterEndLine[1]) * line.multiplier); afterEndSeconds = Math.max(afterEndSeconds, Number(afterEndLine[2]) || 0); }
    if (takenLine) stealthTaken = true;
    // The bare core (record 336253's own parameters: 3 s, +25%).
    if (/Stealth Stab/i.test(line.text) && !afterEndLine && !takenLine) { stealth = true; stealthTaken = true; afterEndPercent = Math.max(afterEndPercent, 25); afterEndSeconds = Math.max(afterEndSeconds, 3); }
    if (/^Refreshes Blur upon gaining Blur/i.test(line.text)) refresh = true;
    const movement = line.text.replace(/^Feline Steps:\s*/i, "").match(/^\+([\d.]+)% Movement Speed$/i);
    if (movement) movementSources.push({ source: line.source, value: Number(movement[1]) * line.multiplier });
  }
  if (daze && active) damageSources.push({ source: "Daze · Blur active", value: 25, additional: true });
  // Blur lost and held again (user decision 2026-12-07): a remover firing while Blur is held makes "Blur active" and "after Blur ends" hold
  // together; the after-end damage at its share of the time (`blurLoss` marks it: Blur's held share and the loop's Blur readers leave it alone).
  let afterEndHeld = null;
  const removers = (loss?.removers || []).filter((remover) => remover && (remover.kind === "refresh" ? Number(remover.attemptsPerSecond) > 0 : Number(remover.removalsPerSecond) > 0));
  if (active && stealth && afterEndPercent > 0 && afterEndSeconds > 0 && removers.length) {
    const share = blurLossShare(removers, afterEndSeconds);
    if (share > 0) {
      const round4 = (value) => Math.round(value * 10000) / 10000;
      const reason = `${removers.map((remover) => remover.how).join("; ")}: each removal raises "Blur ends" (1000120) with Blur held again, so Stealth Stab's +${round4(afterEndPercent)}% for ${afterEndSeconds} s is up ${round4(share * 100)}% of the time (game records 336253, 537278 / 112064; provisional: open question blur-refresh-stealth-stab)${loss?.unmeasured ? " (rates not measured on this pass: held)" : ""}`;
      afterEndHeld = { share, seconds: afterEndSeconds, percent: afterEndPercent, removers, reason, provisional: true };
      damageSources.push({ source: "Stealth Stab · after Blur ends (Blur lost and held again)", value: afterEndPercent * share, additional: true, hit: true, blurLoss: true });
    }
  }
  const afterEnd = !active && hasSource && recentlyEnded && stealth;
  if (afterEnd) damageSources.push({ source: "Stealth Stab · within 3s after Blur ends", value: afterEndPercent, additional: true, hit: true });
  const ratingGainPerSecond = ratingGainSources.reduce((sum, source) => sum + source.value, 0);
  // `fixedRating` (not enumerable: no result field): a fixed Rating (node 639) neither falls nor is renewed.
  return Object.defineProperty({ crowdControlEffectPercent: daze && active ? 40 : 0, active, rating, effectPercent, damageSources, movementSources, refresh, afterEnd, ...(afterEndHeld ? { afterEndHeld } : {}), stealth, stealthTaken, ratingGainSources, ratingGainPerSecond, ratingDecayPerSecond: 10, netRatingPerSecond: active ? ratingGainPerSecond - 10 : 0, damageTakenFactor: active && stealthTaken ? 0.85 : 1, avoidancePercent: rating * 0.25 * (1 + effectPercent / 100) }, "fixedRating", { value: fixedRatings.length > 0, enumerable: false });
}
