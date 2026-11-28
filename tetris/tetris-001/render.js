// Terminal rendering for Tetris. Keeps the whole display within 24 rows:
//   row  1      : top border
//   rows 2..21  : 20 board rows
//   row  22     : bottom border
//   row  23     : score / level / lines / next piece
//   row  24     : controls

const { COLS, ROWS, SHAPES, pieceCells } = require("./game");

const COLORS = {
  I: "\x1b[36m", // cyan
  O: "\x1b[33m", // yellow
  T: "\x1b[35m", // magenta
  S: "\x1b[32m", // green
  Z: "\x1b[31m", // red
  J: "\x1b[34m", // blue
  L: "\x1b[91m", // bright red / orange-ish
};
const RESET = "\x1b[0m";

const CELL = "[]"; // 2 chars wide per cell
const EMPTY = " .";

function cursorHome() {
  return "\x1b[H";
}
function clearScreen() {
  return "\x1b[2J" + cursorHome();
}
function hideCursor() {
  return "\x1b[?25l";
}
function showCursor() {
  return "\x1b[?25h";
}

// Build an overlay board (2D array of type letters or null) with the active
// piece painted on top of the locked board. Cells above row 0 are discarded.
function compose(game) {
  const overlay = game.board.map((row) => row.slice());
  if (game.piece) {
    for (const [x, y] of pieceCells(game.piece)) {
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
        overlay[y][x] = game.piece.type;
      }
    }
  }
  return overlay;
}

function renderCell(type) {
  if (!type) return EMPTY;
  const color = COLORS[type] || "";
  return color + CELL + RESET;
}

// Render a mini 4x2 preview of the next tetromino in its rotation 0.
// Returns an array of 2 strings (each 8 characters wide).
function nextPreview(type) {
  const rows = [new Array(4).fill(null), new Array(4).fill(null)];
  const shape = SHAPES[type][0];
  for (const [dx, dy] of shape) {
    if (dy >= 0 && dy < 2 && dx >= 0 && dx < 4) rows[dy][dx] = type;
  }
  return rows.map((r) => r.map(renderCell).join(""));
}

function borderLine() {
  // Board is COLS*2 chars wide; add '<!' and '!>' style side borders? Keep simple.
  return "+" + "--".repeat(COLS) + "+";
}

function draw(game) {
  const overlay = compose(game);
  const lines = [];
  lines.push(borderLine());
  for (let y = 0; y < ROWS; y++) {
    lines.push("|" + overlay[y].map(renderCell).join("") + "|");
  }
  lines.push(borderLine());

  const preview = nextPreview(game.next);
  // Status line: Score / Level / Lines / Next (first preview row).
  const status =
    `Score: ${String(game.score).padEnd(6)} ` +
    `Level: ${String(game.level).padEnd(3)} ` +
    `Lines: ${String(game.lines).padEnd(4)} ` +
    `Next: ${preview[0]}`;
  lines.push(status);
  if (game.gameOver) {
    lines.push("*** GAME OVER *** Final score: " + game.score + "  Press q to quit");
  } else {
    lines.push("Controls: \u2190/\u2192 move  \u2191 rotate  \u2193 soft drop  space hard drop  q quit");
  }

  // Overlay centered GAME OVER banner on the board rows.
  if (game.gameOver) {
    const midY = Math.floor(ROWS / 2);
    const banner = " GAME OVER ";
    const inner = COLS * 2;
    const pad = Math.max(0, Math.floor((inner - banner.length) / 2));
    const bar = "=".repeat(inner);
    const msg =
      " ".repeat(pad) + banner + " ".repeat(Math.max(0, inner - pad - banner.length));
    lines[1 + midY - 1] = "|" + bar + "|";
    lines[1 + midY] = "|" + msg + "|";
    lines[1 + midY + 1] = "|" + bar + "|";
  }

  // Move cursor home and overwrite. Each line gets a clear-to-end-of-line.
  let out = cursorHome();
  for (const line of lines) {
    out += line + "\x1b[K\n";
  }
  return out;
}

module.exports = {
  draw,
  clearScreen,
  cursorHome,
  hideCursor,
  showCursor,
};
