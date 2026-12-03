// POPWORD — the board model: a 4x4 grid of letter tiles that
// refills from above whenever tiles are popped. Pure logic, no
// DOM: main.js renders whatever this module hands it.

import { buildBag } from './words.js';

export const SIZE = 4;
export const CELLS = SIZE * SIZE;
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextTileId = 1;

export function makeTile(letter) {
  return { id: nextTileId++, letter };
}

// A drawer pulls letters from the weighted bag; when the bag runs
// out it is rebuilt and reshuffled, so a game never starves.
export function makeDrawer(rng) {
  let bag = [];
  const refill = () => {
    bag = buildBag();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  };
  refill();
  return function draw() {
    if (bag.length === 0) refill();
    return bag.pop();
  };
}

function vowelCount(letters) {
  return letters.filter((ch) => VOWELS.has(ch)).length;
}

// A fresh board: 16 drawn letters, redrawn until it holds at
// least five vowels so words can actually be spelled on it.
export function newBoard(draw) {
  let letters = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    letters = Array.from({ length: CELLS }, () => draw());
    if (vowelCount(letters) >= 5) break;
  }
  if (vowelCount(letters) < 5) {
    const spare = ['A', 'E', 'I', 'O', 'U'];
    for (let i = 0; i < 5; i++) letters[i * 3] = spare[i];
  }
  return letters.map((letter) => makeTile(letter));
}

// Two cell indexes are neighbours when their rows and columns
// differ by at most one (diagonals count) and they are not the
// same cell.
export function areNeighbours(a, b) {
  if (a === b) return false;
  const ax = a % SIZE;
  const ay = Math.floor(a / SIZE);
  const bx = b % SIZE;
  const by = Math.floor(b / SIZE);
  return Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1;
}

// Pop the given cells: in each column the surviving tiles keep
// their order and settle to the bottom, and the gaps at the top
// are filled with freshly drawn tiles. Returns the new board and
// the set of brand-new tile ids (so the renderer can animate
// just those dropping in).
export function collapse(board, poppedIndexes, draw) {
  const popped = new Set(poppedIndexes);
  const fresh = new Set();
  const next = new Array(CELLS);
  for (let x = 0; x < SIZE; x++) {
    const survivors = [];
    for (let y = 0; y < SIZE; y++) {
      const idx = y * SIZE + x;
      if (!popped.has(idx)) survivors.push(board[idx]);
    }
    const missing = SIZE - survivors.length;
    const column = [];
    for (let i = 0; i < missing; i++) {
      const tile = makeTile(draw());
      fresh.add(tile.id);
      column.push(tile);
    }
    column.push(...survivors);
    for (let y = 0; y < SIZE; y++) next[y * SIZE + x] = column[y];
  }
  return { board: next, fresh };
}
