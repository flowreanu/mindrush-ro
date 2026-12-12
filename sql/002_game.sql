-- ===== Constants & helpers =====
create or replace function public._q_time() returns interval language sql immutable as $$ select interval '15 seconds' $$;
create or replace function public._reveal_time() returns interval language sql immutable as $$ select interval '5 seconds' $$;
create or replace function public._intro_time() returns interval language sql immutable as $$ select interval '4 seconds' $$;

create or replace function public._free_avatars() returns text[] language sql immutable as $$
  select array['default-fz','cheerful-gamer','clever-grandmother','detective','dj','female-astronaut','grey-cat-glasses','nerdy-student','quirky-professor']
$$;

create or replace function public._pts(p_level int, p_ms int) returns int language sql immutable as $$
  select round((100 + p_level * 20) * (0.5 + 0.5 * greatest(0, 1 - p_ms / 15000.0)))::int
$$;

create or replace function public._order(p_room uuid, p_qi int) returns int[] language sql immutable as $$
  select array_agg(i order by md5(p_room::text || ':' || p_qi || ':' || i)) from generate_series(1,4) i
$$;

create or replace function public._code() returns text language plpgsql as $$
declare c text; chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    c := '';
    for i in 1..5 loop c := c || substr(chars, 1 + floor(random()*length(chars))::int, 1); end loop;
    exit when not exists (select 1 from rooms where code = c);
  end loop;
  return c;
end $$;

create or replace function public._pick_questions() returns int[] language plpgsql as $$
declare res int[] := '{}'; math_slots int[]; lv int; qid int;
begin
  select array_agg(x) into math_slots from (select x from generate_series(0,14) x order by random() limit 3) s;
  for lv in 0..14 loop
    if lv = any(math_slots) then
      select id into qid from questions where level = lv and cat = 3 and not (id = any(res)) order by random() limit 1;
    else
      select id into qid from questions where level = lv and cat <> 3 and not (id = any(res)) order by random() limit 1;
    end if;
    if qid is null then
      select id into qid from questions where level between lv-1 and lv+1 and cat <> 3 and not (id = any(res)) order by random() limit 1;
    end if;
    if qid is null then
      select id into qid from questions where level = lv and not (id = any(res)) order by random() limit 1;
    end if;
    res := res || qid;
    qid := null;
  end loop;
  return res;
end $$;

create or replace function public._auth(p_player uuid, p_token text) returns public.players
language plpgsql as $$
declare pl players;
begin
  select p.* into pl from players p join player_secrets s on s.player_id = p.id
   where p.id = p_player and s.token_hash = extensions.digest(p_token, 'sha256');
  if pl.id is null then raise exception 'Sesiune invalidă. Intră din nou în cameră.'; end if;
  return pl;
end $$;

create or replace function public._unique_nick(p_room uuid, p_nick text) returns text language plpgsql as $$
declare n text := p_nick; i int := 2;
begin
  while exists (select 1 from players where room_id = p_room and lower(nickname) = lower(n)) loop
    n := left(p_nick, 13) || i; i := i + 1;
  end loop;
  return n;
end $$;

create or replace function public._new_player(p_room uuid, p_nick text, p_token text) returns uuid
language plpgsql as $$
declare uid uuid := auth.uid(); prof profiles; pid uuid; nick text; av text := 'default-fz';
begin
  if p_token is null or length(p_token) < 16 then raise exception 'Token invalid'; end if;
  if uid is not null then
    select * into prof from profiles where id = uid;
    if prof.nickname is null then raise exception 'Alege-ți mai întâi un nickname din profil.'; end if;
    select id into pid from players where room_id = p_room and profile_id = uid;
    if pid is not null then
      update player_secrets set token_hash = extensions.digest(p_token,'sha256') where player_id = pid;
      return pid;
    end if;
    nick := prof.nickname; av := prof.avatar;
  else
    nick := btrim(regexp_replace(coalesce(p_nick,''), '\s+', ' ', 'g'));
    if length(nick) < 2 or length(nick) > 16 then raise exception 'Nickname-ul trebuie să aibă 2–16 caractere.'; end if;
  end if;
  nick := _unique_nick(p_room, nick);
  insert into players(room_id, nickname, avatar, profile_id) values (p_room, nick, av, uid) returning id into pid;
  insert into player_secrets values (pid, extensions.digest(p_token,'sha256'));
  return pid;
