/**
 * GET /api/items -> { items: [...] }
 * The item pool (name, bin, tier, basis, why, fun fact, shape, color).
 * Read-only and the same for everyone, so it may be cached for a few minutes.
 */
import { allowMethods, sendJson, withErrors } from './_lib/http.js';
import { getRepo } from './_lib/db.js';

export default withErrors(async (req, res) => {
  if (!allowMethods(req, res, ['GET'])) return;
  const repo = await getRepo();
  const items = await repo.listItems();
  sendJson(res, 200, { items, source: repo.mode }, {
    'Cache-Control': 'public, max-age=60, s-maxage=300'
  });
});
