// Scorch's stacks while you hold label 3001435 (src/scorch-label.js), in expectation (user decision 2026-12-22, the SS14 client's rule:
// research/scorch-salt-client-trace-2026-12-22.md sections 2 and 5; buff 131: subtype 3, cap 1, refresh rule 0, action type 1003, stack mode 2).
//
// The rule, for all of your appliers together:
//   - every stack has its own amount and its own timer; nothing renews another stack;
//   - the bar is the amount of your last application that landed; with no stack left there is no bar;
//   - an application brings n stacks (cut to the limit). They fit in the free slots: all land. They do not fit and the amount is at least the bar (a
//     tie counts): all land and just enough held stacks go, read as the oldest. They do not fit and the amount is below the bar: only the free slots
//     are filled; with none free nothing lands and no "inflicted" event is raised;
//   - whatever landed sets the bar to its amount, so a weak application that fills a free slot lowers it;
//   - the compared amount is the base roll × the "ailment damage" lines (attribute 3604) of that moment, Aim's included: no attribute 5719 line and no
//     per-skill ratio (`factor` below). What a stack deals takes the inflicting skill's other layers too (`damage`);
//   - the damage record is built again at each layer change (R1.7, as Wilt), so your other multipliers are read fresh for every held stack then.
//
// Pure: src/tick-engine.js runs it through the spec, src/ailment-model.js and src/theoretical-sources.js on a regular schedule (scorchStoreRun). Only
// used while the label is held: true Ignite, Trauma and Wilt keep their own rules. Where every application fills the limit the rule is the one-rank
// held store's (src/held-ailment-store.js), which those callers keep (tests/scorch-store.test.js holds the two equal).
//
// Method: no dice. What is held is a short list of groups (application tick, stacks), oldest first. For every list that can be held the state carries,
// by bar level, its probability and each group's expected value per stack; an attempt moves probability from list to list, so the figures are exact in
// expectation for the discretised rolls (heldStoreLevels: 48 equal-probability levels a roll range, a tie on one level of a range counts ½, an exact
// amount in full). Five stacks a success against a limit of six hold at most two groups, so the lists are few. One stack a success against a high
// limit, many times a second, makes more lists than can be kept: past `maxLists` the store goes on as PATHS equally likely courses of the fight, each
// attempt's outcomes dealt out evenly over them by a fixed shuffle (no random numbers: the same build always gives the same figure). That part is an
// approximation, within a few tenths of a percent of dice (tests/scorch-store.test.js).
import { HELD_STORE_BINS, heldStoreLevels } from "./held-ailment-store.js";

export const SCORCH_MAX_LISTS = 200;
// The courses kept past that: a prime, so every multiplier shuffles them (nextShuffle).
const PATHS = 1021;
// A list below this probability is dropped (its probability goes to "nothing held").
const TINY = 1e-13;

// n stacks a success as whole counts with their shares: 2.3 expected stacks are 2 at 70% and 3 at 30%.
function countsOf(stacks, limit) {
  const wanted = Math.max(0, Number(stacks) || 0), low = Math.floor(wanted + 1e-9), part = Math.max(0, wanted - low);
  const least = Math.min(limit, low), most = Math.min(limit, low + 1);
  return (part < 1e-9 || least === most ? [[least, 1]] : [[least, 1 - part], [most, part]]).filter(([count]) => count > 0);
}

/**
 * The amounts of a Scorch store.
 * @param {{ min: number, max: number, critChance?: number, critFactor?: number, doubleChance?: number, factor?: number, damage?: number, stacks?: number }[]} kinds
 *   one per stream (× Aim's state): the roll range, chances as fractions; `factor` the attribute 3604 part, inside the compared amount; `damage` what a
 *   held stack deals per compared amount (the skill's own other layers); `stacks` the stacks a success brings (a fraction is an expected extra stack)
 * @param {{ limit: number, bins?: number, maxLists?: number }} options
 */
