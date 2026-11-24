// Tetris - Terminal Game
'use strict';

// ANSI helpers
const ESC = '\x1b[';
const clear = () => process.stdout.write('\x1b[2J');
const hide = () => process.stdout.write('\x1b[?25l');
const show = () => process.stdout.write('\x1b[?25h');
const move = (row, col) => process.stdout.write(`${ESC}${row};${col}H`);
const write = (s) => process.stdout.write(s);
const reset = '\x1b[0m';

// Board dimensions
const COLS = 10;
const ROWS = 20;

// Layout constants (1-indexed terminal rows/cols)
const BOARD_TOP = 1;       // row where top border is
const BOARD_LEFT = 1;      // col where left border is
// Each cell is 2 chars wide
const CELL_W = 2;
// Board inner width in chars: COLS * CELL_W = 20
const BOARD_INNER_W = COLS * CELL_W; // 20
// Side panel starts after board right border
const PANEL_LEFT = BOARD_LEFT + BOARD_INNER_W + 2; // col after board border = 23
const PANEL_W = 12; // inner width of side panel

// Preview box: 4 inner rows × 4 cells (8 chars wide), starting at panel row 8
// Panel left border '│' is at PANEL_LEFT - 1 = 22
// Preview inner cells start at PANEL_LEFT + 2 = 25 (after space + '│')
const PREVIEW_ROW_START = BOARD_TOP + 1 + 8; // term row of first inner preview row
const PREVIEW_COL_START = PANEL_LEFT + 2;    // term col of first preview cell

// Colors (background colors for cells)
const COLORS = {
  empty:  '\x1b[40m',   // black
  border: '\x1b[37m',   // white fg
  I: '\x1b[46m',        // cyan
  O: '\x1b[43m',        // yellow
  T: '\x1b[45m',        // magenta
  S: '\x1b[42m',        // green
  Z: '\x1b[41m',        // red
  J: '\x1b[34m\x1b[44m', // blue
  L: '\x1b[33m\x1b[103m', // orange (bright yellow bg)
};

// Tetromino definitions
// Each shape is an array of [row, col] offsets from the pivot
// Rotations are stored as arrays of 4 rotations
const TETROMINOES = {
  I: {
    color: 'I',
    rotations: [
      [[0,0],[0,1],[0,2],[0,3]],
      [[0,2],[1,2],[2,2],[3,2]],
      [[2,0],[2,1],[2,2],[2,3]],
      [[0,1],[1,1],[2,1],[3,1]],
    ],
  },
  O: {
    color: 'O',
    rotations: [
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
    ],
  },
  T: {
    color: 'T',
    rotations: [
      [[0,1],[1,0],[1,1],[1,2]],
      [[0,1],[1,1],[1,2],[2,1]],
      [[1,0],[1,1],[1,2],[2,1]],
      [[0,1],[1,0],[1,1],[2,1]],
    ],
  },
  S: {
    color: 'S',
    rotations: [
      [[0,1],[0,2],[1,0],[1,1]],
      [[0,1],[1,1],[1,2],[2,2]],
      [[1,1],[1,2],[2,0],[2,1]],
      [[0,0],[1,0],[1,1],[2,1]],
    ],
  },
  Z: {
    color: 'Z',
    rotations: [
      [[0,0],[0,1],[1,1],[1,2]],
      [[0,2],[1,1],[1,2],[2,1]],
      [[1,0],[1,1],[2,1],[2,2]],
      [[0,1],[1,0],[1,1],[2,0]],
    ],
  },
  J: {
    color: 'J',
    rotations: [
      [[0,0],[1,0],[1,1],[1,2]],
      [[0,1],[0,2],[1,1],[2,1]],
      [[1,0],[1,1],[1,2],[2,2]],
      [[0,1],[1,1],[2,0],[2,1]],
    ],
  },
  L: {
    color: 'L',
    rotations: [
      [[0,2],[1,0],[1,1],[1,2]],
      [[0,1],[1,1],[2,1],[2,2]],
      [[1,0],[1,1],[1,2],[2,0]],
      [[0,0],[0,1],[1,1],[2,1]],
    ],
  },
};

const TETROMINO_KEYS = Object.keys(TETROMINOES);

// Game state
let board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
let activePiece = null; // { type, rotIndex, row, col }
let nextPieceType = null; // type key of the next piece
let score = 0;
let level = 1;
let totalLines = 0;
const LINE_SCORES = [0, 100, 300, 500, 800]; // 0,1,2,3,4 lines cleared

function randomType() {
  return TETROMINO_KEYS[Math.floor(Math.random() * TETROMINO_KEYS.length)];
}

// Spawn a piece at the top (uses nextPieceType if available)
function spawnPiece() {
  if (nextPieceType === null) {
    nextPieceType = randomType();
  }
  const type = nextPieceType;
  nextPieceType = randomType();
  activePiece = { type, rotIndex: 0, row: 0, col: 3 };
}

