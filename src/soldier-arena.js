// Legendary Soldier Spectacles: the Arena, Renown and Notoriety (user request 2026-12-05: "Can we have it as best case using frigid
// transmission then standing still"; research/build-10t-hammer-of-ash-audit-2026-12-04.md §7.1 L1, §7.2, G8). Pure: the planner hands in
// the build's facts (src/planner.js buildLineConditionState, field soldierArena), src/combat-states.js turns the result into its entries and derived lines, and
// src/press-schedule.js presses the Mobility skill on the window it returns (kind "arena").
//
// Records (SS14 extraction gamedata-2026-10-31, read-only):
// - 695089 "Creates an Arena after using a Mobility Skill. Interval: P1 s": trigger 1000080 on the Mobility tag 6000010, gate 206 cooldown
//   P1 (inCdOnCreating), node 2320 casts stone 210090 at Lv1 (proven). Stone 210090 → Split 780459: `fire_area`, a buff area of 8 s checked
//   every 0.1 s whose add-buff puts Notoriety (buff 35069, duration −1: for good) on enemies inside; `fire_extra_area`, a buff area of 8 s
//   checked every 1 s that adds Renown (buff 35068, 5 s) to you inside (proven: the Split's two areas, their durations carry no
//   calculator, so no Skill Effect Duration reaches the 8 s). The check cadence is the buff area's timer (src/area-dot-layers.js
//   areaCheckOffsets: checks at frames 0, 32, 63 … 218 of the 240); one layer per check is the item text's "Gains 1 stack of Renown every
//   1 s while inside the Arena" with the Split's 1 s (the add's flags are not decoded: inferred).
// - 964537472 "Renown lasts for P2 s": attr 3402 mod 4 on Renown's tag 5200054, P2 ÷ 5 × 100 − 100 (+100% at P2 10): 5 s → 10 s.
// - Buff 35068 Renown (config_char_buff): subtype 2, cap 3, stack mode 1, refresh rule 1 (a gain renews every stack for its 10 s,
//   research/blessing-refresh-recheck-2026-12-13.md; each ran on its own here until then), tags [5200054, Aura 5100305]; affixes 101010325 [20] (+20 Attack Critical Strike Rating: attr 4802 mod 1 on Attack 6001090)
//   and 101010017 [24] (+24% Attack Critical Strike Damage: attr 4803 mod 1), each × GetEffectScale (the caster's 3401 for the buff's tags:
//   its Aura tag takes the global "+X% Aura Effect" pool). Per layer (inferred, the precedent of the same header shape: Feline Stimulant
//   11360, Ice Cage 100020). Hyperlink 761 reads 20 / 24 / 7 / 3: "Stacks up to 3".
// - Its "+7% additional damage" per stack is 486587104 [7] in buff 35068's second affix list (the list that holds the Blessings' per-stack
//   damage; read 2026-12-13, missed before: only the first list was read). Row 1 sets local 0 = GetBuffStack(35068); row 2 is one node 101
//   write on you: attr 5719 mod 4, no tags, p0 × local 0 × GetEffectScale. So one additional factor of 7% × the stacks (+21% at 3, not
//   1.07³) × the same Aura Effect scale, on all your damage (hits, ailments, damage over time, so Reaps), not your Minions' or the
//   follower's. Proven but for one link: the list runs once for the buff, not once per layer (inferred from the Blessings' records).
// - 491409 "Ignores enemy Armor when you have at least P1 stack(s) of Renown": gate 300 GetBuffStack(35068) ≥ 4, node 107 label
//   3001110. Renown's cap is 3 (header and hyperlink 761); only 474044 "Owns P1 additional stacks of Renown" (node 621) goes past it.
//   The helmet's rows (group 5142044: 51420441 only) do not hold it; the one row that does, 80307030 ("Ignores enemy Armor … / Owns 1
//   additional stacks of Renown", the corroded tier of group 8030703 on an item of type 40 with its own Arena rows 8030701–8030704), is
//   no item in the planner's catalogs. So Inactive here (open question soldier-spectacles-renown-cap); a build holding 474044 would need it read.
// - 41688284 "Enemies with Notoriety have Giantism": node 325 keeps buff 35015 on enemies holding 35069; buff 35015's 101010204 [−5] is
//   "−5% additional Physical Damage taken" (attr 5003 mod 4) on the holder: the dummy, inside the Arena, takes it for good once Notoriety
//   lands (Notoriety's duration −1). A penalty, read as the records say.
// - 608539 "−50% additional damage against Distant enemies" (the same displayed line; src/legendary-joined-lines.js splits it): no
//   Notoriety gate, read by the Distance group (src/line-conditions.js key distant).
//
// Reading (provisional, open question soldier-spectacles-arena): the Mobility skill is pressed as rarely as keeps Renown at its cap (the
// longest press gap that never lets it drop: the last check, at frame 218, to the next Arena's first in under 10 s: 517 frames, 17.23 s here), you stand still inside the Arena the rest of the time (the Movement
// group keeps its standing-still pick; each press takes its use time, 1 s every 17.23 s here, during which the "after standing still" lines
// and Activation Medium: Motionless are kept: not modeled, at most ×0.942 on the 10 T Hammer of Ash build), and the dummy stands in
// it. Renown needs no target, so under own buffs pre-built it is full at engagement; Notoriety is held from engagement too (the first
// Arena is created before or at engagement).

