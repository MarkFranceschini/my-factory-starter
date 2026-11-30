# Plan

- [x] Initialize npm project with `npm start` entry point
  - [x] Create `package.json` with a `start` script
  - [x] Add a placeholder entry script that `npm start` runs without error
- [ ] Implement the Tetris board and piece model
  - [ ] Represent the playfield grid and the seven tetromino shapes
  - [ ] Support piece spawn, move, rotate, and lock with collision checks
  - [ ] Clear completed lines and update score
  - [ ] Add unit tests runnable via `npm test`
- [ ] Implement terminal rendering within 24 rows
  - [ ] Render board, score, controls, borders, and game-over message
  - [ ] Add a test or script that asserts rendered output is at most 24 rows
- [ ] Implement input and game loop
  - [ ] Read keyboard input for move, rotate, soft/hard drop, quit
  - [ ] Tick pieces downward on a timer and detect game over
  - [ ] Wire everything together so `npm start` launches the game
