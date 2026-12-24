// Skill-built buffs start at 0 (user rule 2026-12-17; research/skill-built-buffs-zero-2026-12-17.md): in the 5 s / 20 s windows and the 60 s
// recount an own buff, stack or state whose gain needs a skill use (a press, a cast, a channel step, an attack, or a skill-use trigger row:
// 1000069 every cast instance, 1000074 your own use, 1000060 a triggered use, 1000303 a Spell Burst consumption) starts at 0 at engagement and
// builds from those uses. A gain from a timer, regeneration, standing still, moving, a held Aura or a static line starts full. A gain only
// the dummy raises (hits, crits, Reaps, ailments, Regains on hit, your Minions' damage) already starts at 0 (the 2026-11-02 rule). The
// sustained figure never moves by this rule.
//
// User answers of 2026-12-18 (the note's §6): a Blessing with both a timer gain and a skill-use gain starts full (the timer needs no skill
// use); "after using Mobility Skills" gains start at the first press; being hit / blocking (the best-case assumption) needs no skill use.
//
// One classifier for every reader: `gainKind(gain)` returns the kind, `gainStartsFull(gain)` whether a buff with this gain alone is full at
// engagement. A gain is { text, trigger?, record?: { rows: [{ trigger }] }, movement?, cycle?, ratePerSecond? } (a Blessing model gain
// source, a Blur source with its `trigger` name, a Repentance gain event): the record's trigger rows win over the wording when present.
//
// User rule of 2026-12-23: a use cast by a trigger that fires with no enemy near and no press of yours has been going on before the fight, so what it
// gives starts at its steady level ("outOfCombat"). `castOutOfCombat` / `itemCastOutOfCombat` decide it by the trigger's record; the gain carries the
// answer as `outOfCombat`. What such a cast puts on an enemy still starts clean, and the charges it would have stored are spent.
//
// This module is pure: it imports nothing and never mutates its inputs.

/** Trigger ids a skill use raises (game records; src/trigger-bus.js). */
export const SKILL_USE_TRIGGERS = Object.freeze(new Set([
  1000060, // a triggered use (Activation Medium, item trigger, Tangle / Clockwork Core casts)
  1000069, // every cast instance (presses, triggered casts, Spell Burst automatic casts, Multistrike strikes)
  1000070, // a Melee Attack cast (Rehan's Rage cost, record 434583584)
  1000071, // a Max Multistrike Count event (an attack)
  1000074, // your own use (a press, a Spell Burst automatic cast, a Multistrike repeat, a paid channel step)
  1000078, // a Warcry instance's creation (record 373852)
  1000080, // a Mobility use (record 695089, the Soldier Arena)
  1000303 // a Spell Burst consumption (record 816003904)
]));

/** Trigger ids only the dummy raises: your hits and damage on it, your Reaps, your inflictions, Regains on hit, your Minions' hits. */
export const DUMMY_TRIGGERS = Object.freeze(new Set([1000022, 1000030, 1000031, 1000032, 1000033, 1000047, 1000150, 1000160, 1001200, 1001210]));

/** The kinds that start full at engagement. */
export const START_FULL_KINDS = Object.freeze(new Set(["timer", "moving", "standing", "beingHit", "static", "held", "outOfCombat"]));

/**
 * The Activation Mediums that cast with no enemy near, each with its trigger record: no trigger event, and no gate but "the skill is ready" (node 253), the
 * interval (node 206) and what is named here. The enemy is only the cast's own target search (node 2320), and with none found the client casts all the
 * same (SS14 0x141bfd9e0). `when`: a state of yours the record asks for, read from the clause.
 * Not here, as they need an enemy or an event of the fight: Boss 142124704 and Elite 263863024 (one within range, node 189), Instruction and Rhythm
 * 183660384, Wind Rhythm 848719744, Track 919827904, Burst Activation 987090624, Motionless and Still Attack 140415664 (enemies counted, node 4),
 * Multistrike 575365504, Spell Burst 255409424, Demolisher 420453504. Not read either way, so from 0: Life 94637904 (how sealed Life counts against its
 * threshold), Sentry 909054784, Start 804376384, Root 682912704, Rejuvenation 532975264, "not at Full Life" 678640064.
 */
