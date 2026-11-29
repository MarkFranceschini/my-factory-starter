// Terminal Tetris. Run with `npm start`.
// Keeps the whole display within 24 terminal rows.

const COLS = 10;
const ROWS = 20;

// Layout: board box is ROWS+2 rows tall (border), status bar is 1 row.
// Total display height = ROWS + 2 + 1 = 23 rows, within the 24-row budget.
const LAYOUT = {
  cols: COLS,
  rows: ROWS,
  boardBoxHeight: ROWS + 2,
  sideBoxHeight: ROWS + 2,
  statusHeight: 1,
  get totalHeight() {
    return this.boardBoxHeight + this.statusHeight;
  },
  maxTerminalRows: 24,
};

// Tetromino definitions: each piece is a list of rotations; each rotation is a
// list of [row, col] offsets from the piece's pivot.
const PIECES = {
  I: {
    color: "cyan",
    rotations: [
      [[1, 0], [1, 1], [1, 2], [1, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 1], [1, 1], [2, 1], [3, 1]],
    ],
  },
  O: {
    color: "yellow",
    rotations: [[[0, 1], [0, 2], [1, 1], [1, 2]]],
  },
  T: {
    color: "magenta",
    rotations: [
      [[0, 1], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 1]],
      [[0, 1], [1, 0], [1, 1], [2, 1]],
    ],
  },
  S: {
    color: "green",
    rotations: [
      [[0, 1], [0, 2], [1, 0], [1, 1]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
    ],
  },
  Z: {
    color: "red",
    rotations: [
      [[0, 0], [0, 1], [1, 1], [1, 2]],
      [[0, 2], [1, 1], [1, 2], [2, 1]],
    ],
  },
  J: {
    color: "blue",
    rotations: [
      [[0, 0], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [0, 2], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 0], [2, 1]],
    ],
  },
  L: {
    color: "white", // stand-in for orange in 8-color terminals
    rotations: [
      [[0, 2], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [1, 2], [2, 0]],
      [[0, 0], [0, 1], [1, 1], [2, 1]],
    ],
  },
};

const KEYS = Object.keys(PIECES);
const LINE_SCORES = [0, 100, 300, 500, 800];

function randomPiece(rng = Math.random) {
  const k = KEYS[Math.floor(rng() * KEYS.length)];
  return { kind: k, rotation: 0, row: 0, col: 3 };
}

function cellsOf(piece) {
  return PIECES[piece.kind].rotations[piece.rotation].map(([r, c]) => [
    piece.row + r,
    piece.col + c,
  ]);
}

function makeBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function collides(board, piece) {
  for (const [r, c] of cellsOf(piece)) {
    if (c < 0 || c >= COLS || r >= ROWS) return true;
    if (r >= 0 && board[r][c]) return true;
  }
  return false;
}

function lockPiece(board, piece) {
  for (const [r, c] of cellsOf(piece)) {
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      board[r][c] = PIECES[piece.kind].color;
    }
  }
}

function clearLines(board) {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every((c) => c)) {
      board.splice(r, 1);
      board.unshift(Array(COLS).fill(null));
      cleared++;
      r++;
    }
  }
  return cleared;
}

// Create a game handle with injectable RNG. Exposes state and transitions so
// tests can drive gameplay without a terminal or real clock.
function createGame({ rng = Math.random } = {}) {
  const state = {
    board: makeBoard(),
    score: 0,
    linesCleared: 0,
    level: 1,
    gameOver: false,
    current: randomPiece(rng),
    next: randomPiece(rng),
  };

  if (collides(state.board, state.current)) state.gameOver = true;

  function spawnNext() {
    state.current = state.next;
    state.next = randomPiece(rng);
    if (collides(state.board, state.current)) state.gameOver = true;
  }

  function tryMove(dr, dc) {
    if (state.gameOver) return false;
    const moved = {
      ...state.current,
      row: state.current.row + dr,
      col: state.current.col + dc,
    };
    if (!collides(state.board, moved)) {
      state.current = moved;
      return true;
    }
    return false;
  }

  function tryRotate() {
    if (state.gameOver) return;
    const rots = PIECES[state.current.kind].rotations;
    const nextRot = (state.current.rotation + 1) % rots.length;
    for (const dc of [0, -1, 1, -2, 2]) {
      const candidate = {
        ...state.current,
        rotation: nextRot,
        col: state.current.col + dc,
      };
      if (!collides(state.board, candidate)) {
        state.current = candidate;
        return;
      }
    }
  }

  function lockAndAdvance() {
    lockPiece(state.board, state.current);
    const n = clearLines(state.board);
    if (n > 0) {
      state.linesCleared += n;
      state.score += LINE_SCORES[n] * state.level;
      state.level = 1 + Math.floor(state.linesCleared / 10);
    }
    spawnNext();
  }

  function softDrop() {
    if (state.gameOver) return;
    if (!tryMove(1, 0)) lockAndAdvance();
  }

  function hardDrop() {
    if (state.gameOver) return;
    while (tryMove(1, 0)) { /* fall */ }
    lockAndAdvance();
  }

  function tick() {
    if (state.gameOver) return;
    if (!tryMove(1, 0)) lockAndAdvance();
  }

  function gravityDelay() {
    return Math.max(100, 600 - (state.level - 1) * 60);
  }

  return {
    state,
    tryMove,
    tryRotate,
    softDrop,
    hardDrop,
    tick,
    gravityDelay,
  };
}

