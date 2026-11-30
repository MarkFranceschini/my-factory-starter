"use strict";

const assert = require("assert");
const {
    clearLines,
    scoreForLines,
    tick,
    handleKey,
    spawn,
    emptyBoard,
    lockPiece,
    render,
    PIECES,
    BOARD_COLS,
    BOARD_ROWS,
} = require("../index.js");

// clearLines removes a single filled row and prepends an empty row.
{
    const board = emptyBoard();
    // Fill the bottom row.
    for (let c = 0; c < BOARD_COLS; c++) board[BOARD_ROWS - 1][c] = "X";
    // Leave a marker above it so we can see the rows shift down.
    board[BOARD_ROWS - 2][0] = "M";
    const { board: nb, cleared } = clearLines(board);
    assert.strictEqual(cleared, 1, "cleared one row");
    assert.strictEqual(nb.length, BOARD_ROWS, "board height preserved");
    // Marker should now be on the bottom row.
    assert.strictEqual(nb[BOARD_ROWS - 1][0], "M", "marker shifted down");
    // Top row should be empty.
    for (const cell of nb[0]) assert.strictEqual(cell, null, "top row empty");
}

// clearLines removes multiple filled rows at once (a "tetris" = 4 lines).
{
    const board = emptyBoard();
    for (let r = BOARD_ROWS - 4; r < BOARD_ROWS; r++) {
        for (let c = 0; c < BOARD_COLS; c++) board[r][c] = "X";
    }
    const { board: nb, cleared } = clearLines(board);
    assert.strictEqual(cleared, 4, "cleared four rows");
    for (const row of nb) {
        for (const cell of row) assert.strictEqual(cell, null, "board now empty");
    }
}

// clearLines does nothing if no row is full.
{
    const board = emptyBoard();
    board[BOARD_ROWS - 1][0] = "X";
    const { board: nb, cleared } = clearLines(board);
    assert.strictEqual(cleared, 0, "no clears");
    assert.strictEqual(nb[BOARD_ROWS - 1][0], "X", "cell preserved");
}

// scoreForLines matches the classic Tetris schedule.
{
    assert.strictEqual(scoreForLines(0), 0);
    assert.strictEqual(scoreForLines(1), 100);
    assert.strictEqual(scoreForLines(2), 300);
    assert.strictEqual(scoreForLines(3), 500);
    assert.strictEqual(scoreForLines(4), 800);
}

// tick awards score when locking a piece clears a line.
{
    // Pre-fill the bottom row except for the two rightmost cells.
    const board = emptyBoard();
    for (let c = 0; c < BOARD_COLS - 2; c++) board[BOARD_ROWS - 1][c] = "X";
    // Also pre-fill the row above with the same shape to avoid filling
    // more than one row with the O piece.
    // O piece landing at columns 8,9 on the bottom + row above.
    const piece = { type: "O", blocks: PIECES.O, col: BOARD_COLS - 2, row: BOARD_ROWS - 2 };
    let state = {
        score: 0,
        piece,
        board,
        nextType: () => "T",
    };
    // The O piece cannot move down (it's on the floor), so tick locks it.
    state = tick(state);
    assert.strictEqual(state.score, 100, "one line cleared -> +100");
    assert.strictEqual(state.piece.type, "T", "next piece spawned");
    // The bottom row should no longer be full (O's top row shifted into it,
    // bottom 2 cells only).
    const bottom = state.board[BOARD_ROWS - 1];
    const filled = bottom.filter((c) => c != null).length;
    assert.ok(filled < BOARD_COLS, "bottom row no longer full");
}

// handleKey("down") also triggers line clear + score when locking.
{
    const board = emptyBoard();
    for (let c = 0; c < BOARD_COLS - 2; c++) board[BOARD_ROWS - 1][c] = "X";
    const piece = { type: "O", blocks: PIECES.O, col: BOARD_COLS - 2, row: BOARD_ROWS - 2 };
    let state = { score: 0, piece, board, nextType: () => "T" };
    state = handleKey(state, "down");
    assert.strictEqual(state.score, 100, "soft-drop lock clears line, +100");
    assert.strictEqual(state.piece.type, "T", "next piece after soft-drop lock");
}

// render shows the updated score.
{
    const out = render({ score: 1234, board: emptyBoard() });
    assert.ok(out.includes("Score: 1234"), "score appears in render output");
    assert.ok(out.split("\n").length <= 24, "still within 24-row budget");
}

console.log("ok - clear tests passed");
