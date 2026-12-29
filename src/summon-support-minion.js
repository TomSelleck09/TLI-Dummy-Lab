// Supports on a summon reach its Minion skills (2026-10-28).
//
// Eligibility (user-confirmed 2026-10-28, src/support-compatibility.js supportFilterTagIds): a summon that owns Minion skills (Synthetic
// Troop summons, modules, Spirit Magi; src/minion-skill-owners.js) takes supports by its own stone tags and its Minion skills' tags, so
// Module: Ratlin Stormer Captain (no Hit of its own) takes Added Fire Damage, Multistrike and Blind because Blitz Strike / Burst Hammer
// carry Hit and Attack.
//
// Calculation (provisional, open question `summon-support-minion-tags`): such a support is read on the summon's Minion skills. Its game
// recipes write on the caster with the "this skill" tag 5000002 (e.g. Added Fire Damage 200000365 added damage, Multistrike 200000350 /
// 526048, Critical Strike Rating Increase 101010452, Spell Concentration 825739 additional damage, Steamroll 101010462 Melee-scoped,
// Precision Strike 200000369 Area-scoped, Control Spell 6439405 hit-scoped), so the Minion that casts the inheriting skill takes them on
// that skill only; the values are the stone's at the support's level (src/support-effects.js supportClauses). Before 2026-10-28 these
// clauses read "No DPS effect" on a summon (manual rule 1001011821: Minions take only effects that name Minions); that rule is read as
// the player's own stats, not a support socketed in the summon whose eligibility comes from the Minion skills themselves.
//
// summonSupportReading(clause, ctx) gives the clause's badge on the "minion" engine and, when it applies, the Minion-model lines
// (src/minion-damage-model.js calculateMinion reads the same function, so the badge and the figure agree):
//   additional / increased → "additional" / "increased" Minion lines, scoped by damage type, skill tag (Spell, Attack, Area, Melee,
//     Projectile) or hits only (rowKind "hit");
//   added → added flat damage on the Minion hits × each skill's added-damage effectiveness (a type the hit does not deal is its own part);
//   crit rating / crit-only additional → the Minions' crit; Multistrike chance / increment → Minion Attack hits; Attack / Cast Speed and
//     Cooldown Recovery Speed → the Minion skills' use times and cooldowns;
//   target-state conditional lines (Cursed, Numbed, Frozen, ailment types, one enemy) → as settled for the player's skills.
// Minion ailments, damage over time, conversions, triggers and the player-state conditions stay Not modeled with their reason.
import { MINION_PROFILES } from "./minion-profiles.js";
import { enemyBuffSet } from "./unit-buff-set.js";
import { minionStatReaders } from "./minion-sentry-batch6.js";

export const SUMMON_SUPPORT_QUESTION = "summon-support-minion-tags";
const NOTE = `provisional, open question ${SUMMON_SUPPORT_QUESTION}`;
const ELEMENTAL = ["Fire", "Cold", "Lightning"];
const DAMAGE_TYPES = new Set(["Physical", "Fire", "Cold", "Lightning", "Erosion"]);
const SKILL_TAGS = new Set(["Spell", "Attack", "Area", "Melee", "Projectile"]);
// Conditions on the dummy's state: they hold for the Minion's hits as for the player's (src/line-conditions.js keys).
const TARGET_CONDITIONS = new Set(["cursed", "numbed", "ailmentTypes", "recordAilmentTypes", "frozen", "singleEnemy"]);
const MINION_AILMENTS = "the Minion model deals the Minion skills' hits and persistent ticks only: Minion ailments, damage over time and Affliction are not modeled";

const typeApplies = (lineType, types) => !lineType || (lineType === "Elemental" ? types.some((type) => ELEMENTAL.includes(type)) : types.includes(lineType));
const rowTypes = (row) => row.conversion ? [row.baseType || row.conversion.from, row.type] : [row.type];

