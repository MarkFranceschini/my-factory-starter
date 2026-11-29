# Plan: Tetris (tetris-002)

Seed: ../spec.md

- [ ] Initialize npm project with `npm start` wired to run the game
- [ ] Add a terminal rendering/input library (e.g. blessed or neo-blessed) as a dependency
- [ ] Implement core Tetris model: 10x20 board, 7 tetrominoes, spawn, gravity, line clears, scoring, game over
- [ ] Implement input handling: left/right/down, rotate, hard drop, quit
- [ ] Implement terminal rendering: board, next piece, score, controls, borders, game-over message, all within 24 rows
- [ ] Manual run of `npm start`: verify gameplay, controls, scoring, game-over, and 24-row display budget
