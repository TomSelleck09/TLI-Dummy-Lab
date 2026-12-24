// A leap whose time follows how far it goes: "The closer the jump distance, the faster the Base Attack Speed of this skill" (Leap Attack).
// Game data (SS14 Split 674712, jump component 330857): bModifyJumpTimeByActualJumpDistance on, scale 100%, jumpDistance 900 (9 m), and the
// jump lasts the action's once segment. Of the 190 Splits with a jump only 674712 and its unselected twin 768677 set the switch; Groundshaker:
// Wrathful Vault (189074, 7 m) does not. Read as best case on the dummy: you hop on one spot, so the jump part takes no more than its frame
// and only the precast and the back swing remain. Inferred: the time is proportional to the distance with no floor (the client's reader is not
// traced; open question leap-attack-jump-distance). A player's 23 s run (issue 6, 2026-12-24) needs the short jump: 1,041 B average.
import { heldActionRowsSs14 } from "./data/skills/held-action-rows-ss14.generated.js";

export const JUMP_TIME_BY_DISTANCE = Object.freeze({ "Leap Attack": Object.freeze({ splitId: 674712, maxMeters: 9 }) });

const rowOf = (name) => JUMP_TIME_BY_DISTANCE[name] ? heldActionRowsSs14[name]?.action || null : null;
const swings = (action) => action.precast + action.tail1 + action.tail2;
/** The part of the full use time a hop on the spot takes (1 for a skill without the switch). */
export function shortJumpUseShare(name) {
  const action = rowOf(name);
  return action ? swings(action) / (swings(action) + (action.onceDelay ? action.onceFixedTime : 0)) : 1;
}
/** The held action of a hop on the spot: scaled by the shortened use time, its precast and back swing keep their length; the jump is one frame. */
export function shortJumpAction(name, action) {
  return action && JUMP_TIME_BY_DISTANCE[name] ? { ...action, once: 1e-6, onceFixedTime: 0, shortJump: true } : action;
}