export function scorchStoreLevels(kinds, { limit, bins = HELD_STORE_BINS, maxLists = SCORCH_MAX_LISTS } = {}) {
  const cap = Math.max(1, Math.floor((Number(limit) || 1) + 1e-9));
  const levels = heldStoreLevels(kinds.map(({ min, max, critChance, critFactor, doubleChance, factor }) => ({ min, max, critChance, critFactor, doubleChance, factor })), { bins });
  return { values: levels.values, tie: levels.tie, limit: cap, maxLists, kinds: levels.kinds.map((kind, index) => ({ ...kind, damage: kinds[index].damage ?? 1, counts: countsOf(kinds[index].stacks ?? 1, cap) })) };
}

/**
 * A store with nothing held; `life` a stack's ticks (its last one included). It reads as a held store where src/tick-engine.js reaps and removes:
 * `held` the probability a stack is held, `base` the expected amount held, `groups` that amount by the attacker snapshot of its last change (each with
 * `base`, `mass`, `scale` 1, `snap`); `layered` marks the stacks' own timers.
 */
export function newScorchState(levels, life) {
  return { kind: "held", chain: true, layered: true, levels, life, lists: new Map(), paths: null, nextExpiry: Infinity, spare: [], snaps: [], snapIds: new Map(), groups: [], held: 0, base: 0, stacks: 0, landedFrame: 0, freshFrame: 0, freshHeld: 0, freshBase: 0, successBase: 0, successStacks: 0, attemptSuccess: 0, by: null };
}

function snapIdOf(state, snap) {
  const key = snap ? snap.join(",") : "";
  let id = state.snapIds.get(key);
  if (id === undefined) { id = state.snaps.length; state.snaps.push(snap ?? null); state.snapIds.set(key, id); }
  return id;
}

const newRow = (state) => state.spare.pop() ?? new Float64Array(state.levels.values.length);
function release(state, list) {
  for (const row of [list.mass, ...list.rows]) { row.fill(0); state.spare.push(row); }
}
function listKey(snap, frames, counts) {
  let key = String(snap);
  for (let group = 0; group < frames.length; group += 1) key += `|${frames[group]}:${counts[group]}`;
  return key;
}
function listIn(state, lists, snap, frames, counts) {
  const key = listKey(snap, frames, counts);
  let list = lists.get(key);
  if (!list) {
    list = { snap, frames, counts, held: counts.reduce((sum, count) => sum + count, 0), mass: newRow(state), rows: frames.map(() => newRow(state)), low: state.levels.values.length, high: -1, total: 0, base: 0 };
    lists.set(key, list);
  }
  return list;
}

// A list's sums, its empty ends dropped.
function sumList(list) {
  const { mass, rows, counts } = list;
  while (list.low <= list.high && !(mass[list.low] > 0)) list.low += 1;
  while (list.high >= list.low && !(mass[list.high] > 0)) list.high -= 1;
  let total = 0, base = 0;
  for (let level = list.low; level <= list.high; level += 1) total += mass[level];
  for (let group = 0; group < rows.length; group += 1) {
    const row = rows[group];
    let sum = 0;
    for (let level = list.low; level <= list.high; level += 1) sum += row[level];
    base += sum * counts[group];
  }
  list.total = total;
  list.base = base;
}

function addInto(into, list) {
  for (let level = list.low; level <= list.high; level += 1) into.mass[level] += list.mass[level];
  for (let group = 0; group < list.rows.length; group += 1) {
    const to = into.rows[group], row = list.rows[group];
    for (let level = list.low; level <= list.high; level += 1) to[level] += row[level];
  }
  into.low = Math.min(into.low, list.low);
  into.high = Math.max(into.high, list.high);
  into.total += list.total;
  into.base += list.base;
}

// Puts lists (summed) into the state; one that is held already takes their probability.
function merge(state, lists) {
  for (const list of lists) {
    if (!(list.total > TINY)) { release(state, list); continue; }
    const key = listKey(list.snap, list.frames, list.counts), into = state.lists.get(key);
    if (into) { addInto(into, list); release(state, list); } else state.lists.set(key, list);
  }
}

