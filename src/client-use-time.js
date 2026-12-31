// The client's use time on a Split whose header weighs the speeds (SS14 CAtkSpeedUtils.cpp; the comment above splitSpeedShape in src/skill-hit-model.js has
// the routine). Its own module so that your skills, your Minions' and the follower's read one form.
/** The client form's ratio to the plain form T0 ÷ ((1 + I / 100) × Π(1 + a / 100)): (1 + extraSpeed × I / (100 × T0)) × Π (1 + a / 100) ÷ (1 + m × a / 100). */
export function clientUseTimeRatio({ baseSeconds, increasedPercent, additionalPercents = [], extraSpeed = 0, speedMoreEffect = 1 }) {
  if (!(baseSeconds > 0)) return 1;
  let ratio = 1 + extraSpeed * increasedPercent / (100 * baseSeconds);
  for (const value of additionalPercents) ratio *= Math.max(0, 1 + value / 100) / Math.max(1e-9, 1 + speedMoreEffect * value / 100);
  return Math.max(0, ratio);
}
