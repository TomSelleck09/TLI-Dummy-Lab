// What a best-case switch moves on a build, named for its Config row and the recount assumptions (src/planner.js bestCaseAssumptions): the
// lines, supports and skills that read "Hit or blocked recently", Regain events, Moved recently, Mobility Skill used recently, the dummy's Mark
// and returning projectiles. Read only from facts the switch itself does not change (the lines and supports, the Block and Evade chance, the
// Regain amounts), so a row stays listed when it is switched off (bug report 2026-12-12: "Hit or blocked recently" was read from the block
// model's applied lines, which the switch empties).
import { HIT_GAIN, REGAIN_GAIN } from "./blessing-model.js";
import { DEFLECTION_SOURCES } from "./carino-traits.js";
import { LUCKY_DAMAGE_PATTERNS } from "./lucky-damage.js";
import { PARALYSIS_ON_BLOCK_LINE } from "./combat-states.js";
import { normalizePercentageText } from "./percentage-text.js";
import { shortSourceName } from "./config-chips.js";
import { RECENTLY_SECONDS } from "./mobility-use.js";
import { BARRIER_READER_LINE } from "./barrier-sources.js";

const clausesOf = (line) => String(line.text ?? "").split(/\s*\|\s*|\s+·\s+|\r?\n/).map((text) => normalizePercentageText(text).replace(/\s+/g, " ").trim()).filter(Boolean);
const ownClauses = (planner) => (planner.modifierTexts || []).filter((line) => line && line.origin !== "derived" && !line.lineEffect).flatMap((line) => clausesOf(line).map((text) => ({ source: line.source, text })));
const named = (items) => items.map((item) => `${item.source}: ${item.text}`);
const unique = (items) => [...new Set(items)];
// The enabled supports of the active setups, and their classified clauses (planner.supportEffects).
const activeSetups = (planner) => (planner.activation?.setups || []).filter((setup) => setup.enabled !== false && (!planner.activation.activeNames || planner.activation.activeNames.has(setup.name)));
const supportClauses = (planner) => activeSetups(planner).flatMap((setup) => (planner.supportEffects?.[setup.setupKey]?.clauses || []).map((clause) => ({ ...clause, skill: setup.name })));
const namedClauses = (items) => items.map((clause) => `${clause.skill} / ${clause.support}: ${clause.text}`);
const resolverLines = (planner, key) => named((planner.lineEffects?.lines || []).filter((line) => line.condition === key));
const DEFLECTION_ON_HIT = new Set(["hitRecently", "notHitRecently"]);

/** The lines that read Regain events: "if you have Regained …", "When Regaining …", and an Agility Blessing gain or spend on Regaining that a consumption core reads (the hit pass then keeps the Regain pools). */
function regainReaderLines(planner) {
  const lines = named((planner.lineEffects?.lines || []).filter((line) => line.condition === "regained" || /^When Regaining\b/i.test(line.text || "")));
  if (planner.hitRateFacts?.consumption?.regainPools) lines.push(...named(ownClauses(planner).filter(({ text }) => /\bRegaining\b/i.test(text))));
  // A Blessing gained on each Regain (Kismet: Stone Bear's Tenacity, record 298440512; 5994797's Agility): listed whether the switch is on or not
  // (the Blessing model keeps the gain source either way, src/blessing-model.js REGAIN_GAIN).
  for (const blessing of planner.blessings?.entries || []) for (const source of blessing.gainSources || []) if (REGAIN_GAIN.test(String(source.text || ""))) lines.push(`${source.source}: ${source.text} (${blessing.name} Blessing)`);
  return unique(lines);
}

/** Everything Regain events move: those lines, and the Life Regain that refills a current-Life drain (Life lost readers) or the Life balance's consumes. */
export function regainReaders(planner) {
  const state = planner.lineEffects?.state || {}, lines = regainReaderLines(planner);
  if (Number(planner.lineEffects?.combat?.regain?.pools?.life?.uncappedPercent) > 0) {
    if (state.lifeLostDrain && state.lifeLostReaders) lines.push(`${state.lifeLostDrain.sources.join(", ")}: the drain on current Life, refilled by Life Regain (Life lost)`);
    if (consumesCurrentLife(planner)) lines.push("Life balance: the current Life consumed, refilled by Life Regain");
  }
  return lines;
}

/** The build consumes a share of current Life (the Life balance's subject, src/life-balance.js). */
export function consumesCurrentLife(planner) {
  const consumption = planner.lineEffects?.state?.resourceConsumption;
  return Boolean(planner.lineEffects?.state?.lifeBalance?.settled || consumption?.attackConsume || consumption?.skillConsume || consumption?.spiritConsume || (consumption?.skills || []).some((skill) => skill.currentLifePercent > 0));
}

