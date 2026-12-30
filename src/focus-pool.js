// Focus Pts: what a Focus skill gains, spends and can hold, with the build's lines read (2026-12-30; records and sizes:
// research/build-2t-sage-focus-audit-2026-12-30.md). One economy per Focus skill on the board, read by its supports' Focus Pts lines
// (src/support-effects.js) and by its use rate (src/focus-speed.js, src/skill-hit-model.js).
//
// - A gain is the skill's own Pts × Focus Speed: (1 + Σ increased) × Π(1 + additional), read as the gain happens (records 695028544, 284066304,
//   164372704, 298989824: node 627 with GetAttr 7030 of the skill; game manual 1001012924 / 1001012925).
// - The cost is the skill's own plus its supports' "+N Focus Pts required to trigger the supported skill" (fields 2600462 / 2600431, read by the skill's
//   own consume row and by "For every N Focus Pts consumed", 279580064: floor((cost) ÷ N) × X).
import { PLAYER_BASE_MOVE_METERS_PER_SECOND } from "./dummy-target.js";
import { focusSpeedFactors, focusSpeedPercent } from "./focus-speed.js";

const REQUIRED = /^\+?(-?\d+(?:\.\d+)?) Focus Pts required to trigger the supported skill$/i;
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").replace(/\s+%/g, "%").trim();
const sumOf = (texts, pattern) => texts.reduce((total, text) => { const match = clean(text).match(pattern); return match ? total + Number(match[1]) : total; }, 0);

// ---------------------------------------------------------------------------------------------------------------------------------------
// The pool, frame by frame, and Transcendence (Mortal's Reverie).
//
// - A Focus skill's Pts are a fight resource (15 to 19) with a maximum of 100 (config_fight_resource) plus its supports' "+N Max Focus Pts" (fields
//   2600461 / 2600432). A gain is one whole step; what goes past the maximum is lost. Each skill has its own Pts.
// - Gains: Acuteness 25 a Melee hit of yours, behind a 0.2 s gate (695028544, 1000033 on the Melee tag); Thunder 5 for every whole 2 m (284066304);
//   Corrosion 6.5 every 0.1 s (164372704); Ice 30 a hit on a Frostbitten enemy, behind 0.4 s, at most 90 (298989824).
// - Spends: Acuteness its cost on a Melee hit (660756224), Thunder on your own use of a non-Mobility Attack (302041664, 1000074), Corrosion 50 on
//   another skill's use behind 0.15 s once its Orb stands (709128064), Ice 45 every 0.5 s in its storm (its Split).
// - Transcendence (375377664): one counter a skill for the Pts it spends; at N it gives the buff (35098: 4 s, one, renewed) and starts again at 0. While
//   it is up: +X% additional Focus Speed on every gain (223914304), and each trigger casts the skill once more 0.1 s later at min(100%, p + q% of the
//   build's increased Focus Speed), one roll, no Pts (508346784; the consume rows above, Flame Focus's 56398204 and Ice Focus's Split read its field).
//   Everything starts at 0 at engagement but the Pts a timer or movement gives (user rules 2026-10-22, 2026-12-17).
const FPS = 30;
export const FOCUS_PTS_MAX = 100;
const EXTRA_TRIGGER_FRAMES = 3; // the rows' Wait [0, 10000000]
const STACK_FRAMES = 4 * FPS; // buff 10446 (Remaining Strength): each stack its own 4 s, the oldest out at the cap
const WARM_FRAMES = 60 * FPS, MEASURED_FRAMES = 1200 * FPS;
const DURATION_LINE = /^(Additional )?([+-]?\d+(?:\.\d+)?)% Skill Effect Duration$/i; // the buff's record carries tag 5100310, which these lines write
const MAX_LINE = /^\+?(-?\d+(?:\.\d+)?) Max Focus Pts for the supported skill$/i;
export const TRANSCENDENCE_LINE = /^For every (\d+(?:\.\d+)?) Focus Pts of the same skill consumed, gain Transcendence for (\d+(?:\.\d+)?) ?s$/i;
export const TRANSCENDENCE_SPEED_LINE = /^\+?(\d+(?:\.\d+)?)% additional Focus Speed and \+?\d+(?:\.\d+)?% Focus Skill Area while Transcendence is active$/i;
export const TRANSCENDENCE_TRIGGER_LINE = /^In transcendence, when a Focus skill is triggered, there is a (\d+(?:\.\d+)?)% chance to trigger it an additional time\. (\d+(?:\.\d+)?)% of the Focus Speed bonus is also applied to the additional trigger chance$/i;
export const TRANSCENDENCE_DAMAGE_LINE = /^\+?(\d+(?:\.\d+)?)% additional damage for Focus Skills while Transcendence is active$/i;

