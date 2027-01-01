// The stat boxes of seven more hero loadouts' trait hovers, like Rehan's Burst and Berserk (user request 2027-01-01): what the loadout's own mechanic does in
// this build and what is missing for it never to stop. Display only: each reader (`…Facts`) takes its numbers from the calculated planner, plain fields alone
// (the worker's results carry no functions), and every missing amount from the model's own function asked again (smallestShown).
import { ammoRateFactorWith } from "./carino-traits.js";
import { frostfireCycle } from "./gemma-traits.js";
import { currentLanguage, displayGameText, t } from "./i18n.js";
import { overloadClock } from "./moto-iris-traits.js";
import { mercuryCycleWith } from "./rosa-traits.js";
import { godsBoonAt } from "./thea-traits.js";
import { amountText, boxLine, boxRow, cooldownText, green, missingText, plain, secondsText, shareRows, shareText, smallestShown, traitBox } from "./trait-box.js";

const EPS = 1e-9;
const percentUp = (value) => green(`+${missingText(value)}%`);
const seconds = (value) => green(secondsText(value));
const amount = (value) => green(amountText(value));
const sentences = (...parts) => parts.filter(Boolean).join(/^(?:zh|ja)/.test(currentLanguage()) ? "" : " ");

// ---- Rosa – Unsullied Blade: Realm of Mercury (src/rosa-traits.js mercuryCycle) ----
/** `gained`: Mercury Points granted a second in the Realm (outside it while it never opens); `missing`: { uses } or { mana } a second more that keeps it up. */
export function realmFacts(planner) {
  const mercury = planner?.lineEffects?.state?.rosa?.mercury;
  if (!mercury?.active || !mercury.measured || !mercury.grants) return null;
  const { cycle } = mercury, opens = !cycle.stalled, endless = opens && cycle.realmSeconds === Infinity, ends = opens && !endless;
  // The steady cycle is a few minutes long, so the points must keep up with the drain too (its count of uses is exact to about 0.02 points a second).
  const holds = (more) => { const then = mercuryCycleWith(mercury, more); return then.realmSeconds === Infinity && then.realmGainPerSecond >= mercury.drain - 0.03; };
  const uses = ends && mercury.retain > 0 ? smallestShown((value) => holds({ uses: value }), 100) : null;
  const mana = ends && uses === null && mercury.devotion && mercury.unsealedMana > 0 ? smallestShown((value) => holds({ mana: value }), 1e6) : null;
  return { uptime: cycle.realmShare, opens, endless, gained: opens ? cycle.realmGainPerSecond : cycle.mysticGainPerSecond, drained: mercury.drain, max: mercury.maxPts, lasts: ends ? cycle.realmSeconds : null, refill: ends ? cycle.mysticSeconds : null, missing: uses !== null ? { uses } : mana !== null ? { mana } : null, usesCount: mercury.retain > 0 };
}
function realmBox({ uptime, opens, endless, gained, drained, max, lasts, refill, missing, usesCount }) {
  const line = !opens ? t("It never opens.") : endless ? t("The Realm never ends.")
    : missing?.uses ? t("{count} more uses per second and the Realm never ends.", { count: green(missingText(missing.uses)) })
    : missing?.mana ? t("{count} more Mana consumed per second and the Realm never ends.", { count: green(missingText(missing.mana)) })
    : usesCount ? "" : t("Uses give no points inside the Realm, so it always ends.");
  return [t("Realm of Mercury"), [...shareRows(t("Uptime"), uptime), boxRow(t("Mercury Points gained per second"), amount(gained)), ...(opens ? [boxRow(t("Points drained per second"), plain(drained, 1))] : []), boxRow(t("Max points"), amount(max)),
    ...(lasts === null ? [] : [boxRow(t("Realm lasts"), seconds(lasts))]), ...(refill === null ? [] : [boxRow(t("Fills again in"), seconds(refill))]), boxLine(line)]];
}

