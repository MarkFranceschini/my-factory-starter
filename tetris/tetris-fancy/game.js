'use strict';

const blessed = require('blessed');
const audio   = require('./audio');

// ── Constants ──────────────────────────────────────────────────────────────────
const BOARD_COLS  = 10;
const BOARD_ROWS  = 20;
const CELL_W      = 2;   // each board cell rendered as 2 chars

// Layout (all within 24 terminal rows)
//   rows  1-22  : board (1 border + 20 cells + 1 border)  &  info panel
//   rows 23-24  : controls bar
const BOARD_DISPLAY_W = BOARD_COLS * CELL_W + 2;   // 22
const BOARD_DISPLAY_H = BOARD_ROWS + 2;             // 22
const INFO_W          = 18;
const TOTAL_W         = BOARD_DISPLAY_W + INFO_W;  // 40

// ── Tetrominoes ───────────────────────────────────────────────────────────────
// Each piece is an array of rotations; each rotation is an array of [row, col] offsets.
// Color ids 1-7 match cellColor().
const PIECES = [
  // 1 – I (cyan)
  {
    color: 1,
    rotations: [
      [[0,0],[0,1],[0,2],[0,3]],
      [[0,0],[1,0],[2,0],[3,0]],
      [[0,0],[0,1],[0,2],[0,3]],
      [[0,0],[1,0],[2,0],[3,0]],
    ],
  },
  // 2 – J (blue)
  {
    color: 2,
    rotations: [
      [[0,0],[1,0],[1,1],[1,2]],
      [[0,0],[0,1],[1,0],[2,0]],
      [[0,0],[0,1],[0,2],[1,2]],
      [[0,1],[1,1],[2,0],[2,1]],
    ],
  },
  // 3 – L (magenta)
  {
    color: 3,
    rotations: [
      [[0,2],[1,0],[1,1],[1,2]],
      [[0,0],[1,0],[2,0],[2,1]],
      [[0,0],[0,1],[0,2],[1,0]],
      [[0,0],[0,1],[1,1],[2,1]],
    ],
  },
  // 4 – O (yellow)
  {
    color: 4,
    rotations: [
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
    ],
  },
  // 5 – S (green)
  {
    color: 5,
    rotations: [
      [[0,1],[0,2],[1,0],[1,1]],
      [[0,0],[1,0],[1,1],[2,1]],
      [[0,1],[0,2],[1,0],[1,1]],
      [[0,0],[1,0],[1,1],[2,1]],
    ],
  },
  // 6 – T (red)
  {
    color: 6,
    rotations: [
      [[0,0],[0,1],[0,2],[1,1]],
      [[0,0],[1,0],[1,1],[2,0]],
      [[0,1],[1,0],[1,1],[1,2]],
      [[0,1],[1,0],[1,1],[2,1]],
    ],
  },
  // 7 – Z (white)
  {
    color: 7,
    rotations: [
      [[0,0],[0,1],[1,1],[1,2]],
      [[0,1],[1,0],[1,1],[2,0]],
      [[0,0],[0,1],[1,1],[1,2]],
      [[0,1],[1,0],[1,1],[2,0]],
    ],
  },
];

/**
 * Return the absolute [row, col] cells occupied by a piece.
 */
function pieceCells(pieceIdx, rotation, row, col) {
  return PIECES[pieceIdx].rotations[rotation].map(([dr, dc]) => [row + dr, col + dc]);
}

// ── Game state ─────────────────────────────────────────────────────────────────
const state = {
  board:    Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(0)),
  score:    0,
  level:    1,
  lines:    0,
  // Active piece
  piece:    0,              // index into PIECES
  rotation: 0,
  pieceRow: 0,
  pieceCol: 3,
  // Next piece
  nextPiece: 0,
  // Game flags
  paused:   false,
  gameOver: false,
  // Flash animation
  flashRows:    [],   // row indices currently flashing
  flashFrame:   0,    // current flash frame counter
  flashTimer:   null, // setInterval handle during flash
};

