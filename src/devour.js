// The Devour of a Pedigree of Gods' New God talents ("The new god is devouring Six Gods' blessings"; SS14, research/new-god-talents-2026-12-22.md).
//
// Records (proven at the data level) and the client (read static, proven):
//   258645  keeps buff 440 on you, whose affix 999786 [4] waits 4 s and devours, over and over, from the moment the slate is on (out of combat too).
//   The Devour (node 638): the Tenacity, Agility and Focus Blessings, Fervor, Blur and Barrier you hold all go at once: every stack gained, the Fervor
//           Rating with the Fervor, the Blur with its Rating, the Barrier. "Own N additional stacks" are kept and never count; a fixed Fervor Rating
//           keeps its Rating but loses the Fervor. Each loss raises the same event as any other end of the buff ("after Blur ends", …), and when
//           something was taken, the Devour event with the amounts.
//   88016   Dying Dragon [60, 30]: on the event, a counter set to the Tenacity stacks devoured; while it is above 0 every Main Attack Skill cast instance
//           (your own, a triggered one, a Multistrike repeat) takes +60% Skill Area and +30% additional damage for the whole cast (node 624, no damage
//           tag) and spends one. A Blast Nova throw is one cast, and its bombs inherit what was written on it. No stack devoured, no cast buffed: the "+1 for every stack" is all there is, with no number of its own.
//   125004  Broken Dream [100]: the same counter on Main Spell Skills from the Focus stacks devoured, +100% chance to deal Double Damage on those casts.
//   210028384 End of War [-25, 1]: with a Fervor Rating of R devoured, -25% additional Critical Strike Rating and +R% additional damage on Critical
//           Strike for 4 s: until the next Devour, so for good while each one finds some Rating.
//   848475584, 787163904, 20537 Falling Stars, Revealed Truth, Ruined City: Deflection, avoiding damage and Barrier: defence.
//
// Read here: one Devour cycle on the server's 1/30 s frames. After a Devour a Blessing starts from 0 and comes back by the build's own gains at their
// rates (src/consumption-procs.js reads each gain's game record); a gain with no rate to read is taken as coming back at once. The sustained figure
// takes the averages over the cycle, the 5 s / 20 s windows and the 60 s recount the frame they are on (src/tick-devour.js). The buffed casts are the
// first ones after a Devour, when the Blessings are lowest, so every damage row is the mean of the product, never the product of two means
// (`cycleMean`). The first Devour of a fight comes 4 s in: engagement right after one, with nothing held (provisional; open question new-god-devour).
import { blessingSourceCertain, blessingSourceEvents, blessingSourceStacks, stabBlurCycleInputs } from "./consumption-procs.js";
import { stabBlurCycle } from "./stab-blur-cycle.js";

export const DEVOUR = Object.freeze({ record: 258645, seconds: 4, frames: 120 });
const FRAMES_PER_SECOND = 30, EPS = 1e-9;
export const DEVOUR_LINE = /^The new god is devouring Six Gods' blessings$/i;
export const DYING_DRAGON_LINE = /^\+([\d.]+)% Skill Area and \+([\d.]+)% additional damage for the next several Main Attack Skills after the Tenacity Blessing is devoured\. ?\+(\d+) to the number of Main Attack Skill buffed for every (\d+) stack\(s\) of Tenacity Blessing devoured\.?$/i;
export const BROKEN_DREAM_LINE = /^\+([\d.]+)% chance to deal Double Damage for the next several Main Spell Skills after the Focus Blessing is devoured\. ?\+(\d+) to the number of Main Spell Skills buffed for every (\d+) stack\(s\) of Focus Blessing devoured\.?$/i;
export const END_OF_WAR_LINE = /^After Fervor is devoured, -([\d.]+)% additional Critical Strike Rating for the next ([\d.]+) ?s\. ?\+([\d.]+)% additional damage on Critical Strike for every (\d+) Fervor Rating devoured\.?$/i;
/** The three that only defend: Falling Stars, Revealed Truth, Ruined City. */
export const DEVOUR_DEFENCE_LINE = /^After (?:a stack of Agility Blessing|Blur|Barrier) is devoured,/i;
/** Order and Chaos (Peaceful, Chaotic and Silent Realm): nothing in the game reads either now. */
export const ORDER_LINE = /^(?:Gains [\d.]+ Order every [\d.]+ ?s|Loses [\d.]+ Order on defeat|Loses half of the current Order upon encountering the first Boss|Has [\d.]+ fixed Order|\+[\d.]+% (?:Order|Chaos) effect)$/i;

