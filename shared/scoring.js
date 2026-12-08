/**
 * shared/scoring.js - the scoring and pass rules, used by BOTH the browser
 * game and the API.
 *
 * Why shared: the server must never trust the score a browser sends. Instead
 * it re-plays the list of drops through these same functions. Keeping one copy
 * means the game and the server can never disagree about a score.
 *
 * Plain ES module with no imports, so it runs in the browser and in Node.
 */

export const BIN_IDS = ['biodegradable', 'recyclable', 'residual', 'hazardous'];

export const SCORING = Object.freeze({
  basePoints: 100,      // every correct drop
  speedBonusMax: 50,    // extra points for sorting fast
  speedFullSec: 3,      // sorted within 3 s of first pickup = full bonus
  speedZeroSec: 18,     // after 18 s the bonus is gone
  comboEvery: 3,        // +0.5 multiplier for every 3 correct in a row
  comboStep: 0.5,
  comboMax: 3,
  maxSecondsPerDrop: 600 // anything longer is treated as 600 s (no bonus anyway)
});

/** Speed bonus shrinks in a straight line from +50 (<= 3 s) to 0 (>= 18 s). */
export function speedBonus(seconds, hinted = false) {
  // Using a hint means the player did not work it out alone, so no speed bonus.
  if (hinted) return 0;
  const s = Number.isFinite(seconds) ? Math.max(0, seconds) : SCORING.speedZeroSec;
  if (s <= SCORING.speedFullSec) return SCORING.speedBonusMax;
  if (s >= SCORING.speedZeroSec) return 0;
  const span = SCORING.speedZeroSec - SCORING.speedFullSec;
  return Math.round(SCORING.speedBonusMax * (SCORING.speedZeroSec - s) / span);
}

/**
 * Combo multiplier for a correct drop. `streak` already counts this drop,
 * so the 3rd correct in a row gets x1.5, the 6th gets x2, and so on up to x3.
 */
export function comboMultiplier(streak) {
  const steps = Math.floor(Math.max(0, streak) / SCORING.comboEvery);
  return Math.min(SCORING.comboMax, 1 + steps * SCORING.comboStep);
}

/**
 * Score one drop. Returns the points plus the new streak so callers can chain.
 * Wrong drops are worth 0 and reset the streak.
 */
export function scoreDrop({ correct, seconds, hinted, streakBefore }) {
  if (!correct) {
    return { points: 0, base: 0, bonus: 0, multiplier: 1, streak: 0 };
  }
  const streak = streakBefore + 1;
  const bonus = speedBonus(seconds, hinted);
  const multiplier = comboMultiplier(streak);
  const points = Math.round((SCORING.basePoints + bonus) * multiplier);
  return { points, base: SCORING.basePoints, bonus, multiplier, streak };
}

/**
 * Re-play a whole run. `drops` are in the order they happened:
 *   [{ itemId, bin, seconds, hinted }]
 * `correctBinOf(itemId)` returns the right bin (looked up by the caller, so the
 * server can use its own database copy instead of anything the client sent).
 */
export function scoreRun(drops, correctBinOf) {
  let streak = 0;
  let score = 0;
  let correctCount = 0;
  let bestStreak = 0;
  const details = drops.map((drop) => {
    const correct = drop.bin === correctBinOf(drop.itemId);
    const result = scoreDrop({ correct, seconds: drop.seconds, hinted: !!drop.hinted, streakBefore: streak });
    streak = result.streak;
    bestStreak = Math.max(bestStreak, streak);
    score += result.points;
    if (correct) correctCount += 1;
    return { ...drop, correct, ...result };
  });
  return { score, correct: correctCount, wrong: drops.length - correctCount, bestStreak, details };
}

/** How many correct sorts a level needs, e.g. 5 items at 60% -> 3. */
export function neededCorrect(itemCount, passAccuracy) {
  // The tiny epsilon stops floating-point noise (0.6 * 5 = 3.0000001) from
  // rounding up to 4.
  return Math.ceil(itemCount * passAccuracy - 1e-9);
}

/** Mistakes a player can make and still pass. One more ends the level early. */
export function allowedMistakes(itemCount, passAccuracy) {
  return itemCount - neededCorrect(itemCount, passAccuracy);
}

/** Passing depends on accuracy only: correct / ALL items in the level. */
export function isPassed(correct, itemCount, passAccuracy) {
  return correct >= neededCorrect(itemCount, passAccuracy);
}

/** Best possible score for a level (all correct, all fast). Used as a sanity cap. */
export function maxScore(itemCount) {
  let total = 0;
  for (let streak = 1; streak <= itemCount; streak += 1) {
    total += Math.round((SCORING.basePoints + SCORING.speedBonusMax) * comboMultiplier(streak));
  }
  return total;
}

/**
 * Upper limit of items per bin when a level picks items round-robin.
 * e.g. 5 items over 4 bins -> no bin gets more than 2.
 */
export function maxPerBin(itemCount) {
  return Math.ceil(itemCount / BIN_IDS.length);
}
