// Eternity stacks set on the Config tab (user request 2026-12-29: "put something in the config for calculating eternity stacks").
//
// The Legendary belt Eternity (and its Vorax waist grafts, normal and corroded) grants stacks when an enemy is defeated, so the training
// dummy gives none: the default is 0. A number set on the Config tab (combat.eternityStacks) is read as held for the whole fight.
//
// Records (affix catalog and config_char_buff, 2026-10-31; proven): each line's row 1 is trigger 1000010 (an enemy defeated), gate 188 the
// chance, node 301 its buff on you for 45 s; row 2 (node 378) sets the buff's cap to the line's third number (120-200, corroded 240-300).
// Eternal Reign's row also asks for an Elite (tag 5001990) and its buff has the cap 10 in its own header. The five buffs are subtype 2, refresh
// rule 0 (each stack its own 45 s, the oldest out at the cap) and carry no tag, so nothing scales their Effect. Every effect sits in the buff's
// first list, written once per stack: the increased and flat writes add up, and Reign's additional damage multiplies, 1.1^stacks.
//   35045 Morale     4% damage (5719 mod 3), 1% Attack and Cast Speed (6001 / 6002 mod 3), 0.2% Skill Effect Duration (3402 mod 3, tag 5100310)
//   35046 Nightmare  2% Critical Strike Rating (4802 mod 3), 1% Critical Strike Damage (4803 mod 1), 0.5% Reaping Recovery Speed (6009 mod 3)
//   35047 Shadow     1% Skill Area (6201 mod 3), 0.25% Movement Speed (4 mod 3), 1% Projectile Speed (6005 mod 3)
//   35048 Guard      0.4% Defense (4001 / 4002 / 1601 mod 3), 0.4% Max Life (1001 mod 3), 0.4% Max Mana (1301 mod 3)
//   35050 Reign      10% additional damage (5719 mod 4), 10% Physique (field 2010019: the body's size, read by nothing)
// The table also holds Eternal Simulacra (35049) and the Low-Tier stacks; no item line in the catalogs grants them, so they are not listed here.
//
// The lines join the build's lines (origin "buff", `eternityStack`: the stack's key), so every reader of a plain line takes them. They are held
// in combat only: the town views leave them out (townPlanner).
import { effectiveGearModifierTexts } from "./engine.js";
import { markCastSpeedSource } from "./cast-speed-producers.js";

const round = (value) => Math.round(value * 1e10) / 1e10;
const plus = (perStack, body) => (stacks) => `+${round(perStack * stacks)}% ${body}`;

export const ETERNITY_STACKS = Object.freeze([
  { key: "morale", name: "Eternal Morale", buff: 35045, effects: [
    { affix: 101010131, text: plus(4, "damage"), one: "+4% damage" },
    { affix: 200000020, text: plus(1, "Attack and Cast Speed"), one: "+1% Attack and Cast Speed" },
    { affix: 101010207, text: plus(0.2, "Skill Effect Duration"), one: "+0.2% Skill Effect Duration" }] },
  { key: "nightmare", name: "Eternal Nightmare", buff: 35046, effects: [
    { affix: 101010037, text: plus(2, "Critical Strike Rating"), one: "+2% Critical Strike Rating" },
    { affix: 101010010, text: plus(1, "Critical Strike Damage"), one: "+1% Critical Strike Damage" },
    { affix: 990539, text: plus(0.5, "Reaping Recovery Speed"), one: "+0.5% Reaping Recovery Speed" }] },
  { key: "shadow", name: "Eternal Shadow", buff: 35047, effects: [
    { affix: 101010005, text: plus(1, "Skill Area"), one: "+1% Skill Area" },
    { affix: 101010040, text: plus(0.25, "Movement Speed"), one: "+0.25% Movement Speed" },
    { affix: 101010065, text: plus(1, "Projectile Speed"), one: "+1% Projectile Speed" }] },
  { key: "guard", name: "Eternal Guard", buff: 35048, effects: [
    { affix: 200000180, text: plus(0.4, "Defense"), one: "+0.4% Defense" },
    { affix: 101010102, text: plus(0.4, "Max Life"), one: "+0.4% Max Life" },
    { affix: 101010158, text: plus(0.4, "Max Mana"), one: "+0.4% Max Mana" }] },
  { key: "reign", name: "Eternal Reign", buff: 35050, cap: 10, effects: [
    { affix: 101010117, text: (stacks) => `+${round((1.1 ** stacks - 1) * 100)}% additional damage`, one: "+10% additional damage" },
    { affix: 775811, text: plus(10, "Physique"), one: "+10% Physique" }] }
].map((stack) => Object.freeze({ ...stack, effects: Object.freeze(stack.effects.map(Object.freeze)) })));
export const ETERNITY_STACK_KEYS = Object.freeze(ETERNITY_STACKS.map((stack) => stack.key));

const GRANT = /stack\(s\) of (Eternal (?:Morale|Nightmare|Shadow|Guard|Reign)) (?:on defeat|upon defeating an Elite)\b(.*)$/i;
const byName = new Map(ETERNITY_STACKS.map((stack) => [stack.name.toLowerCase(), stack]));

