// Core Tetris state: board, pieces, spawning, gravity tick.

const COLS = 10;
const ROWS = 20;

// Tetromino shapes defined by their rotation states (relative cell coords).
const SHAPES = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

const TYPES = Object.keys(SHAPES);

function emptyBoard() {
  const b = [];
  for (let y = 0; y < ROWS; y++) {
    b.push(new Array(COLS).fill(null));
  }
  return b;
}

function randomType() {
  return TYPES[Math.floor(Math.random() * TYPES.length)];
}

function spawnPiece(type) {
  const t = type || randomType();
  return {
    type: t,
    rotation: 0,
    // Spawn near the top middle. x=3 centers the 4-wide I piece bounding box.
    x: 3,
    y: -1,
  };
}

function pieceCells(piece) {
  const rots = SHAPES[piece.type];
  const shape = rots[piece.rotation % rots.length];
  return shape.map(([dx, dy]) => [piece.x + dx, piece.y + dy]);
}

function collides(board, piece) {
  for (const [x, y] of pieceCells(piece)) {
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y >= 0 && board[y][x]) return true;
  }
  return false;
}

function lockPiece(board, piece) {
  for (const [x, y] of pieceCells(piece)) {
    if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
      board[y][x] = piece.type;
    }
  }
}

function createGame() {
  return {
    board: emptyBoard(),
    piece: spawnPiece(),
    next: randomType(),
    gameOver: false,
    score: 0,
    lines: 0,
    level: 1,
  };
}

// Remove any full rows from the board and return how many were cleared.
function clearLines(board) {
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y--) {
    if (board[y].every((c) => c)) {
      board.splice(y, 1);
      board.unshift(new Array(COLS).fill(null));
      cleared++;
      y++; // re-check this index after unshift
    }
  }
  return cleared;
}

const LINE_SCORES = [0, 100, 300, 500, 800];

// Apply scoring for `cleared` lines at current level and update level.
function applyClear(game, cleared) {
  if (cleared <= 0) return;
  game.score += LINE_SCORES[cleared] * game.level;
  game.lines += cleared;
  game.level = 1 + Math.floor(game.lines / 10);
}

// Gravity interval in milliseconds for the current level.
function tickInterval(game) {
  const ms = 1000 - (game.level - 1) * 85;
  return Math.max(80, ms);
}

// Gravity tick: move current piece down one row. If it can't move,
// lock it into the board and spawn the next piece. Returns an object
// describing what happened.
function tick(game) {
  if (game.gameOver) return { locked: false, gameOver: true };
  const moved = { ...game.piece, y: game.piece.y + 1 };
  if (!collides(game.board, moved)) {
    game.piece = moved;
    return { locked: false, gameOver: false };
  }
  // Lock and spawn next.
  lockPiece(game.board, game.piece);
  const cleared = clearLines(game.board);
  applyClear(game, cleared);
  const newPiece = spawnPiece(game.next);
  game.next = randomType();
  if (collides(game.board, newPiece)) {
    game.piece = newPiece;
    game.gameOver = true;
    return { locked: true, gameOver: true };
  }
  game.piece = newPiece;
  return { locked: true, gameOver: false };
}

// Try to move the current piece by (dx, dy). Returns true if moved.
function move(game, dx, dy) {
  if (game.gameOver) return false;
  const moved = { ...game.piece, x: game.piece.x + dx, y: game.piece.y + dy };
  if (!collides(game.board, moved)) {
    game.piece = moved;
    return true;
  }
  return false;
}

// Rotate the current piece clockwise (dir=1) or counter-clockwise (dir=-1).
function rotate(game, dir = 1) {
  if (game.gameOver) return false;
  const rots = SHAPES[game.piece.type].length;
  const nextRot = ((game.piece.rotation + dir) % rots + rots) % rots;
  const rotated = { ...game.piece, rotation: nextRot };
  // Basic wall kicks: try no offset, then +/-1, +/-2 on x.
  for (const kick of [0, -1, 1, -2, 2]) {
    const attempt = { ...rotated, x: rotated.x + kick };
    if (!collides(game.board, attempt)) {
      game.piece = attempt;
      return true;
    }
  }
  return false;
}

// Soft drop: move down one row. If blocked, tick will handle locking.
// Returns true if the piece moved down.
function softDrop(game) {
  const moved = move(game, 0, 1);
  if (moved) game.score += 1;
  return moved;
}

// Hard drop: drop piece as far as it can go, then lock and spawn next.
function hardDrop(game) {
  if (game.gameOver) return { locked: false, gameOver: true, distance: 0 };
  let distance = 0;
  while (move(game, 0, 1)) distance++;
  game.score += distance * 2;
  // Force a lock via tick (which will try to move down once more, fail, lock).
  const result = tick(game);
  return { ...result, distance };
}

module.exports = {
  COLS,
  ROWS,
  SHAPES,
  TYPES,
  emptyBoard,
  spawnPiece,
  pieceCells,
  collides,
  lockPiece,
  createGame,
  clearLines,
  applyClear,
  tickInterval,
  tick,
  move,
  rotate,
  softDrop,
  hardDrop,
};
