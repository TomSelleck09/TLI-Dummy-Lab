import { CHECK_EVERY_MS, MY_REPORTS_CHECK_KEY, MY_REPORTS_KEY, RELOAD_GAP_MS, addReport, badgeText, checkReplies, commentMarkup, fetchIssue, githubReader, isUnread, loadReports, parseIssueRef, readCheck, readReports, removeReport, reportFromIssue, reportUrl, storedUnread, updateReports, writeCheck } from "./my-reports.js";
import { escapeHtml } from "./html.js";
import { LANGUAGES, currentLanguage, t } from "./i18n.js";

// The "My reports" dialog, its button's count and the quiet look for replies (user request 2026-12-24; the logic is src/my-reports.js).
// The dialog has the feedback dialog's shell (src/styles.css .feedback-dialog). It shows the stored list at once and fills in state and
// replies when GitHub has answered; without an answer the list stays.

const FIRST_CHECK_MS = 5000, TICK_MS = 5 * 60000;

/** "24 Dec 2026" in the display language. */
export function reportDate(iso, lang = currentLanguage()) {
  const at = Date.parse(iso || "");
  if (!Number.isFinite(at)) return "";
  const locale = lang === "en" ? "en-GB" : LANGUAGES.find((item) => item.code === lang)?.htmlLang || lang;
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(at);
}
function metaLine(report, issue) {
  const number = report.number, date = reportDate(issue?.createdAt || report.sentAt);
  if (!issue || !date) return [`#${number}`, date].filter(Boolean).join(" · ");
  return issue.closed ? t("#{number} · {date} · Closed", { number, date }) : t("#{number} · {date} · Open", { number, date });
}

/** One report's card (pure). `loaded`: { issue, replies } once GitHub has answered; `seenAt`: replies after it are marked new. */
export function reportCardMarkup(report, { issue = null, replies = null } = {}, seenAt = report.seenAt) {
  const comments = (replies || []).map((reply) => {
    const fresh = isUnread(reply, seenAt);
    return `<li class="my-report-reply${fresh ? " new" : ""}"><p class="my-report-author"><strong>${escapeHtml(reply.ours ? "TLI Dummy Lab" : reply.login || "GitHub")}</strong><span>${escapeHtml(reportDate(reply.createdAt))}</span>${fresh ? `<b class="my-report-new">${escapeHtml(t("New"))}</b>` : ""}</p><div class="my-report-text">${commentMarkup(reply.body, t("Image"))}</div></li>`;
  }).join("");
  const none = replies && !replies.length ? `<p class="feedback-help">${escapeHtml(t("No replies yet"))}</p>` : "";
  const { number } = report, remove = escapeHtml(t("Remove from this list"));
  return `<article class="my-report" data-my-report="${number}" tabindex="-1"><h3>${escapeHtml(issue?.title || report.title || `#${number}`)}</h3><p class="feedback-help">${escapeHtml(metaLine(report, issue))}</p>${comments ? `<ul class="my-report-replies">${comments}</ul>` : none}<div class="my-report-actions"><button type="button" data-my-report-answer="${number}">${escapeHtml(t("Answer"))}</button><a class="my-report-link" href="${reportUrl(number)}" target="_blank" rel="noopener">${escapeHtml(t("View on GitHub"))}</a><button type="button" class="feedback-github-link my-report-remove" data-my-report-remove="${number}" title="${remove}">${escapeHtml(t("Remove"))}</button></div></article>`;
}
/** The dialog around the list (pure). */
export function myReportsMarkup() {
  return `<header><h2 id="my-reports-title">${escapeHtml(t("My reports"))}</h2><button type="button" class="feedback-close" data-my-reports-close aria-label="${escapeHtml(t("Close"))}">×</button></header><p class="feedback-help my-reports-intro">${escapeHtml(t("Reports sent from this browser, with our replies."))}</p><section class="feedback-body" data-my-reports-list></section><p class="feedback-help my-reports-status" data-my-reports-status role="status" hidden></p><form class="my-reports-add" data-my-reports-add novalidate><label for="my-reports-number">${escapeHtml(t("Add a report by number"))}</label><input type="text" id="my-reports-number" autocomplete="off" placeholder="#7" aria-describedby="my-reports-add-error"><button type="submit" data-my-reports-add-button>${escapeHtml(t("Add"))}</button><p class="feedback-error" id="my-reports-add-error" role="alert" hidden></p></form>`;
}

