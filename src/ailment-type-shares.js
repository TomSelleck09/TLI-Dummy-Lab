// How long each damaging ailment is on the dummy, for the lines that count its ailment types ("for every type of Ailment the enemy has", Ailment
// Termination; 2026-12-27, F7 of research/build-howling-gale-audit-2026-12-27.md). A type counts while a stack of it is up: a low chance or a short
// duration leaves gaps. The measuring pass gives your own (Ignite and Trauma: the held store's share of the time; Wilt, whose stacks each keep their own
// time: the chance that one landed in the last duration), the follower its uses, and the holders are read as independent, as the unit buff set reads
// them. The loop reads the stacks themselves (src/tick-layers.js ailmentTypeLayer). Of yours only the counts take it: a line that needs your ailment on the
// dummy keeps its own reading. The follower's is one share for both (2026-12-28; followerMarkerShares, on the dummy's unit buff set).
import { normalizePercentageText } from "./percentage-text.js";

export const AILMENT_BASE_SECONDS = Object.freeze({ Ignite: 4, Trauma: 4, Wilt: 1.5 });
// (Frostbite's field 2006804 and buff 112: 4 s; a Freeze is as long as its Frostbite.)
const FOLLOWER_AILMENT_SECONDS = Object.freeze({ ...AILMENT_BASE_SECONDS, Frostbite: 4 });
const COUNT_LINE = /for (?:every|each) type of (?:Elemental |Damaging )?Ailment|per (?:type of )?Ailment on enem/i;
const FOLLOWER_LINE = /^The Follower inflicts (Trauma|Wilt|Ignite|Frostbite) on the dummy$/i;
const FOLLOWER_SKILL = /^Follower: (.+?) [IVX]+\b/;

/** Whether anything on the build counts ailment types. */
export const countsAilmentTypes = (lines = [], setups = []) => lines.some((line) => COUNT_LINE.test(String(line?.text ?? "")))
  || setups.some((setup) => setup.enabled !== false && (setup.supportEffects?.clauses || []).some((clause) => COUNT_LINE.test(String(clause.text ?? ""))));

// "6 strikes (every 0.2 s": the strikes of one use, as the loop spreads them (src/tick-layers.js).
const STRIKES = /(\d+) (?:strikes|Torrents) \(every ([\d.]+) s/;

// The chance one cast inflicts it, where it is not sure: Double Thrusts' two thrusts at 30% each.
const CAST_CHANCE = Object.freeze({ "Tartarus: Double Thrusts": 1 - 0.7 ** 2 });

/**
 * A follower skill's own ailment: from its first strike to its duration after the last one, over the time between two uses. Below a sure infliction
 * (`chance` a cast), the chance that one of the casts still in reach did it.
 */
export function followerAilmentShare(source, seconds, chance = 1) {
  if (!(source?.usesPerSecond > 0)) return 1;
  const strikes = String(source.text ?? "").match(STRIKES), area = source.area?.strikes;
  const span = area ? (area.count - 1) * area.everySeconds : source.area ? source.area.seconds : strikes ? (Number(strikes[1]) - 1) * Number(strikes[2]) : 0;
  const casts = (span + seconds) * source.usesPerSecond, whole = Math.floor(casts + 1e-9);
  return chance >= 1 ? Math.min(1, casts) : 1 - (1 - chance) ** whole * (1 - Math.max(0, casts - whole) * chance);
}

const markerOf = (line) => normalizePercentageText(String(line?.text ?? "")).trim().match(FOLLOWER_LINE)?.[1] ?? null;
const markerShare = (line, name, followerSources) => {
  const skill = String(line.source || "").match(FOLLOWER_SKILL)?.[1], source = followerSources.find((item) => item.skill === skill);
  // (`ailmentShare`: the marker's own reading, Flame Core's random crowd control; `ailmentSeconds`: a follower's own, shorter ailment.)
  if (Number.isFinite(line.ailmentShare)) return line.ailmentShare;
  return source ? followerAilmentShare(source, line.ailmentSeconds ?? FOLLOWER_AILMENT_SECONDS[name], CAST_CHANCE[skill]) : 1;
};
export const followerMarkerKey = (line, name) => `${line?.source ?? ""}|${name}`;
/** Whether the follower puts Ignite, Trauma, Wilt or Frostbite on the dummy. */
export const followerInflictsAilment = (lines = []) => lines.some((line) => markerOf(line));
/**
 * The share of the time each follower skill keeps its Ignite, Trauma, Wilt or Frostbite on the dummy, by its marker line ({ "<source>|Ignite": 0.93 }): the
 * measuring pass's reading for src/enemy-ailments.js. (Numbed is a stack count of its own, src/numbed-stacks.js.)
 */
export function followerMarkerShares({ lines = [], followerSources = [] } = {}) {
  return Object.fromEntries(lines.flatMap((line) => { const name = markerOf(line); return name ? [[followerMarkerKey(line, name), Math.round(markerShare(line, name, followerSources) * 1e6) / 1e6]] : []; }));
}

/**
 * { Ignite, Trauma, Wilt: share } of the types not up all the time.
 * @param {object} p
 * @param {Record<string, number>} p.own            your own share by type (absent: none of yours)
 * @param {object[]} p.lines                        the build's modifier lines (the follower's markers)
 * @param {object[]} p.followerSources              the follower's damage sources ({ skill, usesPerSecond, area })
 */
export function ailmentTypeShares({ own = {}, lines = [], followerSources = [] } = {}) {
  const missing = Object.fromEntries(Object.entries(own).map(([name, share]) => [name, 1 - Math.max(0, Math.min(1, share))]));
  for (const line of lines) {
    const name = markerOf(line);
    // (Frostbite's share is the dummy's buff list's own: src/enemy-ailments.js.)
    if (name && name !== "Frostbite") missing[name] = (missing[name] ?? 1) * (1 - markerShare(line, name, followerSources));
  }
  return Object.fromEntries(Object.entries(missing).filter(([, gap]) => gap > 1e-9).map(([name, gap]) => [name, Math.round((1 - gap) * 1e6) / 1e6]));
}
