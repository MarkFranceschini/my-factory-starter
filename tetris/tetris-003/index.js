"use strict";

// Tetris - static board render with an optional active tetromino.
// The playfield is 10 columns x 20 rows. Each cell is rendered as two
// characters ("  " for empty, "[]" for a block) so the board looks roughly
// square in a terminal. Total vertical lines: 1 (top border) + 20 (rows)
// + 1 (bottom border) = 22, inside the 24-row budget from the spec.

const BOARD_COLS = 10;
const BOARD_ROWS = 20;
const CELL = "  "; // empty cell, two characters
const BLOCK = "[]"; // filled cell, two characters
const CELL_WIDTH = CELL.length;

// Piece shapes. Each piece is a list of [col, row] offsets from the piece
// origin. Shapes use the standard Tetris orientations (spawn state).
//
//   I: ####
//   O: ##
//      ##
//   T: ###
//       #
//   S:  ##
//      ##
//   Z: ##
//       ##
//   J: #
//      ###
//   L:   #
//      ###
const PIECES = {
    I: [[0, 0], [1, 0], [2, 0], [3, 0]],
    O: [[0, 0], [1, 0], [0, 1], [1, 1]],
    T: [[0, 0], [1, 0], [2, 0], [1, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]],
    L: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
const PIECE_TYPES = Object.keys(PIECES);

function pieceWidth(type) {
    return Math.max(...PIECES[type].map((b) => b[0])) + 1;
}

// Spawn a piece at the top of the board, horizontally centred.
function spawn(type) {
    if (!PIECES[type]) throw new Error("unknown piece: " + type);
    const col = Math.floor((BOARD_COLS - pieceWidth(type)) / 2);
    return { type, blocks: PIECES[type], col, row: 0 };
}

// Return the piece's lowest row index on the board.
function pieceBottom(piece) {
    return piece.row + Math.max(...piece.blocks.map((b) => b[1]));
}

// Build an empty settled-blocks board: BOARD_ROWS x BOARD_COLS of null.
function emptyBoard() {
    const b = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
        b.push(new Array(BOARD_COLS).fill(null));
    }
    return b;
}

// Would a cell at (col, row) collide with the walls, floor, or a settled
// block on `board`? Cells above the top (row < 0) do not collide so pieces
// can spawn partially off the top if needed.
function isBlocked(col, row, board) {
    if (col < 0 || col >= BOARD_COLS) return true;
    if (row >= BOARD_ROWS) return true;
    if (row < 0) return false;
    if (!board) return false;
    return board[row][col] != null;
}

// Does the piece fit on the board if shifted by (dcol, drow)?
function pieceFits(piece, board, dcol, drow) {
    const dc0 = dcol || 0;
    const dr0 = drow || 0;
    for (const [dc, dr] of piece.blocks) {
        const c = piece.col + dc + dc0;
        const r = piece.row + dr + dr0;
        if (isBlocked(c, r, board)) return false;
    }
    return true;
}

// Can the piece move down by one row without hitting the floor or a
// settled block? `board` is optional for back-compat; when absent, only
// the floor is considered.
function canMoveDown(piece, board) {
    return pieceFits(piece, board, 0, 1);
}

// Return a new board with the piece's blocks stamped in using its type.
function lockPiece(piece, board) {
    const nb = board.map((row) => row.slice());
    for (const [dc, dr] of piece.blocks) {
        const c = piece.col + dc;
        const r = piece.row + dr;
        if (r >= 0 && r < BOARD_ROWS && c >= 0 && c < BOARD_COLS) {
            nb[r][c] = piece.type;
        }
    }
    return nb;
}

// Scan the board for completely filled rows, remove them, and prepend
// empty rows at the top. Returns { board, cleared } where cleared is the
// number of rows removed.
function clearLines(board) {
    const kept = [];
    let cleared = 0;
    for (const row of board) {
        const full = row.every((c) => c != null);
        if (full) cleared++;
        else kept.push(row.slice());
    }
    while (kept.length < BOARD_ROWS) {
        kept.unshift(new Array(BOARD_COLS).fill(null));
    }
    return { board: kept, cleared };
}

// Classic Tetris score per simultaneous line clear (0..4).
const LINE_SCORES = [0, 100, 300, 500, 800];
function scoreForLines(n) {
    return LINE_SCORES[n] || 0;
}

// Default piece picker: uniform random over the 7 tetromino types.
function randomType() {
    return PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
}

// Gravity tick:
//  - with no active piece, spawn one;
//  - if the piece can fall, drop it one row;
//  - otherwise, lock it into the board and spawn the next piece.
// state may carry a `nextType` function for deterministic piece sequences.
// Try to spawn the next piece on `board`. If it cannot fit (its cells
// overlap settled blocks), return { gameOver: true, piece: null }.
function trySpawnNext(board, nextType) {
    const piece = spawn(nextType());
    if (!pieceFits(piece, board, 0, 0)) {
        return { piece: null, gameOver: true };
    }
    return { piece, gameOver: false };
}

