// Markup for the "Import from game" dialog (src/app.js wires it). Pure functions: rows and reports come from
// src/game-log-import.js and carry no account data.
import { escapeHtml } from "./html.js";
import { displayGameText, t } from "./i18n.js";
import { GAME_LOG_LOGGING_OFF_MESSAGE, listSnapshots } from "./game-log-import.js";
import { blockCount, importBlocks, IMPORT_TABS } from "./game-log-plain.js";

const pad = (value) => String(value).padStart(2, "0");

/** Local "YYYY-MM-DD HH:MM" for a UTC log stamp. */
export function gameLogLocalTime(stamp) {
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return t("unknown time");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const BACKUP_HINT = "pick a UE_game-backup-*.log file from the same folder.";
/** Status line for a chosen log file, by readGameLogFile's status ("" when snapshots were found). */
export const GAME_LOG_FILE_MESSAGES = {
  ok: "",
  "no-login": `No character data in this log yet. Log in to a character in game, then choose UE_game.log again, or ${BACKUP_HINT}`,
  "logging-off": GAME_LOG_LOGGING_OFF_MESSAGE,
  writing: `The game is still writing the character data to this log. Wait a few seconds, then choose UE_game.log again, or ${BACKUP_HINT}`,
  unreadable: `The browser could not read this file. If the game is running, it is still writing UE_game.log: choose it again (or close the game first), or ${BACKUP_HINT}`,
  "unknown-format": `This file could not be read as a game log. Choose UE_game.log, or ${BACKUP_HINT}`
};
export const gameLogFileMessage = (status) => GAME_LOG_FILE_MESSAGES[status] ?? GAME_LOG_FILE_MESSAGES["unknown-format"];
/** Shown above the logins when a complete login was found but the newest one is still being written. */
export const GAME_LOG_WRITING_NOTE = "The newest login in this log is still being written and was left out. Choose UE_game.log again in a few seconds to include it.";
/** The log was read, but the planner failed to list its logins (its id map or snapshot list threw). */
export const GAME_LOG_LIST_FAILED = "The log was read, but the planner could not list its characters. Reload the page and choose the file again.";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const KIND_LABELS = { empty: "empty file", binary: "binary data", text: "text without game log lines" };
/**
 * The muted "Details: …" support line for readGameLogFile's result: the browser's error name, or what the file was
 * (game log or not, login counts). Never file contents; only the file name. "" for a plain ok.
 */
export function gameLogFileDetails(read, fileName = "") {
  const details = read?.details || {};
  let text = "";
  if (read?.status === "unreadable") text = details.errorName || "Error";
  else if (read?.status === "unknown-format" && !details.gameLog) text = `not a game log (${KIND_LABELS[details.kind] || "unknown content"}${details.decodeError ? `, ${details.decodeError}` : ""})`;
  else if (read?.status !== "ok" || details.incompleteDumps) {
    const parts = [`game log, ${plural(details.logins || 0, details.incompleteDumps ? "complete character login" : "character login")}`];
    if (details.incompleteDumps) parts.push(`${details.incompleteDumps} still being written`);
    if (details.loginsWhileLoggingOff) parts.push(`${plural(details.loginsWhileLoggingOff, "login")} while the game's logging was off`);
    if (details.skippedDumps) parts.push(`${plural(details.skippedDumps, "login")} could not be parsed`);
    if (details.scanError) parts.push(`scan failed (${details.scanError})`);
    text = parts.join(", ");
  }
  if (!text) return "";
  if (details.partial) text += ", end of the file read";
  return `Details: ${text}${fileName ? ` · ${fileName}` : ""}`;
}
const detailsMarkup = (details) => (details ? `<small class="game-log-details">${escapeHtml(details)}</small>` : "");
/** Status markup for a chosen file: the message (or the still-writing note on ok) and its Details line; "" for a plain ok. */
export function gameLogFileStatusMarkup(read, fileName = "") {
  const message = read?.status === "ok" ? (read.incompleteDumps ? GAME_LOG_WRITING_NOTE : "") : gameLogFileMessage(read?.status);
  return message ? `<span>${escapeHtml(t(message))}</span>${detailsMarkup(gameLogFileDetails(read, fileName))}` : "";
}
const FILE_LINES = { unreadable: "{file}: could not be read, left out.", "unknown-format": "{file}: not a game log, left out.", "logging-off": "{file}: no character data, the game's logging was off.", "no-login": "{file}: no character data.", writing: "{file}: no character data." };
/**
 * Status markup for several chosen files (readGameLogFiles' results): the still-writing note once, then one line per file that gave no
 * character, with its name; "" when every file did. The others were read all the same.
 */
export function gameLogFilesStatusMarkup(reads) {
  const line = (read) => `<span class="game-log-file">${escapeHtml(t(FILE_LINES[read.status] || FILE_LINES["unknown-format"], { file: read.name }))}</span>`;
  const writing = reads.some((read) => read.status === "ok" && read.incompleteDumps) ? `<span class="game-log-file">${escapeHtml(t(GAME_LOG_WRITING_NOTE))}</span>` : "";
  return `${writing}${reads.filter((read) => read.status !== "ok").map(line).join("")}`;
}
/** Status markup when listing the logins failed after a good read. */
export function gameLogListFailedMarkup(error, fileName = "") {
  const name = error && typeof error.name === "string" && error.name ? error.name : "Error";
  return `<span>${escapeHtml(t(GAME_LOG_LIST_FAILED))}</span>${detailsMarkup(`Details: game log read, listing failed (${name})${fileName ? ` · ${fileName}` : ""}`)}`;
}

/** "<Hero> · game log <date time>" */
export function gameLogBuildName(heroName, stamp) {
  return `${heroName || "Unknown hero"} · game log ${gameLogLocalTime(stamp)}`;
}

export function gameLogSnapshotListMarkup(rows, selectedId = null) {
  if (!rows.length) return "";
  return `<p class="game-log-step">${t("Characters found in this log")}</p><ul class="game-log-snapshots">${rows.map((row) => {
    const selected = row.id === selectedId;
    const hero = (row.hero ? String(row.hero).split(/\s*\|\s*/).map((name) => displayGameText("hero", name)).join(" · ") : t("Unknown hero"));
    const changed = row.changesAfter ? `<small class="game-log-changed">${t(row.changesAfter === 1 ? "Build changed after this login ({count} change)" : "Build changed after this login ({count} changes)", { count: row.changesAfter })}</small>` : "";
    const older = row.combined && row.logins > 1 ? ` · ${t(row.logins === 2 ? "gaps filled from {count} older login" : "gaps filled from {count} older logins", { count: row.logins - 1 })}` : "";
    const title = row.combined ? `${t("Best combined")} · ${hero}` : hero;
    const when = row.combined ? `${t("newest login {time}", { time: gameLogLocalTime(row.stamp) })}${older}` : gameLogLocalTime(row.stamp);
    return `<li><button type="button" class="${selected ? "active" : ""}" aria-pressed="${selected}" data-game-log-snapshot="${escapeHtml(row.id)}"><strong>${escapeHtml(title)}</strong><span>${row.level ? `Lv ${escapeHtml(row.level)}` : t("Level unknown")} · ${escapeHtml(when)}</span>${changed}</button></li>`;
  }).join("")}</ul>`;
}

/** The "From" cell: the login(s) a section's data came from; fills from an older login are flagged. */
function sectionSourceMarkup(report, key, value) {
  const source = report.sources?.[key];
  if (!source) return "";
  const stamps = [...(source.chosen && report.source?.stamp ? [report.source.stamp] : []), ...source.from];
  if (!stamps.length || (!value.imported.length && !source.from.length)) return "—";
  const stale = source.stale.length ? `<small class="game-log-changed" title="${escapeHtml(source.stale.map((entry) => `${gameLogLocalTime(entry.stamp)}: ${entry.reason}`).join("; "))}">${t("from an older login; may be outdated")}</small>` : "";
  return `${[...new Set(stamps.map(gameLogLocalTime))].map((time) => `<span class="game-log-when">${escapeHtml(time)}</span>`).join(" + ")}${stale}`;
}

/** The first thing a summary says when the log lacks a part of the build: the parts, and what to do about it. "" when it lacks none. */
export function gameLogMissingMarkup(report) {
  const parts = report.missingParts || [];
  if (!parts.length) return "";
  const steps = [t("Restart the game, then turn on Log in its settings."), t("Log in to the character again."), t("Import again, or pick the older log files too.")];
  return `<div class="game-log-missing" role="note"><strong>${escapeHtml(t("Missing from the log"))}</strong><p>${escapeHtml(parts.map((part) => t(part)).join(", "))}</p><ol>${steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol></div>`;
}

/** One of the summary's two lists: a heading per planner tab with its count, then each thing with its lost lines and what became of them. */
const blockMarkup = (groups) => groups.map(({ section, things }) => `<p class="game-log-tab">${escapeHtml(t(IMPORT_TABS[section]))} (${things.length})</p><ul>${things.map(({ thing, rows }) => `<li><strong>${escapeHtml(thing)}</strong>${rows.map(({ lines, outcome }) => `${lines.map((line) => `<span>${escapeHtml(line)}</span>`).join("")}<small>${escapeHtml(outcome)}</small>`).join("")}</li>`).join("")}</ul>`).join("");

/**
 * The import's summary: what the log lacks, what the player has to add by hand, what to look over (closed), the counts, and at the bottom the
 * importer's own technical words for all of it (closed; for bug reports).
 */
export function gameLogSummaryMarkup(report) {
  const sections = Object.entries(report.sections), blocks = importBlocks(report), missing = gameLogMissingMarkup(report);
  const lostIn = (key) => blocks.lost.find((group) => group.section === key)?.things.length || 0, lost = blockCount(blocks.lost), check = blockCount(blocks.check);
  const lostMarkup = lost ? `<section class="game-log-plain game-log-lost"><p class="game-log-step">${t("Not imported ({count})", { count: lost })}</p>${blockMarkup(blocks.lost)}</section>` : missing || blocks.left ? "" : `<p class="game-log-done">${t("Everything in the log was imported.")}</p>`;
  const checkMarkup = check ? `<details class="game-log-plain game-log-check"><summary>${t("Check these ({count})", { count: check })}</summary>${blockMarkup(blocks.check)}</details>` : "";
  const fromColumn = Boolean(report.sources);
  const rows = sections.map(([key, value]) => `<tr><th scope="row">${escapeHtml(t(IMPORT_TABS[key] || key))}</th><td>${value.imported.length}</td><td>${lostIn(key)}</td>${fromColumn ? `<td>${sectionSourceMarkup(report, key, value)}</td>` : ""}</tr>`).join("");
  const changed = report.source?.changesAfter ? `<p class="game-log-changed">${t("The build changed after this login. The game writes the build only at login, so log in again to import the current build.")}</p>` : "";
  const notices = (report.notices || []).map((text) => `<p class="game-log-provisional">${escapeHtml(text)}</p>`).join("");
  const list = sections.flatMap(([key, value]) => [...value.unresolved, ...value.missing.filter((entry) => !entry.boxed), ...value.notes].map((entry) => ({ section: IMPORT_TABS[key] || key, ...entry })));
  const provisional = report.provisional.length ? `<p class="game-log-provisional">${t("Provisional: {names}", { names: report.provisional.map(escapeHtml).join("; ") })}</p>` : "";
  const technical = list.length || provisional ? `<details class="game-log-skipped"><summary>${t("Technical details")}</summary>${list.length ? `<ul>${list.map((entry) => `<li><b>${escapeHtml(t(entry.section))}</b> ${escapeHtml(entry.item)}${entry.reason ? `<small>${escapeHtml(entry.reason)}</small>` : ""}</li>`).join("")}</ul>` : ""}${provisional}</details>` : "";
  return `${missing}${lostMarkup}${checkMarkup}<p class="game-log-step">${t("Snapshot from {time}", { time: escapeHtml(gameLogLocalTime(report.source?.stamp)) })}</p><table class="game-log-counts"><thead><tr><th scope="col">${t("Section")}</th><th scope="col">${t("Imported")}</th><th scope="col">${t("Not imported")}</th>${fromColumn ? `<th scope="col">${t("From")}</th>` : ""}</tr></thead><tbody>${rows}</tbody></table>${changed}${notices}${technical}`;
}

/**
 * Flattens the local reader's files (src/game-log-local.js: UE_game.log and backups) into picker rows, newest first,
 * and a row id -> { scan, dumpId } lookup for importSnapshot. Every row imports from one scan that holds the dumps of
 * all files (the reader numbers characters and item tokens once across files), so the chosen dump's gaps are filled
 * from the same character's dumps in any file. A login found twice (a copy of a log) counts once. A "Best combined" row per character comes first: its newest dump with
 * every other dump of the character filling what that dump lacks.
 */
export function gameLogAutoSnapshots(files = []) {
  const rows = [], dumps = [];
  files.forEach((file, index) => {
    const byId = new Map((file.snapshots || []).map((row) => [row.id, row]));
    for (const dump of file.scan?.dumps || []) {
      if (dump.stamp && dumps.some((other) => other.stamp === dump.stamp && other.character === dump.character)) continue;
      const id = `${index}:${dump.id}`;
      dumps.push({ ...dump, id });
      if (byId.has(dump.id)) rows.push({ ...byId.get(dump.id), id });
    }
  });
  rows.sort((a, b) => (a.stamp < b.stamp ? 1 : -1));
  const scan = { dumps };
  const best = [];
  for (const row of rows) {
    if (best.some((entry) => entry.character === row.character)) continue;
    best.push({ ...row, id: `best:${row.character}`, combined: true, dumpId: row.id, logins: rows.filter((other) => other.character === row.character).length });
  }
  const sources = new Map([...best.map((row) => [row.id, { scan, dumpId: row.dumpId }]), ...rows.map((row) => [row.id, { scan, dumpId: row.id }])]);
  return { rows: [...best, ...rows], sources };
}

/** gameLogAutoSnapshots for the files the player chose (readGameLogFiles' results): the same rows and lookup as the automatic reader's files. */
export const gameLogChosenSnapshots = (reads, idMap) => gameLogAutoSnapshots(reads.filter((read) => read.status === "ok").map((read) => ({ scan: read.scan, snapshots: listSnapshots(read.scan, idMap) })));

/** "Found UE_game.log (updated <local time>)" */
export function gameLogFoundMarkup(file) {
  return `${t("Found {file} (updated {time})", { file: `<strong>${escapeHtml(file?.name || "UE_game.log")}</strong>`, time: escapeHtml(gameLogLocalTime(file?.modified)) })}`;
}
