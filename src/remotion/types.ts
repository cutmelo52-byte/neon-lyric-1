export type CodeLanguage = 'rust' | 'typescript' | 'python';

export type ThemeId = 'synthwave' | 'midnight-rose' | 'cyber-ice' | 'emerald-matrix';

export type AspectRatioId = '1:1' | '9:16' | '16:9';

export type CameraMotionMode = 'dynamic' | 'subtle' | 'static';

export type CameraShotId =
  | 'auto'
  | 'low-left'
  | 'high-right'
  | 'front-hero'
  | 'right-low-dutch'
  | 'extreme-macro'
  | 'top-sweep'
  | 'wide-reveal';

export interface LyricWordSegment {
  text: string;
  startSec: number;
  durationSec: number;
}

export interface LyricCodeLine {
  id: string;
  /** The code text rendered on this line (leading spaces preserved for indentation) */
  code: string;
  /** Start time in seconds relative to video start (0) */
  startSec: number;
  /** Duration in seconds to type all non-indent characters */
  durationSec: number;
  /** Optional per-word / per-phrase timed segments for variable typing speed & vocal pauses */
  segments?: LyricWordSegment[];
  /** Optional words/substrings to highlight in neon crimson with a red wavy error squiggle */
  errorWords?: string[];
  /** Optional substring to highlight with a faint IDE selection box once typed */
  highlightWord?: string;
  /** Optional dim italic IDE inlay hint shown after the line finishes typing */
  inlineHint?: string;
  /** Optional hover/autocomplete tooltip card shown briefly near end of this line */
  hoverPopup?: {
    title: string;
    detail: string;
  };
  /** Cinematic camera angle shot for this line ('auto' cycles varied angles automatically) */
  cameraShot?: CameraShotId;
  /** Gently pull the 3D camera back during/after this line to reveal surrounding code & terminal */
  zoomOut?: boolean;
  /** Extra zoom-out intensity (0.5 - 1.0), defaults to 0.72 */
  zoomOutScale?: number;
}

export interface TerminalLogLine {
  text: string;
  tone: 'prompt' | 'error' | 'warn' | 'muted' | 'accent';
  /** Time in seconds when this terminal line appears (0 = visible from start) */
  appearSec?: number;
}

export interface VisualConfig {
  aspectRatio: AspectRatioId;
  cameraMotion: CameraMotionMode;
  /** Multiplier for multi-angle camera swings & orbit (0.2 - 1.6, default 1.0) */
  cameraIntensity: number;
  theme: ThemeId;
  language: CodeLanguage;
  fileName: string;
  breadcrumb: string;
  secondaryTab: string;
  headerCode: string;
  closingCode: string;
  /** Base macro zoom multiplier (default ~1.95 for 1:1) */
  macroZoom: number;
  /** Base camera 3D tilt offsets in degrees (used in static mode or added as offset) */
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  /** Neon text bloom intensity (0 - 2) */
  glowIntensity: number;
  /** Inverted reflection opacity under active line (0 - 1) */
  reflectionOpacity: number;
  /** Optical depth-of-field edge blur in px (0 - 14) */
  dofBlur: number;
  /** Show bottom VS Code terminal panel */
  showTerminal: boolean;
  terminalLogs: TerminalLogLine[];
}

export interface CodeLyricProject {
  id: string;
  title: string;
  artist: string;
  /** Public URL or staticFile relative path (e.g. "/audio/merry-christmas-full.mp3") */
  audioSrc: string;
  /** Offset in seconds inside the source audio where the clip begins */
  audioStartSec: number;
  /** Total video duration in seconds */
  durationSec: number;
  /** Frame rate (default 60) */
  fps: number;
  /** Audio volume 0..1 */
  audioVolume: number;
  visual: VisualConfig;
  lines: LyricCodeLine[];
}

export interface ThemePalette {
  id: ThemeId;
  name: string;
  bg: string;
  chromeBg: string;
  activeLineBg: string;
  activeLineBorder: string;
  gutterText: string;
  gutterActive: string;
  gitBar: string;
  keyword: string;
  identifier: string;
  method: string;
  type: string;
  property: string;
  string: string;
  operator: string;
  bracketA: string;
  bracketB: string;
  bracketC: string;
  error: string;
  comment: string;
  caretFallback: string;
  ambientGlow: string;
}

export function getDimensionsForAspect(aspectRatio: AspectRatioId = '1:1'): {
  width: number;
  height: number;
} {
  if (aspectRatio === '9:16') return { width: 1080, height: 1920 };
  if (aspectRatio === '16:9') return { width: 1920, height: 1080 };
  return { width: 1080, height: 1080 };
}
