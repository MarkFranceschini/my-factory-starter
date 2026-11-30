'use strict';

// Renders the game state as an array of plain-text lines.
// The display is designed to fit within 24 terminal rows (the board
// itself is 20 rows + 2 borders = 22 rows, leaving headroom).
//
// Each board cell is rendered as two characters wide so pieces look
// roughly square in a terminal. Side-panel content (score, controls,
// game-over banner) sits to the right of the board.

const { cellsOf } = require('./board');

const MAX_ROWS = 24;
const CELL_EMPTY = ' .';
const CELL_FILLED = '[]';

function overlayPiece(gridCopy, piece) {
  if (!piece) return;
  for (const [r, c] of cellsOf(piece)) {
    if (r >= 0 && r < gridCopy.length && c >= 0 && c < gridCopy[0].length) {
      gridCopy[r][c] = piece.type;
    }
  }
}

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function renderBoardLines(grid, piece) {
  const working = cloneGrid(grid);
  overlayPiece(working, piece);
  const width = working[0].length;
  const top = '+' + '--'.repeat(width) + '+';
  const bottom = top;
  const middle = working.map((row) => {
    const inner = row.map((cell) => (cell === null ? CELL_EMPTY : CELL_FILLED)).join('');
    return '|' + inner + '|';
  });
  return [top, ...middle, bottom];
}

function sidePanel(state) {
  const lines = [];
  lines.push(`SCORE: ${state.score || 0}`);
  lines.push(`LINES: ${state.lines || 0}`);
  lines.push(`LEVEL: ${state.level || 1}`);
  lines.push('');
  if (state.nextType) {
    lines.push(`NEXT:  ${state.nextType}`);
    lines.push('');
  }
  lines.push('CONTROLS:');
  lines.push('  <- -> move');
  lines.push('  up    rotate');
  lines.push('  down  soft drop');
  lines.push('  space hard drop');
  lines.push('  q     quit');
  if (state.gameOver) {
    lines.push('');
    lines.push('*** GAME OVER ***');
    lines.push('press q to quit');
  }
  return lines;
}

function padRight(s, n) {
  if (s.length >= n) return s;
  return s + ' '.repeat(n - s.length);
}

function render(state) {
  const boardLines = renderBoardLines(state.grid, state.piece);
  const side = sidePanel(state);
  const boardWidth = boardLines[0].length;
  const height = Math.max(boardLines.length, side.length);
  const lines = [];
  for (let i = 0; i < height; i++) {
    const left = padRight(boardLines[i] || ' '.repeat(boardWidth), boardWidth);
    const right = side[i] || '';
    lines.push(left + '  ' + right);
  }
  if (state.gameOver) {
    // Overlay a centred banner inside the board area so the game-over
    // message is visible even if the terminal is narrow.
    const banner = ' GAME OVER ';
    const mid = Math.floor(boardLines.length / 2);
    const row = lines[mid];
    const start = Math.max(1, Math.floor((boardWidth - banner.length) / 2));
    lines[mid] =
      row.slice(0, start) + banner + row.slice(start + banner.length);
  }
  return lines;
}

module.exports = { render, renderBoardLines, sidePanel, MAX_ROWS };
