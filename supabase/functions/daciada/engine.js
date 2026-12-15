// „Cucerește Germania” v2 — două moduri de joc. Funcții pure: (stare, mutare) → stare nouă.
// Rulează pe telefonul gazdei; ceilalți trimit mutări și primesc starea.
//
// BLITZKRIEG (Război rapid)
//  1) Expansiune: întrebare pentru toți; cel mai rapid corect alege 2 ținuturi, al doilea 1.
//  2) Bătălii: pe rând, atacatorul alege un ținut vecin; duel atacator–apărător (corect + mai rapid).
//     Capitala (Hauptstadtturm, 3 turnuri) se poate ataca doar dintr-un ținut vecin.
//     Turn zdrobit → turul NU se termină: întrebare nouă, asaltul continuă. Capitală căzută →
//     atacatorul ia tot teritoriul apărătorului iar turul lui se încheie (fără atac bonus).
//
// EROBERUNGSKRIEG (Război de cucerire, varianta extinsă)
//  1) Împărțirea: jucătorii aleg PE RÂND câte un ținut liber (nu același). Prima alegere: oriunde;
//     apoi doar ținuturi libere VECINE — iar dacă nu mai ai vecini liberi, oriunde pe hartă.
//     O întrebare pentru toți: corect → primești ținutul (viteza nu contează); greșit → rămâne liber.
//     Primul ținut câștigat devine capitala ta (3 turnuri).
//  2) Când rămân mai puține ținuturi libere decât jucători → Stichfrage: 1 întrebare = 1 land,
//     pentru cel mai rapid răspuns corect.
//  3) Războiul: când harta e plină, încep bătăliile între jucători.
// Puncte: 200 = ținut ocupat la împărțire, 300 = ținut câștigat la departajare, 400 = ținut cucerit în război.
import { ADJ, BASE_VALUE, COLORS, REGION_IDS, REGIONS } from './map.js';
// întrebările vin dintr-un rezervor pregătit de server (s.qpool); nu se trimit la jucători
// kind 'mc' = variante (timpul NU contează) · 'num' = scrii un număr (cel mai aproape, apoi cel mai rapid)
function gameQuestion(s, kind = 'mc') {
  if (kind === 'num') {
    const q = (s.npool || []).shift();
    return q ? { ...q, kind: 'num' } : { id: 'n-none-' + Math.random().toString(36).slice(2, 6), kind: 'num', text: 'În ce an a avut loc Marea Unire?', answer: 1918 };
  }
  const q = (s.qpool || []).shift();
  if (!q) return { id: 'none', kind: 'mc', text: 'Care este capitala României?', options: ['București','Cluj-Napoca','Iași','Timișoara'], answer: 0, cat: 0 };
  return { ...q, kind: 'mc' };
}
// clasament la întrebarea cu număr: diferența cea mai mică, la egalitate cel mai rapid
function numRanking(s) {
  return Object.entries(s.answers)
    .filter(([, a]) => Number.isFinite(a.v))
    .sort((x, y) => Math.abs(x[1].v - s.q.answer) - Math.abs(y[1].v - s.q.answer) || x[1].t - y[1].t)
    .map(([i]) => +i);
}

export const MODES = {
  blitz: { id: 'blitz', de: 'Asaltul Dacic', ro: 'Asaltul Dacic' },
  conquest: { id: 'conquest', de: 'Regatul lui Burebista', ro: 'Regatul lui Burebista' },
};
export const Q_MS = 15000;
export const CONQ_Q_MS = 20000;
export const NUM_MS = 20000;
export const PICK_MS = 12000;
export const TARGET_MS = 15000;
export const ATTACK_MS = 15000;
export const RESULT_MS = 5000;
export const AIM_MS = 2600;
export const FX_MS = 2800;
export const READY_MS = 3600; // numărătoarea 3-2-1 dinaintea fiecărei întrebări
export const BANNER_MS = 2600;
export const BATTLE_ROUNDS = 3;
export const CONQ_ROUNDS = 20; // limită de siguranță pentru împărțire
export const CONQ_WAR_ROUNDS = 4; // runde de război după împărțire
export const CAPITAL_VALUE = 200;
export const VALUE_SPLIT = 200; // ocupat la împărțire
export const VALUE_TIE = 300; // câștigat la departajare (Stichfrage)
export const VALUE_WAR = 400; // cucerit în război
export const CASTLE_HP = 3;
export const DEFEND_BONUS = 100;
export const BLITZ_CAPITALS = ['3', '8', '16']; // Sarmizegetusa, Petrodava, Argedava