/** The closing line of a timed buff on a cooldown: the Cooldown Recovery Speed or the duration that keeps it up, whichever works alone. */
function neverEndsText({ recovery, duration }, overload = false) {
  const values = { recovery: recovery === null ? "" : percentUp(recovery), duration: duration === null ? "" : percentUp(duration) };
  if (recovery !== null && duration !== null) return overload ? t("{recovery} Cooldown Recovery Speed or {duration} Overload Duration and it never ends.", values) : t("{recovery} Cooldown Recovery Speed or {duration} Skill Effect Duration and it never ends.", values);
  if (recovery !== null) return t("{recovery} Cooldown Recovery Speed and it never ends.", { recovery: values.recovery });
  if (duration === null) return "";
  return overload ? t("{duration} Overload Duration and it never ends.", { duration: values.duration }) : t("{duration} Skill Effect Duration and it never ends.", { duration: values.duration });
}

// ---- Gemma – Ice-Fire Fusion: Frostfire Rampage (src/gemma-traits.js frostfireCycle) ----
export function rampageFacts(planner) {
  const rampage = planner?.lineEffects?.hero?.gemma?.frostfire;
  if (!rampage?.inputs || !Number.isFinite(rampage.castsPerSecond)) return null;
  const { cycle, inputs } = rampage, starts = Boolean(rampage.casting), endless = starts && !cycle.ends, ends = starts && cycle.ends;
  const holds = (more) => !frostfireCycle({ ...inputs, ...more }).ends;
  return { uptime: starts ? cycle.uptime : 0, starts, endless, lasts: cycle.durationSeconds, baseCooldown: inputs.baseCooldownSeconds, cooldown: cycle.cooldownSeconds, charge: ends ? cycle.castSeconds : null,
    missing: ends ? { recovery: smallestShown((value) => holds({ cooldownRecoveryPercent: inputs.cooldownRecoveryPercent + value })), duration: smallestShown((value) => holds({ durationPercent: inputs.durationPercent + value })) } : null };
}
function rampageBox({ uptime, starts, endless, lasts, baseCooldown, cooldown, charge, missing }) {
  const line = !starts ? t("No Fire or Cold casts, so it never starts.") : endless ? t("It never ends.") : neverEndsText(missing);
  return [t("Frostfire Rampage"), [...shareRows(t("Uptime"), uptime), boxRow(t("Lasts"), seconds(lasts)), boxRow(t("Cooldown"), cooldownText(baseCooldown, cooldown)), ...(charge === null ? [] : [boxRow(t("Charges in"), seconds(charge))]), boxLine(line)]];
}

// ---- Moto – Order Calling: Overload (src/moto-iris-traits.js overloadClock) ----
/** `wholeLife`: every Minion out is a troop of Overload Program, which holds Overload from its spawn to its end. */
export function overloadFacts(planner) {
  const state = planner?.lineEffects?.state?.motoIris, overload = state?.overload;
  if (!overload?.clockInputs || !state.hasMinion || !(overload.held || overload.wholeLife)) return null;
  const { clock, clockInputs, wholeLife } = overload, uptime = wholeLife ? 1 : overload.uptime;
  const holds = (more) => overloadClock({ ...clockInputs, ...more }).uptime >= 1 - EPS;
  return { uptime, wholeLife, lasts: wholeLife ? null : clock.durationSeconds, baseCooldown: clockInputs.baseCooldownSeconds, cooldown: wholeLife ? null : clock.cooldownSeconds, bonus: overload.bonusPercent,
    missing: uptime >= 1 - EPS ? null : { recovery: smallestShown((value) => holds({ cooldownIncreased: clockInputs.cooldownIncreased + value })), duration: smallestShown((value) => holds({ durationIncreased: clockInputs.durationIncreased + value })) } };
}
function overloadBox({ uptime, wholeLife, lasts, baseCooldown, cooldown, bonus, missing }) {
  const line = wholeLife ? t("Each troop has it for its whole life.") : missing ? neverEndsText(missing, true) : t("It never ends.");
  return [t("Overload"), [...shareRows(t("Uptime"), uptime), ...(wholeLife ? [] : [boxRow(t("Lasts"), seconds(lasts)), boxRow(t("Cooldown"), cooldownText(baseCooldown, cooldown))]), ...(bonus > 0 ? [boxRow(t("Overload bonus"), green(`+${amountText(bonus)}%`))] : []), boxLine(line)]];
}

