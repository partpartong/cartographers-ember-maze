# cartographers-ember-maze
[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/partpartong/cartographers-ember-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/partpartong/cartographers-ember-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Cartographer's Ember** — a maze game about drawing the map yourself. You are a
lantern cartographer lowered into a sunken vault. The corridors are dark, the
water is rising in your imagination, and the only way out is the green **EXIT**
gate — locked until you recover the **3 Survey Seals** hidden in the vault.

## How it plays

- 🗺 **The map fills in as you walk.** The Cartographer's Map panel starts as
  fog; every corridor you explore is charted permanently, with your ember dot,
  charted seals and the charted EXIT gate marked on it.
- ✦ **3 Survey Seals unlock the exit.** Each seal is worth +250. The gate shows
  🔒 LOCKED until all three are banked, then glows green: EXIT OPEN.
- ⏱ **Every run is timed and counted.** Big HUD readouts track TIMER, STEPS,
  SCORE, VAULT LEVEL and SEALS x/3. Finish fast in few steps for a ★★★ rating
  plus time and step bonuses.
- 👻 **Patrol wisps steal time.** They glide along patrol routes through the
  corridors; getting caught costs +5 seconds and knocks you back to your last
  safe cell, screen shaking.
- 🌵 **Thorn snares punish wrong turns** (+3 seconds and a limp), so mark dead
  ends with **chalk ✕** (C or right-click a cell — the mark shows on your map).
- 🔥 **Flares change your route.** Press F to burn one of 3 flares: ember light
  floods a wide radius for 4 seconds and charts that whole area on your map.
- 👣 **Move** with WASD / arrow keys / clicking a corridor, hold **Shift** to
  sprint on a stamina bar. Movement glides smoothly cell to cell.
- 🏛 **Deeper vaults** are procedurally generated larger each level (recursive
  backtracker plus carved loops), with more wisps and thorns. Add `?seed=123`
  to the URL to replay or share an exact vault.
- 🔊 WebAudio sound effects (footsteps, seal chime, wisp hit, win arpeggio) —
  no audio files, no libraries, no network. Pure Canvas 2D.

## Run it

Build the make.fun output (game + screenshots + dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Or just play it — serve the `game/` folder with any static server:

```sh
python3 -m http.server 8000 --directory game
# then open http://localhost:8000/  (try ?seed=7)
```

## Layout

- `main.ts` — Node 22 entrypoint; copies `game/` + `screenshots/` to the output
  dir and writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/src/maze-gen.js` — procedural vaults, seal/exit/thorn/wisp placement.
- `game/src/render.js` — maze, lantern light, HUD, fog-of-war minimap.
- `game/src/main.js` — game loop, movement, wisps, tools, screens.
- `game/src/input.js`, `game/src/audio.js`, `game/src/random.js`,
  `game/src/config.js`, `game/src/shots.js` — input, synth audio, seeded RNG,
  tuning, screenshot staging (`?shot=cover|map|flare|win&seed=7`).

<sub>Entered on [make.fun](https://make.fun/?ref=z9rvw19w&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
