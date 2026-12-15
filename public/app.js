import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { sfx, isMuted, setMuted, startParticles, confetti, burst, floater, countUp } from '/fx.js?v=6';
import { mountDaciada, dacCall, MODES as DMODES } from '/daciada.js?v=6';

const sb = createClient('https://cbtlgfaksrgshwlarcaq.supabase.co', 'sb_publishable_9z7bGOz4dGyhFS3PZqErqw_xDOs3x5T');

/* ---------- data ---------- */
const AV = id => `/img/avatars/${id}.webp`;
const FREE = [
  ['default-fz','FZ'],['cheerful-gamer','Gamerul'],['clever-grandmother','Bunica isteață'],['detective','Detectivul'],
  ['dj','DJ-ul'],['female-astronaut','Astronauta'],['grey-cat-glasses','Motanul cu ochelari'],['nerdy-student','Tocilarul'],['quirky-professor','Profesorul']
];
const LEGENDS = [
  ['romanian-haiduc','Haiducul',15000],['dacian-warrior','Războinicul dac',20000],['fat-frumos','Făt-Frumos',25000],
  ['ileana-cosanzeana','Ileana Cosânzeana',25000],['iele-fairy','Iana',30000],['baba-dochia','Baba Dochia',30000],
  ['carpathian-wolf','Lupul Carpaților',40000],['zmeu','Zmeul',50000]
];
const BANNERS = [
  ['starry-galaxy-nebula','Galaxia',8000],['carpathian-mountains-night','Noapte în Carpați',10000],
  ['dacian-fortress-sunset','Cetatea dacică',12000],['neon-city-rain','Orașul neon',12000]
];
const CATS = ['Cultură generală','Geografie','Știință','Matematică','Filme','Istorie'];
const RANKS = [
  {n:'Bronz',img:'bronz',min:0},{n:'Argint',img:'argint',min:5000},{n:'Aur',img:'aur',min:20000},
  {n:'Platină',img:'platina',min:50000},{n:'Diamant',img:'diamant',min:120000},{n:'Legendă',img:'legenda',min:300000}
];
const LETTERS = ['A','B','C','D'];

/* ---------- utils ---------- */
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Number(n||0).toLocaleString('ro-RO');
const errMsg = e => (e?.message || String(e)).replace(/^.*?ERROR:\s*/,'');
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),2800); }
function rankOf(p){
  let i=0; RANKS.forEach((r,k)=>{ if(p>=r.min) i=k; });
  const r=RANKS[i], nx=RANKS[i+1];
  return { ...r, next:nx, pct: nx ? Math.min(100, (p-r.min)/(nx.min-r.min)*100) : 100 };
}
const store = {
  get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch{ return d; } },
  set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch{} }
};
let TOKEN = store.get('mr_token', null);
if (!TOKEN) { TOKEN = (crypto.randomUUID?.() || Math.random().toString(36).slice(2)) + '-' + Math.random().toString(36).slice(2,12); store.set('mr_token', TOKEN); }
const rooms = store.get('mr_rooms', {});
const saveRoom = (rid, pid) => { rooms[rid]=pid; store.set('mr_rooms', rooms); };

function modal(html){ $('#modalBox').innerHTML = html; $('#modal').classList.remove('hidden'); }
function closeModal(){ $('#modal').classList.add('hidden'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !$('#modal').dataset.lock) closeModal(); });

/* ---------- auth ---------- */
let session = null, profile = null, booted = false;
async function loadProfile(){
  if (!session) { profile = null; renderMe(); return; }
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  profile = data; renderMe();
  if (profile && !profile.nickname) nickModal(true);
}
function renderMe(){
  const el = $('#meChip');
  if (!profile) { el.innerHTML = '<span class="me-login">Intră în cont</span>'; return; }
  el.innerHTML = `<img src="${AV(profile.avatar)}" alt=""><span><span class="nm">${esc(profile.nickname || 'Profil')}</span><span class="pts">${fmt(profile.balance)} puncte</span></span>`;
}
sb.auth.onAuthStateChange((ev, s) => {
  const changed = (s?.user?.id) !== (session?.user?.id);
  session = s;
  if (changed && booted) setTimeout(() => loadProfile().then(() => { if (['/profil','/','/magazin'].includes(location.pathname)) route(); }), 0);
});

