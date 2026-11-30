'use strict';

// Each tetromino is a list of rotation states. Each state is a list of
// [row, col] offsets from the piece's origin. Origins are chosen so that
// pieces spawn near the top-middle of a 10-wide board.
//
// Rotations are enumerated explicitly (rather than computed) so behaviour
// is predictable and easy to test.

const TETROMINOES = {
  I: {
    color: 'cyan',
    rotations: [
      [[1, 0], [1, 1], [1, 2], [1, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 1], [1, 1], [2, 1], [3, 1]],
    ],
  },
  O: {
    color: 'yellow',
    rotations: [
      [[0, 0], [0, 1], [1, 0], [1, 1]],
    ],
  },
  T: {
    color: 'magenta',
    rotations: [
      [[0, 1], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 1]],
      [[0, 1], [1, 0], [1, 1], [2, 1]],
    ],
  },
  S: {
    color: 'green',
    rotations: [
      [[0, 1], [0, 2], [1, 0], [1, 1]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 1], [1, 2], [2, 0], [2, 1]],
      [[0, 0], [1, 0], [1, 1], [2, 1]],
    ],
  },
  Z: {
    color: 'red',
    rotations: [
      [[0, 0], [0, 1], [1, 1], [1, 2]],
      [[0, 2], [1, 1], [1, 2], [2, 1]],
      [[1, 0], [1, 1], [2, 1], [2, 2]],
      [[0, 1], [1, 0], [1, 1], [2, 0]],
    ],
  },
  J: {
    color: 'blue',
    rotations: [
      [[0, 0], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [0, 2], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 0], [2, 1]],
    ],
  },
  L: {
    color: 'white',
    rotations: [
      [[0, 2], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [1, 2], [2, 0]],
      [[0, 0], [0, 1], [1, 1], [2, 1]],
    ],
  },
};

const PIECE_TYPES = Object.keys(TETROMINOES);

function shape(type, rotation) {
  const def = TETROMINOES[type];
  if (!def) throw new Error(`unknown tetromino type: ${type}`);
  const r = ((rotation % def.rotations.length) + def.rotations.length) % def.rotations.length;
  return def.rotations[r];
}

function color(type) {
  return TETROMINOES[type].color;
}

function rotationCount(type) {
  return TETROMINOES[type].rotations.length;
}

module.exports = { TETROMINOES, PIECE_TYPES, shape, color, rotationCount };
