// Daciada — server de joc. Rulează motorul din „Cucerește Germania” (engine.js) pe server,
// ca nimeni să nu poată trișa și jocul să continue chiar dacă gazda iese.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createState, applyMove, tick, botAction, BOT_NAMES } from './engine.js';

const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (msg) => json({ error: msg }, 400);
const QPHASES = ['expand-q', 'battle-q', 'conq-q', 'tie-q', 'duel-q'];
const AVATARS = ['cheerful-gamer', 'clever-grandmother', 'detective', 'dj', 'female-astronaut', 'grey-cat-glasses', 'nerdy-student', 'quirky-professor'];

async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function code() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => c[Math.floor(Math.random() * c.length)]).join('');
}
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

async function ensurePool(s) {
  if ((s.npool || []).length < 4) {
    const used = [...(s.nused || []), ...(s.npool || []).map((q) => q.src)];
    const { data } = await db.rpc('dg_numq', { n: 15, p_not: used });
    s.nused = [...(s.nused || []), ...(data || []).map((q) => q.id)].slice(-200);
    const add = (data || []).map((q) => ({ id: 'n' + q.id + '-' + Math.random().toString(36).slice(2, 6), src: q.id, text: q.q, answer: +q.a }));
    s.npool = [...(s.npool || []), ...add];
  }
  if ((s.qpool || []).length >= 6) return;
  const { data } = await db.rpc('dg_questions', { n: 25 });
  const add = (data || []).map((q) => {
    const order = shuffle([0, 1, 2, 3]);
    return { id: 'q' + q.id + '-' + Math.random().toString(36).slice(2, 6), text: q.q, cat: q.cat, options: order.map((k) => q.opts[k]), answer: order.indexOf(0) };
  });
  s.qpool = [...(s.qpool || []), ...add];
}

// who is calling: logged-in user (JWT) → profile; otherwise guest
async function whoAmI(req) {
  const h = req.headers.get('authorization') || '';
  const jwt = h.replace(/^Bearer\s+/i, '');
  if (jwt.split('.').length !== 3) return null;
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return null;
  const { data: p } = await db.from('profiles').select('id,nickname,avatar,name_fx,prs,role,banned_until').eq('id', data.user.id).maybeSingle();
  return p;
}

function addBots(s, now) {
  const used = new Set(s.players.map((p) => p.name));
  while (s.players.length < 3) {
    const nm = shuffle(BOT_NAMES.filter((n) => !used.has(n)))[0] || 'Dac';
    used.add(nm);
    s = applyMove(s, 'bot-' + Math.random().toString(36).slice(2, 8), { type: 'join', name: nm, bot: true }, now);
    const p = s.players[s.players.length - 1];
    p.avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  }
  return s;
}

function runBots(s, now) {
  const start = (s.deadline || now) - (s.timer?.ms || 0);
  const plan = {};
  for (let i = 0; i < s.players.length; i++) {
    if (!s.players[i].bot) continue;
    const a = botAction(s, i);
    if (!a) continue;
    const key = `${s.timer.seq}:${i}:${a.move.type}`;
    plan[key] = (s.botPlan || {})[key] || { due: start + a.delay, move: a.move };
  }
  s.botPlan = plan;
  for (const [key, p] of Object.entries(plan)) {
    if (now < p.due) continue;
    const i = +key.split(':')[1];
    if (!s.players[i]?.bot) continue;
    const before = s.timer.seq;
    s = applyMove(s, s.players[i].id, p.move, now);
    if (s.timer.seq !== before) break; // phase changed: replan next call
  }
  return s;
}

function sanitize(s, meId) {
  const c = structuredClone(s);
  const me = c.players.findIndex((p) => p.id === meId);
  delete c.qpool; delete c.npool; delete c.nused; delete c.stats; delete c.botPlan; delete c.pending; delete c.turnBase;
  if (c.q && QPHASES.includes(c.phase)) {
    delete c.q.answer;
    c.answers = Object.fromEntries(Object.entries(c.answers || {}).map(([k, v]) => [k, +k === me ? v : { done: true }]));
  }
  c.players = c.players.map((p) => ({ name: p.name, bot: !!p.bot, color: p.color, avatar: p.avatar || 'default-fz', reg: !!p.reg, left: !!p.left, fx: p.fx || null, role: p.role || null }));
  return { state: c, me };
}

