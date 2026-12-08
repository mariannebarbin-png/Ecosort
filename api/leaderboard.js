/**
 * GET /api/leaderboard?limit=10 -> { players: [{ rank, nickname, totalScore, levelsCleared }] }
 * Ranks players by the total of their best score in each level.
 * Only nicknames are shown; there is no other player data to leak.
 */
import { allowMethods, getQuery, sendJson, withErrors } from './_lib/http.js';
import { getRepo } from './_lib/db.js';

export default withErrors(async (req, res) => {
  if (!allowMethods(req, res, ['GET'])) return;
  const requested = Number.parseInt(getQuery(req).get('limit') || '10', 10);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 50) : 10;
  const repo = await getRepo();
  const rows = await repo.leaderboard(limit);
  sendJson(res, 200, {
    players: rows.map((row, index) => ({ rank: index + 1, ...row }))
  }, {
    // A short shared cache keeps the database calm if many kids open it at once.
    'Cache-Control': 'public, max-age=5, s-maxage=15'
  });
});
