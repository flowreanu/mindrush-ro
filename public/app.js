import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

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
    <button class="btn gbtn" id="gLogin"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuă cu Google</button>
    <div class="or">sau cu email</div>
    <input class="field" id="em" type="email" placeholder="adresa@email.ro" autocomplete="email">
    <button class="btn primary" id="emBtn">Trimite-mi linkul de logare</button>
    <p class="mute" style="margin:0;font-size:13px">Primești pe email un link. Apeși pe el și ești logat — fără parolă.</p>`);
  $('#gLogin').onclick = async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider:'google', options:{ redirectTo: location.origin + '/profil' } });
    if (error) toast(errMsg(error));
  };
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
function navigate(path){ history.pushState({}, '', path); route(); }
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-link]');
  if (a && a.origin === location.origin) { e.preventDefault(); navigate(a.pathname); }
});
window.addEventListener('popstate', route);
function setNav(k){ document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === k)); }

function route(){
  stopRoom(); stopRoom = () => {};
  const p = location.pathname.replace(/\/+$/,'') || '/';
  let m;
  window.scrollTo(0,0);
  if (p === '/') { setNav('home'); return home(); }
  if ((m = p.match(/^\/j\/([A-Za-z0-9]{4,8})$/))) { setNav('home'); return joinPage(m[1].toUpperCase()); }
  if ((m = p.match(/^\/meci\/([0-9a-f-]{36})$/))) { setNav('home'); return roomPage(m[1]); }
  if (p === '/clasament') { setNav('clasament'); return leaderboard(); }
  if (p === '/magazin') { setNav('magazin'); return shop(); }
  if (p === '/profil') { setNav(''); return profilePage(); }
  history.replaceState({}, '', '/'); home();
}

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
function nickField(id){
  if (profile?.nickname) return `<p class="mute" style="margin:0">Joci ca <b style="color:var(--text)">${esc(profile.nickname)}</b> · punctele se salvează în cont</p>`;
  return `<input class="field" id="${id}" maxlength="16" placeholder="Nickname-ul tău" value="${esc(store.get('mr_nick',''))}">
    <p class="mute" style="margin:-4px 0 0;font-size:13px">Joci ca invitat. <a href="/profil" data-link style="color:var(--gold2);font-weight:600">Intră în cont</a> ca să-ți păstrezi punctele.</p>`;
}

/* ---------- pages ---------- */
function home(){
  app.innerHTML = `
  <section class="hero">
    <div>
      <img class="hero-logo pop" src="/img/brand/logo.webp" alt="MIND RUSH">
      <p class="lead">Quiz-ul în care contează și ce știi, și cât de repede răspunzi. 15 întrebări, de la ușor la greu — joacă cu prietenii prin link sau intră într-un meci rapid.</p>
    </div>
    <div class="card play">
      <h2>Hai la joc</h2>
      ${nickField('nick')}
      <button class="btn gold" id="quick">⚡ Joc rapid</button>
      <button class="btn primary" id="create">Creează cameră cu prietenii</button>
      <div class="or">ai un cod?</div>
      <div class="row"><input class="field" id="code" maxlength="5" placeholder="COD"><button class="btn" id="join">Intră</button></div>
    </div>
  </section>
  <section class="howto">
    <div class="card"><b>1 · Invită</b><span>Creezi o cameră și trimiți linkul pe WhatsApp sau Messenger. Prietenii intră direct, fără cont.</span></div>
    <div class="card"><b>2 · Răspunde rapid</b><span>Ai 15 secunde pe întrebare. Cu cât răspunzi mai repede, cu atât iei mai multe puncte. Ai un singur 50/50 pe meci.</span></div>
    <div class="card"><b>3 · Urcă în clasament</b><span>Cu cont, punctele se adună. Urci de la Bronz la Legendă și, în curând, le cheltui în magazin.</span></div>
  </section>`;
  $('#quick').onclick = () => { const n = guestNick('nick'); if (n !== false) enter('quick_match', { p_nick: n }); };
  $('#create').onclick = () => { const n = guestNick('nick'); if (n !== false) enter('create_room', { p_nick: n }); };
  const join = () => { const c = $('#code').value.trim().toUpperCase(); if (c.length < 4) return toast('Scrie codul camerei.'); const n = guestNick('nick'); if (n !== false) enter('join_room', { p_code: c, p_nick: n }); };
  $('#join').onclick = join;
  $('#code').onkeydown = e => { if (e.key === 'Enter') join(); };
}

function joinPage(code){
  app.innerHTML = `
  <div class="card play" style="max-width:460px;margin:30px auto;text-align:center">
    <img src="/img/brand/logo.webp" alt="" style="width:220px;margin:0 auto">
    <h2>Ai fost invitat la un meci!</h2>
    <div class="code">${esc(code)}</div>
    ${nickField('nick')}
    <button class="btn gold" id="go">Intră în meci</button>
  </div>`;
  $('#go').onclick = () => { const n = guestNick('nick'); if (n !== false) enter('join_room', { p_code: code, p_nick: n }); };
  $('#nick')?.addEventListener('keydown', e => { if (e.key === 'Enter') $('#go').click(); });
}

/* ---------- room ---------- */
function roomPage(roomId){
  const playerId = rooms[roomId];
  if (!playerId) { toast('Nu ești în camera asta.'); history.replaceState({}, '', '/'); return home(); }
  app.innerHTML = `<div class="room"><div class="card stage" id="stage"><div class="big-center"><div class="spin"></div></div></div><div class="card board" id="board"></div></div>`;
  const R = { st:null, off:null, bestRtt:1e9, key:'', hidden:[], alive:true, busy:false, bots:null, fin:false };
  const args = { p_room: roomId, p_player: playerId, p_token: TOKEN };
  const serverNow = () => Date.now()/1000 + (R.off || 0);

  async function poll(){
    if (R.busy || !R.alive) return; R.busy = true;
    const t0 = Date.now();
    const { data, error } = await sb.rpc('poll', args);
    const rtt = Date.now() - t0; R.busy = false;
    if (!R.alive) return;
    if (error) { const m = errMsg(error); toast(m); if (m.includes('Sesiune')) { R.alive=false; navigate('/'); } return; }
    if (rtt <= R.bestRtt * 1.5 || R.off == null) { const o = data.now - (t0 + rtt/2)/1000; R.off = R.off == null ? o : (rtt < R.bestRtt ? o : R.off*0.8 + o*0.2); R.bestRtt = Math.min(R.bestRtt, rtt); }
    R.st = data; render();
  }
  const iv = setInterval(poll, 800);
  let raf; const loop = () => { tickUi(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
  stopRoom = () => { R.alive = false; clearInterval(iv); cancelAnimationFrame(raf); };
  poll();

  function board(){
    const s = R.st; const show = s.status !== 'lobby';
    $('#board').innerHTML = `<h3>Jucători · ${s.players.length}</h3>` + s.players.map((p,i) => `
      <div class="pl ${p.id === s.me ? 'me' : ''}">
        ${show ? `<span class="rk">${i+1}</span>` : ''}
        <img src="${AV(p.avatar)}" alt="">
        <span class="n">${esc(p.nick)} ${p.bot ? '<span class="tag">BOT</span>' : ''}</span>
        ${p.answered ? '<span class="ok">✓</span>' : ''}
        ${show ? `<span class="s">${fmt(p.score)}</span>` : ''}
      </div>`).join('');
  }

  function render(){
    const s = R.st;
    board();
    const key = s.status + '|' + s.phase + '|' + s.q_index;
    const changed = key !== R.key; R.key = key;
    const st = $('#stage');
    if (s.status === 'lobby') return lobby(st, changed);
    if (s.status === 'finished') { if (changed) finished(st); return; }
    if (s.phase === 'intro') { if (changed) st.innerHTML = `<div class="big-center"><span class="chip gold">15 întrebări · de la ușor la greu</span><div class="count pop" id="cd">3</div><h2>Pregătește-te!</h2><p class="mute">Răspunde cât mai repede — viteza aduce puncte în plus.</p></div>`; return; }
    if (s.phase === 'question' || s.phase === 'reveal') {
      if (changed && s.phase === 'question') R.hidden = [];
      if (changed) question(st);
      else if (s.phase === 'question') updateQuestion();
    }
  }

  function lobby(st, changed){
    const s = R.st;
    const humans = s.players.filter(p => !p.bot).length;
    if (s.kind === 'public') {
      if (changed) st.innerHTML = `<div class="big-center"><span class="chip">Joc rapid</span><h2>Căutăm jucători…</h2><div class="count" id="cd">15</div><p class="mute" id="lobbyInfo"></p></div>`;
      $('#lobbyInfo').textContent = `${humans} ${humans === 1 ? 'jucător' : 'jucători'} în cameră. Dacă nu se strâng destui, completăm cu boți.`;
      return;
    }
    const link = location.origin + '/j/' + s.code;
    if (R.bots == null) R.bots = humans >= 2 ? 0 : 3;
    if (changed) {
      st.innerHTML = `<div class="big-center">
        <span class="chip">Cameră privată</span>
        <p class="mute" style="margin:0">Codul camerei</p>
        <div class="code">${esc(s.code)}</div>
        <div class="invite"><input class="field" readonly value="${esc(link)}"><button class="btn sm primary" id="copy">Copiază</button>${navigator.share ? '<button class="btn sm" id="share">Trimite</button>' : ''}</div>
        <div id="hostBox" style="display:flex;flex-direction:column;align-items:center;gap:14px;margin-top:10px"></div>
      </div>`;
      $('#copy').onclick = () => navigator.clipboard.writeText(link).then(() => toast('Link copiat! Trimite-l prietenilor.'));
      $('#share') && ($('#share').onclick = () => navigator.share({ title:'MIND RUSH', text:'Te provoc la un meci de MIND RUSH! 🧠⚡', url: link }).catch(()=>{}));
    }
    const hb = $('#hostBox');
    if (s.is_host) {
      if (!hb.dataset.ok) {
        hb.dataset.ok = 1;
        hb.innerHTML = `<div class="stepper"><span class="mute">Boți:</span><button id="bm">−</button><b id="bn" style="min-width:18px;text-align:center">${R.bots}</b><button id="bp">+</button></div>
          <button class="btn gold" id="start">Pornește meciul</button><p class="mute" id="hint" style="margin:0;font-size:13px"></p>`;
        const upd = () => { $('#bn').textContent = R.bots; };
        $('#bm').onclick = () => { R.bots = Math.max(0, R.bots - 1); upd(); };
        $('#bp').onclick = () => { R.bots = Math.min(8 - R.st.players.length, R.bots + 1); upd(); };
        $('#start').onclick = async () => {
          $('#start').disabled = true;
          const { error } = await sb.rpc('start_room', { ...args, p_bots: R.bots });
          if (error) { toast(errMsg(error)); $('#start').disabled = false; } else poll();
        };
      }
      $('#hint').textContent = humans < 2 ? 'Aștepți prietenii? Când intră, apar în listă. Poți juca și doar cu boți.' : `${humans} jucători gata de joc.`;
    } else if (!hb.dataset.ok) { hb.dataset.ok = 1; hb.innerHTML = `<div class="spin"></div><p class="mute" style="margin:0">Așteptăm ca gazda să pornească meciul…</p>`; }
  }

  function question(st){
    const s = R.st, q = s.question, rev = s.phase === 'reveal' ? s.reveal : null;
    const counts = [0,0,0,0]; rev?.picks?.forEach(i => counts[i]++);
    const answered = q.my_choice != null;
    st.innerHTML = `
      <div class="qhead">
        <span class="chip">Întrebarea ${s.q_index + 1}/${s.q_total}</span>
        <span class="chip gold">${esc(CATS[q.cat] || '')}</span>
      </div>
      <div class="timer" id="tm"><i id="tmi"></i></div>
      <div class="qtext">${esc(q.text)}</div>
      <div class="opts ${answered || rev ? 'locked' : ''}" id="opts">
        ${q.options.map((o,i) => {
          let c = '';
          if (rev) { if (i === rev.correct) c = 'right'; else if (i === q.my_choice) c = 'wrong'; }
          else if (i === q.my_choice) c = 'picked';
          if (!rev && R.hidden.includes(i)) c += ' hide';
          return `<button class="opt ${c}" data-i="${i}"><span class="l">${LETTERS[i]}</span><span>${esc(o)}</span>${rev && counts[i] ? `<span class="cnt">${counts[i]}</span>` : ''}</button>`;
        }).join('')}
      </div>
      <div class="qfoot">
        ${rev
          ? (q.my_choice == null ? '<span class="verdict no">Timpul a expirat ⏱️</span>'
             : rev.my_correct ? `<span class="verdict ok pop">Corect! <span class="pts-fly">+${fmt(rev.my_points)}</span></span>` : '<span class="verdict no">Greșit 😬</span>')
            + `<span class="mute">${s.q_index + 1 < s.q_total ? 'Urmează întrebarea următoare…' : 'Ultima întrebare! Vedem clasamentul…'}</span>`
          : `<span class="mute" id="qstatus">${answered ? 'Răspuns trimis — așteptăm și restul jucătorilor…' : 'Alege un răspuns!'}</span>
             <button class="btn sm" id="ff" ${s.used_5050 || answered ? 'disabled' : ''}>50/50 ${s.used_5050 ? '· folosit' : ''}</button>`}
      </div>`;
    if (!rev) {
      st.querySelectorAll('.opt').forEach(b => b.onclick = () => pick(+b.dataset.i));
      $('#ff').onclick = fifty;
    }
  }
  function updateQuestion(){
    const q = R.st.question;
    if (q.my_choice != null && !$('#opts').classList.contains('locked')) question($('#stage'));
  }
  async function pick(i){
    const opts = $('#opts'); if (opts.classList.contains('locked')) return;
    opts.classList.add('locked');
    opts.querySelector(`[data-i="${i}"]`).classList.add('picked');
    $('#ff') && ($('#ff').disabled = true);
    $('#qstatus') && ($('#qstatus').textContent = 'Răspuns trimis — așteptăm și restul jucătorilor…');
    const { data, error } = await sb.rpc('answer', { ...args, p_choice: i });
    if (error || !data?.ok) toast(error ? errMsg(error) : 'Prea târziu!');
    poll();
  }
  async function fifty(){
    $('#ff').disabled = true;
    const { data, error } = await sb.rpc('fifty', args);
    if (error) return toast(errMsg(error));
    R.hidden = data || [];
    R.hidden.forEach(i => $(`.opt[data-i="${i}"]`)?.classList.add('hide'));
    R.st.used_5050 = true;
  }

  function tickUi(){
    const s = R.st; if (!s) return;
    const now = serverNow();
    if (s.status === 'lobby' && s.kind === 'public' && $('#cd')) $('#cd').textContent = Math.max(0, Math.ceil(s.start_at - now));
    if (s.phase === 'intro' && $('#cd')) $('#cd').textContent = Math.max(1, Math.ceil(s.phase_at + s.intro_time - now));
    const tmi = $('#tmi');
    if (tmi) {
      let frac = 0;
      if (s.phase === 'question') frac = Math.max(0, Math.min(1, 1 - (now - s.phase_at) / s.q_time));
      tmi.style.transform = `scaleX(${frac})`;
      $('#tm').classList.toggle('low', s.phase === 'question' && frac < 0.25);
    }
  }

  function finished(st){
    const s = R.st, P = s.players, me = P.find(p => p.id === s.me), pos = P.indexOf(me) + 1;
    const pod = (p, k) => p ? `<div class="pod p${k}"><img src="${AV(p.avatar)}" alt=""><span class="nm">${esc(p.nick)}</span><span class="sc">${fmt(p.score)}</span><div class="bar">${k}</div></div>` : '';
    const guest = !me?.registered;
    st.innerHTML = `<div class="big-center" style="justify-content:flex-start">
      <h2>${pos === 1 ? 'Ai câștigat! 🏆' : `Locul ${pos} din ${P.length}`}</h2>
      <div class="podium">${pod(P[1],2)}${pod(P[0],1)}${pod(P[2],3)}</div>
      <p style="margin:0;font-size:17px">Ai făcut <b style="color:var(--gold)">${fmt(me?.score)}</b> puncte · ${me?.correct || 0}/${s.q_total} corecte</p>
      ${guest ? `<div class="card" style="padding:16px;max-width:440px"><b>Punctele astea se pierd 😢</b><p class="mute" style="margin:6px 0 12px;font-size:14px">Fă-ți cont gratuit și data viitoare punctele se adună în clasament.</p><a class="btn gold sm" href="/profil" data-link>Creează cont</a></div>`
              : '<p class="mute" style="margin:0">Punctele au fost adăugate în contul tău ✅</p>'}
      <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:6px">
        <button class="btn gold" id="again">⚡ Joc rapid</button>
        <button class="btn primary" id="newroom">Cameră nouă</button>
        <a class="btn" href="/" data-link>Acasă</a>
      </div></div>`;
    if (!guest) loadProfile();
    const n = () => profile?.nickname ? null : (store.get('mr_nick','') || me?.nick);
    $('#again').onclick = () => enter('quick_match', { p_nick: n() });
    $('#newroom').onclick = () => enter('create_room', { p_nick: n() });
  }
}

/* ---------- leaderboard ---------- */
async function leaderboard(){
  app.innerHTML = `<h1 style="font-size:28px;margin-bottom:6px">Clasament</h1><p class="mute" style="margin:0 0 18px">Top 50 jucători după punctele câștigate în toate meciurile.</p><div class="card lb" id="lb"><div class="big-center" style="padding:40px"><div class="spin"></div></div></div>`;
  const { data, error } = await sb.from('profiles').select('nickname,avatar,total_points,wins,games')
    .not('nickname','is',null).order('total_points', { ascending:false }).limit(50);
  if (error) return toast(errMsg(error));
  $('#lb').innerHTML = data.length ? data.map((p,i) => `
    <div class="lb-row ${i<3 ? 'top'+(i+1) : ''}">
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
    <span class="soonbadge">ÎN CURÂND</span>
    <h1>Magazinul MIND RUSH</h1>
    <p class="mute" style="max-width:520px;margin:10px auto 0">Aici vei cheltui punctele câștigate pe avatare de legendă și bannere pentru profil. Până se deschide, strânge cât mai multe puncte!</p>
    ${profile ? `<p style="margin:14px 0 0;font-weight:700">Ai strâns: <span style="color:var(--gold)">${fmt(profile.balance)} puncte</span></p>` : `<a class="btn gold sm" style="margin-top:16px" href="/profil" data-link>Intră în cont ca să strângi puncte</a>`}
  </div>
  <h2 style="font-size:20px;margin:6px 0 14px">Legende românești</h2>
  <div class="items">${LEGENDS.map(([id,n,pr]) => `<div class="card item"><img src="${AV(id)}" alt=""><div class="nm">${esc(n)}</div><div class="pr">${fmt(pr)} puncte</div><button class="btn sm" disabled>În curând</button></div>`).join('')}</div>
  <h2 style="font-size:20px;margin:30px 0 14px">Bannere de profil</h2>
  <div class="banners">${BANNERS.map(([id,n,pr]) => `<div><div class="banner" style="background-image:url(/img/banners/${id}.webp)"><span>${esc(n)}</span></div><p style="margin:8px 2px 0;display:flex;justify-content:space-between"><b class="pr" style="color:var(--gold)">${fmt(pr)} puncte</b><span class="mute">În curând</span></p></div>`).join('')}</div>`;
}

/* ---------- profile ---------- */
function profilePage(){
  if (!session) {
    app.innerHTML = `<div class="card play" style="max-width:460px;margin:30px auto;text-align:center">
      <img src="/img/avatars/default-fz.webp" alt="" style="width:96px;height:96px;border-radius:50%;margin:0 auto">
      <h2>Profilul tău MIND RUSH</h2>
      <p class="mute" style="margin:0">Cu un cont îți păstrezi punctele după fiecare meci, apari în clasament, urci în rang și îți alegi avatarul.</p>
      <button class="btn gold" id="li">Intră în cont / Creează cont</button></div>`;
    $('#li').onclick = loginModal; return;
  }
  if (!profile) { app.innerHTML = '<div class="big-center" style="padding:60px"><div class="spin"></div></div>'; return; }
  const p = profile, rk = rankOf(p.total_points);
  const acc = p.answered ? Math.round(p.correct / p.answered * 100) : 0;
  app.innerHTML = `
  <div class="card">
    <div class="prof-banner"><span class="chip gold soon">Bannere · în curând</span></div>
    <div class="prof-head">
      <img class="av" src="${AV(p.avatar)}" alt="">
      <div class="who">
        <h1>${esc(p.nickname || '—')} <button class="btn sm" id="ed" style="vertical-align:middle;margin-left:6px">Schimbă</button></h1>
        <div class="rankline"><img src="/img/ranks/${rk.img}.webp" alt=""><div><b>${rk.n}</b><div class="prog"><i style="width:${rk.pct}%"></i></div>
          <span class="mute" style="font-size:12px">${rk.next ? `${fmt(rk.next.min - p.total_points)} puncte până la ${rk.next.n}` : 'Rang maxim atins 👑'}</span></div></div>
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
  <div class="card section" style="margin-top:18px">
    <h2>Avatar</h2>
    <div class="avgrid">
      ${FREE.map(([id,n]) => `<button class="avopt ${p.avatar === id ? 'sel' : ''}" data-av="${id}"><img src="${AV(id)}" alt="">${esc(n)}</button>`).join('')}
      ${LEGENDS.map(([id,n]) => `<button class="avopt lock" data-lock="1"><img src="${AV(id)}" alt="">${esc(n)}</button>`).join('')}
    </div>
    <p class="mute" style="margin:14px 0 0;font-size:13px">🔒 Avatarele de legendă vor putea fi cumpărate cu puncte din magazin — în curând.</p>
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