/** What one item line grants: { key, cap }, or null. An unrolled range reads its top. */
export function eternityGrant(text) {
  const match = String(text ?? "").replace(/\s+/g, " ").match(GRANT);
  const stack = match && byName.get(match[1].toLowerCase());
  if (!stack) return null;
  const cap = stack.cap ?? Math.max(0, ...(match[2].match(/up to (.+?) time/i)?.[1].match(/\d+/g) || []).map(Number));
  return cap > 0 ? { key: stack.key, cap } : null;
}

/**
 * The stacks the items grant, with the count set on the Config tab. `items`: the items that count (planner.equipment.candidateItems: switched-off
 * grafts, slots and extra Vorax items are out). Two lines of one stack are one buff at the larger cap. `saved` is the stored number, `stacks` the
 * one read (whole, 0 to the cap).
 * @returns {{ key: string, name: string, cap: number, source: string, saved: number, stacks: number }[]}
 */
export function eternityStackRows(items = [], saved = null) {
  const grants = new Map();
  for (const item of items) for (const text of effectiveGearModifierTexts(item)) for (const line of String(text).split("\n")) {
    const grant = eternityGrant(line);
    if (grant && !(grants.get(grant.key)?.cap >= grant.cap)) grants.set(grant.key, { cap: grant.cap, source: item.name });
  }
  return ETERNITY_STACKS.filter((stack) => grants.has(stack.key)).map((stack) => {
    const { cap, source } = grants.get(stack.key), stored = Number(saved?.[stack.key]) || 0;
    return { key: stack.key, name: stack.name, cap, source, saved: stored, stacks: Math.min(cap, Math.max(0, Math.floor(stored))) };
  });
}

// The crit model reads a planner-made line only where it carries a `lineEffect` (src/scorching-beam-critical.js); most other readers skip such a
// line, so the other effects stay plain. tests/eternity-stacks.test.js holds every effect equal to the same line printed on the belt.
const CRIT_LINE = /Critical Strike/;

/** A planner result's rows: its items that count and its own state. A stand-in planner (src/stand-in-planner.js) brings the shown items' rows. */
export const eternityRowsOf = (planner) => planner?.eternityStacks ?? eternityStackRows(planner?.equipment?.candidateItems, planner?.state?.combat?.eternityStacks);

/** The held stacks as build lines, at their total (`rows`: eternityStackRows). */
export function eternityStackLines(rows = []) {
  return rows.filter((row) => row.stacks > 0).flatMap((row) => ETERNITY_STACKS.find((stack) => stack.key === row.key).effects.map((effect) => ({
    text: effect.text(row.stacks), source: `${row.name} (${row.stacks} ${row.stacks === 1 ? "stack" : "stacks"}, Config tab)`, origin: "buff", multiplier: 1, eternityStack: row.key, recordAffix: effect.affix,
    ...(CRIT_LINE.test(effect.one) ? { lineEffect: { key: "eternityStack", kind: "heldBuff" } } : {})
  })));
}

/** The held Cast Speed (Eternal Morale) for the cast-rate ledger, whose own-line readers leave a planner-made line out: { increasedPercent, additionalPercents, sources }. */
export function eternityCastSpeed(modifierTexts = []) {
  const sources = modifierTexts.filter((line) => line.eternityStack).flatMap((line) => {
    const speed = String(line.text).match(/^\+([\d.]+)% Attack and Cast Speed$/);
    return speed ? [markCastSpeedSource({ source: line.source, text: line.text, value: Number(speed[1]), origin: "derived" }, "heldBuff")] : [];
  });
  return { increasedPercent: sources.reduce((total, item) => total + item.value, 0), additionalPercents: [], sources };
}

/** The held Reaping Recovery Speed (Eternal Nightmare) for the Ignite ledger's Reaps and the Affliction removers, which read no plain buff line: { source, text, value }. */
export const eternityReapingRecovery = (modifierTexts = []) => modifierTexts.filter((line) => line.eternityStack).flatMap((line) => {
  const match = String(line.text).match(/^\+([\d.]+)% Reaping Recovery Speed$/);
  return match ? [{ source: line.source, text: line.text, value: Number(match[1]) }] : [];
});

/** Whether the result's figures hold any stack set on the Config tab. */
export const holdsEternityStacks = (planner) => Boolean(planner?.modifierTexts?.some?.((line) => line.eternityStack));

const townViews = new WeakMap();
/** The planner as the town views read it: without the held stacks, which are combat only. The planner itself when it holds none. */
export function townPlanner(planner) {
  if (!holdsEternityStacks(planner)) return planner;
  if (!townViews.has(planner)) townViews.set(planner, { ...planner, modifierTexts: planner.modifierTexts.filter((line) => !line.eternityStack) });
  return townViews.get(planner);
}

/** The recount's assumption lines (src/planner.js). */
export function eternityStackAssumptions(rows = []) {
  return (rows || []).filter((row) => row.stacks > 0).map((row) => ({ id: `eternityStacks:${row.key}`, value: row.stacks,
    text: `${row.name}: ${row.stacks} of ${row.cap} stacks held for the whole fight (set by you on the Config tab, Eternity stacks; gained by defeating enemies, so the dummy gives none).` }));
}
