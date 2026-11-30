'use strict';

// Minimal test runner: no external deps, just assertions and exit code.
const assert = require('assert');
const {
  WIDTH,
  HEIGHT,
  emptyGrid,
  collides,
  spawnPiece,
  move,
  rotate,
  lockPiece,
  clearLines,
  scoreForLines,
} = require('../src/board');
const { PIECE_TYPES, shape, rotationCount } = require('../src/tetrominoes');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok  - ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL - ${name}`);
    console.error(err && err.stack ? err.stack : err);
    failed++;
  }
}

test('all 7 tetromino types exist with at least one rotation', () => {
  assert.strictEqual(PIECE_TYPES.length, 7);
  for (const t of PIECE_TYPES) {
    assert.ok(rotationCount(t) >= 1, `${t} needs rotations`);
    for (let r = 0; r < rotationCount(t); r++) {
      assert.strictEqual(shape(t, r).length, 4, `${t} rotation ${r} must have 4 cells`);
    }
  }
});

test('spawnPiece places piece near the top-center', () => {
  const p = spawnPiece('T');
  assert.strictEqual(p.row, 0);
  assert.strictEqual(p.col, Math.floor(WIDTH / 2) - 2);
});

test('empty grid has no collisions for a spawned piece', () => {
  const grid = emptyGrid();
  for (const t of PIECE_TYPES) {
    assert.ok(!collides(grid, spawnPiece(t)), `${t} collides on empty grid`);
  }
});

test('left/right walls block horizontal movement', () => {
  const grid = emptyGrid();
  let p = spawnPiece('O');
  // Move all the way left
  while (true) {
    const next = move(grid, p, 0, -1);
    if (!next) break;
    p = next;
  }
  // Now we should be against the left wall.
  assert.strictEqual(move(grid, p, 0, -1), null);
});

test('floor stops downward movement', () => {
  const grid = emptyGrid();
  let p = spawnPiece('O');
  let steps = 0;
  while (true) {
    const next = move(grid, p, 1, 0);
    if (!next) break;
    p = next;
    steps++;
    if (steps > 100) throw new Error('fell forever');
  }
  // One more step must fail.
  assert.strictEqual(move(grid, p, 1, 0), null);
});

test('rotation produces a valid state on empty grid', () => {
  const grid = emptyGrid();
  const p = spawnPiece('T');
  const r = rotate(grid, p, 1);
  assert.ok(r);
  assert.notStrictEqual(r.rotation, p.rotation);
});

test('lockPiece marks board cells', () => {
  const grid = emptyGrid();
  const p = { type: 'O', rotation: 0, row: HEIGHT - 2, col: 0 };
  lockPiece(grid, p);
  assert.ok(grid[HEIGHT - 1][0] !== null);
  assert.ok(grid[HEIGHT - 1][1] !== null);
  assert.ok(grid[HEIGHT - 2][0] !== null);
  assert.ok(grid[HEIGHT - 2][1] !== null);
});

test('clearLines removes full rows and returns count', () => {
  const grid = emptyGrid();
  // Fill the bottom two rows
  for (let c = 0; c < WIDTH; c++) {
    grid[HEIGHT - 1][c] = 'red';
    grid[HEIGHT - 2][c] = 'red';
  }
  // Put a marker two rows above so we can confirm it shifted down.
  grid[HEIGHT - 4][3] = 'blue';
  const cleared = clearLines(grid);
  assert.strictEqual(cleared, 2);
  // Bottom rows should now be empty again (grid should still be full height).
  assert.strictEqual(grid.length, HEIGHT);
  for (let c = 0; c < WIDTH; c++) {
    assert.strictEqual(grid[HEIGHT - 1][c], null);
  }
  // The blue marker shifted down by 2.
  assert.strictEqual(grid[HEIGHT - 2][3], 'blue');
});

test('scoreForLines follows the classic 100/300/500/800 table', () => {
  assert.strictEqual(scoreForLines(0), 0);
  assert.strictEqual(scoreForLines(1), 100);
  assert.strictEqual(scoreForLines(2), 300);
  assert.strictEqual(scoreForLines(3), 500);
  assert.strictEqual(scoreForLines(4), 800);
  assert.strictEqual(scoreForLines(1, 2), 200);
});

test('collision with locked cells is detected', () => {
  const grid = emptyGrid();
  // Fill the bottom row completely except where the piece sits.
  for (let c = 0; c < WIDTH; c++) grid[HEIGHT - 1][c] = 'red';
  const p = { type: 'O', rotation: 0, row: HEIGHT - 3, col: 0 };
  // O piece occupies rows [row, row+1]; moving down would put its
  // bottom cells into the filled row, so it must be blocked.
  const blocked = move(grid, p, 1, 0);
  assert.strictEqual(blocked, null);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