/** The damage rows of the summon's Minion (src/minion-profiles.js), from `ctx.minionProfile` or the damage profile's `minionKey`. */
export function summonMinionRows(ctx = {}) {
  const profile = ctx.minionProfile || MINION_PROFILES[ctx.profile?.minionKey] || null;
  return (profile?.skills || []).filter((row) => !row.buffOnly && (row.percentByLevel || []).some((value) => value > 0));
}

// A clause's scope on the Minion rows: damage type, skill tag or hits only.
function scopeOf(typed) {
  if (!typed) return {};
  if (typed === "Hit") return { rowKind: "hit" };
  if (typed === "Elemental" || DAMAGE_TYPES.has(typed)) return { type: typed };
  if (SKILL_TAGS.has(typed)) return { skillTag: typed };
  return null;
}
function scopeText(scope) {
  return scope.rowKind ? "the Minion skills' hits" : scope.type ? `the Minion skills' ${scope.type} damage` : scope.skillTag ? `the summon's ${scope.skillTag} Minion skills` : "every Minion skill of the summon";
}
function rowsInScope(rows, scope) {
  return rows.filter((row) => (!scope.rowKind || row.kind === scope.rowKind) && typeApplies(scope.type, rowTypes(row)) && (!scope.skillTag || (row.tags || []).includes(scope.skillTag)));
}
const listTypes = (rows) => [...new Set(rows.flatMap(rowTypes))].join(" / ") || "nothing";
// A damage-type scope on a summon (support review 2026-12-14). The profile's rows miss the build's own types (a "Converts X% of Minion Physical
// Damage" line, Wicked's conversion, added flat damage of another type), so calculateMinion asks with `openTypes`: the line is handed over whatever
// the rows' types and each hit part takes it by its own type chain; `open` marks one the static rows would not reach. The badge is settled from the
// Minion's own hit parts (`dealtShares`: type → share of its damage whose chain carries the type; settleSummonSupportBadges).
const percent = (share) => `${Math.round(share * 1e4) / 100}%`;
const dealtText = (shares) => Object.entries(shares).filter(([, share]) => share > 0).map(([type, share]) => `${type} ${percent(share)}`).join(", ") || "nothing";
const shareOfType = (shares, type) => type === "Elemental" ? Math.max(0, ...ELEMENTAL.map((item) => shares[item] || 0)) : shares[type] || 0;
function typedScopeReading(clause, scope, rows, ctx, { kind, status = "In calc", calc, out }) {
  const reached = rowsInScope(rows, scope), line = { kind, value: clause.value, ...scope };
  const note = clause.family === "conditionalTyped" ? ` (game affix 201178: × the target's Life share, linear; the dummy read at full Life, so the full +${clause.value}%; hits and damage over time alike)` : "";
  const say = (reason, lines) => { const reading = calc(reason, lines); return status === "In calc" ? reading : { ...reading, status }; };
  if (ctx.openTypes) return say(`${scope.type} damage of the Minion skills${note}`, [reached.length ? line : { ...line, open: true }]);
  if (ctx.dealtShares) {
    const share = shareOfType(ctx.dealtShares, scope.type);
    if (!(share > 0)) return out("Inactive", `none of the summon's Minion damage is ${scope.type} (by type: ${dealtText(ctx.dealtShares)}; a converted part counts for each type in its chain)`);
    return say(`${kind === "additional" ? "additional" : "increased"} damage on the ${scope.type} part of the Minion skills' damage${scope.type === "Elemental" ? "" : `, ${percent(share)} of it`}${note}`, [line]);
  }
  if (!reached.length) return out("Inactive", `the Minion skills deal ${listTypes(rows)}`);
  return say(`${kind === "additional" ? "additional" : "increased"} damage on ${scopeText(scope)} (${reached.map((row) => row.name).join(", ")})${note}`, [line]);
}