function tick(state) {
    const s = state || {};
    if (s.gameOver) return s;
    const board = s.board || emptyBoard();
    const nextType = s.nextType || randomType;
    const piece = s.piece || null;
    if (!piece) {
        const { piece: np, gameOver } = trySpawnNext(board, nextType);
        return { ...s, board, nextType, piece: np, gameOver };
    }
    if (canMoveDown(piece, board)) {
        return {
            ...s,
            board,
            nextType,
            piece: { ...piece, row: piece.row + 1 },
        };
    }
    const locked = lockPiece(piece, board);
    const { board: newBoard, cleared } = clearLines(locked);
    const score = (s.score || 0) + scoreForLines(cleared);
    const { piece: np, gameOver } = trySpawnNext(newBoard, nextType);
    return { ...s, score, board: newBoard, nextType, piece: np, gameOver };
}

function horizontalBorder() {
    return "+" + "-".repeat(BOARD_COLS * CELL_WIDTH) + "+";
}

function emptyRow() {
    return "|" + CELL.repeat(BOARD_COLS) + "|";
}

// Build a 2D grid of cell strings, with settled blocks from `board` and
// the active piece stamped on top.
function buildGrid(piece, board) {
    const grid = [];
    for (let r = 0; r < BOARD_ROWS; r++) {
        const row = [];
        for (let c = 0; c < BOARD_COLS; c++) {
            row.push(board && board[r] && board[r][c] != null ? BLOCK : CELL);
        }
        grid.push(row);
    }
    if (piece) {
        for (const [dc, dr] of piece.blocks) {
            const r = piece.row + dr;
            const c = piece.col + dc;
            if (r >= 0 && r < BOARD_ROWS && c >= 0 && c < BOARD_COLS) {
                grid[r][c] = BLOCK;
            }
        }
    }
    return grid;
}

function rowString(grid, r) {
    return "|" + grid[r].join("") + "|";
}

// render accepts either a numeric score (back-compat) or a state object
// { score, piece }. piece is optional; when absent the board is empty.
function render(arg) {
    const state = typeof arg === "object" && arg !== null ? arg : { score: arg };
    const score = state.score || 0;
    const piece = state.piece || null;
    const board = state.board || null;
    const grid = buildGrid(piece, board);

    // Side panel lines, aligned with the 22 board rows (incl. borders).
    const side = new Array(BOARD_ROWS + 2).fill("");
    side[0] = `  Score: ${score}`;
    side[2] = "  Controls:";
    side[3] = "    \u2190 \u2192  move";
    side[4] = "    \u2193    soft drop";
    side[5] = "    \u2191    rotate";
    side[6] = "    q    quit";
    if (state.gameOver) {
        side[8] = "  *** GAME OVER ***";
        side[9] = "    press q to quit";
    }

    const lines = [];
    lines.push(horizontalBorder() + side[0]);
    for (let r = 0; r < BOARD_ROWS; r++) {
        lines.push(rowString(grid, r) + side[r + 1]);
    }
    lines.push(horizontalBorder() + side[BOARD_ROWS + 1]);
    return lines.join("\n");
}

// Default tick interval for the gravity loop, in milliseconds.
const TICK_MS = 500;

// Rotate a piece's blocks 90 degrees clockwise and normalize so the
// smallest col and row offsets are 0. The O piece is symmetric under
// this operation.
function rotateBlocks(blocks) {
    const maxR = Math.max(...blocks.map((b) => b[1]));
    const rotated = blocks.map(([c, r]) => [maxR - r, c]);
    const minC = Math.min(...rotated.map((b) => b[0]));
    const minR = Math.min(...rotated.map((b) => b[1]));
    return rotated.map(([c, r]) => [c - minC, r - minR]);
}

// Return a rotated copy of the piece, or the original if the rotation
// would collide with walls, floor, or settled blocks.
function rotatePiece(piece, board) {
    if (!piece) return piece;
    const rotated = { ...piece, blocks: rotateBlocks(piece.blocks) };
    if (!pieceFits(rotated, board, 0, 0)) return piece;
    return rotated;
}

// Translate the active piece by (dcol, drow) if it fits.
function movePiece(piece, board, dcol, drow) {
    if (!piece) return piece;
    if (!pieceFits(piece, board, dcol, drow)) return piece;
    return { ...piece, col: piece.col + dcol, row: piece.row + drow };
}

