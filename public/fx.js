/* ---------- sunet cinematic (sintetizat, fără fișiere) ----------
   Tot trece printr-un bus comun: reverb de sală + compresor, ca să sune „mare” și unitar. */
let ctx = null, bus = null, amb = null;
let muted = (() => { try { return localStorage.getItem('mr_mute') === '1'; } catch { return false; } })();
export const isMuted = () => muted;
export function setMuted(m){ muted = m; try{ localStorage.setItem('mr_mute', m ? '1' : '0'); }catch{} if (m) ambient(false); }
function impulse(a, sec = 2.8, decay = 2.4){
  const n = Math.floor(a.sampleRate * sec), b = a.createBuffer(2, n, a.sampleRate), pre = Math.floor(a.sampleRate * .018);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = pre; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - (i - pre) / (n - pre), decay); }
  return b;
}
function ac(){
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  if (!bus) {
    const a = ctx, comp = a.createDynamicsCompressor(), master = a.createGain(), dry = a.createGain(), rev = a.createConvolver(), wet = a.createGain(), tone = a.createBiquadFilter();
    comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.2; comp.attack.value = .004; comp.release.value = .28;
    master.gain.value = .85; rev.buffer = impulse(a); wet.gain.value = .34; tone.type = 'lowpass'; tone.frequency.value = 6500;
    dry.connect(comp); rev.connect(tone).connect(wet).connect(comp); comp.connect(master).connect(a.destination);
    bus = { dry, rev };
  }
  return ctx;
}
['pointerdown','keydown'].forEach(e => window.addEventListener(e, () => ac(), { passive:true }));
function route(node, send){ node.connect(bus.dry); if (send) { const g = ctx.createGain(); g.gain.value = send; node.connect(g).connect(bus.rev); } }
// o voce: oscilator + filtru + anvelopă
function voice(freq, start, dur, { type='sine', vol=.1, attack=.01, slide=0, cutoff=4000, cutTo=0, q=.5, detune=0, send=.3 } = {}){
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + start, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.Q.value = q;
  if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(f).connect(g); route(g, send); o.start(t); o.stop(t + dur + .05);
}
// zgomot filtrat (vânt, impact, moloz)
function noise(start, dur, { vol=.1, type='lowpass', f0=800, f1=0, q=.7, attack=.005, send=.3, shape=2 } = {}){
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + start, n = Math.floor(a.sampleRate * dur), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  if (shape === 'swell') g.gain.linearRampToValueAtTime(vol, t + dur * .85); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.connect(f).connect(g); route(g, send); src.start(t); src.stop(t + dur + .05);
}
const sub = (t, f = 62, to = 36, dur = .8, vol = .34) => voice(f, t, dur, { vol, attack:.004, slide: to - f, cutoff: 260, send:.1 });
// acord „de film”: câte 2 saw-uri ușor dezacordate pe notă, filtrul se deschide lent
function chord(notes, start, dur, { vol=.03, open=2600, from=500, attack=.25, send=.7 } = {}){
  notes.forEach(f => [-7, 7].forEach(dt => voice(f, start, dur, { type:'sawtooth', vol, attack, cutoff: from, cutTo: open, detune: dt, q:.8, send })));
}
const bell = (f, t, v = .05, d = 1.6) => { voice(f, t, d, { vol:v, attack:.003, send:.85 }); voice(f * 2.76, t, d * .5, { vol:v * .25, attack:.003, send:.85 }); };
const N = { A2:110, C3:130.8, D3:146.8, E3:164.8, F3:174.6, G3:196, A3:220, B3:246.9, C4:261.6, D4:293.7, E4:329.6, F4:349.2, G4:392, A4:440, B4:493.9, C5:523.3, D5:587.3, E5:659.3, G5:784, C6:1046.5, E6:1318.5, G6:1568 };

