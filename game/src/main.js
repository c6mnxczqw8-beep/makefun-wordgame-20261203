// POPWORD — the word grid that never dies.
// A 4x4 letter grid: tap neighbouring tiles to spell a word, pop it,
// and fresh letters rain in from the top so the board refills
// forever. Two minutes, one endless chain, combos for speed.

import { LETTER_VALUES, isWord } from './words.js';
import {
  SIZE, CELLS, mulberry32, makeDrawer, newBoard, areNeighbours, collapse,
} from './board.js';

const GAME_SECONDS = 120;
const COMBO_WINDOW_MS = 4000;
const STAGED = ['P', 'O', 'P', 'S', 'W', 'O', 'R', 'D', 'C', 'A', 'T', 'E', 'R', 'I', 'N', 'G'];

const $ = (id) => document.getElementById(id);
const gridEl = $('grid');
const trayWordEl = $('trayWord');
const trayInfoEl = $('trayInfo');
const popBtn = $('popBtn');
const clearBtn = $('clearBtn');
const shuffleBtn = $('shuffleBtn');
const scoreEl = $('scoreVal');
const wordsEl = $('wordsVal');
const timeEl = $('timeVal');
const timeBarEl = $('timeBar');
const comboEl = $('comboVal');
const comboBarEl = $('comboBar');
const bestEl = $('bestVal');
const titleOverlay = $('titleOverlay');
const endOverlay = $('endOverlay');
const endStats = $('endStats');
const statusEl = $('status');

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed') ?? '7') || 7;

let rng = mulberry32(seed * 1000 + 17);
let draw = makeDrawer(rng);
let board = [];
let path = [];
let state = 'title'; // title | playing | over
let score = 0;
let wordsPopped = 0;
let bestWord = '';
let bestPts = 0;
let bestCombo = 1;
let combo = 1;
let comboDeadline = 0;
let timeLeft = GAME_SECONDS;
let shuffles = 3;
let timerId = null;
let soundOn = true;
let audioCtx = null;
let freshIds = new Set();

function stagedBoard() {
  draw = makeDrawer(mulberry32(seed * 31 + 5));
  return STAGED.map((letter, i) => ({ id: 1000 + i, letter }));
}

function freshBoard() {
  draw = makeDrawer(rng);
  return newBoard(draw);
}

function currentWord() {
  return path.map((idx) => board[idx].letter).join('');
}

function wordBase(word) {
  let sum = 0;
  for (const ch of word) sum += LETTER_VALUES[ch] ?? 0;
  return sum * Math.max(1, word.length - 2);
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const r = Math.ceil(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

function announce(text) {
  statusEl.textContent = text;
}

function render() {
  gridEl.innerHTML = '';
  path.forEach((idx, pos) => gridEl.dataset[`p${idx}`] = String(pos));
  for (let idx = 0; idx < CELLS; idx++) {
    const tile = board[idx];
    const btn = document.createElement('button');
    btn.className = 'tile';
    if (freshIds.has(tile.id)) btn.classList.add('spawn');
    const pos = path.indexOf(idx);
    if (pos !== -1) btn.classList.add('inpath');
    if (pos !== -1 && pos === path.length - 1) btn.classList.add('head');
    btn.dataset.idx = String(idx);
    const ch = document.createElement('span');
    ch.className = 'ch';
    ch.textContent = tile.letter;
    const val = document.createElement('span');
    val.className = 'val';
    val.textContent = String(LETTER_VALUES[tile.letter] ?? 0);
    btn.append(ch, val);
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      onTile(idx);
    });
    gridEl.appendChild(btn);
  }
  freshIds = new Set();
  renderTray();
  scoreEl.textContent = score.toLocaleString('en-US');
  wordsEl.textContent = String(wordsPopped);
  timeEl.textContent = fmtTime(timeLeft);
  const frac = Math.max(0, Math.min(1, timeLeft / GAME_SECONDS));
  timeBarEl.style.width = `${frac * 100}%`;
  timeBarEl.classList.toggle('low', timeLeft <= 20);
  comboEl.textContent = `×${combo}`;
  bestEl.textContent = bestWord ? `${bestWord} · ${bestPts} pts` : '—';
  shuffleBtn.textContent = `SHUFFLE ×${shuffles}`;
  shuffleBtn.disabled = shuffles <= 0 || state !== 'playing';
}

