import { normalizePercentageText } from "./percentage-text.js";
import { skillGameTagsSs13 } from "./data/skills/support-eligibility-ss13.generated.js";

// Sentry core mechanics (core audit batch B7, research/core-talents-audit-2026-10-18.md §5). Sentry quantity is read by the hit model
// (src/skill-hit-model.js sentryQuantity); Heat Up's cast-recently buff by src/line-conditions.js (sentryCastRecently); Co-resonance's
// Cast / Attack Speed → Cast Frequency by src/skill-hit-model.js.

const norm = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim().replace(/^\[[^\]]+\]\s*/, "");
const round = (value) => Math.round(value * 10000) / 10000;

// ---- Overly Modified (God of Machines core) --------------------------------------------------------------------------------
// Game affix 734641: a node 624 row on the cast event 1000069 for a cast of a Sentry-tagged skill (6000360), a buff on that cast's damage
// (attr 57191, the combat-layer additional damage) at P1 (+30%). The text's other half, "-50% non-Sentry Active Skill damage", sits on row 2, which
// never runs: config_affix_class starts row 1 alone, nothing names row 2, the core (talent 60002200) holds this one affix, and no other record writes
// it (2026-12-23, user-approved; read until then; open question overly-modified-non-sentry). Read per skill on its own hits and its own damage over
// time (src/planner.js grantedSetupLines); the ailments a Sentry skill inflicts take it too, and Reaps settle those scaled DoTs (user-supplied
// 2026-10-19, not tested in game; src/ailment-applications.js). Minions are not the player's casts (manual rule 1001011821).
const OVERLY = /^\+?([+-]?\d+(?:\.\d+)?)% additional Sentry Damage, ([+-]?\d+(?:\.\d+)?)% non-Sentry Active Skill damage$/i;

/** Overly Modified lines of the build: { sentryPercent, sources } or null. */
export function overlyModifiedState(modifierTexts = []) {
  const sources = [];
  for (const line of modifierTexts) {
    const match = norm(line.text).match(OVERLY);
    if (match) sources.push({ source: line.source, text: norm(line.text), sentry: Number(match[1]) * (line.multiplier ?? 1) });
  }
  if (!sources.length) return null;
  // Several copies: each is its own buff on the cast (multiplied).
  return { sentryPercent: (sources.reduce((value, item) => value * (1 + item.sentry / 100), 1) - 1) * 100, sources };
}

/** Whether a setup is a Sentry skill (its tags, else the game's stone tags). */
const isSentry = (setup) => (setup?.tags || []).includes("Sentry") || (skillGameTagsSs13[setup?.name]?.tags || []).includes(6000360);

/** The Overly Modified additional line for one setup's own damage, or null (src/planner.js grantedSetupLines). */
export function overlyModifiedLine(state, setup) {
  if (!state?.sentryPercent || !setup || !isSentry(setup)) return null;
  const value = state.sentryPercent;
  return { source: state.sources.map((item) => item.source).join(" + "), text: `+${round(value)}% additional damage (Overly Modified: ${setup.name} is a Sentry Skill; game affix 734641, a buff on the cast)`, value: round(value), category: "Additional damage", overlyModified: "sentry" };
}