/** Return a random piece index. */
function randomPiece() {
  return Math.floor(Math.random() * PIECES.length);
}

/** Spawn piece index i at the top. */
function spawnPiece(i) {
  state.piece    = i;
  state.rotation = 0;
  state.pieceRow = 0;
  state.pieceCol = Math.floor((BOARD_COLS - 4) / 2); // centre
}

/** Check if position (pieceIdx, rotation, row, col) is valid (no collision). */
function isValid(pieceIdx, rotation, row, col) {
  const cells = pieceCells(pieceIdx, rotation, row, col);
  for (const [r, c] of cells) {
    if (r < 0 || r >= BOARD_ROWS || c < 0 || c >= BOARD_COLS) return false;
    if (state.board[r][c] !== 0) return false;
  }
  return true;
}

/** Lock the active piece into the board. */
function lockPiece() {
  const cells = pieceCells(state.piece, state.rotation, state.pieceRow, state.pieceCol);
  const color = PIECES[state.piece].color;
  for (const [r, c] of cells) {
    if (r >= 0 && r < BOARD_ROWS && c >= 0 && c < BOARD_COLS) {
      state.board[r][c] = color;
    }
  }
}

/**
 * Scan the board for complete rows and return their indices.
 */
function findFullRows() {
  const full = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    if (state.board[r].every(c => c !== 0)) full.push(r);
  }
  return full;
}

/**
 * Actually remove the given full row indices and award score.
 */
function commitClear(full) {
  if (full.length === 0) return;

  // Remove full rows from the board and add blank rows at the top
  // Iterate in reverse so splice indices remain correct
  for (let i = full.length - 1; i >= 0; i--) {
    state.board.splice(full[i], 1);
    state.board.unshift(Array(BOARD_COLS).fill(0));
  }

  // Scoring (classic Nintendo scoring)
  const pointsTable = [0, 100, 300, 500, 800];
  const pts = (pointsTable[full.length] || 800) * state.level;
  state.score += pts;
  state.lines += full.length;

  // Level up every 10 lines
  const newLevel = Math.floor(state.lines / 10) + 1;
  if (newLevel !== state.level) {
    state.level = newLevel;
    startGravity();
  }
}

/**
 * Start a flash animation on the given full rows, then call onDone().
 */
const FLASH_FRAMES = 6;   // number of alternating frames
const FLASH_INTERVAL = 60; // ms per frame

function startFlash(fullRows, onDone) {
  state.flashRows  = fullRows;
  state.flashFrame = 0;
  if (state.flashTimer) clearInterval(state.flashTimer);
  state.flashTimer = setInterval(() => {
    state.flashFrame++;
    if (state.flashFrame >= FLASH_FRAMES) {
      clearInterval(state.flashTimer);
      state.flashTimer = null;
      state.flashRows  = [];
      onDone();
    } else {
      render();
    }
  }, FLASH_INTERVAL);
  render(); // show first flash frame immediately
}

/**
 * Scan the board for complete rows, remove them, award score, update level.
 * Returns the number of rows cleared (synchronously; use startFlash for animation).
 */
function clearRows() {
  const full = findFullRows();
  if (full.length === 0) return 0;
  commitClear(full);
  return full.length;
}

/** Advance one gravity tick: move piece down or lock it. */
function tick() {
  if (state.paused || state.gameOver || state.flashTimer) return;

  const nextRow = state.pieceRow + 1;
  if (isValid(state.piece, state.rotation, nextRow, state.pieceCol)) {
    state.pieceRow = nextRow;
    render();
  } else {
    // Lock piece
    lockPiece();
    audio.sfxLock();
    const full = findFullRows();
    if (full.length > 0) {
      // Pause gravity during flash
      clearInterval(gravityTimer);
      gravityTimer = null;
      startFlash(full, () => {
        commitClear(full);
        audio.sfxClear();
        spawnPiece(state.nextPiece);
        state.nextPiece = randomPiece();
        if (!isValid(state.piece, state.rotation, state.pieceRow, state.pieceCol)) {
          state.gameOver = true;
          audio.stopMusic();
          audio.sfxGameOver();
        }
        startGravity();
        render();
      });
    } else {
      spawnPiece(state.nextPiece);
      state.nextPiece = randomPiece();
      if (!isValid(state.piece, state.rotation, state.pieceRow, state.pieceCol)) {
        state.gameOver = true;
        audio.stopMusic();
        audio.sfxGameOver();
      }
      render();
    }
  }
}