const lengthened = (modifierTexts) => {
  let increased = 0, factor = 1;
  for (const line of modifierTexts) {
    const match = line?.lineEffect ? null : clean(line?.text).match(DURATION_LINE), value = match ? Number(match[2]) * (line.multiplier ?? 1) : 0;
    if (match?.[1]) factor *= 1 + value / 100; else increased += value;
  }
  return Math.max(0, 1 + increased / 100) * factor;
};
/** The build's Transcendence: null without a line that gives it. `speedFactor` Π(1 + additional Focus Speed), `chance` the extra trigger's, 0 to 1. */
export function transcendenceOf(modifierTexts = []) {
  const read = (pattern) => modifierTexts.map((line) => (line?.lineEffect ? null : clean(line?.text).match(pattern))).map((match, index) => match && { source: modifierTexts[index].source, text: clean(modifierTexts[index].text), values: match.slice(1).map(Number) }).filter(Boolean);
  const gains = read(TRANSCENDENCE_LINE).filter((line) => line.values[0] > 0 && line.values[1] > 0);
  if (!gains.length) return null;
  const increased = focusSpeedPercent(modifierTexts), triggers = read(TRANSCENDENCE_TRIGGER_LINE), speeds = read(TRANSCENDENCE_SPEED_LINE);
  // (Two copies count apart and give the same one buff: the easier one leads.)
  const gain = gains.sort((a, b) => a.values[0] - b.values[0] || b.values[1] - a.values[1])[0];
  return {
    source: gain.source, points: gain.values[0], seconds: gain.values[1] * lengthened(modifierTexts), speedFactor: speeds.reduce((factor, line) => factor * (1 + line.values[0] / 100), 1),
    chancePercent: triggers.reduce((total, line) => total + line.values[0] + line.values[1] / 100 * Math.max(0, increased), 0),
    damage: read(TRANSCENDENCE_DAMAGE_LINE).map((line) => ({ source: line.source, text: line.text, value: line.values[0] }))
  };
}

// The frames a stream of events falls on: event k at first + k ÷ rate, on the first frame at or after it (a frame holds one event of a stream at most).
const streamClock = (streams) => {
  if (!streams) return () => true; // not measured yet: an event whenever one is wanted (best case)
  const clocks = streams.filter((stream) => stream.perSecond > 0).map((stream) => ({ every: FPS / stream.perSecond, at: Math.max(0, stream.firstSeconds ?? 1 / stream.perSecond) * FPS }));
  return (frame) => { let hit = false; for (const clock of clocks) while (clock.at <= frame + 1e-6) { hit = true; clock.at += clock.every; } return hit; };
};

/**
 * The pools of a plan over `frames` frames from engagement: { skills: { key: { landings: [{ frame, trigger, weight, transcendence, stacks }], gained, lost } }, upFrom }.
 * A landing's weight is 1 for a trigger and the chance for the extra one (`extra`, its own trigger's frame in `trigger`); `gained` / `lost` hold
 * [frame, Pts]; `upFrom` the frames Transcendence starts and ends, in turn.
 * @param {object} plan { metersPerSecond, transcendence: { points, frames, speedFactor, chance } | null, skills: [{ key, max, cost, gain, gainLimit,
 *   gainFrames, metres, gainOn, spendOn, spendFrames, openAt, start, stackEvery, stackCap }] }, plain data (it travels with a hit to the tick loop)
 */
