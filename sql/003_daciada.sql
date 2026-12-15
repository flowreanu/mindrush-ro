-- ================= DACIADA =================
create table if not exists public.dac_terr (id int primary key, name text not null, val int not null, cap int not null, nb int[] not null);
alter table public.dac_terr enable row level security;

create table if not exists public.dac_numq (id int primary key references public.questions(id) on delete cascade, val numeric not null);
alter table public.dac_numq enable row level security;

create table public.dac_rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  kind text not null check (kind in ('private','public')),
  status text not null default 'lobby',
  phase text not null default 'lobby',
  phase_at timestamptz not null default now(),
  host uuid, start_at timestamptz,
  owners int[] not null default array_fill(-1, array[18]),
  towers int[] not null default '{3,3,3}',
  alive boolean[] not null default '{t,t,t}',
  bonus int[] not null default '{0,0,0}',
  qno int not null default 0, q_id int, cur int, queue int[] not null default '{}',
  round int not null default 0, turn int not null default 0, turn_order int[] not null default '{}',
  attacker int, defender int, target int, winner int, win_how text,
  exp_count int not null default 0,
  log jsonb not null default '[]',
  created_at timestamptz not null default now()
);
alter table public.dac_rooms enable row level security;

create table public.dac_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.dac_rooms(id) on delete cascade,
  seat int not null, nickname text not null, avatar text not null default 'default-fz',
  profile_id uuid references public.profiles(id) on delete set null,
  is_bot boolean not null default false, bot_skill real,
  last_seen timestamptz not null default now(), joined_at timestamptz not null default now(),
  unique (room_id, seat)
);
alter table public.dac_players enable row level security;

create table public.dac_secrets (player_id uuid primary key references public.dac_players(id) on delete cascade, token_hash bytea not null);
alter table public.dac_secrets enable row level security;

create table public.dac_answers (
  room_id uuid not null references public.dac_rooms(id) on delete cascade,
  qno int not null, seat int not null,
  choice int, num numeric, ms int not null, correct boolean,
  primary key (room_id, qno, seat)
);
alter table public.dac_answers enable row level security;

-- ---------- helpers ----------
create or replace function public._dac_dur(p_phase text) returns interval language sql immutable as $$
  select case p_phase when 'intro' then interval '4 s' when 'exp_q' then interval '12 s' when 'exp_reveal' then interval '4 s'
    when 'exp_pick' then interval '8 s' when 'bat_pick' then interval '12 s' when 'bat_q' then interval '12 s'
    when 'bat_reveal' then interval '4 s' when 'bat_num' then interval '15 s' when 'bat_num_reveal' then interval '5 s'
    else interval '1 hour' end $$;

create or replace function public._dac_log(p_room uuid, p_msg text, p_kind text) returns void language sql as $$
  update dac_rooms set log = (jsonb_build_array(jsonb_build_object('m', p_msg, 'k', p_kind)) || log) - 8 where id = p_room $$;

create or replace function public._dac_nick(p_room uuid, p_seat int) returns text language sql as $$
  select nickname from dac_players where room_id = p_room and seat = p_seat $$;

create or replace function public._dac_auth(p_player uuid, p_token text) returns public.dac_players language plpgsql as $$
declare pl dac_players;
begin
  select p.* into pl from dac_players p join dac_secrets s on s.player_id = p.id
   where p.id = p_player and s.token_hash = extensions.digest(p_token, 'sha256');
  if pl.id is null then raise exception 'Sesiune invalidă. Intră din nou în cameră.'; end if;
  return pl;
end $$;

-- territories seat s may pick in expansion
create or replace function public._dac_exp_valid(r public.dac_rooms, s int) returns int[] language plpgsql as $$
declare adj int[];
begin
  select coalesce(array_agg(t.id), '{}') into adj from dac_terr t
   where r.owners[t.id+1] = -1 and exists (select 1 from unnest(t.nb) n where r.owners[n+1] = s);
  if array_length(adj,1) is null then
    select coalesce(array_agg(t.id), '{}') into adj from dac_terr t where r.owners[t.id+1] = -1;
  end if;
  return adj;
end $$;

