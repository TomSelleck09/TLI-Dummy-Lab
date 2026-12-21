// Config tab (coordinator design with the user, 2026-10-14): one "Configuration" card in the stat-sheet style (the Effective
// HP banner card holding .stat-section groups) with very few switches. Conditions the build can create stay automatic (best
// case); only the scenario switches, the exclusive choices (src/planner.js exclusiveConditionGroups), the best-case
// assumption list (src/planner.js bestCaseAssumptions), the game-timing switch (Snap Reap recovery to 1/30 s frames, only with a
// modeled Reap source; 2026-10-23) and the rarely used number inputs (Advanced, collapsed; only those that apply, 2026-11-12) are shown.
// Calculations are unchanged; every control writes the same combat state keys as before.
import { escapeHtml } from "./html.js";
import { displayGameText, t } from "./i18n.js";
import { aimUptimeControl } from "./aim-controls.js";
import { PRESS_SWITCH, PRESS_SWITCH_LABEL, PRESS_SWITCH_HELP, SKILL_USE_MIN_SECONDS, SKILL_USE_MAX_SECONDS, skillUseChoice, skillUseEntryEligible } from "./press-schedule.js";
import { mobilityTriggeredDamage, holdHintApplies } from "./skill-use-hints.js";

// Manual mode lists only the conditions this build has a source for (read from the automatic-mode probe planner).
const manualConditionLabels = [
  ["blur", "Blur active"], ["blurRecentlyEnded", "Within 3 s after Blur ends"],
  ["tideContact", "Player has Tide effect"], ["onTheTide", "Enemy is On the Tide"], ["waveAria", "Wave Aria applies"],
  ["idyll", "Idyll of the Tide applies"], ["fireInfiltration", "Fire Infiltration"], ["entangledPain", "Entangled Pain"],
  ["scorch", "Scorch curse"], ["affliction", "Affliction cycle"], ["aim", "Aim active during cycle"],
  ["nearbyElite", "Elite within 10 m"], ["moving", "Moving"], ["nearTarget", "Close to the dummy (Nearby and Proximity)"],
  ["lowLifeAssumed", "Low Life"], ["lowManaAssumed", "Low Mana"]
];
const groupConditions = { moving: "Movement", nearTarget: "Distance", lowLifeAssumed: "Life", lowManaAssumed: "Mana" };
const energySkills = { aim: "Aim", entangledPain: "Entangled Pain", scorch: "Scorch" };

const toggleRow = ({ label, note, attrs, checked, disabled = false }) =>
  `<label class="toggle-row${disabled ? " energy-disabled-condition" : ""}"><span><strong>${escapeHtml(t(label))}</strong>${note ? `<small>${escapeHtml(t(note))}</small>` : ""}</span><input type="checkbox" ${attrs}${checked ? " checked" : ""}${disabled ? " disabled" : ""}></label>`;

const section = ({ key, title, count, open, body, extraClass = "" }) =>
  `<details class="stat-section${extraClass ? ` ${extraClass}` : ""}" data-config-section="${key}"${open ? " open" : ""}><summary><span class="stat-section-title">${escapeHtml(t(title))}</span>${count == null ? "" : `<span class="stat-section-count">${count}</span>`}</summary><div class="stat-section-body">${body}</div></details>`;

/** Which manual conditions this build has a source for: `probe` is the planner for the same build in automatic mode. */
export function applicableManualConditions(planner, probe) {
  const groups = new Set((probe?.assumptions || []).map((item) => item.group));
  return manualConditionLabels.filter(([id]) => {
    if (groupConditions[id]) return groups.has(groupConditions[id]) || (id === "nearTarget" && planner.conditions?.nearTarget === false);
    if (id === "blurRecentlyEnded") return groups.has("Blur");
    return probe?.conditions?.[id] === true;
  });
}

function manualConditionsHtml(planner, probe, activeNames) {
  const rows = applicableManualConditions(planner, probe).map(([id, label]) => {
    const sealed = id === "lowLifeAssumed" ? planner.lowResources?.lowLife : id === "lowManaAssumed" ? planner.lowResources?.lowMana : false;
    const active = sealed || (groupConditions[id] && id !== "moving" && id !== "nearTarget" ? planner.conditions?.[id] === true : planner.conditions?.[id] !== false);
    const skill = energySkills[id];
    const note = sealed ? `Sealed ${id === "lowLifeAssumed" ? "Life" : "Mana"} keeps it below 35%`
      : skill && !activeNames.has(skill) ? `${skill} inactive: switched off on the board`
      : active ? "On" : "Off";
    return toggleRow({ label, note, attrs: `data-combat-condition="${id}"`, checked: active, disabled: Boolean(sealed) });
  });
  return rows.length ? rows.join("") : `<p class="stat-sheet-note">${t("This build has no conditions to switch.")}</p>`;
}

