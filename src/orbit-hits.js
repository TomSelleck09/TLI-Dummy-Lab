// Blades that circle you, on one dummy (Ring of Blades): how often each blade hits it. Pure: no planner state.
// research/ring-of-blades-projectile-speed-2026-12-29.md has the evidence.
//
// The rule (Split 994918 and the SS14 client, read statically; proven where not marked):
// - Every blade circles you at 180 degrees a second × your Projectile Speed for that skill, (1 + Σ increased) × Π(1 + additional): the Split's angular
//   velocity (struct 581435) carries calculator 634254 on attribute 6005, read again every frame. No limit. Cast Speed does not touch it.
// - The circle's radius is 2.75 m + 1.5 m × √Skill Area; a blade reaches 1.5 m × 111% × √Skill Area, and the dummy is 0.4 m wide on top (inferred).
// - A blade that touches the dummy hits it, and may hit it again after the hit rule's 0.25 s: the 8th server frame. Each blade keeps its own time for each
//   enemy, and the blades do not lower each other's damage. Contact is tested along the way a blade flies within a frame (that the test starts at the
//   blade's place one frame earlier is inferred).
// So a blade hits once or more for every pass, and a faster ring passes more often but stays on the dummy for fewer frames. With no Skill Area bonus every
// pass hits twice up to about +21% Projectile Speed and once from about +38%, so between about +28% and +100% the ring hits less often than with none.
import { LANDING_RULES, areaStates } from "./thunderbolt-overload-landings.js";
import { KEYWORD_RADII_METERS } from "./dummy-target.js";
import { normalizePercentageText } from "./percentage-text.js";

const FRAMES_PER_SECOND = 30, EPS = 1e-9, DEGREES = 180 / Math.PI;
const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** The rings by skill: the Split, the turn, the circle's radius (a fixed part and one that grows with √Skill Area), a blade's own radius, and the time before it may hit again. */
export const ORBITS = Object.freeze({
  "Ring of Blades": Object.freeze({ split: 994918, degreesPerSecond: 180, fixedMeters: 2.75, growingMeters: 1.5, hitMeters: 1.665, hitTimeLimitSeconds: 0.25 })
});

/** The circle's radius and the reach of a blade against the dummy (its own radius + the dummy's) at a Skill Area factor. */
export function orbitSize(orbit, areaFactor = 1, dummyRadiusMeters = LANDING_RULES.dummyRadiusMeters) {
  const scale = Math.sqrt(Math.max(0, areaFactor));
  return { radius: orbit.fixedMeters + orbit.growingMeters * scale, reach: orbit.hitMeters * scale + dummyRadiusMeters };
}

/** The part of the circle, in degrees, where a blade touches a dummy `distanceMeters` from you. */
export function contactArc(orbit, areaFactor, distanceMeters) {
  const { radius, reach } = orbitSize(orbit, areaFactor);
  if (!(radius > 0) || !(distanceMeters > 0)) return reach >= radius ? 360 : 0;
  const cosine = (radius ** 2 + distanceMeters ** 2 - reach ** 2) / (2 * radius * distanceMeters);
  return cosine >= 1 ? 0 : cosine <= -1 ? 360 : 2 * Math.acos(cosine) * DEGREES;
}

/** Where the dummy is touched longest: the distance with the widest contact arc, kept within Proximity (4 m), where "close to the dummy" stands. */
export function bestOrbitDistance(orbit, areaFactor = 1) {
  const { radius, reach } = orbitSize(orbit, areaFactor);
  return Math.min(KEYWORD_RADII_METERS.proximity, Math.sqrt(Math.max(0, radius ** 2 - reach ** 2)));
}

// Hits a second of one blade by walking whole frames, over every place in a frame its circle can start (for a ring so fast that one pass follows another
// before the blade may hit again, where the passes are not independent).
const PHASES = 48, WARM_FRAMES = 240, FRAMES = 2400;
function walkedHits(stepDegrees, arcDegrees, waitFrames) {
  let hits = 0;
  for (let phase = 0; phase < PHASES; phase += 1) {
    // Golden-ratio steps: evenly spread starts would all fall on one place in a frame at a round speed.
    let angle = (phase * 0.6180339887498949) % 1 * 360, ready = 0;
    for (let frame = 0; frame < WARM_FRAMES + FRAMES; frame += 1) {
      // The arc starts at 0: the frame's way [angle, angle + step] meets it when it starts inside it or reaches the next turn's start.
      if (frame >= ready && (angle <= arcDegrees || angle + stepDegrees >= 360)) { ready = frame + waitFrames; if (frame >= WARM_FRAMES) hits += 1; }
      angle = (angle + stepDegrees) % 360;
    }
  }
  return hits / PHASES / FRAMES * FRAMES_PER_SECOND;
}

