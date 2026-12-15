// The main thread's side of the planner Web Worker (src/planner-worker.js; planner performance 2026-12-15 option 4).
//
// Latest state wins: each request gets a sequence id and becomes the latest. One calculation runs at a time on one warm worker (its
// JIT and memo tables kept); while it runs only the newest waiting state is kept, older waiting states are dropped without being
// calculated. A result whose id is not the latest is stale: it is still handed over (the caller keeps it in its cache under its own
// key; it is never shown), the latest one is the one the views render. The state is copied when it is requested (structuredClone),
// because the live planner state is edited in place.
//
// Failures: a calculation that throws, or a result the transfer cannot carry ("fallback"), is handed to onFailure with its key, so the
// caller calculates that state on the main thread as before (the same error, the same notice). A worker that cannot load or breaks
// (an `error` / `messageerror` event, or its modules failed to load) is terminated, `broken` is set and onBroken gets the requests it
// lost; the caller then uses the synchronous path for good. No Worker (Node, tests, an old browser): createPlannerWorkerClient returns null.
import { unpackPlannerResult } from "./planner-transfer.js";

export function createPlannerWorkerClient({ createWorker, onResult, onFailure, onBroken, onReady = () => {}, unpack = unpackPlannerResult, clone = globalThis.structuredClone } = {}) {
  let worker;
  try { worker = createWorker?.(); } catch { worker = null; }
  if (!worker) return null;
  let seq = 0, latestId = 0, inFlight = null, waiting = null;
  const stats = { requested: 0, posted: 0, dropped: 0, results: 0, stale: 0, failures: 0, readyMs: null, lastMs: null, lastPackMs: null, lastUnpackMs: null };
  const client = { broken: false, stats };
  const post = (entry) => {
    inFlight = entry;
    stats.posted++;
    try { worker.postMessage({ type: "calculate", id: entry.id, state: entry.state }); }
    catch (error) { breakDown(error); }
  };
  const next = () => {
    inFlight = null;
    if (waiting) { const entry = waiting; waiting = null; post(entry); }
  };
  function breakDown(error) {
    if (client.broken) return;
    client.broken = true;
    const lost = [inFlight, waiting].filter(Boolean);
    inFlight = waiting = null;
    try { worker.terminate(); } catch { /* already gone */ }
    onBroken?.({ error, lost, latestId });
  }
  worker.addEventListener("message", (event) => {
    const message = event.data || {};
    if (message.type === "ready") { stats.readyMs = message.ms; onReady(message); return; }
    if (message.type === "load-error") { breakDown(new Error(message.message || "The planner worker could not load")); return; }
    if (!inFlight || message.id !== inFlight.id) return;
    const entry = inFlight;
    next();
    const stale = entry.id !== latestId;
    if (message.type === "result") {
      const t0 = globalThis.performance?.now?.() ?? 0;
      let result;
      try { result = unpack(message.pack); }
      catch (error) { stats.failures++; onFailure?.({ id: entry.id, keys: entry.keys, stale, error, phase: "unpack" }); return; }
      stats.results++; if (stale) stats.stale++;
      stats.lastMs = message.ms; stats.lastPackMs = message.packMs; stats.lastUnpackMs = (globalThis.performance?.now?.() ?? 0) - t0;
      onResult?.({ id: entry.id, keys: entry.keys, result, stale, ms: message.ms });
      return;
    }
    stats.failures++;
    const error = message.type === "fallback" ? new Error(`The planner result could not be transferred (${(message.unknown || []).join(", ")})`) : Object.assign(new Error(message.message || "The calculation failed"), { workerStack: message.stack || "" });
    onFailure?.({ id: entry.id, keys: entry.keys, stale, error, phase: message.type === "fallback" ? "fallback" : message.phase || "calculate" });
  });
  worker.addEventListener("error", (event) => { event?.preventDefault?.(); breakDown(event?.error || new Error(event?.message || "The planner worker failed")); });
  worker.addEventListener("messageerror", () => breakDown(new Error("A planner worker message could not be read")));

  /** Calculates `state` (copied now) as the latest request; `keys` are the caller's cache keys for it. Returns the request id, or null. */
  client.request = (state, keys) => {
    if (client.broken) return null;
    const entry = { id: ++seq, keys, state: clone(state) };
    latestId = entry.id;
    stats.requested++;
    if (!inFlight) post(entry);
    else { if (waiting) stats.dropped++; waiting = entry; }
    return client.broken ? null : entry.id;
  };
  /** Nothing outstanding is the latest any more (the state is answered elsewhere): the running result arrives stale, a waiting one is dropped. */
  client.cancel = () => {
    latestId = ++seq;
    if (waiting) { stats.dropped++; waiting = null; }
  };
  /** Whether the latest request has not been answered yet. */
  client.pending = () => Boolean((inFlight && inFlight.id === latestId) || (waiting && waiting.id === latestId));
  client.terminate = () => { client.broken = true; inFlight = waiting = null; try { worker.terminate(); } catch { /* gone */ } };
  return client;
}