import { areaCheckOffsets, FRAMES_PER_SECOND } from "./area-dot-layers.js";
import { refreshGain, refreshHeld } from "./blessing-layers.js";

export const SOLDIER_SPECTACLES = "Legendary Soldier Spectacles";
export const ARENA = Object.freeze({ affix: 695089, stone: 210090, split: 780459, seconds: 8, renownCheckSeconds: 1 });
export const RENOWN = Object.freeze({ buff: 35068, cap: 3, baseSeconds: 5, ratingPerLayer: 20, critDamagePerLayer: 24, damagePerStack: 7, damageAffix: 486587104, tags: [5200054, 5100305] });
export const GIANTISM = Object.freeze({ buff: 35015, notoriety: 35069, physicalTakenPercent: -5 });

export const ARENA_PATTERNS = Object.freeze({
  arena: /^Creates an Arena after using a Mobility Skill\. Interval: ([\d.]+) ?s$/i,
  renown: /^Gains 1 stack of Renown every ([\d.]+) ?s while inside the Arena ?\. Renown lasts for ([\d.]+) ?s$/i,
  giantism: /^Enemies with Notoriety have Giantism$/i,
  ignoresArmor: /^Ignores enemy Armor when you have at least (\d+) stack\(s\) of Renown$/i,
  armorPenetration: /^\+?([\d.]+)% Armor DMG Mitigation Penetration when you have at least (\d+) stack\(s\) of Renown$/i
});

/** Which of the Spectacles' Arena / Renown / Notoriety lines the text is (a key of ARENA_PATTERNS), or null. */
export function arenaLineKey(text) {
  const clean = String(text ?? "").replace(/\s+%/g, "%").replace(/\s+/g, " ").trim();
  return Object.keys(ARENA_PATTERNS).find((key) => ARENA_PATTERNS[key].test(clean)) || null;
}

/** True when the text is one of the Spectacles' Arena / Renown / Notoriety lines (src/combat-states.js reads them). */
export function isArenaLine(text) { return arenaLineKey(text) !== null; }