const titled = (word) => word[0].toUpperCase() + word.slice(1).toLowerCase();
/** The ailments the summon's supports stop its Minions from inflicting ("The supported skill cannot inflict Wilt"), by name. */
export function summonAilmentBlocks(setups = []) {
  return [...new Set((setups || []).flatMap((setup) => (setup?.supportEffects?.clauses || []).filter((clause) => clause.family === "ailmentBlock").flatMap((clause) => (clause.ailments || []).map(titled))))];
}
const TYPED_FAMILIES = new Set(["additional", "increased", "conditionalTyped"]);
/**
 * Settles the summon clauses whose badge needs the Minions' results: a damage-type scope (the Minion's `dealtShares`), an ailment its hits inflict and an ailment block
 * (`minionAilments`: the types it stopped, src/minion-ailment-types.js `blockedMinions`). Called after the final Minion pass (src/planner.js).
 */
export function settleSummonSupportBadges(minions = [], setups = [], { minionAilments = null } = {}) {
  for (const minion of minions || []) for (const key of minion?.setupKeys || []) {
    const setup = (setups || []).find((item) => item?.setupKey === key);
    for (const clause of setup?.supportEffects?.clauses || []) {
      if (clause.family === "ailmentBlock") {
        const names = (clause.ailments || []).map(titled);
        const stopped = (minionAilments?.types || []).filter((type) => names.includes(type.name) && (type.blockedMinions || []).includes(minion.name)).map((type) => type.name);
        const unread = names.filter((name) => (name === "Frostbite" && minion.frostbite) || (name === "Numbed" && minion.heroTraits?.party?.inflictedStacks > 0));
        Object.assign(clause, stopped.length ? { status: "In calc", reason: `the ${minion.name}'s hits inflict no ${stopped.join(" or ")}, so they hold none on the dummy for the lines that count or need it (src/minion-ailment-types.js)`, consumers: ["minion"] }
          : unread.length ? { status: "Not modeled", reason: `the ${minion.name}'s own ${unread.join(" and ")} is not stopped by a support yet`, consumers: [] }
            : { status: "No DPS effect", reason: `the ${minion.name} would put no ${names.join(", ")} on the dummy anyway (no Minion base or chance for it, or it is there from your own hits)`, consumers: [] });
        continue;
      }
      // High Voltage / Glacial Freeze on a summon (src/support-text.js summonInflictions): the Minions' own hits carry the type (an added or converted part
      // too) and put the ailment on the dummy, whatever the summon's own tags say.
      if (clause.family === "ailmentInflict" && ["numbed", "frostbite"].includes(clause.ailment)) {
        const held = clause.ailment === "numbed" ? minion.supportNumbed : /every Cold hit/.test(minion.frostbite?.chanceSource || "") ? minion.frostbite : null, name = titled(clause.ailment);
        Object.assign(clause, held?.uptime > 0 ? { status: "In calc", reason: `the ${minion.name}'s hits carry ${clause.hitType} damage (${(held.skills || []).join(", ")}), so they keep ${name} on the dummy ${percent(held.uptime)} of the time (src/minion-ailment-types.js)`, consumers: ["minion"] }
          : { status: "Inactive", reason: `none of the ${minion.name}'s hits carries ${clause.hitType} damage, so they inflict no ${name}`, consumers: [] });
        continue;
      }
      if (!minion.dealtShares || !TYPED_FAMILIES.has(clause.family) || !(clause.typed === "Elemental" || DAMAGE_TYPES.has(clause.typed))) continue;
      const { status, reason, consumers } = summonSupportReading(clause, { minionProfile: MINION_PROFILES[minion.minionKey], tags: new Set(setup.tags || []), dealtShares: minion.dealtShares });
      Object.assign(clause, { status, reason, consumers });
    }
  }
}

/**
 * One support clause on a summon setup (engine "minion", family other than "minion"): { status, reason, consumers, lines }.
 * `lines` are Minion-model lines ({ kind, value, type?, skillTag?, rowKind?, … }), empty unless the clause applies.
 */
