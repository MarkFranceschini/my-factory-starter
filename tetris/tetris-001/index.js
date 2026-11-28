// Tetris entry point. Wires keyboard input to game controls.
// Rendering, line clears, scoring, and game-over display come in later tasks.

const { createGame, tick, move, rotate, softDrop, hardDrop } = require("./game");
const render = require("./render");

const game = createGame();

function paint() {
  process.stdout.write(render.draw(game));
}

function quit(code = 0) {
  if (process.stdin.isTTY && process.stdin.setRawMode) {
    process.stdin.setRawMode(false);
  }
  process.stdout.write(render.showCursor() + "\n");
  process.stdin.pause();
  process.exit(code);
}

function handleKey(key) {
  // key is a Buffer or string from raw stdin.
  const s = key.toString();

  // Ctrl-C or 'q' quits.
  if (s === "\u0003" || s === "q" || s === "Q") {
    quit(0);
    return;
  }

  // Arrow keys arrive as escape sequences: \x1b[A up, B down, C right, D left.
  if (s === "\u001b[D" || s === "a" || s === "A") {
    move(game, -1, 0);
  } else if (s === "\u001b[C" || s === "d" || s === "D") {
    move(game, 1, 0);
  } else if (s === "\u001b[B" || s === "s" || s === "S") {
    softDrop(game);
  } else if (s === "\u001b[A" || s === "w" || s === "W") {
    rotate(game, 1);
  } else if (s === " ") {
    hardDrop(game);
  }
  paint();
}

function startInput() {
  if (!process.stdin.isTTY) {
    console.log("Tetris needs an interactive terminal (TTY) to read input.");
    return;
  }
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", handleKey);
}

function startGravity() {
  const interval = setInterval(() => {
    tick(game);
    paint();
    if (game.gameOver) {
      clearInterval(interval);
      // Leave the game-over banner on screen; wait for 'q' to quit.
    }
  }, 500);
}

process.stdout.write(render.clearScreen() + render.hideCursor());
paint();
startInput();
startGravity();
