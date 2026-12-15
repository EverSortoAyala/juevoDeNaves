# AGENTS.md

## Project snapshot
- Spec-only repo today: `README.md` is the only file (no source, manifests, build/test/lint/CI config).
- Target project (per `README.md`): browser space-shooter game using vanilla HTML5 Canvas + ES6 JavaScript.

## Constraints (from README.md)
- No frameworks/runtime dependencies (no React, Node, Bun). Keep implementation browser-native.
- Put game logic in a JavaScript file; comment/document only the important parts.
- Implement the README spec before adding extras: `W/A/S/D` movement; 3 lives with temporary invincibility/blink on respawn; asteroids/satellites/space worms/enemy ships; asteroids split into smaller fragments; explosion particles; satellites move linearly and speed up every 300 points; use the scoring values defined in `README.md`.

## Working notes
- Run/entrypoint is underspecified: README says “Ejecutar index.js” but no HTML entrypoint exists. Confirm intended run flow before adding tooling (likely create `index.html` that loads the JS).
- `README.md` contains mojibake (encoding artifacts); preserve meaning and write/edit files as UTF-8.
