// Sentries and Multistrike (2026-12-16; Imperial Iron Sentry's "<A Random Attack Sentry or Spell Sentry Affix>" option, and any other carrier of
// the same records). Read by src/skill-hit-model.js calculateSkillHit for every Sentry hit, so every Sentry skill the records allow takes them.
//
// Records (affix catalog 2026-10-31; proven at the data level):
// - 205403328 "Sentries can perform Multistrike": node 107 adds label 3001510 to the holder (filter 1, target 1), with no tag. Ghost Blade
//   Einherjar's own stone affix 934812 "Sentries placed by this skill can Multistrike" is the same label on the holder with the skill's own
//   tag (mine [5000002]); the label has no name in config_char_label.
// - 747056704 "+P1% additional damage for deployed Sentries when they Multistrike": row 1 node 111 runs row 2 on filter 117 (your own units:
//   the Sentries you deploy); row 2 node 101 writes attr 5719 (All Damage) mod 4 (one additional factor) = p0 on that unit, `mine`
//   [4000810], so only while the Sentry holds the Multistriking state.
// - config_modifier: Imperial Iron Sentry's normal and corroded rows of the option both read "205403328_747056704_d1_mt6" (the same two
//   affixes); the corroded row is the larger roll (95–105 against 60–70).
// - Ghost Blade Einherjar's lock 30560 runs on its Sentry (node 111, filter 117) a row triggered by event 1000100 with `mine` [4000810]: a
//   deployed Sentry does gain the Multistriking state when it Multistrikes.
// - Game manual 1001011723 (sourced): "Sentries' stats are inherited from the player, so their damage stat calculation should be the same as
//   the player's. However, Sentries cannot activate Spell Burst or Multistrike." The label lifts the second sentence.
//
// Reading (inferred links; open question sentry-multistrike, with the alternatives):
// (1) The label on the player lets every Sentry you deploy Multistrike (the Sentry's roll reads its owner's label, as the stone copy's
//     "Sentries placed by this skill can Multistrike" must). The roll site (0x141df07b0) was not traced for a Sentry (REA needs the game
//     closed).
// (2) A Sentry's Multistrike chance, increment and initial count are the player's (manual 1001011723: its stats are inherited): the build's
//     "+X% chance to Multistrike" (8111357 / 101080006), the supported skill's supports (200000350 and its increment), field 2006240 /
//     attr 6350 / field 2006252, plus a write on the Sentry itself (Ghost Blade's own +100%, 549425).
// (3) Multistrike is for Attack Skills (the Multistrike support "Supports Attack Skills"; the glossary's "additional attack"): an Attack
//     Sentry Multistrikes, a Spell Sentry does not (the item's pool pairs this option with a Spell Sentry one, Spell Burst).
// (4) Each strike of a Sentry's sequence takes one Sentry cast interval at its Cast Frequency (attr 6321): the "+20% Attack Speed during
//     Multistrikes" (101010509, attr 6001) does not reach Cast Frequency, and the Sentry's own form, "+X% Cast Frequency when a Sentry launches
//     a Multistrike" (568346: attr 6321 behind 4000810), would be meaningless if the repeats took no time; no catalog line carries 568346. So
//     the Sentry's strikes per second do not move.
// (5) The state is held on every strike of a sequence that rolls at least one extra attack, the first included (the player's cast routine,
//     reading B of 2026-12-07, carried to the Sentry's casts): the +X% reaches those strikes, multistrikeSequence's state-held factor
//     (`repeatAdditionalPercent`).
// (6) Ghost Blade Einherjar keeps its own cycle (src/attack-hit-profiles.js: the 1 s lock after each sequence); its own +100% chance
//     puts every strike in a multistriking sequence, Explosion included (Split 623651 fires the Explosion on its repeat-cast branch, inside the
//     sequence), so the +X% is one factor on all its hits.
// (7) A skill with its own label (Ghost Blade Einherjar) inherits your Multistrike chance, increment and initial count as (2) does (user
//     decision 2026-12-16, Ghost Blade ES audit G2: Have Fun's Multistrike reaches the Sentries): its Sentry's chance is its own +100% (549425,
//     field 2006240 on the Sentry) + yours, and its increment one attr 6350 pool, the skill's own 15% per Sentry (394116, mod 1 on the Sentry)
//     + yours (the Multistrike support's 526048, mod 1 on [this skill]), × Heroes (779412224, mod 4 on the Sentry). That the Sentry reads the
//     player's [this skill] writes is the inferred link (manual 1001011723). The sequence itself is src/minion-sentry-batch6.js ownSentrySequence.
//     Not carried: the hero model's Multistrike states (Erika's Stalker damage, Cat's Punches' initial count per Stalker stacks, Hunting
//     Instinct, Cat Dive), which are the player's own sequences' (open question sentry-multistrike).
import { normalizePercentageText } from "./percentage-text.js";