// ---- Thea – Wisdom of The Gods: God's Boon (src/thea-traits.js godsBoonAt) ----
export function boonFacts(planner) {
  const wisdom = planner?.lineEffects?.state?.thea?.wisdom;
  if (!wisdom?.cast || !wisdom.boonInputs) return null;
  const { cycle, boonInputs } = wisdom;
  if (!cycle) return wisdom.unreachable ? { unreachable: true, uptime: 0 } : null;
  const always = cycle.uptime >= 1 - EPS, holds = (more) => (godsBoonAt(boonInputs, more).cycle()?.uptime ?? 0) >= 1 - EPS;
  return { uptime: cycle.uptime, every: cycle.periodSeconds, baseCooldown: boonInputs.baseCooldownSeconds, cooldown: wisdom.cooldownSeconds, focus: cycle.maxFocus, lasts: cycle.buffSeconds, cooldownBinds: wisdom.cooldownBinds,
    missing: always ? null : { recovery: smallestShown((value) => holds({ cooldownRecovery: value })), duration: smallestShown((value) => holds({ duration: value })) } };
}
function boonBox({ unreachable, uptime, every, baseCooldown, cooldown, focus, lasts, cooldownBinds, missing }) {
  if (unreachable) return [t("God's Boon"), [...shareRows(t("Uptime"), uptime), boxLine(t("Focus Blessing never reaches its max, so it is never cast."))]];
  return [t("God's Boon"), [...shareRows(t("Uptime"), uptime), boxRow(t("Cast every"), seconds(every)), boxRow(t("Cooldown"), cooldownText(baseCooldown, cooldown)), boxRow(t("Focus Blessings used per cast"), amount(focus)), boxRow(t("Buff lasts"), seconds(lasts)),
    boxLine(sentences(cooldownBinds ? t("The cooldown sets its pace.") : t("Refilling Focus Blessing sets its pace."), missing && neverEndsText(missing)))]];
}

// ---- Bing – Creative Genius: Inspiration Machines (src/bing-traits.js whimsyCadence; the Main Skill's hit has the Overload's casts) ----
export function machinesFacts(planner) {
  const bing = planner?.lineEffects?.state?.bing, creative = bing?.creative;
  if (!creative?.explosionsOn || !creative.measured) return null;
  const overload = (planner.skillHits || []).find((hit) => hit?.setupKey === bing.mainSetupKey && hit.rate?.overload)?.rate.overload || null;
  return { explosions: creative.explosions, essence: creative.cadence.whimsyPerSecond, every: overload ? 1 / overload.activationsPerSecond : null, casts: overload?.castsPerActivation ?? null, maxSpellBurst: overload?.stacks ?? null };
}
const machinesBox = ({ explosions, essence, every, casts, maxSpellBurst }) => [t("Inspiration Machines"), [boxRow(t("Whimsy Explosions per second"), amount(explosions)), boxRow(t("Whimsy Essence per second"), amount(essence)),
  ...(every === null ? [] : [boxRow(t("Ingenuity Overload every"), seconds(every)), boxRow(t("Casts per Overload"), amount(casts)), boxRow(t("Max Spell Burst in an Overload"), amount(maxSpellBurst))])]];

// ---- Carino – Ranger of Glory and Lethal Flash: Ammo (src/carino-traits.js ammoRateFactor) ----
export function ammoFacts(planner) {
  const carino = planner?.lineEffects?.state?.carino, { ammo, rate, special } = carino || {};
  if (!ammo?.consumes || !ammo.projectile || rate?.mode !== "reload" || !(rate.castsPerSecond > 0)) return null;
  const loses = rate.factorOutsideMagicShot < 1 - EPS;
  return { magazine: ammo.magazine, reload: ammo.reloadSeconds, shots: rate.castsPerSecond * rate.factor, shooting: rate.factor, special: special ? { chance: special.chance, filled: special.k, open: special.open } : null, loses,
    missing: loses ? smallestShown((value) => ammoRateFactorWith(ammo, rate.castsPerSecond, value) >= 1 - EPS) : null };
}
const ammoBox = ({ magazine, reload, shots, shooting, special, loses, missing }) => [t("Ammo"), [boxRow(t("Magazine"), amount(magazine)), boxRow(t("Reload time"), green(t("{seconds} s", { seconds: plain(reload, reload < 0.1 ? 3 : 2) }))), boxRow(t("Shots per second"), amount(shots)), ...shareRows(t("Time shooting"), shooting),
  ...(special ? [boxRow(t("Special Ammo chance"), green(shareText(special.chance))), ...(special.open ? [boxRow(t("Special Ammo slots filled"), green(t("{count} of {max}", { count: special.filled, max: special.open })))] : [])] : []),
  boxLine(!loses ? t("Reloading costs no shots.") : missing === null ? "" : t("{percent} Reload Speed and reloading costs no shots.", { percent: percentUp(missing) }))]];

