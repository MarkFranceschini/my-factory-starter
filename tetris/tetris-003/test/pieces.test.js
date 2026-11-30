"use strict";

const assert = require("assert");
const {
    render,
    emptyRow,
    spawn,
    PIECES,
    PIECE_TYPES,
    BOARD_COLS,
    BOARD_ROWS,
    CELL_WIDTH,
    BLOCK,
} = require("../index.js");

// All 7 standard tetromino types are defined, each with exactly 4 blocks.
{
    const expected = ["I", "O", "T", "S", "Z", "J", "L"].sort();
    assert.deepStrictEqual(PIECE_TYPES.slice().sort(), expected, "7 piece types");
    for (const t of expected) {
        const blocks = PIECES[t];
        assert.strictEqual(blocks.length, 4, `${t} has 4 blocks`);
        // All offsets are non-negative integers.
        for (const [c, r] of blocks) {
            assert.ok(Number.isInteger(c) && c >= 0, `${t} col offset ok`);
            assert.ok(Number.isInteger(r) && r >= 0, `${t} row offset ok`);
        }
        // Offsets are unique within a piece.
        const keys = new Set(blocks.map(([c, r]) => `${c},${r}`));
        assert.strictEqual(keys.size, 4, `${t} blocks unique`);
    }
}

// spawn() places the piece at the top of the board, horizontally centred,
// and uses the defined block offsets.
{
    for (const t of PIECE_TYPES) {
        const p = spawn(t);
        assert.strictEqual(p.type, t, `${t} type`);
        assert.strictEqual(p.row, 0, `${t} spawns at row 0`);
        assert.strictEqual(p.blocks, PIECES[t], `${t} uses defined blocks`);
        const width = Math.max(...PIECES[t].map((b) => b[0])) + 1;
        assert.ok(p.col >= 0, `${t} col >= 0`);
        assert.ok(p.col + width <= BOARD_COLS, `${t} fits horizontally`);
        // Centred: left margin and right margin differ by at most 1.
        const left = p.col;
        const right = BOARD_COLS - (p.col + width);
        assert.ok(Math.abs(left - right) <= 1, `${t} roughly centred`);
    }
}

// spawn() throws on an unknown piece type.
assert.throws(() => spawn("X"), /unknown piece/);

// render() draws the piece's blocks as BLOCK characters on the top rows
// of the board, leaving the rest of the board empty.
{
    const piece = spawn("T");
    const out = render({ score: 0, piece });
    const lines = out.split("\n");
    // Board lines are lines[1..BOARD_ROWS]; each starts with '|' then
    // BOARD_COLS * CELL_WIDTH cell chars, then '|'.
    function cellAt(r, c) {
        const line = lines[1 + r];
        const start = 1 + c * CELL_WIDTH;
        return line.slice(start, start + CELL_WIDTH);
    }
    // Every piece block should appear as BLOCK on the board.
    for (const [dc, dr] of piece.blocks) {
        assert.strictEqual(
            cellAt(piece.row + dr, piece.col + dc),
            BLOCK,
            `T block drawn at row ${piece.row + dr} col ${piece.col + dc}`
        );
    }
    // Rows below the piece are still empty.
    const empty = emptyRow();
    for (let r = 2; r < BOARD_ROWS; r++) {
        const boardSegment = lines[1 + r].slice(0, 2 + BOARD_COLS * CELL_WIDTH);
        assert.strictEqual(boardSegment, empty, `row ${r} untouched`);
    }
}

// render() without a piece still produces an empty board (back-compat).
{
    const out = render(0);
    const lines = out.split("\n");
    const empty = emptyRow();
    for (let r = 0; r < BOARD_ROWS; r++) {
        const boardSegment = lines[1 + r].slice(0, 2 + BOARD_COLS * CELL_WIDTH);
        assert.strictEqual(boardSegment, empty, `row ${r} empty`);
    }
    assert.ok(lines.length <= 24, "still within 24-row budget");
}

// render(state) still respects the 24-row budget when a piece is drawn.
{
    const out = render({ score: 99, piece: spawn("I") });
    const lines = out.split("\n");
    assert.strictEqual(lines.length, BOARD_ROWS + 2, "line count unchanged");
    assert.ok(lines.length <= 24, "fits in 24 rows");
    assert.ok(lines[0].includes("Score: 99"), "score still shown");
}

// Each piece type, when spawned and rendered, draws exactly 4 BLOCK cells
// on the board.
{
    for (const t of PIECE_TYPES) {
        const out = render({ score: 0, piece: spawn(t) });
        const lines = out.split("\n").slice(1, 1 + BOARD_ROWS);
        let count = 0;
        for (const line of lines) {
            const inner = line.slice(1, 1 + BOARD_COLS * CELL_WIDTH);
            for (let c = 0; c < BOARD_COLS; c++) {
                if (inner.slice(c * CELL_WIDTH, (c + 1) * CELL_WIDTH) === BLOCK) {
                    count++;
                }
            }
        }
        assert.strictEqual(count, 4, `${t} draws 4 blocks`);
    }
}

console.log("ok - piece tests passed");