const cache = new Map();
/**
 * One blade's hits on the dummy: { hitsPerSecond, passesPerSecond, hitsPerPass, arcDegrees }.
 * The frames a pass touches are arc ÷ step + 1 on average (one or the other whole number either side), and it hits on the first and on every 8th after it,
 * so the average over where the pass falls in a frame is exact: Σ clamp(arc ÷ step + 1 − 8m).
 */
export function orbitBladeHits(orbit, { speedFactor = 1, areaFactor = 1, distanceMeters } = {}) {
  const step = orbit.degreesPerSecond * Math.max(0, speedFactor) / FRAMES_PER_SECOND, arc = contactArc(orbit, areaFactor, distanceMeters ?? bestOrbitDistance(orbit, areaFactor));
  const wait = Math.ceil(orbit.hitTimeLimitSeconds * FRAMES_PER_SECOND - EPS), passesPerSecond = step * FRAMES_PER_SECOND / 360;
  if (!(arc > 0) || !(step > 0)) return { hitsPerSecond: 0, passesPerSecond, hitsPerPass: 0, arcDegrees: arc };
  if (arc >= 360) return { hitsPerSecond: FRAMES_PER_SECOND / wait, passesPerSecond, hitsPerPass: FRAMES_PER_SECOND / wait / passesPerSecond, arcDegrees: arc };
  if ((360 - arc) / step >= wait) {
    let hitsPerPass = 0;
    for (let index = 0; arc / step + 1 - wait * index > 0; index += 1) hitsPerPass += clamp01(arc / step + 1 - wait * index);
    return { hitsPerSecond: passesPerSecond * hitsPerPass, passesPerSecond, hitsPerPass, arcDegrees: arc };
  }
  const key = `${step.toFixed(4)}|${arc.toFixed(3)}|${wait}`;
  if (!cache.has(key)) { if (cache.size > 500) cache.clear(); cache.set(key, walkedHits(step, arc, wait)); }
  const hitsPerSecond = cache.get(key);
  return { hitsPerSecond, passesPerSecond, hitsPerPass: hitsPerSecond / passesPerSecond, arcDegrees: arc };
}

/** The Projectile Speed factor of a ring at a channel stack count (Razor Edge adds an additional share for each stack). */
export const orbitSpeedFactor = (speed, stacks = 0) => Math.max(0, 1 + (speed?.increasedPercent || 0) / 100) * (speed?.additional || []).reduce((factor, line) => factor * Math.max(0, 1 + line.value * (line.perStack ? stacks : 1) / 100), 1);

/**
 * A ring's hits a second for each blade over the Skill Area the skill holds (src/support-conditional-batch4.js landingSkillArea), each part-time piece on
 * and off at its share. `standingMeters`: null close to the dummy (the best distance), else the metres you stand away.
 */
export function orbitHits({ orbit, speed = null, area = null, stacks = 0, standingMeters = null }) {
  const speedFactor = orbitSpeedFactor(speed, stacks), distances = areaStates(area || {}).map((state) => {
    const distanceMeters = Math.max(bestOrbitDistance(orbit, state.areaFactor), standingMeters ?? 0);
    return { ...state, distanceMeters, ...orbitBladeHits(orbit, { speedFactor, areaFactor: state.areaFactor, distanceMeters }) };
  });
  const mean = (key) => distances.reduce((sum, state) => sum + state.share * state[key], 0);
  return { speedFactor, hitsPerSecond: mean("hitsPerSecond"), passesPerSecond: mean("passesPerSecond"), hitsPerPass: mean("hitsPerPass"), distanceMeters: mean("distanceMeters") };
}

// ---- The Projectile Speed a skill's ring reads ----------------------------------------------------------------------------------------------
const tidy = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
const PLAIN = /^([+-]?\d+(?:\.\d+)?)% (additional )?Projectile Speed$/i;
const OWN = /^([+-]?\d+(?:\.\d+)?)% (additional )?Projectile Speed (?:for the supported skill|(for every channeled stack of the supported skill))$/i;
/** A support clause's Projectile Speed for the skill it supports: { value, additional, perStack }, or null. */
export function ownProjectileSpeed(text) {
  const match = tidy(text).match(OWN);
  return match ? { value: Number(match[1]), additional: Boolean(match[2]), perStack: Boolean(match[3]) } : null;
}
/**
 * The skill's Projectile Speed: the build's writes on attribute 6005 its query takes (`writes`, from the attribute pool: the lines with their tags, the
 * held Auras, Elixirs and other buffs, the conversions), or, without a pool, the plain lines and Aura buffs; its own supports; a hero's (Youga).
 */
