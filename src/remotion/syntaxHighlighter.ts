import { CodeLanguage, ThemeId, ThemePalette } from './types';

export const THEMES: Record<ThemeId, ThemePalette> = {
  synthwave: {
    id: 'synthwave',
    name: 'SynthWave Neon (Reference)',
    bg: '#05060b',
    chromeBg: '#090b12',
    activeLineBg: 'rgba(66, 130, 218, 0.10)',
    activeLineBorder: 'rgba(92, 164, 255, 0.16)',
    gutterText: '#333b4d',
    gutterActive: '#8899bb',
    gitBar: '#22c55e',
    keyword: '#c678ff',
    identifier: '#ff9e44',
    method: '#38d9ff',
    type: '#2ef2a2',
    property: '#ffd84d',
    string: '#4de8d8',
    operator: '#b678ff',
    bracketA: '#c678ff',
    bracketB: '#38d9ff',
    bracketC: '#ffd84d',
    error: '#ff3355',
    comment: '#54607a',
    caretFallback: '#ffffff',
    ambientGlow: 'rgba(56, 217, 255, 0.16)',
  },
  'midnight-rose': {
    id: 'midnight-rose',
    name: 'Midnight Rose Christmas',
    bg: '#060509',
    chromeBg: '#0c0810',
    activeLineBg: 'rgba(244, 63, 94, 0.09)',
    activeLineBorder: 'rgba(251, 113, 133, 0.18)',
    gutterText: '#3e3245',
    gutterActive: '#c299b0',
    gitBar: '#fb7185',
    keyword: '#d97aff',
    identifier: '#ff9d52',
    method: '#45dbff',
    type: '#3ef0a8',
    property: '#ffe066',
    string: '#ff7eb6',
    operator: '#d97aff',
    bracketA: '#f472b6',
    bracketB: '#38d9ff',
    bracketC: '#ffd84d',
    error: '#ff2b4a',
    comment: '#6a5570',
    caretFallback: '#fff0f5',
    ambientGlow: 'rgba(255, 64, 112, 0.16)',
  },
  'cyber-ice': {
    id: 'cyber-ice',
    name: 'Cyber Ice',
    bg: '#040810',
    chromeBg: '#070f1d',
    activeLineBg: 'rgba(56, 189, 248, 0.10)',
    activeLineBorder: 'rgba(125, 211, 252, 0.18)',
    gutterText: '#2c4159',
    gutterActive: '#7dd3fc',
    gitBar: '#38bdf8',
    keyword: '#818cf8',
    identifier: '#f8fafc',
    method: '#38bdf8',
    type: '#34d399',
    property: '#fde047',
    string: '#67e8f9',
    operator: '#a5b4fc',
    bracketA: '#38bdf8',
    bracketB: '#a78bfa',
    bracketC: '#fde047',
    error: '#fb3758',
    comment: '#475e78',
    caretFallback: '#e0f2fe',
    ambientGlow: 'rgba(56, 189, 248, 0.2)',
  },
  'emerald-matrix': {
    id: 'emerald-matrix',
    name: 'Emerald Terminal',
    bg: '#030a07',
    chromeBg: '#06120c',
    activeLineBg: 'rgba(16, 185, 129, 0.10)',
    activeLineBorder: 'rgba(52, 211, 153, 0.18)',
    gutterText: '#234434',
    gutterActive: '#6ee7b7',
    gitBar: '#10b981',
    keyword: '#34d399',
    identifier: '#a7f3d0',
    method: '#2dd4bf',
    type: '#facc15',
    property: '#bef264',
    string: '#67e8f9',
    operator: '#34d399',
    bracketA: '#34d399',
    bracketB: '#facc15',
    bracketC: '#2dd4bf',
    error: '#ff3b5c',
    comment: '#3b6452',
    caretFallback: '#ecfdf5',
    ambientGlow: 'rgba(16, 185, 129, 0.18)',
  },
};

export interface StyledToken {
  text: string;
  color: string;
  isError: boolean;
  isHighlight: boolean;
  isBold?: boolean;
  isItalic?: boolean;
}

const KEYWORDS_BY_LANG: Record<CodeLanguage, Set<string>> = {
  rust: new Set([
    'fn', 'let', 'mut', 'pub', 'impl', 'struct', 'enum', 'match', 'if', 'else',
    'while', 'for', 'in', 'return', 'async', 'await', 'use', 'mod', 'const',
    'but', 'and', 'then', 'until', 'not',
  ]),
  typescript: new Set([
    'function', 'const', 'let', 'var', 'return', 'if', 'else', 'async', 'await',
    'export', 'import', 'from', 'new', 'class', 'interface', 'type', 'while',
    'for', 'of', 'in', 'but', 'and',
  ]),
  python: new Set([
    'def', 'return', 'if', 'else', 'elif', 'while', 'for', 'in', 'import', 'from',
    'class', 'async', 'await', 'with', 'as', 'and', 'or', 'not', 'but', 'pass',
  ]),
};

