// How often you inflict crowd control on the dummy (F2 of research/build-howling-gale-audit-2026-12-27.md), for "X% chance to gain Blur when inflicting crowd
// control effects" (record 192205584: trigger 1000150, a buff with tag 5100101 applied by you, gate 188 at X%, node 301 adds buff 220).
//
// Every application of yours counts, a renewal too: one caster's new Paralysis, Weaken, Slow or Blind takes the place of the held one
// (src/crowd-control-recipes.js CROWD_CONTROL_STACK_RULES, client, proven), and so does a Frostbite. Freeze and Taunt are refused while they are held, so they
// give nothing. Your Minions' and the follower's crowd control is theirs. That a Frostbite renewed many times a second raises the event each time is the
// weakest link (Cage's stacks rest on the same event): open question stab-in-the-back-channel.
//
// Read: the rows of your lines and supports that apply one of the buffs, each at its trigger's events a second and its chance; Weaken per N channelled stacks;
// Discord of the Second Will, one type per interval; Frostbite, one application per hit that carries it. A holder with no event of yours to count (Nearby
// enemies, Witch Antelope's turns, blocking, a fissure) is left out, a lower bound. Pure but for the record tables.
import { allSkillEffectsSs13 } from "./data/skills/all-skill-effects-ss13.generated.js";
import { supportText } from "./support-text.js";
import { crowdControlLocalChance, recipeCrowdControl, refusesEqualReapplication } from "./crowd-control-recipes.js";
import { normalizePercentageText } from "./percentage-text.js";

const FRAMES = 30;
const CURSED_TARGET = "trigger target tag 4000560";
const CHANNEL_WEAKEN = /^For every (\d+) channeled stacks, inflicts Weaken on enemies within [\d.]+ ?m$/i;
const DISCORD = /^When dealing damage, inflicts a random crowd control effect \(except Freeze and Knockback\).*Interval: ([\d.]+) ?s$/i;
const FROSTBITE_LINE = /^Inflicts Frostbites? (?:on hit|when dealing (?:Hit )?(\w+) Damage)$/i;
const FROSTBITE_CHANCE = /^\+([\d.]+)% chance to inflict Frostbite$/i;
const FROSTBITE_ALWAYS = /^(?:Upon inflicting damage, inflicts Frostbite|Inflicts Paralysis, Blind, Weaken, Slow, Taunt, and Frostbite on hit)$/i;
const FROSTBITE_SKILL = /Inflicts Frostbite when (?:the supported|this) skill deals (?:Hit (\w+) )?Damage/i;
const FIRE_FROSTBITE = /^(?:Your Fire Damage can also inflict Frostbite|The Fire Resistance of Frostbitten enemies is fixed at )/i;

const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();
// Events a second at `chance`, at most one success a frame on one target (bTriggerOnceWithSameSourceEntity).
const perFrameAtMost = (events, chance) => events > FRAMES ? { perSecond: FRAMES, chance: 1 - (1 - chance) ** (events / FRAMES) } : { perSecond: events, chance };

/**
 * @param {object} p
 * @param {object[]} p.lines                the build's modifier lines
 * @param {object[]} p.setups               the enabled setups on the board
 * @param {(line) => boolean} p.held        whether the combat pass holds the line's crowd control (its place, its Blessing, its Curse)
 * @param {boolean} p.cursed                the dummy is Cursed
 * @param {boolean} p.frostbite             you keep Frostbite on the dummy
 * @param {object[]} p.supportHolders       support clauses that apply crowd control ({ setupKey, skill, support, reading })
 * @param {object[]} p.chanceParalysis      Grudge's Paralysis ({ setupKey, skill, support, chancePercent, minion, fissure })
 * @param {object[]} p.hits                 your modeled hits ({ setupKey, name, types, hitsPerSecond, triggeredUsesPerSecond })
 * @param {{ total: number, bySetup: object }} p.dotTicks  your damage over time's events a second
 * @param {number} p.channelStepsPerSecond  the channelled Main Skill's steps
 * @param {object[]} p.skillCasts           the board's skills ({ tagIds, perSecond })
 * @param {number} p.regainsPerSecond
 * @returns {{ type: string, source: string, perSecond: number, chance: number }[]}
 */
