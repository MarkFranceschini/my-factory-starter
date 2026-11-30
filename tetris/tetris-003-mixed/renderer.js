// Terminal renderer for Tetris
// All output must fit within 24 rows.

const { COLS, ROWS, getCells } = require('./model');

// Block characters for rendering
const FILLED = '[]';
const EMPTY  = '  ';

// Colors for each piece type (ANSI escape codes)
const COLORS = {
  I: '\x1b[36m', // cyan
  O: '\x1b[33m', // yellow
  T: '\x1b[35m', // magenta
  S: '\x1b[32m', // green
  Z: '\x1b[31m', // red
  J: '\x1b[34m', // blue
  L: '\x1b[37m', // white
};
const RESET = '\x1b[0m';

/**
 * Render the game state into an array of strings (lines).
 * Returns exactly 24 lines.
 *
 * Layout (24 rows total):
 *   Row  1: top border + score label
 *   Rows 2-21: board rows (20 rows) with side borders
 *   Row 22: bottom border
 *   Row 23: controls
 *   Row 24: game-over message (empty string when game is active)
 */
function render(board, piece, score, gameOver) {
  // Build a display grid: copy the board, overlay the active piece
  const display = board.map(row => row.slice());

  if (piece && !gameOver) {
    const cells = getCells(piece.type, piece.rotation, piece.row, piece.col);
    for (const [r, c] of cells) {
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        display[r][c] = piece.type;
      }
    }
  }

  const lines = [];

  // Row 1: top border with score
  const scoreStr = `Score: ${score}`;
  lines.push(`╔${'══'.repeat(COLS)}╗  ${scoreStr}`);

  // Rows 2–21: board rows
  for (let r = 0; r < ROWS; r++) {
    let row = '║';
    for (let c = 0; c < COLS; c++) {
      const cell = display[r][c];
      if (cell) {
        row += (COLORS[cell] || '') + FILLED + RESET;
      } else {
        row += EMPTY;
      }
    }
    row += '║';
    lines.push(row);
  }

  // Row 22: bottom border
  lines.push(`╚${'══'.repeat(COLS)}╝`);

  // Row 23: controls
  lines.push('  ← → move  ↑ rotate  ↓ soft drop  Space hard drop  Q quit');

  // Row 24: game-over message or blank
  if (gameOver) {
    lines.push('        *** GAME OVER — press Q to quit ***');
  } else {
    lines.push('');
  }

  return lines;
}

/**
 * Draw the game to the terminal, clearing the screen first.
 */
function draw(board, piece, score, gameOver) {
  const lines = render(board, piece, score, gameOver);
  // Move cursor to top-left without clearing (avoids flicker)
  process.stdout.write('\x1b[H');
  process.stdout.write(lines.join('\n') + '\n');
}

/**
 * Clear the terminal and reset cursor.
 */
function clearScreen() {
  process.stdout.write('\x1b[2J\x1b[H');
}

module.exports = { render, draw, clearScreen };