// The state's sums and the held amount by snapshot.
function settleState(state) {
  if (state.paths) { settlePaths(state); return; }
  let held = 0, base = 0, stacks = 0, first = Infinity;
  const bySnap = new Map();
  for (const list of state.lists.values()) {
    held += list.total;
    base += list.base;
    stacks += list.total * list.held;
    if (list.frames[0] < first) first = list.frames[0];
    let group = bySnap.get(list.snap);
    if (!group) bySnap.set(list.snap, group = { mass: 0, base: 0, scale: 1, snap: state.snaps[list.snap] });
    group.mass += list.total;
    group.base += list.base;
  }
  state.held = held;
  state.base = base;
  state.stacks = stacks;
  state.nextExpiry = first + state.life;
  state.groups = [...bySnap.values()];
}

// ---- Past maxLists: PATHS equally likely courses ----
// Attempt number `turn` deals the PATHS evenly spaced draws (k + ½) ÷ PATHS out to the courses by the shuffle k = (a × course + b) mod PATHS, with
// a = MIX ^ turn mod PATHS, so what a course draws now says nothing about its next draws (steps of a fixed size would leave some always unlucky).
const MIX = 65;
function nextShuffle(paths) {
  paths.turn += 1;
  paths.mix = paths.mix * MIX % PATHS;
  return [paths.mix, Math.floor((paths.turn * 0.6180339887498949 % 1) * PATHS)];
}

function toPaths(state) {
  const { limit } = state.levels;
  const paths = { turn: 0, mix: 1, frames: new Int32Array(PATHS * limit), counts: new Int32Array(PATHS * limit), values: new Float64Array(PATHS * limit), groups: new Int32Array(PATHS), held: new Int32Array(PATHS), level: new Int32Array(PATHS), within: new Float64Array(PATHS), snap: new Int32Array(PATHS) };
  let path = 0, passed = 0;
  for (const list of state.lists.values()) {
    for (let level = list.low; level <= list.high; level += 1) {
      const mass = list.mass[level];
      if (!(mass > 0)) continue;
      passed += mass;
      for (; path < PATHS && (path + 0.5) / PATHS < passed; path += 1) {
        paths.groups[path] = list.frames.length;
        paths.held[path] = list.held;
        paths.level[path] = level;
        paths.within[path] = (path * 0.5698402909980532) % 1;
        paths.snap[path] = list.snap;
        for (let group = 0; group < list.frames.length; group += 1) { const at = path * limit + group; paths.frames[at] = list.frames[group]; paths.counts[at] = list.counts[group]; paths.values[at] = list.rows[group][level] / mass; }
      }
    }
    release(state, list);
  }
  state.lists.clear();
  state.paths = paths;
}

function dropPathGroups(paths, path, limit, number) {
  const start = path * limit, left = paths.groups[path] - number;
  for (let group = 0; group < number; group += 1) paths.held[path] -= paths.counts[start + group];
  for (let group = 0; group < left; group += 1) { const at = start + group; paths.frames[at] = paths.frames[at + number]; paths.counts[at] = paths.counts[at + number]; paths.values[at] = paths.values[at + number]; }
  paths.groups[path] = left;
}
const pathBase = (paths, path, limit) => { let sum = 0; for (let at = path * limit, end = at + paths.groups[path]; at < end; at += 1) sum += paths.values[at] * paths.counts[at]; return sum; };

