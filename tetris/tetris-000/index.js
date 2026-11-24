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
  empty: '\x1b[40m',   // black
  border: '\x1b[37m',  // white fg
};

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
    case 1: return ' 0';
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

function render() {
  clear();
  drawBoard();
  // Park cursor below
  move(ROWS + 3, 1);
  write(reset);
}

// Main
hide();
render();

// Handle exit
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
process.stdin.on('data', (key) => {
  const k = key.toString();
  if (k === 'q' || k === 'Q' || k === '\u0003') {
    show();
    clear();
    move(1, 1);
    process.exit(0);
  }
});