export const sfx = {
  click(){ voice(2400, 0, .035, { vol:.018, attack:.001, send:.1 }); },
  lock(){ bell(N.E6, 0, .035, .9); voice(N.E5, 0, .25, { type:'triangle', vol:.03, attack:.002, send:.4 }); },
  join(){ bell(N.G5, 0, .03, 1.2); bell(N.C6, .12, .03, 1.4); },
  // 3-2-1: tobă joasă, ca un taiko în sală — nu „bip”
  beep(){ sub(0, 96, 44, .7, .34); noise(0, .22, { vol:.12, f0:520, f1:120, send:.35 }); },
  // apariția întrebării: impact + strălucire
  go(){ sub(0, 70, 34, 1.1, .36); noise(0, .7, { vol:.16, f0:2400, f1:160, send:.45 }); chord([N.A3, N.E4, N.A4, N.C5], .02, 1.6, { vol:.016, from:900, open:2200, attack:.06, send:.8 }); bell(N.E6, .05, .02, 1.6); },
  // urcare înainte de întrebare (secunde)
  riser(sec = 2.5){ noise(0, sec, { vol:.09, type:'bandpass', f0:260, f1:5200, q:1.4, attack: sec * .8, send:.6, shape:'swell' }); voice(N.A2, 0, sec, { type:'sawtooth', vol:.025, attack: sec * .85, slide: N.A3 - N.A2, cutoff:300, cutTo:2400, send:.6 }); },
  // ultimele secunde: bătăi de inimă
  tickLow(){ sub(0, 72, 46, .22, .22); sub(.17, 66, 44, .2, .14); },
  tick(){ sub(0, 70, 50, .16, .16); },
  correct(){ sub(0, 64, 40, .5, .2); chord([N.C4, N.E4, N.G4, N.D5], 0, 1.7, { vol:.024, from:700, open:3200, attack:.05 }); [N.C6, N.E6, N.G6].forEach((f, i) => bell(f, .08 + i * .07, .03, 1.5)); },
  wrong(){ sub(0, 58, 34, .6, .3); voice(98, 0, 1.1, { type:'sawtooth', vol:.06, attack:.01, cutoff:1100, cutTo:160, send:.45 }); voice(103.8, 0, 1.1, { type:'sawtooth', vol:.05, attack:.01, cutoff:1100, cutTo:160, send:.45 }); noise(0, .35, { vol:.08, f0:700, f1:120, send:.3 }); },
  fifty(){ noise(0, .7, { vol:.1, type:'bandpass', f0:500, f1:6500, q:2, attack:.3, send:.75, shape:'swell' }); voice(600, 0, .8, { type:'triangle', vol:.03, slide:1400, cutoff:5000, send:.8 }); bell(N.G6, .55, .03, 1.4); },
  win(){
    [0, .18, .32].forEach((t, i) => sub(t, 90 - i * 8, 42, .6, .3 - i * .05));
    noise(0, 1.7, { vol:.07, type:'highpass', f0:3000, f1:8000, attack:1.5, send:.7, shape:'swell' });
    chord([N.C3, N.G3, N.C4, N.E4], .05, .9, { vol:.02, from:500, open:2400, attack:.12 });
    chord([N.F3, N.C4, N.F4, N.A4], .6, .9, { vol:.02, from:600, open:2600, attack:.1 });
    chord([N.G3, N.D4, N.G4, N.B4], 1.15, .9, { vol:.021, from:700, open:2800, attack:.1 });
    sub(1.72, 80, 36, 1.4, .38); noise(1.72, 2.2, { vol:.12, type:'highpass', f0:5000, f1:2500, send:.8 });
    chord([N.C4, N.G4, N.C5, N.E5, N.G5], 1.72, 3.2, { vol:.022, from:900, open:4200, attack:.05, send:.85 });
    [N.C6, N.E6, N.G6, N.C6 * 2].forEach((f, i) => bell(f, 1.8 + i * .09, .028, 2.2));
  },
  end(){ chord([N.A3, N.C4, N.E4], 0, 2.2, { vol:.02, from:500, open:1600, attack:.3 }); chord([N.F3, N.A3, N.C4], 1.1, 2.6, { vol:.018, from:400, open:1200, attack:.4 }); sub(0, 60, 38, .9, .22); },
  boom(){ sub(0, 70, 30, 1.3, .42); noise(0, 1.3, { vol:.26, f0:900, f1:70, send:.5 }); noise(.04, .5, { vol:.08, type:'highpass', f0:2500, f1:900, send:.5 }); },
  collapse(){ sub(0, 64, 26, 2, .44); noise(0, 2, { vol:.3, f0:800, f1:60, send:.55 }); noise(.3, 1.6, { vol:.14, type:'bandpass', f0:400, f1:120, q:.8, send:.5 }); [0, .25, .5, .8].forEach(t => noise(.2 + t, .25, { vol:.05, type:'highpass', f0:1800, send:.4 })); },
  whoosh(){ noise(0, .55, { vol:.12, type:'bandpass', f0:300, f1:2400, q:1.2, attack:.4, send:.5, shape:'swell' }); }
};

