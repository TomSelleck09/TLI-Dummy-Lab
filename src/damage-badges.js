// How much an affix, an item … would change the build's Sustained, on every place that shows it (2026-12-27; design research/damage-change-mockup-2026-12-27/):
// the viewer's settings, the known figures of the open build and which place's candidates the background client (src/damage-change-client.js) works on.
// No DOM and no planner here: src/app.js hands in the finished build and draws, src/damage-badge-view.js has the markup.
//
// A place is a `surface`: it says which candidates it shows ({ id, state }) and is told when one is known. `id` names the candidate within the build (what
// it wears or takes, candidateIds below), so the same candidate is calculated once however often its row is drawn. One surface is worked on at a time, the
// one with the highest priority that has something open; when it closes, the next one goes on where it was.
//
// The build is a finished planner result's ({ key, state, choices, before }), null while a newer one is calculated: nothing is requested then and every
// value reads as waiting. `key` is the same for the same build, so values stay known when an edit is undone.
import { relativeChange } from "./damage-change.js";
import { createStateKeyer } from "./state-patch.js";

export const DAMAGE_SETTINGS_KEY = "tli-builder:damage-change:v1";
export const DAMAGE_SORTS = ["damage", "game"];
export const ROLL_DELAY = 400; // after the last movement of a roll slider
export const EDIT_DELAY = 60; // after any other edit: one pick is several events
export const HOVER_DELAY = 150; // after the pointer came to rest on something with a hover text
export const BUILD_DELAY = 300; // after a new build's result
export const NOT_POSSIBLE = "not possible"; // the value of a candidate the app refuses: { error: NOT_POSSIBLE }

const readSettings = (storage) => { try { const saved = JSON.parse(storage?.getItem(DAMAGE_SETTINGS_KEY) || "{}"); return saved && typeof saved === "object" ? saved : {}; } catch { return {}; } };

/** What a candidate changes: relativeChange, and 0 where the build deals nothing before and after. */
export const damageChange = (before, after) => before === 0 && after === 0 ? 0 : relativeChange(before, after);

/**
 * Whether the planner reads a line through what the build wears (a gain, a trigger, …), so that its status on a build without it is "Not modeled" and says
 * nothing. By the wording: of the 36 legendary lines so marked on the default build 24 are read once worn, and 23 of them match; 7 of the 12 that stay
 * unread match too and show 0%.
 */
export const readOnceWorn = (text) => /\bgains?\b|\btriggers?\b|\+\d+ Beams?\b|\bbase main stat\b|\bfor every 1 level|\bBonuses to Max Stacks\b/i.test(text);

/** A function naming candidates by content: idOf("item", { slot, item }). Make one per list (it remembers the records it has read). */
export function candidateIds() {
  const keyOf = createStateKeyer();
  return (kind, content) => `${kind}${keyOf(content)}`;
}

/**
 * @param {object} options
 * @param {object} options.client createDamageChangeClient()
 * @param {Storage|null} [options.storage] the viewer's settings
 * @param {() => boolean} [options.phone] the phone layout: off there until the viewer turns it on
 * @param {() => boolean} [options.paused] nothing may be calculated (safe mode)
 * @param {() => void} [options.onSettings] on / off, the sort order or the availability changed
 */
