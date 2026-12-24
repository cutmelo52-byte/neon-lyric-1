import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { StyledToken, THEMES, tokenizeLine } from './syntaxHighlighter';
import {
  CameraShotId,
  CodeLyricProject,
  LyricCodeLine,
  ThemePalette,
} from './types';

const FONT_SIZE = 34;
const CHAR_WIDTH = 20.47; // JetBrains Mono 34px advance width
const LINE_HEIGHT = 64;
const GUTTER_WIDTH = 86;
const EDITOR_PAD_LEFT = GUTTER_WIDTH + 34;
const EDITOR_PAD_TOP = 112;
const EDITOR_WIDTH = 1360;

const SQRT2 = Math.SQRT2;
const SQRT2PI = Math.sqrt(2 * Math.PI);

/** Fast Abramowitz & Stegun erf(x) (error < 1.5e-7) for closed-form C-infinity camera smoothing */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
    t;
  return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Exact Gaussian integral over interval [a, b] centered at t with std-dev sigma */
function gaussMass(a: number, b: number, t: number, sigma: number): number {
  if (b <= a) return 0;
  const inv = 1 / (SQRT2 * sigma);
  return 0.5 * (erf((b - t) * inv) - erf((a - t) * inv));
}

/** Exact first-moment Gaussian integral: ∫_a^b (τ - t) * G_sigma(τ - t) dτ */
function gaussFirstMoment(a: number, b: number, t: number, sigma: number): number {
  if (b <= a) return 0;
  const inv2s2 = 1 / (2 * sigma * sigma);
  const da = a - t;
  const db = b - t;
  const ea = Math.abs(da) > 12 * sigma ? 0 : Math.exp(-(da * da) * inv2s2);
  const eb = Math.abs(db) > 12 * sigma ? 0 : Math.exp(-(db * db) * inv2s2);
  return -(sigma / SQRT2PI) * (eb - ea);
}

interface CameraPose {
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

const SHOT_LIBRARY: Record<Exclude<CameraShotId, 'auto'>, CameraPose> = {
  'top-sweep': {
    tiltX: 16,
    tiltY: -6,
    tiltZ: 3.5,
    zoom: 1.0,
    offsetX: -8,
    offsetY: 10,
  },
  'high-right': {
    tiltX: -7,
    tiltY: 15,
    tiltZ: 4.5,
    zoom: 1.04,
    offsetX: -16,
    offsetY: -8,
  },
  'right-low-dutch': {
    tiltX: 13,
    tiltY: 14,
    tiltZ: 5.0,
    zoom: 1.02,
    offsetX: 14,
    offsetY: 6,
  },
  'front-hero': {
    tiltX: 3,
    tiltY: 2,
    tiltZ: -1.5,
    zoom: 1.0,
    offsetX: 0,
    offsetY: 0,
  },
  'extreme-macro': {
    tiltX: -5,
    tiltY: -13,
    tiltZ: -5.0,
    zoom: 1.12,
    offsetX: 8,
    offsetY: -6,
  },
  'low-left': {
    tiltX: 13,
    tiltY: -13,
    tiltZ: -4.0,
    zoom: 1.02,
    offsetX: 0,
    offsetY: 0,
  },
  'wide-reveal': {
    tiltX: 8,
    tiltY: 7,
    tiltZ: -2.0,
    zoom: 0.9,
    offsetX: -48,
    offsetY: 42,
  },
};

const AUTO_SHOT_CYCLE: Exclude<CameraShotId, 'auto'>[] = [
  'top-sweep',
  'high-right',
  'right-low-dutch',
  'front-hero',
  'extreme-macro',
  'low-left',
  'high-right',
  'top-sweep',
];

function resolveShotPose(
  line: LyricCodeLine | undefined,
  lineIdx: number,
  isLastLine: boolean
): CameraPose {
  const shot = line?.cameraShot;
  if (shot && shot !== 'auto' && SHOT_LIBRARY[shot]) {
    return SHOT_LIBRARY[shot];
  }
  if (isLastLine && line?.zoomOut) {
    return SHOT_LIBRARY['wide-reveal'];
  }
  const autoKey = AUTO_SHOT_CYCLE[lineIdx % AUTO_SHOT_CYCLE.length];
  return SHOT_LIBRARY[autoKey];
}

interface TypingState {
  activeLineIdx: number;
  typedCounts: number[];
  isTypingNow: boolean;
  caretColor: string;
  zoomMultiplier: number;
  terminalReveal: number;
}

function getIndentLength(str: string): number {
  const m = str.match(/^(\s*)/);
  return m ? m[1].length : 0;
}

function resolveAudioSrc(src: string): string {
  if (!src) return '';
  if (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('blob:') ||
    src.startsWith('data:')
  ) {
    return src;
  }
  const clean = src.replace(/^\/+/, '');
  try {
    return staticFile(clean);
  } catch {
    return src;
  }
}

function computeTypingState(
  t: number,
  lines: LyricCodeLine[],
  tokensPerLine: StyledToken[][],
  palette: ThemePalette
): TypingState {
  let activeLineIdx = 0;
  let isTypingNow = false;
  const typedCounts: number[] = new Array(lines.length).fill(0);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const indent = getIndentLength(line.code);
    const contentLen = Math.max(1, line.code.length - indent);

    if (t < line.startSec) {
      typedCounts[i] = 0;
    } else {
      activeLineIdx = i;
      if (line.segments && line.segments.length > 0) {
        let revealed = indent;
        for (const seg of line.segments) {
          if (t < seg.startSec) {
            break;
          }
          const segDur = Math.max(0.06, seg.durationSec);
          const segElapsed = t - seg.startSec;
          if (segElapsed >= segDur) {
            revealed += seg.text.length;
          } else {
            isTypingNow = true;
            const prog = segElapsed / segDur;
            revealed += Math.max(1, Math.ceil(prog * seg.text.length));
            break;
          }
        }
        typedCounts[i] = Math.min(line.code.length, revealed);
      } else {
        const elapsed = t - line.startSec;
        const dur = Math.max(0.12, line.durationSec);
        if (elapsed >= dur) {
          typedCounts[i] = line.code.length;
        } else {
          isTypingNow = true;
          const rawProgress = elapsed / dur;
          const revealedContent = Math.max(1, Math.ceil(rawProgress * contentLen));
          typedCounts[i] = Math.min(line.code.length, indent + revealedContent);
        }
      }
    }
  }

