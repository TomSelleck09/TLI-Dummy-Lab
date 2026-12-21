// Images attached to a feedback report (src/feedback-dialog.js; 2026-12-20). Every image is re-encoded in the browser
// before it is sent: drawn onto a canvas with its longest side at most MAX_IMAGE_SIDE px, exported as WebP at quality 0.85
// (JPEG when the browser cannot export WebP), the quality lowered in steps while the file is over MAX_IMAGE_BYTES. The
// re-encode also drops EXIF data (camera, location). The report worker (report-worker/worker.js) checks the bytes again.
// shrinkImage takes its renderer as a dependency, so the size-stepping logic is tested in Node with a fake renderer.
import { escapeHtml } from "./html.js";
import { t } from "./i18n.js";

/** At most this many images per report (the worker refuses more). */
export const MAX_REPORT_IMAGES = 3;
/** Each image's size after shrinking, at most (the worker refuses larger). */
export const MAX_IMAGE_BYTES = 1536 * 1024;
/** The longest side after shrinking, px. */
export const MAX_IMAGE_SIDE = 1920;
/** The types the file picker, paste and drop accept. */
export const ACCEPTED_IMAGE_TYPES = Object.freeze(["image/png", "image/jpeg", "image/webp"]);
/** Export qualities tried in order until the image fits MAX_IMAGE_BYTES. */
export const IMAGE_QUALITIES = Object.freeze([0.85, 0.75, 0.65, 0.55, 0.45, 0.35]);

