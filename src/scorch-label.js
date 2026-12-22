import { affixRecipesLoaded, interpretLine } from "./recipe-interpreter.js";
import { normalizePercentageText } from "./percentage-text.js";

// Label 3001435 ("施加的点燃增强为烧灼", the Ignite you inflict becomes Scorch), read by the label whatever grants it (P1 of
// research/build-bing-hammer-death-touch-audit-2026-12-21.md, user-approved 2026-12-21). Records: Fire's Allure's core 15137181 ("Inflicts
// Scorch instead of Ignite"), Mask of Infernal Iron's corroded line 775109120 ("The Ignite inflicted is replaced with Scorch") and the Warlord
// Legendary Medium Talent 63061 ("… while having at least N stack(s) of Tenacity Blessing": gate 300 on GetBuffStack(340)); each one node 107
// granting the label on you. Scorch (buff 131) is a special Ignite status: it carries the Ignited state 4000130 and the Ignite tag 5100003, deals
// Fire Damage over time (the Ignite's), and its own record 167394032 writes −20 on Fire, Cold, Lightning and Erosion Resistance. So with the label
// your Ignite stays (no block) and puts Scorch on the dummy; the −20 is the label's (src/fires-allure.js). Fire's Allure's "−10% Fire Resistance per
// Scorch stack within 10 m" (record 6775109) and its stack count are the core's own, never the label's.
// An Elixir's state line (Fire Lizard Distillate) is not a modifier line and is not read here (open question elixir-state-lines).

export const SCORCH_LABEL = 3001435;
const LABEL_TEXT = /^(?:The Ignite inflicted is replaced with Scorch|Inflicts Scorch instead of Ignite|The inflicted Ignite is replaced with Scorch while having at least (\d+) stack\(s\) of Tenacity Blessing)$/i;
const TENACITY_GATE = /GetBuffStack\(340,[^)]*\)\s*op3\s*(\d+(?:\.\d+)?)/i;

const clean = (text) => normalizePercentageText(String(text ?? "")).replace(/\s+/g, " ").trim();

/** The label grant a line carries: { gate: null | { tenacityAtLeast } } or null. By the line's game record when the recipes are loaded. */
export function scorchLabelGrant(line) {
  const text = clean(line?.text ?? line);
  if (!/Scorch/i.test(text)) return null;
  if (affixRecipesLoaded()) {
    const read = interpretLine(text, { origin: line?.origin ?? null, line: typeof line === "object" ? line : null });
    const effect = (read?.chosen?.result?.effects || []).find((item) => item.kind === "label" && item.label === SCORCH_LABEL && item.target === "self");
    if (!effect) return null;
    const conditions = effect.conditions || [];
    if (!conditions.length) return { gate: null, id: read.chosen.id };
    const tenacity = conditions.length === 1 ? conditions[0].text?.match(TENACITY_GATE) : null;
    return tenacity ? { gate: { tenacityAtLeast: Number(tenacity[1]) }, id: read.chosen.id } : { gate: { unread: conditions.map((item) => item.text).join("; ") }, id: read.chosen.id };
  }
  const match = text.match(LABEL_TEXT);
  if (!match) return null;
  return { gate: match[1] ? { tenacityAtLeast: Number(match[1]) } : null, id: null };
}

/**
 * Every source of the label: the Fire's Allure core (`core`) and the modifier lines granting it, each held or not.
 * `tenacityStacks`: the Blessing model's held Tenacity stacks (a gated line holds at ≥ N).
 */
export function scorchLabelSources(modifierTexts = [], { core = false, tenacityStacks = 0 } = {}) {
  const sources = core ? [{ source: "Fire's Allure", text: "Inflicts Scorch instead of Ignite", held: true, core: true }] : [];
  const seen = new Set();
  for (const line of modifierTexts) {
    if (!line || line.origin === "derived") continue;
    const grant = scorchLabelGrant(line);
    if (!grant) continue;
    const key = `${line.source}\u0001${clean(line.text)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const gate = grant.gate;
    const held = !gate ? true : gate.tenacityAtLeast != null ? (Number(tenacityStacks) || 0) >= gate.tenacityAtLeast : false;
    const reason = !gate ? null : gate.tenacityAtLeast != null ? `needs at least ${gate.tenacityAtLeast} Tenacity Blessing stacks (held ${Math.round((Number(tenacityStacks) || 0) * 100) / 100})` : `its condition is not read (${gate.unread})`;
    sources.push({ source: line.source ?? null, text: clean(line.text), held, ...(reason ? { reason } : {}), ...(grant.id ? { id: grant.id } : {}) });
  }
  return { active: sources.some((item) => item.held), sources };
}

/** Whether the label is held in a planner result: Fire's Allure's core, or a line whose gate holds (planner.firesAllure, src/fires-allure.js). */
export const scorchLabelHeld = (planner) => Boolean(planner?.firesAllure?.active || planner?.firesAllure?.scorch?.sources?.some((item) => item.held));

/** Whether a line's text is a label 3001435 grant (badges). */
export const isScorchLabelLine = (text) => Boolean(scorchLabelGrant({ text }));
