// Planner states as one base and small patches, and a short content key for each (src/damage-change-client.js, 2026-12-27): a list of candidate states
// differs from the open build in one item, memory, slate or support, so a worker gets the build once and each candidate as what it changes.
// Pure. `undefined` reads as absent, as JSON (a build code, a saved build) has it.
//
// The unequipped gear inventory (`equipmentInventory`) is left out of both: no calculation reads it (src/planner-cache.js).
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const has = (record, key) => Object.hasOwn(record, key) && record[key] !== undefined;

const equal = (a, b) => {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((item, index) => equal(item, b[index]));
  const keys = Object.keys(a).filter((key) => a[key] !== undefined);
  return keys.length === Object.keys(b).filter((key) => b[key] !== undefined).length && keys.every((key) => has(b, key) && equal(a[key], b[key]));
};

/** A state without what no calculation reads: what a worker needs as the base. */
export function calculatedState(state) {
  const { equipmentInventory: _unread, ...rest } = state;
  return rest;
}

/**
 * What turns `base` into `next`: { set: [[path, value], …], remove: [path, …] }. A record is followed to the entries that differ, a list is replaced whole.
 * Branches the two share by reference cost nothing, so a candidate should copy only what it changes (src/damage-change.js does). `same` (record of a next
 * state → the base's it equals) carries what was found equal to the next call, for candidates that share branches with each other but not with the base.
 */
export function statePatch(base, next, same = new Map()) {
  const patch = { set: [], remove: [] };
  const walk = (a, b, path) => {
    for (const key of Object.keys(b)) {
      if (!path.length && key === "equipmentInventory" || !has(b, key) || a[key] === b[key]) continue;
      const open = typeof b[key] === "object" && b[key] !== null, found = patch.set.length + patch.remove.length;
      if (open && same.has(b[key]) && same.get(b[key]) === a[key]) continue;
      if (isRecord(a[key]) && isRecord(b[key])) walk(a[key], b[key], [...path, key]);
      else if (!equal(a[key], b[key])) patch.set.push([[...path, key], b[key]]);
      if (open && found === patch.set.length + patch.remove.length) same.set(b[key], a[key]);
    }
    for (const key of Object.keys(a)) if (has(a, key) && !has(b, key) && (path.length || key !== "equipmentInventory")) patch.remove.push([...path, key]);
  };
  if (base !== next) walk(base, next, []);
  return patch;
}

/** The patched state; `base` keeps its own records (only the changed branches are copied). */
export function applyStatePatch(base, { set = [], remove = [] } = {}) {
  const state = { ...base }, own = new Set([state]);
  const parent = (path) => {
    let record = state;
    for (const key of path.slice(0, -1)) {
      if (!own.has(record[key])) { record[key] = { ...record[key] }; own.add(record[key]); }
      record = record[key];
    }
    return record;
  };
  for (const path of remove) delete parent(path)[path.at(-1)];
  for (const [path, value] of set) parent(path)[path.at(-1)] = value;
  return state;
}

// cyrb53 (public domain, bryc): 53 bits, enough for a cache of a few hundred states.
function hashText(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761); b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * A function giving a state's content key: the same for equal states, whatever the order of their entries. It remembers each record it has read, so many
 * states that share their branches cost one of them plus the changes. The live state is edited in place: make a new one for each batch.
 */
export function createStateKeyer() {
  const known = new Map();
  const keyOf = (value) => {
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    let key = known.get(value);
    if (key === undefined) {
      key = `#${hashText(Array.isArray(value) ? `[${value.map(keyOf).join()}]` : `{${Object.keys(value).filter((name) => value[name] !== undefined).sort().map((name) => `${JSON.stringify(name)}:${keyOf(value[name])}`).join()}}`)}`;
      known.set(value, key);
    }
    return key;
  };
  return (state) => keyOf(calculatedState(state));
}
