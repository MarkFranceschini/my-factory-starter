'use strict';

/**
 * audio.js — Terminal-compatible audio for Fancy Tetris
 *
 * Generates PCM tones entirely in-memory, packs them into WAV buffers,
 * writes them to temp files, and plays them via the platform's built-in
 * audio command (afplay on macOS, aplay on Linux).  Gracefully degrades
 * to no-op if no supported player is found.
 */

const { spawnSync, spawn } = require('child_process');
const os   = require('os');
const fs   = require('fs');
const path = require('path');

// ── Platform detection ─────────────────────────────────────────────────────────

function detectPlayer() {
  if (process.platform === 'darwin') {
    try {
      spawnSync('which', ['afplay'], { stdio: 'ignore' });
      return 'afplay';
    } catch (_) {}
  }
  if (process.platform === 'linux') {
    try {
      const r = spawnSync('which', ['aplay'], { stdio: 'pipe' });
      if (r.status === 0) return 'aplay';
    } catch (_) {}
  }
  return null;
}

const PLAYER = detectPlayer();

// ── PCM / WAV utilities ────────────────────────────────────────────────────────

const SAMPLE_RATE = 22050;
const BIT_DEPTH   = 16;
const AMPLITUDE   = 0.28;  // master volume (0–1)

/**
 * Generate a mono 16-bit PCM buffer for a single tone.
 * freq=0 → silence.  wave: 'square' | 'triangle' | 'sine'
 */
function makePCM(freq, durationSec, amp = AMPLITUDE, wave = 'square') {
  const n       = Math.max(1, Math.floor(SAMPLE_RATE * durationSec));
  const buf     = Buffer.alloc(n * 2);
  const attack  = Math.min(Math.floor(SAMPLE_RATE * 0.005), Math.floor(n * 0.08));
  const release = Math.min(Math.floor(SAMPLE_RATE * 0.025), Math.floor(n * 0.25));

  for (let i = 0; i < n; i++) {
    let env = 1.0;
    if (i < attack)        env = i / attack;
    else if (i > n - release) env = (n - i) / release;

    let raw = 0;
    if (freq > 0) {
      const phase = (i / SAMPLE_RATE * freq) % 1;
      if (wave === 'square') {
        raw = phase < 0.5 ? 1 : -1;
      } else if (wave === 'triangle') {
        raw = phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase;
      } else {
        raw = Math.sin(2 * Math.PI * phase);
      }
    }
    buf.writeInt16LE(Math.round(raw * env * amp * 32767), i * 2);
  }
  return buf;
}

