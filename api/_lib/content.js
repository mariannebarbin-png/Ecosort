/**
 * Loads the bundled copies of the item pool and level settings
 * (data/items.json and data/levels.json).
 *
 * Used when no database is connected (local "memory" mode) and as a read-only
 * fallback on Vercel if Supabase is not configured yet. createRequire is used
 * (instead of fs) so Vercel's file tracer is sure to bundle the JSON files.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const itemsFile = require('../../data/items.json');
const levelsFile = require('../../data/levels.json');

export function bundledItems() {
  return itemsFile.items.map((item) => ({ ...item, active: true }));
}

export function bundledLevels() {
  return levelsFile.levels.map((level) => ({ ...level }));
}
