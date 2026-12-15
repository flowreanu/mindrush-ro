/* ---------- sound (synthesized, no files) ---------- */
let ctx = null;
let muted = (() => { try { return localStorage.getItem('mr_mute') === '1'; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(m){ muted = m; try{ localStorage.setItem('mr_mute', m ? '1' : '0'); }catch{} }
function ac(){
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
['pointerdown','keydown'].forEach(e => window.addEventListener(e, () => ac(), { once:false, passive:true }));

function tone(freq, start, dur, { type='sine', vol=.12, slide=0, attack=.01, cutoff=2400 } = {}){
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = .4;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
// soft "pluck": sine + quiet octave, quick decay — like a marimba
const pluck = (f, t = 0, v = .1, d = .35) => { tone(f, t, d, { vol:v, attack:.004 }); tone(f*2, t, d*.6, { vol:v*.25, attack:.004 }); };
// zgomot filtrat — explozie surdă, nu agresivă
function rumble(start = 0, dur = 1.1, vol = .32, cutoff = 420){
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + start, n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(80, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination); src.start(t);
}
export const sfx = {
  boom(){ rumble(0, 1.2, .34, 520); tone(70, 0, .7, { type:'sine', vol:.22, slide:-35, cutoff:300 }); },
  collapse(){ rumble(0, 1.8, .36, 600); rumble(.25, 1.4, .22, 300); tone(55, 0, 1.2, { type:'sine', vol:.22, slide:-20, cutoff:240 }); },
  whoosh(){ rumble(0, .45, .12, 1800); },
  click(){ tone(900, 0, .045, { vol:.04, attack:.002, cutoff:1800 }); },
  tick(){ pluck(1400, 0, .025, .06); },
  tickLow(){ pluck(880, 0, .05, .12); },
  beep(){ pluck(660, 0, .09, .4); },
  go(){ pluck(784, 0, .09, .3); pluck(1175, .09, .1, .5); },
  correct(){ [523,659,784,1047].forEach((f,i) => pluck(f, i*.07, .09, .45)); },
  wrong(){ tone(196, 0, .4, { type:'triangle', vol:.1, slide:-60, cutoff:900 }); tone(147, .1, .45, { type:'triangle', vol:.08, slide:-40, cutoff:700 }); },
  lock(){ pluck(587, 0, .07, .2); },
  join(){ pluck(988, 0, .05, .25); },
  fifty(){ tone(400, 0, .25, { vol:.06, slide:500, cutoff:1600 }); },
  win(){ [523,659,784,1047,784,1047,1319].forEach((f,i) => pluck(f, i*.12, .1, i===6 ? .9 : .4)); },
  end(){ [659,587,523].forEach((f,i) => pluck(f, i*.16, .08, .45)); }
};

/* ---------- ambient particles ---------- */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function startParticles(){
  const c = document.getElementById('fx'); if (!c || reduce) return;
  const g = c.getContext('2d'); let W, H, P = [];
  const size = () => { W = c.width = innerWidth; H = c.height = innerHeight; };
  size(); addEventListener('resize', size);
  const N = Math.min(70, Math.round(innerWidth / 22));
  for (let i = 0; i < N; i++) P.push({ x: Math.random()*W, y: Math.random()*H, r: Math.random()*2+.4, v: Math.random()*.35+.08, a: Math.random()*Math.PI*2, gold: Math.random() < .35 });
  (function loop(){
    g.clearRect(0,0,W,H);
    for (const p of P) {
      p.y -= p.v; p.a += .02; p.x += Math.sin(p.a) * .25;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random()*W; }
      const al = .35 + Math.sin(p.a*2) * .25;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7);
      g.fillStyle = p.gold ? `rgba(255,200,80,${al})` : `rgba(183,156,255,${al})`;
      g.shadowBlur = 8; g.shadowColor = p.gold ? '#FFC23D' : '#8B5CF6';
      g.fill();
    }
    requestAnimationFrame(loop);
  })();
}

/* ---------- confetti / bursts ---------- */
let cf = null;
function confettiLayer(){
  if (cf) return cf;
  const c = document.getElementById('confetti'), g = c.getContext('2d');
  cf = { c, g, P: [], running: false };
  const size = () => { c.width = innerWidth; c.height = innerHeight; };
  size(); addEventListener('resize', size);
  return cf;
}
const COLORS = ['#FFC23D','#FFE29A','#8B5CF6','#B79CFF','#2EE27A','#FF7FB8','#5FB4FF'];
function run(){
  const L = confettiLayer(); if (L.running) return; L.running = true;
  (function loop(){
    const { g, c, P } = L; g.clearRect(0,0,c.width,c.height);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.vy += p.grav; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
      if (p.life <= 0 || p.y > c.height + 30) { P.splice(i,1); continue; }
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = Math.min(1, p.life / 30);
      g.fillStyle = p.col;
      if (p.spark) { g.beginPath(); g.arc(0,0,p.s/2,0,7); g.shadowBlur = 12; g.shadowColor = p.col; g.fill(); }
      else g.fillRect(-p.s/2, -p.s/4, p.s, p.s/2);
      g.restore();
    }
    if (P.length) requestAnimationFrame(loop); else { L.running = false; g.clearRect(0,0,c.width,c.height); }
  })();
}
export function confetti(n = 160){
  if (reduce) return; const L = confettiLayer();
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0;
    L.P.push({ x: left ? -10 : innerWidth + 10, y: innerHeight * (.5 + Math.random()*.3), vx: (left ? 1 : -1) * (6 + Math.random()*9), vy: -(10 + Math.random()*12),
      grav: .32, rot: Math.random()*6, vr: (Math.random()-.5)*.4, s: 8 + Math.random()*8, col: COLORS[i % COLORS.length], life: 220 });
  }
  run();
}
export function burst(el, color){
  if (reduce || !el) return; const L = confettiLayer(); const r = el.getBoundingClientRect();
  const cx = r.left + r.width/2, cy = r.top + r.height/2;
  for (let i = 0; i < 46; i++) {
    const a = Math.random()*Math.PI*2, v = 3 + Math.random()*8;
    L.P.push({ x: cx + (Math.random()-.5)*r.width*.6, y: cy, vx: Math.cos(a)*v, vy: Math.sin(a)*v - 3, grav: .22, rot: 0, vr: .2,
      s: 4 + Math.random()*6, col: color || COLORS[i % 3], life: 60 + Math.random()*30, spark: i % 2 === 0 });
  }
  run();
}
export function floater(el, text){
  if (!el) return; const r = el.getBoundingClientRect();
  const d = document.createElement('div'); d.className = 'floater'; d.textContent = text;
  d.style.left = (r.left + r.width/2) + 'px'; d.style.top = (r.top) + 'px';
  document.body.appendChild(d); setTimeout(() => d.remove(), 1300);
}
export function countUp(el, to, ms = 700){
  if (!el) return; const from = +(el.dataset.v || 0); el.dataset.v = to;
  if (from === to || reduce) { el.textContent = Number(to).toLocaleString('ro-RO'); return; }
  const t0 = performance.now();
  (function step(t){ const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1-k, 3);
    el.textContent = Math.round(from + (to - from) * e).toLocaleString('ro-RO'); if (k < 1) requestAnimationFrame(step); })(t0);
}
