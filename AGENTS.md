# AGENTS.md

Pac-Man clone in vanilla JS/HTML/CSS. No package manager, bundler, tests, linter, or CI.

## Running / verifying

- No build step. Open `src/index.html` directly in a browser (optionally serve `src/` statically) and play it.
- There is no automated verification. After changes, load the page and confirm: no console errors, dots disappear, score/lives update, ghosts move, overlay shows win/lose.

## Architecture

- Classic `<script>` tags, **not** ES modules. Files share state through `window` globals (`MAZE`, `createGame`, `update`, `draw`, `DIRS`, ...).
- Load order in `src/index.html` matters: `maze.js` → `game.js` → `render.js` → `main.js`. Add any new file as a `<script>` in dependency order; do not introduce `import`/`export`.
- `src/js/maze.js`: pristine maze source. `MAZE` is defined once from `MAZE_STR` and must never be mutated — `createGame()` copies it into `game.grid` so eating dots and restarts stay clean.
- `src/js/game.js`: state + rules. `createGame()` builds a fresh game; `update(game)` mutates it in place and sets `state` to `'won'`/`'lost'`.
- `src/js/render.js`: pure drawing from `game.grid` (not `MAZE`) and actor positions.
- `src/js/main.js`: owns `requestAnimationFrame`, keyboard input, and overlay/state transitions. Game states: `'start'`, `'playing'`, `'won'`, `'lost'`.

## Maze / movement model

- Grid is 28×31 cells, origin top-left, `TILE = 20`. Canvas is `560×620` (`28*20`, `31*20`) set in `src/index.html` and `#game-wrap` in `src/css/style.css` — update all three if the maze size changes.
- Tile codes: `0` empty, `1` wall, `2` dot, `3` pen door (blocks Pac-Man, not ghosts).
- Positions are fractional cell coordinates. Actors may only turn/decide at cell centers, detected with `aligned()` (tolerance `1e-3`).
- Speeds are cells-per-frame: Pac-Man `0.125` (aligns every 8 frames), ghosts `0.1` (every 10 frames). Keep these reciprocals-friendly when tuning, or alignment logic breaks.
- Tunnel row is `TUNNEL_ROW = 14`; horizontal wrap happens there.
- Tile legend and coordinates are documented at the top of `src/js/maze.js` and `src/js/game.js`.

## Conventions!!!

- Comments, UI text, README, and specs are in **Spanish**. Keep new text consistent (the `/spec` flow also mirrors the prompt language).
- Style uses `function` declarations, `const`/`let`, and spaced parens/arrays (e.g. `grid[ y ][ x ]`, `( 'game' )`). Match surrounding code.

## Spec-driven workflow

- The repo uses the `spec` skill from `.agents/skills/spec/SKILL.md` (locked via `skills-lock.json`). Feature work should go through `/spec` first; it only writes a spec and must not write code.
- Specs live in `specs/NN-slug.md` (create `specs/` on first use, starting at `01-`). The skill reads `AGENTS.md` for project context, so keep this file accurate.