end $$;

create or replace function public._rejoin(p_room uuid, p_token text) returns uuid language sql as $$
  select p.id from players p join player_secrets s on s.player_id = p.id
   where p.room_id = p_room and s.token_hash = extensions.digest(p_token,'sha256') limit 1
$$;

create or replace function public._add_bots(p_room uuid, p_n int) returns void language plpgsql as $$
declare names text[] := array['Vlad_99','Ioana.M','Mihnea','Bianca22','Radu_Quiz','Andreea','CristiG','Ela.b','Tudor','Sabina','Paul_ro','Denisa','Alex07','Irina','Matei','Corina','Sergiu','Larisa','Dragoș','Oana','Bogdan.T','Roxana','Ștefan','Miruna'];
        av text[] := _free_avatars(); i int; nm text;
begin
  for i in 1..greatest(p_n,0) loop
    nm := names[1 + floor(random()*array_length(names,1))::int];
    insert into players(room_id, nickname, avatar, is_bot, bot_skill)
    values (p_room, _unique_nick(p_room, nm), av[2 + floor(random()*(array_length(av,1)-1))::int], true, 0.5 + random()*0.35);
  end loop;
end $$;

create or replace function public._begin_question(p_room uuid) returns void language plpgsql as $$
declare r rooms; lv int; b record; pc real; ch int; ms int;
begin
  update rooms set phase = 'question', phase_at = now() where id = p_room returning * into r;
  select level into lv from questions where id = r.q_ids[r.q_index + 1];
  for b in select id, bot_skill from players where room_id = p_room and is_bot loop
    pc := greatest(0.2, b.bot_skill - lv * 0.03);
    ch := case when random() < pc then 1 else 2 + floor(random()*3)::int end;
    ms := (2500 + random() * 11000)::int;
    insert into answers values (b.id, p_room, r.q_index, ch, ms, ch = 1, case when ch = 1 then _pts(lv, ms) else 0 end)
    on conflict do nothing;
  end loop;
end $$;

create or replace function public._start(p_room uuid) returns void language plpgsql as $$
begin
  update rooms set status = 'playing', phase = 'intro', q_index = 0, phase_at = now(), q_ids = _pick_questions()
   where id = p_room;
end $$;

create or replace function public._finish(p_room uuid) returns void language plpgsql as $$
declare top int;
begin
  update rooms set status = 'finished', phase = 'done', phase_at = now() where id = p_room;
  select max(score) into top from players where room_id = p_room;
  update profiles pr set
    total_points = pr.total_points + p.score,
    balance = pr.balance + p.score,
    games = pr.games + 1,
    wins = pr.wins + case when p.score = top and top > 0 then 1 else 0 end,
    correct = pr.correct + p.correct,
    answered = pr.answered + (select count(*) from answers a where a.player_id = p.id)
  from players p
  where p.room_id = p_room and p.profile_id = pr.id and not p.is_bot;
end $$;

create or replace function public._tick(p_room uuid) returns void language plpgsql as $$
declare r rooms; humans int; total int; pending int;
begin
  select * into r from rooms where id = p_room for update;
  if r.id is null or r.status = 'finished' then return; end if;

  if r.status = 'lobby' then
    if r.kind = 'public' and r.start_at <= now() then
      select count(*) filter (where not is_bot), count(*) into humans, total from players where room_id = p_room;
      if humans = 0 then update rooms set status = 'finished', phase = 'done' where id = p_room; return; end if;
      perform _add_bots(p_room, 4 - total);
      perform _start(p_room);
    end if;
    return;
  end if;

  if r.phase = 'intro' and now() >= r.phase_at + _intro_time() then
    perform _begin_question(p_room);
  elsif r.phase = 'question' then
    select count(*) into pending from players p
     where p.room_id = p_room and not p.is_bot and p.last_seen > now() - interval '15 seconds'
       and not exists (select 1 from answers a where a.player_id = p.id and a.q_index = r.q_index);
    if now() >= r.phase_at + _q_time() or pending = 0 then
      update rooms set phase = 'reveal', phase_at = now() where id = p_room;
      update players p set
        score = coalesce((select sum(points) from answers a where a.player_id = p.id), 0),
        correct = (select count(*) from answers a where a.player_id = p.id and a.is_correct)
       where p.room_id = p_room;
    end if;
  elsif r.phase = 'reveal' and now() >= r.phase_at + _reveal_time() then
    if r.q_index < array_length(r.q_ids, 1) - 1 then
      update rooms set q_index = q_index + 1 where id = p_room;
      perform _begin_question(p_room);
    else
      perform _finish(p_room);
    end if;
  end if;