export const SENTRY_MULTISTRIKE_GRANT_LINE = /^Sentries can perform Multistrike$/i;
export const SENTRY_MULTISTRIKE_DAMAGE_LINE = /^\+?\s*(\d+(?:\.\d+)?)\s*% additional damage for deployed Sentries when they Multistrike$/i;
// The same line with its roll range unrolled (a catalog or crafter preview: "+(95–105)% …"), for its badge only.
const SENTRY_MULTISTRIKE_DAMAGE_ANY = /^\+?\s*\(?\s*\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?\s*\))?\s*% additional damage for deployed Sentries when they Multistrike$/i;
const GRANT_RECORD = 205403328, DAMAGE_RECORD = 747056704;

const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
const round = (value) => Math.round(value * 10000) / 10000;
const sum = (lines) => lines.reduce((total, line) => total + (Number(line.value) || 0), 0);

/** The build's Sentry Multistrike lines: { grants: [{ source, text }], damage: [{ source, text, value }] }. */
export function sentryMultistrikeLines(modifierTexts = []) {
  const grants = [], damage = [];
  for (const line of modifierTexts || []) {
    for (const part of String(line?.text ?? "").split(/\r?\n/)) {
      const text = clean(part);
      if (SENTRY_MULTISTRIKE_GRANT_LINE.test(text)) grants.push({ source: line.source, text });
      const match = text.match(SENTRY_MULTISTRIKE_DAMAGE_LINE);
      if (match) damage.push({ source: line.source, text, value: Number(match[1]) * (line.multiplier ?? 1) });
    }
  }
  return { grants, damage };
}

/** Whether the build grants every Sentry Multistrike (record 205403328's label 3001510). */
export const buildGrantsSentryMultistrike = (modifierTexts = []) => sentryMultistrikeLines(modifierTexts).grants.length > 0;

/**
 * Your Multistrike stats a deployed Sentry inherits (reading (2) / (7) above): the chance (field 2006240), increment (attr 6350) and initial
 * count (field 2006252) lines that reach the Sentry skill's query: its supports' "this skill" writes and the build's untagged lines (the hit's
 * Multistrike lines: supports + src/passive-support-lines.js). Every such line counts whatever its clause badge reads (the badge follows this).
 * @returns {{ chancePercent, incrementPercent, initialCountBonus, lines: object[] }}
 */
export function inheritedSentryMultistrike(multistrikeLines = []) {
  const lines = (multistrikeLines || []).filter((line) => ["chance", "increment", "initial"].includes(line?.kind) && Number.isFinite(Number(line.value)));
  const of = (kind) => lines.filter((line) => line.kind === kind);
  return { chancePercent: sum(of("chance")), incrementPercent: sum(of("increment")), initialCountBonus: Math.floor(sum(of("initial").filter((line) => line.value > 0))), lines };
}

/**
 * One Sentry hit's Multistrike reading, or null when the build carries none of these lines and the skill has no Multistrike of its own.
 * @param {object} p
 * @param {object} p.profile the Sentry skill's hit profile (profile.sentry; profile.sentry.ownMultistrike for a skill with its own label)
 * @param {Set<string>} p.skillTags the setup's tags after its supports' tag changes
 * @param {object[]} p.modifierTexts the build's lines
 * @param {object[]} p.multistrikeLines the hit's Multistrike lines (supports, passive build lines, the skill's own): kinds chance / increment / initial
 * @param {string|null} p.inactiveReason the hit's own inactive reason
 * @param {Function} p.sequence src/skill-hit-model.js multistrikeSequence (passed in: no import cycle with the hit model)
 * @returns {{ active, reason, own, granted, attack, chancePercent, incrementPercent, initialCountBonus, expectedExtraAttacks, stateShare,
 *   sequenceFactor, stateFactor, stateAdditionalPercent, grants, damage, lines, note } | null}
 */