// The buffed casts in the joint levels of a frame (src/tick-devour.js), beside the Blessings by name.
export const DYING_DRAGON = Symbol("Dying Dragon"), BROKEN_DREAM = Symbol("Broken Dream");
export const DYING_DRAGON_SOURCE = "Dying Dragon", BROKEN_DREAM_SOURCE = "Broken Dream";

const clean = (line) => String(line?.text ?? line ?? "").replace(/\s+/g, " ").trim();
const round = (value) => Math.round(value * 1e4) / 1e4;
const plain = (line) => line && line.origin !== "derived" && !line.lineEffect;

/** The build's Devour and the effects it carries, read from its lines: null without it. */
export function devourLines(lines = []) {
  const own = lines.filter(plain), first = (pattern) => { const line = own.find((item) => pattern.test(clean(item))); return line ? { line, match: clean(line).match(pattern) } : null; };
  const devour = first(DEVOUR_LINE);
  if (!devour) return null;
  const dragon = first(DYING_DRAGON_LINE), dream = first(BROKEN_DREAM_LINE), war = first(END_OF_WAR_LINE);
  return {
    source: devour.line.source,
    dragon: dragon ? { source: dragon.line.source, skillAreaPercent: Number(dragon.match[1]), additionalPercent: Number(dragon.match[2]), castsPerStack: Number(dragon.match[3]) / Number(dragon.match[4]) } : null,
    dream: dream ? { source: dream.line.source, chancePercent: Number(dream.match[1]), castsPerStack: Number(dream.match[2]) / Number(dream.match[3]) } : null,
    war: war ? { source: war.line.source, critRatingPercent: Number(war.match[1]), seconds: Number(war.match[2]), perRatingPercent: Number(war.match[3]) / Number(war.match[4]) } : null
  };
}

// ---- One Blessing after a Devour --------------------------------------------------------------------------------------------------

const poisson = (mean, most) => { const out = []; let term = Math.exp(-mean), left = 1; for (let n = 0; n < most; n += 1) { out.push(term); left -= term; term *= mean / (n + 1); } out.push(Math.max(0, left)); return out; };
// The chances of 0, 1, … `most` (or more) gains of one stream, `frame` frames after a Devour, read before that frame's own gain. `opening`: the frames
// from engagement, where a gain that needs the dummy or a use of yours starts with its first one.
function eventShares(gain, frame, most, opening) {
  const time = frame / FRAMES_PER_SECOND, from = opening ? Math.max(0, Number(gain.startSeconds) || 0) : 0, none = [1, ...Array(most).fill(0)];
  if (opening && !(time > from + EPS)) return none;
  if (!Number.isFinite(gain.perSecond)) return frame > 0 ? [...Array(most).fill(0), 1] : none;
  const expected = gain.perSecond * (time - from);
  if (gain.random) return poisson(expected, most);
  // Evenly spaced: its phase against the Devour is even too; in the opening it runs from its first gain.
  const whole = opening && gain.startSeconds !== undefined ? Math.floor(expected + EPS) + 1 : Math.floor(expected + EPS), over = opening && gain.startSeconds !== undefined ? 0 : Math.max(0, expected - whole);
  const out = Array(most + 1).fill(0);
  out[Math.min(most, whole)] += 1 - over; out[Math.min(most, whole + 1)] += over;
  return out;
}

/** The chance of each stack count (0 … max) `frame` frames after a Devour. */
export function stackSharesAt({ maxStacks, gains }, frame, { opening = false } = {}) {
  let shares = [1, ...Array(maxStacks).fill(0)];
  for (const gain of gains) {
    const stacks = Math.max(1, gain.stacks), events = eventShares(gain, frame, Math.ceil(maxStacks / stacks), opening), next = Array(maxStacks + 1).fill(0);
    shares.forEach((share, held) => { if (share > 0) events.forEach((chance, count) => { if (chance > 0) next[Math.min(maxStacks, held + count * stacks)] += share * chance; }); });
    shares = next;
  }
  return shares;
}
const meanOf = (shares) => shares.reduce((sum, share, count) => sum + share * count, 0);

/**
 * The share of the casts of one frame, `frame` frames after a Devour, that are among the first `castsPerStack` × the stacks it took (`devoured`: the chance
 * of each count). A cast t seconds after it has the casts of those t seconds before it, so N buffed casts end N cast intervals in.
 */