/** Moved recently: "if you have recently moved …" lines and Big Stride's window after moving. */
export const movedReaders = (planner) => unique([...resolverLines(planner, "movedRecently"), ...namedClauses(supportClauses(planner).filter((clause) => clause.kind === "guaranteedAfterMoving"))]);

/** The Moved recently row's note: the distance those lines need (each with its own only when they differ) and what the switch controls. */
export function movedNote(planner) {
  const items = [
    ...(planner.lineEffects?.lines || []).filter((line) => line.condition === "movedRecently").map((line) => ({ name: shortSourceName(line.source), meters: Number(line.params?.meters) || 0, seconds: RECENTLY_SECONDS })),
    ...supportClauses(planner).filter((clause) => clause.kind === "guaranteedAfterMoving").map((clause) => ({ name: clause.support, meters: Number(clause.meters) || 0, seconds: Number(clause.seconds) || RECENTLY_SECONDS }))
  ].filter((item, index, list) => list.findIndex((other) => other.name === item.name && other.meters === item.meters) === index);
  const distances = unique(items.map((item) => item.meters)), windows = unique(items.map((item) => item.seconds)), seconds = windows.length === 1 ? windows[0] : RECENTLY_SECONDS;
  if (distances.length === 1 && distances[0] > 0) return { key: "Needs {meters} m moved in {seconds} s. Controls: {names}", params: { meters: distances[0], seconds }, names: unique(items.map((item) => item.name)) };
  return { key: "Needs movement in the last {seconds} s. Controls: {names}", params: { seconds }, names: distances.length > 1 ? items.map(({ name, meters }) => ({ name, meters })) : unique(items.map((item) => item.name)) };
}

const MOBILITY_USE_LINES = [/^Creates an Arena after using a Mobility Skill\b/i, /^Triggers Lv\. ?\d+ .+ when using an? (?:Attack )?Mobility Skill\b/i, /\bfor every Mobility Skill cast recently\b/i];
/** Mobility Skill used recently: "after using Mobility Skills" lines, Blessings and Pure Heart gained on the use, the Arena and item triggers on it, Periodic Burst and Psychic Surge. */
export function mobilityReaders(planner) {
  const mobility = new Set(planner.lineEffects?.state?.mobilitySkillNames || []);
  return unique([
    ...resolverLines(planner, "mobility"),
    ...(planner.blessings?.entries || []).flatMap((blessing) => (blessing.gainSources || []).filter((source) => /Mobility Skill/i.test(source.text || "")).map((source) => `${blessing.name} Blessing from ${source.source}`)),
    // Pure Heart (src/pure-heart.js): gained on Attack Mobility Skill use, held at max stacks.
    ...(planner.pureHeart?.gainSources || []).map((source) => `${source.source}: ${source.text} (${planner.pureHeart.active ? `Pure Heart held at ${planner.pureHeart.stacks} stacks${planner.pureHeart.damageApplies ? `, ×${Math.round(planner.pureHeart.factor * 1e6) / 1e6} additional Attack Damage on attack hits` : `; ${planner.pureHeart.damageReason}`}` : `Pure Heart inactive: ${planner.pureHeart.reason}`})`),
    ...named(ownClauses(planner).filter(({ text }) => MOBILITY_USE_LINES.some((pattern) => pattern.test(text)))),
    ...namedClauses(supportClauses(planner).filter((clause) => mobility.has(clause.skill) && ((clause.support === "Periodic Burst" && clause.kind === "speed") || clause.kind === "psychicSurge")))
  ]);
}

/** The dummy's Mark held by a support's own hits: Target Projection's Enhanced Mark and its "to Marked enemies" line. */
export const markReaders = (planner) => unique(namedClauses(supportClauses(planner).filter((clause) => clause.condition === "markedByOwnHits" || clause.kind === "enhancedMark")));

/** Stray Bird's Return on a build with a modeled Projectile hit (Carino's Evil Ouroboros has its own row, src/hero-trait-modules.js). */
// Nether King's "X% chance for Attack Horizontal Projectiles to return" (record 763512704, src/planner.js) on an Attack Horizontal Projectile
// skill of yours with a modeled hit (its tags with its supports' changes; not a Sentry's: its attacks are its own casts).
export function returningReaders(planner) {
  if (planner.lineEffects?.state?.carino?.returning) return [];
  const setups = activeSetups(planner), modeled = (keys) => (planner.skillHits || []).some((hit) => hit.modeled && keys.has(hit.setupKey));
  const projectile = new Set(setups.filter((setup) => (setup.tags || []).includes("Projectile")).map((setup) => setup.setupKey));
  const tagsOf = (setup) => { const tags = new Set(setup.tags || []); for (const tag of setup.supportAddedTags || []) tags.add(tag); for (const tag of setup.supportRemovedTags || []) tags.delete(tag); return tags; };
  const sentryKeys = new Set((planner.skillHits || []).filter((hit) => hit.profile?.sentry).map((hit) => hit.setupKey));
  const attackHorizontal = new Set(setups.filter((setup) => { const tags = tagsOf(setup); return ["Attack", "Horizontal", "Projectile"].every((tag) => tags.has(tag)) && !sentryKeys.has(setup.setupKey); }).map((setup) => setup.setupKey));
  return unique([
    ...(modeled(projectile) ? named(ownClauses(planner).filter(({ text }) => /^Normal Projectiles will return after reaching their max range\b/i.test(text))) : []),
    ...(modeled(attackHorizontal) ? named(ownClauses(planner).filter(({ text }) => /^\+?[\d.]+% chance for Attack Horizontal Projectiles to return$/i.test(text))) : [])
  ]);
}

