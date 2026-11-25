'use strict';

const blessed = require('blessed');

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

// ── Game state ─────────────────────────────────────────────────────────────────
const state = {
  board:  Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(0)),
  score:  0,
  level:  1,
  lines:  0,
};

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
  const lines = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    let line = '';
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = state.board[r][c];
      if (cell === 0) {
        line += '{gray-fg}··{/gray-fg}';
      } else {
        line += `{${cellColor(cell)}-bg}  {/${cellColor(cell)}-bg}`;
      }
    }
    lines.push(line);
  }
  boardBox.setContent(lines.join('\n'));
}

/**
 * Map color id → blessed color name.
 * ids 1-7 correspond to the seven tetrominoes.
 */
function cellColor(id) {
  return ['', 'cyan', 'blue', 'magenta', 'yellow', 'green', 'red', 'white'][id] || 'white';
}

/**
 * Render the info panel: score, level, lines, next-piece placeholder, controls.
 */
function renderInfo() {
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
    '    ····',
    '    ····',
    '    ····',
    '',
    '',
    ' {gray-fg}←→  move{/gray-fg}',
    ' {gray-fg}↑   rotate{/gray-fg}',
    ' {gray-fg}↓   soft drop{/gray-fg}',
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
screen.key(['q', 'Q', 'C-c'], () => {
  screen.destroy();
  process.exit(0);
});

// ── Boot ───────────────────────────────────────────────────────────────────────
render();
