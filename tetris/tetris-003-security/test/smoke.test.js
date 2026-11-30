'use strict';

// Smoke test: boot `npm start` for a short moment and ensure the process
// starts without crashing. We run it under a PTY-free environment using a
// short timeout, then send 'q' to let it quit cleanly if it reads input.

const { spawn } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');

const child = spawn('node', ['index.js'], {
  cwd: root,
  env: { ...process.env, TERM: 'xterm-256color' },
  stdio: ['pipe', 'pipe', 'pipe'],
});

let stderr = '';
let stdout = '';
child.stdout.on('data', (d) => { stdout += d.toString(); });
child.stderr.on('data', (d) => { stderr += d.toString(); });

let crashed = false;
child.on('error', (e) => {
  console.error('spawn error:', e);
  crashed = true;
});

const killTimer = setTimeout(() => {
  // Try polite quit first, then SIGTERM.
  try { child.stdin.write('q'); } catch (_) {}
  setTimeout(() => {
    if (!child.killed) child.kill('SIGTERM');
  }, 200);
}, 800);

child.on('exit', (code, signal) => {
  clearTimeout(killTimer);
  // Any output on stdout means the renderer produced frames.
  if (crashed) {
    console.error('npm start crashed');
    process.exit(1);
  }
  // Exit code null + SIGTERM is acceptable (we killed it). Code 0 is also fine.
  if (code !== 0 && code !== null) {
    console.error(`npm start exited with code ${code}`);
    console.error('stderr:', stderr);
    process.exit(1);
  }
  if (stdout.length === 0) {
    console.error('npm start produced no output');
    console.error('stderr:', stderr);
    process.exit(1);
  }
  console.log(`smoke test ok (exit=${code}, signal=${signal}, stdout bytes=${stdout.length})`);
});