export function crowdControlInflictions({ lines = [], setups = [], held = () => true, cursed = false, frostbite = false, supportHolders = [], chanceParalysis = [], hits = [], dotTicks = { total: 0, bySetup: {} },
  channelStepsPerSecond = 0, skillCasts = [], regainsPerSecond = 0 } = {}) {
  const out = [];
  const add = (type, source, events, chance = 1) => { const item = perFrameAtMost(Number(events) || 0, Math.max(0, Math.min(1, chance))); if (item.perSecond > 0 && item.chance > 0) out.push({ type, source, ...item }); };
  const hitsOf = (setupKey) => hits.filter((hit) => !setupKey || hit.setupKey === setupKey).reduce((sum, hit) => sum + hit.hitsPerSecond, 0);
  const ticksOf = (setupKey) => setupKey ? dotTicks.bySetup?.[setupKey] || 0 : dotTicks.total || 0;
  const eventsOf = (row, setupKey) => {
    const base = row.event === "hit" ? hitsOf(setupKey) : row.event === "damage" ? hitsOf(setupKey) + ticksOf(setupKey)
      : row.event === "triggered" ? hits.filter((hit) => !setupKey || hit.setupKey === setupKey).reduce((sum, hit) => sum + (hit.triggeredUsesPerSecond || 0), 0)
        : row.event === "cast" ? skillCasts.filter((skill) => row.triggerTags.length && row.triggerTags.every((tag) => (skill.tagIds || []).includes(tag))).reduce((sum, skill) => sum + (Number(skill.perSecond) || 0), 0)
          : row.event === "regain" ? regainsPerSecond : 0;
    return row.cooldownSeconds > 0 ? Math.min(base, 1 / row.cooldownSeconds) : base;
  };
  const addRows = (reading, source, setupKey = null) => {
    for (const row of reading?.rows || []) {
      if (row.runner === "minion" || row.unknown.some((item) => !(item === CURSED_TARGET && cursed))) continue;
      const chance = crowdControlLocalChance(row) ?? 0;
      for (const item of row.types) if (!refusesEqualReapplication(item.buff)) add(item.type, source, eventsOf(row, setupKey), chance / 100);
    }
  };
  const own = lines.filter((line) => line && line.origin !== "derived" && !line.lineEffect).map((line) => ({ line, text: clean(line.text) }));
  for (const { line, text } of own) {
    const weaken = text.match(CHANNEL_WEAKEN), discord = text.match(DISCORD);
    if (!weaken && !discord && !recipeCrowdControl(line)) continue;
    if (!held(line)) continue;
    // (Discord: one type a turn; its Taunt, one turn in six, is refused only while held, 4 s of every 6 s, so it lands too.)
    if (weaken) add("Weaken", line.source, channelStepsPerSecond / Number(weaken[1]));
    else if (discord) add("Discord", line.source, hits.length || dotTicks.total > 0 ? 1 / Number(discord[1]) : 0);
    else addRows(recipeCrowdControl(line), line.source);
  }
  for (const holder of supportHolders) addRows(holder.reading, `${holder.skill}: ${holder.support}`, holder.setupKey ?? null);
  for (const item of chanceParalysis) if (!item.minion && !item.fissure && item.setupKey && (item.needsCurse === false || cursed)) add("Paralysis", `${item.skill}: ${item.support}`, hitsOf(item.setupKey) + ticksOf(item.setupKey), item.chancePercent / 100);
  if (frostbite) {
    const texts = own.map((item) => item.text), fireToo = texts.some((text) => FIRE_FROSTBITE.test(text));
    const deals = (hit, type) => !type || hit.types.some((name) => name.toLowerCase() === type.toLowerCase()) || (fireToo && /^cold$/i.test(type) && hit.types.includes("Fire"));
    const always = texts.some((text) => FROSTBITE_ALWAYS.test(text)), typed = texts.map((text) => text.match(FROSTBITE_LINE)).filter(Boolean);
    const rolled = texts.map((text) => text.match(FROSTBITE_CHANCE)).filter(Boolean).reduce((sum, match) => sum + Number(match[1]) / 100, 0);
    const perSource = new Map();
    for (const hit of hits) {
      const setup = setups.find((item) => item.setupKey === hit.setupKey);
      const skillTexts = setup ? [...(allSkillEffectsSs13[setup.name] || []), ...(setup.effects || []), ...(setup.supports || []).filter((support) => support?.enabled !== false).flatMap((support) => supportText(support).split("\n"))] : [];
      const certain = always || typed.some((match) => deals(hit, match[1])) || skillTexts.some((text) => { const match = String(text ?? "").match(FROSTBITE_SKILL); return match && deals(hit, match[1]); });
      const chance = certain ? 1 : deals(hit, "Cold") ? Math.min(1, rolled) : 0;
      if (chance > 0) perSource.set(chance, (perSource.get(chance) || 0) + hit.hitsPerSecond);
    }
    for (const [chance, events] of perSource) add("Frostbite", "your hits", events, chance);
  }
  return out;
}