function attemptPaths(state, kind, chance, notActiveChance, frame, id) {
  const { paths, levels } = state, { tie, values, limit } = levels, [a, b] = nextShuffle(paths);
  let landed = 0, landedBase = 0, landedStacks = 0;
  for (let path = 0; path < PATHS; path += 1) {
    const rate = paths.groups[path] ? chance : notActiveChance;
    let draw = ((a * path + b) % PATHS + 0.5) / PATHS;
    if (!(draw < rate)) continue;
    // What is left of the draw picks the stacks, then the level, then the place within the level.
    draw /= rate;
    let count = kind.counts[0][0];
    if (kind.counts.length > 1) { const part = kind.counts[0][1]; if (draw < part) draw /= part; else { draw = (draw - part) / (1 - part); count = kind.counts[1][0]; } }
    let level = kind.low;
    while (level < kind.high && draw >= kind.pmf[level]) { draw -= kind.pmf[level]; level += 1; }
    const within = Math.max(0, Math.min(1, draw / kind.pmf[level])), free = limit - paths.held[path], start = path * limit;
    if (count > free) {
      const bar = paths.level[path], reaches = level > bar || (level === bar && (tie[level] === 1 || within >= paths.within[path]));
      if (reaches) {
        let over = count - free, dropped = 0;
        while (dropped < paths.groups[path] && paths.counts[start + dropped] <= over) { over -= paths.counts[start + dropped]; dropped += 1; }
        if (dropped) dropPathGroups(paths, path, limit, dropped);
        if (over > 0) { paths.counts[start] -= over; paths.held[path] -= over; }
      } else count = free;
      if (!(count > 0)) continue;
    }
    const at = start + paths.groups[path];
    paths.frames[at] = frame;
    paths.counts[at] = count;
    paths.values[at] = values[level] * kind.damage;
    paths.groups[path] += 1;
    paths.held[path] += count;
    paths.level[path] = level;
    paths.within[path] = within;
    paths.snap[path] = id;
    landed += 1;
    landedStacks += count;
    landedBase += pathBase(paths, path, limit);
  }
  state.successBase = landedBase / PATHS;
  state.successStacks = landedStacks / PATHS;
  return landed / PATHS;
}

function settlePaths(state) {
  const { paths, levels: { limit } } = state, bySnap = new Map();
  let held = 0, stacks = 0, base = 0, first = Infinity;
  for (let path = 0; path < PATHS; path += 1) {
    if (!paths.groups[path]) continue;
    const amount = pathBase(paths, path, limit), snap = paths.snap[path];
    held += 1;
    stacks += paths.held[path];
    base += amount;
    if (paths.frames[path * limit] < first) first = paths.frames[path * limit];
    let group = bySnap.get(snap);
    if (!group) bySnap.set(snap, group = { mass: 0, base: 0, scale: 1, snap: state.snaps[snap] });
    group.mass += 1 / PATHS;
    group.base += amount / PATHS;
  }
  state.held = held / PATHS;
  state.base = base / PATHS;
  state.stacks = stacks / PATHS;
  state.nextExpiry = first + state.life;
  state.groups = [...bySnap.values()];
}
const endingOf = (paths, path, limit, frame, life) => { let ending = 0; while (ending < paths.groups[path] && frame >= paths.frames[path * limit + ending] + life) ending += 1; return ending; };

/**
 * One attempt on tick `frame`. Returns the probability that at least one of its stacks lands. state.successBase is the whole amount held after those
 * landings (what a Reap "when inflicting" settles), state.successStacks the stacks they add (the layers of trigger 1000160), both × that probability.
 * @param {object} state newScorchState
 * @param {number} kindIndex the application's kind
 * @param {number} chance the chance while a stack of yours is held
 * @param {number} notActiveChance the chance while none is
 * @param {number} frame this tick
 * @param {number[]|null} [snap] the attacker's multipliers now (the rebuilt record reads them for every held stack)
 */
