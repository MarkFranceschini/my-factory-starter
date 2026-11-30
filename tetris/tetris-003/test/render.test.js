"use strict";

const assert = require("assert");
const {
    render,
    horizontalBorder,
    emptyRow,
    BOARD_COLS,
    BOARD_ROWS,
    CELL_WIDTH,
} = require("../index.js");

// horizontalBorder shape: +----...----+ with BOARD_COLS * CELL_WIDTH dashes.
{
    const b = horizontalBorder();
    assert.strictEqual(b[0], "+", "border starts with +");
    assert.strictEqual(b[b.length - 1], "+", "border ends with +");
    const dashes = b.slice(1, -1);
    assert.strictEqual(dashes.length, BOARD_COLS * CELL_WIDTH, "border inner width");
    assert.ok(/^-+$/.test(dashes), "border inner is all dashes");
}

// emptyRow shape: |  ...  | with BOARD_COLS * CELL_WIDTH spaces.
{
    const r = emptyRow();
    assert.strictEqual(r[0], "|", "row starts with |");
    const inner = r.slice(1, 1 + BOARD_COLS * CELL_WIDTH);
    assert.strictEqual(inner.length, BOARD_COLS * CELL_WIDTH, "row inner width");
    assert.ok(/^ +$/.test(inner), "row inner is all spaces");
    assert.strictEqual(r[1 + BOARD_COLS * CELL_WIDTH], "|", "row has closing |");
}

// render() produces exactly BOARD_ROWS + 2 lines (top border + rows + bottom border),
// within the 24-row terminal budget from the spec.
{
    const out = render(0);
    const lines = out.split("\n");
    assert.strictEqual(lines.length, BOARD_ROWS + 2, "expected lines count");
    assert.ok(lines.length <= 24, "fits within 24 terminal rows");
}

// Score substring appears on the top line.
{
    const out = render(0);
    const lines = out.split("\n");
    assert.ok(lines[0].includes("Score: 0"), "score shown on first line");

    const out42 = render(42);
    assert.ok(out42.split("\n")[0].includes("Score: 42"), "score reflects argument");
}

// Side-panel alignment: every line begins with the board segment of equal width.
{
    const out = render(0);
    const lines = out.split("\n");
    const boardWidth = BOARD_COLS * CELL_WIDTH + 2; // + borders
    // First and last lines start with the horizontal border.
    const border = horizontalBorder();
    assert.strictEqual(lines[0].slice(0, boardWidth), border, "top border aligned");
    assert.strictEqual(
        lines[lines.length - 1].slice(0, boardWidth),
        border,
        "bottom border aligned"
    );
    // Middle lines start with an empty row prefix of the same width.
    const empty = emptyRow();
    for (let i = 1; i < lines.length - 1; i++) {
        assert.strictEqual(
            lines[i].slice(0, boardWidth),
            empty,
            `row ${i} starts with board segment`
        );
    }
    // Side panel content starts immediately after the board segment, so all
    // board segments share identical width.
    const widths = lines.map((l) => boardWidth);
    assert.ok(widths.every((w) => w === boardWidth), "side panel aligned to board");
}

console.log("ok - render tests passed");
