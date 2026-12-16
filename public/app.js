import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { sfx, ambient, isMuted, setMuted, startParticles, confetti, burst, floater, countUp } from '/fx.js?v=9';
import { victory, countPop, revealWords, answerFx } from '/cine.js?v=1';
import { mountDaciada, dacCall, MODES as DMODES } from '/daciada.js?v=9';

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
// efecte pe nume — prețurile reale sunt pe server (_shop_price)
const NFX = [
  ['gold','Aur curat','Strălucire de aur care trece prin nume',9000],
  ['toxic','Toxic','Verde radioactiv care pulsează',10500],
  ['ice','Gheață','Litere înghețate, cu fulg',12000],
  ['neon','Neon','Tub de neon care pâlpâie',12000],
  ['rainbow','Curcubeu','Toate culorile, în mișcare',15000],
  ['fire','Inferno','Nume în flăcări',18000],
  ['storm','Fulger','Fulgere care lovesc numele',21000],
  ['royal','Regal','Violet și aur, cu coroană',24000],
  ['dacian','Dacic','Roșu-auriu, cu lupul dacic',30000],
  ['legend','Legendar','Aur incandescent cu sclipiri',45000]
];
const PRS_TIERS = [[0,'Începător'],[1300,'Bun'],[1600,'Foarte bun'],[1900,'Expert'],[2200,'Maestru'],[2500,'Geniu']];
const prsTier = v => PRS_TIERS.filter(t => v >= t[0]).pop()[1];
function prsModal(p){
  const ma = p.mc_answered || 0, mc = p.mc_correct || 0, na = p.num_answered || 0;
  const acc = ma ? Math.round(mc / ma * 100) : 0;
  const avgSec = mc ? (15 * (1 - (+p.mc_speed || 0) / mc)) : 0;
  const prec = na ? Math.round((+p.num_score || 0) / na * 100) : 0;
  const conf = Math.round((1 - Math.exp(-(ma + na) / 60)) * 100);
  modal(`<h2 style="margin:0">PRS · ${nameHtml(p.nickname, p.name_fx, p.role)}</h2>
    <p class="mute" style="margin:4px 0 0;font-size:13px">Scorul pe răspunsuri corecte — valoarea reală a jucătorului</p>
    <div class="prsbig"><b>${fmt(p.prs || 1000)}</b><span>${prsTier(p.prs || 1000)}</span></div>
    <div class="prsrows">
      <div><span>Răspunsuri corecte la grile</span><b>${acc}% <small>(${fmt(mc)} din ${fmt(ma)})</small></b></div>
      <div><span>Timp mediu la un răspuns corect</span><b>${mc ? avgSec.toFixed(2).replace('.', ',') + ' s' : '—'}</b></div>
      <div><span>Precizie la întrebările cu număr</span><b>${na ? prec + '% <small>(' + fmt(na) + ' întrebări)</small>' : '—'}</b></div>
      <div><span>Încredere (câte întrebări a jucat)</span><b>${conf}%</b></div>
    </div>
    <p class="mute" style="margin:6px 0 0;font-size:12.5px;line-height:1.5;text-align:left">PRS = 1000 + 2000 × (55% corectitudine la grile + 25% viteză la răspunsurile corecte + 20% precizie la numere) × încredere. Încrederea crește cu fiecare întrebare jucată, așa că un cont nou pornește de la 1000. Jocul rapid te pune cu jucători cu PRS apropiat.</p>
    <button class="btn" id="prsx" style="margin-top:10px">Închide</button>`);
  $('#prsx').onclick = closeModal;
}
const ROLES = { owner:['OWNER','👑',5], admin:['ADMIN','⚔️',4], moderator:['MOD','🛡️',3], helper:['HELPER','💬',2], vip:['VIP','⭐',1] };
const roleLvl = r => ROLES[r]?.[2] || 0;
const roleBadge = r => ROLES[r] ? `<span class="rb rb-${r}" title="${ROLES[r][0]}">${ROLES[r][1]} ${ROLES[r][0]}</span>` : '';
const nameHtml = (n, fx, role) => `<span class="nfx${fx ? ' nfx-' + esc(fx) : ''}">${esc(n || '')}</span>${roleBadge(role)}`;
let owned = new Set();
async function loadOwned(){ owned = new Set(); if (!session) return; const { data } = await sb.from('owned_items').select('item'); (data || []).forEach(r => owned.add(r.item)); }
const CATS = ['Cultură generală','Geografie','Știință','Matematică','Filme','Istorie'];
const RANKS = [
  {n:'Bronz',img:'bronz',min:0},{n:'Argint',img:'argint',min:50000},{n:'Aur',img:'aur',min:200000},
  {n:'Platină',img:'platina',min:500000},{n:'Diamant',img:'diamant',min:1200000},{n:'Legendă',img:'legenda',min:3000000}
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
  profile = data; await loadOwned(); renderMe();
  if (profile && !profile.nickname) nickModal(true);
}
function renderMe(){
  const el = $('#meChip');
  // link „Staff” în meniu doar pentru helper și mai sus
  const nav = document.querySelector('header nav'); let sl = document.querySelector('[data-nav="staff"]');
  if (roleLvl(profile?.role) >= 2) { if (!sl && nav) nav.insertAdjacentHTML('beforeend', '<a href="/staff" data-link data-nav="staff"><span class="ic">🛡️</span>Staff</a>'); }
  else if (sl) sl.remove();
  if (!profile) { el.innerHTML = '<span class="me-login">Intră în cont</span>'; return; }
  el.innerHTML = `<img src="${AV(profile.avatar)}" alt=""><span><span class="nm">${nameHtml(profile.nickname || 'Profil', profile.name_fx, profile.role)}</span><span class="pts">${fmt(profile.balance)} puncte</span></span>`;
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
const BUILD = '1797461726';
async function checkBuild(){ try { const b = (await (await fetch('/build.txt', { cache: 'no-store' })).text()).trim(); if (b && /^\d+$/.test(b) && b !== BUILD) location.reload(); } catch {} }
setInterval(checkBuild, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBuild(); });
function setNav(k){ document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === k)); }

