# Plan: Tetris (tetris-002)

Seed: ../spec.md

- [ ] Initialize npm project with `npm start` wired to run the game
  - [x] index.js is a two-line stub; `npm start` prints 'not yet implemented' instead of running Tetris
  - [x] no Tetris model or rendering code exists to manually test against the spec's acceptance
  - [x] plan's manual-run verification step cannot pass against the current work
  - [x] index.js exports nothing and runs run() on import, so pure helpers (makeBoard, cellsOf, collides, lockPiece, clearLines, LINE_SCORES, PIECES) can't be unit-tested; add module.exports and gate run() behind require.main === module
  - [x] randomPiece() uses Math.random() with no injectable RNG, making spawn/next-piece behavior non-deterministic to test
  - [x] gravity uses setInterval directly with no injectable clock or exposed tick(), so timing-driven behavior can't be tested without real time
  - [x] game state lives entirely inside run()'s closure with no handle returned, so integration-style scenarios (drop, line clear, score, game over) can't be driven from a test
  - [x] the seed's 24-row display budget is only asserted by a comment; expose the computed total height (or a layout object) so a test can assert it
  - [x] no test script in package.json and no tests exist; plan's only verification is a manual npm start
- [ ] Add a terminal rendering/input library (e.g. blessed or neo-blessed) as a dependency
- [ ] Implement core Tetris model: 10x20 board, 7 tetrominoes, spawn, gravity, line clears, scoring, game over
- [ ] Implement input handling: left/right/down, rotate, hard drop, quit
- [ ] Implement terminal rendering: board, next piece, score, controls, borders, game-over message, all within 24 rows
- [ ] Manual run of `npm start`: verify gameplay, controls, scoring, game-over, and 24-row display budget
