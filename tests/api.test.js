/**
 * End-to-end API tests. Starts the real dev server (in-memory database) and
 * talks to it over HTTP, exactly like the game does.
 *
 *   npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { scoreRun } from '../shared/scoring.js';

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const COOLDOWN_MS = 300;
let server;
let ITEMS;

before(async () => {
  server = spawn(process.execPath, ['scripts/dev-server.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(PORT), SCORE_COOLDOWN_MS: String(COOLDOWN_MS), SUPABASE_URL: '', SUPABASE_SECRET_KEY: '' },
    stdio: 'pipe'
  });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => { if (String(chunk).includes('dev server')) resolve(); });
    server.on('error', reject);
    setTimeout(() => reject(new Error('server did not start')), 8000);
  });
  ITEMS = (await (await fetch(`${BASE}/api/items`)).json()).items;
});

after(() => server.kill());

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, { method = 'GET', body, key } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Player-Key': key } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; } // 404 pages are plain text
  return { status: res.status, headers: res.headers, body: parsed };
}

/** Build a balanced Level 1 item set: tier 1, at most 2 per bin. */
function level1Items() {
  const byBin = {};
  for (const item of ITEMS.filter((i) => i.tier === 1)) (byBin[item.bin] ||= []).push(item);
  return [byBin.biodegradable[0], byBin.biodegradable[1], byBin.recyclable[0], byBin.residual[0], byBin.hazardous[0]];
}

function runBody(nickname, items, binsChosen, extra = {}) {
  return {
    nickname,
    level: 1,
    runId: randomUUID(),
    items: items.map((i) => i.id),
    drops: items.map((item, n) => ({ itemId: item.id, bin: binsChosen[n] ?? item.bin, seconds: 2 + n, hinted: false })),
    durationSec: 40,
    endReason: 'cleared',
    score: 999999, // a fake score from a "cheating" browser: must be ignored
    ...extra
  };
}

test('content endpoints return the item pool and levels', async () => {
  const items = await call('/api/items');
  assert.equal(items.status, 200);
  assert.equal(items.body.items.length, 32);
  const levels = await call('/api/levels');
  assert.deepEqual(levels.body.levels.map((l) => [l.number, l.itemCount, l.passAccuracy]), [[1, 5, 0.6], [2, 10, 0.8], [3, 15, 0.86]]);
  const health = await call('/api/health');
  assert.equal(health.body.ok, true);
  assert.equal(health.body.mode, 'memory');
});

test('nicknames are validated and owned by the first device', async () => {
  for (const [nickname, code] of [['', 'empty'], ['ThisNameIsTooLong', 'tooLong'], ['<script>', 'badChars'], ['Sh1t_head', 'notAllowed']]) {
    const res = await call('/api/progress', { method: 'POST', body: { nickname } });
    assert.equal(res.status, 400, nickname);
    assert.equal(res.body.error.code, `nickname_${code}`);
  }
  const created = await call('/api/progress', { method: 'POST', body: { nickname: '  Grape   Kid ' } });
  assert.equal(created.status, 201);
  assert.equal(created.body.nickname, 'Grape Kid', 'spaces are cleaned and "Grape" is allowed');
  assert.ok(created.body.playerKey.length >= 30);

  const stolen = await call('/api/progress', { method: 'POST', body: { nickname: 'grape kid' } });
  assert.equal(stolen.status, 409, 'same name, different case, no key -> taken');

  const back = await call('/api/progress', { method: 'POST', body: { nickname: 'Grape Kid', discovered: ['tin-can', 'fake-item'] }, key: created.body.playerKey });
  assert.equal(back.status, 200);
  assert.deepEqual(back.body.discovered, ['tin-can']);
  assert.equal(back.body.playerKey, undefined, 'the key is only ever sent once');

  const wrongKey = await call('/api/progress?nickname=Grape%20Kid', { key: 'x'.repeat(32) });
  assert.equal(wrongKey.status, 403);
});

test('scores are recalculated on the server, levels unlock only by passing', async () => {
  const { body: player } = await call('/api/progress', { method: 'POST', body: { nickname: 'Kai' } });
  const key = player.playerKey;
  const items = level1Items();

  const locked = await call('/api/score', { method: 'POST', key, body: { ...runBody('Kai', items, []), level: 2 } });
  assert.equal(locked.status, 403);
  assert.equal(locked.body.error.code, 'level_locked');

  // 2 right, 3 wrong: the 3rd wrong ends the level ("no-chance"), so only 4 drops happen.
  const wrongBin = (item) => (item.bin === 'residual' ? 'recyclable' : 'residual');
  const failing = runBody('Kai', items, [undefined, undefined, wrongBin(items[2]), wrongBin(items[3]), wrongBin(items[4])], { endReason: 'no-chance' });
  const fail = await call('/api/score', { method: 'POST', key, body: failing });
  assert.equal(fail.status, 201, JSON.stringify(fail.body));
  assert.equal(fail.body.passed, false);
  assert.equal(fail.body.correct, 2);

  const tooFast = await call('/api/score', { method: 'POST', key, body: runBody('Kai', items, []) });
  assert.equal(tooFast.status, 429, 'second save inside the cooldown is refused');
  await wait(COOLDOWN_MS + 50);

  const good = runBody('Kai', items, []);
  const pass = await call('/api/score', { method: 'POST', key, body: good });
  assert.equal(pass.status, 201);
  const expected = scoreRun(good.drops, (id) => ITEMS.find((i) => i.id === id).bin).score;
  assert.equal(pass.body.score, expected, 'server score, not the fake 999999');
  assert.equal(pass.body.passed, true);
  assert.equal(pass.body.unlockedLevel, 2);
  assert.equal(pass.body.discovered.length, 5);

  await wait(COOLDOWN_MS + 50);
  const replay = await call('/api/score', { method: 'POST', key, body: good });
  assert.equal(replay.status, 409, 'same runId cannot be saved twice');

  const progress = await call('/api/progress?nickname=kai', { key });
  assert.equal(progress.status, 200);
  assert.equal(progress.body.unlockedLevel, 2);
  assert.equal(progress.body.levels[1].bestScore, expected);

  const board = await call('/api/leaderboard');
  assert.equal(board.body.players[0].nickname, 'Kai');
  assert.equal(board.body.players[0].totalScore, expected);
});