// Build the content strings for the board, side panel, and status bar from a
// game state. Pure: takes a state object, returns { board, side, status }.
// Blessed tag format is used for colored cells so run() can hand the strings
// straight to blessed boxes; tests can assert on the strings directly.
function renderGame(state) {
  const { board, current, next, score, linesCleared, level, gameOver } = state;
  const view = board.map((row) => row.slice());
  if (!gameOver) {
    for (const [r, c] of cellsOf(current)) {
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
        view[r][c] = PIECES[current.kind].color;
      }
    }
  }
  const boardLines = [];
  for (let r = 0; r < ROWS; r++) {
    let line = "";
    for (let c = 0; c < COLS; c++) {
      const color = view[r][c];
      if (color) line += `{${color}-bg}  {/}`;
      else line += " .";
    }
    boardLines.push(line);
  }

  const grid = [
    [null, null, null, null],
    [null, null, null, null],
    [null, null, null, null],
    [null, null, null, null],
  ];
  const nextCells = PIECES[next.kind].rotations[0];
  const nextColor = PIECES[next.kind].color;
  for (const [r, c] of nextCells) {
    if (grid[r] && grid[r][c] !== undefined) grid[r][c] = nextColor;
  }
  const previewRows = grid.map((row) =>
    row.map((cell) => (cell ? `{${cell}-bg}  {/}` : "  ")).join(""),
  );
  const sideLines = [
    "{bold}Next:{/bold}",
    ...previewRows,
    "",
    `{bold}Score:{/bold} ${score}`,
    `{bold}Lines:{/bold} ${linesCleared}`,
    `{bold}Level:{/bold} ${level}`,
    "",
    "{bold}Controls:{/bold}",
    " \u2190/\u2192  move",
    " \u2193    soft drop",
    " \u2191/x  rotate",
    " space hard drop",
    " q    quit",
  ];

  const status = gameOver
    ? "{center}{red-fg}{bold}GAME OVER{/bold}{/red-fg}  press q to quit{/center}"
    : "";

  return {
    board: boardLines.join("\n"),
    side: sideLines.join("\n"),
    status,
  };
}

// Attach keyboard input to a game. `screen.key(keys, handler)` is the blessed
// contract; we accept any object with that shape so tests can drive it with a
// fake. onQuit() is called when the user quits (q or Ctrl-C).
function attachInput(screen, game, render, onQuit) {
  const bind = (keys, fn) => screen.key(keys, () => { fn(); if (render) render(); });
  screen.key(["q", "C-c"], () => { if (onQuit) onQuit(); });
  bind(["left", "a"], () => game.tryMove(0, -1));
  bind(["right", "d"], () => game.tryMove(0, 1));
  bind(["down", "s"], () => game.softDrop());
  bind(["up", "x", "w"], () => game.tryRotate());
  bind(["space"], () => game.hardDrop());
}

function run({
  rng = Math.random,
  setInterval: setIntervalFn = setInterval,
  clearInterval: clearIntervalFn = clearInterval,
} = {}) {
  const blessed = require("blessed");
  const screen = blessed.screen({ smartCSR: true, title: "Tetris" });

  const boardBox = blessed.box({
    top: 0,
    left: 0,
    width: COLS * 2 + 2,
    height: LAYOUT.boardBoxHeight,
    border: { type: "line" },
    style: { border: { fg: "white" } },
    tags: true,
  });

  const sideBox = blessed.box({
    top: 0,
    left: COLS * 2 + 2,
    width: 24,
    height: LAYOUT.sideBoxHeight,
    border: { type: "line" },
    style: { border: { fg: "white" } },
    tags: true,
  });

  const statusBar = blessed.box({
    top: LAYOUT.boardBoxHeight,
    left: 0,
    width: "100%",
    height: LAYOUT.statusHeight,
    tags: true,
  });

  screen.append(boardBox);
  screen.append(sideBox);
  screen.append(statusBar);

  const game = createGame({ rng });

  function render() {
    const parts = renderGame(game.state);
    boardBox.setContent(parts.board);
    sideBox.setContent(parts.side);
    statusBar.setContent(parts.status);
    screen.render();
  }

  attachInput(screen, game, render, () => {
    screen.destroy();
    process.exit(0);
  });

  let timer = setIntervalFn(function loop() {
    game.tick();
    render();
    clearIntervalFn(timer);
    timer = setIntervalFn(loop, game.gravityDelay());
  }, game.gravityDelay());

  render();
  return { game, screen, render };
}

module.exports = {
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
  renderGame,
  attachInput,
  run,
};

if (require.main === module) {
  if (process.stdout.isTTY) {
    run();
  } else {
    console.log(
      "Tetris must be run in an interactive terminal. Try: npm start",
    );
  }
}
