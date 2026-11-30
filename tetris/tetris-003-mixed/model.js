// Tetris board and piece model

const COLS = 10;
const ROWS = 20;

// Seven tetrominoes: each is an array of 4 rotation states,
// each rotation state is an array of [row, col] offsets from the pivot.
const TETROMINOES = {
  I: [
    [[0,0],[0,1],[0,2],[0,3]],
    [[0,2],[1,2],[2,2],[3,2]],
    [[2,0],[2,1],[2,2],[2,3]],
    [[0,1],[1,1],[2,1],[3,1]],
  ],
  O: [
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
  ],
  T: [
    [[0,1],[1,0],[1,1],[1,2]],
    [[0,1],[1,1],[1,2],[2,1]],
    [[1,0],[1,1],[1,2],[2,1]],
    [[0,1],[1,0],[1,1],[2,1]],
  ],
  S: [
    [[0,1],[0,2],[1,0],[1,1]],
    [[0,1],[1,1],[1,2],[2,2]],
    [[1,1],[1,2],[2,0],[2,1]],
    [[0,0],[1,0],[1,1],[2,1]],
  ],
  Z: [
    [[0,0],[0,1],[1,1],[1,2]],
    [[0,2],[1,1],[1,2],[2,1]],
    [[1,0],[1,1],[2,1],[2,2]],
    [[0,1],[1,0],[1,1],[2,0]],
  ],
  J: [
    [[0,0],[1,0],[1,1],[1,2]],
    [[0,1],[0,2],[1,1],[2,1]],
    [[1,0],[1,1],[1,2],[2,2]],
    [[0,1],[1,1],[2,0],[2,1]],
  ],
  L: [
    [[0,2],[1,0],[1,1],[1,2]],
    [[0,1],[1,1],[2,1],[2,2]],
    [[1,0],[1,1],[1,2],[2,0]],
    [[0,0],[0,1],[1,1],[2,1]],
  ],
};

const PIECE_NAMES = Object.keys(TETROMINOES);

/**
 * Create a new empty board (2D array of null/string).
 */
function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

/**
 * Get the absolute cells of a piece given its type, rotation, and top-left position.
 */
function getCells(type, rotation, row, col) {
  const shape = TETROMINOES[type][rotation];
  return shape.map(([dr, dc]) => [row + dr, col + dc]);
}

/**
 * Check if a piece placement is valid (within bounds and no collision).
 */
function isValid(board, type, rotation, row, col) {
  const cells = getCells(type, rotation, row, col);
  for (const [r, c] of cells) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
    if (board[r][c] !== null) return false;
  }
  return true;
}

/**
 * Lock a piece into the board.
 */
function lockPiece(board, type, rotation, row, col) {
  const cells = getCells(type, rotation, row, col);
  for (const [r, c] of cells) {
    board[r][c] = type;
  }
}

/**
 * Clear completed lines. Returns [newBoard, linesCleared].
 */
function clearLines(board) {
  const remaining = board.filter(row => row.some(cell => cell === null));
  const cleared = ROWS - remaining.length;
  const empty = Array.from({ length: cleared }, () => Array(COLS).fill(null));
  return [empty.concat(remaining), cleared];
}

/**
 * Calculate score from lines cleared.
 * Uses classic NES scoring: 40, 100, 300, 1200 for 1-4 lines.
 */
function calcScore(lines) {
  return [0, 40, 100, 300, 1200][lines] || 0;
}

/**
 * Spawn a new piece at the top center of the board.
 * Returns { type, rotation, row, col } or null if spawn is blocked (game over).
 */
function spawnPiece(board, type) {
  const rotation = 0;
  const row = 0;
  const col = Math.floor((COLS - 4) / 2); // start in the middle
  if (!isValid(board, type, rotation, row, col)) return null;
  return { type, rotation, row, col };
}

/**
 * Try to move a piece. Returns new { row, col } or null if invalid.
 */
function movePiece(board, piece, dRow, dCol) {
  const newRow = piece.row + dRow;
  const newCol = piece.col + dCol;
  if (!isValid(board, piece.type, piece.rotation, newRow, newCol)) return null;
  return { ...piece, row: newRow, col: newCol };
}

/**
 * Try to rotate a piece clockwise. Returns new piece or null if invalid.
 */
function rotatePiece(board, piece) {
  const newRotation = (piece.rotation + 1) % 4;
  if (!isValid(board, piece.type, newRotation, piece.row, piece.col)) return null;
  return { ...piece, rotation: newRotation };
}

/**
 * Hard drop: move piece down as far as possible.
 */
function hardDrop(board, piece) {
  let p = piece;
  while (true) {
    const next = movePiece(board, p, 1, 0);
    if (!next) break;
    p = next;
  }
  return p;
}

/**
 * Pick a random piece type.
 */
function randomType() {
  return PIECE_NAMES[Math.floor(Math.random() * PIECE_NAMES.length)];
}

module.exports = {
  COLS,
  ROWS,
  TETROMINOES,
  PIECE_NAMES,
  createBoard,
  getCells,
  isValid,
  lockPiece,
  clearLines,
  calcScore,
  spawnPiece,
  movePiece,
  rotatePiece,
  hardDrop,
  randomType,
};