export function buffedCastShare(devoured, castsPerStack, castsPerSecond, frame) {
  const perFrame = castsPerSecond / FRAMES_PER_SECOND, before = perFrame * frame;
  return perFrame > 0 ? devoured.reduce((sum, share, stacks) => share > 0 ? sum + share * Math.min(1, Math.max(0, (Math.floor(stacks * castsPerStack + EPS) - before) / perFrame)) : sum, 0) : 0;
}

/**
 * The walk of the joint state: the Blessings' stacks and whether a cast now is a buffed one. Same shape as src/random-blessings.js randomBlessingWalk
 * (`mean(value)` → frame → the mean of `value` over the joint levels), plus `cycleMean(value)`, its average over a whole cycle.
 * @param {{ blessings: { name: string, maxStacks: number, gains: object[] }[], dragon: object|null, dream: object|null }} state
 */
export function devourWalk({ blessings, dragon = null, dream = null }) {
  const period = DEVOUR.frames, count = (item) => item?.castsPerSecond > 0 ? item : null;
  const of = (name) => blessings.find((item) => item.name === name) ?? null;
  const table = (opening) => blessings.map((item) => Array.from({ length: period + 1 }, (_, frame) => stackSharesAt(item, frame, { opening })));
  const tables = { opening: table(true), steady: table(false) };
  const buffed = [{ key: DYING_DRAGON, item: count(dragon), blessing: of("Tenacity") }, { key: BROKEN_DREAM, item: count(dream), blessing: of("Focus") }].filter((entry) => entry.item && entry.blessing);
  const width = [...blessings.map((item) => item.maxStacks + 1), ...buffed.map(() => 2)], size = width.reduce((product, value) => product * value, 1);
  const combos = Array.from({ length: size }, (_, index) => { const held = {}; let rest = index; blessings.forEach((item, at) => { held[item.name] = (item.ownStacks || 0) + rest % width[at]; rest = Math.floor(rest / width[at]); }); for (const { key } of buffed) { held[key] = rest % 2; rest = Math.floor(rest / 2); } return held; });
  const joint = (now, devoured, frame) => {
    const parts = [...blessings.map((_, at) => now[at][frame]), ...buffed.map(({ item, blessing }) => { const share = devoured ? buffedCastShare(devoured[blessings.indexOf(blessing)][period], item.castsPerStack, item.castsPerSecond, frame) : 0; return [1 - share, share]; })];
    const shares = new Float64Array(size);
    for (let index = 0; index < size; index += 1) { let rest = index, share = 1; for (let at = 0; at < parts.length && share > 0; at += 1) { share *= parts[at][rest % width[at]]; rest = Math.floor(rest / width[at]); } shares[index] = share; }
    return shares;
  };
  // Three stretches: from engagement to the first Devour, the cycle after it (its buffed casts from what the opening had built), every later cycle.
  const stretches = [[tables.opening, null], [tables.steady, tables.opening], [tables.steady, tables.steady]].map(([now, devoured]) => { const kept = []; return (frame) => kept[frame] ??= joint(now, devoured, frame); });
  const sharesAt = (frame) => { const cycle = Math.floor(Math.max(0, frame) / period); return stretches[Math.min(2, cycle)](Math.max(0, frame) - cycle * period); };
  const over = (shares, values) => { let sum = 0; for (let index = 0; index < size; index += 1) sum += shares[index] * values[index]; return sum; };
  return {
    combos, sharesAt,
    mean: (value) => { const values = combos.map(value), kept = new Map(); return (frame) => { const cycle = Math.floor(Math.max(0, frame) / period), key = cycle >= 2 ? 2 * period + frame - cycle * period : frame; if (!kept.has(key)) kept.set(key, over(sharesAt(frame), values)); return kept.get(key); }; },
    cycleMean: (value) => { const values = combos.map(value); let sum = 0; for (let frame = 0; frame < period; frame += 1) sum += over(stretches[2](frame), values); return sum / period; }
  };
}

// ---- What the planner reads ---------------------------------------------------------------------------------------------------------

/**
 * Coming back after a Devour: the average wait for the first of some gains, and what is left of the cycle. `gains`: { perSecond, random, counted }
 * (`counted`: it counts from the Devour on, as Guard's uses do; else its phase against the Devour is even).
 * @returns {{ held: number, waitSeconds: number }} the share of the time it is held, null rates taken as at once
 */
