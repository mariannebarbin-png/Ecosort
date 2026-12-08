/**
 * In-memory "database" for local development and automated tests.
 *
 * It follows the same rules as the SQL functions in database/schema.sql
 * (unique nicknames, best-score upsert, duplicate run ids rejected), so the
 * API behaves the same with or without Supabase. Data is lost when the
 * server restarts, which is fine for local testing.
 */
import { randomUUID } from 'node:crypto';
import { bundledItems, bundledLevels } from './content.js';
import { RepoError } from './repo-errors.js';

// Module-level state so it survives between requests in the dev server.
const state = {
  players: new Map(),   // id -> player
  byNickname: new Map(), // lower(nickname) -> id
  progress: new Map(),  // `${playerId}:${level}` -> progress row
  runs: new Map()       // runId -> run row
};

export function createMemoryRepo() {
  const items = bundledItems();
  const levels = bundledLevels();
  const itemIds = new Set(items.map((i) => i.id));

  return {
    mode: 'memory',

    async ping() { return true; },
    async listItems() { return items.filter((i) => i.active); },
    async listLevels() { return levels; },

    async findPlayerByNickname(nickname) {
      const id = state.byNickname.get(nickname.toLowerCase());
      return id ? { ...state.players.get(id) } : null;
    },

    async createPlayer({ nickname, keyHash }) {
      const lower = nickname.toLowerCase();
      if (state.byNickname.has(lower)) throw new RepoError('taken');
      const player = { id: randomUUID(), nickname, keyHash, discovered: [], createdAt: new Date() };
      state.players.set(player.id, player);
      state.byNickname.set(lower, player.id);
      return { ...player };
    },

    async getProgress(playerId) {
      return [...state.progress.values()]
        .filter((row) => row.playerId === playerId)
        .sort((a, b) => a.level - b.level)
        .map((row) => ({ ...row }));
    },

    async addDiscoveries(playerId, ids) {
      const player = state.players.get(playerId);
      const merged = new Set(player.discovered);
      for (const id of ids) if (itemIds.has(id)) merged.add(id);
      player.discovered = [...merged].sort();
      return player.discovered;
    },

    async lastRunAt(playerId) {
      let latest = null;
      for (const run of state.runs.values()) {
        if (run.playerId === playerId && (!latest || run.createdAt > latest)) latest = run.createdAt;
      }
      return latest;
    },

    async recordRun(run) {
      if (state.runs.has(run.runId)) throw new RepoError('duplicate');
      state.runs.set(run.runId, { ...run, createdAt: new Date() });
      const key = `${run.playerId}:${run.level}`;
      const accuracy = Math.round((run.correct / run.total) * 1000) / 1000;
      const old = state.progress.get(key);
      const row = old
        ? {
          ...old,
          bestScore: Math.max(old.bestScore, run.score),
          bestAccuracy: Math.max(old.bestAccuracy, accuracy),
          passed: old.passed || run.passed,
          runsCount: old.runsCount + 1,
          updatedAt: new Date()
        }
        : {
          playerId: run.playerId, level: run.level, bestScore: run.score, bestAccuracy: accuracy,
          passed: run.passed, runsCount: 1, updatedAt: new Date()
        };
      state.progress.set(key, row);
      return { bestScore: row.bestScore, passed: row.passed };
    },

    async leaderboard(limit) {
      const totals = new Map();
      for (const row of state.progress.values()) {
        const t = totals.get(row.playerId) || { total: 0, cleared: 0, lastUpdate: 0 };
        t.total += row.bestScore;
        if (row.passed) t.cleared += 1;
        t.lastUpdate = Math.max(t.lastUpdate, row.updatedAt.getTime());
        totals.set(row.playerId, t);
      }
      return [...totals.entries()]
        .filter(([, t]) => t.total > 0)
        // Highest total first; on a tie, whoever got there first ranks higher.
        .sort((a, b) => b[1].total - a[1].total || a[1].lastUpdate - b[1].lastUpdate)
        .slice(0, limit)
        .map(([playerId, t]) => ({
          nickname: state.players.get(playerId).nickname,
          totalScore: t.total,
          levelsCleared: t.cleared
        }));
    }
  };
}

/** Test helper: wipe everything between test cases. */
export function resetMemoryRepo() {
  state.players.clear();
  state.byNickname.clear();
  state.progress.clear();
  state.runs.clear();
}
