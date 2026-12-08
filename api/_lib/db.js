/**
 * Picks which data layer the API uses:
 *
 *  - 'supabase'     SUPABASE_URL and SUPABASE_SECRET_KEY are set (production).
 *  - 'memory'       nothing set and running locally: an in-memory store so you
 *                   can play and test without any account.
 *  - 'unconfigured' running on Vercel without the variables: items and levels
 *                   still work (from the bundled JSON), but saving is refused
 *                   with a clear message instead of silently losing scores.
 */
import { createMemoryRepo } from './repo-memory.js';
import { bundledItems, bundledLevels } from './content.js';
import { HttpError } from './http.js';

let cached = null;

export function dbMode() {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) return 'supabase';
  return process.env.VERCEL ? 'unconfigured' : 'memory';
}

export async function getRepo() {
  if (cached) return cached;
  const mode = dbMode();
  if (mode === 'supabase') {
    // Imported only when needed, so local memory mode works even before
    // `npm install` has fetched the Supabase client.
    const { createSupabaseRepo } = await import('./repo-supabase.js');
    cached = createSupabaseRepo({ url: process.env.SUPABASE_URL, secretKey: process.env.SUPABASE_SECRET_KEY });
  } else if (mode === 'memory') {
    cached = createMemoryRepo();
  } else {
    cached = createUnconfiguredRepo();
  }
  return cached;
}

function createUnconfiguredRepo() {
  const refuse = async () => {
    throw new HttpError(503, 'db_not_configured',
      'The database is not connected yet. Add SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel.');
  };
  return {
    mode: 'unconfigured',
    ping: refuse,
    listItems: async () => bundledItems(),
    listLevels: async () => bundledLevels(),
    findPlayerByNickname: refuse,
    createPlayer: refuse,
    getProgress: refuse,
    addDiscoveries: refuse,
    lastRunAt: refuse,
    recordRun: refuse,
    leaderboard: refuse
  };
}