// Get the cells of the active piece in board coordinates
function getPieceCells(piece) {
  const { type, rotIndex, row, col } = piece;
  return TETROMINOES[type].rotations[rotIndex].map(([dr, dc]) => [row + dr, col + dc]);
}

// Draw a single board cell at board position (r, c) with given color key (or null)
function drawCell(r, c, colorKey) {
  const termRow = BOARD_TOP + 1 + r;
  const termCol = BOARD_LEFT + 1 + c * CELL_W;
  move(termRow, termCol);
  if (colorKey) {
    write(COLORS[colorKey] + '  ' + reset);
  } else {
    write(COLORS.empty + '  ' + reset);
  }
}

// Render the board cells and active piece
function renderBoard() {
  // Draw landed cells
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      drawCell(r, c, board[r][c]);
    }
  }
  // Draw active piece
  if (activePiece) {
    const cells = getPieceCells(activePiece);
    for (const [r, c] of cells) {
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        drawCell(r, c, TETROMINOES[activePiece.type].color);
      }
    }
  }
}

// Render the next-piece preview in the side panel
function renderNext() {
  if (!nextPieceType) return;
  const cells = TETROMINOES[nextPieceType].rotations[0];

  // Find bounding box of the piece
  const minR = Math.min(...cells.map(([r]) => r));
  const maxR = Math.max(...cells.map(([r]) => r));
  const minC = Math.min(...cells.map(([, c]) => c));
  const maxC = Math.max(...cells.map(([, c]) => c));
  const h = maxR - minR + 1;
  const w = maxC - minC + 1;

  // Center within 4×4 grid
  const offR = Math.floor((4 - h) / 2);
  const offC = Math.floor((4 - w) / 2);

  const grid = Array.from({ length: 4 }, () => Array(4).fill(null));
  for (const [r, c] of cells) {
    const gr = r - minR + offR;
    const gc = c - minC + offC;
    if (gr >= 0 && gr < 4 && gc >= 0 && gc < 4) {
      grid[gr][gc] = TETROMINOES[nextPieceType].color;
    }
  }

  // Draw 4×4 preview grid
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      move(PREVIEW_ROW_START + r, PREVIEW_COL_START + c * CELL_W);
      write((grid[r][c] ? COLORS[grid[r][c]] : COLORS.empty) + '  ' + reset);
    }
  }
}

// Draw a horizontal line segment
function hline(row, col, width, left, mid, right) {
  move(row, col);
  write(left + mid.repeat(width) + right);
}

function getSidePanelRow(r) {
  // r is 0-indexed (0 = first row inside board)
  // Preview box uses 4 inner rows (rows 8-11), borders at 7 and 12
  switch (r) {
    case 0:  return ' SCORE';
    case 1:  return ' ' + score;
    case 3:  return ' LEVEL';
    case 4:  return ' ' + level;
    case 6:  return ' NEXT';
    case 7:  return ' \u250c\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510'; // ┌────────┐
    case 8:
    case 9:
    case 10:
    case 11: return ' \u2502        \u2502'; // │        │
    case 12: return ' \u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518'; // └────────┘
    default: return '';
  }
}

// Draw the static board
function drawBoard() {
  // Top border of board + panel
  move(BOARD_TOP, BOARD_LEFT);
  write('┌' + '─'.repeat(BOARD_INNER_W) + '┬' + '─'.repeat(PANEL_W) + '┐');

  // Side rows
  for (let r = 0; r < ROWS; r++) {
    const termRow = BOARD_TOP + 1 + r;
    move(termRow, BOARD_LEFT);
    write('│');
    write(' '.repeat(BOARD_INNER_W));
    write('│');
    const panelContent = getSidePanelRow(r);
    write(panelContent.padEnd(PANEL_W));
    write('│');
  }

  // Bottom border
  const bottomRow = BOARD_TOP + 1 + ROWS;
  move(bottomRow, BOARD_LEFT);
  write('└' + '─'.repeat(BOARD_INNER_W) + '┴' + '─'.repeat(PANEL_W) + '┘');

  // Controls line (row 23)
  const ctrlRow = bottomRow + 1;
  move(ctrlRow, BOARD_LEFT);
  write('← → move  ↑ rotate  ↓ drop  Q quit');
}

// Update score value in side panel
function renderScore() {
  const scoreRow = BOARD_TOP + 1 + 1;
  move(scoreRow, PANEL_LEFT);
  write((' ' + score).padEnd(PANEL_W) + '│');
}

// Update level value in side panel
function renderLevel() {
  const levelRow = BOARD_TOP + 1 + 4;
  move(levelRow, PANEL_LEFT);
  write((' ' + level).padEnd(PANEL_W) + '│');
}

function render() {
  clear();
  drawBoard();
  renderBoard();
  renderNext();
  move(ROWS + 3, 1);
  write(reset);
}

// Check if a piece position is valid (no wall/floor/board collisions)
function isValid(piece) {
  const cells = getPieceCells(piece);
  for (const [r, c] of cells) {
    if (c < 0 || c >= COLS) return false;
    if (r >= ROWS) return false;
    if (r >= 0 && board[r][c] !== null) return false;
  }
  return true;
}

