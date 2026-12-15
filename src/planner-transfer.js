// Planner results across a Web Worker boundary (src/planner-worker.js, src/planner-worker-client.js; planner performance 2026-12-15,
// research/planner-performance-2026-12-15.md option 4).
//
// postMessage copies with the structured clone algorithm, which a calculatePlanner result does not survive as is:
//   - functions throw (DataCloneError): the hit's `scopeLabel` (src/skill-hit-lines.js), and closures the calculation keeps for itself
//     (Rehan's phase readers, Thea's cycle readers, a DoT profile's per-level reader, Moto's Overload readers, the Demolisher event
//     casters, Youga's Spacetime readers, Wind Stalker's / The Ultimate One's effectsFor);
//   - a class instance loses its prototype (the four UnitBuffSets: planner.playerBuffs, lineEffects.state.playerBuffs / enemyBuffs,
//     mechanics.enemyAilments.set);
//   - non-enumerable own properties are dropped (an equipped legendary's `legendaryBaseLines`, the combat pass's passHolds /
//     crowdControlBy / triggerHolds, a Demolisher event caster's create / restoration);
//   - accessors are read: steadyWindows.dummyRecount's three getters run the full continuous recount (about 2 s on a heavy build,
//     src/tick-recount.js steadyRecountWindows), which the main thread must not pay on every calculation.
//
// packPlannerResult (in the worker) builds a clone-safe copy of the result, every object copied once (shared references and cycles
// stay shared: the structured clone keeps identity inside one message), and a list of fixes that point at the copied objects
// themselves; unpackPlannerResult (on the main thread, after the clone) applies only those fixes, so its cost does not grow with the
// result. A copied object keeps its own key order: a function, accessor or non-enumerable property sits as a placeholder where it was
// and the fix redefines it in place with its original flags. Fixes:
//   - "proto": the registered class's prototype (UnitBuffSet; its fields are all public), or a null prototype;
//   - "function": a registered module function (scopeLabel: the very function the main thread's own module holds), else a stub that
//     throws if called. The calculation's closures are read only inside calculatePlanner (src/planner.js and the modules it calls on
//     its own pass); no display module calls them on a finished result (tests/planner-transfer.test.js lists every path and its reader);
//   - "flags": a non-enumerable (or read-only) own data property, its value carried in the copy;
//   - "steadyRecount": steadyWindows.dummyRecount's getters rebuilt on the main thread over the same `dummyRecount.inputs` (the object
//     the worker's getters close over: src/tick-recount.js spreads the pass's recount into the final one), lazy as before.
// Anything else the copy cannot carry faithfully (another class, another accessor, a symbol, a function inside a Map or Set) is listed
// in `unknown`: the client then calculates that state on the main thread instead (src/planner-worker-client.js), and the test fails.
// Not carried: Object.freeze (the memoised classifier results, src/text-memo.js, arrive unfrozen) and a RegExp's lastIndex.
import { UnitBuffSet } from "./unit-buff-set.js";
import { scopeLabel } from "./skill-hit-lines.js";
import { calculateDummyRecount } from "./dummy-recount.js";

export const TRANSFER_CLASSES = Object.freeze({ UnitBuffSet });
export const TRANSFER_FUNCTIONS = Object.freeze({ scopeLabel });
const CLASS_NAMES = new Map(Object.entries(TRANSFER_CLASSES).map(([name, cls]) => [cls.prototype, name]));
const FUNCTION_NAMES = new Map(Object.entries(TRANSFER_FUNCTIONS).map(([name, fn]) => [fn, name]));
// src/tick-recount.js steadyRecountWindows: the lazy windows of the continuous recount on a metadata-only final pass.
export const STEADY_RECOUNT_KEYS = Object.freeze(["fiveSeconds", "twentySeconds", "recount20"]);

const isNative = (value) => ArrayBuffer.isView(value) || value instanceof ArrayBuffer || value instanceof RegExp || value instanceof Date;

