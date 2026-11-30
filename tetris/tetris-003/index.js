"use strict";

// Tetris - static board render with an optional active tetromino.
// The playfield is 10 columns x 20 rows. Each cell is rendered as two
// characters ("  " for empty, "[]" for a block) so the board looks roughly
// square in a terminal. Total vertical lines: 1 (top border) + 20 (rows)
// + 1 (bottom border) = 22, inside the 24-row budget from the spec.

const BOARD_COLS = 10;
const BOARD_ROWS = 20;
const CELL = "  "; // empty cell, two characters
const BLOCK = "[]"; // filled cell, two characters
const CELL_WIDTH = CELL.length;

// Piece shapes. Each piece is a list of [col, row] offsets from the piece
// origin. Shapes use the standard Tetris orientations (spawn state).
//
//   I: ####
//   O: ##
//      ##
//   T: ###
//       #
//   S:  ##
//      ##
//   Z: ##
//       ##
//   J: #
//      ###
//   L:   #
//      ###
const PIECES = {
    I: [[0, 0], [1, 0], [2, 0], [3, 0]],
    O: [[0, 0], [1, 0], [0, 1], [1, 1]],
    T: [[0, 0], [1, 0], [2, 0], [1, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]],
    L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
const PIECE_TYPES = Object.keys(PIECES);

function pieceWidth(type) {
    return Math.max(...PIECES[type].map((b) => b[0])) + 1;
}

// Spawn a piece at the top of the board, horizontally centred.
function spawn(type) {
    if (!PIECES[type]) throw new Error("unknown piece: " + type);
    const col = Math.floor((BOARD_COLS - pieceWidth(type)) / 2);
    return { type, blocks: PIECES[type], col, row: 0 };
}

function horizontalBorder() {
    return "+" + "-".repeat(BOARD_COLS * CELL_WIDTH) + "+";
}

function emptyRow() {
    return "|" + CELL.repeat(BOARD_COLS) + "|";
}

// Build a 2D grid of cell strings, with the active piece stamped in.
function buildGrid(piece) {
    const grid = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
        grid.push(new Array(BOARD_COLS).fill(CELL));
    }
    if (piece) {
        for (const [dc, dr] of piece.blocks) {
            const r = piece.row + dr;
            const c = piece.col + dc;
            if (r >= 0 && r < BOARD_ROWS && c >= 0 && c < BOARD_COLS) {
                grid[r][c] = BLOCK;
            }
        }
    }
    return grid;
}

function rowString(grid, r) {
    return "|" + grid[r].join("") + "|";
}

// render accepts either a numeric score (back-compat) or a state object
// { score, piece }. piece is optional; when absent the board is empty.
function render(arg) {
    const state = typeof arg === "object" && arg !== null ? arg : { score: arg };
    const score = state.score || 0;
    const piece = state.piece || null;
    const grid = buildGrid(piece);

    // Side panel lines, aligned with the 22 board rows (incl. borders).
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
        lines.push(rowString(grid, r) + side[r + 1]);
    }
    lines.push(horizontalBorder() + side[BOARD_ROWS + 1]);
    return lines.join("\n");
}

module.exports = {
    render,
    horizontalBorder,
    emptyRow,
    spawn,
    PIECES,
    PIECE_TYPES,
    BOARD_COLS,
    BOARD_ROWS,
    CELL,
    BLOCK,
    CELL_WIDTH,
};

if (require.main === module) {
    // Demo spawn: show a T piece at the top of the board.
    process.stdout.write(render({ score: 0, piece: spawn("T") }) + "\n");
}
