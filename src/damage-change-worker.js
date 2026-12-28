// The Sustained figure of candidate states off the main thread (src/damage-change-client.js; 2026-12-27): a module worker of its own, apart from the planner
// worker (src/planner-worker.js), so a list of candidates never makes an edit wait. The modules load with a dynamic import, as there.
//
// In:  { type: "base", baseId, state, choices }       the open build and the choices settled for it; kept for the jobs that name it
//      { type: "job", id, baseId, patch }              one candidate: the base with a patch (src/state-patch.js)
// Out: { type: "ready", ms } | { type: "load-error", message }
//      { type: "result", id, sustained, ms }           sustained: calculateSustained's number, or null where the sidebar shows a dash
//      { type: "error", id, message }                  this candidate's calculation threw; the next job is not affected
const started = performance.now();
const loading = Promise.all([import("./planner.js"), import("./state-patch.js")]);
loading.then(
  () => self.postMessage({ type: "ready", ms: performance.now() - started }),
  (error) => self.postMessage({ type: "load-error", message: String(error?.message || error) })
);

const KEPT_BASES = 2; // the open request's and the one before it (a job still on its way)
const bases = new Map();
self.addEventListener("message", async (event) => {
  const message = event.data || {};
  if (message.type === "base") {
    bases.set(message.baseId, { state: message.state, choices: message.choices });
    while (bases.size > KEPT_BASES) bases.delete(bases.keys().next().value);
    return;
  }
  if (message.type !== "job") return;
  let modules;
  try { modules = await loading; } catch { return; } // reported once by the load-error message
  const [{ calculateSustained }, { applyStatePatch }] = modules;
  const { id, baseId, patch } = message, t0 = performance.now();
  try {
    const base = bases.get(baseId);
    if (!base) throw new Error("The candidate's build is not in this worker");
    const sustained = calculateSustained(applyStatePatch(base.state, patch), { choices: base.choices });
    self.postMessage({ type: "result", id, sustained, ms: performance.now() - t0 });
  } catch (error) {
    self.postMessage({ type: "error", id, message: String(error?.message || error) });
  }
});
