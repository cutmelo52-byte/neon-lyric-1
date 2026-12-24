import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Player, PlayerRef } from '@remotion/player';
import {
  Code2,
  Download,
  Film,
  Music,
  Plus,
  Radio,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
  ZoomOut,
} from 'lucide-react';
import { CodeLyricComposition } from './remotion/CodeLyricComposition';
import { ALL_PRESETS, MERRY_CHRISTMAS_PRESET } from './remotion/presets';
import { THEMES } from './remotion/syntaxHighlighter';
import {
  AspectRatioId,
  CameraMotionMode,
  CameraShotId,
  CodeLanguage,
  CodeLyricProject,
  getDimensionsForAspect,
  LyricCodeLine,
  ThemeId,
} from './remotion/types';

const SHOT_OPTIONS: { value: CameraShotId; label: string }[] = [
  { value: 'auto', label: 'Auto Angle' },
  { value: 'top-sweep', label: 'Top Sweep' },
  { value: 'high-right', label: 'High Right' },
  { value: 'right-low-dutch', label: 'Low Right' },
  { value: 'front-hero', label: 'Front Hero' },
  { value: 'extreme-macro', label: 'Macro Close' },
  { value: 'low-left', label: 'Low Left' },
  { value: 'wide-reveal', label: 'Wide Reveal' },
];

type TabId = 'lyrics' | 'visual' | 'renders';

interface RenderJob {
  id: string;
  status: 'bundling' | 'rendering' | 'done' | 'error';
  progress: number;
  outName: string;
  url: string;
  error: string | null;
}

interface RenderedFile {
  name: string;
  url: string;
  sizeBytes: number;
  updatedAt: string;
}

function cloneProject(p: CodeLyricProject): CodeLyricProject {
  return JSON.parse(JSON.stringify(p));
}