function route(){
  stopRoom(); stopRoom = () => {}; ambient(false);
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
  if (p === '/staff') { setNav('staff'); return staffPage(); }
  { const m = p.match(/^\/jucator\/([0-9a-f-]{36})$/); if (m) { setNav(''); return playerPage(m[1]); } }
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
const DCTX = { nameHtml, sb, TOKEN, rooms, $, app, esc, fmt, AV, toast, errMsg, navigate: p => navigate(p), sfx, confetti, burst, profile: () => profile, store, enterDac };
function dacJoinPage(code){
  app.innerHTML = `
  <div class="card mode" style="max-width:560px;margin:20px auto;min-height:420px;background-image:url(/img/ui/daciada.webp);text-align:center;align-items:center">
    <img src="/img/daciada/logo3.webp" alt="" style="width:260px">
    <h2 style="font-size:26px">Ai fost chemat la luptă!</h2>
    <div class="code">${esc(code)}</div>
    <div style="width:100%">${nickBar('nick')}</div>
    <button class="btn gold big" id="go">${shine}INTRĂ ÎN BĂTĂLIE</button>
  </div>`;
  $('#go').onclick = () => { const n = guestNick('nick'); if (n !== false) enterDac('join', { code, nick: n }); };
}
function nickBar(id){
  if (profile?.nickname) return `<div class="card nickbar"><img src="${AV(profile.avatar)}" alt=""><div style="flex:1;text-align:left"><div style="font-family:var(--display);font-weight:800;font-size:18px">${nameHtml(profile.nickname, profile.name_fx, profile.role)}</div><small>Punctele se salvează în cont · ${fmt(profile.balance)} puncte</small></div><img src="/img/ranks/${rankOf(profile.total_points).img}.webp" alt="" style="box-shadow:none;border-radius:0;width:48px;height:48px;object-fit:contain"></div>`;
  return `<div class="card nickbar"><img src="${AV('default-fz')}" alt=""><div style="flex:1;text-align:left"><input class="field" id="${id}" maxlength="16" placeholder="Scrie-ți nickname-ul…" value="${esc(store.get('mr_nick',''))}"><small>Joci ca invitat · <a href="/profil" data-link>Intră în cont</a> ca să-ți păstrezi punctele</small></div></div>`;
}
const shine = '<span class="shine"></span>';

/* ---------- home ---------- */
// câți oameni reali sunt acum în meci / caută joc
async function paintLive(){
  const { data } = await sb.rpc('live_counts'); if (!data) return;
  const txt = (pl, se) => `<span class="dot"></span><b>${fmt(pl)}</b> ${pl === 1 ? 'jucător' : 'jucători'} în meci · <b>${fmt(se)}</b> ${se === 1 ? 'caută' : 'caută'} joc`;
  document.querySelectorAll('[data-live]').forEach(el => {
    const k = el.dataset.live, pl = data[(k === 'mr' ? 'mr' : k) + '_playing'] || 0, se = data[(k === 'mr' ? 'mr' : k) + '_searching'] || 0;
    el.innerHTML = txt(pl, se);
  });
}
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
      <div class="live" data-live="mr"></div>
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
    <div class="feats"><span>🗺️ 18 ținuturi</span><span>🎯 Departajare cu numere</span><span>🏰 Cetăți cu 3 turnuri</span></div>
    <div class="dmodes home">${Object.entries(DMODES).map(([k, m]) => `<div class="dmode"><b>${m.name}</b><span>${m.short}</span><div class="live" data-live="${k}"></div><div class="dmb"><button class="btn gold sm" data-q="${k}">${shine}⚔️ Luptă acum</button><button class="btn primary sm" data-c="${k}">Cu prietenii</button></div></div>`).join('')}</div>
    <div class="row dacrow"><input class="field" id="dcode" maxlength="5" placeholder="COD"><button class="btn" id="djoin">Intră cu codul</button></div>
  </section>
  <section class="howto">
    <div class="card"><img src="/img/ui/stopwatch.webp" alt=""><div><b>Răspunde rapid</b><span>15 secunde pe întrebare. Cu cât răspunzi mai repede, cu atât iei mai multe puncte.</span></div></div>
    <div class="card"><img src="/img/ui/fifty.webp" alt=""><div><b>Un 50/50 pe meci</b><span>Elimină două răspunsuri greșite când te încurcă o întrebare.</span></div></div>
    <div class="card"><img src="/img/ui/trophy.webp" alt=""><div><b>Urcă în clasament</b><span>Cu cont, punctele se adună. De la Bronz până la Legendă.</span></div></div>
  </section>`;
  paintLive(); clearInterval(window.__liveIv); window.__liveIv = setInterval(() => { if (location.pathname === '/') paintLive(); else clearInterval(window.__liveIv); }, 10000);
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
        <span class="n">${nameHtml(p.nick, p.fx, p.role)} ${p.bot ? '<span class="tag">BOT</span>' : ''}</span>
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
    ambient(s.status === 'lobby');
    if (changed && s.phase === 'intro') sfx.riser(Math.max(1.5, (s.intro_time || 4) - .6));
    if (changed && s.phase === 'question' && s.q_index > 0) sfx.go();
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
    const avs = `<div class="lobby-avs">${s.players.map(p => `<div><img src="${AV(p.avatar)}" alt="">${nameHtml(p.nick, p.fx, p.role)}</div>`).join('')}${s.players.length < 4 ? Array(4 - s.players.length).fill('<div><span class="empty">?</span><span class="mute">…</span></div>').join('') : ''}</div>`;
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
    if (!rev) revealWords(st.querySelector('.qtext'));
    if (rev) {
      const right = st.querySelector('.opt.right');
      if (q.my_choice != null) answerFx(rev.my_correct ? right : st.querySelector('.opt.wrong'), !!rev.my_correct);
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
      if (v !== R.lastCount) { const el = $('#cd'); el.classList.remove('zoom'); countPop(el, v); if (v <= 3) sfx.beep(); R.lastCount = v; }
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
    const pod = (p, k) => p ? `<div class="pod p${k}"><img src="${AV(p.avatar)}" alt=""><span class="nm">${nameHtml(p.nick, p.fx, p.role)}</span><span class="sc">${fmt(p.score)}</span><div class="bar">${k}</div></div>` : '';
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
    if (pos === 1) { victory({ title: 'AI CÂȘTIGAT!', sub: `${fmt(me?.score)} puncte · ${me?.correct || 0}/${s.q_total} corecte` }); setTimeout(() => confetti(160), 600); } else { sfx.end(); if (pos <= 3) confetti(80); }
    if (!guest) loadProfile();
    const n = () => profile?.nickname ? null : (store.get('mr_nick','') || me?.nick);
    $('#again').onclick = () => enter('quick_match', { p_nick: n() });
    $('#newroom').onclick = () => enter('create_room', { p_nick: n() });
  }
}

/* ---------- leaderboard ---------- */
async function leaderboard(){
  app.innerHTML = `<div class="pagehead"><img src="/img/ui/trophy.webp" alt=""><div><h1>Clasament</h1><p class="mute" style="margin:4px 0 0">Top 50 jucători după PMJ — punctele din meciurile jucate. Apasă pe un jucător ca să-i vezi profilul și PRS-ul.</p></div></div><div id="lbpod"></div><div class="card lb" id="lb"><div class="big-center" style="padding:40px"><div class="spin"></div></div></div>`;
  const { data, error } = await sb.from('profiles').select('id,nickname,avatar,total_points,wins,games,name_fx,role')
    .not('nickname','is',null).order('total_points', { ascending:false }).limit(50);
  if (error) return toast(errMsg(error));
  const pod = (p, k) => p ? `<div class="pod p${k}"><img src="${AV(p.avatar)}" alt=""><span class="nm">${nameHtml(p.nickname, p.name_fx, p.role)}</span><span class="sc">${fmt(p.total_points)}</span><div class="bar">${k}</div></div>` : '';
  if (data.length) $('#lbpod').innerHTML = `<div class="lbpod podium">${pod(data[1],2)}${pod(data[0],1)}${pod(data[2],3)}</div>`;
  $('#lb').innerHTML = data.length ? data.map((p,i) => `
    <a class="lb-row" href="/jucator/${p.id}" data-link>
      <span class="pos">${i+1}</span><img class="av" src="${AV(p.avatar)}" alt="">
      <span><span class="n">${nameHtml(p.nickname, p.name_fx, p.role)}</span><br><span class="mute" style="font-size:13px">${p.games} meciuri · ${p.wins} victorii</span></span>
      <img class="rank" src="/img/ranks/${rankOf(p.total_points).img}.webp" alt="" title="${rankOf(p.total_points).n}">
      <span class="p">${fmt(p.total_points)} <small class="mute">PMJ</small></span>
    </a>`).join('') : '<p class="mute" style="padding:24px;text-align:center">Încă nu e nimeni în clasament. Fii primul! ⚡</p>';
}

/* ---------- shop ---------- */
let shopTab = 'fx';
function shop(){
  const bal = profile?.balance ?? 0, myName = profile?.nickname || 'Numele tău';
  const btn = (key, price, kind, id) => {
    if (!profile) return `<a class="btn sm" href="/profil" data-link>Intră în cont</a>`;
    if (owned.has(key)) {
      const on = kind === 'fx' ? profile.name_fx === id : kind === 'bn' ? profile.banner === id : profile.avatar === id;
      return on ? `<button class="btn sm" data-un="${kind}" ${kind === 'av' ? 'disabled' : ''}>${kind === 'av' ? '✓ Folosit' : '✓ Activ · Scoate'}</button>` : `<button class="btn sm primary" data-eq="${kind}:${id}">Folosește</button>`;
    }
    return `<button class="btn sm gold" data-buy="${key}" data-pr="${price}" ${bal < price ? 'data-poor="1"' : ''}>${bal < price ? '🔒 ' : ''}Cumpără</button>`;
  };
  const tabs = [['fx','✨ Efecte pe nume'],['av','⚔️ Avatare de legendă'],['bn','🖼️ Bannere']];
  let body = '';
  if (shopTab === 'fx') body = `<div class="fxgrid">${NFX.map(([id, n, d, pr]) => `<div class="card fxcard"><div class="pv">${nameHtml(myName, id)}</div><div class="t">${esc(n)}</div><div class="d">${esc(d)}</div>
      <div class="buyrow"><span class="pr">${fmt(pr)} puncte</span>${btn('fx:' + id, pr, 'fx', id)}</div>${owned.has('fx:' + id) ? '<span class="owned-tag">✓ Îl deții</span>' : ''}</div>`).join('')}</div>`;
  if (shopTab === 'av') body = `<div class="items">${LEGENDS.map(([id, n, pr]) => `<div class="card item ${owned.has('av:' + id) ? 'owned' : ''}"><div class="halo"><img src="${AV(id)}" alt=""></div><div class="nm">${esc(n)}</div><div class="pr">${fmt(pr)} puncte</div><div style="margin-top:10px">${btn('av:' + id, pr, 'av', id)}</div></div>`).join('')}</div>`;
  if (shopTab === 'bn') body = `<div class="banners">${BANNERS.map(([id, n, pr]) => `<div class="bncard"><div class="banner" style="background-image:url(/img/banners/${id}.webp)"><span>${esc(n)}</span></div><div class="buyrow" style="margin-top:10px"><b style="color:var(--gold);font-family:var(--display);font-size:14px">${fmt(pr)} puncte</b>${btn('bn:' + id, pr, 'bn', id)}</div></div>`).join('')}</div>`;
  app.innerHTML = `
  <div class="shop-top"><div><h1>💎 Magazin</h1><p class="mute" style="margin:6px 0 0">Cheltuie punctele câștigate în meciuri. PMJ-ul și rangul tău nu scad când cumperi — ele țin cont de toate punctele strânse vreodată.</p></div>
    ${profile ? `<div class="wallet">Ai <b>${fmt(bal)}</b> puncte</div>` : `<a class="btn gold" href="/profil" data-link>Intră în cont ca să cumperi</a>`}</div>
  <div class="shop-tabs">${tabs.map(([k, n]) => `<button class="${shopTab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
  ${body}`;
  app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { shopTab = b.dataset.tab; shop(); });
  app.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => buyItem(b.dataset.buy, +b.dataset.pr, !!b.dataset.poor));
  app.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const [k, id] = b.dataset.eq.split(':'); equip(k, id); });
  app.querySelectorAll('[data-un]').forEach(b => b.onclick = () => equip(b.dataset.un, null));
}
function itemLabel(key){
  const [k, id] = key.split(':');
  if (k === 'fx') return 'efectul „' + (NFX.find(x => x[0] === id)?.[1] || id) + '”';
  if (k === 'av') return 'avatarul „' + (LEGENDS.find(x => x[0] === id)?.[1] || id) + '”';
  return 'bannerul „' + (BANNERS.find(x => x[0] === id)?.[1] || id) + '”';
}
function buyItem(key, price, poor){
  if (poor) return toast(`Îți mai trebuie ${fmt(price - (profile?.balance || 0))} puncte. Joacă și strânge! ⚡`);
  const [k, id] = key.split(':');
  modal(`<h2>Cumperi ${esc(itemLabel(key))}?</h2>
    ${k === 'fx' ? `<div style="font-family:var(--display);font-size:30px;padding:14px">${nameHtml(profile.nickname || 'Numele tău', id)}</div>` : ''}
    <p class="mute" style="margin:0">Costă <b style="color:var(--gold)">${fmt(price)} puncte</b>. Îți rămân ${fmt(profile.balance - price)}.</p>
    <div style="display:flex;gap:10px;justify-content:center;margin-top:14px"><button class="btn" id="nobuy">Renunț</button><button class="btn gold" id="okbuy">Cumpără</button></div>`);
  $('#nobuy').onclick = closeModal;
  $('#okbuy').onclick = async () => {
    $('#okbuy').disabled = true;
    const { data, error } = await sb.rpc('buy_item', { p_item: key });
    if (error) { closeModal(); return toast(errMsg(error)); }
    profile.balance = data; owned.add(key); sfx.win(); confetti(120);
    closeModal(); toast('Cumpărat! 🎉');
    await equip(k, id, true);
  };
}
async function equip(kind, id, quiet){
  const { error } = kind === 'av' ? await sb.rpc('set_avatar', { p_avatar: id }) : await sb.rpc('equip_item', { p_kind: kind, p_id: id });
  if (error) return toast(errMsg(error));
  if (kind === 'fx') profile.name_fx = id; else if (kind === 'bn') profile.banner = id; else profile.avatar = id;
  if (!quiet) toast(id ? 'Activat ✓' : 'Scos ✓');
  renderMe(); if (location.pathname === '/magazin') shop(); else if (location.pathname === '/profil') profilePage();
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
    <div class="prof-banner" ${p.banner ? `style="background-image:url(/img/banners/${esc(p.banner)}.webp)"` : ''}><a class="chip gold" href="/magazin" data-link>🖼️ Bannere în magazin</a></div>
    <div class="prof-head">
      <img class="av" src="${AV(p.avatar)}" alt="">
      <div class="who">
        <h1>${nameHtml(p.nickname || '—', p.name_fx, p.role)} <button class="btn sm" id="ed">✏️ Schimbă</button></h1>
        <div class="rankline"><img src="/img/ranks/${rk.img}.webp" alt=""><div><b>${rk.n}</b><div class="prog"><i style="width:${Math.max(3, rk.pct)}%"></i></div>
          <span class="mute" style="font-size:12.5px;font-weight:600">${rk.next ? `${fmt(rk.next.min - p.total_points)} PMJ până la ${rk.next.n}` : 'Rang maxim atins 👑'}</span></div></div>
      </div>
      <button class="btn sm" id="lo">Ieși din cont</button>
    </div>
    <div class="stats">
      <div class="stat"><b style="color:var(--gold)">${fmt(p.total_points)}</b><span>PMJ · puncte din meciuri</span></div>
      <div class="stat"><b>${fmt(p.balance)}</b><span>Puncte de cheltuit</span></div>
      <div class="stat"><b>${fmt(p.games)}</b><span>Meciuri</span></div>
      <div class="stat"><b>${fmt(p.wins)}</b><span>Victorii</span></div>
      <div class="stat prsstat"><b>PRS</b><button class="btn sm gold" id="prsbtn">Detalii</button></div>
    </div>
  </div>
  <div class="card section" style="margin-top:20px">
    <h2>Alege-ți avatarul</h2>
    <div class="avgrid">
      ${FREE.map(([id,n]) => `<button class="avopt ${p.avatar === id ? 'sel' : ''}" data-av="${id}"><img src="${AV(id)}" alt="">${esc(n)}</button>`).join('')}
      ${LEGENDS.map(([id,n]) => owned.has('av:' + id) ? `<button class="avopt ${p.avatar === id ? 'sel' : ''}" data-av="${id}"><img src="${AV(id)}" alt="">${esc(n)}</button>` : `<button class="avopt lock" data-lock="1"><img class="a" src="${AV(id)}" alt=""><img class="lk" src="/img/ui/lock.webp" alt="">${esc(n)}</button>`).join('')}
    </div>
    <p class="mute" style="margin:16px 0 0;font-size:13px">Avatarele de legendă se cumpără cu puncte din <a href="/magazin" data-link style="color:var(--gold)">magazin</a>.</p>
  </div>
  <div class="card section" style="margin-top:20px">
    <h2>Efectul numelui</h2>
    <div class="fxpick"><button class="${!p.name_fx ? 'sel' : ''}" data-fx="">Fără efect</button>${NFX.filter(([id]) => owned.has('fx:' + id)).map(([id]) => `<button class="${p.name_fx === id ? 'sel' : ''}" data-fx="${id}">${nameHtml(p.nickname || 'Nume', id)}</button>`).join('')}</div>
    ${NFX.some(([id]) => owned.has('fx:' + id)) ? '' : '<p class="mute" style="margin:12px 0 0;font-size:13px">Nu ai încă efecte. <a href="/magazin" data-link style="color:var(--gold)">Vezi magazinul</a> ✨</p>'}
    ${BANNERS.some(([id]) => owned.has('bn:' + id)) ? `<h2 style="margin-top:22px">Bannerul profilului</h2><div class="fxpick"><button class="${!p.banner ? 'sel' : ''}" data-bn="">Implicit</button>${BANNERS.filter(([id]) => owned.has('bn:' + id)).map(([id, n]) => `<button class="${p.banner === id ? 'sel' : ''}" data-bn="${id}">${esc(n)}</button>`).join('')}</div>` : ''}
  </div>`;
  app.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => equip('fx', b.dataset.fx || null));
  app.querySelectorAll('[data-bn]').forEach(b => b.onclick = () => equip('bn', b.dataset.bn || null));
  $('#ed').onclick = () => nickModal(false);
  $('#prsbtn').onclick = () => prsModal(p);
  $('#lo').onclick = async () => { await sb.auth.signOut(); navigate('/'); };
  app.querySelectorAll('.avopt').forEach(b => b.onclick = async () => {
    if (b.dataset.lock) { shopTab = 'av'; return navigate('/magazin'); }
    const { error } = await sb.rpc('set_avatar', { p_avatar: b.dataset.av });
    if (error) return toast(errMsg(error));
    profile.avatar = b.dataset.av; renderMe(); profilePage();
  });
}

/* ---------- staff: grade de acces ---------- */
const ROLE_INFO = [
  ['owner', 'Tot. Dă și ia orice grad, inclusiv Admin.'],
  ['admin', 'Suspendă oricât (și permanent), dă gradele Moderator, Helper și VIP.'],
  ['moderator', 'Suspendă jucători până la 7 zile, ridică suspendări, redenumește.'],
  ['helper', 'Vede panoul staff și redenumește nickname-uri nepotrivite.'],
  ['vip', 'Doar insignă — fără puteri.']
];
async function staffPage(){
  const me = roleLvl(profile?.role);
  if (me < 2) { app.innerHTML = '<div class="card" style="padding:40px;text-align:center"><h2>Nu ai acces aici</h2><a class="btn" href="/" data-link>Acasă</a></div>'; return; }
  app.innerHTML = `
  <div class="shop-top"><div><h1>🛡️ Staff</h1><p class="mute" style="margin:6px 0 0">Gradul tău: ${roleBadge(profile.role)}</p></div></div>
  <div class="card section"><h2>Grade de acces</h2><div class="rolelist">${ROLE_INFO.map(([r, d]) => `<div>${roleBadge(r)}<span>${d}</span></div>`).join('')}</div></div>
  <div class="card section" style="margin-top:18px">
    <h2>Jucători</h2>
    <div class="srch"><input class="field" id="sq" placeholder="Caută după nickname…"><button class="btn primary" id="sgo">Caută</button></div>
    <div id="slist"><div class="spin"></div></div>
  </div>
  ${me >= 3 ? '<div class="card section" style="margin-top:18px"><h2>Jurnal staff</h2><div id="slog" class="slog"></div></div>' : ''}`;
  const load = async () => {
    const { data, error } = await sb.rpc('staff_search', { p_q: $('#sq').value.trim() });
    if (error) return $('#slist').innerHTML = `<p class="mute">${esc(errMsg(error))}</p>`;
    $('#slist').innerHTML = (data || []).map(u => {
      const lvl = roleLvl(u.role), canAct = u.id !== profile.id && lvl < me;
      const bannedNow = u.banned_until && (String(u.banned_until).includes('infinity') || new Date(u.banned_until) > new Date());
      const until = bannedNow ? (String(u.banned_until).includes('infinity') ? 'permanent' : 'până la ' + new Date(u.banned_until).toLocaleString('ro-RO', { dateStyle:'short', timeStyle:'short' })) : '';
      return `<div class="srow ${bannedNow ? 'banned' : ''}" data-id="${u.id}" data-nick="${esc(u.nickname)}">
        <img src="${AV(u.avatar)}" alt=""><div class="si"><a href="/jucator/${u.id}" data-link class="n">${nameHtml(u.nickname, null, u.role)}</a>
        <small class="mute">PRS ${fmt(u.prs)} · PMJ ${fmt(u.total_points)} · ${fmt(u.games)} meciuri${bannedNow ? ` · <b style="color:#FF7A6B">⛔ suspendat ${until}</b>${u.ban_reason ? ' — ' + esc(u.ban_reason) : ''}` : ''}</small></div>
        <div class="sa">${canAct ? `
          <button class="btn sm" data-act="rename">✏️ Redenumește</button>
          ${me >= 3 ? (bannedNow ? '<button class="btn sm primary" data-act="unban">✅ Ridică suspendarea</button>' : '<button class="btn sm" data-act="ban">⛔ Suspendă</button>') : ''}
          ${me >= 4 ? `<select class="field rsel" data-act="role">${['', 'vip', 'helper', 'moderator', 'admin'].filter(r => roleLvl(r) < me).map(r => `<option value="${r}" ${(u.role || '') === r ? 'selected' : ''}>${r ? ROLES[r][1] + ' ' + ROLES[r][0] : 'Fără grad'}</option>`).join('')}</select>` : ''}` : ''}</div></div>`;
    }).join('') || '<p class="mute">Niciun jucător găsit.</p>';
    if (me >= 3) {
      const { data: log } = await sb.from('staff_log').select('action,details,at,actor:profiles!staff_log_actor_fkey(nickname),target:profiles!staff_log_target_fkey(nickname)').order('at', { ascending: false }).limit(30);
      const A = { rename:'a redenumit', ban:'a suspendat', unban:'a ridicat suspendarea pentru', role:'a schimbat gradul lui' };
      $('#slog') && ($('#slog').innerHTML = (log || []).map(l => `<div><small class="mute">${new Date(l.at).toLocaleString('ro-RO', { dateStyle:'short', timeStyle:'short' })}</small> <b>${esc(l.actor?.nickname || '?')}</b> ${A[l.action] || l.action} <b>${esc(l.target?.nickname || '?')}</b>${l.details ? ' · ' + esc(l.details) : ''}</div>`).join('') || '<p class="mute">Nimic încă.</p>');
    }
  };
  const act = async (fn, args, ok) => { const { error } = await sb.rpc(fn, args); if (error) return toast(errMsg(error)); toast(ok); load(); };
  $('#slist').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
    const row = b.closest('.srow'), id = row.dataset.id, nick = row.dataset.nick;
    if (b.dataset.act === 'unban') return act('staff_unban', { p_target: id }, 'Suspendare ridicată ✓');
    if (b.dataset.act === 'rename') {
      modal(`<h2>Redenumește ${esc(nick)}</h2><input class="field" id="rn" maxlength="16" value="${esc(nick)}" style="width:100%;margin:10px 0"><div style="display:flex;gap:10px;justify-content:center"><button class="btn" id="rx">Renunț</button><button class="btn gold" id="rok">Salvează</button></div>`);
      $('#rx').onclick = closeModal;
      const v = $('#rn'); $('#rok').onclick = () => { const n = v.value; closeModal(); act('staff_rename', { p_target: id, p_nick: n }, 'Redenumit ✓'); };
      return;
    }
    if (b.dataset.act === 'ban') {
      const opts = [[1, '1 oră'], [24, '24 de ore'], [72, '3 zile'], [168, '7 zile']].concat(me >= 4 ? [[720, '30 de zile'], ['', 'Permanent']] : []);
      modal(`<h2>Suspendă ${esc(nick)}</h2><p class="mute" style="margin:0 0 8px">Cât timp nu va putea intra în meciuri?</p>
        <div class="fxpick" id="bh">${opts.map(([h, t], i) => `<button class="${i === 1 ? 'sel' : ''}" data-h="${h}">${t}</button>`).join('')}</div>
        <input class="field" id="br" maxlength="120" placeholder="Motiv (opțional)" style="width:100%;margin:12px 0">
        <div style="display:flex;gap:10px;justify-content:center"><button class="btn" id="bx">Renunț</button><button class="btn gold" id="bok">⛔ Suspendă</button></div>`);
      let hours = 24;
      $('#bh').onclick = e => { const x = e.target.closest('[data-h]'); if (!x) return; $('#bh').querySelectorAll('button').forEach(y => y.classList.toggle('sel', y === x)); hours = x.dataset.h === '' ? null : +x.dataset.h; };
      $('#bx').onclick = closeModal;
      $('#bok').onclick = () => { const r = $('#br').value; closeModal(); act('staff_ban', { p_target: id, p_hours: hours, p_reason: r }, 'Jucător suspendat ⛔'); };
    }
  });
  $('#slist').addEventListener('change', e => {
    const sel = e.target.closest('select[data-act="role"]'); if (!sel) return;
    const id = sel.closest('.srow').dataset.id;
    act('staff_set_role', { p_target: id, p_role: sel.value || null }, 'Grad schimbat ✓');
  });
  $('#sgo').onclick = load; $('#sq').onkeydown = e => { if (e.key === 'Enter') load(); };
  load();
}

async function playerPage(id){
  app.innerHTML = '<div class="big-center" style="padding:60px"><div class="spin"></div></div>';
  const { data: p, error } = await sb.from('profiles').select('id,nickname,avatar,banner,name_fx,role,total_points,games,wins,prs,mc_answered,mc_correct,mc_speed,num_answered,num_score,banned_until').eq('id', id).maybeSingle();
  if (error || !p || !p.nickname) { app.innerHTML = '<div class="card" style="padding:40px;text-align:center"><h2>Jucătorul nu există</h2><a class="btn" href="/clasament" data-link>Înapoi la clasament</a></div>'; return; }
  const rk = rankOf(p.total_points);
  app.innerHTML = `
  <div class="card">
    <div class="prof-banner" ${p.banner ? `style="background-image:url(/img/banners/${esc(p.banner)}.webp)"` : ''}></div>
    <div class="prof-head">
      <img class="av" src="${AV(p.avatar)}" alt="">
      <div class="who"><h1>${nameHtml(p.nickname, p.name_fx, p.role)}</h1>
        <div class="rankline"><img src="/img/ranks/${rk.img}.webp" alt=""><div><b>${rk.n}</b><div class="prog"><i style="width:${Math.max(3, rk.pct)}%"></i></div></div></div></div>
      <a class="btn sm" href="/clasament" data-link>← Clasament</a>
    </div>
    <div class="stats">
      <div class="stat"><b style="color:var(--gold)">${fmt(p.total_points)}</b><span>PMJ · puncte din meciuri</span></div>
      <div class="stat"><b>${fmt(p.games)}</b><span>Meciuri</span></div>
      <div class="stat"><b>${fmt(p.wins)}</b><span>Victorii</span></div>
      <div class="stat prsstat"><b>PRS</b><button class="btn sm gold" id="prsbtn">Detalii</button></div>
    </div>
  </div>`;
  $('#prsbtn').onclick = () => prsModal(p);
}

/* ---------- boot ---------- */
const { data: { session: s0 } } = await sb.auth.getSession();
session = s0;
await loadProfile();
booted = true;
route();
