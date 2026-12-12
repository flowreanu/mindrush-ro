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

function tone(freq, start, dur, { type='sine', vol=.18, slide=0, attack=.005 } = {}){
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
export const sfx = {
  click(){ tone(660, 0, .06, { type:'triangle', vol:.12 }); },
  tick(){ tone(1200, 0, .05, { type:'square', vol:.05 }); },
  tickLow(){ tone(880, 0, .08, { type:'square', vol:.08 }); },
  beep(){ tone(523, 0, .18, { type:'triangle', vol:.2 }); },
  go(){ tone(784, 0, .12, { type:'triangle', vol:.2 }); tone(1047, .1, .3, { type:'triangle', vol:.22 }); },
  correct(){ [523,659,784,1047].forEach((f,i) => tone(f, i*.07, .25, { type:'triangle', vol:.17 })); tone(2093, .3, .35, { vol:.06 }); },
  wrong(){ tone(220, 0, .35, { type:'sawtooth', vol:.12, slide:-110 }); tone(185, .08, .35, { type:'square', vol:.06, slide:-90 }); },
  lock(){ tone(440, 0, .08, { type:'triangle', vol:.14 }); tone(660, .05, .1, { type:'triangle', vol:.12 }); },
  join(){ tone(880, 0, .09, { vol:.12 }); tone(1320, .06, .14, { vol:.1 }); },
  fifty(){ tone(300, 0, .2, { type:'sawtooth', vol:.07, slide:600 }); },
  win(){ [523,659,784,1047,784,1047,1319].forEach((f,i) => tone(f, i*.11, i===6 ? .7 : .2, { type:'triangle', vol:.18 })); },
  end(){ [659,587,523].forEach((f,i) => tone(f, i*.15, .3, { type:'triangle', vol:.14 })); }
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
