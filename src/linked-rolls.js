// Linked rolls (user request 2026-12-21): a gear line whose numbers read one game parameter ("+(25–31)% Attack and Cast Speed\n
// +(25–31)% Minion Attack and Cast Speed": config_modifier description "200000020_d1_200000425_d1_mt4", one stored roll) is one roll in the
// crafters. The table (src/data/gear/linked-rolls-ss14.generated.js, scripts/build-linked-rolls.mjs) lists the line signatures the game
// rows prove; this file reads it for a template. The stored item keeps writing every number. The game log holds one value per roll, so
// the log import (src/game-log-import.js fillTemplate, kismetRollsFromGame) gives every number of a linked roll that value (2026-12-28).
import { linkedRollSignaturesSs14 } from "./data/gear/linked-rolls-ss14.generated.js";

const RANGE = /\((-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)\)/g;

/** A template's rolled ranges in line order: [{ min, max }]. */
export function templateRanges(template) {
  return [...String(template ?? "").matchAll(RANGE)].map((match) => ({ min: Number(match[1]), max: Number(match[2]) }));
}

/** The line's wording with each rolled range as "#" (whitespace and the minus sign tidied): the table's key. */
export function linkedRollSignature(template) {
  return String(template ?? "").replace(/−/g, "-").replace(RANGE, "#").replace(/\s+%/g, "%").split("\n").map((line) => line.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
}

/**
 * For each rolled range of `template` (range index), the range index it follows: its own index when it rolls on its own, else the first
 * range of its group. A group links only when the table proves it for this wording and its ranges are the same in this template.
 */
export function linkedRollLeaders(template, table = linkedRollSignaturesSs14) {
  const ranges = templateRanges(template), leaders = ranges.map((_, index) => index);
  const groups = table?.[linkedRollSignature(template)];
  if (!groups || ranges.length < 2) return leaders;
  for (const group of groups) {
    if (!group.every((index) => index < ranges.length)) continue;
    const first = ranges[group[0]];
    if (!group.every((index) => ranges[index].min === first.min && ranges[index].max === first.max)) continue;
    const leader = Math.min(...group);
    for (const index of group) leaders[index] = leader;
  }
  return leaders;
}

/** True when some range of `template` follows another. */
export const hasLinkedRolls = (template, table) => linkedRollLeaders(template, table).some((leader, index) => leader !== index);

/**
 * `values` for the typed-roll tier rule (src/craft-item-card.js chooseSlottedTier) when range `rangeIndex` is typed: the other ranges of
 * its group read as not set (NaN), since they take the typed number too; a stale partner never keeps a tier from holding the value.
 */
export function typedLinkedValues(template, values = [], rangeIndex = 0, table) {
  const leaders = linkedRollLeaders(template, table), own = leaders[rangeIndex] ?? rangeIndex;
  return values.map((value, index) => (index !== rangeIndex && leaders[index] === own ? NaN : value));
}

/** `values` (one per range) with every follower set to its leader's value: what an edit of a linked roll writes. */
export function linkRollValues(template, values = [], table) {
  const leaders = linkedRollLeaders(template, table);
  return values.map((value, index) => (leaders[index] !== undefined && leaders[index] !== index && values[leaders[index]] !== undefined ? values[leaders[index]] : value));
}