export function skillProjectileSpeed({ writes = null, modifierTexts = [], auraEntries = [], clauses = [], heroLines = [] } = {}) {
  const lines = [];
  const add = (source, text, value, additional = false, perStack = false) => { if (value) lines.push({ source, text, value, ...(additional ? { additional } : {}), ...(perStack ? { perStack } : {}) }); };
  if (writes) for (const write of writes) add(write.source?.lineSource ?? write.source?.name ?? "the build", write.source?.line ?? write.entry?.text ?? `${write.value >= 0 ? "+" : ""}${Math.round(write.value * 100) / 100}% Projectile Speed`, write.value, write.mod === 4);
  else {
    for (const line of modifierTexts) { const match = tidy(line?.text).match(PLAIN); if (match) add(line.source, line.text, Number(match[1]) * (line.multiplier ?? 1), Boolean(match[2])); }
    for (const entry of auraEntries) add(`Aura: ${entry.name}`, "Projectile Speed", Number(entry.effectiveEffects?.projectileSpeedPercent) || 0);
  }
  for (const clause of clauses) { const own = ownProjectileSpeed(clause.text); if (own) add(clause.source || `Support: ${clause.support}`, clause.text, own.value, own.additional, own.perStack); }
  for (const line of heroLines) add(line.source, line.text, Number(line.value) || 0);
  return { increasedPercent: lines.filter((line) => !line.additional).reduce((sum, line) => sum + line.value, 0), additional: lines.filter((line) => line.additional), lines };
}

// ---- Badges --------------------------------------------------------------------------------------------------------------------------------
/** A modeled ring whose blades reach the dummy and deal damage (not a skill that is never cast). */
export const ringLands = (hit) => Boolean(hit?.orbit && hit.modeled && hit.combat?.dps > 0);
const without = (speed, line) => ({ increasedPercent: speed.increasedPercent - (line.additional ? 0 : line.value), additional: speed.additional.filter((item) => item !== line) });
const moves = (ring, change) => Math.abs(orbitHits({ ...ring.input, ...change }).hitsPerSecond - orbitHits(ring.input).hitsPerSecond) > EPS;
/** Whether taking a line out of a ring's Projectile Speed changes its hits: true / false, null for a line the ring does not read. */
export function orbitSpeedMoves(ring, text, source = null) {
  const wanted = tidy(text), line = ring.input.speed.lines.find((item) => tidy(item.text) === wanted && (source == null || item.source === source));
  return line ? moves(ring, { speed: without(ring.input.speed, line) }) : null;
}
const SKILL_LINE = / for the (?:supported )?skill(?: when using an? \w+)?$/i;
const AREA_LINE = /^([+-]?[\d.]+)% (additional )?Skill Area(?: for the (?:supported )?skill(?: when using an? \w+)?)?$/i;
/** The same for a "+X% (additional) Skill Area" line as it stands in the ring's Skill Area. */
export function orbitAreaMoves(ring, text) {
  const match = tidy(text).match(AREA_LINE), value = Number(match?.[1]), { area } = ring.input;
  if (!match || !(1 + value / 100 > 0)) return null;
  return moves(ring, { area: match[2] ? { ...area, additionalFactor: area.additionalFactor / (1 + value / 100) } : { ...area, increasedPercent: area.increasedPercent - value } });
}
/**
 * The badges of the supports' own Projectile Speed and Skill Area clauses on such a skill, once its hit is known, and of the follower's Projectile Speed for
 * you (Swift Shadow Raid), which reads as a stat with no damage reader until then.
 */
export function settleOrbitBadges(hits = [], setups = [], follower = null) {
  for (const hit of hits) {
    if (!ringLands(hit)) continue;
    const reads = `${Math.round(hit.orbit.hitsPerSecond * 100) / 100} hits a second for each blade on the dummy`;
    for (const line of follower?.lines || []) {
      if (line.status !== "No DPS effect" || !line.skill || !/ Projectile Speed for this unit and allies /i.test(line.text)) continue;
      const read = hit.orbit.input.speed.lines.find((item) => String(item.source).startsWith("Follower:") && String(item.source).includes(line.skill));
      if (read && orbitSpeedMoves(hit.orbit, read.text, read.source)) Object.assign(line, { status: "In calc", reason: `${String(line.reason || "").split("; ").slice(-1)[0]}; sets how fast the blades of ${hit.name} circle: ${reads}` });
    }
    for (const clause of setups.find((setup) => setup.setupKey === hit.setupKey)?.supportEffects?.clauses || []) {
      if (clause.status === "Inactive") continue;
      if (ownProjectileSpeed(clause.text)) {
        const moved = orbitSpeedMoves(hit.orbit, clause.text);
        Object.assign(clause, moved ? { status: "In calc", damage: true, consumers: ["skill-hit"], reason: `sets how fast the blades circle: ${reads}` } : { status: "No DPS effect", damage: false, consumers: [], reason: `the blades circle faster or slower with it, but the dummy takes the same ${reads}` });
      } else if (SKILL_LINE.test(clause.text) && (!/ when using /i.test(clause.text) || hit.orbit.input.area.otherLines?.some((line) => line.text === clause.text)) && orbitAreaMoves(hit.orbit, clause.text)) {
        Object.assign(clause, { status: "In calc", damage: true, consumers: ["skill-hit"], reason: `widens the blades and their circle: ${reads}` });
      }
    }
  }
}
