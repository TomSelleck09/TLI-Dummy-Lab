// "My reports" (user request 2026-12-24): the reports sent from this browser and our replies to them, the logic without the dialog
// (src/my-reports-dialog.js). Reports are GitHub issues the report helper posted for the player (src/feedback-direct-send.js), so the
// player has no account that would tell them of a reply; this reads the repository's public API instead, without a token.
//   Storage: MY_REPORTS_KEY holds the list, MY_REPORTS_CHECK_KEY what the last check found (so a reload neither asks again at once nor
//   loses the count). Both are this browser's alone: never in a build code, a backup or the build library.
//   Requests: one listing of the repository's comments covers every report. GitHub allows an address 60 anonymous requests an hour;
//   githubReader counts its own, reads the rate headers and stops quietly until the reset.
//   Comment text is a stranger's: commentParts splits it into plain text, links and images, and only commentMarkup, which escapes every
//   piece, makes HTML of it.
import { ANSWER_REPO } from "./feedback-links.js";

export const MY_REPORTS_KEY = "tli-builder:my-reports:v1";
export const MY_REPORTS_CHECK_KEY = "tli-builder:my-reports-check:v1";
export const MAX_REPORTS = 50;
/** Replies are looked for this often while the page is visible, and after a reload only when the last look is RELOAD_GAP_MS old. */
export const CHECK_EVERY_MS = 15 * 60000;
export const RELOAD_GAP_MS = 5 * 60000;
/** Of GitHub's 60 requests an hour, what this may use: the address may be shared. */
export const REQUESTS_PER_HOUR = 40;
const HOUR_MS = 3600000, DAY_MS = 24 * HOUR_MS;
const PER_PAGE = 100, MAX_PAGES = 3, MAX_SINGLE_REQUESTS = 10;
const KINDS = ["calculation", "bug", "answer"];
const OWNER = ANSWER_REPO.split("/")[0].toLowerCase();
const API = `https://api.github.com/repos/${ANSWER_REPO}`;

// ---- The list ----

const issueNumber = (value) => (Number.isInteger(value) && value > 0 && value < 1e9 ? value : 0);
const time = (iso) => { const at = Date.parse(iso || ""); return Number.isFinite(at) ? at : 0; };
const validIso = (value) => (typeof value === "string" && value.length <= 40 && time(value) ? value : "");
function readReport(value) {
  const number = issueNumber(value?.number);
  return number ? { number, title: String(typeof value.title === "string" ? value.title : "").slice(0, 300), kind: KINDS.includes(value.kind) ? value.kind : "", sentAt: validIso(value.sentAt), seenAt: validIso(value.seenAt) } : null;
}
const newestFirst = (list) => [...list].sort((a, b) => b.number - a.number);

