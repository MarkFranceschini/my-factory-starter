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
const PANEL_LEFT = BOARD_LEFT + BOARD_INNER_W + 2; // col after board border
const PANEL_W = 12; // inner width of side panel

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
let score = 0;
const LINE_SCORES = [0, 100, 300, 500, 800]; // 0,1,2,3,4 lines cleared

// Spawn a random piece at the top
function spawnPiece() {
  const type = TETROMINO_KEYS[Math.floor(Math.random() * TETROMINO_KEYS.length)];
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

// Draw a horizontal line segment
function hline(row, col, width, left, mid, right) {
  move(row, col);
  write(left + mid.repeat(width) + right);
}

// Draw the static board
function drawBoard() {
  // Top border of board + panel
  // ┌────────────────────┬────────────┐
  move(BOARD_TOP, BOARD_LEFT);
  write('┌' + '─'.repeat(BOARD_INNER_W) + '┬' + '─'.repeat(PANEL_W) + '┐');

  // Side rows
  for (let r = 0; r < ROWS; r++) {
    const termRow = BOARD_TOP + 1 + r;
    move(termRow, BOARD_LEFT);
    write('│');
    // Empty cells
    write(' '.repeat(BOARD_INNER_W));
    write('│');
    // Side panel content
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

function getSidePanelRow(r) {
  // r is 0-indexed (0 = first row inside board)
  switch (r) {
    case 0: return ' SCORE';
    case 1: return ' ' + score;
    case 3: return ' LEVEL';
    case 4: return ' 1';
    case 6: return ' NEXT';
    case 7: return ' ┌────┐';
    case 8: return ' │    │';
    case 9: return ' │    │';
    case 10: return ' └────┘';
    default: return '';
  }
}

// Update just the score value in the side panel
function renderScore() {
  const scoreRow = BOARD_TOP + 1 + 1; // row index 1 in panel
  move(scoreRow, PANEL_LEFT);
  write((' ' + score).padEnd(PANEL_W) + '│');
}

function render() {
  clear();
  drawBoard();
  renderBoard();
  // Park cursor below
  move(ROWS + 3, 1);
  write(reset);
}

// Main
hide();
spawnPiece();
render();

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

// Handle exit
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
// Clear completed rows, update score, return number of lines cleared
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
    renderScore();
  }
  spawnPiece();
}

// Auto-fall timer
const FALL_INTERVAL = 800; // ms per row
setInterval(() => {
  if (activePiece) {
    const moved = tryMove(1, 0);
    if (!moved) {
      lockPiece();
    }
    renderBoard();
    move(ROWS + 3, 1);
  }
}, FALL_INTERVAL);

process.stdin.on('data', (key) => {
  const k = key.toString();
  if (k === 'q' || k === 'Q' || k === '\u0003') {
    show();
    clear();
    move(1, 1);
    process.exit(0);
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