function renderTray() {
  const word = currentWord();
  if (!word) {
    trayWordEl.textContent = 'Tap tiles to spell a word…';
    trayWordEl.classList.add('empty');
    trayInfoEl.textContent = '';
    trayInfoEl.className = '';
    popBtn.disabled = true;
    return;
  }
  trayWordEl.textContent = word;
  trayWordEl.classList.remove('empty');
  if (word.length < 3) {
    trayInfoEl.textContent = `${3 - word.length} more letter${word.length === 2 ? '' : 's'}…`;
    trayInfoEl.className = 'bad';
    popBtn.disabled = true;
  } else if (isWord(word)) {
    const pts = wordBase(word) * combo;
    trayInfoEl.textContent = `✓ ${pts} pts — POP IT!`;
    trayInfoEl.className = 'good';
    popBtn.disabled = state !== 'playing';
  } else {
    trayInfoEl.textContent = 'not a word';
    trayInfoEl.className = 'bad';
    popBtn.disabled = true;
  }
}

function beep(freq, ms, type = 'square', gain = 0.05, when = 0) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx ?? new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + ms / 1000 + 0.02);
  } catch {
    /* sound is decoration; never break the game for it */
  }
}

function onTile(idx) {
  if (state !== 'playing') return;
  const at = path.indexOf(idx);
  if (at !== -1) {
    if (at === path.length - 1) path.pop();
    else path = path.slice(0, at + 1);
    beep(240, 60);
    render();
    return;
  }
  if (path.length === 0 || areNeighbours(path[path.length - 1], idx)) {
    path.push(idx);
    beep(320 + path.length * 45, 55);
  } else {
    path = [idx];
    beep(320, 55);
  }
  render();
}