export function focusWalk(plan, frames) {
  const buff = plan.transcendence, state = plan.skills.map((skill) => ({ skill, points: skill.start, open: skill.start >= (skill.openAt ?? 0), nextGain: 0, nextSpend: 0, counter: 0, collected: 0, stacks: [], pending: [], gains: streamClock(skill.gainOn), spends: streamClock(skill.spendOn), landings: [], gained: [], lost: [] }));
  let distance = 0, until = 0;
  const upFrom = [];
  for (let frame = 1; frame <= frames; frame += 1) {
    const up = frame < until;
    if (up !== Boolean(upFrom.length % 2)) upFrom.push(frame);
    const before = distance;
    distance += (plan.metersPerSecond || 0) / FPS;
    for (const item of state) {
      const { skill } = item;
      if (item.stacks.length && item.stacks[0] <= frame) item.stacks = item.stacks.filter((end) => end > frame);
      const steps = skill.metres > 0 ? Math.floor(distance / skill.metres + 1e-9) - Math.floor(before / skill.metres + 1e-9) : item.gains(frame) && frame >= item.nextGain ? 1 : 0;
      if (!steps) continue;
      if (!(skill.metres > 0)) item.nextGain = frame + skill.gainFrames;
      const amount = steps * Math.min(skill.gainLimit ?? Infinity, skill.gain * (up ? buff.speedFactor : 1)), taken = Math.min(amount, skill.max - item.points);
      item.points += taken; item.gained.push([frame, taken]);
      if (amount > taken + 1e-9) item.lost.push([frame, amount - taken]);
      if (skill.stackEvery > 0) { item.collected += taken; while (item.collected >= skill.stackEvery - 1e-9) { item.collected -= skill.stackEvery; item.stacks.push(frame + STACK_FRAMES); } if (item.stacks.length > skill.stackCap) item.stacks = item.stacks.slice(-skill.stackCap); }
      if (item.points >= (skill.openAt ?? 0) - 1e-9) item.open = true;
    }
    for (const item of state) {
      const { skill } = item;
      while (item.pending.length && item.pending[0].frame <= frame) { const { weight, trigger } = item.pending.shift(); item.landings.push({ frame, trigger, extra: true, weight, transcendence: up, stacks: item.stacks.length }); }
      if (!item.spends(frame) || !item.open || frame < item.nextSpend || item.points < skill.cost - 1e-9) continue;
      item.nextSpend = frame + (skill.spendFrames || 1);
      item.landings.push({ frame, trigger: frame, weight: 1, transcendence: up, stacks: item.stacks.length });
      if (up && buff.chance > 0) item.pending.push({ frame: frame + EXTRA_TRIGGER_FRAMES, trigger: frame, weight: buff.chance });
      item.points -= skill.cost;
      if (!buff) continue;
      item.counter += skill.cost;
      if (item.counter >= buff.points - 1e-9) { item.counter = 0; until = frame + buff.frames; }
    }
  }
  return { skills: Object.fromEntries(state.map((item) => [item.skill.key, { landings: item.landings, gained: item.gained, lost: item.lost }])), upFrom };
}

// A skill's figures over a stretch of the walk, from its first trigger in it to its last (whole periods, so an even stream reads its exact rate).
function measured(walk, key, from, to) {
  const { landings, gained, lost } = walk.skills[key], within = landings.filter((item) => item.frame > from && item.frame <= to);
  const triggers = within.filter((item) => !item.extra), sum = (list) => list.reduce((total, [frame, points]) => total + (frame > from && frame <= to ? points : 0), 0);
  const seconds = (to - from) / FPS, gains = { gainedPerSecond: sum(gained) / seconds, lostPerSecond: sum(lost) / seconds };
  if (triggers.length < 2) return { triggersPerSecond: 0, usesPerSecond: 0, transcendenceShare: 0, stacks: 0, ...gains };
  const first = triggers[0].trigger, last = triggers.at(-1).trigger, counted = within.filter((item) => item.trigger > first && item.trigger <= last);
  const weight = counted.reduce((total, item) => total + item.weight, 0), mean = (read) => weight > 0 ? counted.reduce((total, item) => total + item.weight * read(item), 0) / weight : 0;
  return { triggersPerSecond: (triggers.length - 1) * FPS / (last - first), usesPerSecond: weight * FPS / (last - first), transcendenceShare: mean((item) => (item.transcendence ? 1 : 0)), stacks: mean((item) => item.stacks), ...gains };
}

