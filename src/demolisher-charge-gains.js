// Demolisher Charges gained on skill uses (10 T Hammer of Ash audit G2, user-approved 2026-12-04; research/build-10t-hammer-of-ash-audit-2026-12-04.md).
//
// "Gains Demolisher Charge when using Sentry Skills. Interval: 0.25s" (Vorax Limb: Digits; record 168890, proven): trigger 1000074 (your own use)
// with mine [Sentry 6000360], gate node 206 cooldown 0.25 s (inCdOnCreating false: ready at engagement), node 2230 addRank 1 on the holder's
// skills with the Demolisher tag 6010010. So every use of yours of a skill with the tag (presses, a using Activation Medium's casts such as
// Motionless's: user-confirmed 2026-11-11; Spell Burst automatic casts, Multistrike repeats; a triggered use raises 1000060 and gains none)
// gives every Demolisher skill a charge, at most once per gate. The gate is the fixed-interval class (node 206: the nearest whole frame,
// src/frame-snapping.js fixedIntervalSeconds, 0.25 s = 8 frames). Against a periodic use stream every use passes when its interval is at least
// the gate, else one in ceil(gate ÷ interval): gains = uses/s ÷ max(1, ceil(gate × uses/s)). Several streams of the tag are read as one
// periodic stream here (chargesPerSecond: what the notes and the badge show); the share of uses that find a charge walks each stream through the
// gate itself (src/demolisher-charge-walk.js). A charge gained while one is held is lost, and one gained while the skill's own restoration runs
// voids its progress (the clamp at one charge).
import { fixedIntervalSeconds } from "./frame-snapping.js";
import { normalizePercentageText } from "./percentage-text.js";

export const DEMOLISHER_USE_GAIN_LINE = /^Gains Demolisher Charge when using (.+?) Skills\.? Interval: ?(\d+(?:\.\d+)?) ?s\.?$/i;

const lineText = (line) => normalizePercentageText(String(line?.text ?? "")).replace(/\s+/g, " ").trim();

/** The build's "Gains Demolisher Charge when using <Tag> Skills. Interval: N s" lines: [{ source, text, tag, intervalSeconds }]. */
export function demolisherUseGainLines(modifierTexts = []) {
  const out = [];
  for (const line of modifierTexts) {
    const text = lineText(line), match = text.match(DEMOLISHER_USE_GAIN_LINE);
    if (match) out.push({ source: line.source, text, tag: match[1], intervalSeconds: Number(match[2]) });
  }
  return out;
}

/**
 * Each line's gated charge gains from the use streams of the skills holding its tag.
 * @param {object[]} lines demolisherUseGainLines
 * @param {object[]} streams [{ setupKey, name, usesPerSecond, tags: Set|string[] }] your own uses (trigger 1000074) of each skill
 * @returns {object[]} [{ source, text, chargesPerSecond, gateSeconds, usesPerSecond, streams, note }] (lines with no stream left out)
 */
export function demolisherChargeGains(lines = [], streams = []) {
  const out = [];
  for (const line of lines) {
    const tag = line.tag.toLowerCase();
    const held = streams.filter((stream) => stream.usesPerSecond > 0 && [...(stream.tags || [])].some((item) => String(item).toLowerCase() === tag));
    const usesPerSecond = held.reduce((total, stream) => total + stream.usesPerSecond, 0);
    if (!(usesPerSecond > 0)) continue;
    const gateSeconds = fixedIntervalSeconds(line.intervalSeconds);
    const perGain = Math.max(1, Math.ceil(gateSeconds * usesPerSecond - 1e-9));
    const chargesPerSecond = usesPerSecond / perGain;
    const r = (value) => Math.round(value * 10000) / 10000;
    out.push({ source: line.source, text: line.text, chargesPerSecond, gateSeconds, usesPerSecond, streams: held.map((stream) => ({ setupKey: stream.setupKey, name: stream.name, usesPerSecond: stream.usesPerSecond })),
      note: `${held.map((stream) => `${stream.name} ${r(stream.usesPerSecond)} uses/s`).join(" + ")} of yours, ${perGain === 1 ? "every use" : `one use in ${perGain}`} past the ${r(gateSeconds)} s gate (record 168890)` });
  }
  return out;
}