end $$;

-- ===== Public RPCs =====
create or replace function public.create_room(p_nick text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare rid uuid; pid uuid; c text := _code();
begin
  insert into rooms(code, kind) values (c, 'private') returning id into rid;
  pid := _new_player(rid, p_nick, p_token);
  update rooms set host_player = pid where id = rid;
  return jsonb_build_object('room_id', rid, 'player_id', pid, 'code', c);
end $$;

create or replace function public.join_room(p_code text, p_nick text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r rooms; pid uuid;
begin
  select * into r from rooms where code = upper(btrim(p_code));
  if r.id is null then raise exception 'Camera nu există.'; end if;
  pid := _rejoin(r.id, p_token);
  if pid is null then
    if r.status <> 'lobby' then raise exception 'Meciul a început deja.'; end if;
    if (select count(*) from players where room_id = r.id) >= 8 then raise exception 'Camera e plină (max. 8).'; end if;
    pid := _new_player(r.id, p_nick, p_token);
  end if;
  return jsonb_build_object('room_id', r.id, 'player_id', pid, 'code', r.code);
end $$;

create or replace function public.quick_match(p_nick text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r rooms; pid uuid;
begin
  select * into r from rooms
   where kind = 'public' and status = 'lobby' and start_at > now() + interval '2 seconds'
     and (select count(*) from players p where p.room_id = rooms.id) < 6
   order by start_at limit 1 for update skip locked;
  if r.id is null then
    insert into rooms(code, kind, start_at) values (_code(), 'public', now() + interval '15 seconds') returning * into r;
  end if;
  pid := _new_player(r.id, p_nick, p_token);
  return jsonb_build_object('room_id', r.id, 'player_id', pid, 'code', r.code);
end $$;

create or replace function public.start_room(p_room uuid, p_player uuid, p_token text, p_bots int) returns void
language plpgsql security definer set search_path = public as $$
declare pl players := _auth(p_player, p_token); r rooms; total int;
begin
  select * into r from rooms where id = p_room for update;
  if r.host_player <> pl.id then raise exception 'Doar gazda poate porni meciul.'; end if;
  if r.status <> 'lobby' then return; end if;
  select count(*) into total from players where room_id = p_room;
  perform _add_bots(p_room, least(greatest(coalesce(p_bots,0),0), 8 - total));
  perform _start(p_room);
end $$;

create or replace function public.poll(p_room uuid, p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players := _auth(p_player, p_token); r rooms; q questions; ord int[]; res jsonb; my answers;
        opts jsonb; correct_d int; hide jsonb := '[]'::jsonb;
begin
  update players set last_seen = now() where id = pl.id;
  perform _tick(p_room);
  select * into r from rooms where id = p_room;

  res := jsonb_build_object(
    'now', extract(epoch from clock_timestamp()),
    'code', r.code, 'kind', r.kind, 'status', r.status, 'phase', r.phase,
    'is_host', r.host_player = pl.id, 'me', pl.id, 'used_5050', pl.used_5050,
    'start_at', extract(epoch from r.start_at), 'phase_at', extract(epoch from r.phase_at),
    'q_index', r.q_index, 'q_total', coalesce(array_length(r.q_ids,1), 15),
    'q_time', 15, 'reveal_time', 5, 'intro_time', 4);

  res := res || jsonb_build_object('players', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'nick', p.nickname, 'avatar', p.avatar, 'bot', p.is_bot, 'score', p.score, 'correct', p.correct,
      'registered', p.profile_id is not null,
      'answered', r.phase = 'question' and not p.is_bot and exists (select 1 from answers a where a.player_id = p.id and a.q_index = r.q_index)
    ) order by p.score desc, p.joined_at), '[]'::jsonb) from players p where p.room_id = p_room));

  if r.status = 'playing' and r.phase in ('question','reveal') then
    select * into q from questions where id = r.q_ids[r.q_index + 1];
    ord := _order(p_room, r.q_index);
    select jsonb_agg(q.opts[o] order by k) into opts from unnest(ord) with ordinality as t(o, k);
    select * into my from answers where player_id = pl.id and q_index = r.q_index;
    res := res || jsonb_build_object('question', jsonb_build_object(
      'text', q.q, 'options', opts, 'level', q.level, 'cat', q.cat,
      'my_choice', case when my.player_id is null then null else array_position(ord, my.choice::int) - 1 end));
    if r.phase = 'reveal' then
      correct_d := array_position(ord, 1) - 1;
      res := res || jsonb_build_object('reveal', jsonb_build_object(
        'correct', correct_d,
        'my_points', coalesce(my.points, 0),
        'my_correct', coalesce(my.is_correct, false),
        'picks', (select coalesce(jsonb_agg(array_position(ord, a.choice::int) - 1), '[]'::jsonb)
                    from answers a where a.room_id = p_room and a.q_index = r.q_index)));
    end if;
  end if;
  return res;