// Steps of movement come evenly and none is lost here, so the triggers are what the steps pay for (the walk's own count is a frame off either way).
const exact = (plan, skill, rates) => {
  if (plan.transcendence || !(skill.metres > 0) || rates.lostPerSecond > 1e-9 || !(rates.triggersPerSecond > 0)) return rates;
  const triggersPerSecond = plan.metersPerSecond / skill.metres * skill.gain / skill.cost;
  return { ...rates, triggersPerSecond, usesPerSecond: triggersPerSecond };
};

// One walk a plan: a build's passes ask for the same one again and again.
const steadyWalks = new Map();
/** The long-run figures of a plan, from its 60th second on: { skills: { key: { triggersPerSecond, usesPerSecond, transcendenceShare, stacks, gainedPerSecond, lostPerSecond } }, up }. */
export function steadyFocus(plan) {
  const id = JSON.stringify(plan);
  if (!steadyWalks.has(id)) {
    if (steadyWalks.size >= 64) steadyWalks.delete(steadyWalks.keys().next().value);
    const walk = focusWalk(plan, WARM_FRAMES + MEASURED_FRAMES), end = WARM_FRAMES + MEASURED_FRAMES;
    let up = 0;
    for (let index = 0; index < walk.upFrom.length; index += 2) up += Math.max(0, Math.min(end + 1, walk.upFrom[index + 1] ?? end + 1) - Math.max(WARM_FRAMES + 1, walk.upFrom[index]));
    steadyWalks.set(id, { skills: Object.fromEntries(plan.skills.map((skill) => [skill.key, exact(plan, skill, measured(walk, skill.key, WARM_FRAMES, end))])), up: up / MEASURED_FRAMES });
  }
  return steadyWalks.get(id);
}

const openings = new Map();
/** The landings of one skill from engagement on, over `seconds`: [{ frame, weight, transcendence, stacks }]. */
export function focusLandings(plan, key, seconds) {
  const frames = Math.ceil(seconds * FPS - 1e-6), id = JSON.stringify(plan);
  if (!openings.has(id) || openings.get(id).frames < frames) {
    if (openings.size >= 16) openings.delete(openings.keys().next().value);
    openings.set(id, { frames, walk: focusWalk(plan, frames) });
  }
  return openings.get(id).walk.skills[key].landings.filter((item) => item.frame <= frames);
}

/** A level each landing reads (`read`) as a "steps" schedule (src/timed-effects.js), each step half a frame before the landing it starts at. */
export function landingSchedule(plan, key, read, sustained, seconds = 130) {
  const points = [];
  for (const item of focusLandings(plan, key, seconds)) { const level = read(item); if (!points.length ? level !== 0 : points.at(-1)[1] !== level) points.push([(item.frame - 0.5) / FPS, level]); }
  return { kind: "steps", points: points.length ? points : [[0, 0]], sustained };
}

/**
 * A Focus skill's economy, or null for a skill whose profile has none (`profile.focus`).
 * @param {object} p.profile the skill's hit profile
 * @param {string[]} p.supportTexts every clause of the setup's enabled supports
 * @param {{ value, additional }[]} p.speedLines the supports' Focus Speed clauses (effects.focusSpeed)
 * @param {object[]} p.modifierTexts the build's lines
 * @param {{ metersPerSecond }|null} p.moveSpeed the player's movement speed (Thunder Focus gains per metre)
 */