const clone = (s) => JSON.parse(JSON.stringify(s));
// ordinea pe runde: ultimul din runda trecută devine primul (R1: A B C → R2: C A B → R3: B C A)
export const rotateRight = (arr, k) => arr.map((_, i) => arr[(((i - k) % arr.length) + arr.length) % arr.length]);
const shuffled = (n) => {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function createState(host, maxLesson = 12, mode = 'blitz', visibility = 'public') {
  return {
    v: 2,
    mode,
    visibility, // 'public' (apare în lista meselor) | 'private' (doar cu cod)
    status: 'lobby',
    phase: null,
    maxLesson,
    players: [{ id: host.id, name: host.name, color: 0, bot: false }],
    owner: Object.fromEntries(REGION_IDS.map((r) => [r, null])),
    value: Object.fromEntries(REGION_IDS.map((r) => [r, VALUE_SPLIT])),
    castle: {}, // rid -> turnuri rămase
    bonus: [0, 0, 0], // puncte în plus la total (ex. +100 pentru un atac respins)
    capital: {}, // playerIndex -> rid
    q: null,
    answers: {},
    picks: [],
    battle: null,
    conq: null,
    result: null,
    banner: null,
    events: [], // pentru animații: {id, type: capture|hit|crush|defend, rid, by}
    timer: { seq: 0, ms: 0 },
    deadline: 0,
    scores: [0],
    log: [],
  };
}

// ------------------------------------------------------------------ utilitare
const setTimer = (s, ms, now) => {
  s.timer = { seq: s.timer.seq + 1, ms };
  s.deadline = now + ms;
};
const log = (s, text) => {
  s.log = [text, ...s.log].slice(0, 7);
};
let evId = 0;
const event = (s, type, rid, by) => {
  s.events = [...(s.events || []), { id: Date.now() + '-' + evId++, type, rid, by }].slice(-6);
};
const banner = (s, title, sub) => {
  s.banner = { title, sub, seq: (s.banner?.seq || 0) + 1 };
};
export const playerIndex = (s, userId) => s.players.findIndex((p) => p.id === userId);
export const freeRegions = (s) => REGION_IDS.filter((r) => s.owner[r] === null);
export const ownedBy = (s, i) => REGION_IDS.filter((r) => s.owner[r] === i);
export const landCount = (s, i) => ownedBy(s, i).length;
const isCapital = (s, r) => !!s.castle[r];
const adjacentToMine = (s, i, r) => ownedBy(s, i).some((m) => ADJ[m].includes(r));
function computeScores(s) {
  s.scores = s.players.map((_, i) => ownedBy(s, i).reduce((t, r) => t + s.value[r], 0) + ((s.bonus || [])[i] || 0));
}
const name = (s, i) => s.players[i]?.name || '?';

// Ce ținuturi poate alege jucătorul i acum
export function validPicks(s, i) {
  const free = freeRegions(s);
  if (s.phase === 'tie-pick' || s.phase === 'start-pick') return free;
  const adjacent = free.filter((r) => adjacentToMine(s, i, r));
  return adjacent.length ? adjacent : free;
}
// Ținte de atac (Blitzkrieg): vecine; capitala DOAR dacă e vecină
export const battleRound = (s) => (s.battle ? Math.floor((s.battle.turn || 0) / s.players.length) : 0);
export function validTargets(s, i) {
  let enemy = REGION_IDS.filter((r) => s.owner[r] !== null && s.owner[r] !== i);
  // în prima rundă de atac cetățile (capitalele) nu pot fi atacate
  if (battleRound(s) === 0) enemy = enemy.filter((r) => !isCapital(s, r));
  const adjacent = enemy.filter((r) => adjacentToMine(s, i, r));
  if (adjacent.length) return adjacent;
  return enemy.filter((r) => !isCapital(s, r));
}
// Eroberungskrieg: doar ținuturi LIBERE, neluate deja în runda asta; după primul ținut — doar vecine
export function validConquestTargets(s, i) {
  const taken = Object.values(s.conq?.targets || {}).filter(Boolean);
  const free = freeRegions(s).filter((r) => !taken.includes(r));
  if (!landCount(s, i)) return free;
  const adjacent = free.filter((r) => adjacentToMine(s, i, r));
  return adjacent.length ? adjacent : free; // fără vecini liberi → orice ținut liber
}

export function answerers(s) {
  if (s.phase === 'expand-q' || s.phase === 'tie-q') return s.players.map((_, i) => i);
  if (s.phase === 'battle-q' || s.phase === 'duel-q') return [s.battle.attacker, s.battle.defender];
  if (s.phase === 'conq-q') return s.players.map((_, i) => i).filter((i) => s.conq.targets[i]);
  return [];
}
// Cine trebuie să acționeze pe hartă acum
export function actors(s) {
  if (s.phase === 'expand-pick' || s.phase === 'tie-pick') return [s.picks[0]];
  if (s.phase === 'start-pick') return [s.conq.order[s.conq.turn]];
  if (s.phase === 'battle-select') return [s.battle.attacker];
  if (s.phase === 'conq-target') return s.conq.order[s.conq.turn] !== undefined ? [s.conq.order[s.conq.turn]] : [];
  return [];
}

function newQuestion(s, phase, ms, now, kind = 'mc') {
  // întâi o pauză cu numărătoare (3-2-1), apoi apare întrebarea
  s.phase = 'ready';
  s.q = null;
  s.answers = {};
  s.result = null;
  s.pending = { phase, ms, q: gameQuestion(s, kind) };
  setTimer(s, READY_MS, now);
}
function revealQuestion(s, now) {
  const p = s.pending;
  s.pending = null;
  s.phase = p.phase;
  s.q = p.q;
  s.answers = {};
  setTimer(s, p.ms, now);
}

// ------------------------------------------------------------------ start
function startGame(s, now) {
  s.status = 'playing';
  computeScores(s);
  if (s.mode === 'conquest') {
    const base = shuffled(s.players.length);
    s.turnBase = base;
    s.conq = { round: 0, maxRounds: CONQ_ROUNDS, targets: {}, order: base, turn: 0 };
    s.phase = 'start-pick';
    banner(s, 'Regatul lui Burebista', 'Alegeți pe rând capitala — fără întrebare');
    log(s, 'Regatul lui Burebista! Fiecare își alege capitala, apoi încep întrebările.');
    setTimer(s, PICK_MS, now);
    return;
  }
  s.players.forEach((_, i) => {
    const cap = BLITZ_CAPITALS[i];
    makeCapital(s, i, cap);
  });
  banner(s, 'Asaltul Dacic', 'Scrie numărul cel mai apropiat — primul alege 2 ținuturi');
  log(s, 'Asaltul Dacic! Fiecare are o cetate cu 3 turnuri.');
  computeScores(s);
  newQuestion(s, 'expand-q', NUM_MS, now, 'num');
}
function makeCapital(s, i, rid) {
  s.owner[rid] = i;
  s.value[rid] = CAPITAL_VALUE;
  s.castle[rid] = CASTLE_HP;
  s.capital[i] = rid;
}

// ------------------------------------------------------------------ BLITZKRIEG
function resolveExpand(s, now) {
  const correct = numRanking(s);
  const picks = [];
  if (correct[0] !== undefined) picks.push(correct[0], correct[0]);
  if (correct[1] !== undefined) picks.push(correct[1]);
  s.picks = picks.slice(0, freeRegions(s).length);
  s.result = {
    kind: 'num',
    correctAnswer: s.q.answer,
    answers: s.answers,
    ranking: correct,
    text: correct.length
      ? `🥇 ${name(s, correct[0])}: 2 ținuturi` + (correct[1] !== undefined ? ` · 🥈 ${name(s, correct[1])}: 1 ținut` : '')
      : 'Nimeni nu a răspuns. Următoarea întrebare!',
  };
  s.phase = 'expand-result';
  setTimer(s, RESULT_MS, now);
}

function doExpandPick(s, i, rid, now) {
  s.owner[rid] = i;
  s.value[rid] = VALUE_SPLIT;
  event(s, 'capture', rid, i);
  log(s, `${name(s, i)} a ocupat ${REGIONS[rid].name}.`);
  s.picks.shift();
  computeScores(s);
  if (!freeRegions(s).length) return startBattle(s, now);
  if (s.picks.length) setTimer(s, PICK_MS, now);
  else newQuestion(s, 'expand-q', NUM_MS, now, 'num');
}

function startBattle(s, now, rounds = BATTLE_ROUNDS) {
  const n = s.players.length;
  const base = s.turnBase || s.players.map((_, k) => k);
  const order = [];
  for (let r = 0; r < rounds; r++) order.push(...rotateRight(base, r));
  s.battle = { order, turn: 0, attacker: order[0], defender: null, target: null, assault: 0 };
  s.picks = [];
  if (s.mode !== 'conquest') {
    banner(s, 'Bătălia!', 'Harta e plină — încep bătăliile');
    log(s, 'Toată harta e ocupată. Încep bătăliile!');
  }
  beginTurn(s, now);
}

function beginTurn(s, now) {
  const b = s.battle;
  while (b.turn < b.order.length && (!landCount(s, b.order[b.turn]) || !validTargets(s, b.order[b.turn]).length)) b.turn++;
  if (b.turn >= b.order.length) return finish(s);
  b.attacker = b.order[b.turn];
  b.assault = 0;
  selectPhase(s, now);
}
function selectPhase(s, now) {
  const b = s.battle;
  b.defender = null;
  b.target = null;
  s.q = null;
  s.answers = {};
  s.result = null;
  s.phase = 'battle-select';
  setTimer(s, ATTACK_MS, now);
}

function doAttack(s, rid, now) {
  const b = s.battle;
  b.target = rid;
  b.defender = s.owner[rid];
  log(s, `${name(s, b.attacker)} atacă ${REGIONS[rid].name}${isCapital(s, rid) ? ' (cetatea!)' : ''}!`);
  // întâi animația pe hartă (săgeata spre ținut), abia apoi întrebarea
  s.phase = 'battle-aim';
  s.q = null; s.answers = {}; s.result = null;
  setTimer(s, AIM_MS, now);
}

function attackerWins(s, note = '') {
  const b = s.battle;
  if (isCapital(s, b.target)) {
    s.castle[b.target] -= 1;
    if (s.castle[b.target] > 0) {
      event(s, 'crush', b.target, b.attacker);
      b.next = 'assault';
      s.fx = { type: 'crush', rid: b.target, by: b.attacker, def: b.defender, hp: s.castle[b.target] };
      return { outcome: 'hit', text: `💥 ${name(s, b.attacker)} a zdrobit un turn! Mai rămân ${s.castle[b.target]}. Asaltul continuă!` + note };
    }
    delete s.castle[b.target];
    const def = b.defender;
    const taken = ownedBy(s, def);
    s.fx = { type: 'fall', rid: b.target, by: b.attacker, def, hp: 0, taken: [...taken] };
    taken.forEach((r) => { s.owner[r] = b.attacker; s.value[r] = VALUE_WAR; event(s, 'capture', r, b.attacker); });
    event(s, 'crush', b.target, b.attacker);
    delete s.capital[def];
    const rivals = s.players.filter((_, k) => k !== b.attacker && landCount(s, k) > 0).length;
    if (rivals === 0) {
      b.next = 'end';
      return { outcome: 'captured', text: `🏰 Cetatea a căzut! ${name(s, b.attacker)} ia toate cele ${taken.length} ținuturi ale lui ${name(s, def)} și cucerește toată Dacia!` };
    }
    return { outcome: 'captured', text: `🏰 Cetatea a căzut! ${name(s, b.attacker)} ia toate cele ${taken.length} ținuturi ale lui ${name(s, def)}. Atacul s-a încheiat.` };
  }
  s.owner[b.target] = b.attacker;
  s.value[b.target] = VALUE_WAR;
  event(s, 'capture', b.target, b.attacker);
  s.fx = { type: 'capture', rid: b.target, by: b.attacker, def: b.defender };
  return { outcome: 'captured', text: `${name(s, b.attacker)} a cucerit ${REGIONS[b.target].name}!` + note };
}
function defenderWins(s, note = '') {
  const b = s.battle;
  s.bonus = s.bonus || [0, 0, 0];
  s.bonus[b.defender] = (s.bonus[b.defender] || 0) + DEFEND_BONUS;
  event(s, 'defend', b.target, b.defender);
  s.fx = { type: 'defend', rid: b.target, by: b.defender, att: b.attacker, castle: isCapital(s, b.target) };
  return { outcome: 'defended', text: `🛡️ ${name(s, b.defender)} a respins atacul asupra ${REGIONS[b.target].short} și primește +${DEFEND_BONUS} puncte.` + note };
}
function battleResult(s, r, now) {
  if (!r.outcome || r.outcome === 'tie' || r.outcome === 'none') s.fx = null;
  log(s, r.text);
  s.result = { outcome: r.outcome, kind: s.q.kind, correctAnswer: s.q.answer, answers: s.answers, ranking: r.ranking, text: r.text };
  computeScores(s);
  s.phase = 'battle-result';
  setTimer(s, RESULT_MS, now);
}
// variante: timpul NU contează. Amândoi corect → întrebare cu număr.
function resolveBattle(s, now) {
  const b = s.battle;
  const aOk = s.answers[b.attacker]?.c === s.q.answer;
  const dOk = s.answers[b.defender]?.c === s.q.answer;
  b.next = 'turn';
  let r;
  if (aOk && dOk) {
    b.next = 'duel';
    r = { outcome: 'tie', text: 'Amândoi au răspuns corect! Urmează întrebarea de departajare — scrie numărul.' };
  } else if (aOk) r = attackerWins(s);
  else if (dOk) r = defenderWins(s);
  else r = { outcome: 'none', text: `Amândoi au greșit — ${REGIONS[b.target].short} rămâne la ${name(s, b.defender)}, fără puncte.` };
  battleResult(s, r, now);
}
// întrebarea cu număr din duel: cel mai aproape câștigă, la egalitate cel mai rapid
function resolveDuel(s, now) {
  const b = s.battle;
  b.next = 'turn';
  const rank = numRanking(s);
  const r = rank[0] === b.attacker ? attackerWins(s, ' (mai aproape)') : defenderWins(s, rank.length ? ' (mai aproape)' : '');
  r.ranking = rank;
  battleResult(s, r, now);
}

function afterBattleResult(s, now) {
  const b = s.battle;
  if (b.next === 'assault') {
    // turul nu se termină: întrebare nouă, aceeași capitală
    b.assault += 1;
    banner(s, 'Asalt!', `${name(s, b.attacker)} continuă asaltul asupra cetății`);
    newQuestion(s, 'battle-q', Q_MS, now);
    return;
  }
  if (b.next === 'duel') {
    banner(s, 'Departajare!', 'Cel mai apropiat număr câștigă duelul');
    newQuestion(s, 'duel-q', NUM_MS, now, 'num');
    return;
  }
  if (b.next === 'end') return finish(s);
  b.turn++;
  beginTurn(s, now);
}

// ------------------------------------------------------------------ EROBERUNGSKRIEG
function startConquestRound(s, now) {
  s.conq.round += 1;
  s.conq.targets = {};
  s.conq.order = rotateRight(s.turnBase || s.players.map((_, k) => k), s.conq.round); // R1 = baza rotită o dată față de alegerea capitalelor
  s.conq.turn = 0;
  s.q = null;
  s.answers = {};
  s.result = null;
  s.phase = 'conq-target';
  banner(s, `Runda ${s.conq.round}`, s.conq.order.map((k) => name(s, k)).join(' → '));
  nextChooser(s, now);
}
// sare peste cei care nu mai au ce alege; când toți au ales → întrebarea
function nextChooser(s, now) {
  while (s.conq.turn < s.conq.order.length) {
    const p = s.conq.order[s.conq.turn];
    if (validConquestTargets(s, p).length) {
      setTimer(s, TARGET_MS, now);
      return;
    }
    s.conq.targets[p] = null;
    s.conq.turn++;
  }
  if (Object.values(s.conq.targets).some(Boolean)) newQuestion(s, 'conq-q', CONQ_Q_MS, now);
  else afterConquestResult(s, now, true);
}

function doTarget(s, i, rid, now) {
  s.conq.targets[i] = rid;
  log(s, `${name(s, i)} a ales ${REGIONS[rid].short}.`);
  s.conq.turn++;
  nextChooser(s, now);
}

function giveLand(s, i, rid, value = VALUE_SPLIT) {
  const first = !landCount(s, i);
  s.owner[rid] = i;
  s.value[rid] = value;
  event(s, 'capture', rid, i);
  if (first && !s.capital[i]) {
    makeCapital(s, i, rid);
    s.value[rid] = value;
  }
}

function doStartPick(s, i, rid, now) {
  makeCapital(s, i, rid);
  s.value[rid] = VALUE_SPLIT;
  event(s, 'capture', rid, i);
  log(s, `${name(s, i)} și-a ales cetatea: ${REGIONS[rid].name}.`);
  computeScores(s);
  s.conq.turn++;
  if (s.conq.turn >= s.conq.order.length) return startConquestRound(s, now);
  setTimer(s, PICK_MS, now);
}

function resolveConquest(s, now) {
  const T = Object.fromEntries(Object.entries(s.conq.targets).filter(([, r]) => r));
  const lines = [];
  Object.entries(T).forEach(([k, rid]) => {
    const i = +k;
    if (s.answers[i] && s.answers[i].c === s.q.answer) {
      const first = !landCount(s, i);
      giveLand(s, i, rid);
      lines.push(`✅ ${name(s, i)} a ocupat ${REGIONS[rid].short} (+${VALUE_SPLIT})${first ? ' — cetatea lui 🏰' : ''}`);
    } else lines.push(`❌ ${name(s, i)} a greșit — ${REGIONS[rid].short} rămâne liber`);
  });
  computeScores(s);
  lines.forEach((l) => log(s, l));
  s.result = { correctAnswer: s.q.answer, answers: s.answers, lines, text: lines[0] || '' };
  s.phase = 'conq-result';
  setTimer(s, RESULT_MS + 1500, now);
}

function afterConquestResult(s, now, stuck = false) {
  const free = freeRegions(s).length;
  if (!free) return startWar(s, now);
  // cât timp sunt cel puțin atâtea ținuturi libere câți jucători → încă o rundă (contează doar corectitudinea)
  if (!stuck && free >= s.players.length && s.conq.round < s.conq.maxRounds) return startConquestRound(s, now);
  s.phase = 'tie-banner';
  s.q = null;
  s.result = null;
  banner(s, 'Departajare', `${free} ${free === 1 ? 'ținut rămas' : 'ținuturi rămase'} — cel mai apropiat număr ia un ținut`);
  setTimer(s, BANNER_MS, now);
}

function startWar(s, now) {
  banner(s, 'Război!', 'Harta e împărțită — începe războiul');
  log(s, 'Harta e împărțită. Începe războiul între jucători!');
  startBattle(s, now, CONQ_WAR_ROUNDS);
}

function resolveTie(s, now) {
  const correct = numRanking(s);
  s.picks = correct.length ? [correct[0]] : [];
  s.result = {
    kind: 'num',
    correctAnswer: s.q.answer,
    answers: s.answers,
    ranking: correct,
    text: correct.length ? `🎯 ${name(s, correct[0])} a fost cel mai aproape și alege un ținut!` : 'Nimeni n-a răspuns — încă o întrebare de departajare!',
  };
  s.phase = 'tie-result';
  setTimer(s, RESULT_MS, now);
}

function doTiePick(s, i, rid, now) {
  giveLand(s, i, rid, VALUE_TIE);
  log(s, `${name(s, i)} a câștigat departajarea: ${REGIONS[rid].name} (+${VALUE_TIE}).`);
  s.picks = [];
  computeScores(s);
  if (!freeRegions(s).length) return s.mode === 'conquest' ? startWar(s, now) : finish(s);
  newQuestion(s, 'tie-q', NUM_MS, now, 'num');
}

// ------------------------------------------------------------------ final
function finish(s) {
  computeScores(s);
  s.status = 'finished';
  s.phase = 'finished';
  s.q = null;
  s.deadline = 0;
  s.timer = { seq: s.timer.seq + 1, ms: 0 };
  const best = Math.max(...s.scores);
  const winners = s.players.filter((_, i) => s.scores[i] === best).map((p) => p.name);
  banner(s, 'Victorie!', `${winners.join(' & ')} câștigă cu ${best} de puncte`);
  log(s, `Câștigător: ${winners.join(' & ')} cu ${best} de puncte!`);
}

// ------------------------------------------------------------------ API
export function applyMove(state, userId, move, now = Date.now()) {
  const s = clone(state);
  const i = playerIndex(s, userId);
  switch (move.type) {
    case 'join': {
      if (s.status !== 'lobby' || i >= 0 || s.players.length >= 3) return state;
      const used = s.players.map((p) => p.color);
      s.players.push({ id: userId, name: (move.name || 'Jucător').slice(0, 20), color: [0, 1, 2].find((c) => !used.includes(c)), bot: !!move.bot });
      s.scores = s.players.map(() => 0);
      return s;
    }
    case 'leave': {
      if (s.status !== 'lobby' || i <= 0) return state;
      s.players.splice(i, 1);
      s.scores = s.players.map(() => 0);
      return s;
    }
    case 'kick': {
      // gazda scoate un jucător (ex. un bot) din lobby
      const k = s.players.findIndex((p) => p.id === move.id);
      if (s.status !== 'lobby' || i !== 0 || k <= 0) return state;
      s.players.splice(k, 1);
      s.scores = s.players.map(() => 0);
      return s;
    }
    case 'rematch': {
      // după final: primul care propune revanșa o fixează; ceilalți o văd
      if (s.status !== 'finished' || i < 0 || s.rematch || !move.id || !move.code) return state;
      s.rematch = { id: String(move.id), code: String(move.code).slice(0, 8), by: i };
      return s;
    }
    case 'visibility': {
      if (s.status !== 'lobby' || i !== 0 || !['public', 'private'].includes(move.visibility)) return state;
      s.visibility = move.visibility;
      return s;
    }
    case 'close': {
      // gazda închide masa (din lobby sau din joc) — jocul se oprește pentru toți, fără punctaj
      if (i !== 0 || !['lobby', 'playing'].includes(s.status)) return state;
      s.status = 'closed';
      s.phase = 'closed';
      s.q = null;
      s.deadline = 0;
      s.timer = { seq: s.timer.seq + 1, ms: 0 };
      log(s, `${name(s, 0)} a închis masa.`);
      return s;
    }
    case 'forfeit': {
      // un jucător abandonează în timpul jocului: un bot îi ia locul
      if (s.status !== 'playing' || i <= 0 || s.players[i].left) return state;
      s.players[i].bot = true;
      s.players[i].left = true;
      log(s, `${name(s, i)} a abandonat — un bot îi ia locul.`);
      return s;
    }
    case 'mode': {
      if (s.status !== 'lobby' || i !== 0 || !MODES[move.mode]) return state;
      s.mode = move.mode;
      return s;
    }
    case 'start': {
      if (s.status !== 'lobby' || i !== 0 || s.players.length < 2) return state;
      startGame(s, now);
      return s;
    }
    case 'answer': {
      if (!s.q || move.qid !== s.q.id || !answerers(s).includes(i) || s.answers[i]) return state;
      const max = s.q.kind === 'num' ? NUM_MS : s.phase === 'conq-q' ? CONQ_Q_MS : Q_MS;
      const t = Math.max(0, Math.min(max, Math.round(+move.t) || max));
      if (s.q.kind === 'num') {
        const v = Math.round(Number(move.v));
        if (!Number.isFinite(v) || Math.abs(v) > 1e9) return state;
        s.answers[i] = { v, t };
      } else {
        if (!Number.isInteger(move.c) || move.c < 0 || move.c > 3) return state;
        s.answers[i] = { c: move.c, t };
      }
      if (answerers(s).every((k) => s.answers[k])) resolveQuestion(s, now);
      return s;
    }
    case 'pick': {
      if (!actors(s).includes(i) || !validPicks(s, i).includes(move.region)) return state;
      if (s.phase === 'expand-pick') doExpandPick(s, i, move.region, now);
      else if (s.phase === 'start-pick') doStartPick(s, i, move.region, now);
      else if (s.phase === 'tie-pick') doTiePick(s, i, move.region, now);
      else return state;
      return s;
    }
    case 'attack': {
      if (s.phase !== 'battle-select' || s.battle.attacker !== i || !validTargets(s, i).includes(move.region)) return state;
      doAttack(s, move.region, now);
      return s;
    }
    case 'target': {
      if (s.phase !== 'conq-target' || i < 0 || s.conq.order[s.conq.turn] !== i || !validConquestTargets(s, i).includes(move.region)) return state;
      doTarget(s, i, move.region, now);
      return s;
    }
    default:
      return state;
  }
}

// statistici pentru PRS: grile (corect + viteză) și întrebări cu număr (precizie)
export function precision(v, a) {
  const d = Math.abs(v - a), scale = a >= 1000 && a <= 2100 ? 8 : Math.max(1, Math.abs(a) * 0.1);
  return Math.exp(-d / scale);
}
function recordStats(s) {
  if (!s.q) return;
  s.stats = s.stats || {};
  const max = s.q.kind === 'num' ? NUM_MS : s.phase === 'conq-q' ? CONQ_Q_MS : Q_MS;
  for (const [k, a] of Object.entries(s.answers || {})) {
    const st = (s.stats[k] = s.stats[k] || { ma: 0, mc: 0, ms: 0, na: 0, ns: 0 });
    if (s.q.kind === 'num') { if (!Number.isFinite(a.v)) continue; st.na += 1; st.ns += precision(a.v, s.q.answer); }
    else { st.ma += 1; if (a.c === s.q.answer) { st.mc += 1; st.ms += Math.max(0, 1 - a.t / max); } }
  }
}
function resolveQuestion(s, now) {
  recordStats(s);
  if (s.phase === 'expand-q') resolveExpand(s, now);
  else if (s.phase === 'battle-q') resolveBattle(s, now);
  else if (s.phase === 'conq-q') resolveConquest(s, now);
  else if (s.phase === 'tie-q') resolveTie(s, now);
  else if (s.phase === 'duel-q') resolveDuel(s, now);
}

// Apelat periodic de gazdă: avansează când expiră timpul
export function tick(state, now = Date.now()) {
  if (state.status !== 'playing' || !state.deadline || now < state.deadline) return state;
  const s = clone(state);
  switch (s.phase) {
    case 'ready':
      revealQuestion(s, now);
      break;
    case 'expand-q':
    case 'battle-q':
    case 'conq-q':
    case 'tie-q':
    case 'duel-q':
      resolveQuestion(s, now);
      break;
    case 'expand-result':
      if (s.picks.length) {
        s.phase = 'expand-pick';
        setTimer(s, PICK_MS, now);
      } else newQuestion(s, 'expand-q', NUM_MS, now, 'num');
      break;
    case 'expand-pick':
      doExpandPick(s, s.picks[0], rand(validPicks(s, s.picks[0])), now);
      break;
    case 'battle-select':
      doAttack(s, rand(validTargets(s, s.battle.attacker)), now);
      break;
    case 'battle-aim':
      newQuestion(s, 'battle-q', Q_MS, now);
      break;
    case 'battle-result':
      // după rezultat: fereastra se închide și vedem pe hartă ce s-a întâmplat (turn dărâmat, cucerire, apărare)
      if (s.fx) { s.fx.seq = (s.fx.seq || 0) + 1; s.phase = 'battle-fx'; setTimer(s, FX_MS, now); }
      else afterBattleResult(s, now);
      break;
    case 'battle-fx':
      s.fx = null;
      afterBattleResult(s, now);
      break;
    case 'start-pick': {
      const p = s.conq.order[s.conq.turn];
      doStartPick(s, p, rand(validPicks(s, p)), now);
      break;
    }
    case 'conq-target': {
      const p = s.conq.order[s.conq.turn];
      const opts = validConquestTargets(s, p);
      if (opts.length) doTarget(s, p, rand(opts), now);
      else {
        s.conq.targets[p] = null;
        s.conq.turn++;
        nextChooser(s, now);
      }
      break;
    }
    case 'conq-result':
      afterConquestResult(s, now);
      break;
    case 'tie-banner':
      newQuestion(s, 'tie-q', NUM_MS, now, 'num');
      break;
    case 'tie-result':
      if (s.picks.length) {
        s.phase = 'tie-pick';
        setTimer(s, PICK_MS, now);
      } else newQuestion(s, 'tie-q', NUM_MS, now, 'num');
      break;
    case 'tie-pick':
      doTiePick(s, s.picks[0], rand(validPicks(s, s.picks[0])), now);
      break;
  }
  return s;
}

// Boți: ce mutare face un bot acum (și după cât timp)
export function botAction(s, i) {
  const p = s.players[i];
  if (!p?.bot || s.status !== 'playing') return null;
  if (s.q && answerers(s).includes(i) && !s.answers[i]) {
    const delay = 2200 + Math.random() * 7000;
    if (s.q.kind === 'num') {
      const a = s.q.answer;
      const spread = a >= 1000 && a <= 2100 ? 25 : Math.max(2, Math.abs(a) * 0.35);
      const v = Math.round(a + (Math.random() + Math.random() + Math.random() - 1.5) * spread * (Math.random() < 0.15 ? 0 : 1));
      return { delay: delay + 2000, move: { type: 'answer', qid: s.q.id, v, t: Math.round(delay + 2000) } };
    }
    const c = Math.random() < 0.62 ? s.q.answer : Math.floor(Math.random() * s.q.options.length);
    return { delay, move: { type: 'answer', qid: s.q.id, c, t: Math.round(delay) } };
  }
  if (!actors(s).includes(i)) return null;
  if (s.phase === 'battle-select') return { delay: 2600 + Math.random() * 1600, move: { type: 'attack', region: rand(validTargets(s, i)) } };
  if (s.phase === 'conq-target') return { delay: 1500 + Math.random() * 1500, move: { type: 'target', region: rand(validConquestTargets(s, i)) } };
  return { delay: 1500, move: { type: 'pick', region: rand(validPicks(s, i)) } };
}

export const BOT_NAMES = ['Burebista', 'Decebal', 'Zamolxis', 'Dromihete', 'Comosicus', 'Scorilo', 'Duras', 'Rubobostes'];

// masă nouă cu aceleași setări (și aceiași boți) pentru revanșă
export function rematchState(old, me) {
  let s = createState(me, old.maxLesson, old.mode, old.visibility);
  old.players.filter((p) => p.bot).forEach((p, n) => {
    s = applyMove(s, 'bot-' + Math.random().toString(36).slice(2, 7), { type: 'join', name: p.name || BOT_NAMES[n] || 'Bot', bot: true });
  });
  return s;
}
export { COLORS };
