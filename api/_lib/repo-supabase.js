/**
 * Supabase (Postgres) data layer used in production.
 *
 * KEY SAFETY: this file runs only on the server (Vercel functions). It uses the
 * Supabase SECRET key (sb_secret_...), which skips row-level security, so it
 * must never be sent to the browser. The browser never talks to Supabase at
 * all; it only calls our /api endpoints.
 *
 * Writes go through SQL functions (record_run, add_discoveries,
 * get_leaderboard in database/schema.sql) so each one is a single atomic step
 * inside the database.
 */
import { createClient } from '@supabase/supabase-js';
import { RepoError } from './repo-errors.js';

const UNIQUE_VIOLATION = '23505';

function fail(error, context) {
  const err = new Error(`[supabase] ${context}: ${error.message}`);
  err.cause = error;
  throw err;
}

const toItem = (row) => ({
  id: row.id,
  name: row.name,
  bin: row.bin,
  tier: row.tier,
  basis: row.basis,
  basisRef: row.basis_ref,
  why: row.why,
  funFact: row.fun_fact,
  shape: row.shape,
  color: row.color,
  accent: row.accent,
  active: row.active
});

const toLevel = (row) => ({
  number: row.number,
  slug: row.slug,
  name: row.name,
  itemCount: row.item_count,
  passAccuracy: Number(row.pass_accuracy),
  timeLimitSec: row.time_limit_sec,
  hints: row.hints,
  lives: row.lives,
  maxTier: row.max_tier,
  areaSize: Number(row.area_size)
});

const toPlayer = (row) => ({
  id: row.id,
  nickname: row.nickname,
  keyHash: row.key_hash,
  discovered: row.discovered || []
});

export function createSupabaseRepo({ url, secretKey }) {
  const db = createClient(url, secretKey, {
    // Server-side client: no user sessions, nothing stored between requests.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  return {
    mode: 'supabase',

    async ping() {
      // A tiny real query. The daily cron calls this so a free Supabase
      // project sees activity and is not paused for being idle.
      const { error } = await db.from('levels').select('number').limit(1);
      if (error) fail(error, 'ping');
      return true;
    },

    async listItems() {
      const { data, error } = await db
        .from('items')
        .select('id,name,bin,tier,basis,basis_ref,why,fun_fact,shape,color,accent,active')
        .eq('active', true)
        .order('bin').order('tier').order('name');
      if (error) fail(error, 'listItems');
      return data.map(toItem);
    },

    async listLevels() {
      const { data, error } = await db.from('levels').select('*').order('number');
      if (error) fail(error, 'listLevels');
      return data.map(toLevel);
    },

    async findPlayerByNickname(nickname) {
      const { data, error } = await db
        .from('players')
        .select('id,nickname,key_hash,discovered')
        .eq('nickname_lower', nickname.toLowerCase())
        .maybeSingle();
      if (error) fail(error, 'findPlayer');
      return data ? toPlayer(data) : null;
    },

    async createPlayer({ nickname, keyHash }) {
      const { data, error } = await db
        .from('players')
        .insert({ nickname, key_hash: keyHash })
        .select('id,nickname,key_hash,discovered')
        .single();
      if (error && error.code === UNIQUE_VIOLATION) throw new RepoError('taken');
      if (error) fail(error, 'createPlayer');
      return toPlayer(data);
    },

    async getProgress(playerId) {
      const { data, error } = await db
        .from('progress')
        .select('level,best_score,best_accuracy,passed,runs_count')
        .eq('player_id', playerId)
        .order('level');
      if (error) fail(error, 'getProgress');
      return data.map((row) => ({
        level: row.level,
        bestScore: row.best_score,
        bestAccuracy: Number(row.best_accuracy),
        passed: row.passed,
        runsCount: row.runs_count
      }));
    },

    async addDiscoveries(playerId, ids) {
      const { data, error } = await db.rpc('add_discoveries', { p_player_id: playerId, p_items: ids });
      if (error) fail(error, 'addDiscoveries');
      return data || [];
    },

    async lastRunAt(playerId) {
      const { data, error } = await db
        .from('runs')
        .select('created_at')
        .eq('player_id', playerId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) fail(error, 'lastRunAt');
      return data ? new Date(data.created_at) : null;
    },

    async recordRun(run) {
      const { data, error } = await db.rpc('record_run', {
        p_run_id: run.runId,
        p_player_id: run.playerId,
        p_level: run.level,
        p_score: run.score,
        p_correct: run.correct,
        p_total: run.total,
        p_passed: run.passed,
        p_duration_sec: run.durationSec,
        p_hints_used: run.hintsUsed
      });
      if (error && error.code === UNIQUE_VIOLATION) throw new RepoError('duplicate');
      if (error) fail(error, 'recordRun');
      const row = Array.isArray(data) ? data[0] : data;
      return { bestScore: row.best_score, passed: row.passed };
    },

    async leaderboard(limit) {
      const { data, error } = await db.rpc('get_leaderboard', { p_limit: limit });
      if (error) fail(error, 'leaderboard');
      return data.map((row) => ({
        nickname: row.nickname,
        totalScore: Number(row.total_score),
        levelsCleared: row.levels_cleared
      }));
    }
  };
}
