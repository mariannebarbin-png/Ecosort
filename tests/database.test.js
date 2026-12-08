/**
 * Runs database/schema.sql and database/seed.sql on a real Postgres engine
 * (PGlite, Postgres compiled to WebAssembly) and checks:
 *   - both files run cleanly, twice (so re-running them in Supabase is safe)
 *   - the public role can read items/levels but NOT players, runs or progress
 *   - the public role cannot call the write functions
 *   - record_run keeps best scores, blocks duplicate run ids, unlocks levels
 *
 *   npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const schema = readFileSync(new URL('../database/schema.sql', import.meta.url), 'utf8');
const seed = readFileSync(new URL('../database/seed.sql', import.meta.url), 'utf8');

async function freshDb() {
  const db = new PGlite();
  // These roles exist in every Supabase project; we create look-alikes.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
  `);
  await db.exec(schema);
  await db.exec(seed);
  return db;
}

async function asRole(db, role, sql, params) {
  await db.exec(`set role ${role}`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

test('schema and seed run cleanly, and can be run again', async () => {
  const db = await freshDb();
  await db.exec(schema); // second time
  await db.exec(seed);
  const counts = await db.query(`
    select (select count(*) from items)::int as items,
           (select count(*) from levels)::int as levels,
           (select count(*) from bins)::int as bins`);
  assert.deepEqual(counts.rows[0], { items: 32, levels: 3, bins: 4 });
});

test('public (anon) role can read content but nothing about players', async () => {
  const db = await freshDb();
  const items = await asRole(db, 'anon', 'select id from items');
  assert.equal(items.rows.length, 32);
  const levels = await asRole(db, 'anon', 'select number from levels');
  assert.equal(levels.rows.length, 3);

  for (const table of ['players', 'runs', 'progress']) {
    await assert.rejects(asRole(db, 'anon', `select * from ${table}`), /permission denied/, table);
  }
  await assert.rejects(
    asRole(db, 'anon', `insert into items (id,name,bin,tier,basis,why,fun_fact,shape,color)
                        values ('hack','Hack','residual',1,'common_practice','x','y','box','#000000')`),
    /permission denied|row-level security/
  );
  await assert.rejects(asRole(db, 'anon', 'select * from get_leaderboard(10)'), /permission denied/);
  await assert.rejects(
    asRole(db, 'anon', `select add_discoveries('00000000-0000-4000-8000-000000000000', '{}')`),
    /permission denied/
  );
});

test('record_run keeps the best score, unlocks on pass, rejects duplicate run ids', async () => {
  const db = await freshDb();
  await db.exec('set role service_role');
  const { rows: [player] } = await db.query(
    `insert into players (nickname, key_hash) values ('Kai', $1) returning id`, ['a'.repeat(64)]);

  const run = (id, score, correct, passed) => db.query(
    'select * from record_run($1, $2, 1::smallint, $3, $4::smallint, 5::smallint, $5, 60, 0::smallint)',
    [id, player.id, score, correct, passed]);

  let r = await run('11111111-1111-4111-8111-111111111111', 300, 2, false);
  assert.deepEqual(r.rows[0], { best_score: 300, passed: false });
  r = await run('22222222-2222-4222-8222-222222222222', 700, 4, true);
  assert.deepEqual(r.rows[0], { best_score: 700, passed: true });
  r = await run('33333333-3333-4333-8333-333333333333', 100, 1, false);
  assert.deepEqual(r.rows[0], { best_score: 700, passed: true }, 'best score and pass are kept');

  await assert.rejects(run('33333333-3333-4333-8333-333333333333', 999, 5, true), /duplicate key/);

  const board = await db.query('select * from get_leaderboard(10)');
  assert.deepEqual(
    board.rows.map((row) => ({ ...row, total_score: Number(row.total_score) })),
    [{ nickname: 'Kai', total_score: 700, levels_cleared: 1 }]
  );

  const disc = await db.query(`select add_discoveries($1, array['banana-peel','not-real','banana-peel','tin-can']) as d`, [player.id]);
  assert.deepEqual(disc.rows[0].d, ['banana-peel', 'tin-can']);

  // Nicknames are unique regardless of upper/lower case.
  await assert.rejects(
    db.query(`insert into players (nickname, key_hash) values ('KAI', $1)`, ['b'.repeat(64)]),
    /duplicate key/
  );
  await db.exec('reset role');
});
