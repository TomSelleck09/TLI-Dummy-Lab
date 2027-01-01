// Rehan – Anger with Hero's Resourcefulness: Burst Blast and Spell Burst on the server's 1/30 s frames, one charge for the whole character
// (research/rehan-burst-chain-2026-12-31.md §6; SS14 client, static). Used only where Burst Blast can activate Spell Burst; src/burst-walk.js stays the walk
// of every other Burst.
//
// The rules:
// - The Spell Burst Charge is one resource of the unit. Every cast, yours or a triggered one, goes through one routine (0x141df2c00) that asks one gate
//   (0x142081b20): a full charge, and for a triggered cast label 3001606, which Hero's Resourcefulness puts on Burst alone. Whichever cast finds it full
//   first takes it: the charge goes to 0 and Max Spell Burst automatic casts are queued.
// - An automatic cast carries the tag 6010090, which the gate's list of excluded tags (config_c 611) holds: it never activates. It is a cast and a hit like
//   any other, so Burst's row takes its hit. It keeps the activating cast's "triggered" flag: after your press it is a use of yours (it rolls the charge
//   gains and gives Rage), after a Burst Blast it is not.
// - In one frame: the queue casts what is due and the charge fills by one frame (stage 15), your casts start and are released (16), hits land and
//   trigger Burst (26). The queue's clock (0x141f3f2e0) stands still until the activating cast itself is released, reads 0 on the frame after that and
//   casts the k-th at 0.15 s × k (field 2006270), on the first whole frame. A Burst cast on frame F is released on F + 1.
// - A cast of yours asks for the charge as it starts and hits only after its opening: a quarter of its use time on every spell that can activate Spell
//   Burst (`SPELL_OPENING_SHARE`). A Burst that finds the charge full in between has it.
// - The charge keeps filling outside Berserk, up to full, and your own casts take it there.
//
// A use and its hits are two things: only a use asks for the charge, rolls the gains, gives Rage and starts a Berserk. Where its hits come over time (an area's
// ticks: src/use-landings.js), each lands on its own frame and only triggers Burst; a channel that hits on a timer of its own has the two apart too. The later
// hits of an automatic cast are not in the states (a 6 s area would part them without end): each frame has the chance that one lands, over all states, so they
// are exact where the charge follows one path, and read apart from the gate's state where the gains split it.
//
// Your uses are the even streams of src/burst-walk.js. A Berserk starts on a use of yours, an automatic cast of yours included (that use fills the Rage),
// so its own hit is in it.
// The gains on a use ("50% chance to gain 2 stacks") and the crits (Furious Roar) are read in expectation: every state the charge, the gates and the queue
// can be in is carried with its probability. The states are numbered as they are met and each one's next states kept, so a frame costs a few lookups.
import { TICKS_PER_SECOND } from "./tick-frames.js";
import { PHASE_STEPS } from "./demolisher-charge-walk.js";
import { landingFrames, landsOn } from "./burst-walk.js";
import { SPELL_BURST_EXTRA_CAST_SPACING_SECONDS } from "./once-per-frame.js";