function loginModal(){
  $('#modal').dataset.lock = '';
  modal(`<h2>Intră în cont</h2>
    <p class="mute" style="margin:0">Cu un cont îți păstrezi punctele, urci în clasament și îți alegi avatarul.</p>
    <input class="field" id="em" type="email" placeholder="adresa@email.ro" autocomplete="email">
    <button class="btn primary" id="emBtn">Trimite-mi linkul de logare</button>
    <p class="mute" style="margin:0;font-size:13px">Primești pe email un link. Apeși pe el și ești logat — fără parolă.</p>`);
  $('#emBtn').onclick = async () => {
    const email = $('#em').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Scrie o adresă de email validă.');
    $('#emBtn').disabled = true;
    const { error } = await sb.auth.signInWithOtp({ email, options:{ emailRedirectTo: location.origin + '/profil' } });
    $('#emBtn').disabled = false;
    if (error) return toast(errMsg(error));
    modal(`<h2>Verifică-ți emailul 📬</h2><p class="mute" style="margin:0">Ți-am trimis un link pe <b>${esc(email)}</b>. Deschide-l pe acest dispozitiv ca să intri în cont.</p><button class="btn" onclick="document.getElementById('modal').classList.add('hidden')">Gata</button>`);
  };
}
function nickModal(first){
  $('#modal').dataset.lock = first ? '1' : '';
  modal(`<h2>${first ? 'Bine ai venit! 👋' : 'Schimbă nickname-ul'}</h2>
    <p class="mute" style="margin:0">${first ? 'Alege-ți un nickname. Așa te vor vedea ceilalți jucători și în clasament.' : 'Nickname nou (3–16 caractere).'}</p>
    <input class="field" id="nk" maxlength="16" placeholder="ex: Andrei_99" value="${esc(profile?.nickname || store.get('mr_nick',''))}">
    <button class="btn primary" id="nkBtn">Salvează</button>`);
  $('#nk').focus();
  $('#nkBtn').onclick = async () => {
    const { error } = await sb.rpc('set_nickname', { p_nick: $('#nk').value });
    if (error) return toast(errMsg(error));
    delete $('#modal').dataset.lock; closeModal(); await loadProfile(); route();
  };
}

/* ---------- router ---------- */
let stopRoom = () => {};
function navigate(path){ history.pushState({}, '', path); route(); checkBuild(); }
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-link]');
  if (a && a.origin === location.origin) { e.preventDefault(); navigate(a.pathname); }
});
window.addEventListener('popstate', route);
// dacă site-ul a fost actualizat între timp, reîncărcăm pagina (altfel rămâne codul vechi în tab)
const BUILD = '1797364944';
async function checkBuild(){ try { const b = (await (await fetch('/build.txt', { cache: 'no-store' })).text()).trim(); if (b && /^\d+$/.test(b) && b !== BUILD) location.reload(); } catch {} }
setInterval(checkBuild, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBuild(); });
function setNav(k){ document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === k)); }

function route(){
  stopRoom(); stopRoom = () => {};
  document.body.classList.remove('arena','dacia');
  const p = location.pathname.replace(/\/+$/,'') || '/';
  let m;
  window.scrollTo(0,0);
  if (p === '/') { setNav('home'); return home(); }
  if ((m = p.match(/^\/j\/([A-Za-z0-9]{4,8})$/))) { setNav('home'); return joinPage(m[1].toUpperCase()); }
  if ((m = p.match(/^\/meci\/([0-9a-f-]{36})$/))) { setNav('home'); return roomPage(m[1]); }
  if ((m = p.match(/^\/daciada\/([0-9a-f-]{36})$/))) { setNav('home'); stopRoom = mountDaciada(DCTX, m[1]); return; }
  if ((m = p.match(/^\/dj\/([A-Za-z0-9]{4,8})$/))) { setNav('home'); return dacJoinPage(m[1].toUpperCase()); }
  if (p === '/clasament') { setNav('clasament'); return leaderboard(); }
  if (p === '/magazin') { setNav('magazin'); return shop(); }
  if (p === '/profil') { setNav(''); return profilePage(); }
  history.replaceState({}, '', '/'); home();
}

/* ---------- sound toggle ---------- */
let sndBtn = $('#sound');
if (!sndBtn) { sndBtn = document.createElement('button'); sndBtn.className = 'sound'; sndBtn.id = 'sound'; $('.top')?.insertBefore(sndBtn, $('#meChip')); }
['fx','confetti'].forEach(id => { if (!document.getElementById(id)) { const c = document.createElement('canvas'); c.id = id; document.body.prepend(c); } });
const paintSnd = () => { sndBtn.textContent = isMuted() ? '🔇' : '🔊'; };
paintSnd();
sndBtn.onclick = () => { setMuted(!isMuted()); paintSnd(); if (!isMuted()) sfx.click(); };
document.addEventListener('click', e => { if (e.target.closest('.btn,.opt,.avopt')) sfx.click(); }, true);
startParticles();

