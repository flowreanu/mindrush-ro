// Strat „cinematic”: obiecte 3D (scut, monedă, trofeu, blazoane), scene peste ecran,
// cifre 3D, apariția întrebării cuvânt cu cuvânt și reacții la corect / greșit.
import { sfx } from '/fx.js?v=9';

const IMG = n => `/img/cine/${n}.webp`;
const mobile = () => window.matchMedia?.('(max-width: 760px), (pointer: coarse)').matches;
const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

function root(){
  let r = document.getElementById('cine');
  if (!r) { r = document.createElement('div'); r.id = 'cine'; document.body.appendChild(r); }
  return r;
}

// obiect 3D cu grosime reală: straturi suprapuse în adâncime + față + spate + luciu mascat pe formă
export function obj3d(src, { size = 300, depth = 16, step = 1.1, cls = '' } = {}){
  // pe telefon: mai puține straturi, aceeași grosime vizuală
  if (mobile()) { step = step * depth / 6; depth = 6; }
  let edge = '';
  for (let i = 1; i <= depth; i++) edge += `<img class="o3-e" src="${src}" alt="" style="transform:translateZ(${(-i * step).toFixed(1)}px)">`;
  return `<div class="o3 ${cls}" style="--s:${size}px"><div class="o3-r">
    ${edge}
    <img class="o3-b" src="${src}" alt="" style="transform:translateZ(${(-(depth + 1) * step).toFixed(1)}px) rotateY(180deg)">
    <img class="o3-f" src="${src}" alt="">
    <i class="o3-sh" style="-webkit-mask-image:url(${src});mask-image:url(${src})"></i>
  </div></div>`;
}

