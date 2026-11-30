// Unit tests for the Tetris board and piece model
const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  COLS,
  ROWS,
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
} = require('./model.js');

test('createBoard creates a 20x10 grid of nulls', () => {
  const board = createBoard();
  assert.equal(board.length, ROWS);
  for (const row of board) {
    assert.equal(row.length, COLS);
    assert.ok(row.every(c => c === null));
  }
});

test('getCells returns absolute cell positions', () => {
  // O piece at rotation 0 placed at row=5, col=4
  const cells = getCells('O', 0, 5, 4);
  assert.deepEqual(cells, [[5,4],[5,5],[6,4],[6,5]]);
});

test('isValid: piece inside board with no collision is valid', () => {
  const board = createBoard();
  assert.ok(isValid(board, 'I', 0, 0, 0));
});

test('isValid: piece out of bounds is invalid', () => {
  const board = createBoard();
  assert.ok(!isValid(board, 'I', 0, 0, -1)); // col out of bounds left
  assert.ok(!isValid(board, 'I', 0, 0, COLS - 1)); // col out of bounds right (I spans 4 cols)
  assert.ok(!isValid(board, 'I', 1, ROWS - 3, 2)); // row out of bounds (vertical I spans 4 rows)
});

test('isValid: collision with locked cell is invalid', () => {
  const board = createBoard();
  board[1][3] = 'O';
  // O piece at row=1, col=3: occupies [1,3],[1,4],[2,3],[2,4] — hits [1,3]
  assert.ok(!isValid(board, 'O', 0, 1, 3));
});

test('lockPiece places piece cells on board', () => {
  const board = createBoard();
  lockPiece(board, 'O', 0, 5, 4);
  assert.equal(board[5][4], 'O');
  assert.equal(board[5][5], 'O');
  assert.equal(board[6][4], 'O');
  assert.equal(board[6][5], 'O');
});

test('clearLines removes full rows and adds empty ones at top', () => {
  const board = createBoard();
  // Fill the last two rows completely
  for (let c = 0; c < COLS; c++) {
    board[ROWS - 1][c] = 'I';
    board[ROWS - 2][c] = 'I';
  }
  const [newBoard, cleared] = clearLines(board);
  assert.equal(cleared, 2);
  assert.equal(newBoard.length, ROWS);
  // The last two rows should now be empty
  assert.ok(newBoard[ROWS - 1].every(c => c === null));
  assert.ok(newBoard[ROWS - 2].every(c => c === null));
});

test('clearLines: partial row is not cleared', () => {
  const board = createBoard();
  board[ROWS - 1][0] = 'I'; // only one cell filled
  const [newBoard, cleared] = clearLines(board);
  assert.equal(cleared, 0);
  assert.equal(newBoard[ROWS - 1][0], 'I');
});

test('calcScore returns correct values', () => {
  assert.equal(calcScore(0), 0);
  assert.equal(calcScore(1), 40);
  assert.equal(calcScore(2), 100);
  assert.equal(calcScore(3), 300);
  assert.equal(calcScore(4), 1200);
});

test('spawnPiece creates a valid piece at top of board', () => {
  const board = createBoard();
  const piece = spawnPiece(board, 'T');
  assert.ok(piece !== null);
  assert.equal(piece.type, 'T');
  assert.equal(piece.rotation, 0);
  assert.ok(isValid(board, piece.type, piece.rotation, piece.row, piece.col));
});

test('spawnPiece returns null when spawn is blocked', () => {
  const board = createBoard();
  // Block the spawn area
  for (let c = 0; c < COLS; c++) {
    board[0][c] = 'X';
    board[1][c] = 'X';
  }
  const piece = spawnPiece(board, 'O');
  assert.equal(piece, null);
});

test('movePiece moves piece when valid', () => {
  const board = createBoard();
  const piece = { type: 'O', rotation: 0, row: 5, col: 4 };
  const moved = movePiece(board, piece, 1, 0);
  assert.ok(moved !== null);
  assert.equal(moved.row, 6);
  assert.equal(moved.col, 4);
});

test('movePiece returns null when move is invalid', () => {
  const board = createBoard();
  const piece = { type: 'O', rotation: 0, row: ROWS - 2, col: 4 };
  const moved = movePiece(board, piece, 1, 0); // would go out of bounds
  assert.equal(moved, null);
});

test('rotatePiece rotates piece when valid', () => {
  const board = createBoard();
  const piece = { type: 'I', rotation: 0, row: 5, col: 3 };
  const rotated = rotatePiece(board, piece);
  assert.ok(rotated !== null);
  assert.equal(rotated.rotation, 1);
});

test('hardDrop moves piece to bottom', () => {
  const board = createBoard();
  const piece = { type: 'O', rotation: 0, row: 0, col: 4 };
  const dropped = hardDrop(board, piece);
  // O piece is 2 rows tall, so bottom of board is ROWS-2
  assert.equal(dropped.row, ROWS - 2);
});
