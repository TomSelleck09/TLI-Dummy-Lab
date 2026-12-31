// The Config tab's switch rows and options in the current language (src/configuration-panel.js). Their labels and notes are written by the
// planner and the hero, follower and combat models as plain English and stay English there (the planner result never holds translated text);
// a long reading ("Best case: each cast at t = 0 …") that has no form here stays English.
import { displayGameText, tParts } from "./i18n.js";
import { followerNameText, tForm, textForms } from "./i18n-forms.js";
import { sentenceText } from "./reason-text.js";

/** The options' and switches' labels (src/calc-text.js reads them too, for the Best-case choices). */
export const CONFIG_LABELS = textForms(
  "{meters} m away (Distant; within {near} m)", "{meters} m or more (Caged Fury's speed half)", "Clockwork Core {meters} m from the dummy (Distant projectile travel)", "Clockwork Core next to the dummy", "Clockwork Core distance",
  "Divine Realm position", "Inside the Divine Realm", "Mobility presses while standing still", "Not pressed (standing still kept)", "Full Mana", "Full Life", "copy {number}", "Pressed", "Outside the Divine Realm", "How often {skill} is used", "Cast every {seconds} s",
  "Aegis of Fire active (Effective HP)", "Armor shred on the dummy", "Dummy always Marked", "Centralize: not hit (no Fervor consumed)", "Synthetic Troop Minions at their max", "Current Life from the Life balance (consumes against Regain)",
  "Bard Song cadence (Sing with the Tide)", "Ill Omen with Reap Purification (every stack, a Boss included)", "Trait Skill pressed on cooldown (Nourishment)", "Trait Skills pressed on cooldown ({names})", "Recalled projectiles hit the dummy",
  "Chains of Enslavement also hit the enemy that took the damage", "Clockwork Core: every Tangle triggers the skill", "Every activated Tangle triggers its Spell", "Command held (Command per second)", "Warcries cast on cooldown (Storm's Command)",
  "Cruelty stacks held at the cap", "Ice Cage (Ice Puppet)", "Mind Domain: standing in the Whimsy Explosion's energy field", "Firepower Coverage: Cannot use Main Skills (applied)", "Carino: Deflection held (the dummy never attacks)",
  "Numbed kept by your Lightning hits (Feline Figure)", "Incisive: within {meters} m of the dummy", "Holy Domain cast whenever 15 Murderous Intent are ready (Trait Skill)", "Holy Domain cast once and held: Murderous Intent at its max", "The dummy (a Boss) counts as 5 enemies",
  "Evil Ouroboros: returning projectiles hit the dummy", "Starfall Wasteland: the Spirit's returning projectiles hit the dummy", "Crimson Shades' Terras hit the dummy (Lonely Ensemble)", "Charge Calling pressed on cooldown (Self-Destruct Protocol)",
  "Overload cast on cooldown (a Summon Skill cast each time it ends)", "Vigilant held (Merged Spirit Magi, Breeze at max)", "Tunnel Vision: -80% additional damage for non-Burst skills (applied)", "Elixir of Immortality: Restoration Elixirs cast at full Life (excess restoration)",
  "Pungent Stimulant Salt casts your Empower / Curse Skills, boosted", "Desecration pressed on cooldown (Trait Skill)", "Divine Realm pressed on cooldown (Trait Skill)", "Desecration on the dummy", "Tenacious Divinity: the dummy deemed at Low Life", "Swift as Lightning (from 0 at engagement)",
  "Squidnova (Squiddle)", "Feline Stimulant (Kitty Express)", "Spell Aggression (follower)", "High Voltage: Lightning Infiltration on crit", "Rampaging Rat: damage taken on Projectile crits");
const nameText = (value) => value.split(", ").map((name) => ["skill", "trait", "talent"].map((kind) => displayGameText(kind, name)).find((shown) => shown !== name) ?? name).join(", ");

/** A row's or option's label: its own entry or form, else part by part ("Charging Warcry: Attack Speed": the skill's name and the effect's). */
export function configLabelText(label) {
  const english = String(label ?? ""), text = tForm(english, CONFIG_LABELS, (value, name) => (name === "names" || name === "skill" ? nameText(value) : value));
  return text === english ? tParts(english) : text;
}

const NOTES = textForms(
  "Off: left out of the dummy figures", "Hits take Energy Shield first. Turn off if hits never reach your Life. (Follows 'Hit or blocked recently' until set.)", "Hits take Energy Shield first. Turn off if hits never reach your Life.",
  "Best case: hit and blocked recently (common in maps and against bosses)", "Best case: hit recently · no Block chance, so Blocked recently lines stay off", "Best case: not hit, so no Fervor Rating is consumed", "Best case: the supported skill's hits keep the dummy Marked",
  "Best case: {names} used constantly", "Not applied: no Mobility Skill on the skill board", "Off: never cast, no Nourishment", "Off: no Command held", "Off: one use per casting interval", "Not applied",
  "{name} follower · every {seconds} s", "{name} follower", "{count} stacks held", "{count} / {max} stacks", "{count} Ice Cage stacks", "{count} Command held", "{count} Regains/s", "{percent}% Life",
  "{percent}% Attack crit rating", "{percent}% Spell crit rating", "{percent}% crit rating", "{percent}% crit damage", "{percent}% crit damage taken", "{percent}% damage taken", "{percent}% Spell Damage taken", "{percent}% Fire Damage taken",
  "{percent}% troop damage",
  "missing Life / Energy Shield from hit recently (best case)", "missing Life / Energy Shield from self-drain ({names})");
/** A row's note, source line or effect chip. */
export function configNoteText(note) {
  const english = String(note ?? "");
  const text = tForm(english, NOTES, (value, name) => (name === "name" ? followerNameText( value) : name === "names" ? nameText(value) : value));
  return text === english ? sentenceText(english) : text;
}
