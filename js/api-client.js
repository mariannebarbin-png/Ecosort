/**
 * api-client.js - every call from the game to our /api backend.
 *
 * The game must still work if the API is down (school Wi-Fi, paused
 * database). So content loading falls back to the bundled JSON files in
 * /data, which have exactly the same shape as the API answers.
 */
import { CONFIG } from './config.js';
import { BIN_IDS } from '../shared/scoring.js';

async function request(path, { method = 'GET', body, key } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.apiTimeoutMs);
  try {
    const res = await fetch(path, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(key ? { 'X-Player-Key': key } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty or non-JSON body */ }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    // Network error or timeout: status 0 means "could not reach the server".
    return { ok: false, status: 0, data: null, error: err };
  } finally {
    clearTimeout(timer);
  }
}

function validItems(list) {
  return Array.isArray(list) && list.length > 0
    && list.every((i) => typeof i.id === 'string' && typeof i.name === 'string' && BIN_IDS.includes(i.bin));
}

function validLevels(list) {
  return Array.isArray(list) && list.length > 0
    && list.every((l) => Number.isInteger(l.number) && Number.isInteger(l.itemCount) && l.passAccuracy > 0);
}

export const api = {
  /** Items + levels from the API, or from /data if the API fails. */
  async loadContent() {
    const [itemsRes, levelsRes] = await Promise.all([request('api/items'), request('api/levels')]);
    if (itemsRes.ok && levelsRes.ok && validItems(itemsRes.data?.items) && validLevels(levelsRes.data?.levels)) {
      return { items: itemsRes.data.items, levels: levelsRes.data.levels, source: 'api' };
    }
    console.warn('[api] Could not load content from the API, using the bundled copy.');
    const [items, levels] = await Promise.all([
      fetch('data/items.json').then((r) => r.json()),
      fetch('data/levels.json').then((r) => r.json())
    ]);
    return { items: items.items, levels: levels.levels, source: 'local' };
  },

  /**
   * Claim a new nickname, or resume one this device owns. Items discovered
   * while offline are sent along so the server's Trash-pedia catches up.
   */
  claimOrResume(nickname, key, discovered = []) {
    return request('api/progress', { method: 'POST', body: { nickname, discovered: discovered.slice(0, 64) }, key });
  },

  getProgress(nickname, key) {
    return request(`api/progress?nickname=${encodeURIComponent(nickname)}`, { key });
  },

  submitRun(run, key) {
    return request('api/score', { method: 'POST', body: run, key });
  },

  leaderboard(limit = 10) {
    return request(`api/leaderboard?limit=${limit}`);
  }
};