/** The size an image is drawn at: its own when it fits maxSide, else scaled so its longest side is maxSide. */
export function fittedSize(width, height, maxSide = MAX_IMAGE_SIDE) {
  const w = Math.max(1, Math.round(Number(width) || 1));
  const h = Math.max(1, Math.round(Number(height) || 1));
  const scale = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

const canvasBlob = (canvas, type, quality) => (typeof canvas.convertToBlob === "function"
  ? canvas.convertToBlob({ type, quality }).catch(() => null)
  : new Promise((resolve) => { try { canvas.toBlob((blob) => resolve(blob), type, quality); } catch { resolve(null); } }));

function makeCanvas(width, height) {
  if (typeof globalThis.document?.createElement === "function") {
    const canvas = globalThis.document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    return canvas;
  }
  return new globalThis.OffscreenCanvas(width, height);
}

/**
 * The browser renderer: decodes the file (createImageBitmap applies the EXIF orientation), draws it at the fitted size and
 * returns { width, height, encode(type, quality) → Promise<Blob|null> }. JPEG is drawn on white (it has no transparency).
 */
export async function browserImageRenderer(file, { maxSide = MAX_IMAGE_SIDE } = {}) {
  const bitmap = await globalThis.createImageBitmap(file);
  const { width, height } = fittedSize(bitmap.width, bitmap.height, maxSide);
  const draw = (background) => {
    const canvas = makeCanvas(width, height);
    const context = canvas.getContext("2d");
    if (background) { context.fillStyle = background; context.fillRect(0, 0, width, height); }
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  };
  const plain = draw("");
  let white = null;
  return {
    width,
    height,
    encode(type, quality) {
      if (type === "image/jpeg") { white ||= draw("#fff"); return canvasBlob(white, type, quality); }
      return canvasBlob(plain, type, quality);
    },
    close() { try { bitmap.close?.(); } catch { /* already closed */ } }
  };
}

/**
 * Shrinks one image file. Resolves { ok: true, blob, type, width, height } or { ok: false, reason } with reason "type" (not
 * PNG, JPEG or WebP), "unreadable" (could not be decoded or encoded) or "too_large" (over maxBytes at the lowest quality).
 * WebP first; a browser that cannot export WebP hands back another type (or nothing), and JPEG is used from then on.
 */
export async function shrinkImage(file, { render = browserImageRenderer, maxBytes = MAX_IMAGE_BYTES, maxSide = MAX_IMAGE_SIDE, qualities = IMAGE_QUALITIES } = {}) {
  if (!file || !ACCEPTED_IMAGE_TYPES.includes(String(file.type || "").toLowerCase())) return { ok: false, reason: "type" };
  let canvas;
  try { canvas = await render(file, { maxSide }); } catch { return { ok: false, reason: "unreadable" }; }
  if (!canvas || typeof canvas.encode !== "function") return { ok: false, reason: "unreadable" };
  let type = "image/webp";
  let encoded = false;
  try {
    for (const quality of qualities) {
      let blob = await canvas.encode(type, quality);
      if (type === "image/webp" && (!blob || blob.type !== "image/webp")) {
        type = "image/jpeg";
        blob = await canvas.encode(type, quality);
      }
      if (!blob || !blob.size || blob.type !== type) continue;
      encoded = true;
      if (blob.size <= maxBytes) return { ok: true, blob, type, width: canvas.width, height: canvas.height };
    }
  } catch {
    return { ok: false, reason: "unreadable" };
  } finally {
    canvas.close?.();
  }
  return { ok: false, reason: encoded ? "too_large" : "unreadable" };
}

/** The files to process now and whether some were left out: room = MAX_REPORT_IMAGES − attached − still shrinking. */
export function imagesToAdd(files, attached = 0, pending = 0, max = MAX_REPORT_IMAGES) {
  const list = [...(files || [])];
  const room = Math.max(0, max - attached - pending);
  return { take: list.slice(0, room), overflow: list.length > room };
}

/** The image files in a paste or a drop (DataTransfer.files or .items), or []. */
export function imageFilesFrom(transfer) {
  if (!transfer) return [];
  const files = [...(transfer.files || [])];
  if (!files.length && transfer.items) {
    for (const item of transfer.items) if (item.kind === "file") { const file = item.getAsFile?.(); if (file) files.push(file); }
  }
  return files.filter((file) => String(file?.type || "").startsWith("image/"));
}

/** The inline message for a file that could not be attached. */
export function imageErrorMessage(reason, name = "") {
  const label = String(name || "").trim() || t("This image");
  if (reason === "type") return t("{name}: only PNG, JPEG or WebP images can be attached.", { name: label });
  if (reason === "too_large") return t("{name} is still over 1.5 MB after shrinking.", { name: label });
  if (reason === "limit") return t("You can attach up to 3 images.");
  return t("{name} could not be read.", { name: label });
}

/** The thumbnails (pure): one item per attached image with its × button. images: [{ url }]. */
export function imageThumbsMarkup(images = []) {
  return images.map((image, index) => {
    const n = index + 1;
    return `<li class="feedback-thumb"><img src="${escapeHtml(image.url)}" alt="${escapeHtml(t("Image {n}", { n }))}"><button type="button" class="feedback-thumb-remove" data-feedback-remove-image="${index}" aria-label="${escapeHtml(t("Remove image {n}", { n }))}">×</button></li>`;
  }).join("");
}

/** The "Attach images" row under the Screenshots field (pure): Add image, the hint, the thumbnails and the error line. */
export function attachImagesMarkup(images = []) {
  return `<div class="feedback-attach" role="group" aria-label="${escapeHtml(t("Attach images"))}" data-feedback-attach><div class="feedback-attach-row"><button type="button" class="feedback-attach-add" data-feedback-add-image aria-describedby="feedback-images-help">${escapeHtml(t("Add image"))}</button><input type="file" class="feedback-attach-input" accept="${ACCEPTED_IMAGE_TYPES.join(",")}" multiple hidden tabindex="-1" data-feedback-image-input><p class="feedback-help" id="feedback-images-help">${escapeHtml(t("Up to 3 images. They're shrunk and posted publicly with the report."))}</p></div><ul class="feedback-thumbs" data-feedback-thumbs>${imageThumbsMarkup(images)}</ul><p class="feedback-error" id="feedback-images-error" data-feedback-image-error role="alert" hidden></p></div>`;
}

/** The one line when images cannot go through (no direct sending, or the GitHub fallback). */
export const IMAGES_ON_GITHUB_NOTE = "Images can't go through the GitHub link: on GitHub, paste them into the issue yourself.";
/** The line under the Screenshots field when the dialog has no direct sending. */
export const PASTE_ON_GITHUB_NOTE = "On GitHub you can paste images into the issue yourself.";
/** Shown after a sent report whose images the helper refused. */
export const IMAGES_NOT_ATTACHED_NOTE = "Your images could not be attached. You can paste them into the issue on GitHub.";