/** Shows the unread count on the tab row's button, in the phone menu and as the menu button's dot. */
export function showUnreadCount(count, doc = globalThis.document) {
  const text = badgeText(count), label = count > 0 ? t("My reports, {count} new", { count }) : t("My reports");
  for (const badge of doc.querySelectorAll("[data-unread-replies]")) { badge.textContent = text; badge.hidden = !text; }
  const button = doc.querySelector(".tab-row-actions [data-my-reports]");
  button?.setAttribute("aria-label", label);
  button?.setAttribute("title", t("My reports"));
  doc.querySelector(".phone-menu-button")?.setAttribute("aria-label", count > 0 ? `${t("Menu")} · ${label}` : t("Menu"));
}

const safeStorage = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/**
 * Wires the <dialog>. deps: { dialog, onAnswer(number), onCount(unread), storage, fetchImpl, now, doc, win }. Returns { open, close,
 * recordSent({ number, url, title, kind }) → stored?, refresh() (the count again, after a language change), start() }.
 */
export function createMyReports({ dialog, onAnswer = () => {}, onCount = showUnreadCount, storage = safeStorage(), fetchImpl, now = Date.now, doc = globalThis.document, win = globalThis.window }) {
  const reader = githubReader({ storage, now, ...(fetchImpl ? { fetchImpl } : {}) });
  const known = new Map(); // number → { issue, replies }, kept while the page is open
  let opening = null; // { seen: Map(number → seenAt when it opened), busy }
  let checking = false, firstCheck = true;
  const refresh = () => onCount(storedUnread(storage, now()));
  const part = (name) => dialog.querySelector(`[data-my-reports-${name}]`);

  function drawList() {
    const list = part("list"), reports = readReports(storage);
    if (!list) return;
    const held = list.contains?.(doc.activeElement) ? ["answer", "remove"].map((name) => [name, doc.activeElement.getAttribute(`data-my-report-${name}`)]).find(([, number]) => number) : null;
    list.innerHTML = reports.map((report) => reportCardMarkup(report, known.get(report.number), opening.seen.get(report.number) ?? "")).join("") || `<p class="my-reports-empty">${escapeHtml(t("No reports yet. When you send one, it shows up here with our replies."))}</p>`;
    if (held) list.querySelector(`[data-my-report-${held[0]}="${held[1]}"]`)?.focus({ preventScroll: true });
  }
  function showNote(name, text) {
    const note = name === "status" ? part("status") : dialog.querySelector("#my-reports-add-error");
    if (!note) return;
    note.textContent = text;
    note.hidden = !text;
  }
  // What the dialog shows is read: up to the newest reply shown, by GitHub's own time.
  function markSeen() {
    const changes = {}, unread = { ...readCheck(storage, now()).unread };
    for (const { number } of readReports(storage)) {
      const { replies, fresh } = known.get(number) || {};
      if (!replies || !fresh) continue; // an older look, shown because GitHub could not be asked now
      delete unread[number];
      if (replies.length) changes[number] = { seenAt: replies.at(-1).createdAt };
    }
    for (const [number, { issue }] of known) if (issue?.title) changes[number] = { ...changes[number], title: issue.title };
    updateReports(storage, changes);
    writeCheck(storage, now(), { unread });
    refresh();
  }
  async function load(reports, options) {
    const own = opening;
    showNote("status", t("Checking for replies…"));
    const complete = await loadReports(reader, reports, known, options);
    if (opening !== own) return; // closed meanwhile: nothing was shown, so nothing is read
    drawList();
    markSeen();
    if (complete && !options) writeCheck(storage, now(), { checkedAt: now() });
    showNote("status", complete ? "" : t("Couldn't reach GitHub. Your list is still here."));
  }
  function open() {
    const reports = readReports(storage);
    opening = { seen: new Map(reports.map((report) => [report.number, report.seenAt])) };
    dialog.innerHTML = myReportsMarkup();
    drawList();
    if (!dialog.open) dialog.showModal();
    return reports.length ? load(reports) : Promise.resolve();
  }
  function close() {
    opening = null;
    if (dialog.open) dialog.close();
  }
  async function add() {
    const own = opening, input = dialog.querySelector("#my-reports-number"), button = dialog.querySelector("[data-my-reports-add-button]");
    const number = parseIssueRef(input.value);
    showNote("error", "");
    if (!number) { showNote("error", t("No report with that number")); input.focus(); return; }
    if (!readReports(storage).some((report) => report.number === number)) {
      button.disabled = true;
      const { issue, unknown } = await fetchIssue(reader, number);
      if (opening !== own) return;
      button.disabled = false;
      if (!issue) { showNote("error", unknown ? t("No report with that number") : t("Couldn't reach GitHub. Your list is still here.")); return; }
      addReport(storage, reportFromIssue(issue));
      opening.seen.set(number, "");
      input.value = "";
      drawList();
      dialog.querySelector(`[data-my-report="${number}"]`)?.scrollIntoView?.({ block: "nearest" });
      await load(readReports(storage).filter((report) => report.number === number), { issues: [issue] });
      return;
    }
    input.value = "";
    const card = dialog.querySelector(`[data-my-report="${number}"]`);
    card?.scrollIntoView?.({ block: "nearest" });
    card?.focus?.({ preventScroll: true });
  }

  dialog.addEventListener("click", (event) => {
    if (!opening) return;
    if (event.target.closest("[data-my-reports-close]")) { close(); return; }
    const answer = event.target.closest("[data-my-report-answer]"), remove = event.target.closest("[data-my-report-remove]");
    if (answer) { close(); onAnswer(Number(answer.dataset.myReportAnswer)); return; }
    if (!remove) return;
    removeReport(storage, Number(remove.dataset.myReportRemove));
    drawList();
    refresh();
    (dialog.querySelector("[data-my-report-remove]") || part("close"))?.focus({ preventScroll: true });
  });
  dialog.addEventListener("submit", (event) => { event.preventDefault(); if (opening) add(); });
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });

  /** A report went out: into the list. False when it could not be stored; never throws. */
  function recordSent({ number, url, title = "", kind = "" } = {}) {
    try {
      return addReport(storage, { number: Number.isInteger(number) && number > 0 ? number : parseIssueRef(url), title, kind, sentAt: new Date(now()).toISOString(), seenAt: "" });
    } catch { return false; }
  }

  // The quiet check: only with reports in the list and the page visible, a reload soon after the last one asks nothing.
  async function check() {
    if (checking || opening || doc.visibilityState === "hidden" || !readReports(storage).length) return;
    if (now() - readCheck(storage, now()).checkedAt < (firstCheck ? RELOAD_GAP_MS : CHECK_EVERY_MS)) return;
    checking = true;
    firstCheck = false;
    try { if (await checkReplies(reader, storage, now)) refresh(); } catch { /* the next one */ } finally { checking = false; }
  }
  function start() {
    refresh();
    win.setTimeout(check, FIRST_CHECK_MS);
    win.setInterval(check, TICK_MS);
    doc.addEventListener("visibilitychange", check);
    // Another tab of the planner sent, read or checked.
    win.addEventListener("storage", (event) => { if (event.key === MY_REPORTS_KEY || event.key === MY_REPORTS_CHECK_KEY) refresh(); });
  }
  return { open, close, recordSent, refresh, start, check };
}