// Advanced (user-approved cleanup 2026-11-12, research/advanced-inputs-and-projectiles-2026-11-12.md Part A): only the inputs that
// can move a figure for this build show. Peak Affliction, Target Fire Resistance, manual Aim uptime, Well-Fought Battle stacks and
// Idyll stacks are gone (their keys stay valid in saves; the calculation reads their defaults: src/combat-condition-mode.js
// withRemovedCombatDefaults). Returns "" when nothing applies, and the section is then left out.
const safetyInNumbersOnBoard = (planner) => (planner.activation?.setups || []).some((setup) => setup.enabled !== false
  && (!planner.activation?.activeNames || planner.activation.activeNames.has?.(setup.name) !== false)
  && (setup.supports || []).some((support) => support.enabled !== false && support.name === "Precise: Safety in Numbers"));

function advancedHtml(planner, combat, probe) {
  const aimUptime = aimUptimeControl(undefined, planner.aim);
  const toggles = planner.firesAllure?.active ? toggleRow({ label: "Fire's Allure · enemy within 10 m", attrs: 'data-combat-condition="firesAllureNearby"', checked: combat.conditions?.firesAllureNearby !== false }) : "";
  const number = (label, key, value, { min, max, step = 1, readonly = false, title = "" } = {}) =>
    `<label${title ? ` title="${escapeHtml(title)}"` : ""}><span>${escapeHtml(t(label))}</span><input type="number"${min != null ? ` min="${min}"` : ""}${max != null ? ` max="${max}"` : ""} step="${step}"${key ? ` data-combat-value="${key}"` : ""} value="${escapeHtml(String(value ?? ""))}"${readonly ? " readonly" : ""}></label>`;
  const manualAffliction = combat.conditionMode === "manual" && probe?.conditions?.affliction === true;
  const inputs = [
    planner.firesAllure?.active ? number("Scorch stacks for resistance reduction (best case by default)", "firesAllureScorchStacks", combat.firesAllureScorchStacks ?? planner.igniteLimit, { min: 0, max: planner.igniteLimit }) : "",
    // With Minions out the count is derived (G13, user decision 2026-11-12: your Minions are allies, up to 7; src/planner.js auraAllies).
    safetyInNumbersOnBoard(planner) ? (planner.auraAllies?.derived
      ? number("Allies affected by aura (Safety in Numbers, derived)", "", planner.auraAllies.count, { readonly: true, title: `Your Minions out: ${planner.auraAllies.minionsOut}, all inside the Aura (best case), up to 7` })
      : number("Allies affected by aura (Safety in Numbers)", "auraAffectedAllies", combat.auraAffectedAllies ?? 1, { min: 0, max: 7 })) : "",
    manualAffliction ? number("Average Affliction", "afflictionAverage", combat.afflictionAverage, { min: 0, max: 100 }) : "",
    planner.aim?.active ? number("Aim Max Charges (derived)", "", planner.aim?.maxCharges ?? 0, { readonly: true, title: (planner.aim?.chargeSources || []).map((entry) => `${entry.source}: +${entry.value}`).join(" · ") }) : "",
    planner.aim?.active ? number("Aim uptime % (auto)", "", aimUptime.value, { readonly: true, title: aimUptime.label }) : ""
  ].join("");
  const seaFoam = planner.seaFoamNocturne?.selected ? `<div class="combat-number-controls">${number("Extra max Channeled Stacks · Sea Foam", "extraMaxChanneledStacks", combat.extraMaxChanneledStacks, { min: -20, max: 20 })}${number("Extra min/initial Channeled Stacks · Sea Foam", "extraInitialChanneledStacks", combat.extraInitialChanneledStacks, { min: -20, max: 20 })}<small>Enter effective extra stacks after any Bard Song bonus. Sea Foam uses their sum, capped at 5. Current Tide Effect: +${planner.seaFoamNocturne.tideEffectPercent}%${planner.seaFoamNocturne.applied ? "" : " · inactive without Tide Contact"}.</small></div>` : "";
  if (!toggles && !inputs && !seaFoam) return "";
  return `${toggles}${inputs ? `<div class="combat-number-controls">${inputs}</div>` : ""}${seaFoam}`;
}