export function sentryMultistrikeState({ profile, skillTags = new Set(), modifierTexts = [], multistrikeLines = [], inactiveReason = null, sequence = null } = {}) {
  if (!profile?.sentry) return null;
  const { grants, damage } = sentryMultistrikeLines(modifierTexts);
  const own = profile.sentry.ownMultistrike || null;
  // A skill with its own label (Ghost Blade Einherjar) carries a state whenever it inherits your Multistrike lines (reading (7)).
  const inherited = own ? inheritedSentryMultistrike(multistrikeLines) : null;
  if (!grants.length && !damage.length && !inherited?.lines.length) return null;
  const attack = skillTags.has("Attack");
  // Each 747056704 copy is its own mod 4 write: one factor each, all behind the same state.
  const stateAdditionalPercent = (damage.reduce((product, line) => product * Math.max(0, 1 + line.value / 100), 1) - 1) * 100;
  const base = { own: Boolean(own), granted: grants.length > 0, attack, grants, damage, stateAdditionalPercent };
  const inactive = (reason) => ({ ...base, active: false, reason, chancePercent: 0, incrementPercent: 0, initialCountBonus: 0, expectedExtraAttacks: 0, stateShare: 0, sequenceFactor: 1, stateFactor: 1, lines: [], note: `${profile.name}: ${reason}.` });
  if (inactiveReason) return inactive(`does not fire (${inactiveReason})`);
  if (!attack) return inactive("a Spell Sentry does not Multistrike (Multistrike is for Attack Skills: the Multistrike support's \"Supports Attack Skills\")");
  if (own) {
    // A skill with its own label and cycle (Ghost Blade Einherjar): its own +100% chance puts every strike in a multistriking sequence. Its
    // sequence (src/minion-sentry-batch6.js ownSentrySequence, on profile.sentry.ownSequence) reads its own chance + the inherited lines.
    const seq = profile.sentry.ownSequence || null;
    const chancePercent = seq?.chancePercent ?? own.chancePercent + inherited.chancePercent;
    const expected = seq?.expectedExtraAttacks ?? Math.max(1, chancePercent / 100);
    const inheritedState = inherited.lines.length ? { chancePercent: inherited.chancePercent, incrementPercent: inherited.incrementPercent, initialCountBonus: inherited.initialCountBonus, sources: [...new Set(inherited.lines.map((line) => line.source))] } : null;
    const inheritText = inheritedState ? `; it inherits your Multistrike (${inheritedState.sources.join(", ")}; game manual 1001011723, provisional, open question sentry-multistrike): ${round(chancePercent)}% chance (its own +${own.chancePercent}% + your +${round(inheritedState.chancePercent)}%), E = ${round(expected)} extra attacks per sequence` : "";
    const ownFields = { chancePercent, incrementPercent: seq?.incrementPercent ?? 0, initialCountBonus: seq?.initialCountBonus ?? 0, expectedExtraAttacks: expected, stateShare: 1, sequenceFactor: 1, ...(inheritedState ? { inherited: inheritedState } : {}) };
    if (!damage.length) {
      if (!inheritedState) return { ...inactive(`already Multistrikes by its own label (record ${own.record}); "Sentries can perform Multistrike" adds nothing to it`), active: false, grantRedundant: true };
      return { ...base, active: true, reason: null, ...ownFields, stateFactor: 1, ...(grants.length ? { grantRedundant: true } : {}), lines: [], note: `${profile.name}: Multistrikes on every attack (its own label, record ${own.record})${inheritText}.` };
    }
    const stateFactor = 1 + stateAdditionalPercent / 100;
    const lines = [{ source: damage.map((line) => line.source).join(" + "), text: `${damage.map((line) => line.text).join("; ")}: ${profile.name} Multistrikes on every attack by its own label (record ${own.record}) and its own +${own.chancePercent}% chance (record ${own.chanceRecord})${inheritedState ? ` + your inherited +${round(inheritedState.chancePercent)}%` : ""}, so every strike of its cycle, the Explosion included, holds the Multistriking state 4000810: ×${round(stateFactor)} (record ${DAMAGE_RECORD}: attr 5719 mod 4 behind 4000810 on the Sentry; provisional, open question sentry-multistrike)`, value: stateAdditionalPercent, category: "Additional damage" }];
    return { ...base, active: true, reason: null, ...ownFields, stateFactor, lines, note: `${profile.name}: Multistrikes on every attack (its own label, record ${own.record})${inheritText}: "+X% additional damage for deployed Sentries when they Multistrike" ×${round(stateFactor)} on all its hits (provisional).` };
  }
  if (!grants.length) return inactive("cannot Multistrike: a Sentry needs label 3001510 (\"Sentries can perform Multistrike\", record 205403328; manual 1001011723), which the build does not grant");
  // The inherited lines (reading (2)), one source with the own-label branch above.
  const { chancePercent, incrementPercent, initialCountBonus } = inheritedSentryMultistrike(multistrikeLines);
  if (!(chancePercent > 0)) return inactive("can Multistrike (\"Sentries can perform Multistrike\"), but has no Multistrike chance (inherited from you: the build's \"+X% chance to Multistrike\" lines and the skill's supports, field 2006240), so no sequence rolls an extra attack");
  if (typeof sequence !== "function") throw new TypeError("sentryMultistrikeState needs the hit model's multistrikeSequence");
  const plain = sequence({ chancePercent, incrementPercent, initialCountBonus });
  const held = sequence({ chancePercent, incrementPercent, initialCountBonus, repeatAdditionalPercent: stateAdditionalPercent });
  const sequenceFactor = plain.averageDamageFactor, stateFactor = plain.damagePerCycle > 0 ? held.damagePerCycle / plain.damagePerCycle : 1;
  const lines = [];
  if (Math.abs(sequenceFactor - 1) > 1e-12) lines.push({ source: "Multistrike (Sentry)", text: `${profile.name} Multistrikes (${grants.map((line) => `"${line.text}", ${line.source}`).join("; ")}; record ${GRANT_RECORD}): ${round(chancePercent)}% chance → ${round(plain.expectedExtraAttacks)} extra attacks per attack at +${round(incrementPercent)}% increasing damage each; average ×${round(sequenceFactor)} per strike (each strike one Sentry cast interval: its strikes per second do not move; provisional, open question sentry-multistrike)`, value: (sequenceFactor - 1) * 100, category: "Additional damage" });
  if (damage.length && Math.abs(stateFactor - 1) > 1e-12) lines.push({ source: damage.map((line) => line.source).join(" + "), text: `${damage.map((line) => line.text).join("; ")}: ×${round(1 + stateAdditionalPercent / 100)} on the strikes of sequences that roll an extra attack (${round(held.multistrikingAttackShare * 100)}% of strikes, E = ${round(plain.expectedExtraAttacks)}) = ×${round(stateFactor)} on average (record ${DAMAGE_RECORD}: attr 5719 mod 4 behind the Multistriking state 4000810 on the Sentry; provisional, open question sentry-multistrike)`, value: (stateFactor - 1) * 100, category: "Additional damage" });
  return { ...base, active: true, reason: null, chancePercent, incrementPercent, initialCountBonus, expectedExtraAttacks: plain.expectedExtraAttacks, stateShare: held.multistrikingAttackShare, sequenceFactor, stateFactor, lines,
    note: `${profile.name}: Sentry Multistrike (label 3001510 from ${grants.map((line) => line.source).join(", ")}): ${round(chancePercent)}% chance → E = ${round(plain.expectedExtraAttacks)}, ${round(held.multistrikingAttackShare * 100)}% of its strikes hold the Multistriking state${damage.length ? `; "+X% additional damage for deployed Sentries when they Multistrike" ×${round(stateFactor)}` : ""}; increment ×${round(sequenceFactor)}; strikes per second unchanged (each strike one Sentry cast interval at its Cast Frequency; provisional).` };
}

