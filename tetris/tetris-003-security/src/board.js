'use strict';

const { PIECE_TYPES, shape, color, rotationCount } = require('./tetrominoes');

const WIDTH = 10;
const HEIGHT = 20;

// Scoring per number of lines cleared at once (classic BPS-style table).
const LINE_SCORES = [0, 100, 300, 500, 800];

function emptyGrid(width = WIDTH, height = HEIGHT) {
  const grid = [];
  for (let r = 0; r < height; r++) {
    grid.push(new Array(width).fill(null));
  }
  return grid;
}

function cellsOf(piece) {
  const offsets = shape(piece.type, piece.rotation);
  return offsets.map(([r, c]) => [piece.row + r, piece.col + c]);
}

function collides(grid, piece, width = WIDTH, height = HEIGHT) {
  for (const [r, c] of cellsOf(piece)) {
    if (c < 0 || c >= width) return true;
    if (r >= height) return true;
    if (r < 0) continue; // above the top is allowed (spawn zone)
    if (grid[r][c] !== null) return true;
  }
  return false;
}

function spawnPiece(type, width = WIDTH) {
  // Spawn near horizontal center, row 0.
  const col = Math.floor(width / 2) - 2;
  return { type, rotation: 0, row: 0, col };
}

function move(grid, piece, dRow, dCol, width = WIDTH, height = HEIGHT) {
  const next = { ...piece, row: piece.row + dRow, col: piece.col + dCol };
  if (collides(grid, next, width, height)) return null;
  return next;
}

function rotate(grid, piece, direction = 1, width = WIDTH, height = HEIGHT) {
  const count = rotationCount(piece.type);
  const nextRot = ((piece.rotation + direction) % count + count) % count;
  // Simple wall kicks: try no offset, then ±1 col, then ±2 cols (for I piece).
  const kicks = [0, -1, 1, -2, 2];
  for (const k of kicks) {
    const candidate = { ...piece, rotation: nextRot, col: piece.col + k };
    if (!collides(grid, candidate, width, height)) return candidate;
  }
  return null;
}

function lockPiece(grid, piece) {
  for (const [r, c] of cellsOf(piece)) {
    if (r >= 0 && r < grid.length && c >= 0 && c < grid[0].length) {
      grid[r][c] = color(piece.type);
    }
  }
}

function clearLines(grid, width = WIDTH) {
  const kept = grid.filter((row) => row.some((cell) => cell === null));
  const cleared = grid.length - kept.length;
  while (kept.length < grid.length) {
    kept.unshift(new Array(width).fill(null));
  }
  // Mutate in place so callers holding the reference see the update.
  for (let r = 0; r < grid.length; r++) grid[r] = kept[r];
  return cleared;
}

function scoreForLines(lines, level = 1) {
  return (LINE_SCORES[lines] || 0) * level;
}

function randomPieceType(rng = Math.random) {
  return PIECE_TYPES[Math.floor(rng() * PIECE_TYPES.length)];
}

module.exports = {
  WIDTH,
  HEIGHT,
  LINE_SCORES,
  emptyGrid,
  cellsOf,
  collides,
  spawnPiece,
  move,
  rotate,
  lockPiece,
  clearLines,
  scoreForLines,
  randomPieceType,
};
