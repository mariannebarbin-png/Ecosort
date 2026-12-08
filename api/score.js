/**
 * POST /api/score   (header X-Player-Key)
 * {
 *   nickname, level, runId,            // runId: a UUID made by the browser per attempt
 *   items:  [itemId, ...],             // the items this attempt started with
 *   drops:  [{ itemId, bin, seconds, hinted }],  // what the player did, in order
 *   durationSec, endReason             // 'cleared' | 'no-chance' | 'time-up' | 'lives'
 * }
 * -> { score, correct, total, accuracy, passed, bestScore, unlockedLevel, totalScore }
 *
 * Protection (see _lib/validate-run.js for the checks):
 *   - the score is re-calculated here; a score sent by the browser is ignored
 *   - a level must be unlocked before its score is accepted
 *   - each runId can be saved only once (stops double-clicks and replays)
 *   - one save per player every few seconds (simple flood protection that
 *     needs no IP addresses or other personal data)
 */
import { allowMethods, readJson, sendJson, sendError, withErrors } from './_lib/http.js';
import { getRepo } from './_lib/db.js';
import { cleanNickname } from './_lib/nickname.js';
import { readPlayerKey, requirePlayer } from './_lib/player-auth.js';
import { buildProgressPayload, unlockedLevelFrom } from './_lib/progress.js';
import { validateRun } from './_lib/validate-run.js';
import { RepoError } from './_lib/repo-errors.js';

// Wait between saves for one player. Can be lowered for automated tests only.
const COOLDOWN_MS = Number(process.env.SCORE_COOLDOWN_MS ?? 5000);

export default withErrors(async (req, res) => {
  if (!allowMethods(req, res, ['POST'])) return;
  const body = await readJson(req);
  const repo = await getRepo();

  const name = cleanNickname(body.nickname);
  if (!name.ok) return sendError(res, 400, `nickname_${name.code}`, 'That nickname is not valid.');
  const player = await requirePlayer(repo, name.value, readPlayerKey(req));

  const lastRun = await repo.lastRunAt(player.id);
  if (lastRun && Date.now() - lastRun.getTime() < COOLDOWN_MS) {
    res.setHeader('Retry-After', String(Math.ceil(COOLDOWN_MS / 1000)));
    return sendError(res, 429, 'too_fast', 'Slow down a little, then try again.');
  }

  const [levels, items, progressRows] = await Promise.all([
    repo.listLevels(), repo.listItems(), repo.getProgress(player.id)
  ]);
  const level = levels.find((l) => l.number === body.level);
  if (!level) return sendError(res, 400, 'bad_level', 'That level does not exist.');
  if (level.number > unlockedLevelFrom(progressRows, levels.length)) {
    return sendError(res, 403, 'level_locked', 'Pass the earlier area first.');
  }

  const itemsById = new Map(items.map((item) => [item.id, item]));
  const check = validateRun(body, { level, itemsById });
  if (!check.ok) return sendError(res, 422, 'invalid_run', check.message);

  const { run } = check;
  let saved;
  try {
    saved = await repo.recordRun({
      runId: body.runId,
      playerId: player.id,
      level: level.number,
      score: run.score,
      correct: run.correct,
      total: run.total,
      passed: run.passed,
      durationSec: run.durationSec,
      hintsUsed: run.hintsUsed
    });
  } catch (err) {
    if (err instanceof RepoError && err.code === 'duplicate') {
      return sendError(res, 409, 'duplicate_run', 'This attempt was already saved.');
    }
    throw err;
  }

  // Items sorted in a checked run count as "discovered" for the Trash-pedia.
  player.discovered = await repo.addDiscoveries(player.id, run.sortedItemIds);
  const progress = buildProgressPayload(player, await repo.getProgress(player.id), levels);

  return sendJson(res, 201, {
    score: run.score,
    correct: run.correct,
    total: run.total,
    accuracy: run.correct / run.total,
    passed: run.passed,
    bestScore: saved.bestScore,
    unlockedLevel: progress.unlockedLevel,
    totalScore: progress.totalScore,
    discovered: progress.discovered
  });
});