// An Activation Medium on a summon (2026-12-14, research/activation-mediums-on-summons-2026-12-14.md; game records and the SS14 client): the game
// lets it support a module or Synthetic Troop summon (the NPC's stone 402031 carries tag 6400000, an include group of the mediums; user report
// 2026-11-09). It casts the summon (node 2320, checkCD), and that is all it does:
//   - at the Max Minion Quantity the cast summons nothing (the summon Split's plain spawn counts first; text 27302, proven), so it only fills a
//     free place; the cast itself, its cooldown and its "when a Summon Skill is cast" events happen all the same;
//   - its own lines never reach the Minions: a summon's supports are handed to the Minion skills, the mediums (stone type 5) are skipped, and the
//     cast's bonuses (node 624: -80%, the Instructions', Rhythm's and Root Attack's bonus) are written on the cast (proven). The one exception names
//     the Minions: Activation Medium: Minion's "+X% additional damage for Minions summoned by the supported skill" (family "minion").
// Before, "+X% additional Cooldown Recovery Speed" shortened the Minion skills' own cooldowns.
export const isActivationMedium = (clause) => /^Activation Medium:/i.test(String(clause?.support ?? "").trim());
const MEDIUM_NOTE = "game records and client, 2026-12-14; src/summon-support-minion.js";
/** The reading of an Activation Medium's clause on a summon (never a Minion-model line): { status, reason, consumers, lines: [] }. */
export function summonMediumReading(clause) {
  const out = (status, reason, consumers = []) => ({ status, reason, consumers, lines: [] });
  const neutral = (reason) => out("No DPS effect", `${reason} (${MEDIUM_NOTE})`);
  switch (clause.family) {
    case "trigger":
    case "triggerDetail":
      if (clause.kind === "summon") return out("No DPS effect", "the Minions are summoned before the window starts");
      return neutral("casts the summon; at the Max Minion Quantity a cast summons nothing more, and no line on this build reads the cast");
    case "cooldown": return neutral("shortens the summon's own cooldown, not its Minion skills': a Minion is never handed an Activation Medium's lines");
    case "manualPenalty": return neutral("on a summon cast you press; its Minions do not read it (record 81423384, written on the cast)");
    case "conditionalAdditional": return neutral("a bonus on the triggered summon cast, not on its Minions (written on the cast, node 624)");
    case "duration": return neutral("the Minions' own lifetime, which does not end them here: a held Synthetic Troop's clock stands still, and a Spirit Magus has none");
    case "additional":
    case "increased":
    case "critOnlyAdditional": return neutral("on the summon cast itself, which deals no damage; its Minions are not handed an Activation Medium's lines");
    default: return out("Not modeled", "an Activation Medium's line on a summon whose route to the Minions was not read");
  }
}

/**
 * Settles the mediums' trigger and cooldown badges once the Minions are resolved (src/planner.js): what the casts (src/summon-casts.js) do on this
 * build. In calc where a reader takes them; else the neutral reading with their rate.
 */
export function settleSummonMediumBadges(setups = [], casts = [], { minions = [], empowerEntries = [], blessings = null } = {}) {
  const heard = [];
  if ((minions || []).some((minion) => minion?.modeled && minion.recentlySummoned?.uptime > 0)) heard.push("the \"recently summoned\" lines");
  if ((empowerEntries || []).some((entry) => entry.skill === "Rising Edge" && entry.active)) heard.push("Rising Edge's stacks");
  if ((blessings?.entries || []).some((entry) => (entry.gainSources || []).some((source) => source.available && /when casting a (?:Summon )?skill\b/i.test(String(source.text))))) heard.push("a Blessing gained on a Summon cast");
  for (const cast of casts || []) {
    const setup = (setups || []).find((item) => item?.setupKey === cast.setupKey);
    const minion = (minions || []).find((item) => item?.modeled && item.minionKey === cast.minionKey);
    const readers = [...(cast.castsPerSecond > 0 ? heard : []), ...(cast.castsPerSecond > 0 && minion?.cycle?.lives ? [`the place of each ${minion.name} that Overload Program defeated`] : []), ...(minion?.cycle?.openedBy === cast.setupKey ? [`the first ${minion.name} at ${minion.cycle.summonCastSeconds} s`] : [])];
    for (const clause of (setup?.supportEffects?.clauses || []).filter(isActivationMedium)) {
      if (clause.family === "trigger" && clause.kind !== "eventSource" && clause.kind !== "eventDetail") {
        const what = cast.castsPerSecond > 0 ? cast.text : `casts the summon: ${cast.text}`;
        if (readers.length) Object.assign(clause, { status: "In calc", reason: `${what}; at the Max Minion Quantity a cast summons nothing more; read by ${readers.join(", ")} (${MEDIUM_NOTE})`, consumers: ["minion"] });
        else Object.assign(clause, { status: "No DPS effect", reason: `${what}; at the Max Minion Quantity a cast summons nothing more, and no line on this build reads the cast (${MEDIUM_NOTE})`, consumers: [] });
      } else if (clause.family === "cooldown" && cast.cooldownBound && cast.castsPerSecond > 0 && heard.length) Object.assign(clause, { status: "In calc", reason: `the summon's own cooldown sets how often the medium casts it (${cast.text}), read by ${heard.join(", ")}; its Minion skills' cooldowns stay (${MEDIUM_NOTE})`, consumers: ["minion"] });
    }
  }
}