// ---- Youga – Spacetime Illusion (src/youga-spacetime.js illusionRate, settleIllusionStream) ----
/** Rates of one Illusion; `count` of them are out. A limit its traits lift, or one not known, is null. */
export function illusionFacts(planner) {
  const illusion = (planner?.skillHits || []).find((hit) => hit?.illusion)?.illusion;
  if (!illusion?.measured || illusion.mainBlock || !(illusion.usesPerSecond > 0)) return null;
  const { count, usesPerSecond, frequencyRate, actionRate, endlessMana, makeItQuick, spellBurst, illusionUsesPerSecond } = illusion;
  return { count, each: usesPerSecond / count, frequency: endlessMana ? null : frequencyRate / count, action: makeItQuick?.noCastingAction || !(actionRate > 0) ? null : actionRate / count, castTimeBinds: illusion.rateBasis === "casting action",
    burst: spellBurst && illusionUsesPerSecond > 0 ? spellBurst.illusionBurstCastsPerSecond / illusionUsesPerSecond : null };
}
function illusionBox({ count, each, frequency, action, castTimeBinds, burst }) {
  const rate = (one) => count > 1 ? t("{each} each, {all} in all", { each: amount(one), all: amount(one * count) }) : amount(one);
  return [displayGameText("trait", "Spacetime Illusion"), [boxRow(t("Casts per second"), rate(each)), ...(frequency === null ? [] : [boxRow(t("Cast Frequency limit"), rate(frequency))]), ...(action === null ? [] : [boxRow(t("Cast time limit"), rate(action))]),
    ...(burst === null ? [] : [boxRow(t("Cast by Spell Burst"), green(shareText(burst)))]), boxLine(castTimeBinds ? t("Cast time holds it back.") : t("Cast Frequency holds it back."))]];
}

/** Each loadout's box: the (English) trait texts it stands under, its reader and its rows. */
export const TRAIT_BOXES = Object.freeze({
  "rosa-unsullied-blade": { names: /\b(?:Realm of Mercury|Mercury Pts?)\b/, facts: realmFacts, box: realmBox },
  "gemma-ice-fire-fusion": { names: /\bFrostfire Rampage\b/, facts: rampageFacts, box: rampageBox },
  "moto-order-calling": { names: /\bOverload\b/, facts: overloadFacts, box: overloadBox },
  "thea-wisdom-of-the-gods": { names: /\bGod's Boon\b/, facts: boonFacts, box: boonBox },
  "bing-creative-genius": { names: /\b(?:Inspiration Machines?|Whimsy|Ingenuity (?:Essence|Overload))\b/, facts: machinesFacts, box: machinesBox },
  "carino-ranger-of-glory": { names: /\b(?:ammo|magazine|reload)\b/i, facts: ammoFacts, box: ammoBox },
  "carino-lethal-flash": { names: /\b(?:ammo|magazine|reload)\b/i, facts: ammoFacts, box: ammoBox },
  "youga-spacetime-illusion": { names: /\bSpacetime Illusion\b/, facts: illusionFacts, box: illusionBox }
});

// A hover is drawn more than once: the missing amounts are asked for once per planner.
const known = new WeakMap();
function factsOf(planner, heroId) {
  const held = known.get(planner);
  if (held?.heroId === heroId) return held.facts;
  const facts = TRAIT_BOXES[heroId].facts(planner);
  known.set(planner, { heroId, facts });
  return facts;
}

/** The box for a trait of `heroId` with the (English) `description`, from the planner the hovers read; "" where the trait or the build has none. */
export function traitStatBoxHtml(planner, heroId, description) {
  const entry = Object.hasOwn(TRAIT_BOXES, heroId) ? TRAIT_BOXES[heroId] : null;
  if (!planner || !entry?.names.test(String(description ?? ""))) return "";
  const facts = factsOf(planner, heroId);
  return facts ? traitBox(...entry.box(facts), { pending: Boolean(planner.standIn) }) : "";
}
