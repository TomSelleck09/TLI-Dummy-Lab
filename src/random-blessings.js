// A gain of one random Blessing on a use of yours (Dual Kismet: Unholy Grail "When casting an Elixir Skill, gains 4 stacks of a random Blessing",
// game record 11275053: trigger 1000069 on the Elixir tag, node 301 adds P1 stacks of Tenacity 340, Agility 320 or Focus 380, one of them with equal
// odds: Probability bAverage). F5 of research/build-30t-serpent-beam-audit-2-2026-12-22.md (user-approved 2026-12-22).
//
// Skill-built buffs start at 0 (user rule 2026-12-17), so in the 5 s / 20 s windows and the 60 s recount the three Blessings build from the first cast:
// each cast picks one of the three, a pick renews every stack of its Blessing (refresh rule 1, src/blessing-layers.js), and a Blessing not picked for
// its whole duration is gone. The tick loop had read three even streams, each at a third of the casts, all three firing on its first frame.
//
// Exact in expectation, no dice in the result: the probability of every state (which casts picked each Blessing last, and how many stacks it holds)
// is carried from cast to cast. One cast gives one Blessing only, so the three are not independent, and their lines multiply: a reader takes the
// mean of its whole factor over the joint levels (`mean`), never a product of three means. On a damage over time the factor is the attacker's, fixed
// at each application (src/tick-ailments.js), and a Reap whose recovery reads the stacks as well takes the mean of speed × value.
//
// Read on the loop only for a Blessing whose every gain is such a pick (`randomBlessingNames`). One with a gain that needs no skill use stays full
// from engagement, one another use builds too keeps its own stream, one a skill of yours spends (True Flame, God's Boon, a consumption core) its cycle.
// The sustained figure keeps the closed form's even streams (src/blessing-model.js).

/** The three Blessings a random pick chooses from, in the record's order. */
export const RANDOM_BLESSINGS = Object.freeze(["Tenacity", "Agility", "Focus"]);

/** The frames of even cast streams on the loop: each { perSecond } casts first on frame 1 (skills start ready), then at its rate. Ascending. */
export function castFramesOf(casts, frames, ticksPerSecond = 30) {
  const list = [];
  for (const { perSecond } of casts) {
    if (!(perSecond > 0)) continue;
    for (let index = 0; ; index += 1) {
      const frame = 1 + Math.round(index * ticksPerSecond / perSecond + 1e-9);
      if (frame > frames) break;
      list.push(frame);
    }
  }
  return list.sort((left, right) => left - right);
}

/**
 * The joint levels of the Blessings a random pick builds, from 0, frame by frame.
 * @param {{ casts: { perSecond: number }[], stacks: number, types: { name: string, maxStacks: number, durationFrames: number }[], outcomes?: number,
 *   frames: number, ticksPerSecond?: number, draw?: (cast: number) => number }} p
 *   `stacks` per pick; `types` the Blessings read here, each picked with chance 1 ÷ `outcomes` (default 3: a pick of a Blessing not in `types` changes
 *   nothing here); `draw` one run of dice instead of the probabilities, for the tests: the index into `types` each cast picks (another number: none)
 * @returns {{ combos: Object<string, number>[], sharesAt: (frame: number) => Float64Array, mean: (value: (stacks: Object<string, number>) => number) => (frame: number) => number }}
 */