// Apply a named input to the state. Returns a new state object.
// Recognized names: "left", "right", "down" (soft drop one row),
// "rotate", "quit" (sets state.quit = true). Unknown names are ignored.
// On soft drop, if the piece cannot move down, it is locked and the
// next piece is spawned (same semantics as a gravity tick landing).
function handleKey(state, name) {
    const s = state || {};
    // When the game is over, only "quit" is honored.
    if (s.gameOver && name !== "quit") return s;
    const board = s.board || emptyBoard();
    const piece = s.piece || null;
    switch (name) {
        case "left":
            return { ...s, board, piece: movePiece(piece, board, -1, 0) };
        case "right":
            return { ...s, board, piece: movePiece(piece, board, 1, 0) };
        case "rotate":
            return { ...s, board, piece: rotatePiece(piece, board) };
        case "down": {
            if (!piece) return { ...s, board };
            if (pieceFits(piece, board, 0, 1)) {
                return { ...s, board, piece: { ...piece, row: piece.row + 1 } };
            }
            const nextType = s.nextType || randomType;
            const locked = lockPiece(piece, board);
            const { board: newBoard, cleared } = clearLines(locked);
            const score = (s.score || 0) + scoreForLines(cleared);
            const { piece: np, gameOver } = trySpawnNext(newBoard, nextType);
            return { ...s, score, board: newBoard, nextType, piece: np, gameOver };
        }
        case "quit":
            return { ...s, board, quit: true };
        default:
            return { ...s, board };
    }
}

// Parse a raw stdin chunk (string) into a named key, or null if
// unrecognized. Arrow keys arrive as 3-byte escape sequences in raw
// mode; q, Q, and Ctrl-C quit.
function parseKey(data) {
    if (data == null) return null;
    const s = String(data);
    if (s === "\x1b[D") return "left";
    if (s === "\x1b[C") return "right";
    if (s === "\x1b[B") return "down";
    if (s === "\x1b[A") return "rotate";
    if (s === "q" || s === "Q" || s === "\x03") return "quit";
    return null;
}

// Attach a raw-mode keypress listener on stdin. onKey is called with the
// named key for every recognized press. Returns a handle with stop().
// stdin, setRawMode, etc. are injected so this can be unit-tested with
// a fake stream.
function startInput(stdin, onKey) {
    const s = stdin || process.stdin;
    if (typeof s.setRawMode === "function") s.setRawMode(true);
    if (typeof s.setEncoding === "function") s.setEncoding("utf8");
    if (typeof s.resume === "function") s.resume();
    const listener = (data) => {
        const name = parseKey(data);
        if (name) onKey(name);
    };
    s.on("data", listener);
    return {
        stop() {
            s.removeListener("data", listener);
            if (typeof s.setRawMode === "function") s.setRawMode(false);
            if (typeof s.pause === "function") s.pause();
        },
    };
}

// Start a gravity loop that calls tick(state) every intervalMs milliseconds,
// redrawing via the provided draw function. Returns a handle with stop().
// Pure enough to unit-test with injected timers and a fake draw.
function startGravity(initialState, draw, intervalMs, setIntervalFn, clearIntervalFn) {
    const setI = setIntervalFn || setInterval;
    const clearI = clearIntervalFn || clearInterval;
    let state = initialState;
    draw(state);
    const id = setI(() => {
        state = tick(state);
        draw(state);
    }, intervalMs || TICK_MS);
    return {
        stop() { clearI(id); },
        getState() { return state; },
        setState(s) { state = s; },
    };
}

module.exports = {
    render,
    trySpawnNext,
    horizontalBorder,
    emptyRow,
    spawn,
    tick,
    canMoveDown,
    pieceBottom,
    pieceFits,
    isBlocked,
    emptyBoard,
    lockPiece,
    clearLines,
    scoreForLines,
    LINE_SCORES,
    startGravity,
    rotateBlocks,
    rotatePiece,
    movePiece,
    handleKey,
    parseKey,
    startInput,
    PIECES,
    PIECE_TYPES,
    BOARD_COLS,
    BOARD_ROWS,
    CELL,
    BLOCK,
    CELL_WIDTH,
    TICK_MS,
};

if (require.main === module) {
    // Run the gravity loop: draw to stdout each tick, clearing the screen.
    let state = { score: 0, piece: spawn(randomType()), board: emptyBoard() };
    const draw = (s) => {
        // Move cursor home + clear screen so the board redraws in place.
        process.stdout.write("\x1b[H\x1b[2J" + render(s) + "\n");
    };
    const handle = startGravity(state, (s) => {
        state = s;
        draw(s);
        if (s.gameOver) handle && handle.stop && handle.stop();
    }, TICK_MS);
    const input = startInput(process.stdin, (name) => {
        if (name === "quit") {
            input.stop();
            handle.stop();
            process.stdout.write("\n");
            process.exit(0);
        }
        state = handleKey(state, name);
        handle.setState(state);
        draw(state);
    });
    // Exit cleanly on Ctrl-C.
    process.on("SIGINT", () => { input.stop(); handle.stop(); process.exit(0); });
}
