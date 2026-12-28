// The main thread's side of the candidate calculations (src/damage-change-worker.js; 2026-12-27): a list of candidate states in, each one's Sustained out as it
// is known. Display only, in the background: nothing here calculates on the main thread, and without workers it does nothing (`available` false).
//
// One request at a time: a new one, or cancel(), drops the candidates still waiting. One a worker is already on runs to its end (stopping a worker costs its
// loaded modules), is not reported, and is kept, so a list that asks for it again has it at once. Jobs run in the given order; the handle can bring some
// forward (the rows on screen) and add more. Results are kept by content (src/state-patch.js createStateKeyer: the state without the unequipped gear, and the
// choices), the last `cacheSize` of them.
//
// Failures: a candidate that throws is reported as { key, error } and the rest go on. A worker that dies takes only its own candidate with it and is replaced,
// MAX_CRASHES times in a row at most. Workers that cannot load end it: `available` turns false and the open request is over.
import { calculatedState, createStateKeyer, statePatch } from "./state-patch.js";

const MAX_CRASHES = 3;
const moduleWorker = () => typeof Worker === "function" ? new Worker(new URL("./damage-change-worker.js", import.meta.url), { type: "module" }) : null;
/** Two workers where the planner's own worker and the page leave room for them. */
export const defaultPoolSize = () => (globalThis.navigator?.hardwareConcurrency || 0) >= 8 ? 2 : 1;

/**
 * @param {object} [options]
 * @param {() => Worker|null} [options.createWorker]
 * @param {number} [options.poolSize] workers at most; each starts when there is a candidate for it
 * @param {number} [options.idleMs] workers with nothing to do for this long are stopped (the next request starts new ones)
 * @param {number} [options.cacheSize] results kept
 */
