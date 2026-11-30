# Plan: Terminal Tetris

Seed: ../spec.md — Build a terminal Tetris started with `npm start`, with
the full display (board, score, controls, borders, game-over messages)
fitting within 24 terminal rows.

- [x] Set up Node project
    - [x] Create `package.json` with `start` script running `node index.js`
    - [x] Pick and install a terminal rendering/input package (e.g. blessed or neo-blessed)
    - [x] Add a `.gitignore` for `node_modules`
    - [x] Verify `npm install` completes without errors
- [ ] Implement board and piece model
    - [ ] Define the 7 tetromino shapes and their rotations
    - [ ] Implement a 10-wide board grid with spawn, move, rotate, and collision checks
    - [ ] Implement line-clear detection and scoring
    - [ ] Add a unit test or script that exercises collisions, rotation, and line clears
- [ ] Implement terminal rendering within 24 rows
    - [ ] Render board, current piece, score, controls, and borders
    - [ ] Confirm total rendered height is ≤ 24 rows (automated check or snapshot test)
    - [ ] Render a game-over message inside the same 24-row budget
- [ ] Implement game loop and controls
    - [ ] Gravity tick that drops the active piece on an interval
    - [ ] Keyboard handling for left, right, rotate, soft drop, and quit
    - [ ] Lock piece on landing, clear lines, spawn next piece, detect game over
- [ ] Verify `npm start` runs
    - [ ] Smoke-test that `npm start` boots the game without crashing (headless or short-timeout run)
    - [ ] Document controls briefly in a `README.md`