const round = (value, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * Renown layers on 30 Hz frames with a press (an Arena) every `gapFrames` from frame 0: each Arena checks at its buff area's offsets for
 * its life and adds one stack per check, up to the cap, renewing them all for `layerFrames` (src/blessing-layers.js refreshGain). Returns the steady
 * minimum and mean layer count over one press period after `warmPeriods`.
 */
export function renownLayerWalk({ gapFrames, arenaFrames = ARENA.seconds * FRAMES_PER_SECOND, checkSeconds = ARENA.renownCheckSeconds, layerFrames = 10 * FRAMES_PER_SECOND, cap = RENOWN.cap, warmPeriods = 4 } = {}) {
  const gap = Math.max(1, Math.round(gapFrames));
  const checks = areaCheckOffsets(checkSeconds, arenaFrames);
  const span = Math.max(gap * (warmPeriods + 1), arenaFrames + layerFrames + gap * 2);
  const from = span - gap;
  const adds = new Set();
  for (let press = 0; press < span; press += gap) for (const offset of checks) adds.add(press + offset);
  let state = null, min = Infinity, total = 0;
  for (let frame = 0; frame < span; frame += 1) {
    if (adds.has(frame)) state = refreshGain(state, frame, { durationSeconds: layerFrames, maxStacks: cap });
    const stacks = refreshHeld(state, frame);
    if (frame >= from) { min = Math.min(min, stacks); total += stacks; }
  }
  return { min, mean: total / gap, checks };
}

/** The longest press gap (whole frames) that keeps Renown at its cap: the Mobility press window. */
export function renownHoldFrames({ arenaFrames = ARENA.seconds * FRAMES_PER_SECOND, checkSeconds = ARENA.renownCheckSeconds, layerFrames = 10 * FRAMES_PER_SECOND, cap = RENOWN.cap } = {}) {
  let best = 0;
  for (let gap = 1; gap <= arenaFrames + layerFrames; gap += 1) if (renownLayerWalk({ gapFrames: gap, arenaFrames, checkSeconds, layerFrames, cap }).min >= cap) best = gap;
  return best;
}

/**
 * The Spectacles on this build. `lines`: the build's lines ({ clean, source, multiplier }); `input`: { mobility (an enabled Mobility skill on
 * the board), used (the "Mobility Skill used recently" condition), mobilityNames, damageReaders (your damage other than the Mobility skills'
 * own), pressSeconds (the Mobility skill's press interval when known: its cooldown, else the window), auraEffectPercent (the global pool) }.
 * @returns {null|{ entries: object[], derived: object[], window: object|null, renown: object, giantism: object }}
 */
export function resolveSoldierArena(lines = [], input = null) {
  const find = (key) => lines.filter((line) => ARENA_PATTERNS[key].test(line.clean));
  const arenaLines = find("arena"), renownLines = find("renown");
  const giantismLines = find("giantism"), armorLines = [...find("ignoresArmor"), ...find("armorPenetration")];
  if (!arenaLines.length && !renownLines.length && !giantismLines.length && !armorLines.length) return null;
  const facts = input || {};
  const entries = [], derived = [];
  const status = (line, active, reason, extra = {}) => entries.push({ line, active, reason, ...extra });
  const gateSeconds = arenaLines.length ? Math.min(...arenaLines.map((line) => Number(line.clean.match(ARENA_PATTERNS.arena)[1]))) : null;
  const renownSeconds = renownLines.length ? Math.max(...renownLines.map((line) => Number(line.clean.match(ARENA_PATTERNS.renown)[2]))) : RENOWN.baseSeconds;
  const layerFrames = Math.round(renownSeconds * FRAMES_PER_SECOND);
  const holdFrames = renownHoldFrames({ layerFrames });
  const holdSeconds = Math.max(holdFrames / FRAMES_PER_SECOND, gateSeconds || 0);
  // Why the Arena is not created (no Mobility skill, the condition off, nothing on the dummy reads Renown so the skill is not pressed).
  const blocked = !arenaLines.length ? "no \"Creates an Arena after using a Mobility Skill\" line" : !facts.mobility ? "no Mobility Skill on the skill board" : facts.used === false ? "Mobility Skill used recently is off (condition 'Mobility Skill used recently')" : !(facts.damageReaders || []).length ? "no damage of yours besides the Mobility skill's own takes Renown's bonuses, so the Mobility skill is not pressed for it (user decision 2026-11-23)" : null;
  // Pressed on the Renown window, or more rarely when its cooldown (or a set Skill use cadence) is longer.
  const press = Math.max(holdSeconds, Number(facts.pressSeconds) || 0, gateSeconds || 0);
  const walk = renownLayerWalk({ gapFrames: Math.round(press * FRAMES_PER_SECOND), layerFrames });
  const layers = blocked ? 0 : press <= holdSeconds + 1e-9 ? RENOWN.cap : walk.mean;
  const scale = 1 + (Number(facts.auraEffectPercent) || 0) / 100;
  const names = (facts.mobilityNames || []).join(", ") || "the Mobility skill";
  const arenaText = `${names} pressed every ${round(press)} s (the longest gap that keeps ${RENOWN.cap} Renown: an 8 s Arena checking every 1 s, frames ${walk.checks.join(", ")}; each check renewing every stack for ${round(renownSeconds)} s, cap ${RENOWN.cap}: ${round(holdSeconds)} s), standing still inside the Arena the rest of the time (best case; provisional)`;
  for (const line of arenaLines) status(line, !blocked, blocked || arenaText, { provisional: true, bodies: [] });
  const rating = round(RENOWN.ratingPerLayer * layers * scale), critDamage = round(RENOWN.critDamagePerLayer * layers * scale), damage = round(RENOWN.damagePerStack * layers * scale);
  const renownReason = blocked || `${round(layers)} Renown layer(s) while inside the Arena, in combat only (buff 35068, cap ${RENOWN.cap}; per layer +${RENOWN.ratingPerLayer} Attack Critical Strike Rating and +${RENOWN.critDamagePerLayer}% Attack Critical Strike Damage, layers read as stacking: inferred; and +${RENOWN.damagePerStack}% × the stacks as one additional factor on all your damage, ${RENOWN.damageAffix}; each × the Aura Effect scale ${round(scale)})`;
  const renownBodies = blocked ? [] : [`+${rating} Attack Critical Strike Rating`, `+${critDamage}% Attack Critical Strike Damage`, `+${damage}% additional damage`];
  for (const line of renownLines) status(line, !blocked, renownReason, { provisional: true, bodies: renownBodies });
  if (!blocked && layers > 0) for (const text of renownBodies) derived.push({ text, source: renownLines[0]?.source || arenaLines[0]?.source || SOLDIER_SPECTACLES, conditionText: renownReason });
  const taken = GIANTISM.physicalTakenPercent;
  const giantismReason = blocked || `the dummy inside the Arena holds Notoriety (buff 35069, for good once applied), so Giantism (buff 35015): ${taken}% additional Physical Damage taken (101010204), held from engagement (provisional)`;
  for (const line of giantismLines) status(line, !blocked, giantismReason, { provisional: true, bodies: blocked ? [] : [`${taken}% additional Physical Damage taken`] });
  if (!blocked && giantismLines.length) derived.push({ text: `${taken}% additional Physical Damage taken`, source: giantismLines[0].source, conditionText: giantismReason });
  for (const line of armorLines) {
    const need = Number((line.clean.match(ARENA_PATTERNS.ignoresArmor) || line.clean.match(ARENA_PATTERNS.armorPenetration))?.at(-1));
    status(line, false, `Renown caps at ${RENOWN.cap} stacks (buff 35068's header; hyperlink 761 "Stacks up to 3"), so ${need} stacks need an "Owns N additional stacks of Renown" source (474044), which no item here carries (open question soldier-spectacles-renown-cap)`, { provisional: true, bodies: [] });
  }
  return { entries, derived, window: !blocked && arenaLines.length ? { kind: "arena", source: arenaLines[0].source, seconds: holdSeconds, label: `Renown held at ${RENOWN.cap} by the Arena (${arenaLines[0].source}): ${round(holdSeconds)} s` } : null, renown: { layers: round(layers, 6), holdSeconds, pressSeconds: press, scale, gateSeconds }, giantism: { active: !blocked && giantismLines.length > 0, physicalTakenPercent: taken } };
}