-- enemy territories seat s may attack
create or replace function public._dac_bat_valid(r public.dac_rooms, s int) returns int[] language sql as $$
  select coalesce(array_agg(t.id), '{}') from dac_terr t
   where r.owners[t.id+1] >= 0 and r.owners[t.id+1] <> s and r.alive[r.owners[t.id+1]+1]
     and exists (select 1 from unnest(t.nb) n where r.owners[n+1] = s) $$;

create or replace function public._dac_scores(r public.dac_rooms) returns int[] language sql as $$
  select array[
    coalesce((select sum(val) from dac_terr t where r.owners[t.id+1] = 0),0)::int + r.bonus[1],
    coalesce((select sum(val) from dac_terr t where r.owners[t.id+1] = 1),0)::int + r.bonus[2],
    coalesce((select sum(val) from dac_terr t where r.owners[t.id+1] = 2),0)::int + r.bonus[3]] $$;

create or replace function public._dac_bot_mc(p_room uuid, p_qno int, p_qid int, p_seats int[]) returns void language plpgsql as $$
declare b record; lv int; ch int; ms int;
begin
  select level into lv from questions where id = p_qid;
  for b in select seat, bot_skill from dac_players where room_id = p_room and is_bot and seat = any(p_seats) loop
    ch := case when random() < greatest(.25, b.bot_skill - lv*.025) then 1 else 2 + floor(random()*3)::int end;
    ms := (1800 + random()*8500)::int;
    insert into dac_answers(room_id,qno,seat,choice,ms,correct) values (p_room,p_qno,b.seat,ch,ms,ch=1) on conflict do nothing;
  end loop;
end $$;

create or replace function public._dac_ask(p_room uuid, p_phase text, p_seats int[]) returns void language plpgsql as $$
declare q int; n int;
begin
  select id into q from questions where cat <> 3 and level between 2 and 11 order by random() limit 1;
  update dac_rooms set qno = qno + 1, q_id = q, phase = p_phase, phase_at = now() where id = p_room returning qno into n;
  perform _dac_bot_mc(p_room, n, q, p_seats);
end $$;

create or replace function public._dac_ask_num(p_room uuid, p_seats int[]) returns void language plpgsql as $$
declare q int; v numeric; n int; b record;
begin
  select id, val into q, v from dac_numq order by random() limit 1;
  update dac_rooms set qno = qno + 1, q_id = q, phase = 'bat_num', phase_at = now() where id = p_room returning qno into n;
  for b in select seat, bot_skill from dac_players where room_id = p_room and is_bot and seat = any(p_seats) loop
    insert into dac_answers(room_id,qno,seat,num,ms) values (p_room, n, b.seat,
      round(v * (1 + (random()-.5) * .6 * (1.1 - b.bot_skill))), (3000 + random()*9000)::int) on conflict do nothing;
  end loop;
end $$;

create or replace function public._dac_exp_next(p_room uuid) returns void language plpgsql as $$
declare r dac_rooms; s int; free int;
begin
  select * into r from dac_rooms where id = p_room;
  select count(*) into free from dac_terr t where r.owners[t.id+1] = -1;
  if free = 0 then perform _dac_battle_start(p_room); return; end if;
  -- next picker in queue who still has a valid pick
  while array_length(r.queue,1) is not null loop
    s := r.queue[1];
    update dac_rooms set queue = queue[2:], cur = s, phase = 'exp_pick', phase_at = now() where id = p_room;
    return;
  end loop;
  if r.exp_count >= 24 then
    -- safety: hand out the rest round-robin
    for free in select t.id from dac_terr t where r.owners[t.id+1] = -1 order by t.id loop
      r.owners[free+1] := (free % 3);
    end loop;
    update dac_rooms set owners = r.owners where id = p_room;
    perform _dac_battle_start(p_room); return;
  end if;
  update dac_rooms set exp_count = exp_count + 1 where id = p_room;
  perform _dac_ask(p_room, 'exp_q', '{0,1,2}');
end $$;

create or replace function public._dac_take(p_room uuid, s int, t int) returns void language plpgsql as $$
begin
  update dac_rooms set owners[t+1] = s where id = p_room;
  perform _dac_log(p_room, _dac_nick(p_room, s) || ' a ocupat ' || (select name from dac_terr where id = t), 'take');
  perform _dac_exp_next(p_room);
end $$;

