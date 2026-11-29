const assert = require("assert");
const {
  COLS,
  ROWS,
  LAYOUT,
  PIECES,
  LINE_SCORES,
  KEYS,
  randomPiece,
  cellsOf,
  makeBoard,
  collides,
  lockPiece,
  clearLines,
  createGame,
  attachInput,
  renderGame,
} = require("..");

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
    passed++;
  } catch (e) {
    console.error(`  FAIL ${name}: ${e.message}`);
    failed++;
  }
}

// Deterministic RNG sequence helper.
function seqRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("LAYOUT total height fits within 24 terminal rows", () => {
  assert.strictEqual(LAYOUT.totalHeight, 23);
  assert.ok(LAYOUT.totalHeight <= LAYOUT.maxTerminalRows);
});

test("makeBoard yields an empty 10x20 grid", () => {
  const b = makeBoard();
  assert.strictEqual(b.length, ROWS);
  assert.strictEqual(b[0].length, COLS);
  assert.ok(b.flat().every((c) => c === null));
});

test("PIECES has all 7 tetrominoes", () => {
  assert.deepStrictEqual(KEYS.sort(), ["I", "J", "L", "O", "S", "T", "Z"]);
});

test("LINE_SCORES is standard Tetris scoring", () => {
  assert.deepStrictEqual(LINE_SCORES, [0, 100, 300, 500, 800]);
});

test("randomPiece is deterministic with injected RNG", () => {
  const p = randomPiece(() => 0);
  assert.strictEqual(p.kind, KEYS[0]);
  const p2 = randomPiece(() => 0.5);
  assert.strictEqual(p2.kind, KEYS[Math.floor(0.5 * KEYS.length)]);
  // Same RNG yields same sequence.
  const seq = (vals => { let i=0; return () => vals[i++]; })([0.1, 0.4, 0.8]);
  const a = randomPiece(seq).kind;
  const b = randomPiece(seq).kind;
  const c = randomPiece(seq).kind;
  assert.strictEqual(a, KEYS[Math.floor(0.1 * KEYS.length)]);
  assert.strictEqual(b, KEYS[Math.floor(0.4 * KEYS.length)]);
  assert.strictEqual(c, KEYS[Math.floor(0.8 * KEYS.length)]);
});

test("cellsOf returns piece cells translated by row/col", () => {
  const p = { kind: "O", rotation: 0, row: 5, col: 4 };
  const cells = cellsOf(p);
  assert.deepStrictEqual(
    cells.sort(),
    [[5, 5], [5, 6], [6, 5], [6, 6]].sort(),
  );
});

test("collides detects floor and wall", () => {
  const board = makeBoard();
  assert.ok(collides(board, { kind: "O", rotation: 0, row: ROWS - 1, col: 0 }));
  assert.ok(collides(board, { kind: "O", rotation: 0, row: 0, col: -2 }));
  assert.ok(!collides(board, { kind: "O", rotation: 0, row: 0, col: 3 }));
});

test("lockPiece writes piece color onto board", () => {
  const board = makeBoard();
  lockPiece(board, { kind: "O", rotation: 0, row: 0, col: 3 });
  assert.strictEqual(board[0][4], "yellow");
  assert.strictEqual(board[1][5], "yellow");
});

test("clearLines removes full rows and reports count", () => {
  const board = makeBoard();
  board[ROWS - 1] = Array(COLS).fill("red");
  board[ROWS - 2] = Array(COLS).fill("red");
  const n = clearLines(board);
  assert.strictEqual(n, 2);
  assert.ok(board[ROWS - 1].every((c) => c === null));
});

test("createGame exposes state and starts not game-over on empty board", () => {
  const g = createGame({ rng: () => 0 });
  assert.strictEqual(g.state.gameOver, false);
  assert.strictEqual(g.state.score, 0);
  assert.strictEqual(g.state.level, 1);
  assert.ok(g.state.current);
  assert.ok(g.state.next);
});

test("hard drop locks the piece and spawns next", () => {
  const g = createGame({ rng: () => 0 }); // all I pieces
  const firstKind = g.state.current.kind;
  g.hardDrop();
  // Some cells near bottom are now filled.
  const filled = g.state.board.flat().filter((c) => c).length;
  assert.strictEqual(filled, 4);
  // Current is a freshly-spawned piece.
  assert.strictEqual(g.state.current.row, 0);
  assert.strictEqual(g.state.current.kind, firstKind); // rng constant → same kind
});

