// The numbers of a craft card's line that its sliders / value boxes set, in the value boxes' green (user request 2026-12-14, "highlight
// the number green that is going to change"). Display only: a rolled number is known by its place among the line's numbers, never by its
// value (a line can hold the same number twice). The marked part takes the number's sign and "%", as the support tooltips' green does.
import { templateSlots } from "./craft-item-card.js";
import { escapeHtml } from "./html.js";

const NUMBER = /\d+(?:\.\d+)?/g;
const numbersIn = (text) => [...String(text).matchAll(NUMBER)].map((match) => ({ at: match.index, value: match[0] }));

/** The places (among all the line's numbers) of the numbers that roll in `template`; a range of one value ("(5–5)") does not. */
export function rolledNumberIndexes(template) {
  return templateSlots(template).flatMap((slot, index) => (slot.fixed || slot.min === slot.max ? [] : [index]));
}

/** The places of the numbers of a line with no roll that another tier of its affix (`templates`) writes differently. */
export function tierNumberIndexes(template, templates = []) {
  const own = templateSlots(template), others = templates.map(templateSlots).filter((slots) => slots.length === own.length);
  return own.flatMap((slot, index) => (others.some((slots) => slots[index].min !== slot.min || slots[index].max !== slot.max) ? [index] : []));
}

/** The places of the numbers that differ between two readings of one line (a slate affix before and after a Nether King effect). */
export function changedNumberIndexes(before, after) {
  const from = numbersIn(before), to = numbersIn(after);
  return from.length === to.length ? to.flatMap((number, index) => (Number(number.value) === Number(from[index].value) ? [] : [index])) : [];
}

// The shown (translated) line's places of the marked numbers: the line is translated once more with a number of its own in each marked
// place, which says where each went. When that does not give the shown line back, a number is taken only where its value stands alone.
function shownPlaces(text, shown, marked, show) {
  const tokens = marked.map((number, index) => ({ ...number, token: String(97531 + index * 7) }));
  let source = "", from = 0;
  for (const { at, value, token } of tokens) { source += text.slice(from, at) + token; from = at + value.length; }
  source += text.slice(from);
  if (!tokens.some(({ token }) => text.includes(token))) {
    const places = [];
    let rebuilt = "", last = 0;
    const translated = String(show(source));
    for (const { at, value } of numbersIn(translated)) {
      const own = tokens.find(({ token }) => token === value);
      rebuilt += translated.slice(last, at);
      if (own) places.push({ at: rebuilt.length, value: own.value });
      rebuilt += own ? own.value : value;
      last = at + value.length;
    }
    if (rebuilt + translated.slice(last) === shown) return places;
  }
  const once = (numbers, value) => numbers.filter((number) => number.value === value).length === 1;
  const before = numbersIn(text), after = numbersIn(shown);
  return after.filter(({ value }) => marked.some((number) => number.value === value) && once(before, value) && once(after, value));
}

/** `text` as HTML in the display language (`show`: English line → shown line) with the numbers at `indexes` marked. */
export function markRolledNumbers(text, indexes = [], show = (line) => line) {
  const shown = String(show(text) ?? ""), marked = numbersIn(text).filter((number, index) => indexes.includes(index));
  if (!marked.length) return escapeHtml(shown);
  let html = "", from = 0;
  for (const { at, value } of shown === text ? marked : shownPlaces(text, shown, marked, show)) {
    const start = /[+−-]/.test(shown[at - 1] || "") && !/[\w.%)]/.test(shown[at - 2] || "") ? at - 1 : at;
    const end = at + value.length + (shown[at + value.length] === "%" ? 1 : 0);
    html += `${escapeHtml(shown.slice(from, start))}<span class="rolled-value">${escapeHtml(shown.slice(start, end))}</span>`;
    from = end;
  }
  return html + escapeHtml(shown.slice(from));
}

/**
 * markRolledNumbers for a line drawn in pieces (a keyword's effect lines, then the rest): `indexes` are places in the whole `text`, and
 * each call finds its piece's lines in it after the last one. A line that is not the text's own (a named affix's table text) has no mark.
 */
export function rolledPieceMarker(text, indexes, show) {
  let cursor = 0;
  return (piece) => {
    const own = [];
    let offset = 0;
    for (const line of String(piece).split("\n")) {
      const count = numbersIn(line).length;
      let at = line ? text.indexOf(line, cursor) : -1;
      while (at > 0 && /[\d.]/.test(text[at - 1])) at = text.indexOf(line, at + 1);
      if (at >= 0) {
        const before = numbersIn(text.slice(0, at)).length;
        for (const index of indexes) if (index >= before && index < before + count) own.push(offset + index - before);
        cursor = at + line.length;
      }
      offset += count;
    }
    return markRolledNumbers(piece, own, show);
  };
}