// "Projectiles hitting the dummy" (user decision 2026-11-12; research/advanced-inputs-and-projectiles-2026-11-12.md Part B): one row
// per skill on the board that fires a projectile volley (src/skill-hit-model.js projectileLanding). Empty input = automatic (the best
// case); a whole count from 1 to the projectiles fired per use is stored in combat.projectileHits[setupKey]. A skill whose extra
// projectiles cannot hit the same enemy gets a read-only row. Icebound Beam has no row (its projectiles always hit the target).
export function projectileLandingRows(planner) {
  const seen = new Set();
  return (planner.skillHits || []).filter((hit) => hit.projectileLanding && hit.setupKey && !seen.has(hit.setupKey) && seen.add(hit.setupKey))
    .map((hit) => ({ setupKey: hit.setupKey, name: hit.name, ...hit.projectileLanding }));
}

function projectileHitsHtml(rows, combat, icon) {
  return rows.map((row) => {
    const saved = combat.projectileHits?.[row.setupKey];
    const head = `<span class="config-projectile-skill">${icon(row.name)}<span><strong>${escapeHtml(displayGameText("skill", row.name))}</strong>`;
    if (!row.canHitSame) return `<div class="config-choice config-projectile-row">${head}<small>1 of ${row.fired} fired: extra projectiles can't hit the same enemy</small></span></span><span class="config-projectile-fixed" aria-label="${escapeHtml(row.name)}: 1 projectile hits the dummy">1</span></div>`;
    const set = Number.isInteger(saved) && saved >= 1;
    const note = set ? `Set: ${row.landed} of ${row.fired}${saved > row.fired ? ` (saved ${saved}, ${row.fired} fired now)` : ""} · best case ${row.auto}` : t("Auto: {auto} of {fired} (best case)", { auto: row.auto, fired: row.fired });
    const label = `Projectiles of ${row.name} hitting the dummy`;
    return `<div class="config-choice config-projectile-row">${head}<small>${escapeHtml(note)}</small></span></span><span class="config-projectile-control"><input type="number" min="1" max="${row.fired}" step="1" inputmode="numeric" data-projectile-hits="${escapeHtml(row.setupKey)}" value="${set ? row.landed : ""}" placeholder="${escapeHtml(t("Auto: {auto} of {fired}", { auto: row.auto, fired: row.fired }))}" aria-label="${escapeHtml(label)}"><span class="config-segmented"><button type="button" class="${set ? "" : "active"}" aria-pressed="${!set}" data-projectile-hits-reset="${escapeHtml(row.setupKey)}" title="${t("Back to the automatic best case")}">${t("Auto")}</button></span></span></div>`;
  }).join("");
}

// "Skill use" (user decision 2026-11-29: "skills you use yourself, so nothing automated"): one row per skill the press rotation decides
// (src/press-schedule.js skillUseEntryEligible), with Auto (the rotation's own cadence, the default), Every N s, Never or Hold (user decision
// 2026-12-20: pressed back to back at the held-key rate, all your time); stored in combat.skillUse[setupKey] (absent = Auto). The Auto text
// reads the rotation's cadence (`auto` on a set entry keeps it). While a skill is held, the other rows read "Not pressed: you hold X" (their
// saved choice kept). A Mobility row whose triggered effects deal more than half the sustained damage shows a hint to choose Hold (never applied
// by itself; src/skill-use-hints.js). The Main Skill has its own row first, Auto / Never (skillUseMainRow).
const roundSeconds = (value) => Math.round(value * 10) / 10;
const roundUse = (value) => Math.round(value * 10000) / 10000;
export function skillUseRows(planner) {
  const skills = planner?.hitRateFacts?.pressInputs?.skills || [];
  const setups = planner?.activation?.setups || [];
  const mainKey = planner?.mainSkill?.setupKey ?? null;
  const damaging = new Set([...(planner?.skillHits || []).filter((hit) => hit?.modeled && hit.setupKey).map((hit) => hit.setupKey), ...(planner?.skillDots || []).filter((dot) => dot?.setupKey).map((dot) => dot.setupKey)]);
  const seen = new Set();
  const rows = skills.flatMap((entry) => {
    const setup = setups.find((item) => item.setupKey === entry.key);
    if (seen.has(entry.key) || !skillUseEntryEligible(setup, entry, { mainKey, hasDamage: damaging.has(entry.key) })) return [];
    seen.add(entry.key);
    // A set entry no longer carries the rotation's own cadence (the windows it came from follow the choice), so its Auto text is left out.
    const autoText = entry.userSet ? null : entry.kind === "pressed" && entry.intervalSeconds > 0 ? `every ${roundSeconds(entry.intervalSeconds).toFixed(1)} s` : entry.kind === "split" ? "its own rate beside the Main Skill" : "not pressed";
    return [{ setupKey: entry.key, name: entry.name, autoText, autoSeconds: !entry.userSet && entry.kind === "pressed" && entry.intervalSeconds > 0 ? entry.intervalSeconds : null, userSet: entry.userSet || null, intervalSeconds: entry.intervalSeconds ?? null, mobility: (setup?.tags || []).includes("Mobility"), ...(entry.heldOff ? { heldOff: entry.heldOff } : {}), ...(entry.held ? { held: entry.held } : {}) }];
  });
  // The hold hint: a Mobility row you press yourself (Auto or Every, not held or held off) whose triggered effects deal more than half the damage.
  if (!planner?.hitRateFacts?.pressInputs?.held) {
    const pressed = rows.filter((row) => row.mobility && !row.heldOff && row.userSet !== "never" && (row.userSet === "every" || row.autoSeconds > 0));
    const triggered = mobilityTriggeredDamage(planner, pressed.map((row) => row.setupKey));
    for (const row of pressed) if (holdHintApplies(triggered.get(row.setupKey))) row.holdHint = { share: triggered.get(row.setupKey).share };
  }
  return rows;
}
/**
 * The Main Skill's own row (user decision 2026-12-20): Auto / Never. Shown beside the other rows, or when it is set to Never. `triggeredUses`
 * its triggered hit uses a second; `free` why it is cast without you (an Activation Medium's recasts, its Tangles, a trigger), or null.
 */
