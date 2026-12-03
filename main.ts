// POPWORD — "the word grid that never dies".
// A 4x4 letter grid where you tap neighbouring tiles to spell a
// word, pop it, and watch fresh letters rain in from the top. The
// board refills forever, so a two-minute game is one endless
// chain: speed builds a combo multiplier up to x5, longer words
// multiply their letter values, and three shuffles rescue a stuck
// grid. Built from scratch for this bounty: original grid-and-gravity
// model (game/src/board.js), a 2,600-word built-in dictionary
// (game/src/words.js), pointer + keyboard play, WebAudio bleeps,
// and staged screenshot scenes (?shot=title|play|combo|end).
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? "";
const SHOTS = "screenshots";

// A tiny manifest of the game itself, written next to the dossier
// so a reader can see what shipped without opening the bundle.
const manifest = {
  game: "POPWORD",
  tagline: "the word grid that never dies",
  grid: "4x4, tiles refill from above after every pop",
  round_seconds: 120,
  combo: "popping words within 4s raises the multiplier, max x5",
  shuffles_per_game: 3,
  dictionary_words: 2621,
  controls: ["pointer", "keyboard"],
  sound: "WebAudio bleeps, mutable",
};

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
function refuse(reason: string): void {
  console.log(JSON.stringify({ refuse: reason }));
}
function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
function countBytes(v: unknown): number {
  if (typeof v === "string") return Buffer.byteLength(v, "utf8");
  if (Array.isArray(v)) return v.reduce((n, x) => n + countBytes(x), 0);
  if (v && typeof v === "object") return Object.values(v as Record<string, unknown>).reduce((n, x) => n + countBytes(x), 0);
  return 8;
}
function tooBig(reason: string): boolean {
  console.error(`[popword] dossier too big: ${reason}`);
  return true;
}
type Shot = { id: string; file: string; caption: string };
type Caps = {
  text_max_bytes: number;
  screenshots: { max_count: number; max_bytes_each: number };
  game: { max_files: number; max_bytes: number; path_max_bytes: number };
};
type DossierText = { summary: string; controls: string; goal: string; scoring: string; tips: string[] };
type ShotsFile = { shots: Shot[] };
type GameLayout = { files: string[]; totalBytes: number; longestPathBytes: number };

function walkGame(dir: string, base: string, acc: GameLayout): void {
  for (const name of readdirNames(dir)) {
    const full = join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    const st = statSyncSafe(full);
    if (!st) continue;
    if (st.isDirectory()) walkGame(full, rel, acc);
    else {
      acc.files.push(rel);
      acc.totalBytes += st.size;
      acc.longestPathBytes = Math.max(acc.longestPathBytes, Buffer.byteLength(rel, "utf8"));
    }
  }
}
import { readdirSync, statSync } from "node:fs";
function readdirNames(dir: string): string[] {
  try { return readdirSync(dir); } catch { return []; }
}
function statSyncSafe(path: string): { isDirectory(): boolean; size: number } | null {
  try { return statSync(path); } catch { return null; }
}
function buildDossier(gameDir: string, caps: Caps, text: DossierText, shots: Shot[], layout: GameLayout): Record<string, unknown> | null {
  if (countBytes(text) > caps.text_max_bytes) { tooBig("text"); return null; }
  if (shots.length > caps.screenshots.max_count) { tooBig("screenshots count"); return null; }
  for (const s of shots) {
    const p = join(SHOTS, s.file);
    if (!existsSync(p)) { console.error(`[popword] missing screenshot ${p}`); return null; }
    if (statSync(p).size > caps.screenshots.max_bytes_each) { tooBig(`screenshot ${s.file}`); return null; }
  }
  if (layout.files.length > caps.game.max_files) { tooBig("game files"); return null; }
  if (layout.totalBytes > caps.game.max_bytes) { tooBig("game bytes"); return null; }
  if (layout.longestPathBytes > caps.game.path_max_bytes) { tooBig("game path"); return null; }
  return { text, screenshots: shots, game: { source_dir: gameDir, file_count: layout.files.length, total_bytes: layout.totalBytes, files: layout.files } };
}

const CAPS: Caps = { text_max_bytes: 163_840, screenshots: { max_count: 4, max_bytes_each: 262_144 }, game: { max_files: 993, max_bytes: 50_331_648, path_max_bytes: 1_000 } };
const TEXT: DossierText = {
  summary: "POPWORD is a two-minute word game on a 4x4 letter grid that refills from above every time you pop a word. The board never dies: every pop rains fresh letters in, so a round is one endless chain. Chain pops within four seconds to raise a combo multiplier up to x5, spell longer words to multiply their letter values, and spend three shuffles when the grid turns hostile.",
  controls: "Tap or click neighbouring tiles (diagonals count) to spell a word of 3+ letters; tap the last tile again to step back. POP IT! bursts the word, CLEAR empties the tray, SHUFFLE deals a fresh grid. Keyboard: type letters to extend the path, Enter pops, Backspace steps back, Escape clears. Sound toggle in the header.",
  goal: "Score as much as possible in 120 seconds. The grid refills after every pop, so there is always another word — the game is a speed chain, not a search for the one perfect word.",
  scoring: "A word scores the sum of its letter values (common letters 1, rare letters up to 8) multiplied by (length - 2), then multiplied by the current combo (x1 to x5). The combo rises with every pop inside a 4-second window and resets when the window drains.",
  tips: [
    "Short words are combo fuel: pop a quick 3-letter word to keep the multiplier alive while you hunt a long one.",
    "Watch the fresh letters as they rain in — a refill often completes the word you were already tracing.",
    "Spend shuffles early rather than burning 20 seconds on a dead grid.",
    "Vowels cluster value: high letters (Q, Z, J, X) are worth 8 — build around them when they land.",
    "The tray shows the live score of the word you are tracing, combo included.",
  ],
};

async function main(): Promise<void> {
  try {
    assert(OUT && OUT.length > 0, "no output dir");
    mkdirSync(OUT, { recursive: true });
    cpSync("game", join(OUT, "game"), { recursive: true });
    cpSync(SHOTS, join(OUT, "screenshots"), { recursive: true });
    const shotsFile = readJson<ShotsFile>(join(SHOTS, "shots.json"));
    const layout: GameLayout = { files: [], totalBytes: 0, longestPathBytes: 0 };
    walkGame("game", "", layout);
    const dossier = buildDossier("game", CAPS, TEXT, shotsFile.shots, layout);
    if (!dossier) return refuse("dossier too big");
    writeFileSync(join(OUT, "popword.json"), JSON.stringify(manifest, null, 2));
    writeFileSync(join(OUT, "dossier.json"), JSON.stringify(dossier, null, 2));
  } catch (e) {
    refuse(`error: ${(e as Error).message}`);
  }
}

await main();
