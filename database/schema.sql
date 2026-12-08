-- =====================================================================
-- EcoSort database schema (Supabase / Postgres)
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Then run seed.sql. Running this file again is safe (it uses IF NOT
-- EXISTS / CREATE OR REPLACE where it can).
--
-- Who can do what:
--   * Browser / public (Supabase "anon" role, publishable key):
--       may READ bins, items and levels. Nothing else.
--       (The game does not even use this key today; it goes through /api.
--        These rules are a safety net in case the key is ever exposed.)
--   * Vercel API functions (Supabase "service_role", secret key):
--       full access. Row-level security does not apply to this role, which
--       is why the secret key lives ONLY in Vercel environment variables.
--   * Players, progress and runs have NO public policies at all, so the
--     public key cannot read or write them. All writes go through the API,
--     which validates them first.
-- =====================================================================

-- ---------- Content tables (public read) -----------------------------

create table if not exists public.bins (
  id          text primary key,             -- 'biodegradable' | 'recyclable' | 'residual' | 'hazardous'
  name        text not null,
  color_word  text not null,                -- what the game says out loud: GREEN, BLUE...
  color_hex   text not null check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order  smallint not null
);

create table if not exists public.items (
  id          text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name        text not null check (char_length(name) between 2 and 40),
  bin         text not null references public.bins(id),
  tier        smallint not null check (tier between 1 and 3),
  -- 'denr_draft' only if the DENR draft order names this material;
  -- otherwise 'common_practice'. The game shows this on every feedback card.
  basis       text not null check (basis in ('denr_draft', 'common_practice')),
  basis_ref   text,                         -- where in the draft, e.g. 'Sec. 5 table: wood'
  why         text not null,
  fun_fact    text not null,
  shape       text not null,                -- key in js/models.js (primitive model or .glb later)
  color       text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  accent      text check (accent is null or accent ~ '^#[0-9A-Fa-f]{6}$'),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint denr_items_have_a_reference check (basis <> 'denr_draft' or basis_ref is not null)
);
create index if not exists items_bin_tier_idx on public.items (bin, tier) where active;

create table if not exists public.levels (
  number          smallint primary key check (number between 1 and 9),
  slug            text not null unique,
  name            text not null,
  item_count      smallint not null check (item_count between 1 and 40),
  pass_accuracy   numeric(3,2) not null check (pass_accuracy > 0 and pass_accuracy <= 1),
  time_limit_sec  integer check (time_limit_sec is null or time_limit_sec between 30 and 1800),
  hints           smallint not null default 0 check (hints >= 0),
  lives           smallint check (lives is null or lives > 0),
  max_tier        smallint not null check (max_tier between 1 and 3),
  area_size       numeric(4,1) not null check (area_size between 6 and 60)  -- full width in meters
);

-- ---------- Player tables (no public access) ---------------------------

create table if not exists public.players (
  id              uuid primary key default gen_random_uuid(),
  nickname        text not null check (char_length(nickname) between 1 and 12
                                       and nickname ~ '^[A-Za-z0-9 _-]+$'),
  -- Case-insensitive uniqueness: "Kai" and "kai" are the same player.
  nickname_lower  text generated always as (lower(nickname)) stored unique,
  key_hash        text not null check (key_hash ~ '^[0-9a-f]{64}$'),  -- SHA-256 of the player key
  discovered      text[] not null default '{}',                        -- item ids for the Trash-pedia
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now()
);

create table if not exists public.runs (
  id            uuid primary key,            -- made by the browser; unique = no double saves
  player_id     uuid not null references public.players(id) on delete cascade,
  level         smallint not null references public.levels(number),
  score         integer not null check (score >= 0),
  correct       smallint not null check (correct >= 0),
  total         smallint not null check (total > 0 and correct <= total),
  passed        boolean not null,
  duration_sec  integer not null check (duration_sec >= 0),
  hints_used    smallint not null default 0 check (hints_used >= 0),
  created_at    timestamptz not null default now()
);
create index if not exists runs_player_recent_idx on public.runs (player_id, created_at desc);

create table if not exists public.progress (
  player_id      uuid not null references public.players(id) on delete cascade,
  level          smallint not null references public.levels(number),
  best_score     integer not null default 0 check (best_score >= 0),
  best_accuracy  numeric(4,3) not null default 0 check (best_accuracy between 0 and 1),
  passed         boolean not null default false,
  runs_count     integer not null default 0,
  updated_at     timestamptz not null default now(),
  primary key (player_id, level)
);
create index if not exists progress_level_score_idx on public.progress (level, best_score desc);

