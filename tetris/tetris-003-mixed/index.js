// Tetris entry point — game loop and input handling

'use strict';

const {
  createBoard,
  spawnPiece,
  movePiece,
  rotatePiece,
  hardDrop,
  lockPiece,
  clearLines,
  calcScore,
  randomType,
} = require('./model');

const { draw, clearScreen } = require('./renderer');

// ── State ──────────────────────────────────────────────────────────────────
let board    = createBoard();
let score    = 0;
let gameOver = false;
let piece    = spawnPiece(board, randomType());

if (!piece) {
  console.error('Could not spawn initial piece');
  process.exit(1);
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Lock the current piece, clear lines, update score, spawn next piece.
 * Returns false if the new piece cannot be placed (game over).
 */
function lockAndSpawn() {
  lockPiece(board, piece.type, piece.rotation, piece.row, piece.col);
  const [newBoard, linesCleared] = clearLines(board);
  board  = newBoard;
  score += calcScore(linesCleared);

  const next = spawnPiece(board, randomType());
  if (!next) {
    gameOver = true;
    return false;
  }
  piece = next;
  return true;
}

/** Attempt to move the piece down one row; lock it if it can't move. */
function tickDown() {
  if (gameOver) return;
  const moved = movePiece(board, piece, 1, 0);
  if (moved) {
    piece = moved;
  } else {
    lockAndSpawn();
  }
}

// ── Input ──────────────────────────────────────────────────────────────────

function handleKey(key) {
  if (gameOver) {
    // Any key (or Q) quits after game over
    if (key === 'q' || key === 'Q' || key === '\u0003') {
      quit();
    }
    return;
  }

  switch (key) {
    // Move left
    case '\x1b[D': {
      const m = movePiece(board, piece, 0, -1);
      if (m) piece = m;
      break;
    }
    // Move right
    case '\x1b[C': {
      const m = movePiece(board, piece, 0, 1);
      if (m) piece = m;
      break;
    }
    // Rotate (up arrow)
    case '\x1b[A': {
      const r = rotatePiece(board, piece);
      if (r) piece = r;
      break;
    }
    // Soft drop (down arrow)
    case '\x1b[B': {
      const m = movePiece(board, piece, 1, 0);
      if (m) {
        piece = m;
      } else {
        lockAndSpawn();
      }
      break;
    }
    // Hard drop (space)
    case ' ': {
      piece = hardDrop(board, piece);
      lockAndSpawn();
      break;
    }
    // Quit
    case 'q':
    case 'Q':
    case '\u0003': // Ctrl-C
      quit();
      break;
  }
}

// ── Quit ───────────────────────────────────────────────────────────────────

function quit() {
  clearInterval(timer);
  process.stdout.write('\x1b[?25h'); // restore cursor
  process.stdout.write('\n');
  process.exit(0);
}

// ── Main loop ──────────────────────────────────────────────────────────────

// Hide cursor, clear screen
process.stdout.write('\x1b[?25l');
clearScreen();

// Raw mode for keyboard input
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
process.stdin.setEncoding('utf8');

process.stdin.on('data', (key) => {
  handleKey(key);
  draw(board, piece, score, gameOver);
});

// Initial draw
draw(board, piece, score, gameOver);

// Gravity timer — one tick every 500 ms
const timer = setInterval(() => {
  tickDown();
  draw(board, piece, score, gameOver);
}, 500);

// Restore terminal on unexpected exit
process.on('exit', () => {
  process.stdout.write('\x1b[?25h');
});
