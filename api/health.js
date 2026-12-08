/**
 * GET /api/health -> { ok, mode, time }
 *
 * Two jobs:
 *  1. A quick way to check a deployment ("is the database connected?").
 *  2. vercel.json runs this once a day (cron). Supabase pauses free projects
 *     after a week without database activity; this daily tiny query keeps the
 *     project awake so the leaderboard still works on grading day.
 */
import { allowMethods, sendJson, withErrors } from './_lib/http.js';
import { getRepo } from './_lib/db.js';

export default withErrors(async (req, res) => {
  if (!allowMethods(req, res, ['GET'])) return;
  const repo = await getRepo();
  let ok = true;
  let message = 'Database reachable.';
  try {
    await repo.ping();
  } catch (err) {
    ok = false;
    message = repo.mode === 'unconfigured'
      ? 'Database not configured: add SUPABASE_URL and SUPABASE_SECRET_KEY.'
      : 'Database did not answer.';
    console.error('[health]', err.message);
  }
  sendJson(res, ok ? 200 : 503, { ok, mode: repo.mode, message, time: new Date().toISOString() });
});