export function scorchAttempt(state, kindIndex, chance, notActiveChance, frame, snap = null) {
  const { tie, values, limit, kinds } = state.levels, { pmf, survival, low, high, damage, counts } = kinds[kindIndex];
  const before = state.held, fresh = Math.max(0, 1 - before) * notActiveChance;
  state.successBase = 0;
  state.successStacks = 0;
  state.attemptSuccess = 0;
  if (!counts.length || (!(fresh > 0) && !(chance > 0 && before > 0))) return 0;
  const id = snapIdOf(state, snap), landedNow = (landed) => {
    settleState(state);
    if (state.freshFrame !== frame) { state.freshFrame = frame; state.freshHeld = 0; }
    state.freshHeld += fresh;
    state.landedFrame = frame;
    state.attemptSuccess = chance * before + fresh;
    return landed;
  };
  if (state.paths) return landedNow(attemptPaths(state, kinds[kindIndex], chance, notActiveChance, frame, id));
  const added = new Map();
  const made = (frames, stackCounts) => { const list = listIn(state, added, id, frames, stackCounts); if (low < list.low) list.low = low; if (high > list.high) list.high = high; return list; };
  let landedStacks = 0;
  for (const [count, part] of fresh > 0 ? counts : []) {
    const list = made([frame], [count]), row = list.rows[0], weight = fresh * part;
    for (let level = low; level <= high; level += 1) { const mass = weight * pmf[level]; list.mass[level] += mass; row[level] += mass * values[level] * damage; }
    landedStacks += weight * count;
  }
  // The part of a row (by bar level) that this application takes at each of its own levels: every bar ("all"), the bars it reaches ("full": below its
  // level, and the tie share of its own), or the bars it misses ("weak").
  const take = (from, list, into, weight, bars, own) => {
    let sum = 0;
    if (bars === "all") for (let level = list.low; level <= list.high; level += 1) sum += from[level];
    else if (bars === "full") for (let level = list.low; level < low && level <= list.high; level += 1) sum += from[level];
    else for (let level = Math.max(low, list.low); level <= list.high; level += 1) sum += from[level];
    let moved = 0;
    for (let level = low; level <= high; level += 1) {
      const here = bars === "all" ? 0 : from[level];
      if (bars === "weak") sum -= here;
      if (pmf[level] > 0) {
        const part = weight * pmf[level] * (bars === "all" ? sum : bars === "full" ? sum + here * tie[level] : Math.max(0, sum) + here * (1 - tie[level]));
        into[level] += part;
        if (own) own[level] += part * values[level] * damage;
        moved += part;
      }
      if (bars === "full") sum += here;
    }
    return moved;
  };
  const land = (list, dropped, frames, stackCounts, weight, bars) => {
    const into = made(frames, stackCounts), count = stackCounts[stackCounts.length - 1], rows = into.rows;
    landedStacks += count * take(list.mass, list, into.mass, weight, bars, rows[rows.length - 1]);
    for (let group = 0; group < rows.length - 1; group += 1) take(list.rows[dropped + group], list, rows[group], weight, bars, null);
  };
  for (const [key, list] of chance > 0 ? [...state.lists] : []) {
    const free = limit - list.held;
    // The share of attempts that land whatever the bar (they fit, or fill the free slots), and the share that lands only at or above it.
    let always = 0, above = 0;
    for (const [count, part] of counts) {
      const weight = chance * part;
      if (count <= free) { always += part; land(list, 0, [...list.frames, frame], [...list.counts, count], weight, "all"); continue; }
      let over = count - free, dropped = 0;
      while (dropped < list.counts.length && list.counts[dropped] <= over) { over -= list.counts[dropped]; dropped += 1; }
      const kept = list.counts.slice(dropped);
      if (over > 0) kept[0] -= over;
      land(list, dropped, [...list.frames.slice(dropped), frame], [...kept, count], weight, "full");
      if (free > 0) { always += part; land(list, 0, [...list.frames, frame], [...list.counts, free], weight, "weak"); } else above += part;
    }
    for (let level = list.low; level <= list.high; level += 1) {
      const left = 1 - chance * (always + above * survival[level]), stay = left > 1e-15 ? left : 0;
      list.mass[level] *= stay;
      for (const row of list.rows) row[level] *= stay;
    }
    sumList(list);
    if (!(list.total > TINY)) { state.lists.delete(key); release(state, list); }
  }
  let landed = 0, landedBase = 0;
  for (const list of added.values()) { sumList(list); landed += list.total; landedBase += list.base; }
  merge(state, added.values());
  state.successBase = landedBase;
  state.successStacks = landedStacks;
  if (state.lists.size > state.levels.maxLists) toPaths(state);
  return landedNow(landed);
}

/**
 * What the store deals on this tick, before its expiries (an ailment layer, SS14 client 2026-11-03, as Wilt's): stacks whose timer ends while others
 * are held go before the tick's settlement and deal nothing on it; the last ones settle `remainder`, 30 × D − (life − 1). A whole 30 × D (remainder 1)
 * keeps their full tick. A stack that landed on this tick settles from the next one. A layer ending rebuilds the record, so the rest read `snap` now.
 * @returns {{ base: number, held: number, groups: { base: number, mass: number, scale: number, snap: number[]|null }[] }}
 */
