// Tests for the terminal renderer
const { test } = require('node:test');
const assert = require('node:assert/strict');

const { render } = require('./renderer');
const { createBoard, spawnPiece } = require('./model');

function strippedLines(lines) {
  // Strip ANSI escape codes for counting/inspection
  return lines.map(l => l.replace(/\x1b\[[0-9;]*m/g, ''));
}

test('render returns exactly 24 lines', () => {
  const board = createBoard();
  const piece = spawnPiece(board, 'T');
  const lines = render(board, piece, 0, false);
  assert.equal(lines.length, 24, `Expected 24 lines, got ${lines.length}`);
});

test('render game-over also returns exactly 24 lines', () => {
  const board = createBoard();
  const lines = render(board, null, 100, true);
  assert.equal(lines.length, 24, `Expected 24 lines, got ${lines.length}`);
});

test('score appears in the first line', () => {
  const board = createBoard();
  const lines = strippedLines(render(board, null, 42, false));
  assert.ok(lines[0].includes('Score: 42'), `Score not found in first line: "${lines[0]}"`);
});

test('controls appear in line 23 (index 22)', () => {
  const board = createBoard();
  const lines = strippedLines(render(board, null, 0, false));
  assert.ok(
    lines[22].toLowerCase().includes('quit'),
    `Controls not found in line 23: "${lines[22]}"`
  );
});

test('game-over message appears in line 24 (index 23)', () => {
  const board = createBoard();
  const lines = strippedLines(render(board, null, 0, true));
  assert.ok(
    lines[23].toLowerCase().includes('game over'),
    `Game-over message not found in line 24: "${lines[23]}"`
  );
});

test('no line exceeds 80 visible characters', () => {
  const board = createBoard();
  const piece = spawnPiece(board, 'I');
  const lines = strippedLines(render(board, piece, 9999, false));
  for (let i = 0; i < lines.length; i++) {
    assert.ok(
      lines[i].length <= 80,
      `Line ${i + 1} is too long (${lines[i].length} chars): "${lines[i]}"`
    );
  }
});