test("tick drops piece by one row", () => {
  const g = createGame({ rng: () => 0 });
  const r0 = g.state.current.row;
  g.tick();
  assert.strictEqual(g.state.current.row, r0 + 1);
});

test("hardDrop that completes a row credits LINE_SCORES[1]*level via createGame", () => {
  const g = createGame({ rng: () => 0 }); // all I pieces, horizontal (rotation 0) spans cols 3..6
  // Prefill bottom row with gaps at cols 3..6 so an I spawned at col=3 completes it on landing.
  const row = Array(COLS).fill("red");
  for (let c = 3; c <= 6; c++) row[c] = null;
  g.state.board[ROWS - 1] = row;
  g.hardDrop();
  assert.strictEqual(g.state.linesCleared, 1);
  assert.strictEqual(g.state.score, LINE_SCORES[1] * 1);
  assert.strictEqual(g.state.level, 1);
  // The cleared row is gone; bottom row is now empty (board shifted down).
  assert.ok(g.state.board[ROWS - 1].every((c) => c === null));
});

test("four-line clear (tetris) credits LINE_SCORES[4]*level", () => {
  const g = createGame({ rng: () => 0 }); // horizontal I at col=3
  // Prefill bottom 4 rows with gaps at cols 3..6; a vertical I would be ideal,
  // but we hardDrop the horizontal I four times with the stack arranged so each
  // drop completes exactly one of those rows. Instead, use the vertical I by
  // rotating once (rotation 1 is a vertical column at col+2).
  for (let r = ROWS - 4; r < ROWS; r++) {
    const row = Array(COLS).fill("red");
    row[5] = null; // the vertical I at col=3, rotation 1 occupies col 5
    g.state.board[r] = row;
  }
  g.tryRotate(); // rotate I to vertical
  g.hardDrop();
  assert.strictEqual(g.state.linesCleared, 4);
  assert.strictEqual(g.state.score, LINE_SCORES[4] * 1);
});

test("level advances after 10 cleared lines", () => {
  const g = createGame({ rng: () => 0 });
  g.state.linesCleared = 9;
  // One more single clear via hardDrop should push linesCleared to 10 and level to 2.
  const row = Array(COLS).fill("red");
  for (let c = 3; c <= 6; c++) row[c] = null;
  g.state.board[ROWS - 1] = row;
  g.hardDrop();
  assert.strictEqual(g.state.linesCleared, 10);
  assert.strictEqual(g.state.level, 2);
});

test("game over when spawn collides with stack", () => {
  const g = createGame({ rng: () => 0 });
  // Fill top rows with a gap at col 0 so they aren't line-cleared on lock,
  // guaranteeing the next spawn collides.
  for (let r = 0; r < 4; r++) {
    const row = Array(COLS).fill("red");
    row[0] = null;
    g.state.board[r] = row;
  }
  g.hardDrop();
  assert.strictEqual(g.state.gameOver, true);
});

test("gravityDelay shrinks with level", () => {
  const g = createGame({ rng: () => 0 });
  const d1 = g.gravityDelay();
  g.state.level = 5;
  const d5 = g.gravityDelay();
  assert.ok(d5 < d1);
  assert.ok(d5 >= 100);
});

// --- input handling tests ---

// Minimal fake blessed screen: records key bindings and lets tests fire them.
function fakeScreen() {
  const bindings = []; // { keys, handler }
  return {
    bindings,
    key(keys, handler) {
      const arr = Array.isArray(keys) ? keys : [keys];
      bindings.push({ keys: arr, handler });
    },
    press(key) {
      let fired = 0;
      for (const b of bindings) {
        if (b.keys.includes(key)) {
          b.handler();
          fired++;
        }
      }
      return fired;
    },
  };
}

