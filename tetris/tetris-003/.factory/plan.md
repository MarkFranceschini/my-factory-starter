# Tetris plan

- [ ] Scaffold a Node project with `npm start` that prints a placeholder and exits cleanly
- [ ] Render a static 10x20 Tetris board with borders, score, and controls, all within 24 terminal rows
- [ ] Spawn and draw a single tetromino at the top of the board, with piece shapes for all 7 types
- [ ] Add gravity: the active piece drops one row per tick on a timed loop
- [ ] Lock the piece on landing and spawn the next one, with collision against floor and settled blocks
- [ ] Handle keyboard input for left, right, soft drop, rotate, and quit (raw mode, no Enter)
- [ ] Clear completed lines and update the score display
- [ ] Detect game over when a new piece cannot spawn, show a game-over message within the 24-row budget, and exit on quit
