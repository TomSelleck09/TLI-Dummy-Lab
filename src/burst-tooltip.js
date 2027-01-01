// Rehan – Anger: the "Burst" section of the hero trait hover (user request 2026-12-31): Burst's cooldown, what shortens it, its rate in Berserk and how
// close it is to casting itself. Display only: every number is read from src/rehan-traits.js burstCadence.
import { BURST_HIT_FRAMES } from "./burst-walk.js";
import { cooldownRecoveryFactor } from "./cooldown-gates.js";
import { t } from "./i18n.js";
import { TICKS_PER_SECOND } from "./tick-frames.js";

const EPS = 1e-9;
/** The cooldown at which Burst's own hit finds its gate open. */
export const SELF_CAST_SECONDS = BURST_HIT_FRAMES / TICKS_PER_SECOND;
const isZero = (value) => Math.abs(value) < 0.05;

/** Whether a trait's (English) text names Burst, which Spell Burst is not. */
export const namesBurst = (text) => /(?<!Spell )\bBurst\b/.test(String(text ?? ""));

/**
 * What the section shows, unrounded, or null without a Burst. `cadence`, `burst`: planner.lineEffects.state.rehan's.
 * `attackSpeed` / `recovery`: { percent, factor }, the increased % and the additional factor (1 without one); base ÷ ((1 + (attackSpeed.percent +
 * ragePercent) ÷ 100) × attackSpeed.factor × recovery) is the cooldown; `frames`: the whole server frames the gate stays shut. `self.needs`: the % missing until Burst casts itself, either one alone: { attackSpeed (null where no trait applies it), cooldownRecovery }.
 */
export function burstTooltipFacts(cadence, burst) {
  if (!cadence || !burst) return null;
  const share = burst.rampagingShare || 0, { percent, additional } = cadence.speed;
  const general = { percent: burst.recovery?.cooldownRecoverySpeedPercent || 0, factor: 1 + (burst.recovery?.additionalCooldownRecoverySpeedPercent || 0) / 100 };
  const base = cadence.baseCooldownSeconds, speed = Math.max(EPS, 1 + percent / 100) * additional, recovery = cooldownRecoveryFactor(burst.recovery);
  const cooldown = base / (speed * recovery);
  let self = null;
  if (burst.base) {
    const wanted = base / SELF_CAST_SECONDS, reached = Boolean(cadence.selfTrigger);
    // General Cooldown Recovery Speed always shortens it; Attack Speed only through the trait that applies it to Burst (share > 0).
    const missing = { attackSpeed: share > 0 ? ((wanted / Math.max(EPS, additional * recovery) - 1) * 100 - percent) / share : null, cooldownRecovery: (wanted / Math.max(EPS, speed * general.factor) - 1) * 100 - general.percent };
    const open = cadence.gateFrames <= BURST_HIT_FRAMES;
    self = { reached, perSecond: reached ? cadence.selfTrigger.perSecond : null, share: open ? 1 : Math.min(0.99, SELF_CAST_SECONDS / cooldown), needs: open ? null : missing };
  }
  return {
    base, cooldown, frames: cadence.gateFrames, attackSpeed: share > 0 ? { percent: percent - burst.moonPercent, factor: additional } : null, ragePercent: burst.moonPercent || 0, general, recovery,
    // Before your attacks are measured there is no rate to show. Burst Blast's automatic Spell Burst casts are Bursts too.
    perSecond: cadence.measured ? cadence.spellBurst?.castsInBerserk ?? cadence.inBerserk : null,
    // The automatic casts alone, so that the total does not read against "casts itself, 15 times a second" or a low "Casting itself".
    spellBurstPerSecond: cadence.measured ? Math.max(0, (cadence.spellBurst?.castsInBerserk ?? cadence.inBerserk) - cadence.inBerserk) : 0, self
  };
}

const plain = (value, digits) => String(Number(value.toFixed(digits)));
const signed = (value, digits = 1) => `${value < 0 ? "" : "+"}${plain(value, digits)}%`;
/** The % still missing, rounded up: one decimal up to 10, whole above. */
export const missingPercentText = (value) => { const scale = value > 10 ? 1 : 10; return `+${Math.max(0, Math.ceil(value * scale - 1e-6) / scale)}%`; };
const speedText = ({ percent, factor }) => [...(isZero(percent) && factor !== 1 ? [] : [signed(percent)]), ...(Math.abs(factor - 1) < 0.005 ? [] : [`×${plain(factor, 2)}`])].join(" · ");

/** The section's markup; "" without a Burst. `pending`: the build changed and its numbers are not calculated yet, so they stay blank in their place. */
export function burstTooltipHtml(facts, { pending = false } = {}) {
  if (!facts) return "";
  const value = (text) => `<b class="burst-value">${text}</b>`, seconds = (amount) => t("{seconds} s", { seconds: plain(amount, 3) });
  const { base, cooldown, frames, attackSpeed, ragePercent, general, perSecond, spellBurstPerSecond, self } = facts, now = seconds(cooldown), rows = [];
  const row = (label, html) => rows.push(`<p class="burst-row"><span>${label}</span><span class="burst-amount">${html}</span></p>`);
  row(t("Cooldown"), `${seconds(base) === now ? "" : `<i class="burst-base">${seconds(base)}</i> → `}${value(now)} (${frames === 1 ? t("1 frame") : t("{count} frames", { count: frames })})`);
  if (attackSpeed) row(t("From Attack Speed"), value(speedText(attackSpeed)));
  if (!isZero(ragePercent)) row(t("From Rage"), value(signed(ragePercent)));
  if (!isZero(general.percent) || Math.abs(general.factor - 1) >= 0.005) row(t("From Cooldown Recovery Speed"), value(speedText(general)));
  if (perSecond !== null) row(t("Bursts per second (in Berserk)"), value(plain(perSecond, 2)));
  if (perSecond !== null && spellBurstPerSecond >= 0.005) row(t("From Spell Burst"), value(plain(spellBurstPerSecond, 2)));
  if (self) {
    const percent = Math.round(self.share * 100);
    row(t("Casting itself"), value(`${percent}%`));
    rows.push(`<div class="burst-bar" aria-hidden="true"><i style="width:${percent}%"></i></div>`);
    const at = plain(SELF_CAST_SECONDS, 3);
    const line = self.reached ? t("Burst casts itself, {count} times a second, until Berserk ends.", { count: value(plain(self.perSecond, 1)) })
      : !self.needs ? ""
      : self.needs.attackSpeed !== null ? t("Burst casts itself at {seconds} s. {percent} Attack Speed or {recovery} Cooldown Recovery Speed to go.", { seconds: at, percent: value(missingPercentText(self.needs.attackSpeed)), recovery: value(missingPercentText(self.needs.cooldownRecovery)) })
      : t("Burst casts itself at {seconds} s. {percent} Cooldown Recovery Speed to go.", { seconds: at, percent: value(missingPercentText(self.needs.cooldownRecovery)) });
    if (line) rows.push(`<p class="burst-line">${line}</p>`);
  }
  return `<div class="burst-section${pending ? " is-pending" : ""}"><h4>${t("Burst")}</h4>${rows.join("")}</div>`;
}

/** The section for a trait of `heroId` with the (English) `description`, from the planner the hovers read. */
export function burstTraitSectionHtml(planner, heroId, description) {
  if (heroId !== "rehan-anger" || !namesBurst(description)) return "";
  const rehan = planner?.lineEffects?.state?.rehan;
  return burstTooltipHtml(burstTooltipFacts(rehan?.cadence, rehan?.burst), { pending: Boolean(planner?.standIn) });
}