/** Gravity interval handle. */
let gravityTimer = null;

function gravityInterval() {
  return Math.max(100, 800 - (state.level - 1) * 70);
}

function startGravity() {
  if (gravityTimer) clearInterval(gravityTimer);
  gravityTimer = setInterval(tick, gravityInterval());
}

/** Reset all game state and restart. */
function restartGame() {
  if (gravityTimer) clearInterval(gravityTimer);
  if (state.flashTimer) clearInterval(state.flashTimer);
  state.board    = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(0));
  state.score    = 0;
  state.level    = 1;
  state.lines    = 0;
  state.paused   = false;
  state.gameOver = false;
  state.flashRows  = [];
  state.flashFrame = 0;
  state.flashTimer = null;
  gravityTimer = null;
  state.nextPiece = randomPiece();
  spawnPiece(randomPiece());
  startGravity();
  audio.startMusic();
  if (gameOverBox) gameOverBox.hide();
  render();
}

// ── Blessed screen ─────────────────────────────────────────────────────────────
const screen = blessed.screen({
  smartCSR:    true,
  title:       'Fancy Tetris',
  fullUnicode: true,
  warnings:    false,
});

// ── Board box ──────────────────────────────────────────────────────────────────
const boardBox = blessed.box({
  parent: screen,
  top:    0,
  left:   0,
  width:  BOARD_DISPLAY_W,   // 22
  height: BOARD_DISPLAY_H,   // 22
  border: { type: 'line' },
  style:  { border: { fg: 'white' } },
  tags:   true,
});

// ── Info panel ─────────────────────────────────────────────────────────────────
const infoBox = blessed.box({
  parent: screen,
  top:    0,
  left:   BOARD_DISPLAY_W,
  width:  INFO_W,
  height: BOARD_DISPLAY_H,   // 22
  border: { type: 'line' },
  style:  { border: { fg: 'cyan' } },
  tags:   true,
});

// ── Game-over overlay ────────────────────────────────────────────────────────
let gameOverBox = null;

function createGameOverBox() {
  if (gameOverBox) { gameOverBox.destroy(); gameOverBox = null; }
  gameOverBox = blessed.box({
    parent:  screen,
    top:     'center',
    left:    'center',
    width:   22,
    height:  7,
    border:  { type: 'line' },
    style:   { border: { fg: 'red' }, bg: 'black' },
    tags:    true,
    content: [
      '',
      '{center}{bold}{red-fg}  GAME OVER  {/red-fg}{/bold}{/center}',
      '',
      `{center}{yellow-fg}Score: ${state.score}{/yellow-fg}{/center}`,
      '',
      '{center}{white-fg}Press {bold}R{/bold} to restart{/white-fg}{/center}',
      '',
    ].join('\n'),
  });
  screen.render();
}

// ── Controls bar (rows 23-24) ──────────────────────────────────────────────────
const controlsBox = blessed.box({
  parent:  screen,
  top:     BOARD_DISPLAY_H,  // 22  → 0-indexed row 22 = terminal row 23
  left:    0,
  width:   TOTAL_W,
  height:  2,
  tags:    true,
  style:   { fg: 'yellow' },
});

// ── Rendering helpers ──────────────────────────────────────────────────────────

/**
 * Render the board cells inside boardBox.
 * state.board[r][c] === 0 → empty dot, otherwise color id.
 */