export function createDamageChangeClient({ createWorker = moduleWorker, poolSize = defaultPoolSize(), idleMs = 120000, cacheSize = 600 } = {}) {
  let available = createWorker !== moduleWorker || typeof Worker === "function";
  let request = null, seq = 0, crashes = 0, idleTimer = null;
  const workers = new Set(); // { worker, ready, entry, bases }
  const results = new Map(); // cache key → { sustained }, least recently used first
  const stats = { requested: 0, posted: 0, cached: 0, errors: 0, started: 0, lastMs: null };

  const remember = (cacheKey, result) => { results.delete(cacheKey); results.set(cacheKey, result); while (results.size > cacheSize) results.delete(results.keys().next().value); };
  const recall = (cacheKey) => { const result = results.get(cacheKey); if (result) remember(cacheKey, result); return result; };
  const guarded = (call) => { try { call(); } catch (error) { globalThis.console?.error(error); } }; // a caller's error must not stop the queue

  const inFlight = () => [...workers].map((slot) => slot.entry).filter(Boolean);
  // The request's job `job` is answered. A job replaced by a later one with its key (add) is not reported.
  function answer(owner, job, result) {
    if (owner !== request || owner.jobs.get(job.key) !== job) return;
    owner.jobs.delete(job.key);
    guarded(() => owner.onResult?.({ key: job.key, ...result }));
  }
  function finish(owner, info = {}) {
    if (owner !== request || owner.over || owner.jobs.size) return;
    owner.over = true;
    guarded(() => owner.onDone?.({ failed: false, ...info }));
  }

  function stopIdle() { clearTimeout(idleTimer); idleTimer = null; }
  function startIdle() {
    stopIdle();
    if (!workers.size || inFlight().length) return;
    idleTimer = setTimeout(() => { for (const slot of [...workers]) drop(slot); }, idleMs);
    idleTimer?.unref?.(); // (Node: a waiting timer must not keep a test alive)
  }
  function drop(slot) { workers.delete(slot); try { slot.worker.terminate(); } catch { /* already gone */ } }
  function giveUp() {
    available = false;
    stopIdle();
    for (const slot of [...workers]) drop(slot);
    const owner = request;
    if (owner && !owner.over) { owner.jobs.clear(); owner.queue = []; finish(owner, { failed: true }); }
  }
  function crashed(slot, error) {
    if (!workers.has(slot)) return;
    const { entry, ready } = slot;
    drop(slot);
    crashes += 1;
    // A worker that never loaded: neither will the next one.
    if (!ready || crashes >= MAX_CRASHES) { giveUp(); return; }
    if (entry) { stats.errors += 1; for (const { owner, job } of entry.listeners) answer(owner, job, { error: String(error?.message || error || "The worker stopped") }); }
    pump();
  }

  function startWorker() {
    let worker = null;
    try { worker = createWorker(); } catch { worker = null; }
    if (!worker) { giveUp(); return null; }
    const slot = { worker, ready: false, entry: null, bases: new Set() };
    stats.started += 1;
    worker.addEventListener("message", (event) => {
      const message = event.data || {};
      if (message.type === "ready") { slot.ready = true; return; }
      if (message.type === "load-error") { slot.ready = false; crashed(slot, new Error(message.message)); return; }
      const entry = slot.entry;
      if (!entry || message.id !== entry.id) return;
      slot.entry = null;
      if (message.type === "result") {
        crashes = 0; stats.lastMs = message.ms;
        const result = { sustained: message.sustained };
        remember(entry.cacheKey, result);
        for (const { owner, job } of entry.listeners) answer(owner, job, result);
      } else {
        stats.errors += 1;
        for (const { owner, job } of entry.listeners) answer(owner, job, { error: message.message || "The calculation failed" });
      }
      pump();
    });
    worker.addEventListener("error", (event) => { event?.preventDefault?.(); crashed(slot, event?.error || event?.message); });
    worker.addEventListener("messageerror", () => crashed(slot, new Error("A worker message could not be read")));
    workers.add(slot);
    return slot;
  }

  // Every free worker takes the next waiting candidate. One whose state is known by now is answered, one a worker is on already waits for that result.
  function pump() {
    const owner = request;
    while (available && owner && owner === request && owner.queue.length) {
      const job = owner.queue[0];
      if (owner.jobs.get(job.key) !== job) { owner.queue.shift(); continue; }
      if (job.error) { owner.queue.shift(); stats.errors += 1; answer(owner, job, { error: job.error }); continue; } // its state could not be read
      const known = recall(job.cacheKey), running = known ? null : inFlight().find((entry) => entry.cacheKey === job.cacheKey);
      if (known || running) {
        owner.queue.shift();
        if (known) { stats.cached += 1; answer(owner, job, known); } else running.listeners.push({ owner, job });
        continue;
      }
      const slot = [...workers].find((item) => !item.entry) || (workers.size < poolSize ? startWorker() : null);
      if (!slot) break;
      owner.queue.shift();
      slot.entry = { id: ++seq, cacheKey: job.cacheKey, listeners: [{ owner, job }] };
      stats.posted += 1;
      try {
        if (!slot.bases.has(owner.baseId)) { slot.worker.postMessage({ type: "base", baseId: owner.baseId, state: owner.base, choices: owner.choices }); slot.bases.add(owner.baseId); }
        slot.worker.postMessage({ type: "job", id: slot.entry.id, baseId: owner.baseId, patch: job.patch });
      } catch (error) { crashed(slot, error); }
    }
    if (owner && owner === request) finish(owner);
    if (inFlight().length) stopIdle(); else startIdle();
  }

  // The states are read (their key and what they change) and copied now: the live build is edited in place afterwards.
  function prepare(owner, jobs) {
    const keyOf = createStateKeyer(), same = new Map();
    return jobs.map(({ key, state }) => {
      try { return { key, cacheKey: `${keyOf(state)}|${owner.choicesKey}`, patch: structuredClone(statePatch(owner.live || owner.base, state, same)) }; }
      catch (error) { return { key, error: String(error?.message || error) }; }
    });
  }
  function enqueue(owner, jobs, first) {
    stats.requested += jobs.length;
    for (const job of jobs) owner.jobs.set(job.key, job);
    owner.queue = first ? [...jobs, ...owner.queue] : [...owner.queue, ...jobs];
    owner.over = false;
    // (After the caller has its handle.)
    queueMicrotask(() => { if (owner === request) pump(); });
  }

  return {
    get available() { return available; },
    stats,
    /**
     * Calculates `jobs` [{ key, state }] in order, in the background, in place of the request before it.
     * `choices`: settledChoices of the shown result (src/planner.js), whose groups are not compared again; a label left out of its `groups` is. Null compares
     * every choice for each candidate, as the planner does (several times slower).
     * `base`: the open build's state, which the candidates share most of (default: the first job's).
     * `onResult` gets { key, sustained } (null: no figure) or { key, error } once per key; `onDone` gets { failed } when none is left (again after an add).
     * Neither is called before the handle is returned, nor after cancel() or a newer request.
     */
    request(jobs = [], { choices = null, base = null, onResult, onDone } = {}) {
      const idle = { cancel() {}, prioritize() {}, add() {}, pending: () => 0 };
      if (!available) return idle;
      const live = base || jobs[0]?.state || null;
      const owner = request = { baseId: ++seq, live, base: live && structuredClone(calculatedState(live)), choices: choices && structuredClone(choices), choicesKey: JSON.stringify(choices), jobs: new Map(), queue: [], over: false, onResult, onDone };
      if (live) enqueue(owner, prepare(owner, jobs), false);
      else queueMicrotask(() => finish(owner));
      owner.live = null;
      return {
        /** Drops the waiting candidates; nothing more is reported. */
        cancel() { if (owner === request) { request = null; owner.queue = []; owner.jobs.clear(); if (!inFlight().length) startIdle(); } },
        /** These keys next, in this order (keys already answered or running are passed over). */
        prioritize(keys) {
          const rank = new Map([...keys].map((key, index) => [key, index])), at = (job) => rank.get(job.key) ?? Infinity;
          owner.queue = [...owner.queue.filter((job) => rank.has(job.key)).sort((a, b) => at(a) - at(b)), ...owner.queue.filter((job) => !rank.has(job.key))];
        },
        /** More candidates for the same build and choices, last or (`first`) next. A key still open is replaced. */
        add(more = [], { first = false } = {}) {
          if (owner !== request || !available || !more.length) return;
          if (!owner.base) owner.base = structuredClone(calculatedState(more[0].state));
          enqueue(owner, prepare(owner, more), first);
        },
        /** How many candidates have no answer yet. */
        pending: () => (owner === request ? owner.jobs.size : 0)
      };
    },
    /** The kept result { sustained } of a state under `choices`, or null, without calculating. */
    peek(state, choices = null) { return available ? recall(`${createStateKeyer()(state)}|${JSON.stringify(choices)}`) || null : null; },
    /** Drops the open request, as its handle's cancel (the build changed). */
    cancel() { if (request) { request.queue = []; request.jobs.clear(); request = null; if (!inFlight().length) startIdle(); } },
    /** Stops the workers. The client stays usable: a new request starts new ones. */
    terminate() { this.cancel(); stopIdle(); for (const slot of [...workers]) drop(slot); }
  };
}