/** The result as a clone-safe copy plus the fixes that restore it: { result, fixes, unknown }. Never reads an accessor. */
export function packPlannerResult(result) {
  const copies = new Map();
  const fixes = [];
  const unknown = [];
  const steadyDescriptor = result && typeof result === "object" && result.steadyWindows && typeof result.steadyWindows === "object"
    ? Object.getOwnPropertyDescriptor(result.steadyWindows, "dummyRecount") : null;
  const steadyTarget = steadyDescriptor && "value" in steadyDescriptor ? steadyDescriptor.value : null;
  const inCollection = (value, where) => {
    if (typeof value === "function" || typeof value === "symbol") { unknown.push(`${typeof value} inside a ${where}`); return undefined; }
    return copy(value);
  };
  function copy(value) {
    if (value === null || typeof value !== "object") {
      if (typeof value === "symbol") { unknown.push("symbol value"); return undefined; }
      return value;
    }
    const known = copies.get(value);
    if (known !== undefined) return known;
    if (isNative(value)) { copies.set(value, value); return value; }
    if (value instanceof Map) {
      const out = new Map(); copies.set(value, out);
      for (const [key, item] of value) out.set(inCollection(key, "Map"), inCollection(item, "Map"));
      return out;
    }
    if (value instanceof Set) {
      const out = new Set(); copies.set(value, out);
      for (const item of value) out.add(inCollection(item, "Set"));
      return out;
    }
    const array = Array.isArray(value);
    const proto = Object.getPrototypeOf(value);
    const out = array ? new Array(value.length) : {};
    copies.set(value, out);
    if (!array && proto !== Object.prototype) {
      if (proto === null) fixes.push({ kind: "proto", target: out, name: null });
      else if (CLASS_NAMES.has(proto)) fixes.push({ kind: "proto", target: out, name: CLASS_NAMES.get(proto) });
      else unknown.push(`class ${proto?.constructor?.name || "?"}`);
    }
    const steady = value === steadyTarget;
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === "symbol") { unknown.push("symbol key"); continue; }
      if (array && key === "length") continue;
      const desc = Object.getOwnPropertyDescriptor(value, key);
      if (desc.get || desc.set) {
        out[key] = null;
        if (steady && STEADY_RECOUNT_KEYS.includes(key)) continue;
        unknown.push(`accessor ${key}`);
        continue;
      }
      const item = desc.value;
      if (typeof item === "function") {
        out[key] = null;
        fixes.push({ kind: "function", target: out, key, name: FUNCTION_NAMES.get(item) || null, label: item.name || key, enumerable: desc.enumerable, writable: desc.writable, configurable: desc.configurable });
        continue;
      }
      out[key] = copy(item);
      if (!desc.enumerable) fixes.push({ kind: "flags", target: out, key, enumerable: false, writable: desc.writable, configurable: desc.configurable });
    }
    if (steady) {
      const keys = Reflect.ownKeys(value).filter((key) => { const desc = Object.getOwnPropertyDescriptor(value, key); return Boolean(desc.get) && STEADY_RECOUNT_KEYS.includes(key); });
      if (keys.length) {
        const inputs = result.dummyRecount?.inputs;
        if (inputs && typeof inputs === "object") fixes.push({ kind: "steadyRecount", target: out, keys, inputs: copy(inputs), flags: Object.fromEntries(keys.map((key) => { const desc = Object.getOwnPropertyDescriptor(value, key); return [key, { enumerable: desc.enumerable, configurable: desc.configurable }]; })) });
        else unknown.push("steadyWindows.dummyRecount without dummyRecount.inputs");
      }
    }
    return out;
  }
  const packed = copy(result);
  return { result: packed, fixes, unknown };
}

function functionStub(fix) {
  const label = fix.label;
  return function plannerTransferStub() {
    throw new Error(`The calculation's function "${label}" is not available on the main thread (src/planner-transfer.js): read it inside calculatePlanner`);
  };
}

// src/tick-recount.js steadyRecountWindows, on the main thread: the full continuous recount on first read, once; a recount that cannot be
// computed reads as none (null), as the worker's getters do.
function installSteadyRecount(target, keys, inputs, flags) {
  let full = null;
  const read = (key) => () => { if (!full) { try { full = calculateDummyRecount(inputs); } catch { full = {}; } } return full[key] ?? null; };
  for (const key of keys) Object.defineProperty(target, key, { get: read(key), enumerable: flags?.[key]?.enumerable ?? true, configurable: flags?.[key]?.configurable ?? false });
}

/** The planner result from a cloned pack (applies its fixes in place; the cost is the fix count, not the result's size). */
export function unpackPlannerResult(pack) {
  for (const fix of pack.fixes || []) {
    if (fix.kind === "proto") Object.setPrototypeOf(fix.target, fix.name === null ? null : TRANSFER_CLASSES[fix.name].prototype);
    else if (fix.kind === "function") Object.defineProperty(fix.target, fix.key, { value: fix.name ? TRANSFER_FUNCTIONS[fix.name] : functionStub(fix), enumerable: fix.enumerable, writable: fix.writable, configurable: fix.configurable });
    else if (fix.kind === "flags") Object.defineProperty(fix.target, fix.key, { enumerable: fix.enumerable, writable: fix.writable, configurable: fix.configurable });
    else if (fix.kind === "steadyRecount") installSteadyRecount(fix.target, fix.keys, fix.inputs, fix.flags);
  }
  return pack.result;
}