export function focusEconomyOf({ profile, supportTexts = [], speedLines = [], modifierTexts = [], moveSpeed = null }) {
  const focus = profile?.focus;
  if (!focus) return null;
  const speed = focusSpeedFactors(modifierTexts, speedLines);
  // (The game's cost never falls to nothing; a cost line reaches only a skill that spends to be triggered: Acuteness and Thunder Focus.)
  const required = focus.spend?.toTrigger ? sumOf(supportTexts, REQUIRED) : 0;
  const cost = Math.max(1, focus.pointsPerUse + required), max = FOCUS_PTS_MAX + sumOf(supportTexts, MAX_LINE);
  const basePerSecond = focus.pointsPerMeter > 0 && moveSpeed ? Math.max(0, Number(moveSpeed.metersPerSecond) || 0) * focus.pointsPerMeter : focus.pointsPerSecond;
  return { name: profile.name, cost, required, max, speed, pointsPerSecond: basePerSecond * speed.factor };
}

const framesOf = (seconds) => Math.max(1, Math.round(seconds * FPS + 1e-9)); // a fixed interval, on the nearest whole frame
const planSkill = (key, profile, economy, { events, clauses }) => {
  const { gain, spend, openAt = 0, startsFull = false } = profile.focus, strength = clauses.find((clause) => clause.condition === "focusPtsGained" && clause.every > 0 && clause.cap > 0);
  const streams = (kind) => (kind ? events?.[kind] ?? null : null);
  return {
    key, max: economy.max, cost: economy.cost, gain: gain.points * economy.speed.factor, ...(gain.limit ? { gainLimit: gain.limit } : {}), gainFrames: framesOf(gain.everySeconds || 0), ...(gain.metres ? { metres: gain.metres } : {}),
    gainOn: streams(gain.on), spendOn: streams(spend.on), spendFrames: framesOf(spend.everySeconds || 0), openAt, start: startsFull ? economy.max : 0, ...(strength ? { stackEvery: strength.every, stackCap: strength.cap } : {})
  };
};
const text = (value) => String(Math.round(value * 1e4) / 1e4);
const BEST_CASE = " (best case: as often as it needs one)";
const neverText = (plan, skill) => (skill.metres > 0 && !(plan.metersPerSecond > 0) ? " (standing still)" : skill.gainOn?.length === 0 || skill.spendOn?.length === 0 ? " (no such hit or use on this build)" : "");
const GAINED_ON = { melee: " on a Melee hit of yours" }, SPENT_ON = { melee: " on a Melee hit of yours", attack: " on your own use of a non-Mobility Attack" };

/**
 * The economies of a build's Focus setups, by setup key: `profileFor(setup)`; each setup's support clauses are resolved (setup.supportEffects).
 * `events` what the hit pass measured ({ melee, attack }: [{ perSecond, firstSeconds }] of your Melee hits and of your own non-Mobility Attack uses;
 * null, or a list not there: not measured, an event whenever one is wanted). A skill on the frame walk (`walked`) carries its use rate:
 * - Acuteness and Thunder Focus always;
 * - Corrosion and Ice Focus only with Transcendence. Without it their closed form stands, and the maximum changes nothing there: Corrosion Focus gains
 *   under 11 Pts between two spends until its Focus Speed passes ×4.6, where the 0.15 s spend gate binds; Ice Focus either spends all it gains or is bound
 *   by its storm's 0.5 s, and when the storm ends and starts again is not read (its Split);
 * - Flame Focus has no rate here (its Pts come from Ignites and defeats), so nothing of this reaches it.
 */