// particule pe canvas: scântei, praf de aur, jar
function particles(cv, kind, ms){
  const ctx = cv.getContext('2d'), dpr = Math.min(mobile() ? 1.25 : 1.75, window.devicePixelRatio || 1), lim = mobile() ? 55 : 120, burstN = mobile() ? 40 : 80;
  const W = cv.width = cv.clientWidth * dpr, H = cv.height = cv.clientHeight * dpr;
  const P = [], cx = W / 2, cy = H * .46;
  const pal = { sparks: ['#FFF3C4','#FFC23D','#FF8A3D'], gold: ['#FFF6D0','#FFD36B','#E0A12A'], blue: ['#E6F6FF','#7FD4FF','#3A8BFF'], red: ['#FFE0D0','#FF7A4D','#FF3D2A'], green: ['#E8FFE8','#7DFFA0','#2EE27A'] }[kind] || ['#fff'];
  // un sprite cu strălucire, desenat o singură dată (shadowBlur pe fiecare particulă e foarte scump pe telefon)
  const spr = {}; pal.forEach(c => { const o = document.createElement('canvas'); o.width = o.height = 32; const g = o.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(.25, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); spr[c] = o; });
  const add = (burst) => {
    const a = Math.random() * Math.PI * 2, sp = (burst ? 6 + Math.random() * 14 : .6 + Math.random() * 1.6) * dpr;
    P.push({ x: burst ? cx : Math.random() * W, y: burst ? cy : H + 10, vx: burst ? Math.cos(a) * sp : (Math.random() - .5) * .6 * dpr,
      vy: burst ? Math.sin(a) * sp - 3 * dpr : -sp, r: (burst ? 1.4 + Math.random() * 2.6 : .8 + Math.random() * 2.2) * dpr,
      life: 0, max: burst ? 40 + Math.random() * 40 : 120 + Math.random() * 120, c: pal[Math.floor(Math.random() * pal.length)], burst });
  };
  const start = performance.now(); let boomed = false;
  (function loop(t){
    const el = t - start; if (el > ms || !cv.isConnected) return;
    if (!boomed && el > (cv.dataset.boom || 0)) { boomed = true; for (let i = 0; i < burstN; i++) add(true); }
    if (P.length < lim && Math.random() < .6) add(false);
    ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.life++; p.x += p.vx; p.y += p.vy;
      if (p.burst) { p.vx *= .95; p.vy = p.vy * .95 + .25 * dpr; } else p.x += Math.sin((p.life + i) * .05) * .3 * dpr;
      const k = 1 - p.life / p.max; if (k <= 0) { P.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, k * 1.4); const sz = p.r * 4.5 * (p.burst ? k + .3 : 1);
      ctx.drawImage(spr[p.c], p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    requestAnimationFrame(loop);
  })(start);
}

// scenă peste ecran; se închide singură sau la click
function scene(cls, html, ms, { particlesKind, boomAt = 0, onClose } = {}){
  const r = root(), el = document.createElement('div');
  el.className = 'cs ' + cls;
  el.innerHTML = `<div class="cs-bg"></div><div class="cs-rays"></div>${particlesKind ? '<canvas class="cs-p"></canvas>' : ''}<div class="cs-in">${html}</div>`;
  r.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  if (particlesKind) { const cv = el.querySelector('.cs-p'); cv.dataset.boom = boomAt; particles(cv, particlesKind, ms); }
  let done = false;
  const close = () => { if (done) return; done = true; el.classList.add('off'); setTimeout(() => el.remove(), 450); onClose?.(); };
  const t = setTimeout(close, ms); el.addEventListener('click', () => { clearTimeout(t); close(); });
  return close;
}

// text 3D „metal” (extrudat)
export const x3d = (t, cls = '') => `<span class="x3 ${cls}" data-t="${esc(t)}">${esc(t)}</span>`;

/* ---------- scene ---------- */

// scutul 3D care se rotește și blochează atacul
export function shieldDefend({ name = '', sub = '' } = {}){
  sfx.whoosh(); setTimeout(() => sfx.boom(), 620);
  return scene('cs-shield', `
    <div class="cs-stage">${obj3d(IMG('shield'), { size: 300, depth: 18, cls: 'spin-in' })}<i class="cs-ring"></i><i class="cs-ring r2"></i><i class="cs-flash"></i></div>
    <div class="cs-title">${x3d('APĂRAT!', 'steel')}</div>
    <div class="cs-sub"><b>${esc(name)}</b> ${esc(sub)}</div>`, 2600, { particlesKind: 'blue', boomAt: 640 });
}

// blazonul cuceritorului se întoarce în 3D peste săbii
export function captureFx({ blazon = 'lup', name = '', place = '' } = {}){
  sfx.whoosh(); setTimeout(() => sfx.correct(), 560);
  return scene('cs-capture', `
    <div class="cs-stage"><img class="cs-swords" src="${IMG('swords')}" alt="">${obj3d(IMG('blz-' + blazon), { size: 230, depth: 12, cls: 'flip-in' })}<i class="cs-ring"></i><i class="cs-flash"></i></div>
    <div class="cs-title">${x3d('CUCERIT!', 'gold')}</div>
    <div class="cs-sub"><b>${esc(name)}</b> ia ${esc(place)}</div>`, 2300, { particlesKind: 'sparks', boomAt: 560 });
}

// victorie: moneda (Daciada) sau trofeul (MIND RUSH) se rotește continuu, raze de lumină, praf de aur
export function victory({ title = 'VICTORIE!', sub = '', coin = false } = {}){
  sfx.win();
  const obj = coin ? obj3d(IMG('coin'), { size: 250, depth: 14, cls: 'turn' }) : obj3d('/img/ui/trophy.webp', { size: 260, depth: 10, step: 1.4, cls: 'turn' });
  return scene('cs-victory', `
    <div class="cs-stage"><img class="cs-laurel" src="${IMG('laurel')}" alt="">${obj}<i class="cs-ring"></i><i class="cs-flash"></i></div>
    <div class="cs-title">${x3d(title, 'gold big')}</div>
    <div class="cs-sub">${esc(sub)}</div>
    <div class="cs-hint">apasă oriunde ca să continui</div>`, 5200, { particlesKind: 'gold', boomAt: 300 });
}

// VS pentru duel (în fereastra de pregătire)
export function vsPanel({ a, b, place, castle }){
  return `<div class="vs">
    <div class="vs-bg" style="background-image:url(${IMG('duel')})"></div>
    <div class="vs-side l" style="--c:${a.c}">${obj3d(IMG('blz-' + a.blz), { size: 150, depth: 10, cls: 'from-l' })}<b>${esc(a.name)}</b><small>ATACĂ</small></div>
    <div class="vs-mid">${x3d('VS', 'gold vsx')}<span class="vlab">${castle ? 'ASALT ASUPRA CETĂȚII' : 'DUEL PENTRU'}<br><b>${esc(place)}</b></span></div>
    <div class="vs-side r" style="--c:${b.c}">${obj3d(IMG('blz-' + b.blz), { size: 150, depth: 10, cls: 'from-r' })}<b>${esc(b.name)}</b><small>APĂRĂ</small></div>
    <div class="vs-count" id="dcount">3</div>
  </div>`;
}

/* ---------- mici efecte ---------- */

// cifra 3D cu undă de șoc (numărătoare)
export function countPop(el, n){
  if (!el) return;
  el.innerHTML = x3d(String(n), 'gold cnum');
  el.classList.remove('cpop'); void el.offsetWidth; el.classList.add('cpop');
  const w = document.createElement('i'); w.className = 'cwave'; el.appendChild(w); setTimeout(() => w.remove(), 900);
}

// întrebarea apare cuvânt cu cuvânt, din ceață
export function revealWords(el, skipFirst = false){
  if (!el || reduce()) return;
  const nodes = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
  let k = 0;
  nodes.forEach(n => {
    const frag = document.createDocumentFragment();
    n.textContent.split(/(\s+)/).forEach(w => {
      if (!w.trim()) { frag.appendChild(document.createTextNode(w)); return; }
      const s = document.createElement('span'); s.className = 'rw'; s.style.animationDelay = (k++ * 55) + 'ms'; s.textContent = w; frag.appendChild(s);
    });
    n.replaceWith(frag);
  });
}

// marginea ecranului pulsează verde / roșu
export function vignette(ok){
  const v = document.createElement('i'); v.className = 'vig ' + (ok ? 'ok' : 'no'); root().appendChild(v); setTimeout(() => v.remove(), 1100);
}

// reacția butonului de răspuns
export function answerFx(btn, ok){
  if (!btn) return;
  btn.classList.add(ok ? 'cine-ok' : 'cine-no');
  if (!ok) { const g = document.createElement('i'); g.className = 'glitch'; btn.appendChild(g); setTimeout(() => g.remove(), 700); }
  vignette(ok);
}
