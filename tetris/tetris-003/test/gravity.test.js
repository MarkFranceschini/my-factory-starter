"use strict";

const assert = require("assert");
const {
    tick,
    spawn,
    canMoveDown,
    pieceBottom,
    startGravity,
    render,
    BOARD_ROWS,
    TICK_MS,
} = require("../index.js");

// TICK_MS is a positive number so npm start can use it as an interval.
assert.ok(typeof TICK_MS === "number" && TICK_MS > 0, "TICK_MS is positive");

// pieceBottom reflects the lowest block row of the piece.
{
    const p = spawn("I"); // horizontal, all dr = 0
    assert.strictEqual(pieceBottom(p), 0, "I bottom at row 0 on spawn");
    const p2 = tick({ piece: p }).piece;
    assert.strictEqual(pieceBottom(p2), 1, "after one tick, I bottom at row 1");
}

// canMoveDown is true at spawn and false when resting on the floor.
{
    const p = spawn("T");
    assert.ok(canMoveDown(p), "piece can fall at spawn");
    // Drop the piece manually to the floor (without triggering lock).
    let piece = p;
    while (canMoveDown(piece)) piece = { ...piece, row: piece.row + 1 };
    assert.strictEqual(canMoveDown(piece), false, "cannot fall past floor");
    assert.strictEqual(
        pieceBottom(piece),
        BOARD_ROWS - 1,
        "piece rests on bottom row"
    );
}

// Each tick drops the piece exactly one row while it can fall.
{
    let state = { score: 0, piece: spawn("O") };
    const startRow = state.piece.row;
    state = tick(state);
    assert.strictEqual(state.piece.row, startRow + 1, "row +1 after one tick");
    state = tick(state);
    assert.strictEqual(state.piece.row, startRow + 2, "row +2 after two ticks");
}

// tick returns a new piece object (does not mutate the previous one).
{
    const state0 = { score: 0, piece: spawn("L") };
    const row0 = state0.piece.row;
    const state1 = tick(state0);
    assert.strictEqual(state0.piece.row, row0, "original piece row unchanged");
    assert.notStrictEqual(state1.piece, state0.piece, "new piece object");
}

// tick with no piece spawns a new one; score is preserved.
{
    const s = tick({ score: 5, nextType: () => "T" });
    assert.ok(s.piece, "a piece is spawned when none exists");
    assert.strictEqual(s.piece.type, "T", "spawned piece uses nextType");
    assert.strictEqual(s.score, 5, "score preserved");
}

// startGravity: uses injected timers, draws initial state, then every tick.
{
    const drawn = [];
    let scheduled = null;
    const fakeSetInterval = (fn, ms) => {
        scheduled = { fn, ms };
        return 42;
    };
    let cleared = null;
    const fakeClearInterval = (id) => { cleared = id; };

    const state = { score: 0, piece: spawn("T") };
    const handle = startGravity(
        state,
        (s) => drawn.push(s.piece ? s.piece.row : null),
        123,
        fakeSetInterval,
        fakeClearInterval
    );
    assert.strictEqual(drawn.length, 1, "initial draw happened");
    assert.strictEqual(drawn[0], 0, "initial piece at row 0");
    assert.ok(scheduled, "interval scheduled");
    assert.strictEqual(scheduled.ms, 123, "custom interval used");

    // Fire a few ticks manually; piece should descend.
    scheduled.fn();
    scheduled.fn();
    assert.deepStrictEqual(drawn, [0, 1, 2], "piece dropped one row per tick");

    handle.stop();
    assert.strictEqual(cleared, 42, "clearInterval called with id");
}

// Rendering a mid-fall state keeps the board within the 24-row budget.
{
    let state = { score: 0, piece: spawn("T") };
    for (let i = 0; i < 5; i++) state = tick(state);
    const lines = render(state).split("\n");
    assert.ok(lines.length <= 24, "still within 24 rows mid-fall");
}

console.log("ok - gravity tests passed");
