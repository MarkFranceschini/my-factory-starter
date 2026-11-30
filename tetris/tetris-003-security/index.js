'use strict';

// Terminal Tetris entry point.
//
// Wires the board/piece model to a blessed screen, drives gravity on a
// timer, and handles keyboard input (left/right/rotate/soft drop/hard
// drop/quit). Rendering is delegated to src/render.js so the layout
// fits within 24 terminal rows.

const blessed = require('blessed');

const {
  WIDTH,
  HEIGHT,
  emptyGrid,
  spawnPiece,
  move,
  rotate,
  lockPiece,
  clearLines,
  scoreForLines,
  randomPieceType,
  collides,
} = require('./src/board');
const { render } = require('./src/render');

function createInitialState() {
  const grid = emptyGrid(WIDTH, HEIGHT);
  const type = randomPieceType();
  const nextType = randomPieceType();
  const piece = spawnPiece(type, WIDTH);
  return {
    grid,
    piece,
    nextType,
    score: 0,
    lines: 0,
    level: 1,
    gameOver: false,
  };
}

function spawnNext(state) {
  const piece = spawnPiece(state.nextType, WIDTH);
  state.piece = piece;
  state.nextType = randomPieceType();
  if (collides(state.grid, piece, WIDTH, HEIGHT)) {
    state.gameOver = true;
    state.piece = null;
  }
}

function softDrop(state) {
  if (state.gameOver || !state.piece) return false;
  const moved = move(state.grid, state.piece, 1, 0, WIDTH, HEIGHT);
  if (moved) {
    state.piece = moved;
    return true;
  }
  // Lock and advance.
  lockPiece(state.grid, state.piece);
  const cleared = clearLines(state.grid, WIDTH);
  if (cleared > 0) {
    state.lines += cleared;
    state.score += scoreForLines(cleared, state.level);
    state.level = 1 + Math.floor(state.lines / 10);
  }
  spawnNext(state);
  return false;
}

function hardDrop(state) {
  if (state.gameOver || !state.piece) return;
  // Drop until it can't move; the next softDrop call locks.
  // Reward hard drops lightly (2 points per row).
  let rows = 0;
  while (true) {
    const next = move(state.grid, state.piece, 1, 0, WIDTH, HEIGHT);
    if (!next) break;
    state.piece = next;
    rows++;
  }
  state.score += rows * 2;
  softDrop(state);
}

function tickIntervalMs(level) {
  // Speed up with level; floor at 100ms.
  return Math.max(100, 600 - (level - 1) * 60);
}

function main() {
  const screen = blessed.screen({
    smartCSR: true,
    title: 'Tetris',
    fullUnicode: false,
  });

  const box = blessed.box({
    parent: screen,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    tags: false,
    style: { fg: 'white', bg: 'black' },
  });

  const state = createInitialState();

  function draw() {
    const lines = render(state);
    box.setContent(lines.join('\n'));
    screen.render();
  }

  let gravity = setInterval(gravityTick, tickIntervalMs(state.level));

  function resetGravity() {
    clearInterval(gravity);
    gravity = setInterval(gravityTick, tickIntervalMs(state.level));
  }

  function gravityTick() {
    if (state.gameOver) return;
    const prevLevel = state.level;
    softDrop(state);
    if (state.level !== prevLevel) resetGravity();
    draw();
  }

  function quit() {
    clearInterval(gravity);
    screen.destroy();
    process.exit(0);
  }

  screen.key(['q', 'C-c'], quit);

  screen.key('left', () => {
    if (state.gameOver || !state.piece) return;
    const m = move(state.grid, state.piece, 0, -1, WIDTH, HEIGHT);
    if (m) { state.piece = m; draw(); }
  });
  screen.key('right', () => {
    if (state.gameOver || !state.piece) return;
    const m = move(state.grid, state.piece, 0, 1, WIDTH, HEIGHT);
    if (m) { state.piece = m; draw(); }
  });
  screen.key('up', () => {
    if (state.gameOver || !state.piece) return;
    const r = rotate(state.grid, state.piece, 1, WIDTH, HEIGHT);
    if (r) { state.piece = r; draw(); }
  });
  screen.key('down', () => {
    if (state.gameOver) return;
    softDrop(state);
    draw();
  });
  screen.key('space', () => {
    if (state.gameOver) return;
    hardDrop(state);
    draw();
  });

  draw();
}

if (require.main === module) {
  main();
}

module.exports = {
  createInitialState,
  softDrop,
  hardDrop,
  spawnNext,
  tickIntervalMs,
};