create or replace function public._dac_battle_start(p_room uuid) returns void language plpgsql as $$
begin
  update dac_rooms set round = 1, turn = 0, turn_order = '{0,1,2}' where id = p_room;
  perform _dac_log(p_room, 'Începe bătălia pentru Dacia!', 'info');
  perform _dac_next_turn(p_room);
end $$;

create or replace function public._dac_next_turn(p_room uuid) returns void language plpgsql as $$
declare r dac_rooms; s int; tries int := 0; nalive int;
begin
  loop
    select * into r from dac_rooms where id = p_room;
    select count(*) into nalive from unnest(r.alive) a where a;
    if nalive <= 1 then perform _dac_finish(p_room); return; end if;
    r.turn := r.turn + 1;
    if r.turn > 3 then
      r.round := r.round + 1; r.turn := 1;
      if r.round > 4 then perform _dac_finish(p_room); return; end if;
      r.turn_order := array[(r.round-1)%3, r.round%3, (r.round+1)%3];
    end if;
    update dac_rooms set round = r.round, turn = r.turn, turn_order = r.turn_order where id = p_room;
    s := r.turn_order[r.turn];
    tries := tries + 1;
    if r.alive[s+1] and array_length(_dac_bat_valid(r, s),1) is not null then
      update dac_rooms set phase = 'bat_pick', phase_at = now(), cur = s, attacker = s, defender = null, target = null, winner = null, win_how = null where id = p_room;
      return;
    end if;
    if tries > 20 then perform _dac_finish(p_room); return; end if;
  end loop;
end $$;

create or replace function public._dac_attack(p_room uuid, s int, t int) returns void language plpgsql as $$
declare d int;
begin
  select owners[t+1] into d from dac_rooms where id = p_room;
  update dac_rooms set attacker = s, defender = d, target = t, cur = null where id = p_room;
  perform _dac_log(p_room, _dac_nick(p_room, s) || ' atacă ' || (select name from dac_terr where id = t) || ' (' || _dac_nick(p_room, d) || ')', 'attack');
  perform _dac_ask(p_room, 'bat_q', array[s, d]);
end $$;

create or replace function public._dac_apply(p_room uuid) returns void language plpgsql as $$
declare r dac_rooms; tn text; cap int; a text; d text;
begin
  select * into r from dac_rooms where id = p_room;
  select name, dac_terr.cap into tn, cap from dac_terr where id = r.target;
  a := _dac_nick(p_room, r.attacker); d := _dac_nick(p_room, r.defender);
  if r.winner = r.attacker then
    if cap >= 0 then
      r.towers[r.defender+1] := r.towers[r.defender+1] - 1;
      if r.towers[r.defender+1] <= 0 then
        for cap in select t.id from dac_terr t where r.owners[t.id+1] = r.defender loop r.owners[cap+1] := r.attacker; end loop;
        r.alive[r.defender+1] := false;
        update dac_rooms set towers = r.towers, owners = r.owners, alive = r.alive where id = p_room;
        perform _dac_log(p_room, a || ' a cucerit cetatea ' || tn || '! ' || d || ' a fost învins', 'castle');
      else
        update dac_rooms set towers = r.towers where id = p_room;
        perform _dac_log(p_room, a || ' a dărâmat un turn din ' || tn, 'tower');
      end if;
    else
      update dac_rooms set owners[r.target+1] = r.attacker where id = p_room;
      perform _dac_log(p_room, a || ' a cucerit ' || tn || ' de la ' || d, 'win');
    end if;
  else
    update dac_rooms set bonus[r.defender+1] = bonus[r.defender+1] + 100 where id = p_room;
    perform _dac_log(p_room, d || ' a apărat ' || tn || ' (+100)', 'defend');
  end if;
  perform _dac_next_turn(p_room);
end $$;

create or replace function public._dac_finish(p_room uuid) returns void language plpgsql as $$
declare r dac_rooms; sc int[]; p record; rk int;
begin
  select * into r from dac_rooms where id = p_room;
  sc := _dac_scores(r);
  update dac_rooms set status = 'finished', phase = 'done', phase_at = now(), cur = null where id = p_room;
  for p in select * from dac_players where room_id = p_room and profile_id is not null and not is_bot loop
    select count(*) + 1 into rk from unnest(sc) x where x > sc[p.seat+1];
    update profiles set
      total_points = total_points + case rk when 1 then 1500 when 2 then 800 else 400 end,
      balance = balance + case rk when 1 then 1500 when 2 then 800 else 400 end,
      games = games + 1, wins = wins + case when rk = 1 then 1 else 0 end
    where id = p.profile_id;
  end loop;
