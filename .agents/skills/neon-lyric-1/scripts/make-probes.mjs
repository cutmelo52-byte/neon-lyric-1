#!/usr/bin/env node
/**
 * Copies source audio into D:\Projects\neon-lyric-1\public\audio\<slug>-full.mp3,
 * probes its exact duration, and optionally generates 16-second 1s-click sync probe MP3s.
 *
 * Usage:
 *   node make-probes.mjs <sourceAudioPath> <slug> [startsCsv] [outDir]
 * Example:
 *   node make-probes.mjs "C:\path\song.mpeg" my-song 8,24,40 "C:\temp\scratch"
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PROJECT_ROOT = 'D:\\Projects\\neon-lyric-1';
const COMP_DIR = path.join(PROJECT_ROOT, 'node_modules', '@remotion', 'compositor-win32-x64-msvc');
const FFMPEG = path.join(COMP_DIR, 'ffmpeg.exe');
const FFPROBE = path.join(COMP_DIR, 'ffprobe.exe');
const AUDIO_DIR = path.join(PROJECT_ROOT, 'public', 'audio');

const [, , sourcePath, rawSlug, startsCsv = '', outDirArg = ''] = process.argv;

if (!sourcePath || !rawSlug) {
  console.error('Usage: node make-probes.mjs <sourceAudioPath> <slug> [startsCsv] [outDir]');
  process.exit(1);
}

if (!fs.existsSync(sourcePath)) {
  console.error(`Source audio not found: ${sourcePath}`);
  process.exit(1);
}

const slug = rawSlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
fs.mkdirSync(AUDIO_DIR, { recursive: true });
const destAudio = path.join(AUDIO_DIR, `${slug}-full.mp3`);
fs.copyFileSync(sourcePath, destAudio);

const durationRaw = execFileSync(
  FFPROBE,
  [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    destAudio,
  ],
  { encoding: 'utf8' }
).trim();

console.log(`AUDIO_COPIED=${destAudio}`);
console.log(`AUDIO_PUBLIC=/audio/${slug}-full.mp3`);
console.log(`DURATION_SEC=${durationRaw}`);

if (!startsCsv.trim()) {
  process.exit(0);
}

const starts = startsCsv
  .split(',')
  .map((s) => parseFloat(s.trim()))
  .filter((n) => Number.isFinite(n) && n >= 0);

if (starts.length === 0) {
  process.exit(0);
}

const outDir = outDirArg || path.join(PROJECT_ROOT, 'out', '_probes');
fs.mkdirSync(outDir, { recursive: true });

// Generate 16s click WAV: 1400Hz beep every 5s (0,5,10,15), 900Hz soft tick every 1s
const clicksPath = path.join(outDir, 'clicks_16s.wav');
if (!fs.existsSync(clicksPath)) {
  const sr = 44100;
  const sec = 16;
  const n = sr * sec;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const m = t % 1;
    let v = 0;
    if (m < 0.025) {
      const f = Math.floor(t) % 5 === 0 ? 1400 : 900;
      v = Math.sin(2 * Math.PI * f * t) * 0.28 * (1 - m / 0.025);
    }
    b.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(clicksPath, b);
}

for (const s of starts) {
  const probeFile = path.join(outDir, `${slug}_probe_${s}.mp3`);
  execFileSync(
    FFMPEG,
    [
      '-y',
      '-ss',
      String(s),
      '-t',
      '16',
      '-i',
      destAudio,
      '-i',
      clicksPath,
      '-filter_complex',
      '[0:a]volume=0.85[a];[a][1:a]amix=inputs=2:duration=first',
      '-acodec',
      'libmp3lame',
      '-q:a',
      '4',
      '-loglevel',
      'error',
      probeFile,
    ],
    { stdio: 'pipe' }
  );
  console.log(`PROBE=${probeFile}`);
}