export function skillUseMainRow(planner, combat = {}, otherRows = []) {
  const main = planner?.mainSkill;
  if (!main?.setupKey) return null;
  const saved = skillUseChoice(combat.skillUse?.[main.setupKey]);
  const never = saved?.mode === "never";
  if (!otherRows.length && !never) return null;
  const hit = (planner.skillHits || []).find((item) => item?.modeled && item.setupKey === main.setupKey);
  const inputs = planner.hitRateFacts?.pressInputs || null;
  const entry = (inputs?.skills || []).find((item) => item.key === main.setupKey);
  const fillerIsMain = !inputs?.fillerKey || inputs.fillerKey === main.setupKey;
  const free = fillerIsMain && inputs?.main?.kind === "free" ? inputs.main.reason || "triggered" : entry?.kind === "triggered" ? entry.reason : null;
  return { setupKey: main.setupKey, name: main.name, never, triggeredUses: Number(hit?.rate?.usesBySource?.triggered) || 0, free, held: inputs?.held || null };
}
function skillUseMainHtml(row, icon) {
  if (!row) return "";
  const mode = row.never ? "never" : "auto";
  const head = `<span class="config-projectile-skill">${icon(row.name)}<span><strong>${escapeHtml(displayGameText("skill", row.name))} · ${t("Main Skill")}</strong>`;
  const triggered = row.triggeredUses > 0 ? t("triggered uses only: {uses} a second", { uses: roundUse(row.triggeredUses) }) : row.free ? t("cast without you: {reason}", { reason: row.free }) : t("nothing triggers it: its damage is 0");
  const note = row.held && !row.never ? t("Not pressed: you hold {skill}", { skill: displayGameText("skill", row.held.name) })
    : mode === "never" ? `${t("Set: no manual presses")}; ${triggered}`
    : t("Auto: pressed by you");
  const label = `How often ${row.name} is used`;
  const button = (value, text) => `<button type="button" class="${mode === value ? "active" : ""}" aria-pressed="${mode === value}" data-skill-use-mode="${value}" data-skill-use-key="${escapeHtml(row.setupKey)}" data-skill-use-main="true">${t(text)}</button>`;
  return `<div class="config-choice config-projectile-row config-skill-use-row config-skill-use-main">${head}<small>${escapeHtml(note)}</small></span></span><span class="config-projectile-control config-skill-use-control"><span class="config-segmented" role="group" aria-label="${escapeHtml(label)}">${button("auto", "Auto")}${button("never", "Never")}</span></span></div>`;
}