export function focusEconomies({ setups = [], activeNames = null, profileFor, modifierTexts = [], moveSpeed = null, events = null }) {
  const out = new Map(), profiles = new Map(), skills = [], transcendence = transcendenceOf(modifierTexts);
  for (const setup of setups) {
    if (!setup?.setupKey || setup.enabled === false || (activeNames && !activeNames.has(setup.name)) || !/ Focus$/.test(String(setup.name))) continue;
    const profile = profileFor(setup), clauses = setup.supportEffects?.clauses || [];
    const economy = focusEconomyOf({ profile, supportTexts: clauses.map((clause) => clause.text), speedLines: setup.supportEffects?.focusSpeed || [], modifierTexts, moveSpeed });
    if (!economy) continue;
    out.set(setup.setupKey, economy); profiles.set(setup.setupKey, profile);
    if (profile.focus.gain && (transcendence || profile.focus.walked)) skills.push(planSkill(setup.setupKey, profile, economy, { events, clauses }));
  }
  if (!skills.length) return out;
  const chance = Math.min(1, (transcendence?.chancePercent || 0) / 100);
  const plan = { metersPerSecond: Math.max(0, Number(moveSpeed?.metersPerSecond ?? PLAYER_BASE_MOVE_METERS_PER_SECOND) || 0), transcendence: transcendence ? { points: transcendence.points, frames: framesOf(transcendence.seconds), speedFactor: transcendence.speedFactor, chance } : null, skills };
  const steady = steadyFocus(plan);
  for (const skill of skills) {
    const economy = out.get(skill.key), rates = steady.skills[skill.key], first = focusLandings(plan, skill.key, 20)[0];
    economy.walked = {
      ...rates, plan, key: skill.key, firstUseSeconds: first ? (first.frame <= 1 ? 0 : first.frame / FPS) : Infinity,
      ...(transcendence ? { transcendence: { ...transcendence, chance, up: steady.up } } : {}),
      note: `Focus Pts on whole server frames: ${text(skill.gain)} ${skill.metres ? `for every ${skill.metres} m moved, at ${text(plan.metersPerSecond)} m/s` : `a gain${GAINED_ON[profiles.get(skill.key).focus.gain.on] || ""}${profiles.get(skill.key).focus.gain.on && !skill.gainOn ? BEST_CASE : ""}, at most one every ${text(skill.gainFrames / FPS)} s`} (Focus Speed ×${text(economy.speed.factor)}${transcendence ? `, ×${text(transcendence.speedFactor)} more in Transcendence` : ""}), ${text(skill.cost)} a trigger${SPENT_ON[profiles.get(skill.key).focus.spend.on] || ""}${profiles.get(skill.key).focus.spend.on && !skill.spendOn ? BEST_CASE : ""}, at most ${text(skill.max)} held: ${rates.triggersPerSecond > 0 ? `${text(rates.triggersPerSecond)} triggers a second` : `it never triggers here${neverText(plan, skill)}`}${rates.lostPerSecond > 1e-6 ? `, ${text(rates.lostPerSecond)} Pts a second lost at the maximum` : ""}${transcendence ? `; Transcendence up ${text(steady.up * 100)}% of the time, each trigger in it once more at ${text(chance * 100)}% (${text(rates.usesPerSecond)} uses a second)` : ""}`
    };
  }
  return out;
}

/** The profile with its economy's use rate (src/skill-hit-model.js): a skill on the frame walk; the others keep the Focus Speed rule (src/focus-speed.js). */
export function applyFocusEconomy(profile, economy) {
  const walked = economy?.walked;
  if (!walked || !profile?.useModel) return profile;
  return { ...profile, focus: { ...profile.focus, pointsPerSecond: economy.pointsPerSecond, pointsPerUse: economy.cost }, useModel: { ...profile.useModel, usesPerSecond: walked.usesPerSecond, firstUseSeconds: walked.firstUseSeconds, pointsFromDummy: true, note: walked.note, ...(walked.transcendence ? { focusPlan: { plan: walked.plan, key: walked.key, up: walked.transcendence.up } } : {}) },
    ...(walked.transcendence?.damage.length ? { grantedAdditional: [...(profile.grantedAdditional || []), ...walked.transcendence.damage.map((line) => ({ source: line.source, text: `${line.text} (Transcendence on ${text(walked.transcendenceShare * 100)}% of the uses)`, value: line.value * walked.transcendenceShare }))] } : {}) };
}