export function scorchSettlement(state, frame, remainder = 1, snap = null) {
  if (frame < state.nextExpiry && state.landedFrame !== frame) return { base: state.base, held: state.held, groups: state.groups };
  let base = 0, held = 0;
  const groups = [], now = { base: 0, mass: 0, scale: 1, snap };
  if (state.paths) {
    const { paths, levels: { limit } } = state, bySnap = new Map();
    for (let path = 0; path < PATHS; path += 1) {
      const number = paths.groups[path], ending = endingOf(paths, path, limit, frame, state.life), last = ending === number;
      let amount = 0, settling = false;
      for (let group = 0; group < number; group += 1) {
        const at = path * limit + group;
        if (paths.frames[at] === frame) continue;
        settling = settling || group >= ending || last;
        amount += paths.values[at] * paths.counts[at] * (group >= ending || remainder >= 1 ? 1 : last ? remainder : 0);
      }
      if (!settling) continue;
      const mass = (last ? remainder : 1) / PATHS;
      base += amount / PATHS;
      held += mass;
      let into = ending && !last ? now : bySnap.get(paths.snap[path]);
      if (!into) bySnap.set(paths.snap[path], into = { base: 0, mass: 0, scale: 1, snap: state.snaps[paths.snap[path]] });
      into.base += amount / PATHS;
      into.mass += mass;
    }
    groups.push(...bySnap.values());
    if (now.base > 0) groups.push(now);
    return { base, held, groups };
  }
  for (const list of state.lists.values()) {
    const { frames, counts, rows } = list;
    let ending = 0;
    while (ending < frames.length && frame >= frames[ending] + state.life) ending += 1;
    const last = ending === frames.length;
    let amount = 0, settling = false;
    for (let group = 0; group < frames.length; group += 1) {
      if (frames[group] === frame) continue;
      const share = group >= ending || remainder >= 1 ? 1 : last ? remainder : 0;
      settling = settling || group >= ending || last;
      if (!(share > 0)) continue;
      let sum = 0;
      for (let level = list.low; level <= list.high; level += 1) sum += rows[group][level];
      amount += sum * counts[group] * share;
    }
    if (!settling) continue;
    const mass = list.total * (last ? remainder : 1);
    base += amount;
    held += mass;
    if (ending && !last) { now.base += amount; now.mass += mass; } else groups.push({ base: amount, mass, scale: 1, snap: state.snaps[list.snap] });
  }
  if (now.base > 0) groups.push(now);
  return { base, held, groups };
}

/** The stacks whose timer ends on this tick go (`snap`: the attacker's multipliers now, which the rebuilt record reads). Returns the probability that nothing is left. */
export function scorchExpire(state, frame, snap = null) {
  if (frame < state.nextExpiry) return 0;
  let ended = 0;
  if (state.paths) {
    const { paths, levels: { limit } } = state, id = snapIdOf(state, snap);
    for (let path = 0; path < PATHS; path += 1) {
      const ending = endingOf(paths, path, limit, frame, state.life);
      if (!ending) continue;
      if (ending === paths.groups[path]) ended += 1 / PATHS;
      dropPathGroups(paths, path, limit, ending);
      paths.snap[path] = id;
    }
    settleState(state);
    return ended;
  }
  const changed = [];
  for (const [key, list] of [...state.lists]) {
    let ending = 0;
    while (ending < list.frames.length && frame >= list.frames[ending] + state.life) ending += 1;
    if (!ending) continue;
    state.lists.delete(key);
    if (ending === list.frames.length) { ended += list.total; release(state, list); continue; }
    for (const row of list.rows.splice(0, ending)) { row.fill(0); state.spare.push(row); }
    list.frames = list.frames.slice(ending);
    list.counts = list.counts.slice(ending);
    list.held = list.counts.reduce((sum, count) => sum + count, 0);
    list.snap = snapIdOf(state, snap);
    sumList(list);
    changed.push(list);
  }
  merge(state, changed);
  settleState(state);
  return ended;
}

