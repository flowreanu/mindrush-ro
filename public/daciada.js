import { MAP } from '/daciada-map.js?v=1';

const SEAT = [
  { c:'#D2463A', d:'#A8291F', clan:'Clanul Lupilor',    blz:'blazon-lup' },
  { c:'#3B78D0', d:'#1F4F9A', clan:'Clanul Vulturilor', blz:'blazon-vultur' },
  { c:'#46A156', d:'#2B7337', clan:'Clanul Urșilor',    blz:'blazon-urs' },
];
const IMG = n => `/img/daciada/${n}.webp`;
const LET = ['A','B','C','D'];
const sec2 = ms => (ms/1000).toFixed(2).replace('.', ',') + ' s';

export function mountDaciada(ctx, roomId){
  const { sb, TOKEN, rooms, $, app, esc, fmt, AV, toast, errMsg, navigate, sfx, confetti, burst, profile, store, enterDac } = ctx;
  const playerId = rooms[roomId];
  if (!playerId) { toast('Nu ești în camera asta.'); navigate('/'); return () => {}; }
  document.body.classList.add('dacia');
  app.innerHTML = `<div class="dac">
    <div class="dac-top"><img class="dac-logo" src="${IMG('logo')}" alt="Daciada"><div class="dac-banner" id="dban"><img src="${IMG('clepsidra')}" alt=""><span id="dbt">Se încarcă…</span><b id="dsec"></b></div><div class="dac-round" id="dround"></div></div>
    <div class="dac-stage" id="dstage"></div>
    <div class="dac-plates" id="dplates"></div>
    <div class="dac-log" id="dlog"></div>
    <div class="dac-modal hidden" id="dmodal"></div>
  </div>`;
  const R = { st:null, off:null, best:1e9, alive:true, busy:false, key:'', mapBuilt:false, lastLog:'', lastSec:null };
  const args = { p_room: roomId, p_player: playerId, p_token: TOKEN };
  const now = () => Date.now()/1000 + (R.off || 0);

  async function poll(){
    if (R.busy || !R.alive) return; R.busy = true;
    const t0 = Date.now(); const { data, error } = await sb.rpc('dac_poll', args); const rtt = Date.now() - t0; R.busy = false;
    if (!R.alive) return;
    if (error) { const m = errMsg(error); toast(m); if (m.includes('Sesiune')) { R.alive = false; navigate('/'); } return; }
    if (R.off == null || rtt < R.best * 1.5) { const o = data.now - (t0 + rtt/2)/1000; R.off = R.off == null ? o : (rtt < R.best ? o : R.off*.8 + o*.2); R.best = Math.min(R.best, rtt); }
    R.st = data; render();
  }
  const iv = setInterval(poll, 700);
  let raf; const loop = () => { tick(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
  poll();

  const P = seat => R.st.players.find(p => p.seat === seat) || { nick:'?', avatar:'default-fz' };
  const nick = seat => esc(P(seat).nick);

  /* ---------- map ---------- */
  function buildMap(){
    const pats = SEAT.map((s,i) => [
      `<pattern id="dp0" width="34" height="20" patternUnits="userSpaceOnUse"><rect width="34" height="20" fill="${s.c}"/><path d="M0,14 L8.5,6 L17,14 L25.5,6 L34,14" fill="none" stroke="${s.d}" stroke-width="3" opacity=".55"/></pattern>`,
      `<pattern id="dp1" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="${s.c}"/><path d="M13,3 L23,13 L13,23 L3,13 Z" fill="none" stroke="${s.d}" stroke-width="2.6" opacity=".55"/><circle cx="13" cy="13" r="2.4" fill="${s.d}" opacity=".5"/></pattern>`,
      `<pattern id="dp2" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="${s.c}"/><path d="M8,8 L16,16 M16,8 L8,16" stroke="${s.d}" stroke-width="2.8" stroke-linecap="round" opacity=".55"/></pattern>`][i]).join('');
    const terr = MAP.cells.map(c => `<path class="terr" data-id="${c.id}" d="${c.d}"/>`).join('');
    const borders = MAP.cells.map(c => `<path d="${c.d}" fill="none" stroke="#4A2E14" stroke-width="4.5" stroke-linejoin="round" pointer-events="none"/>`).join('');
    const labels = MAP.cells.filter(c => c.cap < 0).map(c => `<g class="lbl" pointer-events="none"><text x="${c.cx}" y="${c.cy}" class="tname">${c.n}</text><g transform="translate(${c.cx},${c.cy+18})"><rect x="-19" y="-10" width="38" height="20" rx="10" fill="#F4E9C8" stroke="#4A2E14" stroke-width="2"/><text y="4.5" class="tval">${c.v}</text></g></g>`).join('');
    const caps = MAP.cells.filter(c => c.cap >= 0).map(c => `<g class="capg" data-cap="${c.id}" transform="translate(${c.cx},${c.cy})" pointer-events="none"><circle r="44" fill="url(#dgold)" stroke="#6B4310" stroke-width="3" filter="url(#dds)"/><circle r="35" fill="#3A2510"/><image class="capimg" href="${IMG('cetate-3')}" x="-34" y="-36" width="68" height="68" clip-path="url(#dcc)"/><text y="-56" class="pname"></text><text y="64" class="tname">${c.n}</text></g>`).join('');
    $('#dstage').innerHTML = `<svg class="dac-map" viewBox="-20 -20 ${MAP.W+40} ${MAP.H+40}"><defs>${pats}
      <linearGradient id="dgold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A0"/><stop offset=".5" stop-color="#E0A93A"/><stop offset="1" stop-color="#9A6316"/></linearGradient>
      <clipPath id="dcc"><circle r="34"/></clipPath>
      <filter id="dds" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-opacity=".45"/></filter>
      <filter id="dsh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".6"/></filter></defs>
      <path d="${MAP.outline}" fill="#E9DFBC" stroke="#4A2E14" stroke-width="12" stroke-linejoin="round" filter="url(#dsh)"/>
      <g id="dterr">${terr}</g>${borders}<path d="${MAP.outline}" fill="none" stroke="#4A2E14" stroke-width="7" stroke-linejoin="round" pointer-events="none"/>
      <g id="dhl"></g>${labels}<g id="darrow"></g>${caps}</svg>`;
    $('#dstage').querySelectorAll('.terr').forEach(el => el.addEventListener('click', () => pick(+el.dataset.id)));
    R.mapBuilt = true;
  }

  function paintMap(){
    const s = R.st;
    if (!R.mapBuilt) buildMap();
    const mine = (s.phase === 'exp_pick' || s.phase === 'bat_pick') && s.cur === s.me;
    const valid = new Set(mine ? (s.valid || []) : []);
    $('#dstage').querySelectorAll('.terr').forEach(el => {
      const id = +el.dataset.id, o = s.owners[id];
      el.setAttribute('fill', o >= 0 ? `url(#dp${o})` : '#E9DFBC');
      el.classList.toggle('valid', valid.has(id));
      el.classList.toggle('dim', mine && !valid.has(id));
    });
    $('#dstage').querySelectorAll('.capg').forEach(g => {
      const id = +g.dataset.cap, o = s.owners[id];
      const tw = o >= 0 ? s.towers[o] : 3;
      const capOf = MAP.cells[id].cap; // original owner index of this capital slot
      g.querySelector('.capimg').setAttribute('href', IMG('cetate-' + Math.max(1, Math.min(3, o >= 0 && s.alive[o] ? tw : 1))));
      g.querySelector('.pname').textContent = o >= 0 ? P(o).nick : '';
    });
    // highlight + arrow for the current attack
    let hl = '', ar = '';
    if (s.target != null && ['bat_q','bat_reveal'].includes(s.phase)) {
      const T = MAP.cells[s.target];
      hl = `<path d="${T.d}" fill="#fff" opacity=".2"/><path d="${T.d}" fill="none" stroke="#FFF4C8" stroke-width="7" stroke-linejoin="round" class="pulse"/>`;
      const from = T.nb.map(i => MAP.cells[i]).find(c => s.owners[c.id] === s.attacker);
      if (from) {
        const ax = from.cx, ay = from.cy - 30, bx = T.cx, by = T.cy - 36, mx = (ax+bx)/2, my = (ay+by)/2 - 60;
        const p = `M${ax},${ay} Q${mx},${my} ${bx},${by}`;
        ar = `<path d="${p}" fill="none" stroke="#3A1008" stroke-width="22" stroke-linecap="round"/><path d="${p}" fill="none" stroke="${SEAT[s.attacker].c}" stroke-width="14" stroke-linecap="round"/><path d="${p}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 14" opacity=".8" class="march"/><image href="${IMG('sabii')}" x="${bx-40}" y="${by-36}" width="80" height="76"/>`;
      }
    }
    $('#dhl').innerHTML = hl; $('#darrow').innerHTML = ar;
  }

  /* ---------- plates, banner, log ---------- */
  function plates(){
    const s = R.st;
    const cnt = [0,0,0]; s.owners.forEach(o => { if (o >= 0) cnt[o]++; });
    $('#dplates').innerHTML = [0,1,2].map(i => {
      const p = P(i), act = s.cur === i || ((s.phase === 'bat_q' || s.phase === 'bat_reveal') && (s.attacker === i || s.defender === i));
      const tw = [0,1,2].map(k => `<img src="${IMG(k < s.towers[i] ? 'cetate-3' : 'turn-distrus')}" class="${k < s.towers[i] ? '' : 'dead'}">`).join('');
      return `<div class="dplate ${act ? 'act' : ''} ${s.alive[i] ? '' : 'out'} ${i === s.me ? 'me' : ''}" style="--c:${SEAT[i].c}">
        <div class="dpav"><img class="blz" src="${IMG(SEAT[i].blz)}"><img class="av" src="${AV(p.avatar)}"></div>
        <div class="dpi"><div class="dpn">${esc(p.nick)}${i === s.me ? '<span class="you">TU</span>' : ''}${p.bot ? '<span class="tag">BOT</span>' : ''}</div>
        <div class="dpc">${SEAT[i].clan}</div><div class="dps"><b>${fmt(s.scores[i])}</b> puncte · ${cnt[i]} ${cnt[i] === 1 ? 'ținut' : 'ținuturi'}</div></div>
        <div class="dtw">${tw}</div></div>`;
    }).join('');
    const L = s.log || [];
    const key = JSON.stringify(L[0] || '');
    if (key !== R.lastLog) { R.lastLog = key; $('#dlog').innerHTML = L.slice(0,4).map((e,i) => `<div class="${i === 0 ? 'new' : ''}">${esc(e.m)}</div>`).join(''); }
    $('#dround').textContent = s.status === 'playing' ? (s.round > 0 ? `Bătălia · runda ${s.round}/4` : 'Expansiune') : '';
  }
  function bannerText(){
    const s = R.st, me = s.me;
    switch (s.phase) {
      case 'lobby': return 'Așteptăm jucătorii…';
      case 'intro': return 'Fiecare clan primește o cetate. Pregătește-te!';
      case 'exp_q': return 'Expansiune · răspunde corect și rapid!';
      case 'exp_reveal': return 'Cei mai rapizi aleg ținuturi';
      case 'exp_pick': return s.cur === me ? 'Alege un ținut liber de pe hartă!' : `${nick(s.cur)} alege un ținut`;
      case 'bat_pick': return s.cur === me ? 'Alege un ținut de atacat!' : `${nick(s.cur)} alege pe cine atacă`;
      case 'bat_q': return `Duel · ${nick(s.attacker)} contra ${nick(s.defender)}`;
      case 'bat_reveal': return 'Rezultatul duelului';
      case 'done': return 'Bătălia pentru Dacia s-a încheiat';
    }
    return '';
  }

  /* ---------- modal ---------- */
  function modal(){
    const s = R.st, M = $('#dmodal');
    const show = ['exp_q','exp_reveal','bat_q','bat_reveal','intro','lobby','done'].includes(s.phase) || s.status === 'lobby';
    M.classList.toggle('hidden', !show);
    if (!show) { M.innerHTML = ''; M.dataset.k = ''; return; }
    const key = s.status + s.phase + s.qno;
    if (s.status === 'lobby') return lobby(M, key);
    if (M.dataset.k === key && !['exp_q','bat_q'].includes(s.phase)) return;
    if (M.dataset.k === key) { // only refresh "answered" marks
      M.querySelectorAll('[data-seat]').forEach(el => el.classList.toggle('done', (s.answered || []).includes(+el.dataset.seat)));
      return;
    }
    M.dataset.k = key;
    if (s.phase === 'intro') { M.innerHTML = `<div class="dbox center"><img src="${IMG('logo')}" style="width:280px"><h2>Bătălia pentru Dacia începe!</h2><p>Fiecare clan are o cetate cu 3 turnuri. Răspunde corect și rapid ca să cucerești ținuturi.</p></div>`; return; }
    if (s.phase === 'done') return finish(M);
    const q = s.question, rev = s.reveal, duel = s.phase.startsWith('bat');
    const canAnswer = !rev && q.my == null && (!duel || s.me === s.attacker || s.me === s.defender);
    const head = duel
      ? `<div class="dduelh"><div class="f" style="--c:${SEAT[s.attacker].c}"><img src="${AV(P(s.attacker).avatar)}"><div><b>${nick(s.attacker)}</b><span>ATACĂ</span></div></div>
           <div class="dmid"><img src="${IMG('sabii')}"><div>DUEL PENTRU<br><b>${MAP.cells[s.target].n}</b></div></div>
           <div class="f r" style="--c:${SEAT[s.defender].c}"><div><b>${nick(s.defender)}</b><span>APĂRĂ</span></div><img src="${AV(P(s.defender).avatar)}"></div></div>`
      : `<div class="dexph">EXPANSIUNE · cine răspunde corect și mai repede alege primul un ținut</div>`;
    let opts = q.options.map((o,i) => {
      let c = '';
      if (rev) { if (i === rev.correct) c = 'right'; else if (i === q.my) c = 'wrong'; }
      else if (i === q.my) c = 'sel';
      const who = rev ? rev.answers.filter(a => a.choice === i).map(a => `<i style="background:${SEAT[a.seat].c}" title="${nick(a.seat)}"></i>`).join('') : '';
      return `<button class="dopt ${c}" data-i="${i}" ${canAnswer ? '' : 'disabled'}><span class="l">${LET[i]}</span><span class="t">${esc(o)}</span><span class="who">${who}</span></button>`;
    }).join('');
    let foot = '';
    if (!rev) {
      const seats = duel ? [s.attacker, s.defender] : [0,1,2];
      foot = `<div class="dfoot">${seats.map(i => `<span data-seat="${i}" class="${(s.answered||[]).includes(i) ? 'done' : ''}" style="--c:${SEAT[i].c}">${nick(i)}</span>`).join('')}</div>`;
      if (duel && !canAnswer && q.my == null) foot += `<p class="dspec">Privești duelul. Nu ești implicat în această luptă.</p>`;
    } else {
      const rows = [...rev.answers].sort((a,b) => (b.ok - a.ok) || (a.ms - b.ms)).map(a => `<div class="drow ${a.ok ? 'ok' : 'no'}" style="--c:${SEAT[a.seat].c}"><b>${nick(a.seat)}</b><span>${a.ok ? '✓' : '✗'} ${sec2(a.ms)}</span></div>`).join('');
      let verdict = '';
      if (duel) {
        verdict = s.winner == null ? `Nimeni n-a răspuns corect — ținutul rămâne la ${nick(s.defender)}`
          : `${nick(s.winner)} câștigă duelul${s.win_how === 'speed' ? ' — a fost mai rapid!' : '!'}`;
      } else {
        const q2 = s.queue && s.queue.length ? 'Aleg ținuturi, în ordine: ' + s.queue.map(nick).join(', ') : 'Nimeni n-a răspuns corect.';
        verdict = q2;
      }
      foot = `<div class="drows">${rows || '<span class="mute">Nimeni n-a răspuns.</span>'}</div><div class="dverdict">${verdict}</div>`;
      const me = rev.answers.find(a => a.seat === s.me);
      if (me) { me.ok ? sfx.correct() : sfx.wrong(); }
      if (duel && s.winner === s.me) setTimeout(() => confetti(60), 200);
    }
    M.innerHTML = `<div class="dbox">${head}<div class="dq">${esc(q.text)}</div><div class="dopts">${opts}</div>${foot}<div class="dbar"><i id="dqbar"></i></div></div>`;
    if (canAnswer) M.querySelectorAll('.dopt').forEach(b => b.onclick = () => answer(+b.dataset.i, b));
  }

  function lobby(M, key){
    const s = R.st;
    const link = location.origin + '/dj/' + s.code;
    const slots = [0,1,2].map(i => { const p = s.players.find(x => x.seat === i);
      return `<div class="dslot" style="--c:${SEAT[i].c}"><img class="blz" src="${IMG(SEAT[i].blz)}">${p ? `<img class="av" src="${AV(p.avatar)}"><b>${esc(p.nick)}</b>` : `<span class="empty">?</span><b class="mute">liber</b>`}<small>${SEAT[i].clan}</small></div>`; }).join('');
    const humans = s.players.length;
    if (M.dataset.k !== key || M.dataset.n != humans) {
      M.dataset.k = key; M.dataset.n = humans;
      M.innerHTML = `<div class="dbox center">
        <img src="${IMG('logo')}" style="width:260px">
        ${s.kind === 'public'
          ? `<h2>Căutăm adversari… <span id="dlc"></span></h2><p>Dacă nu se strâng 3 jucători, completăm cu boți.</p>`
          : `<p class="mute" style="margin:0">Codul camerei</p><div class="code">${esc(s.code)}</div>
             <div class="invite"><input class="field" readonly value="${esc(link)}"><button class="btn sm primary" id="dcopy">Copiază</button></div>`}
        <div class="dslots">${slots}</div>
        ${s.kind === 'private' ? (s.is_host ? `<button class="btn gold big" id="dgo">PORNEȘTE BĂTĂLIA</button><p class="mute" style="margin:0;font-size:13px">Locurile libere vor fi ocupate de boți.</p>` : '<p class="mute">Așteptăm ca gazda să pornească meciul…</p>') : ''}
      </div>`;
      $('#dcopy') && ($('#dcopy').onclick = () => navigator.clipboard.writeText(link).then(() => toast('Link copiat!')));
      $('#dgo') && ($('#dgo').onclick = async () => { $('#dgo').disabled = true; const { error } = await sb.rpc('dac_start', args); if (error) { toast(errMsg(error)); $('#dgo').disabled = false; } else poll(); });
    }
  }

  function finish(M){
    const s = R.st;
    const order = [0,1,2].sort((a,b) => s.scores[b] - s.scores[a]);
    const pos = order.indexOf(s.me) + 1;
    const pod = (seat, k) => `<div class="pod p${k}"><img src="${AV(P(seat).avatar)}" alt=""><span class="nm">${nick(seat)}</span><span class="sc">${fmt(s.scores[seat])}</span><div class="bar" style="background:linear-gradient(180deg,${SEAT[seat].c},${SEAT[seat].d})">${k}</div></div>`;
    const reward = [1500, 800, 400][pos-1];
    const guest = !P(s.me).registered;
    M.innerHTML = `<div class="dbox center">
      <img src="${IMG('laur')}" style="width:90px">
      <h2>${pos === 1 ? 'Ai cucerit Dacia! 🏆' : `Locul ${pos} din 3`}</h2>
      <div class="podium">${pod(order[1],2)}${pod(order[0],1)}${pod(order[2],3)}</div>
      <p>${guest ? 'Ca invitat, punctele nu se salvează. <a href="/profil" data-link style="color:var(--gold2);font-weight:700">Fă-ți cont</a>.' : `+${fmt(reward)} puncte adăugate în contul tău ✅`}</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center"><button class="btn gold" id="dagain">Încă o bătălie</button><a class="btn" href="/" data-link>Acasă</a></div></div>`;
    if (pos === 1) { sfx.win(); confetti(200); } else sfx.end();
    $('#dagain').onclick = () => enterDac('dac_quick', { p_nick: profile()?.nickname ? null : (store.get('mr_nick','') || P(s.me).nick) });
  }

  /* ---------- actions ---------- */
  async function answer(i, btn){
    const M = $('#dmodal'); M.querySelectorAll('.dopt').forEach(b => b.disabled = true); btn.classList.add('sel'); sfx.lock();
    const { data, error } = await sb.rpc('dac_answer', { ...args, p_choice: i });
    if (error || !data?.ok) toast(error ? errMsg(error) : 'Prea târziu!');
    else toast('Răspuns trimis în ' + sec2(data.ms));
    poll();
  }
  async function pick(id){
    const s = R.st; if (!s || s.cur !== s.me || !(s.valid || []).includes(id)) return;
    sfx.lock();
    const { data, error } = await sb.rpc('dac_pick', { ...args, p_terr: id });
    if (error || !data?.ok) toast(error ? errMsg(error) : 'Nu poți alege acest ținut.');
    else burst(document.querySelector(`.terr[data-id="${id}"]`), SEAT[s.me].c);
    poll();
  }

  function render(){
    const s = R.st;
    if (s.status !== 'lobby') paintMap(); else if (!R.mapBuilt) buildMap(), paintMap();
    plates(); modal();
    $('#dbt').textContent = bannerText();
    const k = s.phase + s.qno + s.cur;
    if (k !== R.key) { R.key = k; if ((s.phase === 'exp_pick' || s.phase === 'bat_pick') && s.cur === s.me) sfx.go(); }
  }
  function tick(){
    const s = R.st; if (!s) return;
    let left = null;
    if (s.status === 'lobby' && s.kind === 'public' && s.start_at) left = s.start_at - now();
    else if (s.status === 'playing') left = s.phase_at + s.dur - now();
    const v = left == null ? '' : Math.max(0, Math.ceil(left));
    $('#dsec').textContent = v; $('#dlc') && ($('#dlc').textContent = v);
    const bar = $('#dqbar'); if (bar && left != null) bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / s.dur))})`;
    if (v !== R.lastSec) { if (s.phase.endsWith('_q') && v <= 3 && v > 0) sfx.tickLow(); R.lastSec = v; }
  }

  return () => { R.alive = false; clearInterval(iv); cancelAnimationFrame(raf); document.body.classList.remove('dacia'); };
}
