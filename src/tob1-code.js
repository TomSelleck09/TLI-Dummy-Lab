// Torch of Building share codes ("TOB1:"), read and written from that planner's published format notes (its
// docs/share-code-format.md and docs/build-format.md, read 2026-12-06). Written here from the notes only: none of that
// project's code or tables is used (it is GPL-3.0).
//
//   "TOB1:" + base64url, no "=" padding, of [JSON byte length: uint32 big-endian][zlib stream (RFC 1950) of the UTF-8 JSON]
//
// Limits, as the notes give them: the whole code at most 262,144 characters (tag included, whitespace removed; the format's
// MIT conformance set, tests/fixtures/tob1-conformance, gives the number), the declared length 1 byte to 16 MB, and the inflated
// JSON exactly the declared length. As the conformance set reads codes: "=" padding accepted, a dangling last base64 character
// dropped (as Qt does), bytes after the zlib stream ignored, the Adler-32 checked. Inflating stops as soon as the output passes the declared length. The JSON must be an object; a
// build also needs at least one of the build fields (TOB1_BUILD_FIELDS), so {"name":"x"} unpacks but is not a build.
//
// Async: the browser's DecompressionStream / CompressionStream "deflate" (the zlib format), node:zlib where a runtime
// lacks them (as src/build-code-compact.js does). Import code (src/app.js importBuildText) already awaits.
import { bytesToBase64Url } from "./build-code-compact.js";

export const TOB1_PREFIX = "TOB1:";
export const TOB1_MAX_CODE_CHARS = 256 * 1024;
export const TOB1_MAX_JSON_BYTES = 16 * 1024 * 1024;
/** A build object holds at least one of these top-level fields (the notes' list). */
export const TOB1_BUILD_FIELDS = Object.freeze(["skills", "items", "inventory", "equipped", "traits", "hero", "talents", "pactspirits", "slates", "hero_memories", "config", "character_level", "follower", "loadouts"]);

/** A refused code; `reason` is a plain English sentence for the user. */
export class Tob1CodeError extends Error {
  constructor(reason) { super(reason); this.name = "Tob1CodeError"; this.reason = reason; }
}
const refuse = (reason) => { throw new Tob1CodeError(reason); };

/** Whether the text (whitespace ignored) starts with the TOB1 tag. */
export const isTob1Code = (text) => typeof text === "string" && text.replace(/\s+/g, "").startsWith(TOB1_PREFIX);