/** The modeled lines and skills that read "Hit or blocked recently", as "source: text", switched on or off alike. */
export function hitRecentlyReaders(planner) {
  const state = planner.lineEffects?.state || {}, block = planner.block || {};
  const canBlock = [block.attackChance, block.spellChance, state.blockChance?.attack, state.blockChance?.spell].some((chance) => Number(chance) > 0);
  const clauses = ownClauses(planner), uses = [];
  // Paralysis on Blocking needs Block chance, switched on or off, as the "… if you have Blocked recently" lines below do.
  if (canBlock) uses.push(...named(clauses.filter(({ text }) => PARALYSIS_ON_BLOCK_LINE.test(text))));
  // The line resolver's conditions (src/line-conditions.js). A "not hit recently" line has the "Hit recently" choice in automatic mode.
  const manual = planner.state?.combat?.conditionMode === "manual";
  // "… if you have lost Life recently" has its own switch, "Lost Life recently" (lostLifeReaders below; user decision 2026-12-21).
  uses.push(...named((planner.lineEffects?.lines || []).filter(({ condition, ownHeld, params }) => (condition === "hitByEnemy" && !ownHeld && params?.own !== "lifeConsumed") || (condition === "notHitRecently" && manual) || (condition === "blockedRecently" && canBlock) || (condition === "evadedRecently" && Number(state.evadeChance) > 0))));
  // Vigilant Guard's Vigilance Effect after taking damage (src/support-chunk8.js), with a Shield held.
  if (state.weapon?.shield) uses.push(...namedClauses(supportClauses(planner).filter((clause) => clause.condition === "vigilanceEffect")));
  // Blessings gained when hit, and when Blocking.
  for (const blessing of planner.blessings?.entries || []) for (const source of blessing.gainSources || []) {
    if (HIT_GAIN.test(source.text || "") || (canBlock && /^(?:Blocked recently enabled|Requires blocking)/.test(source.condition || ""))) uses.push(`${blessing.name} Blessing from ${source.source}`);
  }
  // Regain events whose pool is missing Life / Energy Shield only because you are hit (no self-drain; src/regain-model.js).
  const pools = Object.values(planner.lineEffects?.combat?.regain?.pools || {});
  if (pools.some((pool) => pool.uncappedPercent > 0 && pool.intervalSeconds > 0 && !pool.drainedBy.length)) uses.push(...regainReaderLines(planner));
  // Deflection gained while hit (or not hit) recently, where a line reads Deflection (Carino – Lethal Flash, Hanging Bird).
  if (state.carino?.deflection || clauses.some(({ text }) => LUCKY_DAMAGE_PATTERNS.deflectionLucky.test(text))) {
    uses.push(...named(clauses.filter(({ text }) => DEFLECTION_SOURCES.some((rule) => DEFLECTION_ON_HIT.has(rule.kind) && rule.pattern.test(text)))));
  }
  // Barrier Burst is cast upon taking damage; Rosa's Repent to the Light stacks its Block Ratio per Block.
  for (const hit of planner.skillHits || []) if (hit.itemMainSkill?.kind === "barrierBurst") uses.push(`${hit.itemMainSkill.item || "Item"}: Barrier Burst, cast upon taking damage`);
  // A Barrier gained when taking damage that a line or a Blessing needs (src/barrier-sources.js barrierInForce).
  if ((planner.barrierHold?.readers || []).length || !planner.conditions?.barrier) uses.push(...named(clauses.filter(({ text }) => /chance to gain a Barrier when taking damage\. Interval/i.test(text) && (planner.modifierTexts || []).some((line) => BARRIER_READER_LINE.test(String(line.text ?? "").trim())))));
  if (state.rosa?.chariot?.repent?.on) uses.push(...named(clauses.filter(({ text }) => /^Gains Repent to the Light\b/i.test(text))));
  return unique(uses);
}

/** "Lost Life recently" (user decision 2026-12-21): the "… if you have lost Life recently" lines (record 638752384) the build's own Life consumes do not hold. */
export const lostLifeReaders = (planner) => unique(named((planner.lineEffects?.lines || []).filter(({ condition, ownHeld, params }) => condition === "hitByEnemy" && params?.own === "lifeConsumed" && !ownHeld)));