function skillUseHtml(rows, combat, icon) {
  return rows.map((row) => {
    const saved = skillUseChoice(combat.skillUse?.[row.setupKey]);
    const mode = saved?.mode || "auto";
    const head = `<span class="config-projectile-skill">${icon(row.name)}<span><strong>${escapeHtml(displayGameText("skill", row.name))}</strong>`;
    const heldText = row.held ? `${t("Set: held: every {seconds} s", { seconds: roundUse(row.held.intervalSeconds) })} (${t("{frames} frames a use, A = {use} s", { frames: row.held.frames, use: roundUse(row.held.useSeconds) })}${row.held.bound === "cooldown" ? `; ${t("held to its cooldown")}` : ""})` : t("Set: held down");
    const note = row.heldOff ? t("Not pressed: you hold {skill}", { skill: displayGameText("skill", row.heldOff) })
      : mode === "hold" ? heldText
      : mode === "auto" ? t("Auto: {auto}", { auto: t(row.autoText || "not pressed") })
      : mode === "never" ? t("Set: never pressed; its windows lapse unless another skill renews them")
      : `${t("Set: every {seconds} s", { seconds: saved.seconds })}${row.intervalSeconds > saved.seconds + 1e-9 ? ` (${t("held to {seconds} s by its cooldown or press time", { seconds: roundSeconds(row.intervalSeconds) })})` : ""}`;
    const hint = row.holdHint ? `<small class="config-skill-use-hint">${escapeHtml(t("Played by holding {skill}? Choose Hold.", { skill: displayGameText("skill", row.name) }))} <span class="config-segmented"><button type="button" data-skill-use-mode="hold" data-skill-use-key="${escapeHtml(row.setupKey)}">${t("Hold")}</button></span></small>` : "";
    const label = `How often ${row.name} is used`;
    const button = (value, text) => `<button type="button" class="${mode === value ? "active" : ""}" aria-pressed="${mode === value}" data-skill-use-mode="${value}" data-skill-use-key="${escapeHtml(row.setupKey)}">${t(text)}</button>`;
    const fallback = roundSeconds(row.autoSeconds ?? 4) || SKILL_USE_MIN_SECONDS;
    const input = mode === "every" ? `<input type="number" min="${SKILL_USE_MIN_SECONDS}" max="${SKILL_USE_MAX_SECONDS}" step="0.1" inputmode="decimal" data-skill-use-seconds="${escapeHtml(row.setupKey)}" value="${saved.seconds}" aria-label="${escapeHtml(`Seconds between uses of ${row.name}`)}"><span class="config-skill-use-unit" aria-hidden="true">s</span>` : "";
    return `<div class="config-choice config-projectile-row config-skill-use-row">${head}<small>${escapeHtml(note)}</small>${hint}</span></span><span class="config-projectile-control config-skill-use-control"><span class="config-segmented" role="group" aria-label="${escapeHtml(label)}" data-skill-use-default="${fallback}">${button("auto", "Auto")}${button("every", "Every")}${button("never", "Never")}${button("hold", "Hold")}</span>${input}</span></div>`;
  }).join("");
}

// The Advanced number inputs' handler (src/app.js): the browser lets a value outside min / max or a decimal be typed, and the state
// validator rejects those (src/state-validation.js), which stopped the planner. Clamp to the input's range, round the integer keys,
// and return null for a value that is not a number (nothing is written).
const INTEGER_COMBAT_VALUES = new Set(["projectileHits", "auraAffectedAllies", "firesAllureScorchStacks", "aimBattleStacks", "idyllStacks", "extraMaxChanneledStacks", "extraInitialChanneledStacks"]);
export function clampCombatValue(key, raw, { min = null, max = null } = {}) {
  if (raw === "" || raw == null) return null;
  let value = Number(raw);
  if (!Number.isFinite(value)) return null;
  if (INTEGER_COMBAT_VALUES.has(key)) value = Math.round(value);
  const low = min === "" || min == null ? null : Number(min), high = max === "" || max == null ? null : Number(max);
  if (Number.isFinite(low)) value = Math.max(low, value);
  if (Number.isFinite(high)) value = Math.min(high, value);
  return value;
}

// ---- Config tab redesign (user-approved mockup, 2026-12-17) ----
// The sections, in order: The fight (the scenario switches), Your time in the fight (the press rotation as one bar), Your choices
// (the exclusive groups as picture buttons, the Skill use rows with the switches a pressed Mobility skill keeps nested under it),
// Worked out from the build and Assumed (the best-case switches by `category`, src/config-chips.js), then Projectiles and Advanced.
// Every switch keeps its data-best-case attribute and handler; a switch with no category reads as assumed.

const pct = (share) => `${Math.round(share * 1000) / 10}%`;
const seconds = (value) => `${Math.round(value * 100) / 100}`;
const PLACEHOLDER = '<span class="config-row-icon config-icon-fallback" aria-hidden="true"></span>';