function base64UrlBody(body) {
  const clean = body.replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]*$/.test(clean)) refuse("The code holds characters that are not base64url.");
  // A dangling last character holds fewer than 8 bits: dropped, as Qt's base64 reader (and so Torch of Building) does.
  const kept = clean.length % 4 === 1 ? clean.slice(0, -1) : clean;
  const padded = kept.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function streamSupports(Stream, format) {
  try { new Stream(format); return true; } catch { return false; }
}
async function readCapped(stream, limit, { keepOnError = false } = {}) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0, failed = null;
  for (;;) {
    let step;
    try { step = await reader.read(); }
    catch (error) { if (!keepOnError) throw error; failed = error; break; }
    const { done, value } = step;
    if (done) break;
    total += value.length;
    if (total > limit) { try { await reader.cancel(); } catch { /* already closed */ } return { over: true, total }; }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return failed ? { over: false, failed: true, bytes: out } : { over: false, bytes: out };
}
function adler32(bytes) {
  let a = 1, b = 0;
  for (let index = 0; index < bytes.length; index += 5552) {
    const end = Math.min(bytes.length, index + 5552);
    for (let at = index; at < end; at += 1) { a += bytes[at]; b += a; }
    a %= 65521; b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}
const inflateStream = (bytes, limit, options) => readCapped(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")), limit, options);
// The platform's "deflate" stream refuses bytes after the zlib stream's end, which the format ignores. When it fails with the whole
// output read, the stream's end is where a prefix inflates cleanly: it ends with the output's Adler-32, so only the places that hold
// those 4 bytes are tried, shortest first, at most TRAILING_TRIES of them (a prefix also checks its own checksum, so a bad checksum
// with the right one further on stays refused).
const TRAILING_TRIES = 16;
async function inflateWithTrailing(bytes, limit) {
  const first = await inflateStream(bytes, limit, { keepOnError: true });
  if (!first.failed) return first;
  const sum = adler32(first.bytes);
  const want = [sum >>> 24, (sum >>> 16) & 255, (sum >>> 8) & 255, sum & 255];
  let tries = 0;
  for (let end = 6; end < bytes.length && tries < TRAILING_TRIES; end += 1) {
    if (bytes[end - 4] !== want[0] || bytes[end - 3] !== want[1] || bytes[end - 2] !== want[2] || bytes[end - 1] !== want[3]) continue;
    tries += 1;
    const result = await inflateStream(bytes.subarray(0, end), limit, { keepOnError: true });
    if (!result.failed) return result;
  }
  refuse("The code's data could not be decompressed.");
}
/**
 * Inflates a zlib stream, stopping once the output passes `limit` bytes: { over } or { over: false, bytes }. Bytes after the stream's end
 * are ignored. `inflater` ("stream" | "zlib") picks a path for tests; by default the platform stream where there is one.
 */
async function inflateZlib(bytes, limit, inflater = null) {
  if (inflater !== "zlib" && typeof DecompressionStream === "function" && streamSupports(DecompressionStream, "deflate")) {
    try { return await inflateWithTrailing(bytes, limit); }
    catch (error) { if (error instanceof Tob1CodeError) throw error; refuse("The code's data could not be decompressed."); }
  }
  const zlib = await import("node:zlib");
  try { return { over: false, bytes: new Uint8Array(zlib.inflateSync(bytes, { maxOutputLength: limit + 1 })) }; }
  catch (error) {
    if (error?.code === "ERR_BUFFER_TOO_LARGE" || error instanceof RangeError) return { over: true };
    refuse("The code's data could not be decompressed.");
  }
}
async function deflateZlib(bytes) {
  if (typeof CompressionStream === "function" && streamSupports(CompressionStream, "deflate")) {
    const result = await readCapped(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate")), Number.MAX_SAFE_INTEGER);
    return result.bytes;
  }
  const zlib = await import("node:zlib");
  return new Uint8Array(zlib.deflateSync(bytes, { level: 9 }));
}

/** Unpacks a TOB1 code to its JSON object (no build-field check). Throws Tob1CodeError with the reason. */
export async function decodeTob1Json(text, { inflater = null } = {}) {
  if (typeof text !== "string") refuse("The code is not text.");
  const code = text.replace(/\s+/g, "");
  if (!code.startsWith(TOB1_PREFIX)) refuse("This is not a Torch of Building share code (it does not start with TOB1:).");
  if (code.length > TOB1_MAX_CODE_CHARS) refuse(`The code is longer than ${TOB1_MAX_CODE_CHARS.toLocaleString("en-US")} characters.`);
  const raw = base64UrlBody(code.slice(TOB1_PREFIX.length));
  if (raw.length < 6) refuse("The code is too short to hold a build.");
  const declared = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(0, false);
  if (declared < 1 || declared > TOB1_MAX_JSON_BYTES) refuse(`The code declares ${declared.toLocaleString("en-US")} bytes of build data; 1 byte to 16 MB is allowed.`);
  const inflated = await inflateZlib(raw.subarray(4), declared, inflater);
  if (inflated.over) refuse("The code's data is longer than its declared length.");
  if (inflated.bytes.length !== declared) refuse(`The code's data is ${inflated.bytes.length.toLocaleString("en-US")} bytes, not the declared ${declared.toLocaleString("en-US")}.`);
  let value;
  try { value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(inflated.bytes)); }
  catch { refuse("The code's data is not valid UTF-8 JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) refuse("The code's data is not a JSON object.");
  return value;
}

/** Whether a decoded object is a build (holds at least one build field). */
export const isTob1Build = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value) && TOB1_BUILD_FIELDS.some((field) => Object.hasOwn(value, field)));

/** Decodes a TOB1 code to its build object. Throws Tob1CodeError with the reason. */
export async function decodeTob1Build(text, options = {}) {
  const value = await decodeTob1Json(text, options);
  if (!isTob1Build(value)) refuse("The code holds no build: none of the build fields (skills, items, traits, talents, …) is in it.");
  return value;
}

/** Packs an object as a TOB1 code (for a later export). Round-trips through decodeTob1Json; bytes may differ from other encoders. */
export async function encodeTob1Build(build) {
  if (!build || typeof build !== "object" || Array.isArray(build)) throw new TypeError("A TOB1 build is a JSON object");
  const json = new TextEncoder().encode(JSON.stringify(build));
  if (json.length < 1 || json.length > TOB1_MAX_JSON_BYTES) throw new RangeError("The build JSON is outside the TOB1 size limit (1 byte to 16 MB)");
  const packed = await deflateZlib(json);
  const raw = new Uint8Array(4 + packed.length);
  new DataView(raw.buffer).setUint32(0, json.length, false);
  raw.set(packed, 4);
  const code = `${TOB1_PREFIX}${bytesToBase64Url(raw)}`;
  if (code.length > TOB1_MAX_CODE_CHARS) throw new RangeError(`The code would be longer than ${TOB1_MAX_CODE_CHARS} characters`);
  return code;
}