test('tampered runs are rejected', async () => {
  const { body: player } = await call('/api/progress', { method: 'POST', body: { nickname: 'Tester' } });
  const key = player.playerKey;
  const items = level1Items();
  const tier1 = ITEMS.filter((i) => i.tier === 1);
  const bio = tier1.filter((i) => i.bin === 'biodegradable');
  const hard = ITEMS.find((i) => i.tier === 3);

  const cases = {
    'wrong item count': runBody('Tester', items.slice(0, 4), []),
    'one bin only': runBody('Tester', bio.slice(0, 5), []),
    'too-hard item': runBody('Tester', [...items.slice(0, 4), hard], []),
    'unknown item': { ...runBody('Tester', items, []), items: [...items.slice(0, 4).map((i) => i.id), 'gold-bar'] },
    'item sorted twice': { ...runBody('Tester', items, []), drops: [...runBody('Tester', items, []).drops.slice(0, 4), runBody('Tester', items, []).drops[0]] },
    'too many mistakes': runBody('Tester', items, items.map((i) => (i.bin === 'residual' ? 'hazardous' : 'residual')), { endReason: 'no-chance' }),
    'too many hints': { ...runBody('Tester', items, []), drops: runBody('Tester', items, []).drops.map((d) => ({ ...d, hinted: true })) },
    'bad run id': { ...runBody('Tester', items, []), runId: 'not-a-uuid' }
  };
  for (const [name, body] of Object.entries(cases)) {
    const res = await call('/api/score', { method: 'POST', key, body });
    assert.ok([400, 422].includes(res.status), `${name}: got ${res.status} ${JSON.stringify(res.body)}`);
  }
});

/** A balanced item set for any level: round-robin over bins, tiers up to the level's max. */
function levelItems(level) {
  const byBin = {};
  for (const item of ITEMS.filter((i) => i.tier <= level.maxTier)) (byBin[item.bin] ||= []).push(item);
  const bins = Object.keys(byBin);
  const picked = [];
  for (let round = 0; picked.length < level.itemCount; round += 1) {
    for (const bin of bins) if (picked.length < level.itemCount && byBin[bin][round]) picked.push(byBin[bin][round]);
  }
  return picked;
}

test('full progression: levels unlock in order, Level 3 hearts are enforced', async () => {
  const levels = (await call('/api/levels')).body.levels;
  const { body: player } = await call('/api/progress', { method: 'POST', body: { nickname: 'Ranger3' } });
  const key = player.playerKey;
  const wrong = (item) => (item.bin === 'residual' ? 'recyclable' : 'residual');

  const submit = async (levelNumber, wrongCount, endReason) => {
    const level = levels.find((l) => l.number === levelNumber);
    const items = levelItems(level);
    // The first `wrongCount` items go in the wrong bin; the run stops after the
    // level would end (no more drops after hearts run out / pass is impossible).
    const binsChosen = items.map((item, n) => (n < wrongCount ? wrong(item) : item.bin));
    const dropsUsed = endReason === 'cleared' ? items.length : wrongCount;
    const body = { ...runBody('Ranger3', items, binsChosen, { level: levelNumber, endReason }) };
    body.drops = body.drops.slice(0, dropsUsed);
    await wait(COOLDOWN_MS + 50);
    return call('/api/score', { method: 'POST', key, body });
  };

  assert.equal((await submit(3, 0, 'cleared')).status, 403, 'Level 3 is locked at the start');
  let res = await submit(1, 0, 'cleared');
  assert.equal(res.body.unlockedLevel, 2);
  res = await submit(2, 2, 'cleared');
  assert.equal(res.status, 201);
  assert.equal(res.body.correct, 8);
  assert.equal(res.body.passed, true, '8 of 10 passes Level 2');
  assert.equal(res.body.unlockedLevel, 3);

  res = await submit(3, 3, 'lives');
  assert.equal(res.status, 201, 'three wrong drops then out of hearts is a valid run');
  assert.equal(res.body.passed, false);
  res = await submit(3, 4, 'lives');
  assert.equal(res.status, 422, 'a 4th wrong drop is impossible with 3 hearts');
  res = await submit(3, 2, 'cleared');
  assert.equal(res.body.correct, 13);
  assert.equal(res.body.passed, true, '13 of 15 passes Level 3');
  assert.equal(res.body.total, 15);

  const progress = await call('/api/progress?nickname=Ranger3', { key });
  assert.deepEqual(Object.keys(progress.body.levels), ['1', '2', '3']);
  assert.ok(Object.values(progress.body.levels).every((l) => l.passed));
});

test('routing and safety basics', async () => {
  assert.equal((await call('/api/score')).status, 405);
  assert.equal((await call('/api/nope')).status, 404);
  assert.equal((await call('/api/_lib/http')).status, 404, 'helpers are not routes');
  const env = await fetch(`${BASE}/.env.example`);
  assert.equal(env.status, 404, 'hidden files are never served');
  const page = await fetch(`${BASE}/`);
  assert.ok(page.headers.get('content-security-policy').includes("default-src 'self'"));
});