async function award(s, gameId) {
  if (s.awarded || s.status !== 'finished') return s;
  s.awarded = true;
  const order = s.players.map((_, i) => i).sort((a, b) => s.scores[b] - s.scores[a]);
  const { data: rows } = await db.from('dg_players').select('id,profile_id').eq('game_id', gameId);
  for (const r of rows || []) {
    if (!r.profile_id) continue;
    const i = s.players.findIndex((p) => p.id === r.id);
    if (i < 0) continue;
    const rank = order.indexOf(i);
    const st = (s.stats || {})[i] || { ma: 0, mc: 0, ms: 0, na: 0, ns: 0 };
    await db.rpc('dg_award', { p_profile: r.profile_id, p_points: [1500, 800, 400][rank] || 400, p_win: rank === 0,
      p_ma: st.ma, p_mc: st.mc, p_ms: +st.ms.toFixed(4), p_na: st.na, p_ns: +st.ns.toFixed(4) });
  }
  return s;
}

// load → change → save with optimistic locking
async function withGame(gameId, fn) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: g } = await db.from('dg_games').select('*').eq('id', gameId).maybeSingle();
    if (!g) throw new Error('Camera nu există.');
    const before = JSON.stringify(g.state);
    let s = structuredClone(g.state);
    const now = Date.now();
    if (s.status !== 'finished') await ensurePool(s);
    s = await fn(s, now, g);
    if (s.status === 'playing') await ensurePool(s);
    if (JSON.stringify(s) === before) return { g, s };
    const { data: upd } = await db.from('dg_games').update({ state: s, version: g.version + 1 }).eq('id', gameId).eq('version', g.version).select('id');
    if (upd && upd.length) return { g, s };
  }
  throw new Error('Serverul e ocupat, încearcă din nou.');
}