const TOKEN_REGEX =
  /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|::|->|=>|>=|<=|==|!=|\.\.|[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[(){}[\].,;:+\-*/<>!?=]|\s+)/g;

export function tokenizeLine(
  code: string,
  language: CodeLanguage,
  palette: ThemePalette,
  errorWords: string[] = [],
  highlightWord?: string
): StyledToken[] {
  const keywords = KEYWORDS_BY_LANG[language] ?? KEYWORDS_BY_LANG.rust;
  const rawTokens: string[] = [];
  let match: RegExpExecArray | null;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    rawTokens.push(match[0]);
  }

  let bracketDepth = 0;
  const result: StyledToken[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const text = rawTokens[i];
    const trimmed = text.trim();

    if (!trimmed) {
      result.push({ text, color: palette.identifier, isError: false, isHighlight: false });
      continue;
    }

    // Look at previous and next non-space token for smart semantic coloring
    let prevNonSpace = '';
    for (let p = i - 1; p >= 0; p--) {
      if (rawTokens[p].trim()) {
        prevNonSpace = rawTokens[p];
        break;
      }
    }
    let nextNonSpace = '';
    for (let n = i + 1; n < rawTokens.length; n++) {
      if (rawTokens[n].trim()) {
        nextNonSpace = rawTokens[n];
        break;
      }
    }

    const lower = text.toLowerCase();
    const isError = errorWords.some((w) => w && lower.includes(w.toLowerCase()));
    const isHighlight = Boolean(highlightWord && lower === highlightWord.toLowerCase());

    // Comments
    if (text.startsWith('//') || (language === 'python' && text.startsWith('#'))) {
      result.push({
        text,
        color: palette.comment,
        isError: false,
        isHighlight: false,
        isItalic: true,
      });
      continue;
    }

    // Strings
    if (
      (text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith("'") && text.endsWith("'"))
    ) {
      result.push({
        text,
        color: isError ? palette.error : palette.string,
        isError,
        isHighlight,
      });
      continue;
    }

    // Brackets with rainbow colorization matching VS Code reference
    if (text === '(' || text === '{' || text === '[') {
      const bColors = [palette.bracketA, palette.bracketB, palette.bracketC];
      const color = bColors[bracketDepth % bColors.length];
      bracketDepth++;
      result.push({ text, color, isError: false, isHighlight: false });
      continue;
    }
    if (text === ')' || text === '}' || text === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      const bColors = [palette.bracketA, palette.bracketB, palette.bracketC];
      const color = bColors[bracketDepth % bColors.length];
      result.push({ text, color, isError: false, isHighlight: false });
      continue;
    }

    // Operators & punctuation
    if (/^(::|->|=>|>=|<=|==|!=|\.\.|[.,;:+\-*/<>!?=])$/.test(text)) {
      const opColor =
        text === '.' || text === ',' || text === ';'
          ? palette.operator
          : text === '::' || text === '->'
            ? palette.keyword
            : palette.property;
      result.push({ text, color: opColor, isError: false, isHighlight: false });
      continue;
    }

    // Numbers
    if (/^\d/.test(text)) {
      result.push({ text, color: palette.property, isError, isHighlight });
      continue;
    }

    // Error-flagged identifiers get vibrant crimson red
    if (isError) {
      result.push({ text, color: palette.error, isError: true, isHighlight, isBold: true });
      continue;
    }

    // Keywords
    if (keywords.has(text)) {
      result.push({ text, color: palette.keyword, isError: false, isHighlight });
      continue;
    }

    // PascalCase types / structs / modules (e.g. Pain, Perfect, RoseRed, Magic, MerryChristmas)
    if (/^[A-Z][A-Za-z0-9_]*$/.test(text)) {
      result.push({ text, color: palette.type, isError: false, isHighlight });
      continue;
    }

    // Method or function call (followed by '(' or preceded by '::')
    if (nextNonSpace === '(') {
      const color =
        prevNonSpace === '.' && (text.includes('floor') || text.includes('remember') || text.includes('home') || text.includes('doors') || text.includes('own'))
          ? palette.property
          : palette.method;
      result.push({ text, color, isError: false, isHighlight });
      continue;
    }

    // Namespace prefix (followed by '::')
    if (nextNonSpace === '::') {
      result.push({ text, color: palette.keyword, isError: false, isHighlight });
      continue;
    }

    // Property / field accessed after '.'
    if (prevNonSpace === '.') {
      result.push({ text, color: palette.property, isError: false, isHighlight });
      continue;
    }

    // Parameter / argument inside parentheses (greenish-mint or orange depending on position)
    if (prevNonSpace === '(' || prevNonSpace === ',') {
      result.push({
        text,
        color: text.includes('_') ? palette.identifier : palette.type,
        isError: false,
        isHighlight,
      });
      continue;
    }

    // Default identifier (warm glowing amber-orange just like `pain`, `i`, `you`, `tonight`)
    result.push({ text, color: palette.identifier, isError: false, isHighlight });
  }

  return result;
}