export function returnShare(gains = []) {
  if (!gains.length) return { held: 0, waitSeconds: DEVOUR.seconds };
  const absent = (time) => gains.reduce((product, gain) => product * (!Number.isFinite(gain.perSecond) ? 0 : gain.random ? Math.exp(-gain.perSecond * time) : gain.counted ? (time * gain.perSecond < 1 - EPS ? 1 : 0) : Math.max(0, 1 - gain.perSecond * time)), 1);
  let wait = 0;
  for (let frame = 0; frame < DEVOUR.frames; frame += 1) wait += absent(frame / FRAMES_PER_SECOND) / FRAMES_PER_SECOND;
  return { held: 1 - Math.min(1, wait / DEVOUR.seconds), waitSeconds: Math.min(DEVOUR.seconds, wait) };
}

// A Blessing's gains as streams: { perSecond (Infinity: at once), stacks, random, startSeconds (from the dummy or a use of yours) }.
function gainStreams(entry, facts, firstSeconds) {
  return (entry.gainSources || []).filter((source) => source.available && !source.cycle).map((source) => {
    let events = blessingSourceEvents(source, facts);
    if (events.ratePerSecond === null) { const uses = facts?.usesOf?.(source.text); if (uses) events = { ...events, ratePerSecond: uses.perSecond, how: uses.how }; }
    const rated = events.ratePerSecond !== null && Number.isFinite(events.ratePerSecond);
    if (events.ratePerSecond === 0) return null;
    const timer = !source.random && !(source.ratePerSecond > 0) && /\b(?:every|per) (?:[\d.]+ ?s(?:econds?)?|second)\b/i.test(String(source.text));
    return { source: source.source, text: source.text, perSecond: rated ? events.ratePerSecond : Infinity, unrated: events.ratePerSecond === null, stacks: blessingSourceStacks(source, entry.maxStacks), random: Boolean(source.random) || (rated && events.chance !== 1 && !blessingSourceCertain(source)), how: events.how, ...(timer ? {} : { startSeconds: Math.max(0, Number(firstSeconds) || 0) }) };
  }).filter(Boolean);
}

/**
 * The Devour's state on a build.
 * @param {object} p
 * @param {object} p.lines devourLines()
 * @param {object[]} p.entries the Blessing model's entries, their gains bound to their records
 * @param {object|null} p.facts the hit pass's event rates (`pending` before it)
 * @param {number|null} p.firstSeconds your first hit or DoT application
 * @param {{ name: string, tags: string[], castsPerSecond: number|null, channelled?: boolean, unit?: string }|null} p.main the Main Skill and its cast instances a second (`unit`: "throws")
 * @param {Object<string, string>} p.spent Blessings something else spends as well, with what
 */
