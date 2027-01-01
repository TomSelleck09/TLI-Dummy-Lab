// Cooldown gates of the game's records (2026-12-31, user decision; research/rehan-burst-chain-2026-12-31.md §5): which printed "Cooldown: N s" or
// "Interval: N s" general Cooldown Recovery Speed shortens, decided by the line's own record, never by its wording.
//
// Whole frames are the client's reading, tested by no run in game (open question cooldown-gate-speed). Wind Rhythm (848719744) alone stays in continuous
// time, outside `scaledCooldown`: src/trigger-interval.js says why.
//
//   - Node 251, and node 6 with `calcIncress`: open again on the first server frame with N ÷ max(0.1, Cooldown Recovery Speed) ≤ the time since they
//     last opened (SS14 client, static: 0x141b21f30 for 251, 0x141b21a00 per target for 6; both divide in 0x141f57840 by attribute 6007, increased and
//     additional, read again at every check).
//   - Node 206 (its init 0x141b2bfe0 clears the same flag), a node 6 without `calcIncress`, 252 / 254 (Reaping Recovery Speed) and 610: never.
//
// The words do not tell them apart: "Triggers Lv. 25 Corruption upon inflicting damage. Cooldown: 0.2s" (288277824) keeps its time, "Trigger the Main
// Skill for every 3 m of movement. Interval: 3 s" (738426) is shortened.
//
// Whose speed: attribute 6007 is read with the tags of the affix's own source skill, and with none where it has no skill. So a gear, talent, pact or
// trait line takes the untagged lines (`cooldownRecoveryFactor`), and a support's or a skill's own line the speed of the skill it supports, the one that
// skill's own cooldown takes (the caller passes it).
import { MIN_SPEED_FACTOR, TICKS_PER_SECOND, wholeFramesAtOrAfter } from "./tick-frames.js";
import { affixCooldownGates, lineTriggerRows } from "./trigger-rows.js";

/** General Cooldown Recovery Speed as one factor, at least 0.1; `additional`: more additional lines (a percent each) for one reader. */
export const cooldownRecoveryFactor = (facts = {}, additional = []) => Math.max(MIN_SPEED_FACTOR, (1 + (Number(facts.cooldownRecoverySpeedPercent) || 0) / 100) * (1 + (Number(facts.additionalCooldownRecoverySpeedPercent) || 0) / 100) * additional.reduce((product, value) => product * Math.max(0, 1 + value / 100), 1));

/** The server frames a gate of `seconds` stays shut: it opens on the first frame with cooldown ≤ elapsed (a tie counts as over), never on its own frame. */
export const gateFrames = (seconds) => Math.max(1, wholeFramesAtOrAfter(seconds - 1e-9));

const round = (value) => Math.round(value * 10000) / 10000;
const scaledRecords = new Map();
/** Whether a record holds a gate Cooldown Recovery Speed shortens. */
export function isScaledRecord(id) {
  if (!scaledRecords.has(id)) scaledRecords.set(id, affixCooldownGates(id).some((gate) => gate.scaled));
  return scaledRecords.get(id);
}
/** The record of a modifier line whose gate Cooldown Recovery Speed shortens, or null (a fixed gate, none, or no record found). */
export function scaledGateRecord(line) {
  const id = line ? lineTriggerRows(line)?.id ?? null : null;
  return id != null && isScaledRecord(id) ? id : null;
}

/**
 * A printed cooldown at a Cooldown Recovery Speed factor: { id, printedSeconds, seconds, frames, recovery, text }, `seconds` the whole server frames it
 * stays shut. `line`: the modifier line that prints it, or `record`: its game id; `recovery` may be a function, asked only for such a gate. Null where the record's gate keeps its time, or the speed changes nothing.
 */
export function scaledCooldown(printedSeconds, recovery = 1, { line = null, record = null } = {}) {
  const printed = Number(printedSeconds);
  if (!(printed > 0) || recovery === 1) return null;
  const id = record ?? scaledGateRecord(line);
  if (id == null || !isScaledRecord(id)) return null;
  const factor = Math.max(MIN_SPEED_FACTOR, Number(typeof recovery === "function" ? recovery() : recovery) || 1);
  if (factor === 1) return null;
  const frames = gateFrames(printed / factor), seconds = frames / TICKS_PER_SECOND;
  return { id, printedSeconds: printed, seconds, frames, recovery: factor, text: `cooldown ${printed} s ÷ ${round(factor)} Cooldown Recovery Speed = ${round(seconds)} s (${frames} server frame${frames === 1 ? "" : "s"})` };
}

/** A parsed trigger with its cooldown at the build's speed: `key` names the field that holds the printed seconds; `gate` is there where it changed. */
export function withScaledCooldown(parsed, key, line, recovery) {
  const gate = parsed ? scaledCooldown(parsed[key], recovery, { line }) : null;
  return gate ? { ...parsed, [key]: gate.seconds, gate } : parsed;
}