/** Wrap one or more PCM buffers in a WAV container. */
function makeWAV(pcmParts) {
  const pcm    = Buffer.concat(Array.isArray(pcmParts) ? pcmParts : [pcmParts]);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);       // PCM chunk size
  header.writeUInt16LE(1, 20);        // PCM format
  header.writeUInt16LE(1, 22);        // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32);        // block align
  header.writeUInt16LE(BIT_DEPTH, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// ── Temp-file management ───────────────────────────────────────────────────────

const TMPDIR = path.join(os.tmpdir(), `tetris-fancy-${process.pid}`);
try { fs.mkdirSync(TMPDIR, { recursive: true }); } catch (_) {}

/** Write a WAV file to the temp directory; return its path. */
function writeTmp(name, wav) {
  const p = path.join(TMPDIR, name + '.wav');
  fs.writeFileSync(p, wav);
  return p;
}

/** Recursively delete the temp directory (called on exit). */
function cleanup() {
  try { fs.rmSync(TMPDIR, { recursive: true, force: true }); } catch (_) {}
}
process.on('exit', cleanup);
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

// ── Playback ───────────────────────────────────────────────────────────────────

/**
 * Spawn the platform audio player for a WAV file.
 * Returns the child process (or null if no player).
 */
function playFile(filePath, volume = 1.0) {
  if (!PLAYER) return null;
  let proc;
  if (PLAYER === 'afplay') {
    proc = spawn('afplay', ['-v', String(Math.min(1, volume)), filePath],
                 { stdio: 'ignore', detached: true });
  } else {
    proc = spawn('aplay', ['-q', filePath],
                 { stdio: 'ignore', detached: true });
  }
  proc.unref();
  return proc;
}

// ── Note frequencies ───────────────────────────────────────────────────────────

const N = {
  R:  0,
  A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00,
  A4: 440.00, Bf4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99,
  A5: 880.00,
};

// ── Tetris-A theme (Korobeiniki) ───────────────────────────────────────────────
// Each entry: [frequency, beats]  (quarter note = 1 beat)

const BPM = 150;
const Q   = 60 / BPM;   // seconds per quarter note

const TETRIS_A = [
  // ── Phrase 1 ──
  [N.E5, 1],[N.B4, 0.5],[N.C5, 0.5],[N.D5, 1],[N.C5, 0.5],[N.B4, 0.5],
  [N.A4, 1],[N.A4, 0.5],[N.C5, 0.5],[N.E5, 1],[N.D5, 0.5],[N.C5, 0.5],
  [N.B4, 1.5],[N.C5, 0.5],[N.D5, 1],[N.E5, 1],
  [N.C5, 1],[N.A4, 1],[N.A4, 1],[N.R, 1],
  // ── Phrase 2 ──
  [N.R, 0.5],[N.D5, 1.5],[N.F5, 0.5],[N.A5, 1],[N.G5, 0.5],[N.F5, 0.5],
  [N.E5, 1.5],[N.C5, 0.5],[N.E5, 1],[N.D5, 0.5],[N.C5, 0.5],
  [N.B4, 1],[N.B4, 0.5],[N.C5, 0.5],[N.D5, 1],[N.E5, 1],
  [N.C5, 1],[N.A4, 1],[N.A4, 1],[N.R, 1],
];

// ── Pre-generate audio files ───────────────────────────────────────────────────

let FILES = {};

function init() {
  if (!PLAYER) return;   // no audio — skip everything

  // ── Background music WAV ──
  const musicPCM = TETRIS_A.map(([freq, beats]) => {
    const dur = beats * Q;
    // Leave a small gap between notes (10% of duration)
    const noteLen = dur * 0.88;
    const gapLen  = dur - noteLen;
    return Buffer.concat([makePCM(freq, noteLen, AMPLITUDE, 'square'),
                          makePCM(0,    gapLen,  0)]);
  });
  FILES.music   = writeTmp('music',   makeWAV(musicPCM));

  // ── Sound effects ──
  FILES.move    = writeTmp('move',    makeWAV(makePCM(N.A5, 0.040, 0.18, 'square')));
  FILES.rotate  = writeTmp('rotate',  makeWAV(makePCM(N.C5, 0.055, 0.20, 'triangle')));
  FILES.lock    = writeTmp('lock',    makeWAV(
    Buffer.concat([makePCM(N.E4, 0.035, 0.22, 'square'),
                   makePCM(N.C4, 0.055, 0.22, 'square')])));
  FILES.clear   = writeTmp('clear',   makeWAV(
    Buffer.concat([makePCM(N.C5, 0.055, 0.30, 'square'),
                   makePCM(N.E5, 0.055, 0.30, 'square'),
                   makePCM(N.G5, 0.055, 0.30, 'square'),
                   makePCM(N.A5, 0.100, 0.30, 'square')])));
  FILES.gameover = writeTmp('gameover', makeWAV(
    Buffer.concat([makePCM(N.A4,  0.12, 0.30, 'square'),
                   makePCM(N.Fs4, 0.12, 0.30, 'square'),
                   makePCM(N.D4,  0.12, 0.30, 'square'),
                   makePCM(N.A3,  0.30, 0.30, 'square')])));
}

try { init(); } catch (_) {}

// ── Music loop state ───────────────────────────────────────────────────────────

let musicProc   = null;
let musicActive = false;

/** Start (or resume) the background music loop. */
function startMusic() {
  if (!PLAYER || !FILES.music) return;
  if (musicActive) return;
  musicActive = true;
  playLoop();
}

function playLoop() {
  if (!musicActive) return;
  musicProc = playFile(FILES.music, 0.6);
  if (!musicProc) return;
  musicProc.on('exit', () => {
    if (musicActive) playLoop();
  });
}

/** Pause the background music. */
function pauseMusic() {
  musicActive = false;
  if (musicProc) {
    try { musicProc.kill(); } catch (_) {}
    musicProc = null;
  }
}

/** Stop music and clean up. */
function stopMusic() {
  pauseMusic();
}

// ── Sound effect helpers ───────────────────────────────────────────────────────

function sfx(name) {
  if (!PLAYER || !FILES[name]) return;
  playFile(FILES[name], 0.9);
}

// ── Public API ─────────────────────────────────────────────────────────────────

module.exports = {
  startMusic,
  pauseMusic,
  stopMusic,
  sfxMove:     () => sfx('move'),
  sfxRotate:   () => sfx('rotate'),
  sfxLock:     () => sfx('lock'),
  sfxClear:    () => sfx('clear'),
  sfxGameOver: () => sfx('gameover'),
};