-- ---------- Functions used by the API ----------------------------------
-- Each write is ONE function call, so it happens all-or-nothing.

-- Save a checked run and keep the best score per level.
create or replace function public.record_run(
  p_run_id uuid, p_player_id uuid, p_level smallint, p_score integer,
  p_correct smallint, p_total smallint, p_passed boolean,
  p_duration_sec integer, p_hints_used smallint
) returns table (best_score integer, passed boolean)
language plpgsql
set search_path = public
as $$
begin
  -- A repeated run id fails here with a unique violation (the API answers 409).
  insert into runs (id, player_id, level, score, correct, total, passed, duration_sec, hints_used)
  values (p_run_id, p_player_id, p_level, p_score, p_correct, p_total, p_passed, p_duration_sec, p_hints_used);

  insert into progress as pr (player_id, level, best_score, best_accuracy, passed, runs_count, updated_at)
  values (p_player_id, p_level, p_score, round(p_correct::numeric / p_total, 3), p_passed, 1, now())
  on conflict (player_id, level) do update set
    best_score    = greatest(pr.best_score, excluded.best_score),
    best_accuracy = greatest(pr.best_accuracy, excluded.best_accuracy),
    passed        = pr.passed or excluded.passed,   -- once passed, always unlocked
    runs_count    = pr.runs_count + 1,
    updated_at    = case when excluded.best_score > pr.best_score then now() else pr.updated_at end;

  update players set last_seen_at = now() where id = p_player_id;

  return query
    select pr.best_score, pr.passed from progress pr
    where pr.player_id = p_player_id and pr.level = p_level;
end;
$$;

-- Add items to a player's Trash-pedia (ignores unknown ids and repeats).
create or replace function public.add_discoveries(p_player_id uuid, p_items text[])
returns text[]
language sql
set search_path = public
as $$
  update players p
  set discovered = array(
    select distinct x
    from unnest(p.discovered || coalesce(p_items, '{}')) as x
    where x in (select id from items)
    order by x
  )
  where p.id = p_player_id
  returning p.discovered;
$$;

-- Top players by the total of their best score in each level.
-- Ties: whoever reached that total first ranks higher.
create or replace function public.get_leaderboard(p_limit integer default 10)
returns table (nickname text, total_score bigint, levels_cleared integer)
language sql
stable
set search_path = public
as $$
  select p.nickname,
         sum(pr.best_score)::bigint as total_score,
         (count(*) filter (where pr.passed))::integer as levels_cleared
  from progress pr
  join players p on p.id = pr.player_id
  group by p.id, p.nickname
  having sum(pr.best_score) > 0
  order by total_score desc, max(pr.updated_at) asc
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

-- ---------- Row-level security -----------------------------------------

alter table public.bins     enable row level security;
alter table public.items    enable row level security;
alter table public.levels   enable row level security;
alter table public.players  enable row level security;
alter table public.runs     enable row level security;
alter table public.progress enable row level security;

drop policy if exists "Anyone can read bins" on public.bins;
create policy "Anyone can read bins" on public.bins
  for select to anon, authenticated using (true);

drop policy if exists "Anyone can read active items" on public.items;
create policy "Anyone can read active items" on public.items
  for select to anon, authenticated using (active);

drop policy if exists "Anyone can read levels" on public.levels;
create policy "Anyone can read levels" on public.levels
  for select to anon, authenticated using (true);

-- players, runs, progress: intentionally NO policies -> public access denied.

-- ---------- Grants (belt and braces) -----------------------------------
-- Row-level security already blocks the public roles; these grants make the
-- intent explicit and also stop the public key from calling the functions
-- through Supabase's /rpc endpoint.

revoke all on public.players, public.runs, public.progress from anon, authenticated;
revoke insert, update, delete on public.bins, public.items, public.levels from anon, authenticated;
grant select on public.bins, public.items, public.levels to anon, authenticated;

grant select, insert, update, delete on
  public.bins, public.items, public.levels, public.players, public.runs, public.progress
  to service_role;

revoke execute on function public.record_run(uuid, uuid, smallint, integer, smallint, smallint, boolean, integer, smallint) from public, anon, authenticated;
revoke execute on function public.add_discoveries(uuid, text[]) from public, anon, authenticated;
revoke execute on function public.get_leaderboard(integer) from public, anon, authenticated;
grant execute on function public.record_run(uuid, uuid, smallint, integer, smallint, smallint, boolean, integer, smallint) to service_role;
grant execute on function public.add_discoveries(uuid, text[]) to service_role;
grant execute on function public.get_leaderboard(integer) to service_role;
