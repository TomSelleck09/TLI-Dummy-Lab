// The planner calculation off the main thread (planner performance 2026-12-15, research/planner-performance-2026-12-15.md option 4).
// A module worker that runs the same calculatePlanner the main thread runs: src/planner.js with its own lazily loaded tables (the
// recipe table, src/crowd-control-recipes.js and src/affix-bucket.js await theirs at load), so its results are the synchronous ones.
// The modules load with a dynamic import: messages posted before they finish wait on the same promise (one at a time, in order).
//
// In:  { type: "calculate", id, state }
// Out: { type: "ready", ms }                                   the modules loaded (load time)
//      { type: "load-error", message }                          they did not: the client falls back to the main thread
//      { type: "result", id, pack, ms, packMs }                 src/planner-transfer.js packPlannerResult
//      { type: "fallback", id, unknown }                        the result holds something the pack cannot carry: calculate on the main thread
//      { type: "error", id, message, stack, phase }             the calculation threw ("calculate"), or posting failed ("transfer")
const started = performance.now();
const loading = Promise.all([import("./planner.js"), import("./planner-transfer.js")]);
loading.then(
  () => self.postMessage({ type: "ready", ms: performance.now() - started }),
  (error) => self.postMessage({ type: "load-error", message: String(error?.message || error), stack: String(error?.stack || "") })
);

self.addEventListener("message", async (event) => {
  const message = event.data || {};
  if (message.type !== "calculate") return;
  const { id, state } = message;
  let modules;
  try { modules = await loading; } catch { return; } // reported once by the load-error message
  const [{ calculatePlanner }, { packPlannerResult }] = modules;
  let result;
  const t0 = performance.now();
  try { result = calculatePlanner(state); }
  catch (error) { self.postMessage({ type: "error", id, phase: "calculate", message: String(error?.message || error), stack: String(error?.stack || "") }); return; }
  const ms = performance.now() - t0;
  try {
    const t1 = performance.now();
    const pack = packPlannerResult(result);
    const packMs = performance.now() - t1;
    if (pack.unknown.length) { self.postMessage({ type: "fallback", id, unknown: [...new Set(pack.unknown)] }); return; }
    self.postMessage({ type: "result", id, pack, ms, packMs });
  } catch (error) {
    self.postMessage({ type: "error", id, phase: "transfer", message: String(error?.message || error), stack: String(error?.stack || "") });
  }
});
