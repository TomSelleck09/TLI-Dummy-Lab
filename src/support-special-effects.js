// The fixed effect lines of the Magnificent and Noble supports in their tooltip and picker preview (user request 2026-12-22; display only,
// no calculation reads them): src/data/skills/support-special-effects.generated.js (scripts/build-support-special-effects.mjs) holds the
// game's own card text and numbers. Pure: no DOM. Tests: tests/support-special-effects.test.js.
import { SUPPORT_SPECIAL_EFFECTS } from "./data/skills/support-special-effects.generated.js";
import { gameLevelValue } from "./game-skill-data.js";

/** A support's fixed effect lines at a star level (a value that follows the stars is filled in); [] for one without any, or any other support. */
export function supportSpecialEffectLines(name, stars = 5) {
  const lines = Object.hasOwn(SUPPORT_SPECIAL_EFFECTS, name || "") ? SUPPORT_SPECIAL_EFFECTS[name] : [];
  return lines.map((line) => (typeof line === "string" ? line : line.template.replace(/\$\+P1\$/g, `+${gameLevelValue(line.stars, Number.isFinite(Number(stars)) ? Number(stars) : 5)}`)));
}

const wording = (text) => String(text || "").toLowerCase().replace(/[+-]?\d+(?:\.\d+)?|[()–%+\-]/g, " ").replace(/\s+/g, " ").replace(/\s*\.\s*$/, "").trim();
/**
 * The coverage of one fixed line among supportClauseCoverage's clauses: the clause with the same wording only (numbers ignored; the exact
 * text first, then a clause that is not the star line), or null: no badge rather than a near clause's.
 */
export function supportSpecialEffectCoverage(clauses = [], line = "") {
  const key = wording(line), same = clauses.filter((clause) => wording(clause.text) === key || wording(clause.baseText) === key);
  return same.find((clause) => clause.text === line) || same.find((clause) => clause.origin !== "star") || same[0] || null;
}
/**
 * The lines' markup, one <p> each: `line` draws a line's text; with `clauses` (a tooltip) each takes its own clause's coverage badge from
 * `badge(status, title)` and that clause's shown text; without them (the picker preview) the text alone.
 */
export function supportSpecialEffectsMarkup(name, stars, { line, clauses = null, badge = null }) {
  return supportSpecialEffectLines(name, stars).map((text) => {
    const coverage = clauses ? supportSpecialEffectCoverage(clauses, text) : null;
    return `<p>${line(coverage?.displayText || text)}${coverage && badge ? ` ${badge(coverage.status, coverage.reason ? `${coverage.status}: ${coverage.reason}` : "")}` : ""}</p>`;
  }).join("");
}