end $$;

create or replace function public._dac_start(p_room uuid) returns void language plpgsql as $$
declare perm int[]; o int[] := array_fill(-1, array[18]); total int; i int;
begin
  select count(*) into total from dac_players where room_id = p_room;
  for i in total..2 loop
    insert into dac_players(room_id, seat, nickname, avatar, is_bot, bot_skill)
    values (p_room, i, (array['Burebista','Decebal','Zamolxis','Dromihete','Comosicus','Scorilo','Duras','Rubobostes'])[1+floor(random()*8)::int] || '_bot',
            (_free_avatars())[2 + floor(random()*8)::int], true, .55 + random()*.3);
  end loop;
  select array_agg(x order by random()) into perm from generate_series(0,2) x;
  o[3+1] := perm[1]; o[8+1] := perm[2]; o[16+1] := perm[3];
  update dac_rooms set status = 'playing', phase = 'intro', phase_at = now(), owners = o, towers = '{3,3,3}', alive = '{t,t,t}',
    bonus = '{0,0,0}', queue = '{}', exp_count = 0, round = 0, turn = 0, log = '[]' where id = p_room;
end $$;

create or replace function public._dac_tick(p_room uuid) returns void language plpgsql as $$
declare r dac_rooms; el interval; pending int; s int; v int[]; t int; a dac_answers; d dac_answers; cv numeric;
begin
  select * into r from dac_rooms where id = p_room for update;
  if r.id is null or r.status = 'finished' then return; end if;
  if r.status = 'lobby' then
    if r.kind = 'public' and r.start_at <= now() then perform _dac_start(p_room); end if;
    return;
  end if;
  el := now() - r.phase_at;

  if r.phase = 'intro' and el >= _dac_dur('intro') then
    perform _dac_ask(p_room, 'exp_q', '{0,1,2}');

  elsif r.phase in ('exp_q','bat_q','bat_num') then
    select count(*) into pending from dac_players p
     where p.room_id = p_room and not p.is_bot and p.last_seen > now() - interval '15 seconds'
       and (r.phase = 'exp_q' or p.seat in (r.attacker, r.defender))
       and not exists (select 1 from dac_answers x where x.room_id = p_room and x.qno = r.qno and x.seat = p.seat);
    if el >= _dac_dur(r.phase) or pending = 0 then
      if r.phase = 'exp_q' then
        select coalesce(array_agg(seat order by ms), '{}') into v from dac_answers where room_id = p_room and qno = r.qno and correct;
        update dac_rooms set phase = 'exp_reveal', phase_at = now(), queue = v where id = p_room;
      elsif r.phase = 'bat_q' then
        select * into a from dac_answers where room_id = p_room and qno = r.qno and seat = r.attacker;
        select * into d from dac_answers where room_id = p_room and qno = r.qno and seat = r.defender;
        if coalesce(a.correct,false) and not coalesce(d.correct,false) then s := r.attacker;
        elsif coalesce(d.correct,false) and not coalesce(a.correct,false) then s := r.defender;
        elsif coalesce(a.correct,false) and coalesce(d.correct,false) then s := case when a.ms < d.ms then r.attacker else r.defender end;
        else s := null; end if;
        update dac_rooms set phase = 'bat_reveal', phase_at = now(), winner = s,
          win_how = case when s is null then 'none' when coalesce(a.correct,false) and coalesce(d.correct,false) then 'speed' else 'answer' end where id = p_room;
      else
        select val into cv from dac_numq where id = r.q_id;
        select * into a from dac_answers where room_id = p_room and qno = r.qno and seat = r.attacker;
        select * into d from dac_answers where room_id = p_room and qno = r.qno and seat = r.defender;
        if a.num is null then s := r.defender;
        elsif d.num is null then s := r.attacker;
        elsif abs(a.num - cv) < abs(d.num - cv) then s := r.attacker;
        elsif abs(d.num - cv) < abs(a.num - cv) then s := r.defender;
        else s := case when a.ms < d.ms then r.attacker else r.defender end; end if;
        update dac_rooms set phase = 'bat_num_reveal', phase_at = now(), winner = s where id = p_room;
      end if;
    end if;

  elsif r.phase = 'exp_reveal' and el >= _dac_dur('exp_reveal') then
    perform _dac_exp_next(p_room);

  elsif r.phase = 'exp_pick' then
    if (select is_bot from dac_players where room_id = p_room and seat = r.cur) and el >= interval '1.5 s' or el >= _dac_dur('exp_pick') then
      v := _dac_exp_valid(r, r.cur);
      perform _dac_take(p_room, r.cur, v[1 + floor(random()*array_length(v,1))::int]);
    end if;

  elsif r.phase = 'bat_pick' then
    if (select is_bot from dac_players where room_id = p_room and seat = r.cur) and el >= interval '2 s' or el >= _dac_dur('bat_pick') then
      v := _dac_bat_valid(r, r.cur);
      -- bots prefer non-capital targets and weaker players
      select x into t from unnest(v) x join dac_terr tt on tt.id = x order by (tt.cap >= 0), random() limit 1;
      perform _dac_attack(p_room, r.cur, t);
    end if;

  elsif r.phase = 'bat_reveal' and el >= _dac_dur('bat_reveal') then
    if r.winner is null then
      perform _dac_log(p_room, 'Nimeni n-a răspuns corect — ' || (select name from dac_terr where id = r.target) || ' rămâne la ' || _dac_nick(p_room, r.defender), 'none');
      perform _dac_next_turn(p_room);
    else perform _dac_apply(p_room); end if;

  elsif r.phase = 'bat_num_reveal' and el >= _dac_dur('bat_num_reveal') then
    perform _dac_apply(p_room);
  end if;
