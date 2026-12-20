# AGENTS.md

## Project snapshot
- Browser space-shooter game using vanilla HTML5 Canvas + ES6 JavaScript; no frameworks, build, test, lint or CI config.
- Run: open `index.html` (loads `powers.js`, `levels/level1.js`, `levels/level2.js`, then `index.js`).
- `index.js` is the engine: input/settings, menu, player, powers, bullets, particles, HUD/fuse, level registry consumer, and the `api` object passed to level scripts.
- Each level lives in its own script under `levels/` and registers itself in `window.GameLevels` (`id`, `name`, `unlocked`, `reset`, `update`, `collisions`, `draw`, optional `background`, `onScore`, `nextBossPhase`).
  - `levels/level1.js`: Pirata Espacial (asteroids, satellites, worms, enemy ships, pirate ship -> skeleton moon boss).
  - `levels/level2.js`: Marino Espacial (sharks charge, octopuses grab/slow, orcas chase; penguin with eyepatch/mustache -> seahorse with 2 water cannons boss).
- `powers.js` is a separate global module (`window.GamePowers`) for drops/abilities.

## Constraints (from README.md)
- No frameworks/runtime dependencies (no React, Node, Bun). Keep implementation browser-native.
- Keep important code commented/documented; write files as UTF-8.
- Implement the README spec before adding extras: `W/A/S/D` movement; 3 lives with temporary invincibility/blink on respawn; satellites speed up every 300 points; use the scoring values defined in `README.md`.

## Working notes
- Level-specific logic belongs in its `levels/levelN.js` script; use the `api` object in `index.js` (`addScore`, `damagePlayer`, `spawnParticleBurst`, `shootEnemy`, `maybeDrop`, `slowPlayer`, `clearSlow`, `isPlayerShielded`, etc.) instead of touching engine internals.
- Bosses are generic in the engine: put the boss on `state.boss` with `phase`/`maxPhase`, `hp`/`maxHp`, `r`, `score`, `contactDmg`, `barColor`; the engine draws the bar, handles bullet hits and calls `nextBossPhase(api)` between phases.
- Avoid PowerShell `Get-Content`/`Set-Content` round-trips on UTF-8 files without explicit `-Encoding UTF8` (it can corrupt accents/arrows).
