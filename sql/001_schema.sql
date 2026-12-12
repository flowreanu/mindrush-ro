create extension if not exists pgcrypto with schema extensions;

-- ===== Questions (hidden from clients) =====
create table public.questions (
  id serial primary key,
  level smallint not null,
  cat smallint not null,          -- 0 trivia,1 geo,2 science,3 math,4 movies,5 history
  q text not null,
  opts text[] not null            -- opts[1] is correct
);
create index on public.questions(level, cat);
alter table public.questions enable row level security;

-- ===== Profiles =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text unique,
  avatar text not null default 'default-fz',
  total_points int not null default 0,   -- never decreases, used for rank
  balance int not null default 0,        -- spendable in the future shop
  games int not null default 0,
  wins int not null default 0,
  correct int not null default 0,
  answered int not null default 0,
  created_at timestamptz not null default now()
);
create unique index profiles_nick_ci on public.profiles (lower(nickname));
alter table public.profiles enable row level security;
create policy "profiles readable" on public.profiles for select using (true);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== Rooms / players / answers =====
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  kind text not null check (kind in ('private','public')),
  status text not null default 'lobby' check (status in ('lobby','playing','finished')),
  phase text not null default 'intro',   -- intro | question | reveal
  host_player uuid,
  start_at timestamptz,
  q_ids int[],
  q_index int not null default -1,
  phase_at timestamptz,                  -- when the current phase started
  created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  nickname text not null,
  avatar text not null default 'default-fz',
  profile_id uuid references public.profiles(id) on delete set null,
  is_bot boolean not null default false,
  bot_skill real,
  score int not null default 0,
  correct int not null default 0,
  used_5050 boolean not null default false,
  last_seen timestamptz not null default now(),
  joined_at timestamptz not null default now()
);
create index on public.players(room_id);
alter table public.players enable row level security;

create table public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  token_hash bytea not null
);
alter table public.player_secrets enable row level security;

create table public.answers (
  player_id uuid not null references public.players(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  q_index int not null,
  choice smallint not null,     -- index into the ORIGINAL opts (1 = correct)
  ms int not null,
  is_correct boolean not null,
  points int not null,
  primary key (player_id, q_index)
);
create index on public.answers(room_id, q_index);
alter table public.answers enable row level security;
-- No policies on rooms/players/answers/secrets/questions: clients go through RPCs only.
