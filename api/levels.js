/**
 * GET /api/levels -> { levels: [...] }
 * Level settings: item count, pass accuracy, timer, hints, lives, max tier,
 * and the size of the play area. The game reads these instead of hard-coding
 * them, so a level can be tuned by editing one database row.
 */
import { allowMethods, sendJson, withErrors } from './_lib/http.js';
import { getRepo } from './_lib/db.js';

export default withErrors(async (req, res) => {
  if (!allowMethods(req, res, ['GET'])) return;
  const repo = await getRepo();
  const levels = await repo.listLevels();
  sendJson(res, 200, { levels, source: repo.mode }, {
    'Cache-Control': 'public, max-age=60, s-maxage=300'
  });
});
