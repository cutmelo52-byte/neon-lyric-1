# Neon Lyric 1 (3D Neon Code Lyric Studio)

Aplikasi **3D Neon Code Lyric Video Generator** berbasis **React + Vite + Remotion** (default **1:1 1080×1080 · 120fps**, juga mendukung 9:16 & 16:9, dengan kamera **Dinamis Multi-Angle**, raised 3D active-line bar, per-row depth-of-field, dan IDE synthwave aesthetics).

Dilengkapi **Antigravity Skill** di `.agents/skills/neon-lyric-1/SKILL.md` beserta skrip probe audio `.agents/skills/neon-lyric-1/scripts/make-probes.mjs`.

## Cara Menjalankan

### 1. Mode Aplikasi Generator Web (Disarankan)
```powershell
npm install
npm run dev
```
Lalu buka `http://localhost:5173` di browser untuk:
- Memilih preset lagu yang sudah ada atau membuat proyek baru.
- Upload lagu MP3 / MPEG / WAV.
- Menggunakan **Tap-to-Sync** (tekan `Spasi` sambil dengar lagu) untuk mengatur timing tiap baris.
- Mengatur tema neon (`synthwave`, dll.), bahasa syntax (`Rust`, `TypeScript`, `Python`), sudut kamera 3D, glow, mirror reflection, depth-of-field blur, dan panel terminal.
- Export MP4 — hasil tersimpan otomatis di folder `out/`.

### 2. Mode Remotion Studio
```powershell
npm run remotion
```

### 3. Typecheck & Render MP4 Langsung lewat Terminal
```powershell
npm run typecheck
npm run render:you-lany
```