/* ---------- play actions ---------- */
function guestNick(inputId){
  if (profile?.nickname) return null;
  if (session && profile && !profile.nickname) { nickModal(true); return false; }
  const v = ($('#' + inputId)?.value || '').trim();
  if (v.length < 2 || v.length > 16) { toast('Scrie un nickname (2–16 caractere).'); $('#' + inputId)?.focus(); return false; }
  store.set('mr_nick', v);
  return v;
}
async function enter(rpcName, args){
  const { data, error } = await sb.rpc(rpcName, { ...args, p_token: TOKEN });
  if (error) { const m = errMsg(error); if (m.includes('nickname din profil')) nickModal(true); else toast(m); return; }
  saveRoom(data.room_id, data.player_id);
  navigate('/meci/' + data.room_id);
}
async function enterDac(action, args){
  try {
    const d = await dacCall(sb, { action, token: TOKEN, ...args });
    saveRoom(d.game, d.player);
    navigate('/daciada/' + d.game);
  } catch (e) { const m = e.message; if (m.includes('nickname din profil')) nickModal(true); else toast(m); }
}
const DCTX = { sb, TOKEN, rooms, $, app, esc, fmt, AV, toast, errMsg, navigate: p => navigate(p), sfx, confetti, burst, profile: () => profile, store, enterDac };
function dacJoinPage(code){
  app.innerHTML = `
  <div class="card mode" style="max-width:560px;margin:20px auto;min-height:420px;background-image:url(/img/ui/daciada.webp);text-align:center;align-items:center">
    <img src="/img/daciada/logo2.webp" alt="" style="width:260px">
    <h2 style="font-size:26px">Ai fost chemat la luptă!</h2>
    <div class="code">${esc(code)}</div>
    <div style="width:100%">${nickBar('nick')}</div>
    <button class="btn gold big" id="go">${shine}INTRĂ ÎN BĂTĂLIE</button>
  </div>`;
  $('#go').onclick = () => { const n = guestNick('nick'); if (n !== false) enterDac('join', { code, nick: n }); };
}
function nickBar(id){
  if (profile?.nickname) return `<div class="card nickbar"><img src="${AV(profile.avatar)}" alt=""><div style="flex:1;text-align:left"><div style="font-family:var(--display);font-weight:800;font-size:18px">${esc(profile.nickname)}</div><small>Punctele se salvează în cont · ${fmt(profile.balance)} puncte</small></div><img src="/img/ranks/${rankOf(profile.total_points).img}.webp" alt="" style="box-shadow:none;border-radius:0;width:48px;height:48px;object-fit:contain"></div>`;
  return `<div class="card nickbar"><img src="${AV('default-fz')}" alt=""><div style="flex:1;text-align:left"><input class="field" id="${id}" maxlength="16" placeholder="Scrie-ți nickname-ul…" value="${esc(store.get('mr_nick',''))}"><small>Joci ca invitat · <a href="/profil" data-link>Intră în cont</a> ca să-ți păstrezi punctele</small></div></div>`;
}
const shine = '<span class="shine"></span>';

/* ---------- home ---------- */
function home(){
  app.innerHTML = `
  <section class="hero">
    <img class="hero-logo" src="/img/brand/logo.webp" alt="MIND RUSH">
    <p class="lead">Quiz-ul în care contează ce știi și cât de repede răspunzi. 15 întrebări, de la ușor la greu.</p>
    ${nickBar('nick')}
  </section>
  <section class="modes">
    <div class="card mode" style="background-image:url(/img/ui/card-quick.webp)">
      <span class="tag2">⚡ JOC RAPID</span>
      <h2>Intră direct<br>în arenă</h2>
      <p>Te bagăm într-un meci cu jucători online. Pornește în câteva secunde.</p>
      <div><button class="btn gold big" id="quick">${shine}JOACĂ ACUM</button></div>
    </div>
    <div class="card mode" style="background-image:url(/img/ui/card-friends.webp)">
      <span class="tag2">👥 CU PRIETENII</span>
      <h2>Provoacă-ți<br>prietenii</h2>
      <p>Creezi o cameră și trimiți linkul pe WhatsApp. Intră fără cont.</p>
      <div><button class="btn primary" id="create">Creează cameră</button></div>
      <div class="row"><input class="field" id="code" maxlength="5" placeholder="COD"><button class="btn" id="join">Intră</button></div>
    </div>
  </section>
  <section class="card daciada">
    <span class="soon new">NOU</span>
    <h2>DACIADA</h2>
    <p>Trei clanuri, o singură Dacie. Răspunde corect ca să ocupi ținuturi, apoi atacă-ți rivalii în dueluri. Fiecare cetate are 3 turnuri — dărâmă-le pe toate! Alege modul de joc:</p>
    <div class="feats"><span>🗺️ 18 ținuturi</span><span>⚔️ Dueluri la sutimea de secundă</span><span>🏰 Cetăți cu 3 turnuri</span></div>
    <div class="dmodes home">${Object.entries(DMODES).map(([k, m]) => `<div class="dmode"><b>${m.name}</b><span>${m.short}</span><div class="dmb"><button class="btn gold sm" data-q="${k}">${shine}⚔️ Luptă acum</button><button class="btn primary sm" data-c="${k}">Cu prietenii</button></div></div>`).join('')}</div>
    <div class="row dacrow"><input class="field" id="dcode" maxlength="5" placeholder="COD"><button class="btn" id="djoin">Intră cu codul</button></div>
  </section>
  <section class="howto">
    <div class="card"><img src="/img/ui/stopwatch.webp" alt=""><div><b>Răspunde rapid</b><span>15 secunde pe întrebare. Cu cât răspunzi mai repede, cu atât iei mai multe puncte.</span></div></div>
    <div class="card"><img src="/img/ui/fifty.webp" alt=""><div><b>Un 50/50 pe meci</b><span>Elimină două răspunsuri greșite când te încurcă o întrebare.</span></div></div>
    <div class="card"><img src="/img/ui/trophy.webp" alt=""><div><b>Urcă în clasament</b><span>Cu cont, punctele se adună. De la Bronz până la Legendă.</span></div></div>
  </section>`;
  $('#quick').onclick = () => { const n = guestNick('nick'); if (n !== false) enter('quick_match', { p_nick: n }); };
  $('#create').onclick = () => { const n = guestNick('nick'); if (n !== false) enter('create_room', { p_nick: n }); };
  const join = () => { const c = $('#code').value.trim().toUpperCase(); if (c.length < 4) return toast('Scrie codul camerei.'); const n = guestNick('nick'); if (n !== false) enter('join_room', { p_code: c, p_nick: n }); };
  $('#join').onclick = join;
  $('#code').onkeydown = e => { if (e.key === 'Enter') join(); };
  app.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const n = guestNick('nick'); if (n !== false) enterDac('quick', { mode: b.dataset.q, nick: n }); });
  app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const n = guestNick('nick'); if (n !== false) enterDac('create', { mode: b.dataset.c, nick: n }); });
  $('#djoin').onclick = () => { const c = $('#dcode').value.trim().toUpperCase(); if (c.length < 4) return toast('Scrie codul camerei.'); const n = guestNick('nick'); if (n !== false) enterDac('join', { code: c, nick: n }); };
}