export function createDamageBadges({ client, storage = null, phone = () => false, paused = () => false, onSettings = () => {}, setTimer = setTimeout, clearTimer = clearTimeout, keep = 4 } = {}) {
  let settings = readSettings(storage), build = null, timer = null, settling = false, current = null; // current: { surface, handle, open: Set of ids }
  const surfaces = [], known = new Map(); // build key → (id → { sustained } | { error }), the last `keep` builds
  const stats = { requests: 0, results: 0 };

  const available = () => Boolean(client?.available) && !paused();
  const on = () => available() && (typeof settings.on === "boolean" ? settings.on : !phone()); // the crafting dialogs
  const listed = () => available() && (!phone() || on()); // the inventories and hover texts: always, but on a phone with the setting (user request 2026-12-27)
  const shows = (surface) => (surface.listed ? listed() : on());
  const store = (patch) => { settings = { ...settings, ...patch }; try { storage?.setItem(DAMAGE_SETTINGS_KEY, JSON.stringify(settings)); } catch { /* kept for this visit */ } };
  const recall = (id) => build?.known.get(id);
  function knownOf(key) { const values = known.get(key) || new Map(); known.delete(key); known.set(key, values); while (known.size > keep) known.delete(known.keys().next().value); return values; }
  const missing = (surface) => { const seen = new Set(); return (surface.jobs || []).filter((job) => !seen.has(job.id) && seen.add(job.id) && !recall(job.id)); };

  function stop() { const running = current; current = null; running?.handle.cancel(); }
  // (A place drawn again within a new build's moment does not cut it short.)
  function schedule(delay) { if (settling) return; clearTimer(timer); timer = setTimer(() => { timer = null; settling = false; run(); }, delay); }
  function unschedule() { clearTimer(timer); timer = null; settling = false; }
  const top = () => surfaces.filter((surface) => surface.jobs && shows(surface)).sort((a, b) => b.priority - a.priority)[0] || null;
  const firstOf = (surface) => { try { return surface.first?.() || []; } catch { return []; } };

  function run() {
    const surface = build ? top() : null;
    if (!surface) { stop(); return; }
    const wanted = missing(surface);
    if (current?.surface === surface && current.build === build && wanted.every((job) => current.open.has(job.id))) { prioritize(surface); return; }
    stop();
    if (!wanted.length) return;
    const owner = { surface, build, open: new Set() }, jobs = [], impossible = [];
    const rank = new Map(firstOf(surface).map((id, index) => [id, index])), at = (job) => rank.get(job.id) ?? Infinity;
    for (const job of [...wanted].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)))) {
      let state = null;
      try { state = job.state(build.state); } catch (error) { globalThis.console?.error(error); }
      if (state) { jobs.push({ key: job.id, state }); owner.open.add(job.id); } else { build.known.set(job.id, { error: NOT_POSSIBLE }); impossible.push(job.id); }
    }
    if (jobs.length) {
      current = owner; stats.requests += 1;
      owner.handle = client.request(jobs, {
        base: build.state, choices: build.choices,
        onResult({ key, sustained, error }) {
          owner.open.delete(key); stats.results += 1;
          owner.build.known.set(key, error ? { error } : { sustained });
          if (current === owner) surface.changed([key]);
        },
        onDone({ failed } = {}) { if (current === owner) current = null; if (failed || !client.available) { stop(); onSettings(); } }
      });
    }
    if (impossible.length) surface.changed(impossible);
  }
  function prioritize(surface) { if (current?.surface === surface && current.handle) current.handle.prioritize(firstOf(surface)); }

  return {
    stats,
    /** Whether the feature exists here at all (workers); the toggles show only then. */
    get available() { return available(); },
    get on() { return on(); },
    get listed() { return listed(); },
    get sort() { return DAMAGE_SORTS.includes(settings.sort) ? settings.sort : DAMAGE_SORTS[0]; },
    get build() { return build; },
    setOn(value) { store({ on: Boolean(value) }); if (current && !shows(current.surface)) stop(); schedule(0); onSettings(); },
    setSort(value) { if (!DAMAGE_SORTS.includes(value) || value === this.sort) return; store({ sort: value }); onSettings(); },
    /** The finished build { key, state, choices, before }, or null while a newer one is calculated. */
    setBuild(next) {
      if (next && build && next.key === build.key) return;
      const had = build; unschedule(); build = next ? { ...next, known: knownOf(next.key) } : null;
      if (!build) { stop(); if (had) for (const surface of surfaces) if (surface.jobs) surface.changed(null); return; }
      schedule(BUILD_DELAY); settling = true;
      for (const surface of surfaces) if (surface.jobs) surface.changed(null);
    },
    /** What is known of a candidate: { waiting: true }, { sustained } or { error }. */
    value(id) { return recall(id) || { waiting: true }; },
    /**
     * A place that shows changes. `changed(ids)`: these are known now (null: read all again); `first()`: the ids to calculate first (what is on screen).
     * `listed`: an inventory or a hover text, shown whatever the setting says except on a phone.
     * `show(jobs, { delay })` gives its candidates [{ id, state: (buildState) => candidate state or null }] in order; `show(null)` closes it.
     */
    surface({ name = "", priority = 0, listed: always = false, changed = () => {}, first = null } = {}) {
      const surface = { name, priority, listed: always, changed, first, jobs: null };
      surfaces.push(surface);
      return {
        show(jobs, { delay = EDIT_DELAY } = {}) {
          const was = surface.jobs;
          surface.jobs = jobs || null;
          if (!jobs) { if (was) { if (current?.surface === surface) stop(); if (build) schedule(0); } return; }
          if (!build || top() !== surface) return;
          const wanted = missing(surface), running = current?.surface === surface && current.build === build;
          if (running && wanted.every((job) => current.open.has(job.id))) return; // still the same work, or less of it
          if (running) stop(); // what it works on is out of date
          if (wanted.length) schedule(delay);
        },
        /** What is on screen moved (a scroll): those candidates next. */
        prioritize() { prioritize(surface); },
        get shown() { return Boolean(surface.jobs); }
      };
    }
  };
}