end $$;

-- ---------- public RPCs ----------
create or replace function public._dac_new_player(p_room uuid, p_nick text, p_token text) returns uuid language plpgsql as $$
declare uid uuid := auth.uid(); prof profiles; pid uuid; nick text; av text := 'default-fz'; st int;
begin
  if p_token is null or length(p_token) < 16 then raise exception 'Token invalid'; end if;
  select p.id into pid from dac_players p join dac_secrets s on s.player_id = p.id
   where p.room_id = p_room and s.token_hash = extensions.digest(p_token,'sha256');
  if pid is not null then return pid; end if;
  if uid is not null then
    select * into prof from profiles where id = uid;
    if prof.nickname is null then raise exception 'Alege-ți mai întâi un nickname din profil.'; end if;
    select id into pid from dac_players where room_id = p_room and profile_id = uid;
    if pid is not null then update dac_secrets set token_hash = extensions.digest(p_token,'sha256') where player_id = pid; return pid; end if;
    nick := prof.nickname; av := prof.avatar;
  else
    nick := btrim(regexp_replace(coalesce(p_nick,''), '\s+', ' ', 'g'));
    if length(nick) < 2 or length(nick) > 16 then raise exception 'Nickname-ul trebuie să aibă 2–16 caractere.'; end if;
  end if;
  if (select status from dac_rooms where id = p_room) <> 'lobby' then raise exception 'Meciul a început deja.'; end if;
  select min(x) into st from generate_series(0,2) x where not exists (select 1 from dac_players where room_id = p_room and seat = x);
  if st is null then raise exception 'Camera e plină (3 jucători).'; end if;
  while exists (select 1 from dac_players where room_id = p_room and lower(nickname) = lower(nick)) loop nick := left(nick,14) || (st+1); end loop;
  insert into dac_players(room_id, seat, nickname, avatar, profile_id) values (p_room, st, nick, av, uid) returning id into pid;
  insert into dac_secrets values (pid, extensions.digest(p_token,'sha256'));
  return pid;
end $$;