export const OUT_OF_COMBAT_MEDIUMS = Object.freeze({
  "Perpetual Motion": 616168704,
  "Preparation": 80629904,
  "Energy Shield": 331003744 // while Energy Shield is below its threshold: always at Max Energy Shield 0 (the clause's `esZero`)
});
// The skills the game casts with nothing to aim at: what they give is on you. An Attack, a Curse or a Warcry (its buff counts the enemies it reaches) is not one.
const UNAIMED_TAGS = new Set(["Elixir", "Empower", "Defensive", "Mobility", "Summon"]), AIMED_TAGS = new Set(["Attack", "Curse", "Warcry"]);
/**
 * Whether something casts this skill before the fight as in it: its Activation Medium's name, or null.
 * @param {object|null} setup a board setup: its tags, without those a support adds (Freezing Point's Empower does not make Blizzard a buff)
 * @param {object[]} [clauses] its support clauses (src/support-effects.js: a trigger clause names its `support`)
 */
export function castOutOfCombat(setup, clauses = setup?.supportEffects?.clauses ?? []) {
  const tags = (setup?.tags || []).filter((tag) => !(setup.supportAddedTags || []).includes(tag));
  if (!tags.some((tag) => UNAIMED_TAGS.has(tag)) || tags.some((tag) => AIMED_TAGS.has(tag))) return null;
  const mediumOf = (clause) => String(clause.support ?? "").replace(/^Activation Medium: /, "");
  const trigger = clauses.find((clause) => clause.family === "trigger" && Object.hasOwn(OUT_OF_COMBAT_MEDIUMS, mediumOf(clause)));
  return trigger && (mediumOf(trigger) !== "Energy Shield" || trigger.esZero) ? mediumOf(trigger) : null;
}
/** The same for an item's "Triggers Lv. N <skill> every N s" (records 670766272, 674459072, 835810432: node 206 alone) and "while standing still" (39246804:
 *  your own state, held before the fight). A line on a hit, a Block or an enemy near is not one, nor "when moving" (its gate is not read). */
export const itemCastOutOfCombat = (event) => event === "always" || event === "standingStill";

const DUMMY_TEXT = [
  /\bwhen Reaping\b|\bcaus(?:e|es|ed|ing) Reaping\b|\bReaps?\b(?! Purification)/i,
  /\bNon-Critical Strikes?\b/i,
  /\bon Critical Strike\b|\bupon (?:landing a )?Critical Strike\b|\bCritical Strikes? (?:land|hit)/i,
  /\bon hit\b|\bwhen hitting an? enem|\bhits? (?:an? )?enem/i,
  /\b(?:upon|when|on) (?:dealing|inflicting) (?:\w+ )?damage\b/i,
  /\bwhen inflicting\b|\bupon inflicting\b|\bper \d+ stacks? of \w+ inflicted\b|\binflicted\b/i,
  /\bRegaining\b|\bupon Regain/i,
  /when Minions deal damage/i
];
const DEFEAT_TEXT = /\bon defeat\b|\bon kill\b|\bdefeat(?:ing|ed)?\b/i;
const BEING_HIT_TEXT = /after (?:taking|being) a hit|when (?:hit\b|taking damage|being hit|you are hit)|upon taking damage|on taking damage|after being hit|\bBlock(?:ed|ing)?\b|\bevad(?:e|ing|ed)\b|Energy Shield starts? charging/i;
const USE_TEXT = [
  /\bwhen (?:using|casting|you use|you cast)\b/i,
  /\bafter using\b/i,
  /\bon (?:skill )?use\b|\bon each use\b|\bper use\b/i,
  /\bwhen consuming Spell Burst\b|\bconsum(?:es|ing) (?:a )?Spell Burst\b/i,
  /\bwhen Tangle casts a skill\b|\bgenerating Tangle\b/i,
  // Night Feather Entanglement's stacks are the activated Tangles (record 1447677), which a cast of the Clockwork Core-supported skill summons.
  /\bNight Feather Entanglement\b/i,
  /\bMobility Skills?\b/i,
  /\bElixir Skill\b.*\bcast|\bcasting an Elixir\b/i,
  /\bMax Multistrike Count\b|\bwhen (?:performing|launching) (?:a )?Multistrike\b/i,
  /\bevery time it is cast\b|\bcast recently\b|\bwhen the supported skill is cast\b/i,
  /\bchannel(?:ing|ed)? stacks?\b|\bwhile channeling\b/i
];
const MOVING_TEXT = /when moving|while moving|(?:per|every) [\d.]+ ?m(?:eters?)? (?:you )?move|meters? moved|\bm moved\b/i;
const STANDING_TEXT = /\bstanding still\b|\bstand still\b/i;
const TIMER_TEXT = /every [\d.]+ ?s\b|per second\b|\bper [\d.]+ ?s\b|Interval: ?[\d.]+ ?s|in turn\b|\bover time\b|\bregenerat/i;
const HELD_TEXT = /^(?:Has|Have|Gains?) [^.]*\b(?:Aura|fixed)\b|\bfixed Blur Rating\b|\bwhile an? Aura\b/i;