function renderBoard() {
  // Build a view of the board with the active piece overlaid
  const view = state.board.map(row => row.slice());
  const cells = pieceCells(state.piece, state.rotation, state.pieceRow, state.pieceCol);
  const color = PIECES[state.piece].color;
  for (const [r, c] of cells) {
    if (r >= 0 && r < BOARD_ROWS && c >= 0 && c < BOARD_COLS) {
      view[r][c] = color;
    }
  }

  // Determine which rows are currently flashing (and whether this is a bright frame)
  const flashSet  = new Set(state.flashRows);
  const flashBright = state.flashFrame % 2 === 0; // even frames = bright

  const lines = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    let line = '';
    if (flashSet.has(r)) {
      // Flash row: alternate between white and blank
      const bg = flashBright ? 'white' : 'black';
      const fg = flashBright ? 'black' : 'white';
      for (let c = 0; c < BOARD_COLS; c++) {
        line += `{${bg}-bg}{${fg}-fg}▓▓{/${fg}-fg}{/${bg}-bg}`;
      }
    } else {
      for (let c = 0; c < BOARD_COLS; c++) {
        const cell = view[r][c];
        if (cell === 0) {
          line += '{gray-fg}··{/gray-fg}';
        } else {
          line += `{${cellColor(cell)}-bg}  {/${cellColor(cell)}-bg}`;
        }
      }
    }
    lines.push(line);
  }
  let content = lines.join('\n');
  if (state.gameOver) {
    // Show game-over overlay if not already showing
    if (!gameOverBox || !gameOverBox.visible) {
      createGameOverBox();
    }
  }
  boardBox.setContent(content);
}

/**
 * Map color id → blessed color name.
 * ids 1-7 correspond to the seven tetrominoes.
 */
function cellColor(id) {
  return ['', 'cyan', 'blue', 'magenta', 'yellow', 'green', 'red', 'white'][id] || 'white';
}

/**
 * Build a 4×4 grid showing the next piece.
 */
function renderNextPiece() {
  const grid = Array.from({ length: 4 }, () => Array(4).fill(0));
  const piece = PIECES[state.nextPiece];
  for (const [dr, dc] of piece.rotations[0]) {
    if (dr < 4 && dc < 4) grid[dr][dc] = piece.color;
  }
  return grid.map(row => {
    let line = ' ';
    for (let c = 0; c < 4; c++) {
      const cell = row[c];
      if (cell === 0) {
        line += '{gray-fg}··{/gray-fg}';
      } else {
        line += `{${cellColor(cell)}-bg}  {/${cellColor(cell)}-bg}`;
      }
    }
    return line;
  });
}

/**
 * Render the info panel: score, level, lines, next-piece preview.
 */
function renderInfo() {
  const nextGrid = renderNextPiece();
  const lines = [
    '',
    ' {bold}{cyan-fg}SCORE{/cyan-fg}{/bold}',
    ` {yellow-fg}${String(state.score).padStart(8)}{/yellow-fg}`,
    '',
    ' {bold}{cyan-fg}LEVEL{/cyan-fg}{/bold}',
    ` {yellow-fg}${String(state.level).padStart(8)}{/yellow-fg}`,
    '',
    ' {bold}{cyan-fg}LINES{/cyan-fg}{/bold}',
    ` {yellow-fg}${String(state.lines).padStart(8)}{/yellow-fg}`,
    '',
    ' {bold}{cyan-fg}NEXT{/cyan-fg}{/bold}',
    '',
    ...nextGrid,
    '',
    ' {gray-fg}←→  move{/gray-fg}',
    ' {gray-fg}↑   rotate{/gray-fg}',
    ' {gray-fg}↓   soft drop{/gray-fg}',
    ' {gray-fg}Spc hard drop{/gray-fg}',
  ];
  infoBox.setContent(lines.join('\n'));
}

/**
 * Render the controls bar at the bottom.
 */