create or replace function public.dac_create(p_nick text, p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid; pid uuid; c text := _code();
begin
  while exists (select 1 from dac_rooms where code = c) loop c := _code(); end loop;
  insert into dac_rooms(code, kind) values (c, 'private') returning id into rid;
  pid := _dac_new_player(rid, p_nick, p_token);
  update dac_rooms set host = pid where id = rid;
  return jsonb_build_object('room_id', rid, 'player_id', pid, 'code', c);
end $$;

create or replace function public.dac_join(p_code text, p_nick text, p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r dac_rooms; pid uuid;
begin
  select * into r from dac_rooms where code = upper(btrim(p_code));
  if r.id is null then raise exception 'Camera nu există.'; end if;
  pid := _dac_new_player(r.id, p_nick, p_token);
  return jsonb_build_object('room_id', r.id, 'player_id', pid, 'code', r.code);
end $$;

create or replace function public.dac_quick(p_nick text, p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r dac_rooms; pid uuid; c text;
begin
  select * into r from dac_rooms where kind = 'public' and status = 'lobby' and start_at > now() + interval '2 seconds'
     and (select count(*) from dac_players p where p.room_id = dac_rooms.id) < 3
   order by start_at limit 1 for update skip locked;
  if r.id is null then
    c := _code(); while exists (select 1 from dac_rooms where code = c) loop c := _code(); end loop;
    insert into dac_rooms(code, kind, start_at) values (c, 'public', now() + interval '15 seconds') returning * into r;
  end if;
  pid := _dac_new_player(r.id, p_nick, p_token);
  return jsonb_build_object('room_id', r.id, 'player_id', pid, 'code', r.code);
end $$;

create or replace function public.dac_start(p_room uuid, p_player uuid, p_token text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare pl dac_players := _dac_auth(p_player, p_token); r dac_rooms;
begin
  select * into r from dac_rooms where id = p_room for update;
  if r.host <> pl.id then raise exception 'Doar gazda poate porni meciul.'; end if;
  if r.status = 'lobby' then perform _dac_start(p_room); end if;
end $$;

create or replace function public.dac_poll(p_room uuid, p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pl dac_players := _dac_auth(p_player, p_token); r dac_rooms; q questions; ord int[]; res jsonb; opts jsonb; sc int[]; cv numeric;
begin
  update dac_players set last_seen = now() where id = pl.id;
  perform _dac_tick(p_room);
  select * into r from dac_rooms where id = p_room;
  sc := _dac_scores(r);
  res := jsonb_build_object('now', extract(epoch from clock_timestamp()), 'code', r.code, 'kind', r.kind, 'status', r.status, 'phase', r.phase,
    'phase_at', extract(epoch from r.phase_at), 'dur', extract(epoch from _dac_dur(r.phase)), 'start_at', extract(epoch from r.start_at),
    'me', pl.seat, 'is_host', r.host = pl.id, 'owners', to_jsonb(r.owners), 'towers', to_jsonb(r.towers), 'alive', to_jsonb(r.alive),
    'scores', to_jsonb(sc), 'round', r.round, 'turn', r.turn, 'cur', r.cur, 'attacker', r.attacker, 'defender', r.defender, 'target', r.target,
    'winner', r.winner, 'win_how', r.win_how, 'log', r.log, 'queue', to_jsonb(r.queue), 'qno', r.qno,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'nick', nickname, 'avatar', avatar, 'bot', is_bot, 'registered', profile_id is not null) order by seat), '[]') from dac_players where room_id = p_room));
  if r.phase in ('exp_pick') and r.cur = pl.seat then res := res || jsonb_build_object('valid', to_jsonb(_dac_exp_valid(r, pl.seat))); end if;
  if r.phase in ('bat_pick') and r.cur = pl.seat then res := res || jsonb_build_object('valid', to_jsonb(_dac_bat_valid(r, pl.seat))); end if;
  if r.phase in ('exp_q','exp_reveal','bat_q','bat_reveal') then
    select * into q from questions where id = r.q_id;
    ord := _order(p_room, r.qno);
    select jsonb_agg(q.opts[o] order by k) into opts from unnest(ord) with ordinality as t(o, k);
    res := res || jsonb_build_object('question', jsonb_build_object('text', q.q, 'options', opts, 'cat', q.cat,
      'my', (select array_position(ord, choice) - 1 from dac_answers where room_id = p_room and qno = r.qno and seat = pl.seat)));
    if r.phase in ('exp_reveal','bat_reveal') then
      res := res || jsonb_build_object('reveal', jsonb_build_object('correct', array_position(ord, 1) - 1,
        'answers', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'choice', array_position(ord, choice) - 1, 'ms', ms, 'ok', correct)), '[]')
                    from dac_answers where room_id = p_room and qno = r.qno)));
    else
      res := res || jsonb_build_object('answered', (select coalesce(jsonb_agg(seat), '[]') from dac_answers where room_id = p_room and qno = r.qno));
    end if;
  end if;
  if r.phase in ('bat_num','bat_num_reveal') then
    select * into q from questions where id = r.q_id;
    res := res || jsonb_build_object('numq', jsonb_build_object('text', q.q,
      'my', (select num from dac_answers where room_id = p_room and qno = r.qno and seat = pl.seat)));
    if r.phase = 'bat_num_reveal' then
      select val into cv from dac_numq where id = r.q_id;
      res := res || jsonb_build_object('numreveal', jsonb_build_object('correct', cv,
        'answers', (select coalesce(jsonb_agg(jsonb_build_object('seat', seat, 'num', num, 'ms', ms)), '[]') from dac_answers where room_id = p_room and qno = r.qno)));
    else
      res := res || jsonb_build_object('answered', (select coalesce(jsonb_agg(seat), '[]') from dac_answers where room_id = p_room and qno = r.qno));
    end if;
  end if;
  return res;
