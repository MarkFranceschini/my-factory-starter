# Terminal Tetris

A terminal implementation of Tetris. The full display (board, score,
controls, borders, and game-over message) fits within 24 terminal rows.

## Run

```
npm install
npm start
```

## Controls

| Key            | Action           |
| -------------- | ---------------- |
| `←` / `a`      | Move left        |
| `→` / `d`      | Move right       |
| `↑` / `w`      | Rotate           |
| `↓` / `s`      | Soft drop        |
| `space`        | Hard drop        |
| `q` / `Ctrl-C` | Quit             |

## Tests

```
npm test
```

Runs the model, render-height, and `npm start` smoke tests.