/** Every held stack removed in `share` of the cases (Approaching Nightfall's node 345). Returns the probability removed. */
export function scorchRemove(state, share) {
  const keep = Math.max(0, 1 - share), removed = state.held * (1 - keep);
  if (state.paths) {
    const { paths, levels: { limit } } = state, [a, b] = nextShuffle(paths);
    for (let path = 0; path < PATHS; path += 1) if (((a * path + b) % PATHS + 0.5) / PATHS >= keep) dropPathGroups(paths, path, limit, paths.groups[path]);
  }
  for (const [key, list] of [...state.lists]) {
    if (!(keep > 0)) { state.lists.delete(key); release(state, list); continue; }
    for (const row of [list.mass, ...list.rows]) for (let level = list.low; level <= list.high; level += 1) row[level] *= keep;
    list.total *= keep;
    list.base *= keep;
  }
  state.freshHeld *= keep;
  settleState(state);
  return removed;
}

/** The held amount × what `left` (expiry tick, application tick) says each stack still has. */
export function scorchRemaining(state, left) {
  let sum = 0;
  if (state.paths) {
    const { paths, levels: { limit } } = state;
    for (let path = 0; path < PATHS; path += 1) for (let at = path * limit, end = at + paths.groups[path]; at < end; at += 1) sum += paths.values[at] * paths.counts[at] * left(paths.frames[at] + state.life, paths.frames[at]) / PATHS;
  }
  for (const list of state.lists.values()) for (let group = 0; group < list.frames.length; group += 1) {
    const row = list.rows[group];
    let amount = 0;
    for (let level = list.low; level <= list.high; level += 1) amount += row[level];
    sum += amount * list.counts[group] * left(list.frames[group] + state.life, list.frames[group]);
  }
  return sum;
}

// The runs of the last few inputs. The planner's passes ask for the same one again (the same rolls, rates and limit at another build-wide scale), so
// a run is keyed and computed on its amounts over the largest one: the answer never depends on what was asked before.
const runs = new Map();
const MAX_RUNS = 64;

/**
 * The store on a regular schedule, whole 1/30 s ticks from a clean dummy: src/held-ailment-store.js heldStoreRun's schedule, spans and fields, for the
 * steady figure (its average over the rule, gaps included) and the 5 s / 20 s windows. Each stream attempts at first + (k − 1) ÷ rate.
 * @param {object[]} kinds scorchStoreLevels' kinds
 * @param {object} options
 * @param {number} options.limit
 * @param {{ kind: number, rate: number, chance: number, notActiveChance?: number, firstSeconds?: number }[]} options.streams chances as fractions
 * @param {number} [options.durationSeconds] a stack's duration; `lifeTicks` gives it in whole ticks instead
 * @returns {{ steadyBase, steadyHeld, steadyStacks, windows, heldBase, heldWindows, landedPerSecond, stacksPerSecond, steadyFromSeconds, seconds }}
 *   heldStoreRun's fields; `steadyStacks` the stacks held on average, `stacksPerSecond` the stacks that land a second
 */
export function scorchStoreRun(kinds, { limit, streams, durationSeconds, lifeTicks = null, windows = [5, 20], fps = 30, bins = HELD_STORE_BINS, maxLists = SCORCH_MAX_LISTS }) {
  const top = Math.max(0, ...kinds.map((kind) => (Number(kind.max) || 0) * (kind.factor ?? 1))), value = Math.max(0, ...kinds.map((kind) => kind.damage ?? 1));
  if (!(top > 0) || !(value > 0)) return scaleRun(runScorch([], { limit, streams: [], durationSeconds, lifeTicks, windows, fps, bins, maxLists }), 0);
  const unit = kinds.map((kind) => ({ ...kind, min: (Number(kind.min) || 0) / top, max: (Number(kind.max) || 0) / top, damage: (kind.damage ?? 1) / value }));
  const key = JSON.stringify([unit, limit, streams, durationSeconds, lifeTicks, windows, fps, bins, maxLists]);
  let run = runs.get(key);
  if (run) runs.delete(key); else run = runScorch(unit, { limit, streams, durationSeconds, lifeTicks, windows, fps, bins, maxLists });
  runs.set(key, run);
  if (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value);
  return scaleRun(run, top * value);
}
function scaleRun(run, scale) {
  const all = (windows) => Object.fromEntries(Object.entries(windows).map(([seconds, base]) => [seconds, base * scale]));
  return { ...run, steadyBase: run.steadyBase * scale, heldBase: run.heldBase * scale, windows: all(run.windows), heldWindows: all(run.heldWindows) };
}