// Small pictures for the exclusive groups' options, keyed by the condition each option writes (its `overrides`), not by its label.
const svg = (body) => `<svg class="config-choice-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const CHOICE_ICONS = {
  "moving:true": svg('<circle cx="14" cy="4.5" r="2"/><path d="M9 21l2.5-6 2.5 2.5V21"/><path d="M7 12l3-4.5 4 1.5 2.5 3.5 3 .5"/><path d="M11.5 15L10 8.5"/><path d="M3 9h3M2 13h3"/>'),
  "moving:false": svg('<circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v7.5M12 15l-2.5 6M12 15l2.5 6M8 11h8"/>'),
  "nearTarget:true": svg('<circle cx="7" cy="12" r="2.2"/><circle cx="15" cy="12" r="4.5"/><circle cx="15" cy="12" r="1.2"/>'),
  "nearTarget:false": svg('<circle cx="3.5" cy="12" r="1.8"/><path d="M7 12h6" stroke-dasharray="1.5 2"/><circle cx="18.5" cy="12" r="4"/><circle cx="18.5" cy="12" r="1"/>')
};
const choiceIcon = (option) => {
  const entries = Object.entries(option?.overrides || {});
  return entries.length === 1 ? CHOICE_ICONS[`${entries[0][0]}:${entries[0][1]}`] || "" : "";
};

function choiceGroupsHtml(assumptions, format) {
  return assumptions.map((item) => {
    const best = item.best ?? item.chosen;
    const figures = item.compared.map((option) => `${t(option.label)}: ${format(option.twentySecondDps)}`).join(" · ");
    const title = `${t("20 s DPS, steady comparison (the sidebar's window is the tick engine's)")} · ${figures}`;
    const buttons = item.compared.map((option, index) => {
      const selected = option.label === item.chosen;
      return `<button type="button" class="${selected ? "active" : ""}" aria-pressed="${selected}" data-config-choice="${escapeHtml(item.group)}" data-choice-index="${index}">${choiceIcon(option)}${escapeHtml(t(option.label))}${option.label === best ? `<em>${t("best")}</em>` : ""}</button>`;
    }).join("");
    return `<div class="config-choice config-choice-group" title="${escapeHtml(title)}"><span><strong>${escapeHtml(t(item.group))}</strong><small>${escapeHtml(t("Best: {option}", { option: t(best) }))}</small></span><div class="config-segmented" role="group" aria-label="${escapeHtml(item.group)}">${buttons}</div></div>`;
  }).join("");
}

/**
 * The press rotation as bar segments (display only): the Main Skill's share of your time and each pressed skill's share
 * (press time ÷ interval, from the hit pass's press inputs). Null when no skill is pressed beside the Main Skill.
 */
export function timeBarSegments(planner) {
  const inputs = planner?.hitRateFacts?.pressInputs;
  if (!planner?.pressRotation || !inputs?.skills?.length) return null;
  const pressed = inputs.skills.filter((skill) => skill.kind === "pressed" && skill.intervalSeconds > 0 && skill.pressSeconds > 0);
  if (!pressed.length) return null;
  const setups = planner.activation?.setups || [];
  const mainKey = inputs.fillerKey ?? planner.mainSkill?.setupKey ?? null;
  const mainName = setups.find((setup) => setup.setupKey === mainKey)?.name || planner.mainSkill?.name || "Main Skill";
  const trigger = (planner.triggerSkills || []).find((item) => item.modeled !== false && item.main?.setupKey && item.main.setupKey === mainKey);
  const busy = pressed.reduce((total, skill) => total + skill.pressSeconds / skill.intervalSeconds, 0);
  const scale = busy > 1 ? 1 / busy : 1;
  const free = inputs.main?.kind === "free";
  const segments = [{ kind: "main", setupKey: mainKey, name: mainName, via: trigger?.name || null, share: Math.max(0, 1 - busy) * (busy > 1 ? 0 : 1), free }];
  for (const skill of pressed) segments.push({ kind: "pressed", setupKey: skill.key, name: skill.name, share: (skill.pressSeconds / skill.intervalSeconds) * scale, everySeconds: skill.intervalSeconds, why: skill.userSet === "hold" ? "held" : skill.cadence ? "buffs" : skill.demolisher ? "charge" : null });
  return { segments, texts: (planner.pressRotation.assumptions || []).map((item) => item.text) };
}

function timeBarHtml(bar, icon) {
  const parts = bar.segments.filter((segment) => segment.share > 0);
  // A Main Skill you do not cast yourself (a Tangle's, a trigger's) loses no time: the rest of the bar is free time.
  const label = (segment) => segment.free ? t("Free time") : segment.via ? `${segment.via} → ${segment.name}` : segment.name;
  const segmentsHtml = parts.map((segment) => {
    const wide = segment.share >= 0.14;
    const text = `${label(segment)}: ${pct(segment.share)}`;
    return `<span class="config-time-segment ${segment.kind}${segment.free ? " free" : ""}${wide ? "" : " narrow"}" style="flex-basis:${(segment.share * 100).toFixed(3)}%" title="${escapeHtml(text)}">${segment.free ? "" : icon(segment.name)}${wide ? `<span class="config-time-label"><strong>${escapeHtml(segment.free ? t("Free time") : segment.via ? `${displayGameText("skill", segment.via)} → ${displayGameText("skill", segment.name)}` : displayGameText("skill", segment.name))}</strong><small>${pct(segment.share)}</small></span>` : ""}</span>`;
  }).join("");
  const lines = bar.segments.filter((segment) => segment.kind === "pressed").map((segment) => {
    const key = segment.why === "held" ? "{skill} held: pressed every {seconds} s ({share} of your time)" : segment.why === "buffs" ? "{skill} pressed every {seconds} s ({share} of your time) to keep its buffs up" : segment.why === "charge" ? "{skill} pressed every {seconds} s ({share} of your time) once per Demolisher Charge" : "{skill} pressed every {seconds} s ({share} of your time)";
    return `<li>${escapeHtml(t(key, { skill: displayGameText("skill", segment.name), seconds: seconds(segment.everySeconds), share: pct(segment.share) }))}</li>`;
  });
  const main = bar.segments[0];
  if (main?.free) lines.unshift(`<li>${escapeHtml(t("{skill} is not cast by you, so it loses no time", { skill: displayGameText("skill", main.name) }))}</li>`);
  return `<div class="config-time" title="${escapeHtml(bar.texts.join("\n"))}"><div class="config-time-bar" role="img" aria-label="${escapeHtml(parts.map((segment) => `${label(segment)} ${pct(segment.share)}`).join(", "))}">${segmentsHtml}</div><ul class="config-time-lines">${lines.join("")}</ul></div>`;
}

const rowLabel = (item) => t(item.rowLabel || item.label);
const switchInput = (item) => `<input type="checkbox" data-best-case="${escapeHtml(item.toggle)}"${item.on !== false ? " checked" : ""}>`;
const uptimeHtml = (uptime) => Number.isFinite(uptime) ? `<span class="config-uptime" title="${escapeHtml(t("Up {share} of the time", { share: pct(uptime) }))}"><span class="config-uptime-track"><span style="width:${(uptime * 100).toFixed(1)}%"></span></span><small>${pct(uptime)}</small></span>` : "";

function switchRowHtml(item, picture) {
  const off = item.on === false;
  const sub = off ? item.note : item.sourceText || item.note || "";
  const chips = [
    item.effect && !off ? `<span class="config-chip config-chip-effect">${escapeHtml(item.effect)}</span>` : "",
    item.notOnDummy ? `<span class="config-chip config-chip-warn">${t("not on the dummy")}</span>` : "",
    off ? "" : uptimeHtml(item.uptime)
  ].join("");
  return `<label class="toggle-row config-switch-row${off ? " is-off" : ""}" title="${escapeHtml(item.text)}">${picture(item.source) || PLACEHOLDER}<span class="config-row-text"><strong>${escapeHtml(rowLabel(item))}</strong>${sub ? `<small>${escapeHtml(sub)}</small>` : ""}${chips ? `<span class="config-row-meta">${chips}</span>` : ""}</span>${switchInput(item)}</label>`;
}

const subSwitchesHtml = (items) => items.length ? `<div class="config-sub-switches"><span class="config-sub-label">${t("Keeps:")}</span>${items.map((item) => `<label class="config-sub-switch${item.on === false ? " is-off" : ""}" title="${escapeHtml(item.text)}">${switchInput(item)}<span>${escapeHtml(rowLabel(item))}</span></label>`).join("")}</div>` : "";

/**
 * Markup for the Config tab card.
 * `planner`: the current planner; `combat`: plannerState.combat; `probe`: the same build's planner in automatic mode (only
 * needed in manual mode); `activeNames`: the active skill names; `open`: { scenario, manual, choices, derived, assumptions, advanced };
 * `format`: the number formatter; `icon(name)`: a skill picture; `iconFor(source)`: the picture of a switch's source
 * ({ kind, name }; "" when there is none: a neutral placeholder shows).
 */
export function configurationPanelMarkup({ planner, combat, probe = null, activeNames = new Set(), open = {}, format = String, icon = () => "", iconFor = null }) {
  const automatic = combat.conditionMode !== "manual";
  const scenario = [
    toggleRow({ label: "Best case", note: "Conditions this build can create are on. Off: only what you switch on below.", attrs: "data-auto-combat-conditions", checked: automatic }),
    // Other active skills pressed on the dummy (src/press-schedule.js; condition castOtherSkills, default on, 2026-11-05).
    toggleRow({ label: PRESS_SWITCH_LABEL, note: PRESS_SWITCH_HELP, attrs: `data-combat-condition="${PRESS_SWITCH}"`, checked: combat.conditions?.[PRESS_SWITCH] !== false }),
    automatic ? "" : section({ key: "manual", title: "Manual conditions", count: applicableManualConditions(planner, probe).length, open: open.manual, body: manualConditionsHtml(planner, probe, activeNames) })
  ].join("");
  const picture = (source) => {
    if (!source) return "";
    const own = iconFor ? iconFor(source) : "";
    if (own) return `<span class="config-row-icon">${own}</span>`;
    const skill = ["skill", "aura"].includes(source.kind) && source.name ? icon(source.name) : "";
    return skill ? `<span class="config-row-icon">${skill}</span>` : "";
  };
  const groups = automatic ? planner.assumptions || [] : [];
  const bestCase = (planner.bestCaseAssumptions || []).filter((item) => item?.toggle);
  const categoryOf = (item) => ["choice", "derived", "assumed"].includes(item.category) ? item.category : "assumed";
  const skillUse = skillUseRows(planner);
  const skillUseKeys = new Set(skillUse.map((row) => row.setupKey));
  const nested = new Map();
  const plainChoices = [];
  for (const item of bestCase.filter((entry) => categoryOf(entry) === "choice")) {
    if (item.providedBy && skillUseKeys.has(item.providedBy)) nested.set(item.providedBy, [...(nested.get(item.providedBy) || []), item]);
    else plainChoices.push(item);
  }
  const derived = bestCase.filter((item) => categoryOf(item) === "derived");
  const assumed = bestCase.filter((item) => categoryOf(item) === "assumed");
  const mainRow = skillUseMainRow(planner, combat, skillUse);
  const skillUseBody = `${mainRow ? `<div class="config-skill-use-group">${skillUseMainHtml(mainRow, icon)}</div>` : ""}${skillUse.map((row) => `<div class="config-skill-use-group">${skillUseHtml([row], combat, icon)}${subSwitchesHtml(nested.get(row.setupKey) || [])}</div>`).join("")}`;
  const choicesBody = `${choiceGroupsHtml(groups, format)}${skillUseBody}${plainChoices.map((item) => switchRowHtml(item, picture)).join("")}`;
  const choiceCount = groups.length + skillUse.length + (mainRow ? 1 : 0) + plainChoices.length;
  const bar = timeBarSegments(planner);
  const advanced = advancedHtml(planner, combat, probe);
  const projectileRows = projectileLandingRows(planner);
  const sections = [
    section({ key: "scenario", title: "The fight", open: open.scenario !== false, body: scenario }),
    bar ? section({ key: "time", title: "Your time in the fight", open: open.time !== false, body: timeBarHtml(bar, icon), extraClass: "config-time-section" }) : "",
    choiceCount ? section({ key: "choices", title: "Your choices", count: choiceCount, open: open.choices !== false, body: choicesBody, extraClass: "config-projectiles config-skill-use config-choices" }) : "",
    derived.length ? section({ key: "derived", title: "Worked out from the build", count: derived.length, open: open.derived !== false, body: derived.map((item) => switchRowHtml(item, picture)).join(""), extraClass: "config-switch-section" }) : "",
    assumed.length ? section({ key: "assumptions", title: "Assumed · turn off if it doesn't happen", count: assumed.length, open: open.assumptions !== false, body: assumed.map((item) => switchRowHtml(item, picture)).join(""), extraClass: "best-case-assumptions config-switch-section" }) : "",
    projectileRows.length ? section({ key: "projectiles", title: "Projectiles hitting the dummy", count: projectileRows.length, open: open.projectiles !== false, body: projectileHitsHtml(projectileRows, combat, icon), extraClass: "config-projectiles" }) : "",
    advanced ? section({ key: "advanced", title: "Advanced", open: open.advanced, body: advanced }) : ""
  ].join("");
  return `<section class="stat-sheet-banner stat-sheet-banner-wide config-banner" aria-label="${t("Configuration")}"><h2>${t("Configuration")} <small>${t(automatic ? "Best case" : "Manual")}</small><button type="button" class="config-best-case-button" data-best-case-reset>${t("Set all to best case")}</button></h2><div class="config-sections">${sections}</div></section>`;
}
