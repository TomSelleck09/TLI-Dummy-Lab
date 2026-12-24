// Sending a feedback report straight to the report helper (a Cloudflare Worker, report-worker/), which posts it as a
// GitHub issue, so the player needs no GitHub account. The dialog (src/feedback-dialog.js) falls back to the pre-filled
// GitHub form (src/feedback-dialog-model.js feedbackSubmission) on any failure. Everything here but sendDirectReport is
// pure; sendDirectReport takes its fetch and timers as arguments so tests need no network.
//
// Contract: POST `${endpoint}/report`, JSON { form, title, fields: { <fieldId>: string }, buildCode?, installId,
// plannerVersion?, website: "" }. Replies 200 { ok: true, url, number }, else { ok: false, error, message, retryAfter? }.
// With images (2026-12-20) the same JSON goes as the "report" part of a multipart/form-data body, each image (already
// shrunk, src/feedback-images.js) as an "image" part; a helper without image storage, or past its daily image cap, replies
// images_unavailable / images_limited before posting anything (IMAGE_REFUSALS), and the dialog then sends the text alone.
import { INGAME_CODE_CARRIER, INGAME_CODE_FIELD, INGAME_CODE_LABEL } from "./feedback-forms.js";
import { REPORT_ENDPOINT } from "./feedback-links.js";
import { BUILD_CODE_FIELD, TITLE_FIELD, buildCodeIncluded, completeIssueTitle, defaultIssueTitle, feedbackForm } from "./feedback-dialog-model.js";
import { t } from "./i18n.js";

/** localStorage key of this install's random id (sent with each report so the helper can rate-limit per install). */
export const INSTALL_ID_KEY = "tli-builder:report-install-id:v1";
/** How long a direct send may take before the dialog falls back to GitHub. */
export const DIRECT_SEND_TIMEOUT_MS = 15000;
/** How long a send with images may take (several megabytes on a slow connection). */
export const DIRECT_SEND_IMAGES_TIMEOUT_MS = 60000;
/**
 * The helper's error codes that refuse only the images: the report can be sent again without them. bad_content_type is a
 * helper from before images (it takes JSON only); every one of these is returned before anything is posted.
 */
export const IMAGE_REFUSALS = Object.freeze(["images_unavailable", "images_limited", "bad_content_type"]);
/** The address parameter that points a local check at a stub helper. */
export const ENDPOINT_PARAM = "report-endpoint";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * The helper's base URL, "" when direct sending is off. An explicit `override` (tests, the desktop app) wins as given;
 * else "?report-endpoint=<url>" in the address when it is an http(s) URL on localhost (a shared link cannot point reports
 * at another server); else REPORT_ENDPOINT.
 */
export function resolveReportEndpoint({ override, search = "", fallback = REPORT_ENDPOINT } = {}) {
  if (typeof override === "string") return override.trim().replace(/\/+$/, "");
  let fromAddress = "";
  try { fromAddress = new URLSearchParams(search || "").get(ENDPOINT_PARAM) || ""; } catch { fromAddress = ""; }
  if (fromAddress) {
    try {
      const url = new URL(fromAddress);
      if (/^https?:$/.test(url.protocol) && LOCAL_HOSTS.has(url.hostname)) return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
    } catch { /* not a URL: ignored */ }
  }
  return String(fallback || "").trim().replace(/\/+$/, "");
}

function randomId(cryptoObject) {
  try { if (typeof cryptoObject?.randomUUID === "function") return cryptoObject.randomUUID(); } catch { /* insecure context */ }
  const bytes = new Uint8Array(16);
  try { cryptoObject.getRandomValues(bytes); } catch { for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256); }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** This install's id: read from storage, else made (crypto.randomUUID, else random bytes) and kept. Never throws. */
export function reportInstallId(storage, cryptoObject = globalThis.crypto) {
  try {
    const saved = storage?.getItem(INSTALL_ID_KEY);
    if (typeof saved === "string" && /^[\w-]{8,64}$/.test(saved)) return saved;
  } catch { /* storage blocked */ }
  const id = randomId(cryptoObject);
  try { storage?.setItem(INSTALL_ID_KEY, id); } catch { /* kept for this send only */ }
  return id;
}

/**
 * The JSON the helper takes. values: the dialog's values (prefills included); options: { context, buildCode (the original
 * code), compactCode, includeBuildCode, installId, plannerVersion }. Every form field but the build code goes in `fields`
 * as the player left it (no length or whitespace trimming; a dropdown value outside its options as ""), empty ones too;
 * the title is the one the GitHub link would carry; the build code (compact, else the original) only in `buildCode`.
 */