function floatScore(text, anchorIdx) {
  const tileEl = gridEl.children[anchorIdx];
  if (!tileEl) return;
  const gridRect = gridEl.getBoundingClientRect();
  const r = tileEl.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'floatScore';
  el.textContent = text;
  el.style.left = `${r.left - gridRect.left + r.width / 2 - 30}px`;
  el.style.top = `${r.top - gridRect.top - 8}px`;
  gridEl.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function popWord() {
  const word = currentWord();
  if (state !== 'playing' || !isWord(word)) return;
  const pts = wordBase(word) * combo;
  const anchor = path[0];
  for (const idx of path) {
    const el = gridEl.children[idx];
    if (el) el.classList.add('popping');
  }
  beep(520, 90, 'square', 0.06);
  beep(660, 90, 'square', 0.06, 0.07);
  beep(880, 140, 'square', 0.06, 0.14);
  setTimeout(() => {
    score += pts;
    wordsPopped += 1;
    if (pts > bestPts) {
      bestPts = pts;
      bestWord = word;
    }
    bestCombo = Math.max(bestCombo, combo);
    floatScore(`+${pts}`, anchor);
    const result = collapse(board, path, draw);
    board = result.board;
    freshIds = result.fresh;
    path = [];
    combo = Math.min(5, combo + 1);
    comboDeadline = performance.now() + COMBO_WINDOW_MS;
    announce(`${word} popped for ${pts} points`);
    render();
  }, 190);
}

function clearPath() {
  if (!path.length) return;
  path = [];
  beep(200, 60);
  render();
}

function shuffle() {
  if (state !== 'playing' || shuffles <= 0) return;
  shuffles -= 1;
  board = freshBoard();
  path = [];
  freshIds = new Set(board.map((t) => t.id));
  beep(440, 80, 'triangle', 0.06);
  beep(560, 80, 'triangle', 0.06, 0.06);
  render();
}

function tick() {
  const now = performance.now();
  if (combo > 1) {
    const remain = comboDeadline - now;
    comboBarEl.style.width = `${Math.max(0, (remain / COMBO_WINDOW_MS) * 100)}%`;
    if (remain <= 0) {
      combo = 1;
      comboEl.textContent = '×1';
      comboBarEl.style.width = '0%';
      renderTray();
    }
  }
  if (state === 'playing') {
    timeLeft = Math.max(0, timeLeft - 0.1);
    timeEl.textContent = fmtTime(timeLeft);
    const frac = Math.max(0, Math.min(1, timeLeft / GAME_SECONDS));
    timeBarEl.style.width = `${frac * 100}%`;
    timeBarEl.classList.toggle('low', timeLeft <= 20);
    if (timeLeft <= 0) endGame();
  }
}

function startGame() {
  rng = mulberry32((Date.now() % 100000) * 7 + seed);
  board = freshBoard();
  path = [];
  score = 0;
  wordsPopped = 0;
  bestWord = '';
  bestPts = 0;
  bestCombo = 1;
  combo = 1;
  comboDeadline = 0;
  timeLeft = GAME_SECONDS;
  shuffles = 3;
  state = 'playing';
  titleOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  comboBarEl.style.width = '0%';
  beep(520, 90, 'triangle', 0.06);
  beep(780, 120, 'triangle', 0.06, 0.08);
  render();
  announce('Game started. Spell a word!');
}

function endGame() {
  state = 'over';
  endStats.innerHTML =
    `Final score <b>${score.toLocaleString('en-US')}</b><br>` +
    `Words popped <b>${wordsPopped}</b><br>` +
    `Best word <b>${bestWord || '—'}${bestWord ? ` · ${bestPts} pts` : ''}</b><br>` +
    `Best combo <b>×${bestCombo}</b>`;
  endOverlay.classList.remove('hidden');
  beep(392, 140, 'triangle', 0.06);
  beep(330, 140, 'triangle', 0.06, 0.14);
  beep(262, 220, 'triangle', 0.06, 0.28);
  announce(`Time up. Final score ${score}.`);
  render();
}

popBtn.addEventListener('click', popWord);
clearBtn.addEventListener('click', clearPath);
shuffleBtn.addEventListener('click', shuffle);
$('startBtn').addEventListener('click', startGame);
$('againBtn').addEventListener('click', startGame);
$('soundBtn').addEventListener('click', (ev) => {
  soundOn = !soundOn;
  ev.currentTarget.textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';
  if (soundOn) beep(660, 70);
});
document.addEventListener('keydown', (ev) => {
  if (state !== 'playing') return;
  if (ev.key === 'Enter') popWord();
  else if (ev.key === 'Backspace') {
    path.pop();
    render();
  } else if (ev.key === 'Escape') clearPath();
  else if (/^[a-zA-Z]$/.test(ev.key)) {
    const want = ev.key.toUpperCase();
    const last = path[path.length - 1];
    for (let idx = 0; idx < CELLS; idx++) {
      if (board[idx].letter !== want || path.includes(idx)) continue;
      if (path.length === 0 || areNeighbours(last, idx)) {
        onTile(idx);
        break;
      }
    }
  }
});

// --- staged scenes for the maker's screenshots (?shot=...) ---------
function stageShot() {
  board = stagedBoard();
  state = 'playing';
  titleOverlay.classList.add('hidden');
  if (shotMode === 'title') {
    state = 'title';
    titleOverlay.classList.remove('hidden');
    score = 0;
    wordsPopped = 0;
    timeLeft = GAME_SECONDS;
  } else if (shotMode === 'play') {
    score = 1280;
    wordsPopped = 6;
    timeLeft = 97;
    combo = 2;
    comboDeadline = performance.now() + 2800;
    bestWord = 'POP';
    bestPts = 24;
    path = [4, 5, 6, 7]; // W O R D
  } else if (shotMode === 'combo') {
    score = 3420;
    wordsPopped = 11;
    timeLeft = 43;
    combo = 5;
    comboDeadline = performance.now() + 3400;
    bestWord = 'WORD';
    bestPts = 32;
    path = [0, 1, 2]; // P O P
  } else if (shotMode === 'end') {
    score = 4280;
    wordsPopped = 16;
    timeLeft = 0;
    bestWord = 'WORD';
    bestPts = 32;
    bestCombo = 5;
    state = 'over';
    endStats.innerHTML =
      `Final score <b>4,280</b><br>` +
      `Words popped <b>16</b><br>` +
      `Best word <b>WORD · 32 pts</b><br>` +
      `Best combo <b>×5</b>`;
    endOverlay.classList.remove('hidden');
  }
  render();
  if (shotMode === 'combo') floatScore('+60', 1);
  requestAnimationFrame(() => {
    setTimeout(() => {
      window.__shotReady = true;
    }, 60);
  });
}

// --- boot ------------------------------------------------------------
if (shotMode) {
  stageShot();
} else {
  board = freshBoard();
  render();
}
timerId = setInterval(tick, 100);
