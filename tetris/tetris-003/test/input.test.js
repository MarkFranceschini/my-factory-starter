"use strict";

const assert = require("assert");
const { EventEmitter } = require("events");
const {
    parseKey,
    handleKey,
    rotateBlocks,
    rotatePiece,
    movePiece,
    spawn,
    emptyBoard,
    startInput,
    BOARD_COLS,
    BOARD_ROWS,
    PIECES,
} = require("../index.js");

// parseKey recognizes arrow escape sequences, q/Q, and Ctrl-C.
{
    assert.strictEqual(parseKey("\x1b[D"), "left");
    assert.strictEqual(parseKey("\x1b[C"), "right");
    assert.strictEqual(parseKey("\x1b[B"), "down");
    assert.strictEqual(parseKey("\x1b[A"), "rotate");
    assert.strictEqual(parseKey("q"), "quit");
    assert.strictEqual(parseKey("Q"), "quit");
    assert.strictEqual(parseKey("\x03"), "quit");
    assert.strictEqual(parseKey("x"), null);
    assert.strictEqual(parseKey(""), null);
    assert.strictEqual(parseKey(null), null);
}

// handleKey("left") / ("right") shifts the piece one column when clear.
{
    const s0 = { score: 0, piece: spawn("T"), board: emptyBoard() };
    const col0 = s0.piece.col;
    const sL = handleKey(s0, "left");
    assert.strictEqual(sL.piece.col, col0 - 1, "left moves one column");
    const sR = handleKey(s0, "right");
    assert.strictEqual(sR.piece.col, col0 + 1, "right moves one column");
    // Original state untouched.
    assert.strictEqual(s0.piece.col, col0, "input is pure wrt original state");
}

// Left/right are blocked by the walls.
{
    const p = { ...spawn("T"), col: 0 };
    const s = handleKey({ piece: p, board: emptyBoard() }, "left");
    assert.strictEqual(s.piece.col, 0, "cannot move past left wall");

    const width = Math.max(...PIECES.T.map((b) => b[0])) + 1;
    const p2 = { ...spawn("T"), col: BOARD_COLS - width };
    const s2 = handleKey({ piece: p2, board: emptyBoard() }, "right");
    assert.strictEqual(s2.piece.col, BOARD_COLS - width, "cannot move past right wall");
}

// "down" (soft drop) lowers the piece by one row when it can fall.
{
    const s0 = { score: 0, piece: spawn("T"), board: emptyBoard() };
    const row0 = s0.piece.row;
    const s1 = handleKey(s0, "down");
    assert.strictEqual(s1.piece.row, row0 + 1, "soft drop lowers by one row");
}

// "down" locks the piece and spawns a new one when it can't fall further.
{
    let state = { score: 0, piece: spawn("O"), board: emptyBoard(), nextType: () => "I" };
    // Fall to the floor.
    while (state.piece.type === "O" && state.piece.row + 1 < BOARD_ROWS) {
        state = handleKey(state, "down");
    }
    // One more "down" should lock and spawn I.
    const locked = handleKey(state, "down");
    assert.strictEqual(locked.piece.type, "I", "next piece spawned after lock");
    // Bottom row of board should now contain O blocks.
    const last = locked.board[BOARD_ROWS - 1];
    const hasBlocks = last.some((c) => c === "O");
    assert.ok(hasBlocks, "O piece settled on the floor");
}

// rotateBlocks: known cases.
{
    // I piece: 4 across => 4 tall after one CW rotation.
    const i0 = PIECES.I;
    const i1 = rotateBlocks(i0);
    const maxC = Math.max(...i1.map((b) => b[0]));
    const maxR = Math.max(...i1.map((b) => b[1]));
    assert.strictEqual(maxC, 0, "I rotated is 1 wide");
    assert.strictEqual(maxR, 3, "I rotated is 4 tall");
    // O piece: still 2x2.
    const o1 = rotateBlocks(PIECES.O);
    const set = new Set(o1.map((b) => b[0] + "," + b[1]));
    assert.deepStrictEqual(
        [...set].sort(),
        ["0,0", "0,1", "1,0", "1,1"],
        "O rotated is 2x2"
    );
}

// rotatePiece changes shape when space allows, and is a no-op near walls.
{
    const s0 = { piece: spawn("I"), board: emptyBoard() };
    const s1 = handleKey(s0, "rotate");
    assert.notDeepStrictEqual(
        s1.piece.blocks,
        s0.piece.blocks,
        "I rotation changes blocks"
    );

    // Place vertical I at left wall; rotating to horizontal should still fit (col 0..3).
    const piece = { type: "I", blocks: rotateBlocks(PIECES.I), col: 0, row: 10 };
    const rotated = rotatePiece(piece, emptyBoard());
    // Rotating twice CW returns to horizontal.
    assert.ok(rotated !== piece || rotated.blocks !== piece.blocks, "rotation attempted");

    // Rotation blocked: a piece squeezed into a single column where a wider
    // orientation doesn't fit. Fill the board around a vertical I so it can't rotate.
    const board = emptyBoard();
    for (let c = 0; c < BOARD_COLS; c++) {
        if (c !== 5) board[10][c] = "X";
    }
    const vI = { type: "I", blocks: rotateBlocks(PIECES.I), col: 5, row: 10 };
    const tried = rotatePiece(vI, board);
    assert.strictEqual(tried, vI, "rotation is a no-op when blocked");
}

// handleKey("quit") sets quit flag without mutating original.
{
    const s0 = { piece: spawn("T"), board: emptyBoard() };
    const s1 = handleKey(s0, "quit");
    assert.strictEqual(s1.quit, true, "quit flag set");
    assert.strictEqual(s0.quit, undefined, "original untouched");
}

// Unknown key names are no-ops.
{
    const s0 = { piece: spawn("T"), board: emptyBoard(), score: 3 };
    const s1 = handleKey(s0, "zzz");
    assert.strictEqual(s1.score, 3, "score preserved");
    assert.strictEqual(s1.piece.col, s0.piece.col, "piece unchanged");
}

// startInput: raw mode toggled on, parsed keys delivered, stop() cleans up.
{
    const fake = new EventEmitter();
    let rawOn = null;
    let resumed = 0, paused = 0;
    fake.setRawMode = (v) => { rawOn = v; };
    fake.setEncoding = () => {};
    fake.resume = () => { resumed++; };
    fake.pause = () => { paused++; };

    const keys = [];
    const h = startInput(fake, (k) => keys.push(k));
    assert.strictEqual(rawOn, true, "raw mode enabled");
    assert.strictEqual(resumed, 1, "stdin resumed");

    fake.emit("data", "\x1b[D");
    fake.emit("data", "\x1b[C");
    fake.emit("data", "x"); // unknown: ignored
    fake.emit("data", "q");
    assert.deepStrictEqual(keys, ["left", "right", "quit"]);

    h.stop();
    assert.strictEqual(rawOn, false, "raw mode disabled on stop");
    assert.strictEqual(paused, 1, "stdin paused on stop");
    // After stop, further data is ignored.
    fake.emit("data", "\x1b[D");
    assert.deepStrictEqual(keys, ["left", "right", "quit"], "no more keys after stop");
}

// movePiece helper: directly exposed for completeness.
{
    const p = spawn("T");
    const q = movePiece(p, emptyBoard(), 0, 1);
    assert.strictEqual(q.row, p.row + 1);
}

console.log("ok - input tests passed");
