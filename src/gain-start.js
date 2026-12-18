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
export const START_FULL_KINDS = Object.freeze(new Set(["timer", "moving", "standing", "beingHit", "static", "held"]));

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
 * case), "timer", "held" (a held Aura or a fixed value), "static" (no event at all) or "defeat" (never on the dummy).
 */
export function gainKind(gain) {
  if (!gain) return "static";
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