export function directReportPayload(formKey, values = {}, options = {}) {
  const form = feedbackForm(formKey);
  const context = options.context || {};
  const title = completeIssueTitle(formKey, options.title ?? values[TITLE_FIELD] ?? defaultIssueTitle(formKey, values, context), values, context);
  const fields = {};
  for (const field of form.fields) {
    if (field.id === BUILD_CODE_FIELD) continue;
    const value = values[field.id];
    fields[field.id] = field.type === "dropdown" && !field.options.includes(value) ? "" : String(value ?? "");
  }
  // The deployed worker does not know this field: its value leads one it does (src/feedback-forms.js INGAME_CODE_CARRIER).
  const ingameCode = (fields[INGAME_CODE_FIELD] || "").trim(), carrier = INGAME_CODE_CARRIER[formKey];
  delete fields[INGAME_CODE_FIELD];
  if (ingameCode && carrier) fields[carrier] = [`${INGAME_CODE_LABEL}: ${ingameCode}`, fields[carrier]].filter(Boolean).join("\n\n");
  const payload = { form: formKey, title, fields };
  if (buildCodeIncluded(formKey, options)) payload.buildCode = String(options.compactCode || "") || String(options.buildCode || "");
  payload.installId = String(options.installId || "");
  if (options.plannerVersion) payload.plannerVersion = String(options.plannerVersion);
  payload.website = "";
  return payload;
}

/** The request body: the JSON alone, or with images a FormData of the JSON ("report") and each image ("image"). */
export function directRequestBody(payload, images = []) {
  if (!images.length) return { headers: { "content-type": "application/json" }, body: JSON.stringify(payload) };
  const form = new FormData();
  form.append("report", JSON.stringify(payload));
  images.forEach((blob, index) => {
    const ext = blob.type === "image/png" ? "png" : blob.type === "image/jpeg" ? "jpg" : "webp";
    form.append("image", blob, `image-${index + 1}.${ext}`);
  });
  // No content-type header: the browser writes the multipart boundary itself.
  return { headers: {}, body: form };
}

/**
 * POSTs the payload (with options.images, as multipart/form-data). Resolves { ok: true, url, number } or { ok: false, kind, status?, error?, message?, retryAfter? },
 * kind "timeout" (no full reply within timeoutMs, body included), "network", "reply" (a non-ok or unreadable reply) or
 * "aborted" (the caller's signal). Never rejects.
 */
export async function sendDirectReport(endpoint, payload, { fetchImpl = globalThis.fetch, timeoutMs = DIRECT_SEND_TIMEOUT_MS, signal, setTimer = setTimeout, clearTimer = clearTimeout, images = [] } = {}) {
  if (typeof fetchImpl !== "function") return { ok: false, kind: "network" };
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (signal) { if (signal.aborted) return { ok: false, kind: "aborted" }; signal.addEventListener("abort", onAbort, { once: true }); }
  const timer = setTimer(() => { timedOut = true; controller.abort(); }, timeoutMs);
  // The timeout also covers a fetch that ignores the signal.
  const expired = new Promise((resolve) => controller.signal.addEventListener("abort", () => resolve(null), { once: true }));
  try {
    const read = (async () => {
      const request = directRequestBody(payload, images);
      const response = await fetchImpl(`${String(endpoint).replace(/\/+$/, "")}/report`, { method: "POST", headers: request.headers, body: request.body, signal: controller.signal });
      let body = null;
      try { body = await response.json(); } catch { body = null; }
      return { response, body };
    })();
    read.catch(() => {});
    const outcome = await Promise.race([read, expired]);
    if (!outcome) return timedOut ? { ok: false, kind: "timeout" } : { ok: false, kind: "aborted" };
    const { response, body } = outcome;
    const status = Number(response?.status) || 0;
    if (status === 200 && body && body.ok === true && typeof body.url === "string") return { ok: true, url: body.url, number: Number(body.number) || null };
    const failure = { ok: false, kind: "reply", status };
    if (body && typeof body === "object") {
      if (typeof body.error === "string") failure.error = body.error;
      if (typeof body.message === "string") failure.message = body.message;
      if (body.retryAfter != null) failure.retryAfter = body.retryAfter;
    }
    return failure;
  } catch {
    if (timedOut) return { ok: false, kind: "timeout" };
    if (signal?.aborted) return { ok: false, kind: "aborted" };
    return { ok: false, kind: "network" };
  } finally {
    clearTimer(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

const shortText = (text, max = 160) => {
  const list = Array.from(String(text).replace(/\s+/g, " ").trim());
  return list.length <= max ? list.join("") : `${list.slice(0, max - 1).join("")}…`;
};

/** The inline message the dialog shows when a direct send failed (a failed sendDirectReport result). */
export function directFailureMessage(result = {}, { timeoutMs = DIRECT_SEND_TIMEOUT_MS } = {}) {
  if (result.status === 429) return t("You've sent several reports today. Click Open on GitHub to send it there.");
  let reason;
  if (result.kind === "timeout") reason = timeoutMs === DIRECT_SEND_TIMEOUT_MS ? t("no reply in 15 s") : t("no reply in {seconds} s", { seconds: Math.round(timeoutMs / 1000) });
  else if (result.kind === "network") reason = t("no connection");
  else if (result.message) reason = shortText(result.message);
  else if (result.status) reason = `HTTP ${result.status}`;
  else reason = t("unexpected reply");
  return t("Couldn't send it directly ({reason}). Click Open on GitHub to send it there.", { reason });
}

/** The issue link the success view shows: only an https://github.com/ address (the reply is not trusted), else "". */
export function safeIssueUrl(url) {
  try {
    const parsed = new URL(String(url));
    return parsed.protocol === "https:" && parsed.hostname === "github.com" ? parsed.href : "";
  } catch { return ""; }
}