/**
 * The badge of one of these lines in a computed build, or null when the line is not one of them. `{ status, reason }`.
 * "Sentries can perform Multistrike": Provisional where an Attack Sentry it lets Multistrike moves (a damage line or an increment), No DPS
 * effect where it Multistrikes with nothing reading the state or only a skill that already can, Inactive otherwise (with the reason).
 * "+X% additional damage for deployed Sentries when they Multistrike": Provisional where a Sentry's multistriking strikes take it, else Inactive.
 */
export function sentryMultistrikeLineStatus(text, planner) {
  const line = clean(text);
  const grant = SENTRY_MULTISTRIKE_GRANT_LINE.test(line), damage = SENTRY_MULTISTRIKE_DAMAGE_ANY.test(line);
  if (!grant && !damage) return null;
  if (!planner?.activation) return { status: "Provisional", reason: "" };
  const states = (planner.skillHits || []).filter((hit) => hit.modeled && hit.rate?.sentryMultistrike).map((hit) => ({ name: hit.name, state: hit.rate.sentryMultistrike }));
  if (!states.length) return { status: "Inactive", reason: "no modeled Sentry skill on the board deals hits" };
  if (damage) {
    const taking = states.filter((item) => item.state.active && Math.abs(item.state.stateFactor - 1) > 1e-12);
    return taking.length ? { status: "Provisional", reason: `${taking.map((item) => `${item.name} ×${round(item.state.stateFactor)}`).join(", ")} (open question sentry-multistrike)` } : { status: "Inactive", reason: states.map((item) => `${item.name}: ${item.state.reason || "no strike holds the Multistriking state"}`).join("; ") };
  }
  const moving = states.filter((item) => item.state.active && !item.state.own && (Math.abs(item.state.stateFactor - 1) > 1e-12 || Math.abs(item.state.sequenceFactor - 1) > 1e-12));
  if (moving.length) return { status: "Provisional", reason: `${moving.map((item) => item.name).join(", ")} Multistrike${moving.length === 1 ? "s" : ""} by it (open question sentry-multistrike)` };
  const neutral = states.filter((item) => item.state.grantRedundant || (item.state.active && item.state.own) || (item.state.active && !item.state.own));
  if (neutral.length) return { status: "No DPS effect", reason: neutral.map((item) => item.state.own ? `${item.name} already Multistrikes by its own label` : `${item.name} Multistrikes but nothing reads its Multistrikes`).join("; ") };
  return { status: "Inactive", reason: states.filter((item) => item.state.reason).map((item) => `${item.name}: ${item.state.reason}`).join("; ") };
}