end $$;

create or replace function public.answer(p_room uuid, p_player uuid, p_token text, p_choice int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players := _auth(p_player, p_token); r rooms; lv int; ord int[]; orig int; ms int;
begin
  select * into r from rooms where id = p_room;
  if pl.room_id <> p_room or r.status <> 'playing' or r.phase <> 'question' then return jsonb_build_object('ok', false); end if;
  if now() > r.phase_at + _q_time() or p_choice not between 0 and 3 then return jsonb_build_object('ok', false); end if;
  ord := _order(p_room, r.q_index);
  orig := ord[p_choice + 1];
  select level into lv from questions where id = r.q_ids[r.q_index + 1];
  ms := greatest(0, (extract(epoch from (clock_timestamp() - r.phase_at)) * 1000)::int);
  insert into answers values (pl.id, p_room, r.q_index, orig, ms, orig = 1, case when orig = 1 then _pts(lv, ms) else 0 end)
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'ms', ms);
end $$;

create or replace function public.fifty(p_room uuid, p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players := _auth(p_player, p_token); r rooms; ord int[]; hide int[];
begin
  select * into r from rooms where id = p_room;
  if pl.used_5050 or r.phase <> 'question' or pl.room_id <> p_room then return '[]'::jsonb; end if;
  update players set used_5050 = true where id = pl.id;
  ord := _order(p_room, r.q_index);
  select array_agg(array_position(ord, w) - 1) into hide
    from (select w from unnest(array[2,3,4]) w order by random() limit 2) s;
  return to_jsonb(hide);
end $$;

create or replace function public.set_nickname(p_nick text) returns void
language plpgsql security definer set search_path = public as $$
declare n text := btrim(p_nick);
begin
  if auth.uid() is null then raise exception 'Trebuie să fii logat.'; end if;
  if n !~ '^[A-Za-z0-9_.ăâîșțşţĂÂÎȘȚ]{3,16}$' then
    raise exception 'Nickname: 3–16 caractere (litere, cifre, _ sau .)';
  end if;
  begin
    update profiles set nickname = n where id = auth.uid();
  exception when unique_violation then
    raise exception 'Nickname-ul „%” e deja luat.', n;
  end;
end $$;

create or replace function public.set_avatar(p_avatar text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Trebuie să fii logat.'; end if;
  if not (p_avatar = any(_free_avatars())) then raise exception 'Avatarul ăsta va fi disponibil în magazin.'; end if;
  update profiles set avatar = p_avatar where id = auth.uid();
end $$;

-- ===== Permissions =====
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_room(text,text), public.join_room(text,text,text), public.quick_match(text,text),
  public.start_room(uuid,uuid,text,int), public.poll(uuid,uuid,text), public.answer(uuid,uuid,text,int),
  public.fifty(uuid,uuid,text) to anon, authenticated;
grant execute on function public.set_nickname(text), public.set_avatar(text) to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
