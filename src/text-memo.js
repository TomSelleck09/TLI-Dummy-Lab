// Memo for the pure text classifiers (planner performance 2026-12-15, research/planner-performance-2026-12-15.md §4 and option 1):
// splitCondition, handledElsewhere, readByCombatStates, classifySupportClause, classifyPassiveSupportLine, classifyTaggedCritLine,
// classifyDoubleDamageLine, classifyDamageLine, parseCharacterStatClause, classifyCritOnlyLine, parseBlessingModifier, blockedAilmentsOf,
// classifyWeaponAttackLine (one string) and matchTalentTextClause (text, scope). Each is called millions of times a calculation on the
// same few hundred lines.
//
// One table per classifier, keyed on its string argument(s); a non-string argument is never cached (the classifier runs as before).
// A classifier that reads module state passes a `version` (a number) that changes with that state (recipeDataVersion(),
// appliedLayersVersion()): a new version empties its table, as src/recipe-interpreter.js lineGameIds does when the table changes.
// Results are deep-frozen before they are shared, so a caller cannot change the cached answer: objects and arrays are frozen, a Set's or
// Map's add / set / delete / clear throw. Functions and RegExps inside a result (the rule entries matchTalentTextClause returns) are
// shared, not frozen; a result holding a global or sticky RegExp (stateful lastIndex) or an instance of any other class is not cached.
// This module imports nothing, so it is evaluated before every classifier module (no import cycle can reach it uninitialised).

export const TEXT_MEMO_LIMIT = 100000;
const tables = new Map();
const UNCACHEABLE = Symbol("uncacheable");
// Probe for tests and tools: how many results were left uncached (per classifier name).
const uncached = new Map();
export const textMemoUncachedCounts = () => Object.fromEntries(uncached);
// Test hook: empty every table.
export function clearTextMemos() { for (const table of tables.values()) table.cache.clear(); }

function tableFor(fn, version) {
  let table = tables.get(fn);
  if (!table) tables.set(fn, (table = { version, cache: new Map() }));
  else if (table.version !== version) { table.cache.clear(); table.version = version; }
  return table.cache;
}

function frozenMutator() { throw new TypeError("Cannot modify a memoised classifier result"); }
const freezeCollection = (value, names) => { for (const name of names) Object.defineProperty(value, name, { value: frozenMutator }); Object.freeze(value); };

// Freezes `value` in place (deep); returns UNCACHEABLE (and freezes nothing further) when a part cannot be shared safely.
function settle(value, seen) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return value;
  if (value instanceof RegExp) return value.global || value.sticky ? UNCACHEABLE : value;
  const proto = Object.getPrototypeOf(value);
  const plain = proto === Object.prototype || proto === null || Array.isArray(value);
  if (!plain && !(value instanceof Set) && !(value instanceof Map)) return UNCACHEABLE;
  seen.add(value);
  if (value instanceof Set) {
    for (const item of value) if (settle(item, seen) === UNCACHEABLE) return UNCACHEABLE;
  } else if (value instanceof Map) {
    for (const [key, item] of value) if (settle(key, seen) === UNCACHEABLE || settle(item, seen) === UNCACHEABLE) return UNCACHEABLE;
  } else {
    for (const key of Object.keys(value)) if (settle(value[key], seen) === UNCACHEABLE) return UNCACHEABLE;
  }
  return value;
}
function freeze(value, seen = new Set()) {
  if (value === null || typeof value !== "object" || seen.has(value) || value instanceof RegExp) return;
  seen.add(value);
  if (value instanceof Set) { for (const item of value) freeze(item, seen); freezeCollection(value, ["add", "delete", "clear"]); return; }
  if (value instanceof Map) { for (const [key, item] of value) { freeze(key, seen); freeze(item, seen); } freezeCollection(value, ["set", "delete", "clear"]); return; }
  for (const key of Object.keys(value)) freeze(value[key], seen);
  Object.freeze(value);
}

function remember(cache, key, value, fn) {
  if (settle(value, new Set()) === UNCACHEABLE) { uncached.set(fn.name, (uncached.get(fn.name) || 0) + 1); return value; }
  freeze(value);
  if (cache.size >= TEXT_MEMO_LIMIT) cache.clear();
  cache.set(key, value);
  return value;
}

/** fn(text), memoised on `text` when it is a string (one table per fn; a new `version` empties it). */
export function memoText(fn, text, version = 0) {
  if (typeof text !== "string") return fn(text);
  const cache = tableFor(fn, version);
  const hit = cache.get(text);
  if (hit !== undefined || cache.has(text)) return hit;
  return remember(cache, text, fn(text), fn);
}

/** fn(text, other), memoised on both when both are strings. */
export function memoTextPair(fn, text, other, version = 0) {
  if (typeof text !== "string" || typeof other !== "string") return fn(text, other);
  const cache = tableFor(fn, version);
  const key = `${other}\u0001${text}`;
  const hit = cache.get(key);
  if (hit !== undefined || cache.has(key)) return hit;
  return remember(cache, key, fn(text, other), fn);
}