function runScorch(kinds, { limit, streams, durationSeconds, lifeTicks, windows, fps, bins, maxLists }) {
  const live = streams.filter((stream) => stream.rate > 0 && ((stream.chance ?? 0) > 0 || (stream.notActiveChance ?? stream.chance ?? 0) > 0));
  const none = Object.fromEntries(windows.map((seconds) => [seconds, 0]));
  const duration = lifeTicks ? lifeTicks / fps : durationSeconds;
  if (!live.length || !(duration > 0)) return { steadyBase: 0, steadyHeld: 0, steadyStacks: 0, windows: none, heldBase: 0, heldWindows: none, landedPerSecond: 0, stacksPerSecond: 0, steadyFromSeconds: 0, seconds: 0 };
  const slowest = Math.max(...live.map((stream) => 1 / stream.rate));
  const steadyFromSeconds = Math.max(20, 4 * duration + slowest), seconds = steadyFromSeconds + Math.max(30, 6 * duration, 4 * slowest);
  const frames = Math.round(seconds * fps), steadyFrom = Math.round(steadyFromSeconds * fps);
  const atOrAfter = (time) => { let frame = Math.ceil(time * fps - 1e-9); while (frame / fps < time - 1e-12) frame += 1; return Math.max(1, frame); };
  const life = lifeTicks ?? Math.max(1, atOrAfter(duration));
  const exact = duration * fps, remainder = Math.abs(exact - Math.round(exact)) < 1e-9 ? 1 : Math.max(0, Math.min(1, exact - (life - 1)));
  const state = newScorchState(scorchStoreLevels(kinds, { limit, bins, maxLists }), life);
  const next = live.map((stream) => ({ stream, count: 0, frame: atOrAfter(stream.firstSeconds ?? 1 / stream.rate) }));
  const sums = new Float64Array(frames + 1), heldSums = new Float64Array(frames + 1), baseSums = new Float64Array(frames + 1), stackSums = new Float64Array(frames + 1);
  let landed = 0, stacks = 0, attempts = 0;
  for (let frame = 1; frame <= frames; frame += 1) {
    const tick = scorchSettlement(state, frame, remainder);
    sums[frame] = sums[frame - 1] + tick.base;
    heldSums[frame] = heldSums[frame - 1] + tick.held;
    baseSums[frame] = baseSums[frame - 1] + state.base;
    stackSums[frame] = stackSums[frame - 1] + state.stacks;
    scorchExpire(state, frame);
    for (const item of next) while (item.frame === frame) {
      const { stream } = item, success = scorchAttempt(state, stream.kind, stream.chance ?? 0, stream.notActiveChance ?? stream.chance ?? 0, frame);
      if (frame > steadyFrom) { landed += success; stacks += state.successStacks; attempts += 1; }
      item.count += 1;
      item.frame = atOrAfter((stream.firstSeconds ?? 1 / stream.rate) + item.count / stream.rate);
    }
  }
  const span = frames - steadyFrom, mean = (series) => (series[frames] - series[steadyFrom]) / span, rate = attempts > 0 ? live.reduce((sum, stream) => sum + stream.rate, 0) / attempts : 0;
  const windowsOf = (series) => Object.fromEntries(windows.map((window) => { const end = Math.min(frames, Math.round(window * fps)); return [window, end > 0 ? series[end] / end : 0]; }));
  return { steadyBase: mean(sums), steadyHeld: mean(heldSums), steadyStacks: mean(stackSums), windows: windowsOf(sums), heldBase: mean(baseSums), heldWindows: windowsOf(baseSums), landedPerSecond: landed * rate, stacksPerSecond: stacks * rate, steadyFromSeconds, seconds };
}
