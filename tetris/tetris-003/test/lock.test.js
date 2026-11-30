"use strict";

const assert = require("assert");
const {
    tick,
    spawn,
    canMoveDown,
    pieceFits,
    lockPiece,
    emptyBoard,
    render,
    BOARD_COLS,
    BOARD_ROWS,
    BLOCK,
    CELL_WIDTH,
    PIECES,
} = require("../index.js");

// emptyBoard: 20 rows x 10 columns, all null.
{
    const b = emptyBoard();
    assert.strictEqual(b.length, BOARD_ROWS, "board has 20 rows");
    for (const row of b) {
        assert.strictEqual(row.length, BOARD_COLS, "row has 10 columns");
        for (const cell of row) assert.strictEqual(cell, null, "cell is null");
    }
}

// lockPiece stamps the piece's type into the board at the piece's cells
// and does not mutate the original board.
{
    const board = emptyBoard();
    const piece = { type: "O", blocks: PIECES.O, col: 4, row: 18 };
    const nb = lockPiece(piece, board);
    for (const [dc, dr] of piece.blocks) {
        assert.strictEqual(nb[piece.row + dr][piece.col + dc], "O", "O stamped");
    }
    // Original board untouched.
    for (const row of board) {
        for (const cell of row) assert.strictEqual(cell, null, "original clean");
    }
}

// canMoveDown respects settled blocks, not just the floor.
{
    const board = emptyBoard();
    // Place a settled block in the middle of the board.
    board[5][4] = "X";
    // A T piece hovering just above the obstacle should not be able to drop
    // onto the obstructed cell.
    const piece = { type: "T", blocks: PIECES.T, col: 3, row: 3 };
    // T blocks (col offsets 0,1,2 at dr=0 and col 1 at dr=1), so at row 3
    // the bottom block is at (col 4, row 4). Dropping puts it at (4,5).
    assert.strictEqual(
        canMoveDown(piece, board),
        false,
        "cannot fall onto settled block"
    );
    // Same piece with a clear board can fall.
    assert.ok(canMoveDown(piece, emptyBoard()), "falls freely without obstacle");
}

// pieceFits rejects moves into walls and into settled blocks.
{
    const board = emptyBoard();
    board[0][0] = "X";
    const piece = { type: "O", blocks: PIECES.O, col: 0, row: 0 };
    // Sitting on top of the settled cell -> doesn't fit at current spot.
    assert.strictEqual(pieceFits(piece, board, 0, 0), false, "overlap rejected");
    // Shifted right by 2 cols, clear of obstacle -> fits.
    assert.ok(pieceFits(piece, board, 2, 0), "clear shift fits");
    // Shifted past the right wall -> rejected.
    assert.strictEqual(
        pieceFits(piece, board, BOARD_COLS, 0),
        false,
        "wall rejected"
    );
}

// tick locks the piece when it can no longer fall, stamps it into the
// board, and spawns the next piece from nextType at the top.
{
    const types = ["T", "O"];
    let i = 0;
    const nextType = () => types[i++ % types.length];
    let state = {
        score: 0,
        piece: spawn("I"), // 4-wide horizontal bar
        board: emptyBoard(),
        nextType,
    };
    // Drop the I piece until it locks. canMoveDown governs when tick locks.
    let locked = false;
    for (let n = 0; n < 50; n++) {
        const before = state.piece;
        state = tick(state);
        if (state.piece !== before && state.piece.type !== "I") {
            locked = true;
            break;
        }
    }
    assert.ok(locked, "I piece eventually locks and next spawns");
    assert.strictEqual(state.piece.type, "T", "next piece is T per nextType");
    assert.strictEqual(state.piece.row, 0, "next piece spawns at top");
    // The I piece should have landed on the floor row and be present in the board.
    const bottomRow = state.board[BOARD_ROWS - 1];
    const count = bottomRow.filter((c) => c === "I").length;
    assert.strictEqual(count, 4, "4 I-blocks landed on bottom row");
}

// Two pieces in a row: the second lands on top of the first (stacking).
{
    const types = ["O", "O", "O"];
    let i = 0;
    const nextType = () => types[i++ % types.length];
    let state = {
        score: 0,
        piece: spawn("O"),
        board: emptyBoard(),
        nextType,
    };
    // Run enough ticks for two O pieces to lock.
    let locks = 0;
    let prevType = state.piece;
    for (let n = 0; n < 200 && locks < 2; n++) {
        const before = state.piece;
        state = tick(state);
        if (state.piece !== before && state.piece !== prevType) {
            // tick returns a fresh piece object every call; count locks by
            // detecting newly settled cells instead.
        }
        // Count settled cells.
        let settled = 0;
        for (const row of state.board) {
            for (const c of row) if (c != null) settled++;
        }
        locks = Math.floor(settled / 4);
        prevType = state.piece;
    }
    assert.ok(locks >= 2, "at least two O pieces locked");
    // Verify no row has more than BOARD_COLS filled cells (no overlap).
    for (const row of state.board) {
        const filled = row.filter((c) => c != null).length;
        assert.ok(filled <= BOARD_COLS, "no overrun in a row");
    }
    // Verify the stack: at least one settled cell above the bottom row.
    let hasUpper = false;
    for (let r = 0; r < BOARD_ROWS - 2; r++) {
        for (const c of state.board[r]) if (c != null) hasUpper = true;
    }
    assert.ok(hasUpper, "second O stacked above the first");
}

// render draws settled blocks from the board.
{
    const board = emptyBoard();
    board[BOARD_ROWS - 1][0] = "X";
    board[BOARD_ROWS - 1][BOARD_COLS - 1] = "X";
    const out = render({ score: 0, board });
    const lines = out.split("\n");
    const bottomRow = lines[1 + (BOARD_ROWS - 1)];
    // First cell after the border:
    assert.strictEqual(bottomRow.slice(1, 1 + CELL_WIDTH), BLOCK, "left settled block drawn");
    // Last cell before the border:
    const lastStart = 1 + (BOARD_COLS - 1) * CELL_WIDTH;
    assert.strictEqual(
        bottomRow.slice(lastStart, lastStart + CELL_WIDTH),
        BLOCK,
        "right settled block drawn"
    );
    assert.ok(lines.length <= 24, "still fits within 24 rows");
}

console.log("ok - lock tests passed");
