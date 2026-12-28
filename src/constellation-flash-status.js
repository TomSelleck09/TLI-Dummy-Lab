// The badge of Realm Beyond Reach's constellation line (src/constellation-flash.js), by what it does on this build: its stacks on your own skills, and the
// skills its Flash casts.
import { parseConstellationLine } from "./constellation-flash.js";
import { empowerBuffReaches } from "./skill-coverage.js";
import { castBeside } from "./empower-buffs.js";

const percent = (share) => `${Math.round((Number(share) || 0) * 1000) / 10}%`;
const round = (value) => Math.round(value * 100) / 100;
const list = (names) => names.join(", ");
const UNREAD = Object.freeze({ "Safeguard Ring": "a Sentry that lowers the damage you take", "Black Hole": "its own damage over time" });

// What the Flash's casts do here: { effects: the ones that move damage, defences: names, unread: [...] }.
function castEffects(flash, planner) {
  const hits = (name) => (planner.skillHits || []).some((hit) => hit.modeled && hit.setupKey === `item-trigger:flash:${name}` && hit.combat?.dps > 0);
  const anyHit = (planner.skillHits || []).some((hit) => hit.modeled && hit.combat?.dps > 0), anyDamage = anyHit || (planner.skillDots || []).length > 0 || Object.values(planner.ailments || {}).some((ailment) => ailment?.combat?.steadyDps > 0);
  if (flash.kind === "Hercules") {
    const effects = [], idle = [];
    for (const name of flash.skills) {
      if (name === "Aim") { (planner.aim?.active && anyDamage ? effects : idle).push(planner.aim?.active ? `Aim Lv. ${planner.aim.level} (up ${percent(planner.aim.uptimePercent / 100)})` : name); continue; }
      const entries = (planner.empowerEffects?.entries || []).filter((entry) => entry.skill === name && !entry.superseded && entry.lines), entry = entries.find((item) => castBeside(item) || item.alsoRandom);
      const reaches = entry && empowerBuffReaches(planner, entry), hit = name === "Ice Bond" && hits(name);
      if (reaches || hit) effects.push(`${name} Lv. ${entry?.level ?? ""} (up ${percent(entry?.uptime)}${reaches ? `: ${entry.lines.filter((line) => line.average || line.active).map((line) => line.text).join(", ")}` : ""}${hit ? `${reaches ? "; " : ": "}its Sentry's hits` : ""})`);
      else idle.push(name);
    }
    return { effects, idle };
  }
  if (flash.kind === "Aquarius") {
    const setups = planner.lineEffects?.combat?.elixir?.setups || [], effects = [], idle = [];
    for (const name of flash.skills) {
      const setup = setups.find((item) => item.name === name && item.itemCasts), lines = (setup?.effectLines || []).filter((line) => line.damage && line.derivedText).map((line) => line.derivedText);
      if (setup && lines.length && anyDamage) effects.push(`${name} Lv. ${setup.level} (up ${percent(setup.uptime)}: ${lines.join(", ")})`); else idle.push(name);
    }
    return { effects, idle };
  }
  const coupling = Number(planner.lineEffects?.state?.bing?.coupling?.count) > 0;
  return { effects: [...(hits("Frost Shield") ? ["Frost Shield's hits"] : []), ...(coupling ? ["their buffs in Multi-Coupling Equation's count"] : [])], idle: flash.skills.filter((name) => name !== "Frost Shield") };
}
// Whether the stacks alone change damage: an own skill of the kind whose buff or hits the build reads.
function ownEffects(flash, planner) {
  if (!flash.stacks) return [];
  const active = planner.activation?.activeNames, own = (planner.activation?.setups || []).filter((setup) => setup.enabled !== false && active?.has(setup.name) && (setup.tags || []).includes(flash.tag));
  return own.filter((setup) => {
    if ((planner.skillHits || []).some((hit) => hit.modeled && hit.setupKey === setup.setupKey && hit.combat?.dps > 0)) return Boolean(flash.levels);
    if (flash.tag === "Empower") return setup.name === "Aim" ? Boolean(planner.aim?.active) : (planner.empowerEffects?.entries || []).some((entry) => entry.setupKey === setup.setupKey && entry.active && (setup.name === "Ice Bond" || empowerBuffReaches(planner, entry)));
    if (flash.tag === "Elixir") return (planner.lineEffects?.combat?.elixir?.setups || []).some((item) => item.setupKey === setup.setupKey && (item.uptime > 0 || item.stored) && item.values.some((value) => value.damage));
    return false;
  }).map((setup) => setup.name);
}

/** { status, reason } of the constellation line in this build, or null for another line. */
export function constellationFlashStatus(text, planner) {
  const read = parseConstellationLine(text);
  if (!read || !planner?.activation) return null;
  const flash = planner.constellationFlash;
  // (A line the build does not carry: a crafting or legendary preview.)
  if (!flash || flash.kind !== read.kind || flash.threshold !== read.threshold) return { status: "Provisional", reason: "" };
  const own = ownEffects(flash, planner), stacks = `${flash.count} ${flash.kind}${flash.count > flash.stacks ? ` (the bonuses stop at ${flash.stacks})` : ""}`;
  const perStack = [`+${flash.durationPercent}% ${flash.tag} Skill Duration`, ...(flash.levels ? [`${flash.levels > 0 ? "+" : ""}${flash.levels} ${flash.tag} Skill Level`] : []), ...(flash.effectPercent ? [`${flash.effectPercent}% additional Elixir Skill Effect`] : [])].join(", ");
  const ownText = own.length ? `${perStack} on your own ${list(own)}` : flash.stacks ? `${perStack}: nothing of yours here takes it` : "";
  if (!flash.active) return { status: own.length ? "Provisional" : "Inactive", reason: `${flash.count} of ${flash.threshold} stacks (corroded lines on your equipped Legendary gear): no ${flash.kind} Flash${ownText ? `; ${ownText}` : ""}` };
  const { effects, idle } = castEffects(flash, planner), unread = flash.skills.filter((name) => UNREAD[name]);
  const rest = idle.filter((name) => !UNREAD[name]);
  return { status: effects.length || own.length ? "Provisional" : "No DPS effect", reason: [`${stacks}: casts ${flash.kind === "Aquarius" ? "the seven Dews" : flash.kind === "Hercules" ? "18 Empower Skills" : "all 11 Defensive Skills"} at Lv. 20 plus your skill levels every ${flash.everySeconds} s, before the fight too`, ...effects, ...(rest.length ? [`${flash.kind === "Scutum" ? "defence only" : "nothing here reads"}: ${list(rest)}`] : []), ...(unread.length ? [`not read: ${unread.map((name) => `${name} (${UNREAD[name]})`).join(", ")}`] : []), ...(own.length ? [ownText] : [])].join("; ") };
}