export function resolveDevour({ lines, entries = [], facts = null, firstSeconds = null, main = null, spent = {} }) {
  if (!lines) return null;
  const blessings = [], refilled = [];
  for (const entry of entries) {
    const own = entry.ownStacks || 0, maxStacks = Math.max(0, Math.round(entry.maxStacks - own));
    // (True Flame Immolation's: every cast consumes them all and grants its refill back, so a Devour costs the next cast its stacks and no more.)
    if (entry.consumptionCycle && !entry.convertedTo) { if (entry.stacks > own) refilled.push({ name: entry.name, by: entry.consumptionCycle.source, held: entry.stacks - own, castsPerSecond: entry.consumptionCycle.castsPerSecond ?? null }); continue; }
    if (entry.convertedTo || !(entry.stacks > own || entry.heldBeforeConsumption > 0) || !(maxStacks > 0)) continue;
    // (A Blessing converted into this one brings its gains along.)
    const gains = gainStreams({ ...entry, maxStacks, gainSources: [...(entry.gainSources || []), ...entries.filter((item) => item.convertedTo === entry.name).flatMap((item) => item.gainSources || [])] }, facts, firstSeconds);
    const frames = Array.from({ length: DEVOUR.frames + 1 }, (_, frame) => stackSharesAt({ maxStacks, gains }, frame)), cycle = frames.slice(0, DEVOUR.frames);
    const shares = Object.fromEntries(Array.from({ length: maxStacks + 1 }, (_, count) => [count, cycle.reduce((sum, item) => sum + item[count], 0) / DEVOUR.frames]).filter(([, share]) => share > EPS));
    const mean = cycle.reduce((sum, item) => sum + meanOf(item), 0) / DEVOUR.frames, devoured = meanOf(frames[DEVOUR.frames]);
    const how = gains.map((gain) => `${gain.source}: ${gain.unrated ? `${gain.text} (no rate to read: taken as back at once)` : gain.how}`).join("; ");
    blessings.push({ name: entry.name, maxStacks, ownStacks: own, gains, mean, shares, peak: Math.max(0, ...Object.keys(shares).map(Number)), devoured, how, ...(spent[entry.name] ? { spentBy: spent[entry.name] } : {}) });
  }
  // The casts a counter buffs: the Main Skill's cast instances, when it carries the tag.
  const counter = (item, name, tag) => {
    if (!item) return null;
    const blessing = blessings.find((entry) => entry.name === name) ?? null, refill = refilled.find((entry) => entry.name === name) ?? null, what = `Main ${tag} Skill`;
    const off = (reason, extra = {}) => ({ ...item, active: false, share: 0, castsPerSecond: 0, reason, ...extra });
    if (!main) return off("no Main Skill");
    if (!main.tags.includes(tag)) return off(`${main.name} is no ${tag} Skill`);
    if (!blessing && !refill) return off(`no ${name} Blessing stacks to devour`);
    if (blessing?.spentBy) return off(`${blessing.spentBy} spends ${name} as well: how many stacks a Devour finds is not read`, { unmodeled: true });
    if (main.channelled) return off(`${main.name} is channelled: which part of a channel a buffed cast covers is not read`, { unmodeled: true });
    if (!(main.castsPerSecond > 0)) return off(`${main.name} is never cast`);
    const devoured = blessing ? stackSharesAt(blessing, DEVOUR.frames) : [...Array(Math.round(refill.held)).fill(0), 1], stacks = meanOf(devoured);
    let share = 0;
    for (let frame = 0; frame < DEVOUR.frames; frame += 1) share += buffedCastShare(devoured, item.castsPerStack, main.castsPerSecond, frame) / DEVOUR.frames;
    return { ...item, active: share > EPS, share, castsPerSecond: main.castsPerSecond, casts: stacks * item.castsPerStack, skill: main.name, ...(main.unit ? { unit: main.unit } : {}),
      reason: `${round(stacks)} ${name} stacks devoured every ${DEVOUR.seconds} s buff the next ${round(stacks * item.castsPerStack)} ${what} ${main.unit || "casts"}, ${round(share * 100)}% of ${main.name}'s ${round(main.castsPerSecond)} a second` };
  };
  return { ...lines, measured: Boolean(facts) && !facts.pending, blessings, ...(refilled.length ? { refilled } : {}), dragon: counter(lines.dragon, "Tenacity", "Attack"), dream: counter(lines.dream, "Focus", "Spell") };
}

/** What is left of a skill's casts that spend their Blessings and grant them back (`refilled`): the first cast after each Devour finds none. */
export function refilledShare(devour, skill) {
  const item = (devour?.refilled || []).find((entry) => entry.by === skill);
  return item?.castsPerSecond > 0 ? Math.max(0, 1 - 1 / (DEVOUR.seconds * item.castsPerSecond)) : 1;
}
/** The Blessings whose stacks the loop walks (one something else spends keeps its average). */
export const walkedBlessings = (devour) => (devour?.blessings || []).filter((item) => !item.spentBy);
/** The walk of a resolved Devour. */
export const walkOf = (devour) => devourWalk({ blessings: walkedBlessings(devour), dragon: devour.dragon?.active ? devour.dragon : null, dream: devour.dream?.active ? devour.dream : null });

/**
 * The Blessing model's override for each devoured Blessing (src/blessing-model.js `stackOverrides`): the cycle's average with its time shares, times what
 * another spender leaves of the max (`others`: its override; the two cycles read as independent, provisional).
 */
export function devourOverrides(devour, others = {}) {
  if (!devour) return others;
  const out = { ...others };
  for (const item of devour.blessings) {
    const other = others[item.name], left = other ? Math.min(1, Math.max(0, other.stacks) / (item.maxStacks + item.ownStacks)) : 1;
    out[item.name] = { stacks: item.ownStacks + item.mean * left, reason: `the Devour takes every ${item.name} Blessing stack each ${DEVOUR.seconds} s (${round(item.devoured)} each time): ${round(item.ownStacks + item.mean)} of ${item.maxStacks + item.ownStacks} held on average${other ? `; ${other.reason}` : ""}`,
      devour: true, ...(other ? {} : { layers: { reading: "periodic", maxStacks: item.maxStacks, mean: item.mean, peak: item.peak, low: 0, shares: item.shares, streams: [] } }) };
  }
  return out;
}