// Blur sources carry a trigger name (src/blur-sources.js parseBlurSource).
const BLUR_TRIGGER_KINDS = Object.freeze({
  "Reaping": "dummy", "Inflicting crowd control": "dummy", "Inflicting Wilt": "dummy", "Dealing Damage Over Time": "dummy", "Defeating enemies": "dummy",
  "Energy Shield starts charging": "beingHit", "Evading": "beingHit", "Fixed Blur Rating": "held", "After Blur is lost": "static",
  "Casting a Terra skill": "use", "Using the source": "use"
});

function kindFromRecord(record) {
  const rows = (record?.rows || []).filter((row) => Number.isFinite(Number(row?.trigger)));
  if (!rows.length) return null;
  if (rows.some((row) => SKILL_USE_TRIGGERS.has(Number(row.trigger)))) return "use";
  if (rows.every((row) => DUMMY_TRIGGERS.has(Number(row.trigger)) || row.minion)) return "dummy";
  return null;
}

/**
 * The kind of one gain: "use" (a skill use), "dummy" (only the dummy raises it), "moving", "standing", "beingHit" (the being-hit / blocking best
 * case), "timer", "outOfCombat" (a use cast before the fight as in it), "held" (a held Aura or a fixed value), "static" (no event at all) or "defeat" (never on the dummy).
 */
export function gainKind(gain) {
  if (!gain) return "static";
  if (gain.outOfCombat) return "outOfCombat";
  const trigger = typeof gain.trigger === "string" ? gain.trigger : null;
  if (trigger && BLUR_TRIGGER_KINDS[trigger]) return BLUR_TRIGGER_KINDS[trigger];
  if (Number.isFinite(Number(gain.trigger)) && gain.trigger !== null && gain.trigger !== "") {
    const id = Number(gain.trigger);
    if (SKILL_USE_TRIGGERS.has(id)) return "use";
    if (DUMMY_TRIGGERS.has(id)) return "dummy";
  }
  const byRecord = kindFromRecord(gain.record);
  if (byRecord) return byRecord;
  if (gain.cycle) return "use"; // True Flame Immolation's refill after each cast (src/blessing-model.js TFI_REFILL_TEXT)
  if (gain.needsDummy === true) return "dummy";
  const text = String(gain.text ?? "");
  if (DEFEAT_TEXT.test(text) && !/\bdefeated enemies? (?:nearby|recently)\b/i.test(text)) return "defeat";
  if (BEING_HIT_TEXT.test(text)) return "beingHit";
  if (DUMMY_TEXT.some((pattern) => pattern.test(text))) return "dummy";
  if (USE_TEXT.some((pattern) => pattern.test(text))) return "use";
  if (gain.movement || MOVING_TEXT.test(text)) return "moving";
  if (STANDING_TEXT.test(text)) return "standing";
  if (HELD_TEXT.test(text)) return "held";
  if (TIMER_TEXT.test(text)) return "timer";
  return "static";
}

/** Whether a buff with this gain alone is full at engagement (timer, moving, standing still, being hit, a held Aura, a static line). */
export const gainStartsFull = (gain) => START_FULL_KINDS.has(gainKind(gain));

/**
 * A buff with several gains: full at engagement when any available gain starts full (user answer 2026-12-18: a timer gain needs no skill use,
 * so a Blessing with both a timer and a skill-use gain starts full), else from 0. Gains marked `available: false` are left out.
 */
export const anyGainStartsFull = (gains = []) => (gains || []).some((gain) => gain && gain.available !== false && gainStartsFull(gain));
