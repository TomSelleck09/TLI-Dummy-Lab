// Hero trait keyword markup for the trait tooltip (src/app.js): the hero's linked terms (src/inline-keywords.js
// heroTraitKeywords) in the keyword style, and a definitions block that holding Alt reveals (body.revival-alt-held, the same
// key as the revived-memory and core-slate details).
import { escapeHtml } from "./html.js";
import { displayGameLine, displayGameText, t } from "./i18n.js";
import { heroTraitKeyword, heroTraitKeywordSegments, heroTraitKeywordsIn } from "./inline-keywords.js";

/** A stretch of trait text as HTML, with the hero's keywords in the keyword style. */
export function traitKeywordTextHtml(heroId, text) {
  return heroTraitKeywordSegments(heroId, text).map((segment) => segment.keyword
    ? `<span class="keyword-roll-name trait-keyword" data-trait-keyword="${escapeHtml(segment.keyword)}">${escapeHtml(segment.text)}</span>`
    : escapeHtml(segment.text)).join("");
}

/**
 * The skill-tooltip note on a trait-granted skill or support (src/trait-board-grants.js `traitGranted`): which trait grants
 * it, its energy (the skill takes none, its supports and Clockwork Core's socket cost energy as usual), and what it replaces; "" for anything else.
 */
export function traitGrantNoteHtml(entry) {
  const grant = entry?.traitGranted;
  if (!grant) return "";
  const kept = t("it stays in your build and is left out of the calculation"), replaces = grant.replaces ? ` · ${t("Replaces {name}", { name: displayGameText("skill", grant.replaces) })}: ${kept}` : "";
  const text = Number.isInteger(grant.row)
    ? `${t("Granted by {source}", { source: displayGameText("trait", grant.trait) })} (${displayGameText("keyword", grant.keyword)}) · ${t("Lv. {level} trait skill in Active slot {slot}, the skill takes no energy (its supports do)", { level: entry.effectiveLevel ?? 20, slot: grant.row + 1 })}${replaces}`
    : `${t("Granted by {source}", { source: displayGameText("trait", grant.trait) })} · ${t("second support slot, costs energy like any support")}${replaces}`;
  return `<p class="trait-grant-note">${escapeHtml(text)}</p>`;
}

/** The Alt hint and the definitions of the hero's keywords in `lines` (each once, in order); "" when the lines have none. */
export function traitKeywordDetailsHtml(heroId, lines = []) {
  const names = heroTraitKeywordsIn(heroId, lines);
  if (!names.length) return "";
  const definitions = names.map((name) => {
    const entry = heroTraitKeyword(heroId, name);
    return `<div class="trait-keyword-definition" data-trait-keyword-definition="${escapeHtml(name)}"><span class="keyword-roll-name">${escapeHtml(displayGameText("keyword", name))}</span><em>${escapeHtml(t(entry.kind || "Keyword"))}</em>${entry.effect.map((line) => `<span class="trait-keyword-line">${escapeHtml(displayGameLine("keyword", line))}</span>`).join("")}</div>`;
  }).join("");
  return `<small class="trait-keyword-hint">${t("Hold Alt for details")}</small><div class="trait-keyword-details">${definitions}</div>`;
}
