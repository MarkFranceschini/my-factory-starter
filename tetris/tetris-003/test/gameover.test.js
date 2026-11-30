"use strict";

const assert = require("assert");
const {
    tick,
    handleKey,
    spawn,
    emptyBoard,
    render,
    trySpawnNext,
    BOARD_COLS,
    BOARD_ROWS,
} = require("../index.js");

// A board filled to the top rows will block any spawn: trySpawnNext
// reports gameOver and returns a null piece.
{
    const board = emptyBoard();
    for (let c = 0; c < BOARD_COLS; c++) {
        board[0][c] = "X";
        board[1][c] = "X";
    }
    const { piece, gameOver } = trySpawnNext(board, () => "T");
    assert.strictEqual(piece, null, "no piece when spawn blocked");
    assert.strictEqual(gameOver, true, "gameOver flagged");
}

// A tick on a state whose piece has just locked into a nearly-full stack
// results in gameOver when the next spawn collides with settled blocks.
{
    const board = emptyBoard();
    // Place a block in the T spawn footprint so the next T cannot spawn.
    // T spawns at col=floor((10-3)/2)=3 with cells (3,0),(4,0),(5,0),(4,1).
    // A single block at (4,0) blocks it without forming a full row
    // (which would otherwise be cleared by clearLines).
    board[0][4] = "X";
    // Active piece sitting above the floor somewhere; force a lock by
    // placing it on the bottom row, then call tick so it locks and tries
    // to spawn.
    const piece = { type: "O", blocks: require("../index.js").PIECES.O, col: 4, row: 18 };
    const state = { score: 0, board, piece, nextType: () => "T" };
    // One tick: piece at row 18 can move to 19? O bottom at dr=1 -> row 19.
    // So it can still fall by 0 more rows? pieceBottom = 19, board rows=20
    // so canMoveDown returns false and it locks, clears nothing, spawns T.
    const s1 = tick(state);
    assert.strictEqual(s1.gameOver, true, "tick flags gameOver when next spawn blocked");
    assert.strictEqual(s1.piece, null, "no active piece after game over");
}

// Once gameOver is set, further ticks are no-ops.
{
    const s = { gameOver: true, score: 42, board: emptyBoard(), piece: null };
    const s2 = tick(s);
    assert.strictEqual(s2, s, "tick returns same state when gameOver");
}

// handleKey ignores everything except quit when the game is over.
{
    const s = { gameOver: true, score: 10, board: emptyBoard(), piece: null };
    const left = handleKey(s, "left");
    assert.strictEqual(left, s, "left ignored at game over");
    const down = handleKey(s, "down");
    assert.strictEqual(down, s, "down ignored at game over");
    const rot = handleKey(s, "rotate");
    assert.strictEqual(rot, s, "rotate ignored at game over");
    const quit = handleKey(s, "quit");
    assert.strictEqual(quit.quit, true, "quit still honored at game over");
}

// render shows a GAME OVER message when gameOver, still fits in 24 rows.
{
    const board = emptyBoard();
    const out = render({ score: 0, board, piece: null, gameOver: true });
    const lines = out.split("\n");
    assert.ok(lines.length <= 24, "render fits within 24 rows at game over");
    assert.ok(/GAME OVER/.test(out), "GAME OVER message appears");
    assert.ok(/quit/.test(out), "quit hint appears");
}

// render without gameOver does not show the message.
{
    const out = render({ score: 0, board: emptyBoard(), piece: spawn("T") });
    assert.ok(!/GAME OVER/.test(out), "no GAME OVER when game is live");
}

console.log("ok - game over tests passed");
