[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/c6mnxczqw8-beep/makefun-wordgame-20261203/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/c6mnxczqw8-beep/makefun-wordgame-20261203/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# POPWORD — the word grid that never dies

An original browser word game built for the make.fun bounty
"Build a Word Game People Want to Play".

![POPWORD title screen](screenshots/1-title.jpg)

## The game

A 4×4 grid of letter tiles. Tap neighbouring tiles (diagonals
count) to spell a word of 3+ letters, hit **POP IT!**, and the
tiles burst — fresh letters rain in from the top, so **the board
never dies**: every word you pop refills the grid, and a
two-minute round becomes one endless chain.

- **Combos** — pop another word within 4 seconds to raise the
  multiplier, up to ×5; let the bar drain and it resets.
- **Scoring** — letter values (1 for common letters, 8 for Q/Z/J/X)
  summed, multiplied by (word length − 2), then by the combo.
- **Shuffles** — 3 per game for when the grid turns hostile.
- **Controls** — pointer or keyboard (type to trace, Enter pops,
  Backspace steps back, Escape clears), WebAudio bleeps with a
  mute toggle, and a built-in 2,621-word dictionary.

## Layout

- `main.ts` — the make.fun dossier builder (refuses cleanly when
  anything is missing or oversized).
- `game/index.html` — the whole game page and styling.
- `game/src/words.js` — the dictionary, letter values and tile bag.
- `game/src/board.js` — the grid model: seeded draws, neighbour
  rules, gravity refill after a pop.
- `game/src/main.js` — rendering, input, timer, combo and sound.
- `screenshots/` — four staged scenes from the real game
  (`?shot=title|play|combo|end&seed=N` on the game page).

## License

MIT
