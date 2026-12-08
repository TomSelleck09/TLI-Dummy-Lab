// This planner's own build inside a Torch of Building ("TOB1:") code (user request 2026-12-06).
//
// The format notes (build-format.md §14) let a tool keep its own data under one top-level key named after the tool; Torch of
// Building carries unknown top-level keys through its own edits. "Copy Torch of Building code" (src/tob1-export.js) writes the
// build's compact code there, so a code made here and imported here again gives back exactly the same build (the compact code is
// verified to expand to the exact original code when made: src/build-code-compact.js).
//
// Because Torch of Building keeps the key through its own edits, the block also holds a hash of the Torch of Building part as it was
// written here (every top-level field but this key and `reported`, keys sorted). On import the embedded build is used only when that
// part is unchanged; a code changed in Torch of Building afterwards (its hash differs, or the block has none) is read from its Torch
// of Building part. The block is treated as untrusted: anything wrong with it means the Torch of Building part is read, never an error.
import { compactBuildCode, expandBuildCode } from "./build-code-compact.js";
import { decodePlannerState, encodePlannerState } from "./planner-state.js";
import { validatePlannerState } from "./state-validation.js";

/** The top-level key of the code's JSON that holds this planner's build. */
export const TOB1_TOOL_KEY = "tli_builder";
/** The block's layout version: { version: 1, code: "<this planner's build code, TLB4 / TLB3 / TLB2 or the original>", hash }. */
export const TOB1_TOOL_VERSION = 1;
// A planner code is read only up to the same size Import code takes (src/planner-state.js decodePlannerState: 250,000 characters).
const MAX_EMBEDDED_CODE_CHARS = 250000;
// Top-level fields outside the hash: this planner's own key, and Torch of Building's `reported` (its DPS snapshot, which it adds
// and drops itself: format notes §3).
const UNHASHED_FIELDS = new Set([TOB1_TOOL_KEY, "reported"]);

/** The Torch of Building part as one stable text: top-level fields but the unhashed ones, every object's keys sorted, as JSON. */
export function canonicalTob1Part(build) {
  const part = Object.fromEntries(Object.entries(build || {}).filter(([key]) => !UNHASHED_FIELDS.has(key)));
  return JSON.stringify(part, (_, value) => (value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value));
}

/** "fnv1a64:<16 hex>" of the canonical Torch of Building part (a change check, not a security measure). */
export function tob1PartHash(build) {
  const text = canonicalTob1Part(build);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n, mask = 0xffffffffffffffffn;
  for (const byte of new TextEncoder().encode(text)) hash = ((hash ^ BigInt(byte)) * prime) & mask;
  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

/** The block for a planner state and the Torch of Building part written beside it: { version, code, hash }. */
export async function embeddedPlannerBlock(state, formatPart = {}) {
  const original = encodePlannerState(state);
  let code = original;
  try { code = await compactBuildCode(original); } catch { code = original; }
  return { version: TOB1_TOOL_VERSION, code, hash: tob1PartHash(formatPart) };
}

/**
 * The planner state the code carries under TOB1_TOOL_KEY: null when the key is absent; { state } when it reads and the Torch of
 * Building part is unchanged; { changed: true } when that part was changed after the export (its hash differs or the block has
 * none); { error } (a short reason) when the block is there but does not read (wrong shape or version, a code that does not
 * expand, decode or validate).
 */
export async function restoreEmbeddedPlannerState(build) {
  if (!build || typeof build !== "object" || !Object.hasOwn(build, TOB1_TOOL_KEY)) return null;
  const block = build[TOB1_TOOL_KEY];
  if (!block || typeof block !== "object" || Array.isArray(block)) return { error: "its block is not an object" };
  if (block.version !== TOB1_TOOL_VERSION) return { error: `its block version ${JSON.stringify(block.version)} is not ${TOB1_TOOL_VERSION}` };
  if (typeof block.code !== "string" || !block.code.trim()) return { error: "its block has no build code" };
  if (block.code.length > MAX_EMBEDDED_CODE_CHARS) return { error: "its build code is too long" };
  if (typeof block.hash !== "string" || block.hash !== tob1PartHash(build)) return { changed: true };
  try {
    const original = await expandBuildCode(block.code);
    const state = decodePlannerState(original);
    validatePlannerState(state);
    return { state };
  } catch {
    return { error: "its build code could not be read" };
  }
}