// fundal ambiental foarte discret (căutare / lobby): dronă joasă care respiră încet
export function ambient(on){
  if (!on) { if (amb) { const a = ctx, g = amb.g, n = amb; amb = null; try { g.gain.cancelScheduledValues(a.currentTime); g.gain.setTargetAtTime(0, a.currentTime, .5); setTimeout(() => n.nodes.forEach(x => { try { x.stop(); } catch {} }), 2500); } catch {} } return; }
  if (amb || muted) return;
  const a = ac(); if (!a) return;
  const g = a.createGain(), f = a.createBiquadFilter(), lfo = a.createOscillator(), lg = a.createGain(), nodes = [];
  g.gain.value = 0; g.gain.setTargetAtTime(.017, a.currentTime, 1.4);
  f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2;
  lfo.frequency.value = .07; lg.gain.value = 220; lfo.connect(lg).connect(f.frequency); lfo.start(); nodes.push(lfo);
  [[55, -6], [55, 6], [82.4, 0], [110, -4], [164.8, 5]].forEach(([fr, dt]) => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = dt; o.connect(f); o.start(); nodes.push(o); });
  f.connect(g); route(g, .9);
  amb = { g, nodes };
}

/* ---------- ambient particles ---------- */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function startParticles(){
  const c = document.getElementById('fx'); if (!c || reduce) return;
  const g = c.getContext('2d'); let W, H, P = [];
  const size = () => { W = c.width = innerWidth; H = c.height = innerHeight; };
  size(); addEventListener('resize', size);
  const N = Math.min(innerWidth < 760 ? 26 : 60, Math.round(innerWidth / 22));
  const sprite = col => { const o = document.createElement('canvas'); o.width = o.height = 24; const x = o.getContext('2d'), gr = x.createRadialGradient(12, 12, 0, 12, 12, 12);
    gr.addColorStop(0, col); gr.addColorStop(.35, col.replace('1)', '.55)')); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 24, 24); return o; };
  const SG = sprite('rgba(255,200,80,1)'), SV = sprite('rgba(183,156,255,1)');
  for (let i = 0; i < N; i++) P.push({ x: Math.random()*W, y: Math.random()*H, r: Math.random()*2+.4, v: Math.random()*.35+.08, a: Math.random()*Math.PI*2, gold: Math.random() < .35 });
  let cleared = false;
  (function loop(){
    requestAnimationFrame(loop);
    // în meci (arenă / Daciada) sau cu tab-ul ascuns nu mai desenăm nimic — telefonul are nevoie de putere pentru joc
    const paused = document.hidden || document.body.classList.contains('dacia') || document.body.classList.contains('arena');
    if (paused) { if (!cleared) { g.clearRect(0,0,W,H); cleared = true; } return; }
    cleared = false;
    g.clearRect(0,0,W,H);
    for (const p of P) {
      p.y -= p.v; p.a += .02; p.x += Math.sin(p.a) * .25;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random()*W; }
      g.globalAlpha = .35 + Math.sin(p.a*2) * .25;
      const sz = p.r * 6; g.drawImage(p.gold ? SG : SV, p.x - sz/2, p.y - sz/2, sz, sz);
    }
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
      if (p.spark) { g.globalAlpha *= .9; g.beginPath(); g.arc(0,0,p.s/2,0,7); g.fill(); g.globalAlpha *= .35; g.beginPath(); g.arc(0,0,p.s,0,7); g.fill(); }
      else g.fillRect(-p.s/2, -p.s/4, p.s, p.s/2);
      g.restore();
    }
    if (P.length) requestAnimationFrame(loop); else { L.running = false; g.clearRect(0,0,c.width,c.height); }
  })();
}
export function confetti(n = 160){
  if (innerWidth < 760) n = Math.round(n * .55);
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