const NOTHING = 0.0005; // shown as 0% (src/damage-change.js formatDamageChange)
/** A list with more rows than this is a long one: it starts in the game's order, with figures for the rows on screen only. */
export const LONG_LIST = 60;
/**
 * The order of a list of rows by their change. The list stays as the game has it until every row is known, is sorted once, and then stays put whatever its
 * values do, until the list is another one (`key`) or the user turns to it again (resort): rows never move under the pointer.
 */
export function createListOrder() {
  let key = null, order = null, place = null, picked = false;
  return {
    /**
     * The sort a list shows, given the viewer's (`sort`): a `long` one starts in the game's order whatever that is, until Damage is pressed on it (pick).
     * That lasts while it is the same list: `place` names it without its search text. The game's order it starts with is never the viewer's setting.
     */
    sortOf({ place: at, long, sort }) { if (at !== place) { place = at; picked = false; } return long && !picked ? "game" : sort; },
    /** A sort button above this list was pressed. */
    pick(sort) { picked = sort === "damage"; },
    /** The list closed: it starts afresh. */
    leave() { place = null; picked = false; order = null; },
    /** Sort again at the next arrange: the user chose the slot or the tab. */
    resort() { order = null; },
    /**
     * The row ids in the order to show. rows: [{ id, change, group }] in game order: `change` a number, null (unknown) or undefined (waiting); `group` keeps
     * rows apart, lowest first (0: with a value, higher: on the item, not selectable). sort: "damage" | "game".
     */
    arrange({ key: listKey, rows, sort }) {
      if (listKey !== key) { key = listKey; order = null; }
      const ids = rows.map((row) => row.id);
      if (sort !== "damage") { order = null; return ids; }
      if (!order && rows.every((row) => (row.group || 0) > 0 || row.change !== undefined)) {
        const value = (row) => (row.change === null || row.change === undefined ? null : Math.abs(row.change) < NOTHING ? 0 : row.change);
        const rank = (row) => [row.group || 0, value(row) === null ? 1 : 0, -(value(row) ?? 0)];
        order = rows.map((row, index) => ({ id: row.id, rank: [...rank(row), index] })).sort((a, b) => { for (let i = 0; i < a.rank.length; i += 1) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i]; return 0; }).map((row) => row.id);
      }
      if (!order) return ids;
      const place = new Map(order.map((id, index) => [id, index]));
      return ids.map((id, index) => ({ id, at: place.get(id) ?? order.length + index })).sort((a, b) => a.at - b.at).map((row) => row.id);
    }
  };
}