function renderControls() {
  controlsBox.setContent(
    ' {bold}←{/bold}/{bold}→{/bold} Move  ' +
    '{bold}↑{/bold} Rotate  ' +
    '{bold}↓{/bold} Soft Drop  ' +
    '{bold}Spc{/bold} Hard Drop  ' +
    '{bold}P{/bold} Pause  ' +
    '{bold}Q{/bold} Quit'
  );
}

/** Full re-render. */
function render() {
  renderBoard();
  renderInfo();
  renderControls();
  screen.render();
}

// ── Input ──────────────────────────────────────────────────────────────────────

/** Move the active piece left or right by dc. */
function moveHoriz(dc) {
  if (state.paused || state.gameOver || state.flashTimer) return;
  const newCol = state.pieceCol + dc;
  if (isValid(state.piece, state.rotation, state.pieceRow, newCol)) {
    state.pieceCol = newCol;
    audio.sfxMove();
    render();
  }
}

/** Rotate the active piece (clockwise). */
function rotate() {
  if (state.paused || state.gameOver || state.flashTimer) return;
  const newRot = (state.rotation + 1) % 4;
  // Try the rotation, then try wall-kick offsets
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (isValid(state.piece, newRot, state.pieceRow, state.pieceCol + kick)) {
      state.rotation = newRot;
      state.pieceCol += kick;
      audio.sfxRotate();
      render();
      return;
    }
  }
}

/** Soft-drop: move down one row (scores 1 point). */
function softDrop() {
  if (state.paused || state.gameOver || state.flashTimer) return;
  const nextRow = state.pieceRow + 1;
  if (isValid(state.piece, state.rotation, nextRow, state.pieceCol)) {
    state.pieceRow = nextRow;
    state.score += 1;
    render();
  }
}

/** Hard-drop: drop piece to the lowest valid row (scores 2 per row). */
function hardDrop() {
  if (state.paused || state.gameOver || state.flashTimer) return;
  let dropped = 0;
  while (isValid(state.piece, state.rotation, state.pieceRow + 1, state.pieceCol)) {
    state.pieceRow++;
    dropped++;
  }
  state.score += dropped * 2;
  // Lock piece
  lockPiece();
  audio.sfxLock();
  const full = findFullRows();
  if (full.length > 0) {
    clearInterval(gravityTimer);
    gravityTimer = null;
    startFlash(full, () => {
      commitClear(full);
      audio.sfxClear();
      spawnPiece(state.nextPiece);
      state.nextPiece = randomPiece();
      if (!isValid(state.piece, state.rotation, state.pieceRow, state.pieceCol)) {
        state.gameOver = true;
        audio.stopMusic();
        audio.sfxGameOver();
      }
      startGravity();
      render();
    });
  } else {
    spawnPiece(state.nextPiece);
    state.nextPiece = randomPiece();
    if (!isValid(state.piece, state.rotation, state.pieceRow, state.pieceCol)) {
      state.gameOver = true;
      audio.stopMusic();
      audio.sfxGameOver();
    }
    render();
  }
}

/** Toggle pause. */
function togglePause() {
  state.paused = !state.paused;
  if (state.paused) {
    clearInterval(gravityTimer);
    gravityTimer = null;
    audio.pauseMusic();
  } else {
    startGravity();
    audio.startMusic();
  }
  render();
}

screen.key(['q', 'Q', 'C-c'], () => {
  if (gravityTimer) clearInterval(gravityTimer);
  audio.stopMusic();
  screen.destroy();
  process.exit(0);
});

screen.key(['left'],  () => moveHoriz(-1));
screen.key(['right'], () => moveHoriz(1));
screen.key(['up'],    () => rotate());
screen.key(['down'],  () => softDrop());
screen.key(['space'], () => hardDrop());
screen.key(['p', 'P'], () => togglePause());
screen.key(['r', 'R'], () => { if (state.gameOver) restartGame(); });

// ── Boot ───────────────────────────────────────────────────────────────────────
// Spawn the first piece and prepare next
state.nextPiece = randomPiece();
spawnPiece(randomPiece());
startGravity();
audio.startMusic();
render();
