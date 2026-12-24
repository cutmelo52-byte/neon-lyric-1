---
name: neon-lyric-1
description: >-
  Create 3D neon code lyric videos (1:1 120fps Remotion MP4s) from an audio file and lyrics
  using the pre-built project at D:\Projects\neon-lyric-1. Use whenever the user asks for
  "neon-lyric-1", "neon lyric 1", or "lirik neon", sends a song or audio file and lyrics to turn
  into a coding-style 3D neon lyric video, wants to sync lyrics to music, add a new song preset,
  render a code lyric MP4, or generate TikTok captions for these videos.
---

# Neon Lyric 1 — 3D Neon Code Lyric Video Skill

Use the existing Remotion + Web Studio project at `D:\Projects\neon-lyric-1` directly—do **not** rebuild the project or modify `CodeLyricComposition.tsx` unless the user explicitly asks for a visual engine change.

## Fixed Project Paths & Tools

- **Project root:** `D:\Projects\neon-lyric-1`
- **Remotion entry:** `src/remotion/index.ts`
- **Compositions registry:** `src/remotion/Root.tsx`
- **Song presets:** `src/remotion/presets.ts`
- **Audio assets:** `D:\Projects\neon-lyric-1\public\audio\`
- **Rendered MP4 outputs:** `D:\Projects\neon-lyric-1\out\`
- **Bundled FFmpeg / FFprobe:** `D:\Projects\neon-lyric-1\node_modules\@remotion\compositor-win32-x64-msvc\ffmpeg.exe` and `ffprobe.exe`
- **Audio probe helper:** [scripts/make-probes.mjs](./scripts/make-probes.mjs)

## User's Locked Visual & Render Defaults

Always apply these defaults unless the user explicitly overrides them:

- **Aspect ratio:** `1:1` (`1080×1080`)
- **Frame rate:** `120` fps (skip rendering if the user asks to render it themselves)
- **Theme & syntax:** `synthwave`, language `rust`, `macroZoom: 2.15`, `dofBlur: 5.5`, `glowIntensity: 1.15–1.18`, `reflectionOpacity: 0.44`
- **Camera:** `cameraMotion: 'dynamic'`, `cameraIntensity: 1.0`, `tiltX: 0`, `tiltY: 0`, `tiltZ: 0` (the 3D raised bluish active-line bar, zero-shake closed-form camera, and per-row DOF are already built into `CodeLyricComposition.tsx`)
- **Readability:** Keep `zoomOutScale` between `0.85` and `0.90` (never zoom out too far)
- **Varied shots per line:** Cycle `cameraShot` across `'top-sweep'`, `'high-right'`, `'right-low-dutch'`, `'front-hero'`, `'extreme-macro'`, `'low-left'`, and end the final line on `'wide-reveal'` with `zoomOut: true, zoomOutScale: 0.86`
- **IDE details:** Include 2–4 emotional/punchy `errorWords` (red wavy squiggles), 1 `hoverPopup`, 1–2 `highlightWord` / `inlineHint`, and 4–5 thematic `terminalLogs` (`$ cargo run --release` plus song-themed warnings/status/errors)

## Step-by-Step Workflow

### 1. Copy Audio & Find Exact Timestamps

1. Listen to the uploaded audio with `read_file` to identify which section matches the user's lyrics.
2. Run the helper script (single-line PowerShell; never use multiline PowerShell or `&&`) to copy the audio into `public/audio/<slug>-full.mp3`, print its exact duration, and generate 16-second 1s-click probe clips (high beep every 5s, soft tick every 1s):
   ```powershell
   node "C:\Users\AXIOO\.gemini\config\skills\neon-lyric-1\scripts\make-probes.mjs" "<sourceAudioPath>" "<slug>" <startSec1,startSec2,...> "<scratchDir>"
   ```
3. Listen to the generated `<scratchDir>\<slug>_probe_<sec>.mp3` files in parallel with `read_file` to record exact 0.1s vocal start and end times for each line.
4. Choose `audioStartSec` ~0.5–0.8s before the first sung lyric, compute relative `startSec = absStartSec - audioStartSec`, and set `durationSec` to end cleanly ~0.8–1.5s after the last vocal line (audio fade-in/out is automatic).

### 2. Convert Lyrics to Code & Register Preset

1. Convert each lyric line into concise, idiomatic Rust syntax (indent with 4 spaces; split long phrases across 2 lines with 8-space continuation so macro framing stays crisp). **Use per-word/per-phrase `segments: [{ text, startSec, durationSec }, ...]`** whenever a line has pauses or variable vocal speed so typing speed and camera tracking match each word's exact cadence instead of a flat constant speed.
2. Add `<UPPER_SNAKE>_PRESET` to `D:\Projects\neon-lyric-1\src\remotion\presets.ts` and include it in `ALL_PRESETS`.
3. Register `<Composition id="<PascalName>" ... />` in `D:\Projects\neon-lyric-1\src\remotion\Root.tsx` using the shared `calcMeta` helper.
4. Optionally add `"render:<slug>"` to `D:\Projects\neon-lyric-1\package.json`.

### 3. Typecheck

Run a quick TypeScript check before rendering:

```powershell
Set-Location 'D:\Projects\neon-lyric-1'; npm run typecheck
```

### 4. Render 1:1 120fps MP4 (Unless User Requests Preview Only)

```powershell
Set-Location 'D:\Projects\neon-lyric-1'; npx remotion render src/remotion/index.ts <PascalName> out/<slug>-120fps.mp4 --codec=h264 --pixel-format=yuv420p --jpeg-quality=90
```

Set `NotificationTimeoutSeconds: 300` when launching the render command.

### 5. Verify Output Before Reporting

1. Verify video/audio streams with bundled `ffprobe.exe` (`1080×1080`, `120/1 fps`, `h264` + `aac` matching `durationSec`):
   ```powershell
   & 'D:\Projects\neon-lyric-1\node_modules\@remotion\compositor-win32-x64-msvc\ffprobe.exe' -v error -show_entries stream=codec_type,codec_name,width,height,r_frame_rate,duration -of default=noprint_wrappers=1 'D:\Projects\neon-lyric-1\out\<slug>-120fps.mp4'
   ```
2. Inspect `D:\Projects\neon-lyric-1\out\<slug>-120fps.mp4` with `read_file` to confirm crisp readability, smooth multi-angle camera motion, 3D raised active line, and tight vocal sync.
3. Share a clickable `file:///` link to the rendered MP4 and concise specs (plus TikTok caption options if asked).
