import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');
const OUT_DIR = path.join(ROOT_DIR, 'out');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Static access to audio, uploads, and rendered MP4 files
app.use('/audio', express.static(path.join(PUBLIC_DIR, 'audio')));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/out', express.static(OUT_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.mp3') || '.mp3';
    const base = path
      .basename(file.originalname || 'track', ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${base}_${Date.now()}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 80 * 1024 * 1024 } });

function findFfprobe() {
  const candidate = path.join(
    ROOT_DIR,
    'node_modules',
    '@remotion',
    'compositor-win32-x64-msvc',
    'ffprobe.exe'
  );
  return fs.existsSync(candidate) ? candidate : null;
}

function probeAudioDuration(filePath) {
  return new Promise((resolve) => {
    const ffprobe = findFfprobe();
    if (!ffprobe) return resolve(null);
    execFile(
      ffprobe,
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      (err, stdout) => {
        if (err) return resolve(null);
        const val = parseFloat(String(stdout).trim());
        resolve(Number.isFinite(val) ? val : null);
      }
    );
  });
}

app.post('/api/upload-audio', upload.single('audio'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'File audio tidak ditemukan.' });
  }
  const durationSec = await probeAudioDuration(req.file.path);
  return res.json({
    url: `/uploads/${req.file.filename}`,
    originalName: req.file.originalname,
    size: req.file.size,
    durationSec,
  });
});

app.get('/api/renders', (_req, res) => {
  try {
    const files = fs
      .readdirSync(OUT_DIR)
      .filter((f) => f.toLowerCase().endsWith('.mp4'))
      .map((name) => {
        const stat = fs.statSync(path.join(OUT_DIR, name));
        return {
          name,
          url: `/out/${name}`,
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    res.json({ files });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const jobs = new Map();
let cachedBundleLocation = null;

async function getServeUrl() {
  if (cachedBundleLocation && fs.existsSync(cachedBundleLocation)) {
    return cachedBundleLocation;
  }
  const entryPoint = path.join(ROOT_DIR, 'src', 'remotion', 'index.ts');
  cachedBundleLocation = await bundle({
    entryPoint,
    publicDir: PUBLIC_DIR,
  });
  return cachedBundleLocation;
}

app.post('/api/render', async (req, res) => {
  const { project } = req.body ?? {};
  if (!project || !Array.isArray(project.lines)) {
    return res.status(400).json({ error: 'Data proyek tidak valid.' });
  }

  const jobId = `job_${Date.now()}`;
  const slug = String(project.title || 'code-lyric')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  const outName = `${slug || 'video'}-${Date.now()}.mp4`;
  const outPath = path.join(OUT_DIR, outName);

  const job = {
    id: jobId,
    status: 'bundling',
    progress: 0,
    outName,
    url: `/out/${outName}`,
    error: null,
  };
  jobs.set(jobId, job);
  res.json({ jobId, outName });

  (async () => {
    try {
      // Ensure uploaded audio files are reachable by the Remotion bundle
      const serveUrl = await getServeUrl();

      // Copy newly uploaded file into bundle's public dir if needed
      if (project.audioSrc && project.audioSrc.startsWith('/uploads/')) {
        const rel = project.audioSrc.replace(/^\/+/, '');
        const srcFile = path.join(PUBLIC_DIR, rel);
        const destFile = path.join(serveUrl, rel);
        if (fs.existsSync(srcFile)) {
          fs.mkdirSync(path.dirname(destFile), { recursive: true });
          fs.copyFileSync(srcFile, destFile);
        }
      }

      job.status = 'rendering';
      const inputProps = { project };
      const composition = await selectComposition({
        serveUrl,
        id: 'MerryChristmas',
        inputProps,
      });

      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        outputLocation: outPath,
        inputProps,
        imageFormat: 'jpeg',
        jpegQuality: 92,
        onProgress: ({ progress }) => {
          job.progress = Math.round(progress * 100);
        },
      });

      job.progress = 100;
      job.status = 'done';
    } catch (err) {
      console.error('[Render Error]', err);
      job.status = 'error';
      job.error = err instanceof Error ? err.message : String(err);
    }
  })();
});

app.get('/api/render/:jobId', (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job tidak ditemukan.' });
  return res.json(job);
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`[CodeLyric Server] Running on http://localhost:${PORT}`);
});
