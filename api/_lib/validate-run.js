/**
 * Checks a finished level sent by the browser and works out the REAL score.
 *
 * The browser sends what happened (which items were in the level and which
 * bin each one was dropped into). It does NOT get to decide what is correct
 * or how many points that is worth:
 *   - correct bins come from the server's own item list (database),
 *   - points are re-calculated with shared/scoring.js,
 *   - any score number the browser claims is ignored.
 *
 * Note: no server can fully stop a determined cheater in a browser game
 * (someone could still script perfect answers). These checks make the
 * leaderboard fair against casual tampering, which is the right size of
 * protection for a school game.
 */
import {
  BIN_IDS, SCORING, scoreRun, isPassed, allowedMistakes, maxPerBin, maxScore
} from '../../shared/scoring.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const END_REASONS = new Set(['cleared', 'no-chance', 'time-up', 'lives']);
const TIMER_SLACK_SEC = 15;   // network delay, slow devices
const MAX_RUN_SEC = 60 * 60;  // nobody needs an hour for one area

function reject(message) {
  return { ok: false, message };
}

export function validateRun(body, { level, itemsById }) {
  if (!body || typeof body !== 'object') return reject('Missing run data.');
  const { runId, items, drops, durationSec, endReason } = body;

  if (typeof runId !== 'string' || !UUID.test(runId)) return reject('runId must be a UUID.');
  if (!END_REASONS.has(endReason)) return reject('Unknown endReason.');

  // 1. The set of items in the level must look like a real level start.
  if (!Array.isArray(items) || items.length !== level.itemCount) {
    return reject(`Level ${level.number} must have exactly ${level.itemCount} items.`);
  }
  const itemSet = new Set(items);
  if (itemSet.size !== items.length) return reject('Items must not repeat.');
  const perBin = Object.fromEntries(BIN_IDS.map((bin) => [bin, 0]));
  for (const id of items) {
    const item = typeof id === 'string' ? itemsById.get(id) : undefined;
    if (!item || item.active === false) return reject(`Unknown item: ${String(id).slice(0, 40)}`);
    if (item.tier > level.maxTier) return reject(`${item.name} is too hard for this level.`);
    perBin[item.bin] += 1;
  }
  // Levels pick items round-robin across the 4 bins. This stops a level made
  // of only the easiest bin.
  const limit = maxPerBin(level.itemCount);
  if (Object.values(perBin).some((count) => count > limit)) return reject('Items are not balanced across bins.');

  // 2. Each drop must be one of those items, once, into a real bin.
  if (!Array.isArray(drops) || drops.length > items.length) return reject('Too many drops.');
  const seen = new Set();
  const cleanDrops = [];
  for (const drop of drops) {
    if (!drop || typeof drop !== 'object') return reject('Bad drop.');
    if (!itemSet.has(drop.itemId) || seen.has(drop.itemId)) return reject('Each item can only be sorted once.');
    if (!BIN_IDS.includes(drop.bin)) return reject('Unknown bin.');
    if (typeof drop.seconds !== 'number' || !Number.isFinite(drop.seconds) || drop.seconds < 0) {
      return reject('Bad timing on a drop.');
    }
    seen.add(drop.itemId);
    cleanDrops.push({
      itemId: drop.itemId,
      bin: drop.bin,
      seconds: Math.min(drop.seconds, SCORING.maxSecondsPerDrop),
      hinted: drop.hinted === true
    });
  }

  const hintsUsed = cleanDrops.filter((d) => d.hinted).length;
  if (hintsUsed > level.hints) return reject('More hints than this level allows.');

  // 3. Time must fit the level's timer (with a little slack).
  if (typeof durationSec !== 'number' || !Number.isFinite(durationSec) || durationSec < 0 || durationSec > MAX_RUN_SEC) {
    return reject('Bad duration.');
  }
  if (level.timeLimitSec && durationSec > level.timeLimitSec + TIMER_SLACK_SEC) {
    return reject('That took longer than the timer allows.');
  }

  // 4. Re-play the run with the server's answers.
  const result = scoreRun(cleanDrops, (id) => itemsById.get(id).bin);

  // The game stops as soon as passing becomes impossible (or hearts run out),
  // so a real run never has more mistakes than that.
  const mistakeCap = Math.min(
    allowedMistakes(level.itemCount, level.passAccuracy) + 1,
    level.lives || Infinity
  );
  if (result.wrong > mistakeCap) return reject('The level should have ended earlier.');
  if (endReason === 'cleared' && cleanDrops.length !== level.itemCount) {
    return reject('A cleared level must sort every item.');
  }
  if (result.score > maxScore(level.itemCount)) return reject('Score is impossible.'); // safety net

  return {
    ok: true,
    run: {
      score: result.score,
      correct: result.correct,
      total: level.itemCount,
      passed: isPassed(result.correct, level.itemCount, level.passAccuracy),
      hintsUsed,
      durationSec: Math.round(durationSec),
      sortedItemIds: cleanDrops.map((d) => d.itemId)
    }
  };
}
