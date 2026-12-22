// Who reads which planner while the planner Web Worker calculates a newer state (coordinator decision 2026-12-15; src/app.js,
// src/planner-worker-client.js). Nothing calculates on the main thread meanwhile:
//   (b) display readers (tooltips, hovers, searches, the immediate render of the open tab) read the stand-in for the new state: its structure
//       with the figures on screen (src/stand-in-planner.js; 2026-12-22; until then the result on screen itself);
//   (a) an edit that needs only state-derived data computes it from the state (the equipped items: stateEquipmentItems);
//   (c) an edit whose new state depends on a calculated value waits for the current state's result (createEditQueue), then runs, in order,
//       as a click during a synchronous calculation used to run after it.
import { applyEquipmentOverrides } from "./engine.js";
import { normalizePlannerState } from "./planner-state.js";

/**
 * The planner a reader outside a render pass gets: the render pass's; else, while the worker calculates, the kept result of the current
 * state (`peek`, which answers with the stand-in when none is kept) or the one on screen (never a new calculation); else the cache's (which calculates on a miss, as before the worker).
 */
export function readerPlanner({ renderPass = null, calculating = false, shown = null, peek, calculate }) {
  if (renderPass) return renderPass;
  if (calculating && shown) return peek() ?? shown;
  return calculate();
}

/**
 * Class a: the equipped items an edit reads, from the state. src/planner.js's equipment.allItems is applyEquipmentOverrides(the captured
 * gear, the normalized state's overrides) with each item's inactive core lines added, which no edit reads (tests/planner-readers.test.js
 * compares the two on every fixture).
 */
export function stateEquipmentItems(state, baselineItems) {
  return applyEquipmentOverrides(baselineItems, normalizePlannerState(state).equipmentOverrides);
}

/** Class c: edits queued while `isCalculating()`, run in order once it is false; an edit that starts a new calculation stops the run. */
export function createEditQueue(isCalculating, { onError = (error) => console.error(error) } = {}) {
  const queue = [];
  return {
    /** Queues `action` and returns true while calculating; returns false (the caller runs it now) otherwise. */
    defer(action) {
      if (!isCalculating()) return false;
      queue.push(action);
      return true;
    },
    run() {
      while (queue.length && !isCalculating()) {
        const action = queue.shift();
        try { action(); } catch (error) { onError(error); }
      }
    },
    get size() { return queue.length; }
  };
}