async function newPlayer(gameId, nick, token, prof) {
  const { data, error } = await db.from('dg_players').insert({ game_id: gameId, token_hash: await sha(token), profile_id: prof?.id || null, nickname: nick, avatar: prof?.avatar || 'default-fz' }).select('id').single();
  if (error) throw new Error('Nu am putut intra în cameră.');
  return data.id;
}
async function findMe(gameId, token) {
  const { data } = await db.from('dg_players').select('*').eq('game_id', gameId).eq('token_hash', await sha(token)).maybeSingle();
  return data;
}
function cleanNick(nick, prof) {
  const bu = prof?.banned_until;
  if (bu && (String(bu).includes('infinity') || new Date(bu).getTime() > Date.now())) {
    const t = new Date(bu);
    throw new Error('Contul tău e suspendat' + (isFinite(t) && t.getFullYear() < 9000 ? ' până la ' + t.toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest', dateStyle: 'short', timeStyle: 'short' }) : '') + '.');
  }
  if (prof) { if (!prof.nickname) throw new Error('Alege-ți mai întâi un nickname din profil.'); return prof.nickname; }
  const n = String(nick || '').replace(/\s+/g, ' ').trim();
  if (n.length < 2 || n.length > 16) throw new Error('Nickname-ul trebuie să aibă 2–16 caractere.');
  return n;
}

async function joinGame(g, nick, token, prof) {
  const existing = await findMe(g.id, token);
  if (existing) return existing.id;
  if (g.state.status !== 'lobby') throw new Error('Meciul a început deja.');
  if (g.state.players.length >= 3) throw new Error('Camera e plină (3 jucători).');
  const pid = await newPlayer(g.id, nick, token, prof);
  await withGame(g.id, (s, now) => {
    if (s.players.some((p) => p.id === pid)) return s;
    let name = nick; let k = 2;
    while (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) name = nick.slice(0, 14) + k++;
    const n0 = s.players.length;
    s = applyMove(s, pid, { type: 'join', name }, now);
    if (s.players.length === n0) throw new Error('Camera e plină (3 jucători).');
    Object.assign(s.players[s.players.length - 1], { avatar: prof?.avatar || 'default-fz', reg: !!prof, fx: prof?.name_fx || null, role: prof?.role || null });
    return s;
  });
  return pid;
}

async function createGame(kind, mode, nick, token, prof) {
  for (let i = 0; i < 5; i++) {
    const c = code();
    const tmp = createState({ id: 'pending', name: nick }, 12, mode, kind);
    const { data: g, error } = await db.from('dg_games').insert({ code: c, kind, mode, state: tmp, start_at: kind === 'public' ? new Date(Date.now() + 15000).toISOString() : null }).select('*').single();
    if (error) continue;
    const pid = await newPlayer(g.id, nick, token, prof);
    const st = createState({ id: pid, name: nick }, 12, mode, kind);
    Object.assign(st.players[0], { avatar: prof?.avatar || 'default-fz', reg: !!prof, fx: prof?.name_fx || null, role: prof?.role || null });
    await db.from('dg_games').update({ state: st, version: 1 }).eq('id', g.id);
    return { game: g.id, code: c, player: pid };
  }
  throw new Error('Nu am putut crea camera.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json();
    const token = String(b.token || '');
    if (token.length < 16) return fail('Token invalid');
    const mode = b.mode === 'conquest' ? 'conquest' : 'blitz';

    if (b.action === 'create' || b.action === 'quick') {
      const prof = await whoAmI(req);
      const nick = cleanNick(b.nick, prof);
      if (b.action === 'quick') {
        const { data: open0 } = await db.from('dg_games').select('*').eq('kind', 'public').eq('mode', mode)
          .gt('start_at', new Date(Date.now() + 2500).toISOString()).order('start_at').limit(10);
        // te punem cu jucători de valoare apropiată (PRS), nu după PMJ
        const myPrs = prof?.prs ?? 1000;
        const { data: prsRows } = open0?.length ? await db.rpc('dg_games_prs', { p_games: open0.map((g) => g.id) }) : { data: [] };
        const prsOf = Object.fromEntries((prsRows || []).map((r) => [r.game_id, +r.prs]));
        const open = (open0 || []).filter((g) => Math.abs((prsOf[g.id] ?? 1000) - myPrs) <= 400)
          .sort((a, b) => Math.abs((prsOf[a.id] ?? 1000) - myPrs) - Math.abs((prsOf[b.id] ?? 1000) - myPrs));
        for (const g of open) {
          if (g.state.status !== 'lobby' || g.state.players.length >= 3) continue;
          try { const pid = await joinGame(g, nick, token, prof); return json({ game: g.id, code: g.code, player: pid }); } catch (_) { /* try next */ }
        }
        return json(await createGame('public', mode, nick, token, prof));
      }
      return json(await createGame('private', mode, nick, token, prof));
    }

    if (b.action === 'join') {
      const prof = await whoAmI(req);
      const { data: g } = await db.from('dg_games').select('*').eq('code', String(b.code || '').trim().toUpperCase()).maybeSingle();
      if (!g) return fail('Camera nu există.');
      const existing = await findMe(g.id, token);
      if (existing) return json({ game: g.id, code: g.code, player: existing.id });
      const nick = cleanNick(b.nick, prof);
      return json({ game: g.id, code: g.code, player: await joinGame(g, nick, token, prof) });
    }

    // actions inside a game
    const gameId = String(b.game || '');
    const me = await findMe(gameId, token);
    if (!me) return fail('Sesiune invalidă. Intră din nou în cameră.');
    const { s } = await withGame(gameId, async (s, now, g) => {
      if (b.action === 'start' && s.status === 'lobby' && s.players[0]?.id === me.id) {
        s = addBots(s, now); s = applyMove(s, me.id, { type: 'start' }, now);
      }
      if (b.action === 'mode' && s.status === 'lobby') s = applyMove(s, me.id, { type: 'mode', mode: b.mode }, now);
      if (b.action === 'move' && b.move && s.status === 'playing') {
        const m = { ...b.move };
        if (m.type === 'answer') m.t = now - ((s.deadline || now) - (s.timer?.ms || 0));
        s = applyMove(s, me.id, m, now);
      }
      if (s.status === 'lobby' && g.kind === 'public' && g.start_at && now >= new Date(g.start_at).getTime()) {
        s = addBots(s, now); s = applyMove(s, s.players[0].id, { type: 'start' }, now);
      }
      if (s.status === 'playing') {
        await ensurePool(s);
        s = tick(s, now);
        s = runBots(s, now);
      }
      if (s.status === 'finished') s = await award(s, gameId);
      return s;
    });
    const { data: g2 } = await db.from('dg_games').select('code,kind,mode,start_at').eq('id', gameId).single();
    return json({ ...sanitize(s, me.id), now: Date.now(), code: g2.code, kind: g2.kind, mode: s.mode, start_at: g2.start_at ? new Date(g2.start_at).getTime() : null });
  } catch (e) {
    return fail(e?.message || String(e));
  }
});