test("attachInput wires left/right to tryMove(0,\u00b11)", () => {
  const g = createGame({ rng: () => 0 });
  const s = fakeScreen();
  let rendered = 0;
  attachInput(s, g, () => rendered++, () => {});
  const c0 = g.state.current.col;
  assert.strictEqual(s.press("left"), 1);
  assert.strictEqual(g.state.current.col, c0 - 1);
  assert.strictEqual(s.press("right"), 1);
  assert.strictEqual(g.state.current.col, c0);
  // 'a' and 'd' are alt bindings for left/right.
  s.press("a");
  assert.strictEqual(g.state.current.col, c0 - 1);
  s.press("d");
  assert.strictEqual(g.state.current.col, c0);
  assert.ok(rendered >= 4);
});

test("attachInput wires down to softDrop (one row)", () => {
  const g = createGame({ rng: () => 0 });
  const s = fakeScreen();
  attachInput(s, g, () => {}, () => {});
  const r0 = g.state.current.row;
  s.press("down");
  assert.strictEqual(g.state.current.row, r0 + 1);
  s.press("s");
  assert.strictEqual(g.state.current.row, r0 + 2);
});

test("attachInput wires up/x/w to tryRotate", () => {
  const g = createGame({ rng: () => 0 }); // I piece
  const s = fakeScreen();
  attachInput(s, g, () => {}, () => {});
  assert.strictEqual(g.state.current.rotation, 0);
  s.press("up");
  assert.strictEqual(g.state.current.rotation, 1);
  s.press("x");
  assert.strictEqual(g.state.current.rotation, 2);
  s.press("w");
  assert.strictEqual(g.state.current.rotation, 3);
});

test("attachInput wires space to hardDrop", () => {
  const g = createGame({ rng: () => 0 });
  const s = fakeScreen();
  attachInput(s, g, () => {}, () => {});
  s.press("space");
  // Hard drop locks the piece and spawns a fresh one at row 0.
  const filled = g.state.board.flat().filter((c) => c).length;
  assert.strictEqual(filled, 4);
  assert.strictEqual(g.state.current.row, 0);
});

test("attachInput wires q and C-c to onQuit", () => {
  const g = createGame({ rng: () => 0 });
  const s = fakeScreen();
  let quits = 0;
  attachInput(s, g, () => {}, () => quits++);
  s.press("q");
  s.press("C-c");
  assert.strictEqual(quits, 2);
});

test("renderGame returns board/side/status strings", () => {
  const g = createGame({ rng: () => 0 });
  const parts = renderGame(g.state);
  assert.strictEqual(typeof parts.board, "string");
  assert.strictEqual(typeof parts.side, "string");
  assert.strictEqual(typeof parts.status, "string");
  // Board has one line per row.
  assert.strictEqual(parts.board.split("\n").length, ROWS);
});

test("renderGame side panel shows Next, Score, Lines, Level, Controls", () => {
  const g = createGame({ rng: () => 0 });
  const parts = renderGame(g.state);
  assert.ok(parts.side.includes("Next:"));
  assert.ok(parts.side.includes("Score:"));
  assert.ok(parts.side.includes("Lines:"));
  assert.ok(parts.side.includes("Level:"));
  assert.ok(parts.side.includes("Controls:"));
  assert.ok(parts.side.includes("quit"));
});

test("renderGame status is empty while playing, GAME OVER when gameOver", () => {
  const g = createGame({ rng: () => 0 });
  assert.strictEqual(renderGame(g.state).status, "");
  g.state.gameOver = true;
  assert.ok(renderGame(g.state).status.includes("GAME OVER"));
});

test("renderGame draws the current piece on the board view", () => {
  const g = createGame({ rng: () => 0 });
  const color = PIECES[g.state.current.kind].color;
  const parts = renderGame(g.state);
  assert.ok(parts.board.includes(`{${color}-bg}`));
});

test("render output fits within the 24-row terminal budget", () => {
  const g = createGame({ rng: () => 0 });
  const parts = renderGame(g.state);
  // Board rows + 2 border rows + 1 status row.
  const displayRows = parts.board.split("\n").length + 2 + 1;
  assert.ok(displayRows <= LAYOUT.maxTerminalRows, `display rows ${displayRows} > 24`);
  // Side panel must also fit inside its box (ROWS+2 with border -> ROWS content rows).
  assert.ok(parts.side.split("\n").length <= LAYOUT.sideBoxHeight - 2);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
