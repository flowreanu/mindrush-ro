import { MAP } from '/daciada-map.js?v=1';

export const FN = 'https://cbtlgfaksrgshwlarcaq.supabase.co/functions/v1/daciada';
const KEY = 'sb_publishable_9z7bGOz4dGyhFS3PZqErqw_xDOs3x5T';
export const MODES = {
  blitz: { name: 'Asaltul Dacic', short: 'Cetăți fixe · întrebări rapide pentru ținuturi, apoi atac' },
  conquest: { name: 'Regatul lui Burebista', short: 'Îți alegi cetatea · împărțiți harta pe rând, apoi război' },
};
const COL = [
  { c:'#D2463A', d:'#A8291F', clan:'Clanul Lupilor',    blz:'blazon-lup' },
  { c:'#3B78D0', d:'#1F4F9A', clan:'Clanul Vulturilor', blz:'blazon-vultur' },
  { c:'#46A156', d:'#2B7337', clan:'Clanul Urșilor',    blz:'blazon-urs' },
];
const IMG = n => `/img/daciada/${n}.webp`;
const LET = ['A','B','C','D'];
const sec2 = ms => (Math.max(0, ms)/1000).toFixed(2).replace('.', ',') + ' s';
const CELL = Object.fromEntries(MAP.cells.map(c => [String(c.id), c]));
const ADJ = Object.fromEntries(MAP.cells.map(c => [String(c.id), c.nb.map(String)]));
const RIDS = Object.keys(CELL);
const QPH = ['expand-q','battle-q','conq-q','tie-q','duel-q'];
const RPH = ['expand-result','battle-result','conq-result','tie-result'];