export function summonSupportReading(clause, ctx = {}) {
  if (isActivationMedium(clause)) return summonMediumReading(clause, ctx);
  const rows = summonMinionRows(ctx);
  const hits = rows.filter((row) => row.kind === "hit");
  const out = (status, reason, lines = []) => ({ status, reason, consumers: lines.length ? ["minion"] : [], lines });
  const calc = (reason, lines) => out("In calc", `${reason} (src/minion-damage-model.js; the summon's supports reach its Minion skills: ${NOTE})`, lines);
  if (!rows.length) return out("Not modeled", "the summon's Minion has no modeled damage row");
  switch (clause.family) {
    case "additional":
    case "increased": {
      const scope = scopeOf(clause.typed);
      if (!scope) return out("Not modeled", `"${clause.typed}" scope on a Minion skill is not read`);
      if (scope.type) return typedScopeReading(clause, scope, rows, ctx, { kind: clause.family, calc, out });
      const reached = rowsInScope(rows, scope);
      if (!reached.length) return out("Inactive", scope.skillTag ? `no Minion skill of the summon has the ${scope.skillTag} tag` : scope.rowKind ? "the summon's Minion skills deal no hits" : `the Minion skills deal ${listTypes(rows)}`);
      return calc(`${clause.family === "additional" ? "additional" : "increased"} damage on ${scopeText(scope)} (${reached.map((row) => row.name).join(", ")})`, [{ kind: clause.family, value: clause.value, ...scope }]);
    }
    case "added":
      if (!hits.length) return out("Inactive", "the summon's Minion skills deal no hits");
      return calc(`added ${clause.type} damage on the Minion skills' hits × each skill's added-damage effectiveness (a type the hit does not deal is its own hit part)`, [{ kind: "added", type: clause.type, min: clause.min, max: clause.max }]);
    case "crit":
      if (!hits.length) return out("Inactive", "the summon's Minion skills deal no hits");
      return calc("the Minions' Critical Strike Rating (base 500)", [{ kind: "critRating", value: clause.value, flat: clause.kind === "ratingFlat", additional: clause.kind === "ratingAdditional" }]);
    case "critOnlyAdditional":
      if (clause.fervor) return out("Not modeled", "Fervor on a Minion is not modeled");
      if (!hits.length) return out("Inactive", "the summon's Minion skills deal no hits");
      return calc("the crit share of the Minion skills' hits", [{ kind: "critOnly", value: clause.value }]);
    case "multistrike": {
      if (!["chance", "increment"].includes(clause.kind)) return out("Not modeled", "this Multistrike line is read for named player skills only");
      const attacks = hits.filter((row) => (row.tags || []).includes("Attack"));
      if (!attacks.length) return out("Inactive", "no Minion Attack skill: Multistrike repeats Attacks only");
      return calc(`Minion Multistrike on ${attacks.map((row) => row.name).join(", ")} (src/skill-hit-model.js multistrikeSequence)`, [{ kind: clause.kind === "chance" ? "multistrikeChance" : "multistrikeIncrement", value: clause.value }]);
    }
    case "speed": {
      if (clause.kind === "castFrequency") return out("No DPS effect", "the summon deploys no Sentry");
      const attack = clause.kind === "attack" || clause.kind === "both", cast = clause.kind === "cast" || clause.kind === "both";
      const used = rows.filter((row) => (attack && row.timing?.speedType === "attack-speed") || (cast && row.timing?.speedType === "cast-speed"));
      if (!used.length) return out("No DPS effect", `the Minion skills use no ${clause.kind === "both" ? "Attack or Cast" : clause.kind === "attack" ? "Attack" : "Cast"} Speed`);
      return calc(`the Minion skills' use time (${used.map((row) => row.name).join(", ")})`, [{ kind: "speed", value: clause.value, additional: Boolean(clause.additional), attack, cast }]);
    }
    case "cooldown": {
      const cooled = rows.filter((row) => row.timing?.cooldown > 0);
      if (!cooled.length) return out("No DPS effect", "the Minion skills have no cooldown (the summon is cast before engaging)");
      return calc(`the Minion skills' cooldowns (${cooled.map((row) => row.name).join(", ")})`, [{ kind: "cooldownRecovery", value: clause.value, additional: Boolean(clause.additional) }]);
    }
    case "allElementalAdditional": {
      const dealt = new Set(rows.flatMap(rowTypes));
      const missing = ELEMENTAL.filter((type) => !dealt.has(type));
      if (missing.length) return out("Inactive", `the summon's Minion skills don't deal all three Elemental types (missing: ${missing.join(", ")})`);
      return calc("the Minion skills deal Fire, Cold and Lightning; their Elemental damage", [{ kind: "additional", value: clause.value, type: "Elemental" }]);
    }
    case "conditionalAdditional": {
      // Weakness Infiltration (record 326961760: trigger 1000031 on this skill, a buff on the target lifting the holder's Infiltration Effect
      // taken): a debuff the summon's support inflicts through its Minion skills' damage, read as Target Projection's Enhanced Mark (inferred:
      // open question summon-support-target-debuff); its lines are the planner's (src/support-chunk8.js chunk8EnemyLines).
      if (clause.condition === "infiltrationTaken") {
        if (clause.active === false) return out("Inactive", clause.conditionText || "condition not held");
        return { status: "Provisional", reason: `+${clause.value}% Infiltration Effect taken by the dummy, held by the Minions' damage (${rows.map((row) => row.name).join(", ")}): it lifts every Infiltration held on the dummy (a debuff the summon's support inflicts through its Minion skills; open questions summon-support-target-debuff, summon-support-minion-tags)`, consumers: ["planner"], lines: [] };
      }
      if (clause.census || !TARGET_CONDITIONS.has(clause.condition)) return out("Not modeled", "the condition reads the state of the skill's user; on a summon the Minion uses the skill, and its state is not modeled");
      if (clause.active == null) return out("Provisional", clause.conditionText || "condition not resolved (no planner state)");
      if (!clause.active || !clause.appliedValue) return out("Inactive", clause.conditionText || "condition not held");
      const scope = clause.hitOnly ? { rowKind: "hit" } : {};
      const skillScope = clause.skillScope && SKILL_TAGS.has(clause.skillScope) ? { skillTag: clause.skillScope } : {};
      if (!rowsInScope(rows, { ...scope, ...skillScope }).length) return out("Inactive", `no Minion skill of the summon is in its scope (${clause.skillScope || "hits"})`);
      return calc(`${clause.conditionText} — on the Minion skills' damage`, [{ kind: "additional", value: clause.appliedValue, ...scope, ...skillScope }]);
    }
    case "ailmentInflict": {
      const type = String(clause.hitType || "");
      return (ctx.tags || new Set()).has(type[0]?.toUpperCase() + type.slice(1).toLowerCase())
        ? out("In calc", `enemy ailment types (src/enemy-ailments.js): the summon carries the ${clause.hitType} tag, so it counts as a skill that deals Hit ${clause.hitType} Damage`, [])
        : out("Inactive", `the summon carries no ${clause.hitType} tag (src/enemy-ailments.js reads the summon's tags, added flat lines and conversions)`);
    }
    // A summon support's Ailment Duration (Ailment Termination, record 4974517: node 101, attr 3601 mod 3 on "this skill" 5000002; the
    // Ignite-only additional row 358958720): the ailment path's duration is the type's base field × the attacker's attr 3601 × the target's
    // 3602 (chunk 0 §13.1), and the Minion that casts the inheriting skill is the attacker. It scales the duration of the ailments the summon's
    // Minions inflict where the Minion model holds them by duration (Nature's Party's Numbed, the Frost Magus's Frostbite, the Minion-inflicted
    // ailment types; src/minion-damage-model.js, src/minion-ailment-types.js). Provisional, open question summon-support-ailment-duration.
    case "chunk8Duration": {
      const line = { kind: "ailmentDuration", value: clause.value, additional: Boolean(clause.additional), ailment: clause.ailment || "all" };
      const names = line.ailment === "ignite" ? ["Ignite"] : ["Ignite", "Trauma", "Wilt", "Numbed", "Frostbite"];
      const set = ctx.conditions ? enemyBuffSet(ctx.conditions) : null;
      const held = set ? names.filter((name) => set.holds(name, { by: "minion" })) : null;
      if (held && !held.length) return out("Inactive", `your Minions hold no ${line.ailment === "ignite" ? "Ignite" : "ailment"} on the dummy whose duration this scales`);
      return { status: "Provisional", reason: `the duration of the ailments the summon's Minions inflict${held ? ` (${held.join(", ")} on the dummy)` : ""}: base duration × (1 + Σ increased) × Π additional Ailment Duration (attr 3601 on the Minion that casts the inheriting skill; src/minion-damage-model.js; provisional, open question summon-support-ailment-duration)`, consumers: ["minion"], lines: [line] };
    }
    // "more damage to enemies with more Life, up to +X% additional <Type> Damage" (Passivation, record 201178): the same write as a typed additional
    // line on "this skill", at the dummy's full Life.
    case "conditionalTyped": return typedScopeReading(clause, { type: clause.typed }, rows, ctx, { kind: "additional", status: "Provisional", calc, out });
    // "The supported skill cannot inflict <Ailment>" (Passivation 562487, Elemental Fusion): the Minions' ailment types (src/minion-ailment-types.js).
    case "ailmentBlock": return out("In calc", "the summon's Minions inflict none of it on the dummy (src/minion-ailment-types.js)");
    case "affliction":
      if (clause.kind === "recentDamage") return out("In calc", `+${clause.value} Affliction per second while the summon's Minions deal damage to the dummy (src/planner.js: a modeled damage source of the setup; joins the build's Affliction per second)`);
      return out("Not modeled", MINION_AILMENTS);
    // Grudge (record 369609664, trigger 1000030 on "this skill"; F9 of the 15 T Rock Magus audit, 2026-12-22): the summoned Minions' hits.
    case "paralysis":
      return out("Provisional", "Paralysis (+15% damage taken, 4 s, 1 stack) on the Cursed dummy from the hits of the Minions this skill summons, at 1 − (1 − chance)^(their hits in 4 s) (src/combat-states.js; that they run the support's row is inferred: open question grudge-summon-paralysis)");
    case "ailmentAdditional":
    case "ailmentChance":
    case "ailmentExtraStacks":
    case "ailmentBase":
    case "dotAdditional":
    case "maxAfflictionDot":
    case "selfDebuff":
    case "reaping":
      return out("Not modeled", MINION_AILMENTS);
    case "perStack":
      return out("Not modeled", clause.stackSource === "focusBlessing" ? "Focus Blessing stacks held by a Minion are not tracked" : MINION_AILMENTS);
    case "conversion":
    case "addedAs":
      return out("Not modeled", "a support's conversion on a Minion hit is not modeled (each Minion row carries its own conversion)");
    case "fervorScaled":
      return out("Not modeled", "Fervor on a Minion is not modeled");
    case "duration":
      return out("Not modeled", "a summon's or Minion skill's duration is not read (the Minions are held out; ground effects use their assumed duration)");
    case "nonDamage": {
      // "+X% Skill Area for the supported skill" (record 386395: attr 6201 mod 3 on "this skill": Increased Area, Precision Strike's -30%) on a
      // summon whose own text turns its Minions' Skill Area into damage (Module: Punisher, record 15577197; 2026-12-14).
      const area = String(clause.text || "").match(/^([+-]?\d+(?:\.\d+)?) ?% Skill Area for (?:the supported skill|Minions summoned by the supported skill)$/i);
      const profile = ctx.minionProfile || MINION_PROFILES[ctx.profile?.minionKey];
      if (area && minionStatReaders([profile?.summon]).has("skillArea")) return calc("the Minions' increased Skill Area, which the summon's per-Skill-Area damage line reads", [{ kind: "skillArea", value: Number(area[1]) }]);
      return out("No DPS effect", "Skill Area, knockback, projectile speed or a Life cost: no damage to the one dummy");
    }
    case "blind":
      return out("No DPS effect", "Blind only lowers the enemy's accuracy; the dummy never attacks");
    case "refractions":
    case "notOnDummy":
      return out("Not on dummy", "needs other enemies or a kill");
    // A support whose record puts a debuff on the target when "the supported skill hits" (Target Projection's Enhanced Mark, record
    // 281533728: buff 331 on 1000033 of this skill; 6.6 T Chromatic Shot audit F5): on a summon the Minion skills inherit the supported skill,
    // so the Minions' hits hold the debuff on the dummy (inferred: open question summon-support-target-debuff). The debuff's lines are the
    // planner's (src/support-chunk8.js chunk8EnemyLines), read by every hit of the build it reaches, the Minions' own included.
    case "censusDetail": {
      if (clause.kind !== "enhancedMark") return out("Not modeled", `"${clause.family}" lines of a support on a summon are not read on its Minion skills`);
      if (!hits.length) return out("Inactive", "the summon's Minion skills deal no hits, so they inflict no Enhanced Mark");
      if (ctx.conditions?.targetMarked === false) return out("Inactive", "Dummy always Marked is switched off");
      return { status: "Provisional", reason: `+15% additional Projectile Damage taken on the dummy (buff 331, × Mark Effect), held by the Minions' hits (${hits.map((row) => row.name).join(", ")}): every Projectile hit of the build takes it (a debuff the summon's support inflicts through its Minion skills; open question summon-support-target-debuff)`, consumers: ["planner"], lines: [] };
    }
    case "targetTaken":
      if (!rows.length) return out("Inactive", "the summon's Minion skills deal no damage");
      return { status: "Provisional", reason: "enemy debuff while the summon's Minion skills deal damage (uptime 1: provisional; open question summon-support-target-debuff)", consumers: ["planner"], lines: [] };
    case "buffHeader":
    case "conditionDetail":
    case "triggerDetail":
      return out("No DPS effect", "describes the line it belongs to");
    default:
      // "+N Jumps" (field 2006111): a Minion chain's bounces go to other enemies; on the lone dummy a chain returns to an enemy it hit only after
      // two jumps to others (no bounce-back; user-approved answer 2026-11-30, G1 of research/build-22t-iris-thunder-magus-audit-2026-11-30.md).
      if (/^[+-]?\d+ Jumps for the supported skill$/i.test(String(clause.text ?? "").trim())) return out("Not on dummy", "a chain's extra jumps go to other enemies; on the lone dummy a chain does not return to the enemy it hit (no bounce-back: it may return only after two jumps to others; user-approved answer 2026-11-30)");
      return out("Not modeled", `"${clause.family}" lines of a support on a summon are not read on its Minion skills`);
  }
}