// Try to move the active piece; returns true if moved
function tryMove(dr, dc) {
  if (!activePiece) return false;
  const next = { ...activePiece, row: activePiece.row + dr, col: activePiece.col + dc };
  if (isValid(next)) {
    activePiece = next;
    return true;
  }
  return false;
}

// Try to rotate the active piece; returns true if rotated
function tryRotate() {
  if (!activePiece) return false;
  const numRots = TETROMINOES[activePiece.type].rotations.length;
  const next = { ...activePiece, rotIndex: (activePiece.rotIndex + 1) % numRots };
  if (isValid(next)) {
    activePiece = next;
    return true;
  }
  // Wall kick: try shifting left or right
  for (const offset of [-1, 1, -2, 2]) {
    const kicked = { ...next, col: next.col + offset };
    if (isValid(kicked)) {
      activePiece = kicked;
      return true;
    }
  }
  return false;
}

// Clear completed rows, update score/level, return number of lines cleared
function clearLines() {
  let linesCleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(cell => cell !== null)) {
      board.splice(r, 1);
      board.unshift(Array(COLS).fill(null));
      linesCleared++;
      r++; // re-check same row index after shift
    }
  }
  return linesCleared;
}

// Get fall interval based on current level
function getFallInterval() {
  return Math.max(80, 800 - (level - 1) * 70);
}

// Game over state
let gameOver = false;

// Fall timer – stored so it can be reset when level changes
let fallTimer = null;

function resetFallTimer() {
  if (fallTimer) clearInterval(fallTimer);
  fallTimer = setInterval(() => {
    if (activePiece) {
      const moved = tryMove(1, 0);
      if (!moved) lockPiece();
      renderBoard();
      move(ROWS + 3, 1);
    }
  }, getFallInterval());
}

// Display game-over overlay within the board area
function showGameOver() {
  if (fallTimer) clearInterval(fallTimer);
  fallTimer = null;
  gameOver = true;

  // Overlay two lines in the middle of the board
  const midRow = BOARD_TOP + 1 + Math.floor(ROWS / 2) - 1;
  const msg1 = '    GAME  OVER   ';
  const msg2 = '  R restart  Q quit';
  // msg1 is 16 chars, board inner is 20 chars; pad to 20
  move(midRow, BOARD_LEFT + 1);
  write('\x1b[41m\x1b[37m' + msg1.padEnd(BOARD_INNER_W) + reset);
  move(midRow + 1, BOARD_LEFT + 1);
  write('\x1b[41m\x1b[37m' + msg2.padEnd(BOARD_INNER_W) + reset);
  move(ROWS + 3, 1);
}

// Reset all game state and restart
function restartGame() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  activePiece = null;
  nextPieceType = null;
  score = 0;
  level = 1;
  totalLines = 0;
  gameOver = false;
  spawnPiece();
  render();
  resetFallTimer();
}

// Lock the active piece onto the board and spawn the next one
function lockPiece() {
  const cells = getPieceCells(activePiece);
  for (const [r, c] of cells) {
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      board[r][c] = TETROMINOES[activePiece.type].color;
    }
  }
  activePiece = null;
  const lines = clearLines();
  if (lines > 0) {
    score += LINE_SCORES[lines] || 0;
    totalLines += lines;
    const newLevel = Math.floor(totalLines / 10) + 1;
    if (newLevel !== level) {
      level = newLevel;
      renderLevel();
      resetFallTimer(); // speed up
    }
    renderScore();
  }
  spawnPiece();
  // Check if the newly spawned piece immediately collides → game over
  if (!isValid(activePiece)) {
    renderBoard();
    showGameOver();
    return;
  }
  renderNext(); // show new next piece
}

// Handle exit
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();

// Main
hide();
spawnPiece();      // sets activePiece; nextPieceType is now set
render();
resetFallTimer();  // start fall timer

process.stdin.on('data', (key) => {
  const k = key.toString();
  if (k === 'q' || k === 'Q' || k === '\u0003') {
    if (fallTimer) clearInterval(fallTimer);
    show();
    clear();
    move(1, 1);
    process.exit(0);
  }
  // Game-over state: only allow restart
  if (gameOver) {
    if (k === 'r' || k === 'R') {
      restartGame();
    }
    return;
  }
  // Arrow keys: ESC [ A/B/C/D
  if (k === '\x1b[D') { // left
    tryMove(0, -1);
    renderBoard();
    move(ROWS + 3, 1);
  } else if (k === '\x1b[C') { // right
    tryMove(0, 1);
    renderBoard();
    move(ROWS + 3, 1);
  } else if (k === '\x1b[A') { // up - rotate
    tryRotate();
    renderBoard();
    move(ROWS + 3, 1);
  } else if (k === '\x1b[B') { // down - soft drop
    tryMove(1, 0);
    renderBoard();
    move(ROWS + 3, 1);
  }
});