export async function dacCall(sb, body){
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(FN, { method:'POST', headers:{ 'Content-Type':'application/json', apikey: KEY, Authorization: 'Bearer ' + (session?.access_token || KEY) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({ error: 'Eroare de rețea' }));
  if (j.error) throw new Error(j.error);
  return j;
}

/* rules mirrored from the engine, only to highlight what you may click */
const ownedBy = (s, i) => RIDS.filter(r => s.owner[r] === i);
const free = s => RIDS.filter(r => s.owner[r] === null);
const adjMine = (s, i, r) => ownedBy(s, i).some(m => ADJ[m].includes(r));
function validFor(s, i){
  if (['expand-pick','tie-pick','start-pick'].includes(s.phase)) {
    const f = free(s); if (s.phase !== 'expand-pick') return f;
    const a = f.filter(r => adjMine(s, i, r)); return a.length ? a : f;
  }
  if (s.phase === 'battle-select') {
    const enemy = RIDS.filter(r => s.owner[r] !== null && s.owner[r] !== i);
    const a = enemy.filter(r => adjMine(s, i, r)); return a.length ? a : enemy.filter(r => !s.castle[r]);
  }
  if (s.phase === 'conq-target') {
    const taken = Object.values(s.conq?.targets || {}).filter(Boolean);
    const f = free(s).filter(r => !taken.includes(r));
    if (!ownedBy(s, i).length) return f;
    const a = f.filter(r => adjMine(s, i, r)); return a.length ? a : f;
  }
  return [];
}
function actor(s){
  if (s.phase === 'expand-pick' || s.phase === 'tie-pick') return s.picks?.[0];
  if (s.phase === 'start-pick' || s.phase === 'conq-target') return s.conq?.order?.[s.conq.turn];
  if (s.phase === 'battle-select') return s.battle?.attacker;
  return null;
}
function answerers(s){
  if (s.phase === 'expand-q' || s.phase === 'tie-q') return s.players.map((_, i) => i);
  if (s.phase === 'battle-q' || s.phase === 'duel-q') return [s.battle.attacker, s.battle.defender];
  if (s.phase === 'conq-q') return s.players.map((_, i) => i).filter(i => s.conq.targets[i]);
  return [];
}

export function mountDaciada(ctx, gameId){
  const { sb, TOKEN, rooms, $, app, esc, fmt, AV, toast, navigate, sfx, confetti, burst, profile, store, enterDac } = ctx;
  if (!rooms[gameId]) { toast('Nu ești în camera asta.'); navigate('/'); return () => {}; }
  document.body.classList.add('dacia');
  app.innerHTML = `<div class="dac">
    <div class="dac-top"><img class="dac-logo" src="${IMG('logo2')}" alt="Daciada"><div class="dac-banner"><img src="${IMG('clepsidra')}" alt=""><span id="dbt">Se încarcă…</span><b id="dsec"></b></div><div class="dac-round" id="dround"></div></div>
    <div class="dac-stage" id="dstage"></div>
    <div class="dac-plates" id="dplates"></div>
    <div class="dac-log" id="dlog"></div>
    <div class="dac-modal hidden" id="dmodal"></div>
    <div class="dac-flash hidden" id="dflash"></div>
  </div>`;
  const R = { st:null, me:-1, off:0, best:1e9, alive:true, busy:false, built:false, mkey:'', bseq:0, lastSec:null, evs:new Set(), akey:'' };
  const now = () => Date.now() + R.off;
  const name = i => esc(R.st.players[i]?.name || '?');
  const colOf = i => COL[R.st.players[i]?.color ?? i] || COL[0];

  async function call(action, extra = {}){
    const t0 = Date.now();
    try {
      const d = await dacCall(sb, { action, game: gameId, token: TOKEN, ...extra });
      const rtt = Date.now() - t0;
      if (rtt < R.best * 1.5) { const o = d.now - (t0 + rtt/2); R.off = R.best === 1e9 ? o : (rtt < R.best ? o : R.off*.8 + o*.2); R.best = Math.min(R.best, rtt); }
      if (!R.alive) return;
      R.st = { ...d.state, code: d.code, kind: d.kind, start_at: d.start_at }; R.me = d.me;
      render();
      return d;
    } catch (e) {
      toast(e.message);
      if (String(e.message).includes('Sesiune')) { R.alive = false; navigate('/'); }
    }
  }
  async function poll(){ if (R.busy || !R.alive) return; R.busy = true; await call('poll'); R.busy = false; }
  const iv = setInterval(poll, 1000);
  let raf; const loop = () => { tick(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
  poll();

  /* ---------- map ---------- */
  function build(){
    const pats = COL.map((s,i) => [
      `<pattern id="dp0" width="34" height="20" patternUnits="userSpaceOnUse"><rect width="34" height="20" fill="${s.c}"/><path d="M0,14 L8.5,6 L17,14 L25.5,6 L34,14" fill="none" stroke="${s.d}" stroke-width="3" opacity=".55"/></pattern>`,
      `<pattern id="dp1" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="${s.c}"/><path d="M13,3 L23,13 L13,23 L3,13 Z" fill="none" stroke="${s.d}" stroke-width="2.6" opacity=".55"/><circle cx="13" cy="13" r="2.4" fill="${s.d}" opacity=".5"/></pattern>`,
      `<pattern id="dp2" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="${s.c}"/><path d="M8,8 L16,16 M16,8 L8,16" stroke="${s.d}" stroke-width="2.8" stroke-linecap="round" opacity=".55"/></pattern>`][i]).join('');
    const terr = MAP.cells.map(c => `<path class="terr" data-id="${c.id}" d="${c.d}"/>`).join('');
    const borders = MAP.cells.map(c => `<path d="${c.d}" fill="none" stroke="#4A2E14" stroke-width="4.5" stroke-linejoin="round" pointer-events="none"/>`).join('');
    const labels = MAP.cells.map(c => `<g class="lbl" data-l="${c.id}" pointer-events="none"><text x="${c.cx}" y="${c.cy}" class="tname">${c.n}</text><g transform="translate(${c.cx},${c.cy+18})"><rect x="-19" y="-10" width="38" height="20" rx="10" fill="#F4E9C8" stroke="#4A2E14" stroke-width="2"/><text y="4.5" class="tval"></text></g></g>`).join('');
    $('#dstage').innerHTML = `<svg class="dac-map" viewBox="-20 -20 ${MAP.W+40} ${MAP.H+40}"><defs>${pats}
      <linearGradient id="dgold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7A0"/><stop offset=".5" stop-color="#E0A93A"/><stop offset="1" stop-color="#9A6316"/></linearGradient>
      <clipPath id="dcc"><circle r="34"/></clipPath>
      <filter id="dds" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-opacity=".45"/></filter>
      <filter id="dsh" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".6"/></filter></defs>
      <path d="${MAP.outline}" fill="#E9DFBC" stroke="#4A2E14" stroke-width="12" stroke-linejoin="round" filter="url(#dsh)"/>
      <g>${terr}</g>${borders}<path d="${MAP.outline}" fill="none" stroke="#4A2E14" stroke-width="7" stroke-linejoin="round" pointer-events="none"/>
      <g id="dhl" pointer-events="none"></g>${labels}<g id="dmarks" pointer-events="none"></g><g id="darrow" pointer-events="none"></g><g id="dcaps" pointer-events="none"></g></svg>`;
    $('#dstage').querySelectorAll('.terr').forEach(el => el.addEventListener('click', () => clickTerr(el.dataset.id)));
    R.built = true;
  }

  function paintMap(){
    const s = R.st; if (!R.built) build();
    const mine = actor(s) === R.me && s.status === 'playing';
    const valid = new Set(mine ? validFor(s, R.me) : []);
    $('#dstage').querySelectorAll('.terr').forEach(el => {
      const id = el.dataset.id, o = s.owner[id];
      el.setAttribute('fill', o !== null && o !== undefined ? `url(#dp${s.players[o]?.color ?? o})` : '#E9DFBC');
      el.classList.toggle('valid', valid.has(id));
      el.classList.toggle('dim', mine && !valid.has(id));
    });
    $('#dstage').querySelectorAll('.lbl').forEach(g => {
      const id = g.dataset.l;
      g.style.display = s.castle?.[id] ? 'none' : '';
      g.querySelector('.tval').textContent = s.value?.[id] ?? 200;
    });
    $('#dcaps').innerHTML = Object.entries(s.castle || {}).map(([rid, hp]) => {
      const c = CELL[rid], o = s.owner[rid];
      return `<g transform="translate(${c.cx},${c.cy})"><circle r="44" fill="url(#dgold)" stroke="#6B4310" stroke-width="3" filter="url(#dds)"/><circle r="35" fill="#3A2510"/><image href="${IMG('cetate-' + Math.max(1, Math.min(3, hp)))}" x="-34" y="-36" width="68" height="68" clip-path="url(#dcc)"/>
        <g transform="translate(0,30)">${[0,1,2].map(k => `<circle cx="${(k-1)*13}" cy="0" r="5" fill="${k < hp ? '#FFD36B' : '#3A2510'}" stroke="#2A1606" stroke-width="2"/>`).join('')}</g>
        <text y="-56" class="pname">${o !== null && o !== undefined ? name(o) : ''}</text><text y="64" class="tname">${c.n}</text></g>`;
    }).join('');
    let marks = '';
    if (s.conq && ['conq-target','ready','conq-q','conq-result'].includes(s.phase)) {
      Object.entries(s.conq.targets || {}).forEach(([i, rid]) => { if (!rid) return; const c = CELL[rid];
        marks += `<image href="${IMG(colOf(+i).blz)}" x="${c.cx-20}" y="${c.cy-58}" width="40" height="44"/>`; });
    }
    $('#dmarks').innerHTML = marks;
    let hl = '', ar = '';
    const b = s.battle;
    if (b?.target != null && ['ready','battle-q','battle-result'].includes(s.phase)) {
      const T = CELL[b.target];
      hl = `<path d="${T.d}" fill="#fff" opacity=".2"/><path d="${T.d}" fill="none" stroke="#FFF4C8" stroke-width="7" stroke-linejoin="round" class="pulse"/>`;
      const from = T.nb.map(String).map(i => CELL[i]).find(c => s.owner[c.id] === b.attacker);
      if (from) {
        const ax = from.cx, ay = from.cy - 30, bx = T.cx, by = T.cy - 36, mx = (ax+bx)/2, my = (ay+by)/2 - 60, p = `M${ax},${ay} Q${mx},${my} ${bx},${by}`;
        ar = `<path d="${p}" fill="none" stroke="#3A1008" stroke-width="22" stroke-linecap="round"/><path d="${p}" fill="none" stroke="${colOf(b.attacker).c}" stroke-width="14" stroke-linecap="round"/><path d="${p}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 14" opacity=".8" class="march"/><image href="${IMG('sabii')}" x="${bx-40}" y="${by-36}" width="80" height="76"/>`;
      }
    }
    $('#dhl').innerHTML = hl; $('#darrow').innerHTML = ar;
    (s.events || []).forEach(ev => { if (R.evs.has(ev.id)) return; const fresh = R.evs.size > 0 || s.status === 'playing'; R.evs.add(ev.id);
      if (!fresh) return;
      const el = document.querySelector(`.terr[data-id="${ev.rid}"]`);
      burst(el, ev.type === 'capture' ? colOf(ev.by).c : ev.type === 'defend' ? '#9BF5C2' : '#FFD36B');
    });
  }

  /* ---------- plates, banner ---------- */
  function plates(){
    const s = R.st, act = actor(s);
    $('#dplates').innerHTML = s.players.map((p, i) => {
      const capRid = s.capital?.[i], hp = capRid ? (s.castle?.[capRid] || 0) : 0, lands = ownedBy(s, i).length;
      const on = act === i || (['battle-q','battle-result'].includes(s.phase) && (s.battle?.attacker === i || s.battle?.defender === i));
      const tw = [0,1,2].map(k => `<img src="${IMG(k < hp ? 'cetate-3' : 'turn-distrus')}" class="${k < hp ? '' : 'dead'}">`).join('');
      const out = s.status === 'playing' && s.battle && !lands;
      return `<div class="dplate ${on ? 'act' : ''} ${out ? 'out' : ''}" style="--c:${colOf(i).c}">
        <div class="dpav"><img class="blz" src="${IMG(colOf(i).blz)}"><img class="av" src="${AV(p.avatar)}"></div>
        <div class="dpi"><div class="dpn">${esc(p.name)}${i === R.me ? '<span class="you">TU</span>' : ''}${p.bot ? '<span class="tag">BOT</span>' : ''}</div>
        <div class="dpc">${colOf(i).clan}</div><div class="dps"><b>${fmt(s.scores?.[i] || 0)}</b> puncte · ${lands} ${lands === 1 ? 'ținut' : 'ținuturi'}</div></div>
        <div class="dtw">${tw}</div></div>`;
    }).join('');
    $('#dlog').innerHTML = (s.log || []).slice(0, 3).map((m, i) => `<div class="${i === 0 ? 'new' : ''}">${esc(m)}</div>`).join('');
    let rd = '';
    if (s.status === 'playing') {
      if (s.battle) { const per = s.players.length, total = Math.ceil((s.battle.order?.length || 0) / per);
        rd = `Bătălia · runda ${Math.min(total, Math.floor((s.battle.turn || 0) / per) + 1)}/${total}`; }
      else if (s.phase.startsWith('tie')) rd = 'Departajare';
      else if (s.conq) rd = s.conq.round ? `Împărțirea · runda ${s.conq.round}` : 'Alegerea cetăților';
      else rd = 'Expansiune';
    }
    $('#dround').textContent = (MODES[s.mode]?.name || '') + (rd ? ' · ' + rd : '');
  }
  function bannerText(){
    const s = R.st, a = actor(s), me = a === R.me;
    switch (s.phase) {
      case 'ready': return 'Pregătește-te…';
      case 'expand-q': return 'Scrie numărul! Cel mai aproape alege 2 ținuturi, al doilea 1';
      case 'duel-q': return `Departajare · ${name(s.battle.attacker)} contra ${name(s.battle.defender)} — cel mai apropiat număr`;
      case 'expand-result': case 'tie-result': case 'conq-result': return 'Rezultat';
      case 'expand-pick': return me ? 'Alege un ținut liber!' : `${name(a)} alege un ținut`;
      case 'start-pick': return me ? 'Alege-ți cetatea (oriunde pe hartă)!' : `${name(a)} își alege cetatea`;
      case 'conq-target': return me ? 'Alege ținutul pe care vrei să-l ocupi!' : `${name(a)} alege un ținut`;
      case 'conq-q': return 'Răspunde corect ca să primești ținutul ales!';
      case 'tie-banner': case 'tie-q': return 'Departajare: cel mai apropiat număr ia un ținut';
      case 'tie-pick': return me ? 'Ai câștigat departajarea — alege un ținut!' : `${name(a)} alege un ținut`;
      case 'battle-select': return me ? 'Alege un ținut de atacat!' : `${name(a)} alege pe cine atacă`;
      case 'battle-q': return `Duel · ${name(s.battle.attacker)} contra ${name(s.battle.defender)}`;
      case 'battle-result': return 'Rezultatul duelului';
      case 'finished': return 'Bătălia pentru Dacia s-a încheiat';
    }
    return s.status === 'lobby' ? 'Așteptăm jucătorii…' : '';
  }

  /* ---------- modal ---------- */
  function modal(){
    const s = R.st, M = $('#dmodal');
    const wasHidden = M.classList.contains('hidden');
    if (s.status === 'lobby') { M.classList.remove('hidden'); M.classList.toggle('opening', wasHidden); return lobby(M); }
    const show = s.phase === 'ready' || QPH.includes(s.phase) || RPH.includes(s.phase) || s.status === 'finished';
    M.classList.toggle('hidden', !show);
    if (show && wasHidden) M.classList.add('opening'); else if (!wasHidden) M.classList.remove('opening');
    if (!show) { M.innerHTML = ''; R.mkey = ''; return; }
    const key = s.status + s.phase + (s.timer?.seq || 0);
    if (R.mkey === key) {
      if (QPH.includes(s.phase)) M.querySelectorAll('[data-seat]').forEach(el => el.classList.toggle('done', !!s.answers?.[el.dataset.seat]));
      return;
    }
    R.mkey = key;
    if (s.status === 'finished') return finish(M);
    const isBattle = s.battle?.target != null && s.battle?.defender != null && (s.phase.startsWith('battle') || s.phase === 'duel-q' || s.phase === 'ready');
    const head = isBattle
      ? `<div class="dduelh"><div class="f" style="--c:${colOf(s.battle.attacker).c}"><img src="${AV(s.players[s.battle.attacker].avatar)}"><div><b>${name(s.battle.attacker)}</b><span>ATACĂ</span></div></div>
           <div class="dmid"><img src="${IMG('sabii')}"><div>${s.castle?.[s.battle.target] ? 'ASALT ASUPRA CETĂȚII' : 'DUEL PENTRU'}<br><b>${CELL[s.battle.target].n}</b></div></div>
           <div class="f r" style="--c:${colOf(s.battle.defender).c}"><div><b>${name(s.battle.defender)}</b><span>APĂRĂ</span></div><img src="${AV(s.players[s.battle.defender].avatar)}"></div></div>`
      : `<div class="dexph">${s.conq && !s.battle && !s.phase.startsWith('tie') && s.phase !== 'ready' || (s.phase === 'ready' && s.conq && Object.values(s.conq.targets || {}).some(Boolean)) ? 'ÎMPĂRȚIREA DACIEI · răspunde corect ca să primești ținutul ales' : s.phase.startsWith('tie') || (s.phase === 'ready' && s.conq && !s.battle) ? 'DEPARTAJARE · cel mai apropiat număr ia un ținut' : 'EXPANSIUNE · scrie numărul · 🥇 cel mai aproape alege 2 ținuturi · 🥈 al doilea 1'}</div>`;
    if (s.phase === 'ready') {
      const nx = s.battle && s.phase === 'ready' && s.battle.next === 'duel';
      M.innerHTML = `<div class="dbox">${head}<div class="dready"><div class="dcd"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="bg"/><circle cx="50" cy="50" r="44" class="fg" id="dring"/></svg><span id="dcount">3</span></div><p>${nx ? 'Urmează întrebarea cu număr…' : 'Urmează întrebarea…'}</p></div></div>`;
      R.cd = 4;
      return;
    }
    const q = s.q || {}, res = RPH.includes(s.phase) ? s.result : null, num = q.kind === 'num';
    const myAns = s.answers?.[R.me];
    const can = QPH.includes(s.phase) && answerers(s).includes(R.me) && !myAns;
    let body;
    if (num) {
      if (res) body = `<div class="dnumans">Răspuns corect: <b>${esc(String(q.answer))}</b></div>`;
      else body = `<div class="dnum"><input class="field" id="dnin" type="text" inputmode="numeric" maxlength="10" placeholder="${myAns ? esc(String(myAns.v)) : 'Scrie un număr'}" ${can ? '' : 'disabled'} autocomplete="off"><button class="btn gold" id="dnok" ${can ? '' : 'disabled'}>${myAns ? 'Trimis ✓' : 'Trimite'}</button></div>`;
    } else {
      body = `<div class="dopts">${(q.options || []).map((o, i) => {
        let c = '';
        if (res) { if (i === res.correctAnswer) c = 'right'; else if (res.answers?.[R.me]?.c === i) c = 'wrong'; }
        else if (myAns?.c === i) c = 'sel';
        const who = res ? Object.entries(res.answers || {}).filter(([, a]) => a.c === i).map(([k]) => `<i style="background:${colOf(+k).c}" title="${name(+k)}"></i>`).join('') : '';
        return `<button class="dopt ${c}" data-i="${i}" ${can ? '' : 'disabled'}><span class="l">${LET[i]}</span><span class="t">${esc(o)}</span><span class="who">${who}</span></button>`;
      }).join('')}</div>`;
    }
    let foot = '';
    if (!res) {
      foot = `<div class="dfoot">${answerers(s).map(i => `<span data-seat="${i}" class="${s.answers?.[i] ? 'done' : ''}" style="--c:${colOf(i).c}">${name(i)}</span>`).join('')}</div>`;
      if (!answerers(s).includes(R.me)) foot += `<p class="dspec">${s.phase === 'battle-q' || s.phase === 'duel-q' ? 'Privești duelul — nu ești implicat în această luptă.' : 'Nu ai ales un ținut în runda asta — privești.'}</p>`;
    } else {
      let rows;
      if (num) {
        const ent = Object.entries(res.answers || {}).filter(([, a]) => Number.isFinite(a.v));
        const rk = res.ranking || [];
        rows = ent.sort(([x], [y]) => rk.indexOf(+x) - rk.indexOf(+y)).map(([k, a], n) => {
          const d = Math.abs(a.v - q.answer);
          return `<div class="drow ${n === 0 ? 'ok' : ''}" style="--c:${colOf(+k).c}"><b>${n === 0 ? '🥇 ' : n === 1 ? '🥈 ' : ''}${name(+k)}</b><span>${esc(String(a.v))} · ${d === 0 ? 'exact!' : '±' + d} · ${sec2(a.t)}</span></div>`;
        }).join('');
      } else {
        rows = Object.entries(res.answers || {}).map(([k, a]) => ({ k: +k, ok: a.c === res.correctAnswer }))
          .sort((x, y) => y.ok - x.ok)
          .map(a => `<div class="drow ${a.ok ? 'ok' : 'no'}" style="--c:${colOf(a.k).c}"><b>${name(a.k)}</b><span>${a.ok ? '✓ corect' : '✗ greșit'}</span></div>`).join('');
      }
      const lines = res.lines ? res.lines.map(l => `<div>${esc(l)}</div>`).join('') : esc(res.text || '');
      foot = `<div class="drows">${rows || '<span class="mute">Nimeni n-a răspuns.</span>'}</div><div class="dverdict">${lines}</div>`;
      const me = res.answers?.[R.me];
      if (me) (num ? (res.ranking?.[0] === R.me ? sfx.correct : sfx.wrong) : (me.c === res.correctAnswer ? sfx.correct : sfx.wrong))();
      if ((res.outcome === 'captured' || res.outcome === 'hit') && s.battle?.attacker === R.me) confetti(70);
    }
    M.innerHTML = `<div class="dbox">${head}<div class="dq">${num ? '<span class="dnumtag">🔢 Întrebare cu număr</span>' : ''}${esc(q.text || '')}</div>${body}${foot}<div class="dbar"><i id="dqbar"></i></div></div>`;
    if (can && !num) M.querySelectorAll('.dopt').forEach(b => b.onclick = () => answer(+b.dataset.i, b));
    if (can && num) {
      const inp = $('#dnin'), go = () => { const v = inp.value.replace(/[^0-9-]/g, ''); if (!v || v === '-') return inp.focus(); sendNum(+v); };
      inp.oninput = () => { inp.value = inp.value.replace(/[^0-9-]/g, ''); };
      inp.onkeydown = e => { if (e.key === 'Enter') go(); };
      $('#dnok').onclick = go; setTimeout(() => inp.focus(), 50);
    }
  }

  function lobby(M){
    const s = R.st, link = location.origin + '/dj/' + s.code, host = R.me === 0;
    const key = 'L' + s.players.map(p => p.name).join() + s.mode;
    if (R.mkey === key) return; R.mkey = key;
    const slots = [0,1,2].map(i => { const p = s.players[i];
      return `<div class="dslot" style="--c:${COL[i].c}"><img class="blz" src="${IMG(COL[i].blz)}">${p ? `<img class="av" src="${AV(p.avatar)}"><b>${esc(p.name)}</b>` : `<span class="empty">?</span><b class="mute">liber</b>`}<small>${COL[i].clan}</small></div>`; }).join('');
    const modeSel = s.kind === 'private' && host
      ? `<div class="dmodes">${Object.entries(MODES).map(([k, m]) => `<button class="dmode ${s.mode === k ? 'on' : ''}" data-m="${k}"><b>${m.name}</b><span>${m.short}</span></button>`).join('')}</div>`
      : `<div class="dmodes"><div class="dmode on"><b>${MODES[s.mode].name}</b><span>${MODES[s.mode].short}</span></div></div>`;
    M.innerHTML = `<div class="dbox center">
      <img src="${IMG('logo2')}" style="width:240px">
      ${s.kind === 'public'
        ? `<h2>Căutăm adversari… <span id="dlc"></span></h2><p>Dacă nu se strâng 3 jucători, completăm cu boți.</p>`
        : `<p class="mute" style="margin:0">Codul camerei</p><div class="code">${esc(s.code)}</div>
           <div class="invite"><input class="field" readonly value="${esc(link)}"><button class="btn sm primary" id="dcopy">Copiază</button></div>`}
      ${modeSel}
      <div class="dslots">${slots}</div>
      ${s.kind === 'private' ? (host ? `<button class="btn gold big" id="dgo">PORNEȘTE BĂTĂLIA</button><p class="mute" style="margin:0;font-size:13px">Locurile libere vor fi ocupate de boți.</p>` : '<p class="mute">Așteptăm ca gazda să pornească meciul…</p>') : ''}
    </div>`;
    $('#dcopy') && ($('#dcopy').onclick = () => navigator.clipboard.writeText(link).then(() => toast('Link copiat!')));
    M.querySelectorAll('button.dmode').forEach(b => b.onclick = () => call('mode', { mode: b.dataset.m }));
    $('#dgo') && ($('#dgo').onclick = async () => { $('#dgo').disabled = true; await call('start'); });
  }

  function finish(M){
    const s = R.st, order = s.players.map((_, i) => i).sort((a, b) => s.scores[b] - s.scores[a]);
    const pos = order.indexOf(R.me) + 1;
    const pod = (i, k) => i === undefined ? '' : `<div class="pod p${k}"><img src="${AV(s.players[i].avatar)}" alt=""><span class="nm">${name(i)}</span><span class="sc">${fmt(s.scores[i])}</span><div class="bar" style="background:linear-gradient(180deg,${colOf(i).c},${colOf(i).d})">${k}</div></div>`;
    const reg = s.players[R.me]?.reg;
    M.innerHTML = `<div class="dbox center">
      <img src="${IMG('laur')}" style="width:90px">
      <h2>${pos === 1 ? 'Ai cucerit Dacia! 🏆' : `Locul ${pos} din ${s.players.length}`}</h2>
      <div class="podium">${pod(order[1],2)}${pod(order[0],1)}${pod(order[2],3)}</div>
      <p>${reg ? `+${fmt([1500, 800, 400][pos-1] || 400)} puncte adăugate în contul tău ✅` : 'Ca invitat, punctele nu se salvează. <a href="/profil" data-link style="color:var(--gold2);font-weight:700">Fă-ți cont</a>.'}</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center"><button class="btn gold" id="dagain">Încă o bătălie</button><a class="btn" href="/" data-link>Acasă</a></div></div>`;
    if (pos === 1) { sfx.win(); confetti(200); } else sfx.end();
    $('#dagain').onclick = () => enterDac('quick', { mode: s.mode, nick: profile()?.nickname ? null : (store.get('mr_nick','') || s.players[R.me]?.name) });
  }

  function flash(){
    const s = R.st, b = s.banner;
    if (!b || b.seq === R.bseq) return;
    const first = R.bseq === 0; R.bseq = b.seq;
    if (first && s.status !== 'playing') return;
    const F = $('#dflash');
    F.innerHTML = `<div><h2>${esc(b.title)}</h2><p>${esc(b.sub || '')}</p></div>`;
    F.classList.remove('hidden'); sfx.go();
    clearTimeout(F._t); F._t = setTimeout(() => F.classList.add('hidden'), 2400);
  }

  /* ---------- actions ---------- */
  async function answer(i, btn){
    $('#dmodal').querySelectorAll('.dopt').forEach(b => b.disabled = true); btn.classList.add('sel'); sfx.lock();
    await call('move', { move: { type: 'answer', qid: R.st.q.id, c: i } });
  }
  async function sendNum(v){
    $('#dnin').disabled = true; $('#dnok').disabled = true; $('#dnok').textContent = 'Trimis ✓'; sfx.lock();
    await call('move', { move: { type: 'answer', qid: R.st.q.id, v } });
  }
  async function clickTerr(rid){
    const s = R.st; if (!s || actor(s) !== R.me || !validFor(s, R.me).includes(rid)) return;
    const type = s.phase === 'battle-select' ? 'attack' : s.phase === 'conq-target' ? 'target' : 'pick';
    sfx.lock();
    await call('move', { move: { type, region: rid } });
  }

  function render(){
    paintMap(); plates(); modal(); flash();
    $('#dbt').textContent = bannerText();
    const s = R.st, k = s.phase + (s.timer?.seq || 0);
    if (k !== R.akey) { R.akey = k; if (actor(s) === R.me && s.status === 'playing') sfx.go(); }
  }
  function tick(){
    const s = R.st; if (!s) return;
    let left = null, total = 1;
    if (s.status === 'lobby' && s.kind === 'public' && s.start_at) left = (s.start_at - now()) / 1000;
    else if (s.status === 'playing' && s.deadline) { left = (s.deadline - now()) / 1000; total = (s.timer?.ms || 1) / 1000; }
    const v = left == null ? '' : Math.max(0, Math.ceil(left));
    $('#dsec').textContent = v; $('#dlc') && ($('#dlc').textContent = v);
    const c = $('#dcount');
    if (c && left != null) {
      const n = Math.max(1, Math.min(3, Math.ceil(left - 0.15)));
      if (n < R.cd) { R.cd = n; c.textContent = n; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); sfx.beep(); }
      const ring = $('#dring'); if (ring) ring.style.strokeDashoffset = String(276.5 * (1 - Math.max(0, Math.min(1, left / total))));
    }
    const bar = $('#dqbar'); if (bar && left != null) bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / total))})`;
    if (v !== R.lastSec) { if (QPH.includes(s.phase) && v <= 3 && v > 0 && answerers(s).includes(R.me) && !s.answers?.[R.me]) sfx.tickLow(); R.lastSec = v; }
  }

  return () => { R.alive = false; clearInterval(iv); cancelAnimationFrame(raf); document.body.classList.remove('dacia'); };
}
