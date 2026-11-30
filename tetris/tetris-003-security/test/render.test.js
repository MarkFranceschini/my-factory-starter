'use strict';

const assert = require('assert');
const { emptyGrid, spawnPiece } = require('../src/board');
const { render, MAX_ROWS } = require('../src/render');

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

function baseState(overrides = {}) {
  return Object.assign(
    {
      grid: emptyGrid(),
      piece: spawnPiece('T'),
      score: 0,
      lines: 0,
      level: 1,
      nextType: 'I',
      gameOver: false,
    },
    overrides,
  );
}

test('rendered display fits within 24 rows (normal play)', () => {
  const lines = render(baseState());
  assert.ok(lines.length <= MAX_ROWS, `rendered ${lines.length} rows (> ${MAX_ROWS})`);
  assert.ok(lines.length >= 22, `expected at least the board + borders`);
});

test('rendered display fits within 24 rows (game over)', () => {
  const lines = render(baseState({ gameOver: true, score: 1234 }));
  assert.ok(lines.length <= MAX_ROWS, `rendered ${lines.length} rows (> ${MAX_ROWS})`);
  const joined = lines.join('\n');
  assert.ok(joined.includes('GAME OVER'), 'expected a GAME OVER banner in the output');
});

test('side panel shows score, lines, level and controls', () => {
  const lines = render(baseState({ score: 42, lines: 3, level: 2 }));
  const joined = lines.join('\n');
  assert.ok(joined.includes('SCORE: 42'));
  assert.ok(joined.includes('LINES: 3'));
  assert.ok(joined.includes('LEVEL: 2'));
  assert.ok(joined.includes('CONTROLS:'));
  assert.ok(/move/.test(joined));
  assert.ok(/rotate/.test(joined));
  assert.ok(/quit/.test(joined));
});

test('board has borders and shows the active piece', () => {
  const lines = render(baseState());
  // Top border runs along the full board width
  const top = lines[0];
  assert.ok(/^\+-+\+/.test(top), `bad top border: ${top}`);
  // Some board cell should be filled by the piece
  const anyPieceCell = lines.slice(1, 21).some((l) => l.includes('[]'));
  assert.ok(anyPieceCell, 'expected active piece cells in the board');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