  let caretColor = palette.caretFallback;
  const activeTokens = tokensPerLine[activeLineIdx] ?? [];
  const activeTyped = typedCounts[activeLineIdx] ?? 0;
  let charAcc = 0;
  for (const tok of activeTokens) {
    const nextAcc = charAcc + tok.text.length;
    if (charAcc < activeTyped && tok.text.trim()) {
      caretColor = tok.color;
    }
    charAcc = nextAcc;
  }

  // Smooth quintic intro push-in & subtle readable zoom-out pullbacks
  let zoomMultiplier = 1.0;
  let terminalReveal = 0;

  if (t < 0.9) {
    const p = interpolate(t, [0, 0.9], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const smoothIntro = p * p * p * (p * (p * 6 - 15) + 10);
    zoomMultiplier *= 0.93 + 0.07 * smoothIntro;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.zoomOut) continue;
    const targetScale = Math.max(0.84, line.zoomOutScale ?? 0.88);
    const peakStart = line.startSec + line.durationSec * 0.45;
    const nextStart =
      i + 1 < lines.length ? lines[i + 1].startSec : line.startSec + line.durationSec + 2.8;
    const peakEnd = Math.max(peakStart + 0.5, nextStart + 0.45);

    if (t >= peakStart - 0.65 && t <= peakEnd + 1.1) {
      const rampIn = interpolate(t, [peakStart - 0.65, peakStart + 0.35], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const rampOut =
        i === lines.length - 1
          ? 1
          : interpolate(t, [peakEnd - 0.15, peakEnd + 1.05], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
      const weight = rampIn * rampOut;
      const smooth = weight * weight * weight * (weight * (weight * 6 - 15) + 10);
      zoomMultiplier = Math.min(zoomMultiplier, 1 - (1 - targetScale) * smooth);
      terminalReveal = Math.max(terminalReveal, smooth);
    }
  }

  return {
    activeLineIdx,
    typedCounts,
    isTypingNow,
    caretColor,
    zoomMultiplier,
    terminalReveal,
  };
}

/**
 * Exact closed-form C-infinity analytic camera kinematics.
 * Zero sampling grid, zero integer stair-stepping, zero 12Hz aliasing —
 * mathematically silky at 30fps, 60fps, and 120fps!
 */
function computeAnalyticCamera(
  t: number,
  lines: LyricCodeLine[],
  durationSec: number
): {
  camX: number;
  camY: number;
  shotTiltX: number;
  shotTiltY: number;
  shotTiltZ: number;
  shotZoom: number;
  shotOffX: number;
  shotOffY: number;
} {
  if (lines.length === 0) {
    return {
      camX: EDITOR_PAD_LEFT + 120,
      camY: EDITOR_PAD_TOP + LINE_HEIGHT,
      shotTiltX: 4,
      shotTiltY: 2,
      shotTiltZ: 0,
      shotZoom: 1,
      shotOffX: 0,
      shotOffY: 0,
    };
  }

  const POS_SIGMA = 0.26; // Silky sub-pixel cursor tracking
  const ANGLE_SIGMA = 0.78; // Velvety ~2.2s cinema-gimbal angle glides
  const FAR_PAST = -100;
  const FAR_FUTURE = Math.max(durationSec, lines[lines.length - 1].startSec + 10) + 100;

  let camX = 0;
  let camY = 0;
  let shotTiltX = 0;
  let shotTiltY = 0;
  let shotTiltZ = 0;
  let shotZoom = 0;
  let shotOffX = 0;
  let shotOffY = 0;

  // Pre-line-0 segment: [-100, lines[0].startSec]
  const firstLine = lines[0];
  const firstIndent = getIndentLength(firstLine.code);
  const firstX0 = EDITOR_PAD_LEFT + firstIndent * CHAR_WIDTH;
  const firstY = EDITOR_PAD_TOP + LINE_HEIGHT + LINE_HEIGHT * 0.45;
  const firstPose = resolveShotPose(firstLine, 0, lines.length === 1);

  const prePosW = gaussMass(FAR_PAST, firstLine.startSec, t, POS_SIGMA);
  camX += firstX0 * prePosW;
  camY += firstY * prePosW;

  const preAngW = gaussMass(FAR_PAST, firstLine.startSec, t, ANGLE_SIGMA);
  shotTiltX += firstPose.tiltX * preAngW;
  shotTiltY += firstPose.tiltY * preAngW;
  shotTiltZ += firstPose.tiltZ * preAngW;
  shotZoom += firstPose.zoom * preAngW;
  shotOffX += firstPose.offsetX * preAngW;
  shotOffY += firstPose.offsetY * preAngW;

  // Each line segment i: [start_i, nextStart_i]
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const start = line.startSec;
    const dur = Math.max(0.12, line.durationSec);
    const nextStart = i + 1 < lines.length ? Math.max(start, lines[i + 1].startSec) : FAR_FUTURE;
    const typeEnd = Math.min(nextStart, start + dur);

    const indent = getIndentLength(line.code);
    const x0 = EDITOR_PAD_LEFT + indent * CHAR_WIDTH;
    const x1 = EDITOR_PAD_LEFT + line.code.length * CHAR_WIDTH;
    const rowY = EDITOR_PAD_TOP + (i + 1) * LINE_HEIGHT + LINE_HEIGHT * 0.45;
    const pose = resolveShotPose(line, i, i === lines.length - 1);

    if (line.segments && line.segments.length > 0) {
      // Exact per-word / per-phrase closed-form Gaussian camera tracking
      let curChar = indent;
      let prevTime = start;
      for (let sIdx = 0; sIdx < line.segments.length; sIdx++) {
        const seg = line.segments[sIdx];
        const segStart = Math.max(prevTime, seg.startSec);
        const segDur = Math.max(0.06, seg.durationSec);
        const segNextStart =
          sIdx + 1 < line.segments.length
            ? Math.max(segStart, line.segments[sIdx + 1].startSec)
            : nextStart;
        const segEnd = Math.min(segNextStart, segStart + segDur);

        // Hold before this word segment begins
        if (segStart > prevTime) {
          const holdX = EDITOR_PAD_LEFT + curChar * CHAR_WIDTH;
          const mPre = gaussMass(prevTime, segStart, t, POS_SIGMA);
          if (mPre > 1e-8) {
            camX += holdX * mPre;
            camY += rowY * mPre;
          }
        }

        // Linear ramp while typing this word segment
        const segX0 = EDITOR_PAD_LEFT + curChar * CHAR_WIDTH;
        const segX1 = EDITOR_PAD_LEFT + (curChar + seg.text.length) * CHAR_WIDTH;
        const mSeg = gaussMass(segStart, segEnd, t, POS_SIGMA);
        if (mSeg > 1e-8) {
          const momSeg = gaussFirstMoment(segStart, segEnd, t, POS_SIGMA);
          const speed = (segX1 - segX0) / segDur;
          camX += (segX0 + speed * (t - segStart)) * mSeg + speed * momSeg;
          camY += rowY * mSeg;
        }

        curChar += seg.text.length;
        prevTime = segEnd;
      }

      // Hold after final word segment until next line
      if (nextStart > prevTime) {
        const finalX = EDITOR_PAD_LEFT + Math.min(line.code.length, curChar) * CHAR_WIDTH;
        const mPost = gaussMass(prevTime, nextStart, t, POS_SIGMA);
        if (mPost > 1e-8) {
          camX += finalX * mPost;
          camY += rowY * mPost;
        }
      }
    } else {
      // 1. Continuous sub-pixel linear ramp during typing [start, typeEnd]
      const mType = gaussMass(start, typeEnd, t, POS_SIGMA);
      if (mType > 1e-8) {
        const momType = gaussFirstMoment(start, typeEnd, t, POS_SIGMA);
        const speed = (x1 - x0) / dur;
        camX += (x0 + speed * (t - start)) * mType + speed * momType;
        camY += rowY * mType;
      }

      // 2. Constant hold after typing completes [typeEnd, nextStart]
      const mHold = gaussMass(typeEnd, nextStart, t, POS_SIGMA);
      if (mHold > 1e-8) {
        const endX = x0 + ((x1 - x0) * (typeEnd - start)) / dur;
        camX += endX * mHold;
        camY += rowY * mHold;
      }
    }

    // 3. Gimbal camera pose over the entire line interval [start, nextStart]
    const aW = gaussMass(start, nextStart, t, ANGLE_SIGMA);
    if (aW > 1e-8) {
      shotTiltX += pose.tiltX * aW;
      shotTiltY += pose.tiltY * aW;
      shotTiltZ += pose.tiltZ * aW;
      shotZoom += pose.zoom * aW;
      shotOffX += pose.offsetX * aW;
      shotOffY += pose.offsetY * aW;
    }
  }

  return { camX, camY, shotTiltX, shotTiltY, shotTiltZ, shotZoom, shotOffX, shotOffY };
}

function sliceTokens(tokens: StyledToken[], maxChars: number): StyledToken[] {
  if (maxChars <= 0) return [];
  const out: StyledToken[] = [];
  let remaining = maxChars;
  for (const tok of tokens) {
    if (remaining <= 0) break;
    if (tok.text.length <= remaining) {
      out.push(tok);
      remaining -= tok.text.length;
    } else {
      out.push({ ...tok, text: tok.text.slice(0, remaining) });
      remaining = 0;
    }
  }
  return out;
}

const RedSquiggle: React.FC<{ color: string }> = ({ color }) => (
  <span
    style={{
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: -3,
      height: 6,
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='6' viewBox='0 0 12 6'%3E%3Cpath d='M0 4.5 Q 3 0.5 6 4.5 T 12 4.5' fill='none' stroke='${encodeURIComponent(
        color
      )}' stroke-width='1.8' stroke-linecap='round'/%3E%3C/svg%3E")`,
      backgroundRepeat: 'repeat-x',
      backgroundSize: '12px 6px',
      pointerEvents: 'none',
    }}
  />
);