function joinPage(code){
  app.innerHTML = `
  <div class="card mode" style="max-width:560px;margin:20px auto;min-height:420px;background-image:url(/img/ui/card-friends.webp);text-align:center;align-items:center">
    <img src="/img/brand/logo.webp" alt="" style="width:240px">
    <h2 style="font-size:26px">Ai fost provocat la un meci!</h2>
    <div class="code">${esc(code)}</div>
    <div style="width:100%">${nickBar('nick')}</div>
    <button class="btn gold big" id="go">${shine}INTRĂ ÎN MECI</button>
  </div>`;
  $('#go').onclick = () => { const n = guestNick('nick'); if (n !== false) enter('join_room', { p_code: code, p_nick: n }); };
  $('#nick')?.addEventListener('keydown', e => { if (e.key === 'Enter') $('#go').click(); });
}

/* ---------- room ---------- */
function roomPage(roomId){
  const playerId = rooms[roomId];
  if (!playerId) { toast('Nu ești în camera asta.'); history.replaceState({}, '', '/'); return home(); }
  document.body.classList.add('arena');
  app.innerHTML = `<div class="room"><div class="card stage" id="stage"><div class="big-center"><div class="spin"></div></div></div><div class="card board" id="board"></div></div>`;
  const R = { st:null, off:null, bestRtt:1e9, key:'', hidden:[], alive:true, busy:false, bots:null, history:{}, streak:0, lastSec:null, lastCount:null, seen:new Set(), revealed:-1, finished:false };
  const args = { p_room: roomId, p_player: playerId, p_token: TOKEN };
  const serverNow = () => Date.now()/1000 + (R.off || 0);

  async function poll(){
    if (R.busy || !R.alive) return; R.busy = true;
    const t0 = Date.now();
    const { data, error } = await sb.rpc('poll', args);
    const rtt = Date.now() - t0; R.busy = false;
    if (!R.alive) return;
    if (error) { const m = errMsg(error); toast(m); if (m.includes('Sesiune')) { R.alive=false; navigate('/'); } return; }
    if (R.off == null || rtt < R.bestRtt * 1.5) { const o = data.now - (t0 + rtt/2)/1000; R.off = R.off == null ? o : (rtt < R.bestRtt ? o : R.off*0.8 + o*0.2); R.bestRtt = Math.min(R.bestRtt, rtt); }
    R.st = data; render();
  }
  const iv = setInterval(poll, 800);
  let raf; const loop = () => { tickUi(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
  stopRoom = () => { R.alive = false; clearInterval(iv); cancelAnimationFrame(raf); };
  poll();

  function board(){
    const s = R.st; const show = s.status !== 'lobby';
    const el = $('#board');
    const prev = {}; el.querySelectorAll('.pl').forEach(n => prev[n.dataset.id] = n.getBoundingClientRect().top);
    el.innerHTML = `<h3>Clasament meci · ${s.players.length}</h3>` + s.players.map((p,i) => `
      <div class="pl ${p.id === s.me ? 'me' : ''}" data-id="${p.id}">
        ${show ? `<span class="rk">${i+1}</span>` : ''}
        <img src="${AV(p.avatar)}" alt="">
        <span class="n">${esc(p.nick)} ${p.bot ? '<span class="tag">BOT</span>' : ''}</span>
        ${p.answered ? '<span class="ok">✓</span>' : ''}
        ${show ? `<span class="s" data-v="${(R.scores||{})[p.id] ?? 0}">${fmt((R.scores||{})[p.id] ?? 0)}</span>` : ''}
      </div>`).join('');
    R.scores = R.scores || {};
    el.querySelectorAll('.pl').forEach(n => {
      const id = n.dataset.id, p = s.players.find(x => x.id === id);
      if (prev[id] != null) { const dy = prev[id] - n.getBoundingClientRect().top; if (dy) { n.style.transition = 'none'; n.style.transform = `translateY(${dy}px)`; requestAnimationFrame(() => { n.style.transition = ''; n.style.transform = ''; }); } }
      if (show) countUp(n.querySelector('.s'), p.score);
      R.scores[id] = p.score;
    });
    if (s.status === 'lobby') s.players.forEach(p => { if (!R.seen.has(p.id)) { if (R.seen.size && !p.bot) sfx.join(); R.seen.add(p.id); } });
  }

  function render(){
    const s = R.st;
    board();
    const key = s.status + '|' + s.phase + '|' + s.q_index;
    const changed = key !== R.key; R.key = key;
    const st = $('#stage');
    if (s.status === 'lobby') return lobby(st, changed);
    if (s.status === 'finished') { if (changed) finished(st); return; }
    if (s.phase === 'intro') { if (changed) { st.innerHTML = `<div class="big-center"><span class="chip gold">15 întrebări · de la ușor la greu</span><div class="count zoom" id="cd">3</div><h2>Pregătește-te!</h2><p class="mute">Răspunde repede — viteza aduce puncte în plus.</p></div>`; R.lastCount = null; } return; }
    if (s.phase === 'question' || s.phase === 'reveal') {
      if (changed && s.phase === 'question') { R.hidden = []; R.lastSec = null; }
      if (changed) { question(st, s.phase === 'reveal'); }
      else if (s.phase === 'question') updateQuestion();
    }
  }

  function lobby(st, changed){
    const s = R.st;
    const humans = s.players.filter(p => !p.bot).length;
    const avs = `<div class="lobby-avs">${s.players.map(p => `<div><img src="${AV(p.avatar)}" alt="">${esc(p.nick)}</div>`).join('')}${s.players.length < 4 ? Array(4 - s.players.length).fill('<div><span class="empty">?</span><span class="mute">…</span></div>').join('') : ''}</div>`;
    if (s.kind === 'public') {
      if (changed) st.innerHTML = `<div class="big-center"><span class="chip">⚡ Joc rapid</span><h2>Căutăm adversari…</h2><div class="count" id="cd">15</div><div id="avs"></div><p class="mute" id="lobbyInfo"></p></div>`;
      $('#avs').innerHTML = avs;
      $('#lobbyInfo').textContent = `${humans} ${humans === 1 ? 'jucător' : 'jucători'} în cameră. Dacă nu se strâng destui, completăm cu boți.`;
      return;
    }
    const link = location.origin + '/j/' + s.code;
    if (R.bots == null) R.bots = humans >= 2 ? 0 : 3;
    if (changed) {
      st.innerHTML = `<div class="big-center">
        <span class="chip">👥 Cameră privată</span>
        <p class="mute" style="margin:0;font-weight:700">Codul camerei</p>
        <div class="code">${esc(s.code)}</div>
        <div class="invite"><input class="field" readonly value="${esc(link)}"><button class="btn sm primary" id="copy">Copiază</button>${navigator.share ? '<button class="btn sm" id="share">Trimite</button>' : ''}</div>
        <div id="avs"></div>
        <div id="hostBox" style="display:flex;flex-direction:column;align-items:center;gap:14px"></div>
      </div>`;
      $('#copy').onclick = () => navigator.clipboard.writeText(link).then(() => toast('Link copiat! Trimite-l prietenilor.'));
      $('#share') && ($('#share').onclick = () => navigator.share({ title:'MIND RUSH', text:'Te provoc la un meci de MIND RUSH! 🧠⚡', url: link }).catch(()=>{}));
    }
    $('#avs').innerHTML = avs;
    const hb = $('#hostBox');
    if (s.is_host) {
      if (!hb.dataset.ok) {
        hb.dataset.ok = 1;
        hb.innerHTML = `<div class="stepper"><span class="mute" style="font-weight:700">Boți</span><button id="bm">−</button><b id="bn" style="min-width:22px;text-align:center;font-family:var(--display);font-size:18px">${R.bots}</b><button id="bp">+</button></div>
          <button class="btn gold big" id="start">${shine}PORNEȘTE MECIUL</button><p class="mute" id="hint" style="margin:0;font-size:13px"></p>`;
        const upd = () => { $('#bn').textContent = R.bots; };
        $('#bm').onclick = () => { R.bots = Math.max(0, R.bots - 1); upd(); };
        $('#bp').onclick = () => { R.bots = Math.min(8 - R.st.players.length, R.bots + 1); upd(); };
        $('#start').onclick = async () => {
          $('#start').disabled = true;
          const { error } = await sb.rpc('start_room', { ...args, p_bots: R.bots });
          if (error) { toast(errMsg(error)); $('#start').disabled = false; } else poll();
        };
      }
      $('#hint').textContent = humans < 2 ? 'Aștepți prietenii? Apar aici când intră. Poți juca și doar cu boți.' : `${humans} jucători gata de joc.`;
    } else if (!hb.dataset.ok) { hb.dataset.ok = 1; hb.innerHTML = `<div class="spin"></div><p class="mute" style="margin:0">Așteptăm ca gazda să pornească meciul…</p>`; }
  }

  function dots(){
    const s = R.st;
    return `<div class="dots">${Array.from({length:s.q_total}, (_,i) => `<i class="${i === s.q_index ? 'cur' : (R.history[i] || '')}"></i>`).join('')}</div>`;
  }

  function question(st, isReveal){
    const s = R.st, q = s.question, rev = isReveal ? s.reveal : null;
    const avatarsBy = [[],[],[],[]];
    if (rev) {
      // we only know pick counts; show small avatars of answered players by index count
      rev.picks.forEach(i => avatarsBy[i].push(1));
      if (R.revealed !== s.q_index) {
        R.revealed = s.q_index;
        if (q.my_choice == null) { R.history[s.q_index] = 'skip'; R.streak = 0; }
        else if (rev.my_correct) { R.history[s.q_index] = 'ok'; R.streak++; }
        else { R.history[s.q_index] = 'no'; R.streak = 0; }
      }
    }
    const answered = q.my_choice != null;
    st.innerHTML = `
      <div class="qhead">
        ${dots()}
        <span class="chip gold">${esc(CATS[q.cat] || '')}</span>
        ${R.streak >= 2 ? `<span class="chip fire"><img src="/img/ui/flame.webp" alt="">Serie ${R.streak}</span>` : ''}
      </div>
      <div class="qmain enter">
        <div class="ring" id="ring"><svg viewBox="0 0 100 100"><defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#FFC23D"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient></defs>
          <circle class="bgc" cx="50" cy="50" r="44"/><circle class="fg" id="rfg" cx="50" cy="50" r="44" stroke-dasharray="276.5" stroke-dashoffset="0"/></svg><b id="rsec">15</b></div>
        <div class="qtext"><span class="mute" style="font-size:13px;font-family:var(--font);font-weight:700;display:block;margin-bottom:6px;letter-spacing:.08em">ÎNTREBAREA ${s.q_index + 1} DIN ${s.q_total}</span>${esc(q.text)}</div>
      </div>
      <div class="opts ${answered || rev ? 'locked' : ''}" id="opts">
        ${q.options.map((o,i) => {
          let c = '';
          if (rev) { if (i === rev.correct) c = 'right'; else if (i === q.my_choice) c = 'wrong'; else c = 'dim'; }
          else if (i === q.my_choice) c = 'picked';
          if (!rev && R.hidden.includes(i)) c += ' hide';
          const n = avatarsBy[i].length;
          return `<button class="opt ${c}" data-i="${i}"><span class="l">${LETTERS[i]}</span><span style="flex:1">${esc(o)}</span>${rev && n ? `<span class="chip" style="padding:4px 9px">${n} 👤</span>` : ''}</button>`;
        }).join('')}
      </div>
      <div class="qfoot">
        ${rev
          ? (q.my_choice == null ? '<span class="verdict no">⏱️ Timpul a expirat</span>'
             : rev.my_correct ? `<span class="verdict ok">Corect! <span class="pts-fly">+${fmt(rev.my_points)}</span></span>` : '<span class="verdict no">Greșit 😬</span>')
            + `<span class="mute" style="font-weight:600">${s.q_index + 1 < s.q_total ? 'Urmează întrebarea următoare…' : 'Ultima întrebare! Vedem cine a câștigat…'}</span>`
          : `<span class="mute" id="qstatus" style="font-weight:600">${answered ? '🔒 Răspuns blocat — așteptăm restul jucătorilor…' : 'Alege un răspuns!'}</span>
             <button class="btn sm ff" id="ff" ${s.used_5050 || answered ? 'disabled' : ''}><img src="/img/ui/fifty.webp" alt="">${s.used_5050 ? 'Folosit' : '50/50'}</button>`}
      </div>`;
    if (rev) {
      const right = st.querySelector('.opt.right');
      if (q.my_choice != null && rev.my_correct) { sfx.correct(); burst(right, '#FFC23D'); burst(right, '#2EE27A'); floater(right, '+' + fmt(rev.my_points)); }
      else if (q.my_choice != null) sfx.wrong();
      else sfx.end();
      $('#rfg').style.strokeDashoffset = 276.5;
      $('#rsec').textContent = '0';
    } else {
      st.querySelectorAll('.opt').forEach(b => b.onclick = () => pick(+b.dataset.i));
      $('#ff').onclick = fifty;
    }
  }
  function updateQuestion(){
    const q = R.st.question;
    if (q.my_choice != null && !$('#opts').classList.contains('locked')) question($('#stage'), false);
  }
  async function pick(i){
    const opts = $('#opts'); if (opts.classList.contains('locked')) return;
    opts.classList.add('locked');
    opts.querySelector(`[data-i="${i}"]`).classList.add('picked');
    sfx.lock();
    $('#ff') && ($('#ff').disabled = true);
    $('#qstatus') && ($('#qstatus').textContent = '🔒 Răspuns blocat — așteptăm restul jucătorilor…');
    const { data, error } = await sb.rpc('answer', { ...args, p_choice: i });
    if (error || !data?.ok) toast(error ? errMsg(error) : 'Prea târziu!');
    poll();
  }
  async function fifty(){
    $('#ff').disabled = true; sfx.fifty();
    const { data, error } = await sb.rpc('fifty', args);
    if (error) return toast(errMsg(error));
    R.hidden = data || [];
    R.hidden.forEach(i => $(`.opt[data-i="${i}"]`)?.classList.add('hide'));
    R.st.used_5050 = true;
  }

  function tickUi(){
    const s = R.st; if (!s) return;
    const now = serverNow();
    if (s.status === 'lobby' && s.kind === 'public' && $('#cd')) {
      const v = Math.max(0, Math.ceil(s.start_at - now)); $('#cd').textContent = v; R.lastCount = v;
    }
    if (s.phase === 'intro' && $('#cd')) {
      const v = Math.max(1, Math.ceil(s.phase_at + s.intro_time - now));
      if (v !== R.lastCount) { const el = $('#cd'); el.textContent = v; el.classList.remove('zoom'); void el.offsetWidth; el.classList.add('zoom'); if (v <= 3) sfx.beep(); R.lastCount = v; }
    }
    if (s.phase === 'question' && $('#rfg')) {
      const left = Math.max(0, s.phase_at + s.q_time - now), frac = left / s.q_time;
      $('#rfg').style.strokeDashoffset = (276.5 * (1 - frac)).toFixed(1);
      const sec = Math.ceil(left); $('#rsec').textContent = sec;
      $('#ring').classList.toggle('low', left < 5);
      if (sec !== R.lastSec) {
        if (R.lastSec == null && s.q_index === 0) sfx.go();
        else if (sec <= 5 && sec > 0 && s.question?.my_choice == null) sfx.tickLow();
        R.lastSec = sec;
      }
    }
  }

  function finished(st){
    const s = R.st, P = s.players, me = P.find(p => p.id === s.me), pos = P.indexOf(me) + 1;
    const pod = (p, k) => p ? `<div class="pod p${k}"><img src="${AV(p.avatar)}" alt=""><span class="nm">${esc(p.nick)}</span><span class="sc">${fmt(p.score)}</span><div class="bar">${k}</div></div>` : '';
    const guest = !me?.registered;
    st.innerHTML = `<div class="finish"><div class="big-center" style="justify-content:flex-start;gap:12px">
      ${pos === 1 ? '<img class="trophy" src="/img/ui/trophy.webp" alt="">' : ''}
      <h2>${pos === 1 ? 'AI CÂȘTIGAT! 🏆' : `Locul ${pos} din ${P.length}`}</h2>
      <div class="podium">${pod(P[1],2)}${pod(P[0],1)}${pod(P[2],3)}</div>
      <div class="result"><div><b>${fmt(me?.score)}</b><span>puncte</span></div><div><b>${me?.correct || 0}/${s.q_total}</b><span>corecte</span></div><div><b>#${pos}</b><span>loc</span></div></div>
      ${guest ? `<div class="card" style="padding:18px;max-width:460px"><b style="font-family:var(--display)">Punctele astea se pierd 😢</b><p class="mute" style="margin:6px 0 12px;font-size:14px">Fă-ți cont gratuit și data viitoare punctele se adună în clasament.</p><a class="btn gold sm" href="/profil" data-link>Creează cont</a></div>`
              : '<p style="margin:0;color:#9BF5C2;font-weight:700">✅ Punctele au fost adăugate în contul tău</p>'}
      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:6px">
        <button class="btn gold" id="again">${shine}⚡ Joc rapid</button>
        <button class="btn primary" id="newroom">Cameră nouă</button>
        <a class="btn" href="/" data-link>Acasă</a>
      </div></div></div>`;
    if (pos === 1) { sfx.win(); confetti(220); setTimeout(() => confetti(120), 900); } else { sfx.end(); if (pos <= 3) confetti(80); }
    if (!guest) loadProfile();
    const n = () => profile?.nickname ? null : (store.get('mr_nick','') || me?.nick);
    $('#again').onclick = () => enter('quick_match', { p_nick: n() });
    $('#newroom').onclick = () => enter('create_room', { p_nick: n() });
  }
}

/* ---------- leaderboard ---------- */
async function leaderboard(){
  app.innerHTML = `<div class="pagehead"><img src="/img/ui/trophy.webp" alt=""><div><h1>Clasament</h1><p class="mute" style="margin:4px 0 0">Top 50 jucători după punctele din toate meciurile.</p></div></div><div id="lbpod"></div><div class="card lb" id="lb"><div class="big-center" style="padding:40px"><div class="spin"></div></div></div>`;
  const { data, error } = await sb.from('profiles').select('nickname,avatar,total_points,wins,games')
    .not('nickname','is',null).order('total_points', { ascending:false }).limit(50);
  if (error) return toast(errMsg(error));
  const pod = (p, k) => p ? `<div class="pod p${k}"><img src="${AV(p.avatar)}" alt=""><span class="nm">${esc(p.nickname)}</span><span class="sc">${fmt(p.total_points)}</span><div class="bar">${k}</div></div>` : '';
  if (data.length) $('#lbpod').innerHTML = `<div class="lbpod podium">${pod(data[1],2)}${pod(data[0],1)}${pod(data[2],3)}</div>`;
  $('#lb').innerHTML = data.length ? data.map((p,i) => `
    <div class="lb-row">
      <span class="pos">${i+1}</span><img class="av" src="${AV(p.avatar)}" alt="">
      <span><span class="n">${esc(p.nickname)}</span><br><span class="mute" style="font-size:13px">${p.games} meciuri · ${p.wins} victorii</span></span>
      <img class="rank" src="/img/ranks/${rankOf(p.total_points).img}.webp" alt="" title="${rankOf(p.total_points).n}">
      <span class="p">${fmt(p.total_points)}</span>
    </div>`).join('') : '<p class="mute" style="padding:24px;text-align:center">Încă nu e nimeni în clasament. Fii primul! ⚡</p>';
}

/* ---------- shop ---------- */
function shop(){
  app.innerHTML = `
  <div class="card shop-hero">
    <img class="lk" src="/img/ui/lock.webp" alt="">
    <div><span class="soon" style="margin:6px auto 0">ÎN CURÂND</span></div>
    <h1>Magazinul MIND RUSH</h1>
    <p class="mute" style="max-width:520px;margin:10px auto 0;font-size:16px">Aici vei cheltui punctele câștigate pe avatare de legendă și bannere pentru profil. Până se deschide, strânge cât mai multe puncte!</p>
    ${profile ? `<p style="margin:16px 0 0;font-weight:800;font-family:var(--display)">Ai strâns: <span style="color:var(--gold)">${fmt(profile.balance)} puncte</span></p>` : `<a class="btn gold sm" style="margin-top:18px" href="/profil" data-link>Intră în cont ca să strângi puncte</a>`}
  </div>
  <h2 style="font-size:21px;margin:8px 0 16px">⚔️ Legende românești</h2>
  <div class="items">${LEGENDS.map(([id,n,pr]) => `<div class="card item"><div class="halo"><img src="${AV(id)}" alt=""></div><div class="nm">${esc(n)}</div><div class="pr">${fmt(pr)} puncte</div><button class="btn sm" disabled>În curând</button></div>`).join('')}</div>
  <h2 style="font-size:21px;margin:34px 0 16px">🖼️ Bannere de profil</h2>
  <div class="banners">${BANNERS.map(([id,n,pr]) => `<div><div class="banner" style="background-image:url(/img/banners/${id}.webp)"><span>${esc(n)}</span></div><p style="margin:10px 2px 0;display:flex;justify-content:space-between"><b style="color:var(--gold);font-family:var(--display);font-size:14px">${fmt(pr)} puncte</b><span class="mute">În curând</span></p></div>`).join('')}</div>`;
}

/* ---------- profile ---------- */
function profilePage(){
  if (!session) {
    app.innerHTML = `<div class="card mode" style="max-width:520px;margin:20px auto;min-height:420px;text-align:center;align-items:center;background-image:url(/img/ui/card-quick.webp)">
      <img src="/img/avatars/default-fz.webp" alt="" style="width:110px;height:110px;border-radius:50%;box-shadow:0 0 0 4px var(--gold),0 0 40px rgba(255,194,61,.5)">
      <h2 style="font-size:26px">Profilul tău MIND RUSH</h2>
      <p style="margin:0">Cu un cont îți păstrezi punctele după fiecare meci, apari în clasament, urci în rang și îți alegi avatarul.</p>
      <button class="btn gold big" id="li">${shine}INTRĂ ÎN CONT</button></div>`;
    $('#li').onclick = loginModal; return;
  }
  if (!profile) { app.innerHTML = '<div class="big-center" style="padding:60px"><div class="spin"></div></div>'; return; }
  const p = profile, rk = rankOf(p.total_points);
  const acc = p.answered ? Math.round(p.correct / p.answered * 100) : 0;
  app.innerHTML = `
  <div class="card">
    <div class="prof-banner"><span class="chip gold">🔒 Bannere · în curând</span></div>
    <div class="prof-head">
      <img class="av" src="${AV(p.avatar)}" alt="">
      <div class="who">
        <h1>${esc(p.nickname || '—')} <button class="btn sm" id="ed">✏️ Schimbă</button></h1>
        <div class="rankline"><img src="/img/ranks/${rk.img}.webp" alt=""><div><b>${rk.n}</b><div class="prog"><i style="width:${Math.max(3, rk.pct)}%"></i></div>
          <span class="mute" style="font-size:12.5px;font-weight:600">${rk.next ? `${fmt(rk.next.min - p.total_points)} puncte până la ${rk.next.n}` : 'Rang maxim atins 👑'}</span></div></div>
      </div>
      <button class="btn sm" id="lo">Ieși din cont</button>
    </div>
    <div class="stats">
      <div class="stat"><b style="color:var(--gold)">${fmt(p.balance)}</b><span>Puncte</span></div>
      <div class="stat"><b>${fmt(p.games)}</b><span>Meciuri</span></div>
      <div class="stat"><b>${fmt(p.wins)}</b><span>Victorii</span></div>
      <div class="stat"><b>${acc}%</b><span>Răspunsuri corecte</span></div>
    </div>
  </div>
  <div class="card section" style="margin-top:20px">
    <h2>Alege-ți avatarul</h2>
    <div class="avgrid">
      ${FREE.map(([id,n]) => `<button class="avopt ${p.avatar === id ? 'sel' : ''}" data-av="${id}"><img src="${AV(id)}" alt="">${esc(n)}</button>`).join('')}
      ${LEGENDS.map(([id,n]) => `<button class="avopt lock" data-lock="1"><img class="a" src="${AV(id)}" alt=""><img class="lk" src="/img/ui/lock.webp" alt="">${esc(n)}</button>`).join('')}
    </div>
    <p class="mute" style="margin:16px 0 0;font-size:13px">Avatarele de legendă vor putea fi cumpărate cu puncte din magazin — în curând.</p>
  </div>`;
  $('#ed').onclick = () => nickModal(false);
  $('#lo').onclick = async () => { await sb.auth.signOut(); navigate('/'); };
  app.querySelectorAll('.avopt').forEach(b => b.onclick = async () => {
    if (b.dataset.lock) return toast('Disponibil în curând în magazin 🔒');
    const { error } = await sb.rpc('set_avatar', { p_avatar: b.dataset.av });
    if (error) return toast(errMsg(error));
    profile.avatar = b.dataset.av; renderMe(); profilePage();
  });
}

/* ---------- boot ---------- */
const { data: { session: s0 } } = await sb.auth.getSession();
session = s0;
await loadProfile();
booted = true;
route();