function readJson(storage, key) {
  try { return JSON.parse(storage?.getItem(key) || "null"); } catch { return null; }
}
function writeJson(storage, key, value) {
  try { if (!storage) return false; storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

/** The stored reports, newest first; anything that is not a report is left out. */
export function readReports(storage) {
  const stored = readJson(storage, MY_REPORTS_KEY), byNumber = new Map();
  for (const item of Array.isArray(stored) ? stored : []) { const report = readReport(item); if (report && !byNumber.has(report.number)) byNumber.set(report.number, report); }
  return newestFirst(byNumber.values()).slice(0, MAX_REPORTS);
}
/** Adds one report (or renews its title), the oldest of a full list making room. True once it is stored. */
export function addReport(storage, value) {
  const report = readReport(value);
  if (!report) return false;
  const list = readReports(storage), known = list.find((item) => item.number === report.number);
  const others = list.filter((item) => item !== known).slice(0, MAX_REPORTS - 1);
  return writeJson(storage, MY_REPORTS_KEY, newestFirst([known ? { ...known, title: report.title || known.title } : report, ...others]));
}
export const removeReport = (storage, number) => writeJson(storage, MY_REPORTS_KEY, readReports(storage).filter((item) => item.number !== number));
/** Changes stored reports: { number: { title?, seenAt? } }. Reads the list again first, as another tab may have changed it. */
export function updateReports(storage, changes) {
  const list = readReports(storage);
  const next = list.map((item) => readReport({ ...item, ...changes[item.number] }));
  return JSON.stringify(next) === JSON.stringify(list) || writeJson(storage, MY_REPORTS_KEY, next);
}

/** The issue number in "7", "#7" or the issue's address on this repository, else null. */
export function parseIssueRef(text) {
  const value = String(text ?? "").trim();
  const plain = /^#?(\d{1,9})$/.exec(value);
  if (plain) return issueNumber(Number(plain[1])) || null;
  try {
    const url = new URL(/^(?:www\.)?github\.com\//i.test(value) ? `https://${value}` : value);
    if (!/^https?:$/.test(url.protocol) || !/^(?:www\.)?github\.com$/.test(url.hostname)) return null;
    const [, owner, name, issues, number, ...rest] = url.pathname.replace(/\/$/, "").split("/");
    if (`${owner}/${name}`.toLowerCase() !== ANSWER_REPO.toLowerCase() || issues !== "issues" || rest.length || !/^\d{1,9}$/.test(number || "")) return null;
    return issueNumber(Number(number)) || null;
  } catch { return null; }
}
export const reportUrl = (number) => `https://github.com/${ANSWER_REPO}/issues/${number}`;
const kindOfTitle = (title) => ({ "[Calc]": "calculation", "[Bug]": "bug", "[Answer]": "answer" })[/^\[\w+\]/.exec(title)?.[0]] || "";

// ---- What GitHub says ----

/** An issue of the API as the dialog needs it, or null (a pull request, another repository's issue, anything else). */
export function readIssue(value) {
  const number = issueNumber(value?.number);
  if (!number || value.pull_request || (value.repository_url && String(value.repository_url).toLowerCase() !== API.toLowerCase())) return null;
  return { number, title: String(value.title || "").slice(0, 300), closed: value.state === "closed", createdAt: validIso(value.created_at), updatedAt: validIso(value.updated_at), comments: Number(value.comments) || 0 };
}
/** A comment of the API, or null. `ours`: written by the repository's owner. */
export function readComment(value) {
  const at = /\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/.exec(String(value?.issue_url || ""));
  if (!at || at[1].toLowerCase() !== ANSWER_REPO.toLowerCase() || !value.id || !validIso(value.created_at)) return null;
  const login = String(value.user?.login || "");
  return { id: String(value.id), number: Number(at[2]), login, ours: login.toLowerCase() === OWNER, bot: value.user?.type === "Bot" || /\[bot\]$/i.test(login), createdAt: value.created_at, body: String(value.body || "") };
}
const isReply = (comment, number) => !comment.bot && comment.number === number;
export const isUnread = (comment, seenAt) => time(comment.createdAt) > time(seenAt);
/** Unread replies per listed report: { "7": 2 }. */
export function unreadByReport(reports, comments) {
  return Object.fromEntries(reports.map(({ number, seenAt }) => [number, comments.filter((comment) => isReply(comment, number) && isUnread(comment, seenAt)).length]).filter(([, count]) => count));
}
/** What the badge shows. */
export const badgeText = (count) => (count > 9 ? "9+" : count > 0 ? String(count) : "");
/** From when a listing covers these reports. A day earlier than the browser says it sent one: its clock may be wrong. */
export function sinceFor(reports, { unreadOnly = false } = {}) {
  const starts = reports.map((report) => (unreadOnly && time(report.seenAt)) || time(report.sentAt) - DAY_MS);
  return new Date(Math.max(0, Math.min(...starts))).toISOString().replace(/\.\d+Z$/, "Z");
}

/** The last check: { checkedAt, stopUntil, hour: [start, requests], unread }. A time from a clock since put back is dropped. */
export function readCheck(storage, now) {
  const stored = readJson(storage, MY_REPORTS_CHECK_KEY) || {};
  const past = (value) => (Number.isFinite(value) && value <= now ? value : 0);
  const start = past(stored.hour?.[0]);
  const unread = stored.unread && typeof stored.unread === "object" ? Object.fromEntries(Object.entries(stored.unread).filter(([number, count]) => /^\d+$/.test(number) && Number.isInteger(count) && count > 0)) : {};
  return { checkedAt: past(stored.checkedAt), stopUntil: Number.isFinite(stored.stopUntil) && stored.stopUntil < now + 2 * HOUR_MS ? stored.stopUntil : 0, hour: now - start < HOUR_MS ? [start, Number(stored.hour[1]) || 0] : [now, 0], unread };
}
export const writeCheck = (storage, now, changes) => writeJson(storage, MY_REPORTS_CHECK_KEY, { ...readCheck(storage, now), ...changes });
/** Unread replies of the listed reports as the last check found them. */
export function storedUnread(storage, now) {
  const { unread } = readCheck(storage, now);
  return readReports(storage).reduce((sum, { number }) => sum + (unread[number] || 0), 0);
}

/**
 * Reads the repository's public API: get(path) resolves { ok: true, body, more } or { ok: false, unknown } ("no such issue"), never
 * rejects, and asks nothing while GitHub's limit (or this file's own share of it) is used up. The counts are kept in the storage, and
 * in memory where that is blocked.
 */
export function githubReader({ storage = null, fetchImpl = (...args) => globalThis.fetch(...args), now = Date.now, timeoutMs = 15000 } = {}) {
  let memory = { stopUntil: 0, hour: [0, 0] };
  const limits = () => {
    const at = now(), stored = readCheck(storage, at), own = at - memory.hour[0] < HOUR_MS ? memory.hour : [at, 0];
    return { stopUntil: Math.max(stored.stopUntil, memory.stopUntil), hour: stored.hour[1] >= own[1] ? stored.hour : own };
  };
  const keep = (changes) => { memory = { ...limits(), ...changes }; writeCheck(storage, now(), memory); };
  async function get(path) {
    const { stopUntil, hour } = limits();
    if (now() < stopUntil || hour[1] >= REQUESTS_PER_HOUR) return { ok: false };
    keep({ hour: [hour[0], hour[1] + 1] });
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`${API}${path}`, { headers: { Accept: "application/vnd.github+json" }, signal: controller.signal });
      const header = (name) => response.headers?.get?.(name) ?? null;
      const reset = Number(header("x-ratelimit-reset")) * 1000, limited = response.status === 403 || response.status === 429;
      if (limited || header("x-ratelimit-remaining") === "0") {
        const wait = Number(header("retry-after")) * 1000;
        keep({ stopUntil: wait > 0 ? now() + wait : reset > now() ? reset : now() + CHECK_EVERY_MS });
      }
      if (response.status !== 200) return { ok: false, unknown: response.status === 404 || response.status === 410 };
      return { ok: true, body: await response.json(), more: /rel="next"/.test(header("link") || "") };
    } catch { return { ok: false }; } finally { clearTimeout(timer); }
  }
  /** Every page of a listing up to `pages`: { ok, items, complete }. A page that fails leaves the ones before it. */
  async function getAll(path, pages = MAX_PAGES) {
    const items = [];
    for (let page = 1; page <= pages; page += 1) {
      const reply = await get(`${path}${path.includes("?") ? "&" : "?"}per_page=${PER_PAGE}${page > 1 ? `&page=${page}` : ""}`);
      if (!reply.ok || !Array.isArray(reply.body)) return { ok: page > 1, items, complete: false };
      items.push(...reply.body);
      if (!reply.more) return { ok: true, items, complete: true };
    }
    return { ok: true, items, complete: false };
  }
  return { get, getAll };
}

// The newest first: a cut listing then misses the oldest comments only.
const commentsSince = (reports, options) => `/issues/comments?sort=created&direction=desc&since=${encodeURIComponent(sinceFor(reports, options))}`;
const byDate = (comments) => [...new Map(comments.map((comment) => [comment.id, comment])).values()].sort((a, b) => time(a.createdAt) - time(b.createdAt));

/** The background check: one listing for all reports. Resolves the unread counts, or null when GitHub could not be asked. */
export async function checkReplies(reader, storage, now = Date.now) {
  const reports = readReports(storage);
  if (!reports.length) return null;
  const listing = await reader.getAll(commentsSince(reports, { unreadOnly: true }));
  // The list may have changed meanwhile (the dialog marked one read, a report was sent).
  const unread = listing.ok ? unreadByReport(readReports(storage), byDate(listing.items.map(readComment).filter(Boolean))) : null;
  writeCheck(storage, now(), { checkedAt: now(), ...(unread ? { unread } : {}) });
  return unread;
}

/** One issue by number: { issue }, { unknown: true } (none, or not a report) or {} (GitHub could not be asked). */
export async function fetchIssue(reader, number) {
  const reply = await reader.get(`/issues/${number}`);
  if (!reply.ok) return reply.unknown ? { unknown: true } : {};
  const issue = readIssue(reply.body);
  return issue?.number === number ? { issue } : { unknown: true };
}
export const reportFromIssue = (issue) => ({ number: issue.number, title: issue.title, kind: kindOfTitle(issue.title), sentAt: issue.createdAt, seenAt: "" });

/**
 * Reads the listed reports' issues and all their comments with as few requests as they need. `known` (a Map the caller keeps) holds
 * { issue, replies, fresh } per number, `fresh` when this call confirmed it; an entry whose issue has not changed is not read again, and
 * `issues` are ones the caller already has.
 * Resolves true when everything is up to date, false when something could not be read (its entry then stays as it was, or has no replies).
 */
export async function loadReports(reader, reports, known, { issues = null } = {}) {
  const found = new Map((issues || []).map((issue) => [issue.number, issue]));
  const missing = () => reports.filter(({ number }) => !found.has(number));
  let complete = true;
  for (const entry of known.values()) entry.fresh = false;
  if (missing().length > 1) {
    const listing = await reader.getAll("/issues?state=all", 1);
    if (!listing.ok) return false;
    for (const issue of listing.items.map(readIssue)) if (issue && !found.has(issue.number)) found.set(issue.number, issue);
  }
  let singles = 0;
  for (const { number } of missing()) {
    if (++singles > MAX_SINGLE_REQUESTS) { complete = false; break; }
    const { issue, unknown } = await fetchIssue(reader, number);
    if (issue) found.set(number, issue); else if (!unknown) return false;
  }
  const need = [];
  for (const report of reports) {
    const issue = found.get(report.number);
    if (!issue) continue;
    const before = known.get(report.number);
    if (!issue.comments) known.set(report.number, { issue, replies: [], fresh: true });
    else if (before?.replies && before.issue.updatedAt === issue.updatedAt) Object.assign(before, { issue, fresh: true });
    else { known.set(report.number, { issue, replies: before?.replies || null }); need.push(report); }
  }
  const keep = (number, comments) => Object.assign(known.get(number), { replies: byDate(comments.filter((comment) => isReply(comment, number))), fresh: true });
  const open = new Set(need);
  if (need.length > 2) {
    const listing = await reader.getAll(commentsSince(need));
    const comments = listing.items.map(readComment).filter(Boolean);
    for (const report of need) {
      const own = comments.filter((comment) => comment.number === report.number);
      if (own.length >= found.get(report.number).comments) { keep(report.number, own); open.delete(report); }
    }
  }
  for (const report of open) {
    if (++singles > MAX_SINGLE_REQUESTS) return false;
    const listing = await reader.getAll(`/issues/${report.number}/comments`);
    if (!listing.ok) return false;
    keep(report.number, listing.items.map(readComment).filter(Boolean));
    complete &&= listing.complete;
  }
  return complete;
}

// ---- Comment text ----

const MAX_TEXT = 20000;
const escapeText = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
function webAddress(value) {
  const text = String(value || "").trim().split(/\s/)[0].replace(/^<|>$/g, "").replace(/&amp;/g, "&");
  try { const url = new URL(text); return /^https?:$/.test(url.protocol) ? url.href : ""; } catch { return ""; }
}
// The tags GitHub's editor writes; anything else in < > stays as text (the game's own "<A Random Curse Affix>" too).
const ATTRIBUTES = String.raw`(?:\s+[\w-]+\s*=[^<>]*)?\s*\/?`;
const BREAKS = new RegExp(`<(?:br${ATTRIBUTES}|\\/(?:p|div|li|tr|h[1-6]|summary|details|blockquote))>\\n?`, "gi");
const TAGS = new RegExp(`<\\/?(?:a|b|blockquote|code|del|details|div|em|h[1-6]|hr|i|kbd|li|ol|p|picture|pre|s|source|span|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u|ul|video)${ATTRIBUTES}>`, "gi");
const plainText = (text) => text.replace(BREAKS, "\n").replace(TAGS, "").replace(/^[ \t]{0,3}(?:>[ \t]?)+/gm, "").replace(/^#{1,6}[ \t]+/gm, "").replace(/\*\*|`+/g, "").replace(/\n{3,}/g, "\n\n");
const TOKENS = new RegExp([
  "```[^\\n`]*\\n([\\s\\S]*?)```", "`([^`\\n]+)`", // 1, 2: code, as written
  "\\[!\\[[^\\]\\n]*\\]\\(([^()\\n]*)\\)\\]\\([^()\\n]*\\)", "!\\[[^\\]\\n]*\\]\\(([^()\\n]*)\\)", "<img\\b([^<>]*)>", // 3 to 5: images
  "<a\\b([^<>]*)>([^<]*)<\\/a>", "\\[([^\\[\\]\\n]+)\\]\\(([^()\\n]*(?:\\([^()\\n]*\\)[^()\\n]*)?)\\)", // 6 and 7, 8 and 9: links
  "<(https?:\\/\\/[^\\s<>]+)>", "https?:\\/\\/[^\\s<>\"]+" // 10, and an address on its own
].join("|"), "gi");
const attribute = (attributes, name) => { const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"']+))`, "i").exec(attributes); return match ? match[1] ?? match[2] ?? match[3] : ""; };

/** Comment text as [{ text }, { text, href }, { image: href }]: Markdown and HTML made readable, only http(s) addresses as links. */
export function commentParts(body) {
  const whole = String(body ?? "").replace(/\r\n?/g, "\n");
  const source = (whole.length > MAX_TEXT ? `${whole.slice(0, MAX_TEXT)}…` : whole).replace(/<!--[\s\S]*?-->/g, "");
  const parts = [];
  const add = (part) => { const last = parts.at(-1); if (part.text === "") return; if (last && !last.href && !last.image && !part.href && !part.image) last.text += part.text; else parts.push(part); };
  let from = 0;
  for (const match of source.matchAll(TOKENS)) {
    add({ text: plainText(source.slice(from, match.index)) });
    from = match.index + match[0].length;
    const [all, fence, code, linked, image, img, anchor, anchorText, label, target, auto] = match;
    if (fence !== undefined || code !== undefined) { add({ text: fence ?? code }); continue; }
    const picture = linked ?? image ?? (img !== undefined ? attribute(img, "src") : undefined);
    if (picture !== undefined) { const href = webAddress(picture); add(href ? { image: href } : { text: all }); continue; }
    if (anchor !== undefined || label !== undefined) {
      const href = webAddress(anchor !== undefined ? attribute(anchor, "href") : target), text = plainText(anchorText ?? label).trim();
      add(href ? { text: text || href, href } : { text: anchor !== undefined ? plainText(all) : all });
      continue;
    }
    // An address on its own: the punctuation after it belongs to the sentence, a bracket only when it was opened inside.
    let address = auto ?? all;
    if (auto === undefined) while (/[.,;:!?'*_)\]]$/.test(address) && !(address.endsWith(")") && address.split("(").length >= address.split(")").length)) address = address.slice(0, -1);
    const href = webAddress(address);
    add(href ? { text: address, href } : { text: all });
    if (href && auto === undefined) from = match.index + address.length;
  }
  add({ text: plainText(source.slice(from)) });
  if (parts[0] && !parts[0].href && !parts[0].image) parts[0].text = parts[0].text.trimStart();
  const last = parts.at(-1);
  if (last && !last.href && !last.image) last.text = last.text.trimEnd();
  return parts.filter((part) => part.image || part.text);
}
/** The same as HTML, every piece escaped; the line breaks are the style sheet's (white-space:pre-wrap). `imageLabel`: "Image". */
export function commentMarkup(body, imageLabel = "Image") {
  const link = (href, text) => `<a href="${escapeText(href)}" title="${escapeText(href)}" target="_blank" rel="noopener noreferrer nofollow">${escapeText(text)}</a>`;
  return commentParts(body).map((part) => (part.image ? link(part.image, imageLabel) : part.href ? link(part.href, part.text) : escapeText(part.text))).join("");
}
