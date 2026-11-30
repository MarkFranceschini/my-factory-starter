"use strict";

// Tetris - static board render.
// The playfield is 10 columns x 20 rows. Each cell is rendered as two
// characters so the board looks roughly square in a terminal.
// Total vertical lines used: 1 (top border) + 20 (rows) + 1 (bottom border)
// = 22 lines, which fits inside the 24-row budget from the spec.

const BOARD_COLS = 10;
const BOARD_ROWS = 20;
const CELL = "  "; // empty cell, two spaces
const CELL_WIDTH = CELL.length;

function horizontalBorder() {
    return "+" + "-".repeat(BOARD_COLS * CELL_WIDTH) + "+";
}

function emptyRow() {
    return "|" + CELL.repeat(BOARD_COLS) + "|";
}

function render(score) {
    // Side panel lines, displayed next to the board on the same terminal rows.
    // The board + borders take 22 rows; we align side panel lines with them.
    const side = new Array(BOARD_ROWS + 2).fill("");
    side[0] = `  Score: ${score}`;
    side[2] = "  Controls:";
    side[3] = "    \u2190 \u2192  move";
    side[4] = "    \u2193    soft drop";
    side[5] = "    \u2191    rotate";
    side[6] = "    q    quit";

    const lines = [];
    lines.push(horizontalBorder() + side[0]);
    for (let r = 0; r < BOARD_ROWS; r++) {
        lines.push(emptyRow() + side[r + 1]);
    }
    lines.push(horizontalBorder() + side[BOARD_ROWS + 1]);
    return lines.join("\n");
}

module.exports = { render, horizontalBorder, emptyRow, BOARD_COLS, BOARD_ROWS, CELL_WIDTH };

if (require.main === module) {
    process.stdout.write(render(0) + "\n");
}