const TRANSCENDENCE_LINES = [TRANSCENDENCE_LINE, TRANSCENDENCE_SPEED_LINE, TRANSCENDENCE_TRIGGER_LINE, TRANSCENDENCE_DAMAGE_LINE];
export const isTranscendenceLine = (text) => TRANSCENDENCE_LINES.some((pattern) => pattern.test(clean(text)));
/** The Focus skill hits of a planner that Transcendence reaches: modeled, used, with the state up some of the time. */
export const inTranscendence = (planner) => (planner?.skillHits || []).filter((hit) => hit.modeled && hit.rate?.usesPerSecond > 0 && hit.rate.focusPlan?.up > 0);

/** A Transcendence line's badge in this build: { status, reason }, or null for any other line. */
export function transcendenceLineReading(text, planner) {
  if (!planner?.activation || !isTranscendenceLine(text)) return null;
  const hits = inTranscendence(planner), share = (value) => `${Math.round(value * 1000) / 10}%`;
  if (!hits.length) return { status: "Inactive", reason: "no modeled Focus skill of this build spends enough Focus Pts to reach Transcendence" };
  return { status: "In calc", reason: `Transcendence is up ${share(hits[0].rate.focusPlan.up)} of the time, from 0 at the start of a fight (${hits.map((hit) => `${hit.name}: ${Math.round(hit.rate.usesPerSecond * 100) / 100} uses a second`).join(", ")})` };
}

/** True for a Focus skill whose Pts wait for a hit or a use of yours (the hit pass measures those: focusEventsOf). */
export const focusNeedsEvents = (profile) => Boolean(profile?.focus?.gain?.on || profile?.focus?.spend?.on);

/**
 * What the Focus skills' rows hear, from a pass's own hits: { melee, attack }, each a list of { perSecond, firstSeconds }, or null for best case (an event
 * whenever one is wanted): not measured, not known, or no such hit or use on the build.
 * - melee: your landing Melee hits (1000033), one event a use, a Combo step or a channel step; an area's own ticks.
 * - attack: your own uses of non-Mobility Attacks (1000074: presses, Multistrike repeats, Spell Burst casts, each Combo step, each channel step).
 * @param {object[]} p.hits this pass's modeled hits, the Seething Spirit's casts left out (`usesOf`)
 * @param {boolean} p.unmodeled an Attack on the board has no modeled hit, so its hits and uses are unknown: both read best case
 */
export function focusEventsOf({ hits = [], tagsOf, usesOf = (hit) => hit.rate?.usesPerSecond || 0, unmodeled = false }) {
  if (unmodeled) return { melee: null, attack: null };
  const melee = [], attack = [];
  for (const hit of hits) {
    const tags = tagsOf(hit), rate = hit.rate || {};
    if (!tags.has("Attack") || tags.has("Focus")) continue;
    const release = hit.profile?.useModel?.kind === "channel-release", stacks = release ? hit.channel?.fullStacks || hit.channel?.maxStacks || 1 : 1;
    const steps = rate.useModel === "combo cycle" ? Math.max(1, (hit.profile?.cycle?.steps?.length || 1) - 1 + (Number(hit.combo?.finishersPerCycle) || 1)) : 1;
    // (A release strike lands with the last step.)
    const add = (list, perSecond) => { if (perSecond > 0) list.push({ perSecond, firstSeconds: !release && steps === 1 && Number.isFinite(rate.firstUseSeconds) && rate.firstUseSeconds >= 0 ? rate.firstUseSeconds : 1 / perSecond }); };
    if (tags.has("Melee") && rate.hitsPerSecond > 0 && hit.combat?.perUse > 0) add(melee, rate.terraDurationSeconds > 0 ? rate.hitsPerSecond : usesOf(hit) * steps * ((hit.profile?.components || []).some((component) => component.perUse?.perStack) ? stacks : 1));
    const source = rate.usesBySource;
    if ((tags.has("Melee") || tags.has("Ranged")) && !tags.has("Mobility") && source) add(attack, ((source.manual || 0) + (source.multistrikeRepeat || 0) + (source.spellBurstAuto || 0)) * steps * stacks);
  }
  // (With none on the build at all the best case stands, said in the use rate's note: a Focus skill alone on the board still shows its strikes.)
  return { melee: melee.length ? melee : null, attack: attack.length ? attack : null };
}