function convertPlainLyricsToCode(raw: string, language: CodeLanguage): LyricCodeLine[] {
  const rows = raw
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  const emotionWords = [
    'kill',
    'killing',
    'burn',
    'died',
    'dead',
    'haunted',
    'cry',
    'pain',
    'hurt',
    'broken',
    'alone',
    'lonely',
    'lost',
    'dont_call',
    'never',
  ];

  return rows.map((line, i) => {
    const cleanWords = line
      .replace(/['’]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    let code = '';
    if (cleanWords.length <= 2) {
      const joined = cleanWords.join('_').toLowerCase();
      code =
        language === 'python'
          ? `    ${joined}()`
          : `    ${joined}();`;
    } else if (cleanWords.length <= 5) {
      const first = cleanWords[0].toLowerCase();
      const mid = cleanWords[1].toLowerCase();
      const rest = cleanWords.slice(2).join('_').toLowerCase();
      code =
        language === 'python'
          ? `    ${first}.${mid}(${rest})`
          : `    ${first}.${mid}(${rest});`;
    } else {
      const first = cleanWords[0].toLowerCase();
      const second = cleanWords[1].toLowerCase();
      const splitIdx = Math.ceil(cleanWords.length / 2);
      const partA = cleanWords.slice(2, splitIdx).join('_').toLowerCase();
      const partB = cleanWords.slice(splitIdx).join('_').toLowerCase();
      code =
        language === 'python'
          ? `    ${first}.${second}(${partA}).with(${partB})`
          : `    ${first}.${second}(${partA}).with(${partB});`;
    }

    const foundErr = emotionWords.filter((w) => code.toLowerCase().includes(w));
    return {
      id: `line-${Date.now()}-${i}`,
      code,
      startSec: Number((0.6 + i * 2.5).toFixed(2)),
      durationSec: 2.1,
      errorWords: foundErr.length > 0 ? [foundErr[0]] : undefined,
      zoomOut: i === rows.length - 1 || (i > 0 && i % 5 === 4),
    };
  });
}

export default function App() {
  const [project, setProject] = useState<CodeLyricProject>(() =>
    cloneProject(MERRY_CHRISTMAS_PRESET)
  );
  const [activeTab, setActiveTab] = useState<TabId>('lyrics');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncIndex, setSyncIndex] = useState(0);
  const [showConverter, setShowConverter] = useState(false);
  const [rawLyricsText, setRawLyricsText] = useState('');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [renderJob, setRenderJob] = useState<RenderJob | null>(null);
  const [renderedFiles, setRenderedFiles] = useState<RenderedFile[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const playerRef = useRef<PlayerRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchRenders = useCallback(async () => {
    try {
      const res = await fetch('/api/renders');
      if (res.ok) {
        const data = await res.json();
        setRenderedFiles(data.files ?? []);
      }
    } catch {
      // Backend might not be running if opened standalone
    }
  }, []);

  useEffect(() => {
    fetchRenders();
  }, [fetchRenders]);

  // Poll render progress while active
  useEffect(() => {
    if (!renderJob || renderJob.status === 'done' || renderJob.status === 'error') return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/render/${renderJob.id}`);
        if (!res.ok) return;
        const next: RenderJob = await res.json();
        setRenderJob(next);
        if (next.status === 'done') {
          fetchRenders();
          setStatusMsg(`Render selesai! File tersimpan di out/${next.outName}`);
        } else if (next.status === 'error') {
          setStatusMsg(`Render gagal: ${next.error}`);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 900);
    return () => window.clearInterval(timer);
  }, [renderJob, fetchRenders]);

  // Tap-to-Sync spacebar handler
  const handleTapSync = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    const currentFrame = player.getCurrentFrame();
    const currentSec = Number((currentFrame / project.fps).toFixed(2));

    setProject((prev) => {
      const nextLines = prev.lines.map((l) => ({ ...l }));
      if (syncIndex >= nextLines.length) return prev;
      nextLines[syncIndex].startSec = currentSec;

      // Auto-fit previous line duration to finish cleanly before this line starts
      if (syncIndex > 0) {
        const prevLine = nextLines[syncIndex - 1];
        const gap = currentSec - prevLine.startSec;
        if (gap > 0.25) {
          prevLine.durationSec = Number(Math.max(0.25, gap - 0.15).toFixed(2));
        }
      }
      return { ...prev, lines: nextLines };
    });

    const nextIdx = syncIndex + 1;
    if (nextIdx >= project.lines.length) {
      setIsSyncing(false);
      setSyncIndex(0);
      setStatusMsg('Tap-to-Sync selesai untuk semua baris!');
    } else {
      setSyncIndex(nextIdx);
    }
  }, [project.fps, project.lines.length, syncIndex]);

  useEffect(() => {
    if (!isSyncing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleTapSync();
      } else if (e.code === 'Escape') {
        setIsSyncing(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSyncing, handleTapSync]);

  const startTapSync = () => {
    setSyncIndex(0);
    setIsSyncing(true);
    if (playerRef.current) {
      playerRef.current.seekTo(0);
      playerRef.current.play();
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAudio(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append('audio', file);
      const res = await fetch('/api/upload-audio', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Upload gagal');
      const data = await res.json();
      setProject((prev) => ({
        ...prev,
        audioSrc: data.url,
        audioStartSec: 0,
        durationSec:
          data.durationSec && data.durationSec < 60
            ? Number(data.durationSec.toFixed(1))
            : prev.durationSec,
      }));
      setStatusMsg(
        `Audio terupload: ${data.originalName}${
          data.durationSec ? ` (${data.durationSec.toFixed(1)} dtk)` : ''
        }`
      );
    } catch (err) {
      setStatusMsg(`Gagal upload audio: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUploadingAudio(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportMp4 = async () => {
    const d = getDimensionsForAspect(project.visual.aspectRatio);
    setStatusMsg(`Memulai proses render ${d.width}×${d.height} MP4 via Remotion...`);
    try {
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project }),
      });
      if (!res.ok) throw new Error('Server render tidak merespons');
      const data = await res.json();
      setRenderJob({
        id: data.jobId,
        status: 'bundling',
        progress: 0,
        outName: data.outName,
        url: `/out/${data.outName}`,
        error: null,
      });
    } catch (err) {
      setStatusMsg(`Gagal memulai render: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const updateLine = (idx: number, patch: Partial<LyricCodeLine>) => {
    setProject((prev) => {
      const next = prev.lines.map((l, i) => (i === idx ? { ...l, ...patch } : l));
      return { ...prev, lines: next };
    });
  };

  const addLine = () => {
    setProject((prev) => {
      const last = prev.lines[prev.lines.length - 1];
      const nextStart = last ? Number((last.startSec + last.durationSec + 0.3).toFixed(2)) : 0.5;
      return {
        ...prev,
        lines: [
          ...prev.lines,
          {
            id: `line-${Date.now()}`,
            code: '    heart.still_remembers(you);',
            startSec: nextStart,
            durationSec: 2.0,
          },
        ],
      };
    });
  };

  const removeLine = (idx: number) => {
    setProject((prev) => ({
      ...prev,
      lines: prev.lines.filter((_, i) => i !== idx),
    }));
  };

  const createBlankProject = () => {
    setProject({
      ...cloneProject(MERRY_CHRISTMAS_PRESET),
      id: `custom-${Date.now()}`,
      title: 'Proyek Lagu Baru',
      artist: 'Custom',
      audioSrc: '',
      audioStartSec: 0,
      durationSec: 30,
      visual: {
        ...MERRY_CHRISTMAS_PRESET.visual,
        fileName: 'song.rs',
        breadcrumb: 'src > song.rs > fn lyrics',
        headerCode: 'fn lyrics() -> Feeling {',
      },
      lines: [
        {
          id: 'new-1',
          code: '    write.your(first_line);',
          startSec: 0.5,
          durationSec: 2.2,
        },
        {
          id: 'new-2',
          code: '    sync(with_audio).and(export_mp4());',
          startSec: 3.0,
          durationSec: 2.6,
          zoomOut: true,
        },
      ],
    });
    setShowConverter(true);
  };

  const durationInFrames = Math.max(60, Math.round(project.durationSec * project.fps));
  const dims = getDimensionsForAspect(project.visual.aspectRatio);
  const isRendering =
    renderJob !== null && (renderJob.status === 'bundling' || renderJob.status === 'rendering');

  return (
    <div className="studio-shell">
      {/* Top Studio Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">
            <Code2 size={19} />
          </div>
          <div>
            <h1>CodeLyric Studio</h1>
            <span>3D Neon Macro Code Lyric Generator // Remotion 60fps</span>
          </div>
        </div>

        <div className="preset-bar">
          {ALL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className={`btn ${project.id === preset.id ? 'btn-active' : ''}`}
              onClick={() => {
                setIsSyncing(false);
                setProject(cloneProject(preset));
                playerRef.current?.seekTo(0);
              }}
            >
              <Music size={14} />
              {preset.title}
            </button>
          ))}
          <button className="btn" onClick={createBlankProject}>
            <Plus size={14} />
            Lagu Baru
          </button>
          <button
            className="btn btn-primary"
            disabled={isRendering}
            onClick={handleExportMp4}
          >
            <Film size={15} />
            {isRendering
              ? renderJob?.status === 'bundling'
                ? 'Menyiapkan Bundle...'
                : `Merender ${renderJob?.progress ?? 0}%`
              : `Export MP4 (${dims.width}×${dims.height})`}
          </button>
        </div>
      </header>

      <main className="workspace">
        {/* Left/Center Editor Column */}
        <section className="editor-pane">
          <div className="tabs">
            <button
              className={`tab-btn ${activeTab === 'lyrics' ? 'active' : ''}`}
              onClick={() => setActiveTab('lyrics')}
            >
              <Code2 size={15} />
              Lirik & Sync Audio
            </button>
            <button
              className={`tab-btn ${activeTab === 'visual' ? 'active' : ''}`}
              onClick={() => setActiveTab('visual')}
            >
              <Sliders size={15} />
              Visual & Kamera 3D
            </button>
            <button
              className={`tab-btn ${activeTab === 'renders' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('renders');
                fetchRenders();
              }}
            >
              <Film size={15} />
              Hasil Render ({renderedFiles.length})
            </button>
          </div>

          {statusMsg && (
            <div className="render-progress">
              <div style={{ fontSize: 13 }}>{statusMsg}</div>
              {isRendering && (
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${Math.max(4, renderJob?.progress ?? 0)}%` }}
                  />
                </div>
              )}
              {renderJob?.status === 'done' && (
                <div style={{ marginTop: 10 }}>
                  <a
                    href={renderJob.url}
                    download={renderJob.outName}
                    className="btn btn-primary btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={14} />
                    Download {renderJob.outName}
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: LYRICS & AUDIO SYNC */}
          {activeTab === 'lyrics' && (
            <>
              {/* Audio & Clip Timing Card */}
              <div className="card">
                <div className="card-title">
                  <span>Audio & Potongan Klip</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*,.mpeg,.mp3,.wav,.m4a"
                      style={{ display: 'none' }}
                      onChange={handleAudioUpload}
                    />
                    <button
                      className="btn btn-sm"
                      disabled={uploadingAudio}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={13} />
                      {uploadingAudio ? 'Mengupload...' : 'Upload Lagu MP3/MPEG'}
                    </button>
                  </div>
                </div>

                <div className="grid-3">
                  <div className="field">
                    <label>Judul Lagu</label>
                    <input
                      className="input"
                      value={project.title}
                      onChange={(e) => setProject({ ...project, title: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Mulai Audio (detik)</label>
                    <input
                      className="input mono"
                      type="number"
                      step="0.1"
                      min="0"
                      value={project.audioStartSec}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          audioStartSec: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Durasi Video (detik)</label>
                    <input
                      className="input mono"
                      type="number"
                      step="0.5"
                      min="3"
                      max="120"
                      value={project.durationSec}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          durationSec: Math.max(3, parseFloat(e.target.value) || 10),
                        })
                      }
                    />
                  </div>
                </div>
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    color: 'var(--muted)',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                >
                  Sumber audio: {project.audioSrc || '(belum ada audio)'}
                </div>
              </div>

              {/* Tap-to-Sync & Auto Converter Banner */}
              <div className="sync-banner">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {isSyncing
                      ? `Mode Tap-to-Sync AKTIF — Tekan SPASI saat baris #${syncIndex + 1} dinyanyikan`
                      : 'Tap-to-Sync & Generator Lirik Kode'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {isSyncing
                      ? `Target berikutnya: "${project.lines[syncIndex]?.code.trim() ?? ''}" (ESC untuk berhenti)`
                      : 'Putar lagu lalu tekan SPASI mengikuti vokal agar timing ketikan 100% pas!'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  {isSyncing ? (
                    <>
                      <button className="btn btn-sync btn-sm" onClick={handleTapSync}>
                        <Radio size={13} />
                        TAP (Spasi)
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => setIsSyncing(false)}
                      >
                        <Square size={12} />
                        Stop
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="btn btn-sync btn-sm" onClick={startTapSync}>
                        <Radio size={13} />
                        Mulai Tap-to-Sync
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => setShowConverter((v) => !v)}
                      >
                        <Wand2 size={13} />
                        Lirik → Kode
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Optional Plain Lyrics -> Code Converter */}
              {showConverter && (
                <div className="card">
                  <div className="card-title">
                    <span>Konversi Lirik Biasa ke Gaya Kode ({project.visual.language})</span>
                  </div>
                  <textarea
                    className="textarea"
                    rows={5}
                    placeholder="Tempel lirik lagu di sini (1 baris per kalimat)..."
                    value={rawLyricsText}
                    onChange={(e) => setRawLyricsText(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                    <button className="btn btn-sm" onClick={() => setShowConverter(false)}>
                      Tutup
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (!rawLyricsText.trim()) return;
                        const generated = convertPlainLyricsToCode(
                          rawLyricsText,
                          project.visual.language
                        );
                        setProject((prev) => ({ ...prev, lines: generated }));
                        setShowConverter(false);
                        setStatusMsg(`${generated.length} baris kode lirik berhasil dibuat!`);
                      }}
                    >
                      <Sparkles size={13} />
                      Generate Baris Kode
                    </button>
                  </div>
                </div>
              )}

              {/* Line-by-line Code Timeline Editor */}
              <div className="card">
                <div className="card-title">
                  <span>Daftar Baris Kode ({project.lines.length} baris)</span>
                  <button className="btn btn-sm" onClick={addLine}>
                    <Plus size={13} />
                    Tambah Baris
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '30px minmax(0, 1fr) 68px 64px 96px 118px auto',
                    gap: 7,
                    padding: '0 10px 6px',
                    fontSize: 11,
                    color: 'var(--muted)',
                    textTransform: 'uppercase',
                  }}
                >
                  <span>#</span>
                  <span>Kode Lirik</span>
                  <span>Mulai</span>
                  <span>Ketik</span>
                  <span>Error</span>
                  <span>Sudut Kamera</span>
                  <span>Aksi</span>
                </div>

                <div className="line-list">
                  {project.lines.map((line, idx) => (
                    <div
                      key={line.id}
                      className={`line-row ${isSyncing && syncIndex === idx ? 'sync-target' : ''}`}
                    >
                      <span className="line-num">{String(idx + 1).padStart(2, '0')}</span>
                      <input
                        className="input mono"
                        value={line.code}
                        onChange={(e) => updateLine(idx, { code: e.target.value })}
                      />
                      <input
                        className="input mono"
                        type="number"
                        step="0.05"
                        value={line.startSec}
                        onChange={(e) =>
                          updateLine(idx, {
                            startSec: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                      />
                      <input
                        className="input mono"
                        type="number"
                        step="0.05"
                        min="0.1"
                        value={line.durationSec}
                        onChange={(e) =>
                          updateLine(idx, {
                            durationSec: Math.max(0.1, parseFloat(e.target.value) || 0.5),
                          })
                        }
                      />
                      <input
                        className="input mono"
                        placeholder="kata error"
                        value={(line.errorWords ?? []).join(',')}
                        onChange={(e) => {
                          const words = e.target.value
                            .split(',')
                            .map((w) => w.trim())
                            .filter(Boolean);
                          updateLine(idx, { errorWords: words.length ? words : undefined });
                        }}
                      />
                      <select
                        className="select"
                        style={{ padding: '7px 6px', fontSize: 12 }}
                        value={line.cameraShot ?? 'auto'}
                        onChange={(e) =>
                          updateLine(idx, { cameraShot: e.target.value as CameraShotId })
                        }
                      >
                        {SHOT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className={`btn btn-sm ${line.zoomOut ? 'btn-active' : ''}`}
                          title="Zoom-out kamera di baris ini"
                          onClick={() => updateLine(idx, { zoomOut: !line.zoomOut })}
                        >
                          <ZoomOut size={13} />
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          title="Hapus baris"
                          onClick={() => removeLine(idx)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: VISUAL & 3D CAMERA */}
          {activeTab === 'visual' && (
            <>
              <div className="card">
                <div className="card-title">Tema Warna Neon</div>
                <div className="theme-grid">
                  {(Object.keys(THEMES) as ThemeId[]).map((tid) => {
                    const th = THEMES[tid];
                    return (
                      <button
                        key={tid}
                        className={`theme-card ${project.visual.theme === tid ? 'active' : ''}`}
                        onClick={() =>
                          setProject({
                            ...project,
                            visual: { ...project.visual, theme: tid },
                          })
                        }
                      >
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{th.name}</div>
                        <div className="swatches">
                          {[th.keyword, th.identifier, th.method, th.type, th.property, th.error].map(
                            (c, i) => (
                              <span
                                key={i}
                                className="swatch"
                                style={{ backgroundColor: c, boxShadow: `0 0 8px ${c}88` }}
                              />
                            )
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card">
                <div className="card-title">Identitas Editor VS Code</div>
                <div className="grid-2">
                  <div className="field">
                    <label>Bahasa Syntax</label>
                    <select
                      className="select"
                      value={project.visual.language}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: {
                            ...project.visual,
                            language: e.target.value as CodeLanguage,
                          },
                        })
                      }
                    >
                      <option value="rust">Rust (.rs)</option>
                      <option value="typescript">TypeScript (.ts)</option>
                      <option value="python">Python (.py)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Nama File Tab</label>
                    <input
                      className="input mono"
                      value={project.visual.fileName}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, fileName: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Baris Header (Baris 01)</label>
                    <input
                      className="input mono"
                      value={project.visual.headerCode}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, headerCode: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Breadcrumb</label>
                    <input
                      className="input mono"
                      value={project.visual.breadcrumb}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, breadcrumb: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-title">Format Rasio, FPS & Gerakan Kamera Dinamis</div>
                <div className="grid-2" style={{ marginBottom: 12 }}>
                  <div className="field">
                    <label>Rasio Video</label>
                    <select
                      className="select"
                      value={project.visual.aspectRatio}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: {
                            ...project.visual,
                            aspectRatio: e.target.value as AspectRatioId,
                          },
                        })
                      }
                    >
                      <option value="1:1">1:1 Square (1080×1080)</option>
                      <option value="9:16">9:16 Vertikal (1080×1920)</option>
                      <option value="16:9">16:9 Landscape (1920×1080)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Frame Rate (FPS)</label>
                    <select
                      className="select"
                      value={project.fps}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          fps: parseInt(e.target.value, 10) || 60,
                        })
                      }
                    >
                      <option value={30}>30 FPS (Cepat Render)</option>
                      <option value={60}>60 FPS (Disarankan — Mulus & Ringan)</option>
                      <option value={120}>120 FPS (Ultra Smooth — Render 2x Lebih Lama)</option>
                    </select>
                  </div>
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label>Gaya Kamera</label>
                    <select
                      className="select"
                      value={project.visual.cameraMotion}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: {
                            ...project.visual,
                            cameraMotion: e.target.value as CameraMotionMode,
                          },
                        })
                      }
                    >
                      <option value="dynamic">Dinamis Multi-Angle</option>
                      <option value="subtle">Sinematik Kalem</option>
                      <option value="static">Statis Manual</option>
                    </select>
                  </div>
                  <div className="slider-row">
                    <div className="slider-header">
                      <span>Intensitas Gerak</span>
                      <strong>{(project.visual.cameraIntensity ?? 1).toFixed(2)}x</strong>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="1.6"
                      step="0.05"
                      value={project.visual.cameraIntensity ?? 1}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: {
                            ...project.visual,
                            cameraIntensity: parseFloat(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-title">Kamera 3D Macro & Efek Lensa</div>
                <div className="grid-2">
                  <div className="slider-row">
                    <div className="slider-header">
                      <span>Macro Zoom</span>
                      <strong>{project.visual.macroZoom.toFixed(2)}x</strong>
                    </div>
                    <input
                      type="range"
                      min="1.2"
                      max="3.0"
                      step="0.05"
                      value={project.visual.macroZoom}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, macroZoom: parseFloat(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-header">
                      <span>Neon Glow</span>
                      <strong>{project.visual.glowIntensity.toFixed(2)}</strong>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="2"
                      step="0.05"
                      value={project.visual.glowIntensity}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, glowIntensity: parseFloat(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-header">
                      <span>Pantulan Cermin (Reflection)</span>
                      <strong>{Math.round(project.visual.reflectionOpacity * 100)}%</strong>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="0.8"
                      step="0.02"
                      value={project.visual.reflectionOpacity}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: {
                            ...project.visual,
                            reflectionOpacity: parseFloat(e.target.value),
                          },
                        })
                      }
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-header">
                      <span>Depth-of-Field Blur</span>
                      <strong>{project.visual.dofBlur.toFixed(1)}px</strong>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="14"
                      step="0.5"
                      value={project.visual.dofBlur}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, dofBlur: parseFloat(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-header">
                      <span>3D Tilt X</span>
                      <strong>{project.visual.tiltX}°</strong>
                    </div>
                    <input
                      type="range"
                      min="-25"
                      max="28"
                      step="1"
                      value={project.visual.tiltX}
                      onChange={(e) =>
                        setProject({
                          ...project,
                          visual: { ...project.visual, tiltX: parseFloat(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <div className="slider-row">
                    <div className="slider-header">
                      <span>3D Tilt Y / Rotasi Z</span>
                      <strong>
                        {project.visual.tiltY}° / {project.visual.tiltZ}°
                      </strong>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="range"
                        min="-25"
                        max="25"
                        step="1"
                        value={project.visual.tiltY}
                        onChange={(e) =>
                          setProject({
                            ...project,
                            visual: { ...project.visual, tiltY: parseFloat(e.target.value) },
                          })
                        }
                      />
                      <input
                        type="range"
                        min="-15"
                        max="15"
                        step="0.5"
                        value={project.visual.tiltZ}
                        onChange={(e) =>
                          setProject({
                            ...project,
                            visual: { ...project.visual, tiltZ: parseFloat(e.target.value) },
                          })
                        }
                      />
                    </div>
                  </div>
                </div>

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 14,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={project.visual.showTerminal}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        visual: { ...project.visual, showTerminal: e.target.checked },
                      })
                    }
                  />
                  Tampilkan Panel Terminal di bagian bawah (terlihat saat Zoom Out)
                </label>
              </div>
            </>
          )}

          {/* TAB 3: RENDERED MP4 OUTPUTS */}
          {activeTab === 'renders' && (
            <div className="card">
              <div className="card-title">
                <span>File Video MP4 di D:\Projects\code-lyric-studio\out</span>
                <button className="btn btn-sm" onClick={fetchRenders}>
                  Refresh
                </button>
              </div>
              {renderedFiles.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  Belum ada file MP4. Klik tombol <strong>Export MP4</strong> di kanan atas untuk
                  merender video!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {renderedFiles.map((f) => (
                    <div key={f.name} className="render-list-item">
                      <div>
                        <div className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
                          {f.name}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                          {(f.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                        </div>
                      </div>
                      <a
                        href={f.url}
                        download={f.name}
                        className="btn btn-primary btn-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        <Download size={13} />
                        Download MP4
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Sticky Live Preview */}
        <aside className="preview-pane">
          <div
            className={`phone-frame ${
              project.visual.aspectRatio === '9:16' ? 'ratio-vertical' : ''
            }`}
          >
            <div
              className="phone-screen"
              style={{
                aspectRatio:
                  project.visual.aspectRatio === '9:16'
                    ? '9 / 16'
                    : project.visual.aspectRatio === '16:9'
                      ? '16 / 9'
                      : '1 / 1',
              }}
            >
              <Player
                ref={playerRef}
                component={CodeLyricComposition}
                inputProps={{ project }}
                durationInFrames={durationInFrames}
                fps={project.fps}
                compositionWidth={dims.width}
                compositionHeight={dims.height}
                controls
                loop
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          </div>
          <div
            style={{
              fontSize: 12,
              color: 'var(--muted)',
              textAlign: 'center',
              fontFamily: 'JetBrains Mono, monospace',
            }}
          >
            {dims.width}×{dims.height} ({project.visual.aspectRatio}) • {project.fps}fps •{' '}
            {project.durationSec.toFixed(1)}s
          </div>
        </aside>
      </main>
    </div>
  );
}