end $$;

create or replace function public.dac_answer(p_room uuid, p_player uuid, p_token text, p_choice int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pl dac_players := _dac_auth(p_player, p_token); r dac_rooms; ord int[]; o int; ms int;
begin
  select * into r from dac_rooms where id = p_room;
  if pl.room_id <> p_room or p_choice not between 0 and 3 or now() > r.phase_at + _dac_dur(r.phase) then return '{"ok":false}'; end if;
  if not (r.phase = 'exp_q' or (r.phase = 'bat_q' and pl.seat in (r.attacker, r.defender))) then return '{"ok":false}'; end if;
  ord := _order(p_room, r.qno); o := ord[p_choice+1];
  ms := greatest(0, (extract(epoch from clock_timestamp() - r.phase_at) * 1000)::int);
  insert into dac_answers(room_id,qno,seat,choice,ms,correct) values (p_room, r.qno, pl.seat, o, ms, o = 1) on conflict do nothing;
  return jsonb_build_object('ok', true, 'ms', ms);
end $$;

create or replace function public.dac_num(p_room uuid, p_player uuid, p_token text, p_val numeric) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pl dac_players := _dac_auth(p_player, p_token); r dac_rooms; ms int;
begin
  select * into r from dac_rooms where id = p_room;
  if pl.room_id <> p_room or r.phase <> 'bat_num' or pl.seat not in (r.attacker, r.defender) or now() > r.phase_at + _dac_dur(r.phase) then return '{"ok":false}'; end if;
  ms := greatest(0, (extract(epoch from clock_timestamp() - r.phase_at) * 1000)::int);
  insert into dac_answers(room_id,qno,seat,num,ms) values (p_room, r.qno, pl.seat, p_val, ms) on conflict do nothing;
  return jsonb_build_object('ok', true, 'ms', ms);
end $$;

create or replace function public.dac_pick(p_room uuid, p_player uuid, p_token text, p_terr int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pl dac_players := _dac_auth(p_player, p_token); r dac_rooms;
begin
  select * into r from dac_rooms where id = p_room for update;
  if r.cur is distinct from pl.seat then return '{"ok":false}'; end if;
  if r.phase = 'exp_pick' and p_terr = any(_dac_exp_valid(r, pl.seat)) then perform _dac_take(p_room, pl.seat, p_terr); return '{"ok":true}';
  elsif r.phase = 'bat_pick' and p_terr = any(_dac_bat_valid(r, pl.seat)) then perform _dac_attack(p_room, pl.seat, p_terr); return '{"ok":true}';
  end if;
  return '{"ok":false}';
end $$;

-- helpers inherit search path
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like '\_dac%' loop
    execute format('alter function %s set search_path = public, extensions', f.sig);
  end loop; end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_room(text,text), public.join_room(text,text,text), public.quick_match(text,text),
  public.start_room(uuid,uuid,text,int), public.poll(uuid,uuid,text), public.answer(uuid,uuid,text,int),
  public.fifty(uuid,uuid,text), public.dac_create(text,text), public.dac_join(text,text,text), public.dac_quick(text,text),
  public.dac_start(uuid,uuid,text), public.dac_poll(uuid,uuid,text), public.dac_answer(uuid,uuid,text,int),
  public.dac_num(uuid,uuid,text,numeric), public.dac_pick(uuid,uuid,text,int) to anon, authenticated;
grant execute on function public.set_nickname(text), public.set_avatar(text) to authenticated;