/** The share of the time some Blessing holds at least `stacks` ("a Blessing at N stacks"), over the joint levels. */
export function anyBlessingShare(devour, stacksOf, stacks) {
  const walked = walkedBlessings(devour), names = new Set(walked.map((item) => item.name));
  if (Object.entries(stacksOf || {}).some(([name, held]) => !names.has(name) && held >= stacks - EPS)) return 1;
  return walked.length ? devourWalk({ blessings: walked }).cycleMean((combo) => Object.values(combo).some((held) => held >= stacks - EPS) ? 1 : 0) : 0;
}

/**
 * Fervor under the Devour. What gives it back: "Gains Fervor when there are enemies Nearby" (record 694754: looked at every 0.1 s), the follower's grants,
 * a skill's own "Gains Fervor when this skill hits", and a plain "Have Fervor" (record 132146: node 325 in its "only when absent" mode, run again every
 * server frame, client) on the next frame. The Rating starts from 0 each time and builds on your hits; a fixed
 * Rating is never devoured, but counts only while Fervor is held.
 * @returns {{ held, waitSeconds, rating, devoured, how }} the share of the time held, the average Rating and the Rating each Devour takes
 */
export function devourFervor({ gains = [], hitsPerSecond = null, max = 100, fixed = null }) {
  if (!gains.length) return { held: 0, waitSeconds: DEVOUR.seconds, rating: 0, devoured: 0 };
  const { held, waitSeconds } = returnShare(gains), hits = Number.isFinite(hitsPerSecond) ? Math.max(0, hitsPerSecond) : Infinity;
  if (fixed !== null) return { held, waitSeconds, rating: fixed * held, devoured: 0 };
  return { held, waitSeconds, rating: ratingMean(waitSeconds, hits, max), devoured: ratingAt({ waitSeconds, hitsPerSecond: hits, max }, DEVOUR.frames) };
}
/** The Fervor Rating `frame` frames after a Devour, its Fervor back after the average wait. */
export const ratingAt = ({ waitSeconds, hitsPerSecond, max }, frame) => { const time = frame / FRAMES_PER_SECOND - waitSeconds; return time > EPS ? Math.min(max, hitsPerSecond === null || !Number.isFinite(hitsPerSecond) ? max : hitsPerSecond * time) : 0; };
const ratingMean = (waitSeconds, hitsPerSecond, max) => { let sum = 0; for (let frame = 0; frame < DEVOUR.frames; frame += 1) sum += ratingAt({ waitSeconds, hitsPerSecond, max }, frame); return sum / DEVOUR.frames; };

/**
 * Blur under the Devour: one removal every 4 s on the frame walk of its gains (src/stab-blur-cycle.js), its Rating from 100 again each time it is back.
 * `sources` as src/blur-sources.js gives them. A gain with no rate to read keeps Blur held (`unread`).
 */
export function devourBlur(sources = [], facts = null) {
  const inputs = stabBlurCycleInputs(sources, facts);
  if (inputs.unread.length) return { held: 1, ratingShare: 1, findShare: 1, unread: inputs.unread };
  const cycle = stabBlurCycle({ castsPerSecond: 1 / DEVOUR.seconds, waitSeconds: inputs.waitSeconds, rolls: inputs.rolls, perFrame: inputs.perFrame });
  return { held: cycle.heldShare, ratingShare: cycle.ratingShare, findShare: cycle.findShare, how: inputs.parts.join("; ") || "nothing gives Blur back on the dummy" };
}

/** A Barrier under the Devour, from its gains (src/barrier-sources.js barrierGainRate's active sources): Guard counts its uses from the loss on. */
export function devourBarrier(sources = []) {
  const { held, waitSeconds } = returnShare(sources.filter((source) => source.perSecond > 0).map((source) => ({ perSecond: source.perSecond, random: /^\+?(?!100%)[\d.]+% chance to gain a Barrier for every/i.test(source.text || ""), counted: Boolean(source.skillUse) })));
  return { held, waitSeconds, how: sources.map((source) => `${source.source}: ${source.reason}`).join("; ") || "nothing gives it back" };
}
/** How a buff given for `seconds` at each Barrier gained holds then, with the Barrier it needs (src/barrier-sources.js barrierGainHold's shape). */
export const devourBarrierHold = (barrier, seconds) => ({ share: Math.min(seconds, DEVOUR.seconds - barrier.waitSeconds) / DEVOUR.seconds, held: barrier.held, cycleSeconds: DEVOUR.seconds });