export function randomBlessingWalk({ casts, stacks, types, outcomes = RANDOM_BLESSINGS.length, frames, ticksPerSecond = 30, draw = null }) {
  const castFrames = castFramesOf(casts, frames, ticksPerSecond), chance = 1 / outcomes;
  // A Blessing's level: 0, or min(max, picks in a row × stacks).
  const picks = types.map((type) => Math.max(1, Math.ceil(type.maxStacks / stacks)));
  const width = picks.map((count) => count + 1), size = width.reduce((product, count) => product * count, 1);
  const combos = Array.from({ length: size }, (_, index) => {
    const held = {};
    let rest = index;
    types.forEach((type, at) => { held[type.name] = Math.min(type.maxStacks, (rest % width[at]) * stacks); rest = Math.floor(rest / width[at]); });
    return held;
  });
  // A state: for each Blessing how many casts ago it was picked last and its picks in a row, one whole number (0: not held), and its probability.
  const count = types.length, codeOf = (at, age, inRow) => 1 + age * picks[at] + inRow - 1;
  const longest = types.map((type) => { let most = 0; for (let from = 0, to = 0; to < castFrames.length; to += 1) { while (castFrames[from] + type.durationFrames <= castFrames[to]) from += 1; most = Math.max(most, to - from); } return most; });
  const spans = types.map((_, at) => 1 + (longest[at] + 1) * picks[at]), total = spans.reduce((product, span) => product * span, 1);
  const slots = new Int32Array(total).fill(-1);
  let states = { codes: new Int32Array(count), mass: Float64Array.of(1), length: 1 };
  const segments = [{ from: 0, shares: Float64Array.from({ length: size }, (_, index) => index ? 0 : 1) }];
  // The levels after `cast` casts, on `from`: a pick a whole duration old is gone.
  const record = (cast, from) => {
    const shares = new Float64Array(size), { codes, mass, length } = states;
    for (let state = 0; state < length; state += 1) {
      let index = 0, step = 1;
      for (let at = 0; at < count; at += 1) {
        const code = codes[state * count + at] - 1;
        if (code >= 0 && castFrames[cast - 1 - Math.floor(code / picks[at])] + types[at].durationFrames > from) index += step * (code % picks[at] + 1);
        step *= width[at];
      }
      shares[index] += mass[state];
    }
    const last = segments[segments.length - 1];
    if (last.from === from) last.shares = shares; else segments.push({ from, shares });
  };
  const other = 1 - count * chance;
  const pick = (cast, frame) => {
    const { codes, mass, length } = states, codesNext = new Int32Array(length * (count + 1) * count), massNext = new Float64Array(length * (count + 1)), used = [], held = new Int32Array(count);
    const drawn = draw ? draw(cast) : null;
    let made = 0;
    for (let state = 0; state < length; state += 1) {
      for (let at = 0; at < count; at += 1) {
        const code = codes[state * count + at] - 1, age = Math.floor(code / picks[at]) + 1;
        held[at] = code >= 0 && castFrames[cast - age] + types[at].durationFrames > frame ? codeOf(at, age, code % picks[at] + 1) : 0;
      }
      for (let picked = 0; picked <= count; picked += 1) {
        const share = mass[state] * (draw ? Number(picked === (drawn >= 0 && drawn < count ? drawn : count)) : picked < count ? chance : other);
        if (!(share > 1e-15)) continue;
        const was = held[picked];
        if (picked < count) held[picked] = codeOf(picked, 0, Math.min(picks[picked], (was ? (was - 1) % picks[picked] + 1 : 0) + 1));
        let index = 0;
        for (let at = count - 1; at >= 0; at -= 1) index = index * spans[at] + held[at];
        if (slots[index] < 0) { slots[index] = made; used.push(index); for (let at = 0; at < count; at += 1) codesNext[made * count + at] = held[at]; made += 1; }
        massNext[slots[index]] += share;
        if (picked < count) held[picked] = was;
      }
    }
    for (const index of used) slots[index] = -1;
    states = { codes: codesNext, mass: massNext, length: made };
  };
  // The frames something can change on: a cast, or a pick running out.
  const changes = [...new Set([...castFrames, ...castFrames.flatMap((frame) => types.map((type) => frame + type.durationFrames))])].filter((frame) => frame <= frames).sort((left, right) => left - right);
  let cast = 0;
  for (const frame of changes) {
    while (cast < castFrames.length && castFrames[cast] === frame) { pick(cast, frame); cast += 1; }
    record(cast, frame);
  }
  const segmentAt = (frame) => { let low = 0, high = segments.length - 1; while (low < high) { const mid = (low + high + 1) >> 1; if (segments[mid].from <= frame) low = mid; else high = mid - 1; } return low; };
  return {
    combos, castFrames, sharesAt: (frame) => segments[segmentAt(frame)].shares,
    mean: (value) => {
      const values = combos.map(value), means = segments.map((segment) => segment.shares.reduce((sum, share, index) => sum + share * values[index], 0));
      return (frame) => means[segmentAt(frame)];
    }
  };
}