const TokenSpan: React.FC<{
  token: StyledToken;
  glowIntensity: number;
  palette: ThemePalette;
  isReflection?: boolean;
}> = ({ token, glowIntensity, palette, isReflection }) => {
  const glowA = Math.round(10 * glowIntensity);
  const textShadow = glowIntensity > 0.05 ? `0 0 ${glowA}px ${token.color}cc` : 'none';

  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-block',
        whiteSpace: 'pre',
        color: token.color,
        fontWeight: token.isBold ? 600 : 500,
        fontStyle: token.isItalic ? 'italic' : 'normal',
        textShadow,
        backgroundColor:
          !isReflection && token.isHighlight ? 'rgba(255, 216, 77, 0.16)' : 'transparent',
        border:
          !isReflection && token.isHighlight
            ? `1px solid ${palette.property}77`
            : '1px solid transparent',
        borderRadius: 5,
        lineHeight: !isReflection && token.isHighlight ? '44px' : undefined,
        padding: !isReflection && token.isHighlight ? '0 5px' : 0,
        margin: !isReflection && token.isHighlight ? '0 -5px' : 0,
      }}
    >
      {token.text}
      {!isReflection && token.isError && <RedSquiggle color={palette.error} />}
    </span>
  );
};

export const CodeLyricComposition: React.FC<{ project: CodeLyricProject }> = ({ project }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;

  const { visual, lines } = project;
  const palette = THEMES[visual.theme] ?? THEMES.synthwave;
  const motionMode = visual.cameraMotion ?? 'dynamic';
  const intensity =
    motionMode === 'static'
      ? 0
      : motionMode === 'subtle'
        ? (visual.cameraIntensity ?? 1) * 0.45
        : (visual.cameraIntensity ?? 1);

  const headerTokens = useMemo(
    () => tokenizeLine(visual.headerCode, visual.language, palette),
    [visual.headerCode, visual.language, palette]
  );

  const closingTokens = useMemo(
    () => tokenizeLine(visual.closingCode, visual.language, palette),
    [visual.closingCode, visual.language, palette]
  );

  const tokensPerLine = useMemo(
    () =>
      lines.map((line) =>
        tokenizeLine(
          line.code,
          visual.language,
          palette,
          line.errorWords ?? [],
          line.highlightWord
        )
      ),
    [lines, visual.language, palette]
  );

  const snapshot = computeTypingState(t, lines, tokensPerLine, palette);
  const cam = computeAnalyticCamera(t, lines, project.durationSec);

  // Gentle cursor-driven orbital counter-pan (zero tremor, pure smooth float)
  const normCursorX = Math.max(-1, Math.min(1, (cam.camX - 520) / 460));
  const orbitalYaw = -normCursorX * 5.0 * intensity;
  const orbitalRoll = Math.sin(t * 0.42) * 1.4 * intensity;
  const orbitalPitch = Math.cos(t * 0.34) * 1.8 * intensity;

  // Very slow, steady organic glide (zero jitter / shake)
  const driftX = Math.sin(t * 0.38) * 4 * Math.max(0.25, intensity);
  const driftY = Math.cos(t * 0.3) * 3 * Math.max(0.25, intensity);

  // Gentle pull framing for terminal reveal without shrinking lyrics too small
  const pullY = snapshot.terminalReveal * 56;
  const pullX = -snapshot.terminalReveal * 45;

  const finalCamX = cam.camX + cam.shotOffX * intensity + pullX + driftX;
  const finalCamY = cam.camY + cam.shotOffY * intensity + pullY + driftY;

  // Never compound shot zoom-out and line zoom-out into tiny unreadable text
  const dynamicShotZoom = 1 + (cam.shotZoom - 1) * intensity;
  const rawZoomMult =
    dynamicShotZoom < 1
      ? Math.min(snapshot.zoomMultiplier, dynamicShotZoom)
      : snapshot.zoomMultiplier * dynamicShotZoom;
  const combinedZoomMult = Math.max(0.84, rawZoomMult);
  const finalScale = visual.macroZoom * combinedZoomMult;

  const tiltX =
    motionMode === 'static'
      ? visual.tiltX
      : visual.tiltX + cam.shotTiltX * intensity + orbitalPitch;
  const tiltY =
    motionMode === 'static'
      ? visual.tiltY
      : visual.tiltY + cam.shotTiltY * intensity + orbitalYaw;
  const tiltZ =
    motionMode === 'static'
      ? visual.tiltZ
      : visual.tiltZ + cam.shotTiltZ * intensity + orbitalRoll;

  const lastLine = lines[lines.length - 1];
  const showClosing = lastLine ? t >= lastLine.startSec + lastLine.durationSec * 0.92 : false;
  const editorBodyHeight = (lines.length + 3) * LINE_HEIGHT;
  const totalHeight = EDITOR_PAD_TOP + editorBodyHeight + (visual.showTerminal ? 270 : 80);

  const translateX = width / 2 - finalCamX;
  const translateY = height / 2 - finalCamY;

  const caretPulse = snapshot.isTypingNow
    ? 1
    : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 7.5));

  // GPU-fast optical Depth-of-Field helper: active focal plane is 100% razor-sharp,
  // distant rows softly fall out of focus — 1 single 3D stage for locked 60/120fps smoothness!
  const getDofStyle = (rowCenterY: number, extraFocus = 0): React.CSSProperties => {
    if (visual.dofBlur <= 0.15) return {};
    const distRows = Math.max(0, Math.abs(rowCenterY - cam.camY) / LINE_HEIGHT - (1.25 + extraFocus));
    if (distRows <= 0.05) return {};
    const blurPx = Math.min(visual.dofBlur, distRows * (visual.dofBlur * 0.34));
    const opacity = Math.max(0.28, 1 - distRows * 0.13);
    return {
      filter: blurPx > 0.25 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
      opacity,
    };
  };

  const resolvedAudio = resolveAudioSrc(project.audioSrc);
  const audioStartFrame = Math.max(0, Math.round(project.audioStartSec * fps));

  const headerRowY = EDITOR_PAD_TOP + LINE_HEIGHT * 0.45;
  const closingRowY = EDITOR_PAD_TOP + (lines.length + 1) * LINE_HEIGHT + LINE_HEIGHT * 0.45;
  const terminalCenterY = EDITOR_PAD_TOP + editorBodyHeight + 100;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bg,
        overflow: 'hidden',
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap');
      `}</style>

      {/* Audio Track with smooth intro & outro fade */}
      {resolvedAudio && (
        <Audio
          src={resolvedAudio}
          startFrom={audioStartFrame}
          volume={(f) => {
            const sec = f / fps;
            const fadeIn = interpolate(sec, [0, 0.35], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const fadeOut = interpolate(
              sec,
              [Math.max(0, project.durationSec - 1.5), project.durationSec],
              [1, 0],
              { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
            );
            return project.audioVolume * fadeIn * fadeOut;
          }}
        />
      )}

      {/* Subtle Ambient OLED Neon Bloom behind active focal point */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse 68% 52% at 50% 50%, ${snapshot.caretColor}24 0%, ${palette.ambientGlow} 38%, transparent 74%)`,
          pointerEvents: 'none',
        }}
      />

      {/* Single GPU-Accelerated 3D Editor Stage with Per-Row Optical Depth-of-Field */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          perspective: 1100,
          perspectiveOrigin: '50% 50%',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: EDITOR_WIDTH,
            height: totalHeight,
            transformOrigin: `${finalCamX}px ${finalCamY}px`,
            transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${finalScale}) rotateX(${tiltX}deg) rotateY(${tiltY}deg) rotateZ(${tiltZ}deg)`,
            transformStyle: 'preserve-3d',
            background: palette.bg,
            fontFamily: "'JetBrains Mono', 'Cascadia Code', 'Fira Code', Consolas, monospace",
            willChange: 'transform',
          }}
        >
          {/* Top VS Code Tab Bar & Breadcrumb */}
          <div style={getDofStyle(38)}>
            <div
              style={{
                height: 44,
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                paddingLeft: 16,
                backgroundColor: palette.chromeBg,
                borderBottom: '1px solid rgba(255,255,255,0.06)',
                fontSize: 16,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '0 20px',
                  height: '100%',
                  backgroundColor: palette.bg,
                  borderTop: `2px solid ${palette.method}`,
                  color: '#dbe6ff',
                }}
              >
                <span style={{ color: palette.identifier, fontWeight: 700, fontSize: 14 }}>
                  {visual.language === 'rust' ? 'RS' : visual.language === 'python' ? 'PY' : 'TS'}
                </span>
                <span>{visual.fileName}</span>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    backgroundColor: palette.property,
                    boxShadow: `0 0 8px ${palette.property}`,
                    display: 'inline-block',
                  }}
                />
              </div>
              {visual.secondaryTab && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '0 18px',
                    height: '100%',
                    color: '#4f5b73',
                  }}
                >
                  <span>{visual.secondaryTab}</span>
                </div>
              )}
            </div>

            <div
              style={{
                height: 34,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingLeft: 28,
                fontSize: 15,
                color: '#5b6782',
                borderBottom: '1px solid rgba(255,255,255,0.03)',
              }}
            >
              {visual.breadcrumb.split('>').map((seg, idx, arr) => (
                <React.Fragment key={idx}>
                  <span
                    style={{
                      color:
                        idx === arr.length - 1
                          ? palette.property
                          : idx === arr.length - 2
                            ? '#9ab0d6'
                            : '#525f7a',
                    }}
                  >
                    {seg.trim()}
                  </span>
                  {idx < arr.length - 1 && <span style={{ opacity: 0.45 }}>›</span>}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Code Editor Area */}
          <div
            style={{
              position: 'relative',
              paddingTop: 34,
              minHeight: editorBodyHeight,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Row 0: Function Header */}
            <div
              style={{
                height: LINE_HEIGHT,
                display: 'flex',
                alignItems: 'center',
                position: 'relative',
                ...getDofStyle(headerRowY),
              }}
            >
              <div
                style={{
                  width: GUTTER_WIDTH,
                  paddingRight: 22,
                  textAlign: 'right',
                  fontSize: 21,
                  color: palette.gutterText,
                  userSelect: 'none',
                }}
              >
                01
              </div>
              <div style={{ paddingLeft: 34, fontSize: FONT_SIZE, lineHeight: `${LINE_HEIGHT}px` }}>
                {headerTokens.map((tok, idx) => (
                  <TokenSpan
                    key={idx}
                    token={tok}
                    glowIntensity={visual.glowIntensity * 0.85}
                    palette={palette}
                  />
                ))}
              </div>
            </div>

            {/* Lyric Lines */}
            {lines.map((line, idx) => {
              const typed = snapshot.typedCounts[idx] ?? 0;
              const isActive = idx === snapshot.activeLineIdx;
              const hasStarted = t >= line.startSec;
              const isFinished = t >= line.startSec + line.durationSec;
              const visibleTokens = sliceTokens(tokensPerLine[idx] ?? [], typed);
              const rowY = EDITOR_PAD_TOP + (idx + 1) * LINE_HEIGHT + LINE_HEIGHT * 0.45;

              // Smooth 3D pop-out ("timbul") elevation factor [0..1] when this line is active
              const nextLineStart =
                idx + 1 < lines.length ? lines[idx + 1].startSec : project.durationSec + 10;
              const liftIn =
                idx === 0 && t < line.startSec
                  ? 1
                  : interpolate(t, [line.startSec - 0.04, line.startSec + 0.22], [0, 1], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
              const liftOut =
                idx === lines.length - 1
                  ? 1
                  : interpolate(t, [nextLineStart - 0.03, nextLineStart + 0.26], [1, 0], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
              const rawLift = liftIn * liftOut;
              // Quintic smoothstep for velvety 120fps pop-out elevation
              const lift =
                rawLift * rawLift * rawLift * (rawLift * (rawLift * 6 - 15) + 10);

              const dofStyle = isActive || lift > 0.05 ? {} : getDofStyle(rowY);

              // Raised bluish glass highlight bar styling (3D embossed/floating look)
              const raisedRowStyle: React.CSSProperties =
                lift > 0.005
                  ? {
                      zIndex: lift > 0.35 ? 14 : 6,
                      transform: `translate3d(0px, ${(-2.5 * lift).toFixed(2)}px, ${(
                        34 * lift
                      ).toFixed(2)}px) scale(${(1 + 0.034 * lift).toFixed(4)})`,
                      transformOrigin: '35% 50%',
                      background: `linear-gradient(180deg, rgba(102, 182, 255, ${(
                        0.23 * lift
                      ).toFixed(3)}) 0%, rgba(44, 110, 218, ${(0.15 * lift).toFixed(
                        3
                      )}) 54%, rgba(20, 58, 138, ${(0.22 * lift).toFixed(3)}) 100%)`,
                      borderTop: `1.5px solid rgba(160, 218, 255, ${(0.56 * lift).toFixed(3)})`,
                      borderBottom: `1.5px solid rgba(64, 152, 255, ${(0.34 * lift).toFixed(3)})`,
                      boxShadow: `0 ${(22 * lift).toFixed(1)}px ${(38 * lift).toFixed(
                        1
                      )}px -4px rgba(0, 0, 0, ${(0.92 * lift).toFixed(3)}), 0 ${(
                        10 * lift
                      ).toFixed(1)}px ${(18 * lift).toFixed(1)}px -2px rgba(0, 0, 0, ${(
                        0.76 * lift
                      ).toFixed(3)}), 0 ${(-5 * lift).toFixed(1)}px ${(16 * lift).toFixed(
                        1
                      )}px -4px rgba(0, 0, 0, ${(0.52 * lift).toFixed(3)}), 0 0 ${(
                        34 * lift
                      ).toFixed(1)}px rgba(56, 174, 255, ${(0.28 * lift).toFixed(
                        3
                      )}), inset 0 1px 0 rgba(215, 240, 255, ${(0.45 * lift).toFixed(
                        3
                      )}), inset 0 -1px 0 rgba(56, 145, 255, ${(0.24 * lift).toFixed(3)})`,
                    }
                  : {
                      zIndex: 1,
                      backgroundColor: 'transparent',
                      borderTop: '1.5px solid transparent',
                      borderBottom: '1.5px solid transparent',
                    };

              let popupOpacity = 0;
              if (line.hoverPopup) {
                const pStart = line.startSec + line.durationSec * 0.65;
                const pEnd = line.startSec + line.durationSec + 0.9;
                if (t >= pStart && t <= pEnd) {
                  popupOpacity =
                    interpolate(t, [pStart, pStart + 0.16], [0, 1], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    }) *
                    interpolate(t, [pEnd - 0.22, pEnd], [1, 0], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
                }
              }

              const hintOpacity =
                line.inlineHint && isFinished
                  ? interpolate(
                      t,
                      [line.startSec + line.durationSec, line.startSec + line.durationSec + 0.35],
                      [0, 0.72],
                      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
                    )
                  : 0;

              return (
                <div
                  key={line.id}
                  style={{
                    height: LINE_HEIGHT,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    ...raisedRowStyle,
                    ...dofStyle,
                  }}
                >
                  {/* Line Number Gutter */}
                  <div
                    style={{
                      width: GUTTER_WIDTH,
                      paddingRight: 22,
                      textAlign: 'right',
                      fontSize: 21,
                      color: isActive ? palette.gutterActive : palette.gutterText,
                      position: 'relative',
                    }}
                  >
                    {String(idx + 2).padStart(2, '0')}
                    {hasStarted && (
                      <span
                        style={{
                          position: 'absolute',
                          right: 4,
                          top: 8,
                          bottom: 8,
                          width: 3,
                          borderRadius: 2,
                          backgroundColor: isActive ? palette.gitBar : `${palette.gitBar}66`,
                          boxShadow: isActive ? `0 0 8px ${palette.gitBar}` : 'none',
                        }}
                      />
                    )}
                  </div>

                  {/* Typed Code Content + Caret + Mirror Reflection */}
                  <div
                    style={{
                      position: 'relative',
                      paddingLeft: 34,
                      fontSize: FONT_SIZE,
                      lineHeight: `${LINE_HEIGHT}px`,
                      display: 'flex',
                      alignItems: 'center',
                      whiteSpace: 'pre',
                    }}
                  >
                    {visibleTokens.map((tok, tIdx) => (
                      <TokenSpan
                        key={tIdx}
                        token={tok}
                        glowIntensity={
                          isActive ? visual.glowIntensity * 1.15 : visual.glowIntensity * 0.78
                        }
                        palette={palette}
                      />
                    ))}

                    {/* Luminous Glowing Caret + Motion Trail */}
                    {isActive && (
                      <span
                        style={{
                          position: 'relative',
                          display: 'inline-block',
                          width: 5.5,
                          height: 42,
                          marginLeft: 2,
                          borderRadius: 2.5,
                          backgroundColor: '#ffffff',
                          opacity: caretPulse,
                          boxShadow: `0 0 8px #ffffff, 0 0 18px ${snapshot.caretColor}, 0 0 36px ${snapshot.caretColor}`,
                        }}
                      >
                        {snapshot.isTypingNow && (
                          <span
                            style={{
                              position: 'absolute',
                              right: 4,
                              top: 4,
                              bottom: 4,
                              width: 18,
                              background: `linear-gradient(to left, ${snapshot.caretColor}88, transparent)`,
                              pointerEvents: 'none',
                            }}
                          />
                        )}
                      </span>
                    )}

                    {/* IDE Inline Hint Ghost Text */}
                    {line.inlineHint && hintOpacity > 0.01 && (
                      <span
                        style={{
                          marginLeft: 18,
                          fontSize: 22,
                          fontStyle: 'italic',
                          color: '#7c8ca8',
                          backgroundColor: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.07)',
                          borderRadius: 5,
                          padding: '2px 10px',
                          lineHeight: '28px',
                          opacity: hintOpacity,
                        }}
                      >
                        {line.inlineHint}
                      </span>
                    )}

                    {/* Signature Inverted Mirror Reflection Underneath Active Line */}
                    {isActive && visual.reflectionOpacity > 0.01 && visibleTokens.length > 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          left: 34,
                          top: LINE_HEIGHT - 12,
                          height: LINE_HEIGHT,
                          overflow: 'hidden',
                          opacity: visual.reflectionOpacity,
                          WebkitMaskImage:
                            'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 46%, transparent 82%)',
                          maskImage:
                            'linear-gradient(to bottom, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.28) 46%, transparent 82%)',
                          pointerEvents: 'none',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            whiteSpace: 'pre',
                            height: LINE_HEIGHT,
                            lineHeight: `${LINE_HEIGHT}px`,
                            transform: 'scaleY(-0.84)',
                            transformOrigin: 'center center',
                          }}
                        >
                          {visibleTokens.map((tok, tIdx) => (
                            <TokenSpan
                              key={tIdx}
                              token={tok}
                              glowIntensity={visual.glowIntensity * 0.7}
                              palette={palette}
                              isReflection
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Brief VS Code Autocomplete / Hover Tooltip Card */}
                    {line.hoverPopup && popupOpacity > 0.02 && (
                      <div
                        style={{
                          position: 'absolute',
                          left: Math.max(40, typed * CHAR_WIDTH - 140),
                          top: LINE_HEIGHT + 6,
                          zIndex: 20,
                          backgroundColor: 'rgba(14, 21, 36, 0.94)',
                          border: `1px solid ${palette.method}55`,
                          borderRadius: 6,
                          padding: '8px 14px',
                          boxShadow: `0 10px 30px rgba(0,0,0,0.75), 0 0 18px ${palette.method}28`,
                          opacity: popupOpacity,
                          lineHeight: '22px',
                          minWidth: 260,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 16,
                            color: palette.method,
                            fontWeight: 600,
                          }}
                        >
                          {line.hoverPopup.title}
                        </div>
                        <div
                          style={{
                            fontSize: 13,
                            color: '#889bb8',
                            marginTop: 2,
                          }}
                        >
                          {line.hoverPopup.detail}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Closing Brace Row */}
            <div
              style={{
                height: LINE_HEIGHT,
                display: 'flex',
                alignItems: 'center',
                opacity: showClosing ? 1 : 0.25,
                ...getDofStyle(closingRowY),
              }}
            >
              <div
                style={{
                  width: GUTTER_WIDTH,
                  paddingRight: 22,
                  textAlign: 'right',
                  fontSize: 21,
                  color: palette.gutterText,
                }}
              >
                {String(lines.length + 2).padStart(2, '0')}
              </div>
              <div style={{ paddingLeft: 34, fontSize: FONT_SIZE, lineHeight: `${LINE_HEIGHT}px` }}>
                {closingTokens.map((tok, idx) => (
                  <TokenSpan
                    key={idx}
                    token={tok}
                    glowIntensity={visual.glowIntensity * 0.75}
                    palette={palette}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Bottom VS Code Terminal Panel */}
          {visual.showTerminal && (
            <div
              style={{
                marginTop: 28,
                marginLeft: 24,
                marginRight: 24,
                borderTop: '1px solid rgba(255,255,255,0.09)',
                backgroundColor: 'rgba(7, 9, 15, 0.92)',
                padding: '14px 28px 28px 96px',
                ...getDofStyle(terminalCenterY, snapshot.terminalReveal * 2.5),
              }}
            >
              <div
                style={{
                  display: 'flex',
                  gap: 26,
                  fontSize: 13,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#52607a',
                  marginBottom: 14,
                }}
              >
                <span>PROBLEMS</span>
                <span>OUTPUT</span>
                <span
                  style={{
                    color: '#d9e6ff',
                    borderBottom: `2px solid ${palette.method}`,
                    paddingBottom: 4,
                  }}
                >
                  TERMINAL
                </span>
                <span>DEBUG CONSOLE</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 18 }}>
                {visual.terminalLogs.map((log, lIdx) => {
                  const visible = t >= (log.appearSec ?? 0);
                  if (!visible) return null;
                  const color =
                    log.tone === 'error'
                      ? palette.error
                      : log.tone === 'warn'
                        ? palette.property
                        : log.tone === 'accent'
                          ? palette.method
                          : log.tone === 'prompt'
                            ? palette.type
                            : '#70819e';
                  return (
                    <div
                      key={lIdx}
                      style={{
                        color,
                        textShadow:
                          log.tone === 'error' || log.tone === 'accent'
                            ? `0 0 10px ${color}66`
                            : 'none',
                      }}
                    >
                      {log.text}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cinematic Macro Lens Vignette (Lightweight GPU Composite) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 78% 74% at 50% 50%, transparent 34%, rgba(2, 3, 7, 0.54) 76%, rgba(0, 0, 0, 0.92) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Subtle Glass Monitor Sheen */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(155deg, rgba(255,255,255,0.03) 0%, transparent 32%, transparent 68%, rgba(0,0,0,0.22) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