/** The opening's share of a spell's use time: 0.2 of 0.8 s in the action record of every cast spell that can activate Spell Burst (SkillEditor Splits). */
export const SPELL_OPENING_SHARE = 0.25;
const EPS = 1e-9;
// Frames walked (all phases together): one path of events, or `STEPS` states followed where the charge gains or the crits split it.
const FRAMES = 24000, STEPS = 60000, MIN_FRAMES = 2400, BURN_IN = 240, PRUNE = 1e-8;
const PHASES = 8, SPLIT_PHASES = 4, MIN_CYCLES = 2;
// A use every 5 minutes or rarer is none, and a fill longer than 100 s reads as 100 s: the charge is long full by then.
const MIN_USES_PER_SECOND = 1 / 300, MAX_OUTSIDE_FRAMES = 3000;
const round = (value, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;
const frameOf = (value) => Math.ceil(value - 1e-6);
const cache = new Map();
const NONE = Object.freeze([0, 1]);

/** The frames the queue's clock takes to its k-th automatic cast (k = 1 … count): 5, 9, 14, 18 … */
export const automaticCastFrames = (count) => Array.from({ length: count }, (_, index) => frameOf(SPELL_BURST_EXTRA_CAST_SPACING_SECONDS * TICKS_PER_SECOND * (index + 1)));

/**
 * @param {object} p
 * @param {number} p.gate the frames Burst's row stays shut after a success; `roarGate`: Furious Roar's, null without it
 * @param {boolean} [p.base] Burst's own row is in the build; `onHit`: it takes every hit, not only the Attacks'
 * @param {object[]} p.streams your uses: { usesPerSecond, hit, attack, crit, share, own (a use of yours: it rolls the gains and can start Berserk), automatic
 *   (Spell Burst casts one of its activations queues, 0 where it cannot activate), opening (the share of its interval from its start, when it asks for the
 *   charge, to its release), atFull (no rate: a trigger that casts it whenever the charge is full), landings (when a use's hits come, where not all with it),
 *   hitsPerSecond (a channel's hits on their own timer, while you channel it) }
 * @param {{ seconds: number, max: number, automatic: number, lines?: { chance, stacks, gateSeconds }[] }} p.charge the regular full charge time, Max Spell
 *   Burst, the automatic casts of a Burst Blast, and the gains on your uses (src/spell-burst-refill.js)
 * @param {{ berserkSeconds: number, outsideSeconds: number }} [p.cycle] a Berserk and the time until the next; without one Berserk never ends
 * @returns {{ main: number, roar: number, activations: number, perTrigger: number, streams: { activationsPerUse: number, activationsPerSecond: number, outsidePerSecond: number }[] }}
 *   main / roar: the two rows' Bursts a second of Berserk; activations: Burst Blast's, a second of Berserk; per stream its own, averaged over all the time,
 *   and a second outside Berserk alone (0 where Berserk never ends)
 */
export function burstBlastWalk({ gate, roarGate = null, base = true, onHit = true, streams = [], charge, cycle = null }) {
  const list = streams.map((stream) => ({
    every: stream.atFull ? null : stream.usesPerSecond > MIN_USES_PER_SECOND ? TICKS_PER_SECOND / round(stream.usesPerSecond, 6) : null,
    share: !stream.atFull && stream.share > EPS && stream.share < 1 - EPS ? round(stream.share, 6) : 1,
    hits: Boolean(stream.hit) && (onHit || Boolean(stream.attack)), crit: stream.attack && stream.hit ? round(Math.min(1, Math.max(0, Number(stream.crit) || 0))) : 0,
    ...(stream.hit && stream.landings ? { lands: landingFrames(stream.landings).map(([frame, share, crit]) => [frame, share, stream.attack ? crit : 0]) } : {}), ...(stream.hitsPerSecond > EPS ? { hitEvery: TICKS_PER_SECOND / round(stream.hitsPerSecond, 6) } : {}),
    own: Boolean(stream.own), automatic: Math.max(0, Math.floor(Number(stream.automatic) || 0)), opening: stream.automatic > 0 ? Math.min(0.99, Math.max(0, Number(stream.opening) || 0)) : 0, atFull: Boolean(stream.atFull)
  }));
  const cyclic = cycle && Number.isFinite(cycle.berserkSeconds) && Number.isFinite(cycle.outsideSeconds) && cycle.outsideSeconds > EPS ? { berserk: round(cycle.berserkSeconds * TICKS_PER_SECOND, 2), outside: Math.min(MAX_OUTSIDE_FRAMES, round(cycle.outsideSeconds * TICKS_PER_SECOND, 2)) } : null;
  const build = { gate, roarGate: roarGate || null, base, charge: { frames: round(charge.seconds * TICKS_PER_SECOND), max: charge.max, automatic: Math.max(0, Math.floor(charge.automatic)), lines: (charge.lines || []).map((line) => ({ chance: line.chance, stacks: line.stacks, gate: Math.max(1, Math.round(line.gateSeconds * TICKS_PER_SECOND)) })) }, cycle: cyclic };
  // Your hands do one thing at a time: the pressed skills take turns beside whatever runs by itself, each at its own pace in its turn (src/burst-walk.js).
  const active = list.map((stream, index) => ({ ...stream, index })).filter((stream) => stream.atFull || stream.every);
  const pressed = active.filter((stream) => stream.share < 1), free = active.filter((stream) => stream.share === 1);
  const shares = pressed.reduce((sum, stream) => sum + stream.share, 0), scale = Math.max(1, shares);
  const parts = pressed.map((stream) => [stream.share / scale, [...free, { ...stream, every: round(stream.every * stream.share / scale, 6), ...(stream.hitEvery ? { hitEvery: round(stream.hitEvery * stream.share / scale, 6) } : {}) }]]);
  if (!pressed.length || shares < 1 - EPS) parts.push([pressed.length ? 1 - shares : 1, free]);
  const total = { main: 0, roar: 0, activations: 0 }, own = streams.map(() => ({ activations: 0, uses: 0, outside: 0 }));
  for (const [share, present] of parts) {
    const rates = walked({ ...build, streams: present.map(({ index, share: _share, ...stream }) => stream) });
    total.main += share * rates.main; total.roar += share * rates.roar; total.activations += share * rates.activations;
    present.forEach((stream, place) => { own[stream.index].activations += share * rates.streams[place].activations; own[stream.index].uses += share * rates.streams[place].uses; own[stream.index].outside += share * rates.streams[place].outside; });
  }
  return { ...total, perTrigger: total.main + total.roar > EPS ? total.activations / (total.main + total.roar) : 0,
    streams: own.map(({ activations, uses, outside }) => ({ activationsPerUse: uses > EPS ? activations / uses : 0, activationsPerSecond: activations, outsidePerSecond: outside })) };
}

function walked(build) {
  const key = JSON.stringify(build);
  let result = cache.get(key);
  if (!result) {
    result = walk(build);
    if (cache.size > 300) cache.clear();
    cache.set(key, result);
  }
  return result;
}

function walk({ gate, roarGate, base, charge, cycle, streams }) {
  const roarShut = roarGate || 1, { lines } = charge, fillFrames = Math.max(1, frameOf(charge.frames)), stackCap = Math.ceil(charge.max - EPS);
  // What an activation queues, in frames from the activating cast's release (from the frame before it for a Burst): the automatic casts' hits, and for your
  // own casts the uses they are. A cast the queue makes is released on its frame and hits on the next; the clock reads 0 on the frame after the release.
  const kindOf = (waits, uses = []) => ({ hits: new Set(waits.map((wait) => wait + 2)), uses: new Set(uses.map((wait) => wait + 1)), last: waits.length ? waits.at(-1) + 2 : 0 });
  const kinds = [kindOf(automaticCastFrames(charge.automatic).map((wait) => wait + 1))];
  const consumers = streams.map((stream) => {
    if (!(stream.automatic > 0)) return 0;
    // (A trigger that waits for the full charge: its own cast hits a frame after it is released.)
    const waits = automaticCastFrames(stream.automatic), kind = stream.atFull ? kindOf([-1, ...waits]) : kindOf(waits, stream.own ? waits : []);
    if (!stream.hits || stream.lands && !(stream.lands[0][0] === 0 && stream.lands[0][1] === 1)) kind.hits = new Set();
    // (The later hits, in frames from the release its queue counts from.)
    if (stream.hits && stream.lands) kind.later = (stream.atFull ? [-1, ...waits] : waits).flatMap((wait) => stream.lands.filter(([frame, share]) => frame > 0 || share < 1).map(([frame, share]) => [wait + 2 + frame, share]));
    kinds.push(kind);
    return kinds.length - 1;
  });
  const whenFull = streams.findIndex((stream, index) => stream.atFull && consumers[index]);
  const isFull = (age, gained) => age >= fillFrames || age / charge.frames + gained / charge.max >= 1 - EPS;

  // A state, at the end of a frame: the frames since each row's last success (at most its gate), the Bursts that land on the next frame and on the one
  // after, the charge (frames filled, stacks gained; full: `fillFrames`, 0), the gains' own waits, your casts in their opening
  // that took the charge (a bit per stream), and the activations whose casts are still to come.
  const nodes = [], ids = new Map();
  const nodeOf = (main, roar, next, after, age, gained, waits, taken, queue) => {
    const full = isFull(age, gained), filled = full ? fillFrames : age, stacks = full ? 0 : Math.min(stackCap, gained);
    const key = `${main},${roar},${next},${after},${filled},${stacks},${waits.join(".")},${taken}|${queue.map(([kind, since]) => `${kind}:${since}`).join(",")}`;
    let id = ids.get(key);
    if (id === undefined) { id = nodes.length; ids.set(key, id); nodes.push({ main, roar, next, after, age: filled, gained: stacks, waits, taken, queue, steps: [] }); }
    return id;
  };
  // What a frame brings: each stream's casts started, released and landing on it, and whether Berserk holds.
  const patterns = new Map();
  const patternOf = (code, { starts, releases, landings }, berserk, [more, miss] = NONE, late = 0) => {
    let pattern = patterns.get(code);
    if (!pattern) {
      let hits = more, noCrit = miss, rolls = 0;
      streams.forEach((stream, index) => { if (stream.hits) hits += landings[index]; noCrit *= (1 - stream.crit) ** landings[index]; if (stream.own) rolls += releases[index]; });
      pattern = { id: patterns.size, starts: [...starts], releases: [...releases], hits, noCrit, rolls, berserk, late };
      patterns.set(code, pattern);
    }
    return pattern;
  };
  const stepOf = (node, pattern) => {
    let { age, gained, taken } = node, activations = null;
    const queue = node.queue.map(([kind, since]) => [kind, since + 1]);
    const take = (index) => { age = 0; gained = 0; activations ||= new Float64Array(streams.length); activations[index] += 1; };
    let queued = null;
    const enqueue = (index) => { queue.push([consumers[index], 0]); if (kinds[consumers[index]].later) { queued ||= new Float64Array(streams.length); queued[index] += 1; } };
    // A trigger that waits for the full charge sees it at the frame's start; then the charge fills, and your casts that start now ask for it in turn.
    if (whenFull >= 0 && isFull(age, gained)) { take(whenFull); enqueue(whenFull); }
    age = Math.min(fillFrames, age + 1);
    streams.forEach((stream, index) => {
      if (!consumers[index] || stream.atFull) return;
      if (pattern.starts[index] > 0 && isFull(age, gained)) { take(index); taken |= 1 << index; }
      if (pattern.releases[index] > 0 && taken & 1 << index) { taken &= ~(1 << index); enqueue(index); }
    });
    let landed = node.next + pattern.hits, rolls = pattern.rolls;
    for (const [kind, since] of queue) { if (kinds[kind].hits.has(since)) landed += 1; if (kinds[kind].uses.has(since)) rolls += 1; }
    const waiting = queue.filter(([kind, since]) => since < kinds[kind].last);
    const main = Math.min(gate, node.main + 1), roar = Math.min(roarShut, node.roar + 1);
    const fire = pattern.berserk && base && main >= gate ? landed > 0 ? 1 : pattern.late : 0;
    const crit = pattern.berserk && roarGate && roar >= roarShut ? 1 - pattern.noCrit : 0;
    // Every outcome of the frame's rolls: each gain line at most once a frame, the crit for Furious Roar.
    let outcomes = [{ chance: 1, gained, waits: [] }];
    lines.forEach((line, index) => {
      const open = node.waits[index] === 0, success = open && rolls > 0 ? 1 - (1 - line.chance) ** rolls : 0, still = open ? 0 : node.waits[index] - 1;
      outcomes = outcomes.flatMap((item) => [...(success > 0 ? [{ chance: item.chance * success, gained: item.gained + line.stacks, waits: [...item.waits, line.gate - 1] }] : []), ...(success < 1 ? [{ chance: item.chance * (1 - success), gained: item.gained, waits: [...item.waits, still] }] : [])]);
    });
    const step = { to: [], chance: [], activations, queued, main: fire, roar: crit, bursts: 0 };
    const ways = (chance) => chance > 0 ? chance < 1 ? [[1, chance], [0, 1 - chance]] : [[1, 1]] : [[0, 1]];
    for (const item of outcomes) for (const [fires, hit] of ways(fire)) for (const [roars, chance] of ways(crit)) {
      const casts = fires + roars, bursts = casts > 0 && charge.automatic > 0 && isFull(age, item.gained), p = item.chance * hit * chance;
      step.to.push(nodeOf(fires ? 0 : main, roars ? 0 : roar, node.after, casts, bursts ? 0 : age, bursts ? 0 : item.gained, item.waits, taken, bursts ? [...waiting, [0, 0]] : waiting));
      step.chance.push(p);
      if (bursts) step.bursts += p;
    }
    return step;
  };

  const rated = streams.map((stream, index) => ({ stream, index })).filter(({ stream }) => stream.every), split = lines.length > 0 || Boolean(roarGate);
  const phases = split ? SPLIT_PHASES : PHASES, rageful = rated.some(({ stream }) => stream.own), slowest = rated.reduce((slow, item) => (item.stream.every > (slow?.stream.every ?? 0) ? item : slow), null)?.index ?? null, coded = rated.length <= 5;
  // (Areas: counted from where their first uses have run out.)
  const burnIn = Math.max(BURN_IN, 2 * Math.max(0, ...rated.filter(({ stream }) => stream.lands).map(({ stream }) => stream.every + stream.lands.at(-1)[0])));
  const spread = streams.some((stream) => stream.lands || stream.hitEvery);
  const sums = { main: 0, roar: 0, activations: 0, berserk: 0, frames: 0, taken: new Float64Array(streams.length), takenOutside: new Float64Array(streams.length), uses: new Float64Array(streams.length) };
  const ownAutomatic = kinds.some((kind) => kind.uses.size > 0);
  const count = (step, p, berserk) => {
    sums.main += p * step.main; sums.roar += p * step.roar; sums.activations += p * step.bursts; sums.frames += p; if (berserk) sums.berserk += p;
    if (step.activations) for (let stream = 0; stream < streams.length; stream += 1) { const taken = p * step.activations[stream]; sums.taken[stream] += taken; if (!berserk) sums.takenOutside[stream] += taken; }
  };
  for (let phase = 0; phase < phases; phase += 1) {
    const next = rated.map(({ stream, index }, place) => { const offset = place === 0 ? 0 : (0.5 + (phase + 1) * PHASE_STEPS[(place - 1) % PHASE_STEPS.length]) % 1; return { every: stream.every, opening: stream.opening, own: stream.own, lands: stream.hits ? stream.lands : null, crit: stream.crit, hitEvery: stream.hitEvery, hit: 0, hitAt: stream.hits && stream.hitEvery ? frameOf((offset + stream.opening) * stream.every) + 1 : Infinity, index, offset, started: 0, released: 0, start: frameOf(offset * stream.every), release: frameOf((offset + stream.opening) * stream.every) }; });
    const counts = { starts: new Int32Array(streams.length), releases: new Int32Array(streams.length), landings: new Int32Array(streams.length) };
    let current = [nodeOf(gate, roarShut, 0, 0, Math.round(fillFrames * (1 - phase / phases)), 0, lines.map(() => 0), 0, [])], chances = [1], frame = 0, steps = 0, walkedFrames = 0, cycles = 0, counting = false;
    // The Berserks on their own clock: each starts on the first use of yours at or after its time, so the long-run share is the cycle's.
    let due = cycle ? 0 : -Infinity, ends = cycle ? -Infinity : Infinity;
    const places = new Map();
    // The hits that come after their use's own frame: [hits, the chance that none is a Critical Strike] by frame; and the chance that a later hit of an
    // automatic cast lands on it.
    const pending = new Map(), later = new Map();
    const bring = (at, crit) => { const [hits, miss] = pending.get(at) || NONE; pending.set(at, [hits + 1, miss * (1 - crit)]); };
    const queued = new Float64Array(streams.length);
    const queue = (step, p) => { if (step.queued) for (let index = 0; index < queued.length; index += 1) queued[index] += p * step.queued[index]; };
    const queueLater = () => queued.forEach((count, index) => {
      if (!(count > EPS)) return;
      for (const [after, share] of kinds[consumers[index]].later) later.set(frame + after, 1 - (1 - (later.get(frame + after) || 0)) * (1 - Math.min(1, count * share)));
      queued[index] = 0;
    });
    // Whether an automatic cast of yours, a use too, is due on this frame (in half the cases or more where the rolls part them).
    const automaticUse = () => ownAutomatic && current.reduce((sum, id, index) => sum + (nodes[id].queue.some(([kind, since]) => kinds[kind].uses.has(since + 1)) ? chances[index] : 0), 0) >= 0.5;
    // (Between your casts a frame brings nothing: `busy` while the last one brought something, `nextAt` the next that does.)
    let busy = true, nextAt = 0;
    for (;; frame += 1) {
      let code = 0, used = false;
      const brought = busy || frame >= nextAt;
      if (brought) { busy = false; nextAt = Infinity; }
      if (brought) for (const stream of next) {
        let starts = 0, releases = 0;
        while (stream.start <= frame) { starts += 1; stream.started += 1; stream.start = frameOf((stream.offset + stream.started) * stream.every); }
        while (stream.release <= frame) { releases += 1; stream.released += 1; stream.release = frameOf((stream.offset + stream.opening + stream.released) * stream.every); }
        // (A hit lands a frame after its cast is released: the use's own, or each of its landings from there.)
        const landings = stream.lands || stream.hitEvery ? 0 : counts.releases[stream.index];
        if (stream.lands && releases > 0) for (let use = stream.released - releases; use < stream.released; use += 1) for (const [after, share, crit] of stream.lands) if (landsOn(use, share)) bring(frame + 1 + after, crit);
        counts.starts[stream.index] = starts; counts.releases[stream.index] = releases; counts.landings[stream.index] = landings;
        const brings = (starts * 8 + releases) * 8 + landings;
        code = coded ? code * 512 + brings : code || brings ? `${code},${brings}` : 0;
        if (releases > 0 && stream.own) used = true;
        if (brings) busy = true;
        nextAt = Math.min(nextAt, stream.start, stream.release);
      }
      if (cycle && frame >= ends && frame >= due && (used || !rageful || automaticUse())) {
        // Measured from one Berserk's start to a later one's.
        if (!counting && frame >= burnIn && cycles > 0) counting = true;
        else if (counting) { cycles += 1; if (cycles > MIN_CYCLES && (split ? steps >= STEPS / phases && walkedFrames >= MIN_FRAMES / phases : walkedFrames >= FRAMES / phases)) break; }
        if (!counting) cycles = 1;
        ends = frame + cycle.berserk; due += cycle.berserk + cycle.outside;
      }
      // Without one from a use of the slowest stream to a later one, so that a slow skill's uses are counted whole.
      if (!cycle && (slowest === null || counts.releases[slowest] > 0)) {
        if (!counting && frame >= burnIn) counting = true;
        else if (counting && (split ? steps >= STEPS / phases && walkedFrames >= MIN_FRAMES / phases : walkedFrames >= FRAMES / phases)) break;
      }
      const berserk = frame < ends, code2 = coded ? code * 2 + (berserk ? 1 : 0) : `${code}${berserk}`;
      let pattern;
      if (!spread) pattern = patternOf(code2, counts, berserk);
      else {
        // (The chance in steps of 2%, so that frames alike share their states' next ones.)
        for (const stream of next) while (stream.hitAt <= frame) { bring(frame, stream.crit); stream.hit += 1; stream.hitAt = frameOf((stream.offset + stream.opening) * stream.every + stream.hit * stream.hitEvery) + 1; }
        const more = pending.get(frame) || NONE, late = Math.round((later.get(frame) || 0) * 50) / 50;
        pending.delete(frame); later.delete(frame);
        pattern = more === NONE && !late ? patternOf(code2, counts, berserk) : patternOf(`${code2}|${more[0]}|${more[1]}|${late}`, counts, berserk, more, late);
      }
      if (current.length === 1) {
        const node = nodes[current[0]], step = (node.steps[pattern.id] ||= stepOf(node, pattern));
        if (counting) count(step, 1, berserk);
        queue(step, 1);
        current = step.to; chances = step.chance;
      } else {
        const after = [], afterChances = [];
        let sum = 0;
        places.clear();
        for (let index = 0; index < current.length; index += 1) {
          const node = nodes[current[index]], p = chances[index], step = (node.steps[pattern.id] ||= stepOf(node, pattern));
          if (counting) count(step, p, berserk);
          queue(step, p);
          for (let way = 0; way < step.to.length; way += 1) {
            const chance = p * step.chance[way], to = step.to[way];
            if (chance < PRUNE) continue;
            sum += chance;
            const place = places.get(to);
            if (place === undefined) { places.set(to, after.length); after.push(to); afterChances.push(chance); } else afterChances[place] += chance;
          }
        }
        // (The states too unlikely to follow give their share to the others.)
        if (Math.abs(sum - 1) > 1e-12) for (let index = 0; index < afterChances.length; index += 1) afterChances[index] /= sum;
        current = after; chances = afterChances;
      }
      if (spread) queueLater();
      if (counting) { walkedFrames += 1; if (brought) for (const stream of next) sums.uses[stream.index] += counts.releases[stream.index]; }
      steps += current.length;
    }
  }
  const perBerserk = sums.berserk > 0 ? TICKS_PER_SECOND / sums.berserk : 0, perFrame = TICKS_PER_SECOND / sums.frames, perOutside = sums.frames - sums.berserk > 0.5 ? TICKS_PER_SECOND / (sums.frames - sums.berserk) : 0;
  return { main: sums.main * perBerserk, roar: sums.roar * perBerserk, activations: sums.activations * perBerserk,
    streams: streams.map((_, index) => ({ activations: sums.taken[index] * perFrame, uses: sums.uses[index] * perFrame, outside: sums.takenOutside[index] * perOutside })) };
}
