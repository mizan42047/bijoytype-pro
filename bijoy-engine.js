/**
 * BijoyType Pro — Authentic Bijoy Bayanno (বিজয় ৫২) Typing Engine
 * Supports:
 *  - Complete official Bijoy Bayanno normal & Shift mappings
 *  - Classic Visual Order (IT Institute / SutonnyMJ standard: ি/ে/ৈ before consonant)
 *  - Logical / Unicode Order (optional toggle)
 *  - Full 10-finger assignment + Opposite-Hand Shift rules
 *  - Grapheme cluster -> exact Bijoy keystroke sequence compiler
 *  - Live Bijoy IME engine for the Free Practice Sandbox
 */

(function (global) {
  'use strict';

const FINGERS = {
  lp: { id: 'lp', name: 'Left Pinky', bn: 'বাম কনিষ্ঠা', hand: 'L', colorVar: '--f-pinky' },
  lr: { id: 'lr', name: 'Left Ring', bn: 'বাম অনামিকা', hand: 'L', colorVar: '--f-ring' },
  lm: { id: 'lm', name: 'Left Middle', bn: 'বাম মধ্যমা', hand: 'L', colorVar: '--f-middle' },
  li: { id: 'li', name: 'Left Index', bn: 'বাম তর্জনী', hand: 'L', colorVar: '--f-lindex' },
  lt: { id: 'lt', name: 'Left Thumb', bn: 'বাম বৃদ্ধাঙ্গুলি', hand: 'L', colorVar: '--f-thumb' },
  rt: { id: 'rt', name: 'Right Thumb', bn: 'ডান বৃদ্ধাঙ্গুলি', hand: 'R', colorVar: '--f-thumb' },
  ri: { id: 'ri', name: 'Right Index', bn: 'ডান তর্জনী', hand: 'R', colorVar: '--f-rindex' },
  rm: { id: 'rm', name: 'Right Middle', bn: 'ডান মধ্যমা', hand: 'R', colorVar: '--f-middle' },
  rr: { id: 'rr', name: 'Right Ring', bn: 'ডান অনামিকা', hand: 'R', colorVar: '--f-ring' },
  rp: { id: 'rp', name: 'Right Pinky', bn: 'ডান কনিষ্ঠা', hand: 'R', colorVar: '--f-pinky' },
};

/**
 * Physical ANSI QWERTY rows with authentic Bijoy Bayanno legends.
 * code: KeyboardEvent.code
 * en: unshifted English key label
 * shiftEn: shifted English symbol (for non-letters)
 * normal: Bijoy output when unshifted
 * shift: Bijoy output when Shift is held
 * finger: key in FINGERS
 */
const KEYBOARD_ROWS = [
  [
    { code: 'Backquote', en: '`', shiftEn: '~', normal: '`', shift: '~', finger: 'lp', width: 1 },
    { code: 'Digit1', en: '1', shiftEn: '!', normal: '১', shift: '!', finger: 'lp', width: 1 },
    { code: 'Digit2', en: '2', shiftEn: '@', normal: '২', shift: '@', finger: 'lr', width: 1 },
    { code: 'Digit3', en: '3', shiftEn: '#', normal: '৩', shift: '#', finger: 'lm', width: 1 },
    { code: 'Digit4', en: '4', shiftEn: '$', normal: '৪', shift: '৳', finger: 'li', width: 1 },
    { code: 'Digit5', en: '5', shiftEn: '%', normal: '৫', shift: '%', finger: 'li', width: 1 },
    { code: 'Digit6', en: '6', shiftEn: '^', normal: '৬', shift: '^', finger: 'ri', width: 1 },
    { code: 'Digit7', en: '7', shiftEn: '&', normal: '৭', shift: 'ঁ', finger: 'ri', width: 1 },
    { code: 'Digit8', en: '8', shiftEn: '*', normal: '৮', shift: '*', finger: 'rm', width: 1 },
    { code: 'Digit9', en: '9', shiftEn: '(', normal: '৯', shift: '(', finger: 'rr', width: 1 },
    { code: 'Digit0', en: '0', shiftEn: ')', normal: '০', shift: ')', finger: 'rp', width: 1 },
    { code: 'Minus', en: '-', shiftEn: '_', normal: '-', shift: '_', finger: 'rp', width: 1 },
    { code: 'Equal', en: '=', shiftEn: '+', normal: '=', shift: '+', finger: 'rp', width: 1 },
    { code: 'Backspace', en: 'Bksp', shiftEn: '', normal: '⌫', shift: '', finger: 'rp', width: 1.8, isSpecial: true },
  ],
  [
    { code: 'Tab', en: 'Tab', shiftEn: '', normal: '', shift: '', finger: 'lp', width: 1.4, isSpecial: true },
    { code: 'KeyQ', en: 'q', shiftEn: 'Q', normal: 'ঙ', shift: 'ং', finger: 'lp', width: 1 },
    { code: 'KeyW', en: 'w', shiftEn: 'W', normal: 'য', shift: '\u09DF', finger: 'lr', width: 1 },
    { code: 'KeyE', en: 'e', shiftEn: 'E', normal: 'ড', shift: 'ঢ', finger: 'lm', width: 1 },
    { code: 'KeyR', en: 'r', shiftEn: 'R', normal: 'প', shift: 'ফ', finger: 'li', width: 1 },
    { code: 'KeyT', en: 't', shiftEn: 'T', normal: 'ট', shift: 'ঠ', finger: 'li', width: 1 },
    { code: 'KeyY', en: 'y', shiftEn: 'Y', normal: 'চ', shift: 'ছ', finger: 'ri', width: 1 },
    { code: 'KeyU', en: 'u', shiftEn: 'U', normal: 'জ', shift: 'ঝ', finger: 'ri', width: 1 },
    { code: 'KeyI', en: 'i', shiftEn: 'I', normal: 'হ', shift: 'ঞ', finger: 'rm', width: 1 },
    { code: 'KeyO', en: 'o', shiftEn: 'O', normal: 'গ', shift: 'ঘ', finger: 'rr', width: 1 },
    { code: 'KeyP', en: 'p', shiftEn: 'P', normal: '\u09DC', shift: '\u09DD', finger: 'rp', width: 1 },
    { code: 'BracketLeft', en: '[', shiftEn: '{', normal: '[', shift: '{', finger: 'rp', width: 1 },
    { code: 'BracketRight', en: ']', shiftEn: '}', normal: ']', shift: '}', finger: 'rp', width: 1 },
    { code: 'Backslash', en: '\\', shiftEn: '|', normal: 'ৎ', shift: 'ঃ', finger: 'rp', width: 1.4 },
  ],
  [
    { code: 'CapsLock', en: 'Caps', shiftEn: '', normal: '', shift: '', finger: 'lp', width: 1.7, isSpecial: true },
    { code: 'KeyA', en: 'a', shiftEn: 'A', normal: 'ৃ', shift: 'র্', finger: 'lp', width: 1, home: true },
    { code: 'KeyS', en: 's', shiftEn: 'S', normal: 'ু', shift: 'ূ', finger: 'lr', width: 1, home: true },
    { code: 'KeyD', en: 'd', shiftEn: 'D', normal: 'ি', shift: 'ী', finger: 'lm', width: 1, home: true },
    { code: 'KeyF', en: 'f', shiftEn: 'F', normal: 'া', shift: 'অ', finger: 'li', width: 1, home: true, bump: true },
    { code: 'KeyG', en: 'g', shiftEn: 'G', normal: '্', shift: '।', finger: 'li', width: 1, home: true },
    { code: 'KeyH', en: 'h', shiftEn: 'H', normal: 'ব', shift: 'ভ', finger: 'ri', width: 1, home: true },
    { code: 'KeyJ', en: 'j', shiftEn: 'J', normal: 'ক', shift: 'খ', finger: 'ri', width: 1, home: true, bump: true },
    { code: 'KeyK', en: 'k', shiftEn: 'K', normal: 'ত', shift: 'থ', finger: 'rm', width: 1, home: true },
    { code: 'KeyL', en: 'l', shiftEn: 'L', normal: 'দ', shift: 'ধ', finger: 'rr', width: 1, home: true },
    { code: 'Semicolon', en: ';', shiftEn: ':', normal: ';', shift: ':', finger: 'rp', width: 1, home: true },
    { code: 'Quote', en: "'", shiftEn: '"', normal: "'", shift: '"', finger: 'rp', width: 1 },
    { code: 'Enter', en: 'Enter', shiftEn: '', normal: '↵', shift: '', finger: 'rp', width: 2.1, isSpecial: true },
  ],
  [
    { code: 'ShiftLeft', en: 'Shift', shiftEn: '', normal: 'L Shift', shift: '', finger: 'lp', width: 2.2, isModifier: true },
    { code: 'KeyZ', en: 'z', shiftEn: 'Z', normal: '্র', shift: '্য', finger: 'lp', width: 1 },
    { code: 'KeyX', en: 'x', shiftEn: 'X', normal: 'ও', shift: 'ৗ', finger: 'lr', width: 1 },
    { code: 'KeyC', en: 'c', shiftEn: 'C', normal: 'ে', shift: 'ৈ', finger: 'lm', width: 1 },
    { code: 'KeyV', en: 'v', shiftEn: 'V', normal: 'র', shift: 'ল', finger: 'li', width: 1 },
    { code: 'KeyB', en: 'b', shiftEn: 'B', normal: 'ন', shift: 'ণ', finger: 'li', width: 1 },
    { code: 'KeyN', en: 'n', shiftEn: 'N', normal: 'স', shift: 'ষ', finger: 'ri', width: 1 },
    { code: 'KeyM', en: 'm', shiftEn: 'M', normal: 'ম', shift: 'শ', finger: 'ri', width: 1 },
    { code: 'Comma', en: ',', shiftEn: '<', normal: ',', shift: '<', finger: 'rm', width: 1 },
    { code: 'Period', en: '.', shiftEn: '>', normal: '.', shift: '>', finger: 'rr', width: 1 },
    { code: 'Slash', en: '/', shiftEn: '?', normal: '/', shift: '?', finger: 'rp', width: 1 },
    { code: 'ShiftRight', en: 'Shift', shiftEn: '', normal: 'R Shift', shift: '', finger: 'rp', width: 2.6, isModifier: true },
  ],
  [
    { code: 'Space', en: 'Space', shiftEn: '', normal: 'স্পেস (Space)', shift: '', finger: 'rt', width: 7.5, isSpace: true },
  ],
];

// Fast lookup maps built from KEYBOARD_ROWS
const KEY_BY_CODE = new Map();
const STEP_INFO_BY_CHAR = new Map(); // English char (e.g. 'j', 'J', '&', '\\', ' ') -> step metadata

for (const row of KEYBOARD_ROWS) {
  for (const k of row) {
    KEY_BY_CODE.set(k.code, k);
    if (k.isSpecial || k.isModifier) continue;
    if (k.isSpace) {
      STEP_INFO_BY_CHAR.set(' ', {
        keyChar: ' ',
        code: 'Space',
        shift: false,
        shiftCode: null,
        shiftFinger: null,
        enLabel: 'Space',
        bnLabel: '␣',
        finger: 'rt',
      });
      continue;
    }
    const fingerObj = FINGERS[k.finger];
    const oppositeShiftCode = fingerObj.hand === 'L' ? 'ShiftRight' : 'ShiftLeft';
    const oppositeShiftFinger = fingerObj.hand === 'L' ? 'rp' : 'lp';

    STEP_INFO_BY_CHAR.set(k.en, {
      keyChar: k.en,
      code: k.code,
      shift: false,
      shiftCode: null,
      shiftFinger: null,
      enLabel: k.en.toUpperCase(),
      bnLabel: k.normal,
      finger: k.finger,
    });
    if (k.shiftEn) {
      STEP_INFO_BY_CHAR.set(k.shiftEn, {
        keyChar: k.shiftEn,
        code: k.code,
        shift: true,
        shiftCode: oppositeShiftCode,
        shiftFinger: oppositeShiftFinger,
        enLabel: `Shift+${k.en.toUpperCase()}`,
        bnLabel: k.shift,
        finger: k.finger,
      });
    }
  }
}

/**
 * Normalize decomposed Bengali Nukta letters (ড+় -> ড়, ঢ+় -> ঢ়, য+় -> য়)
 * so both precomposed and NFD/NFC forms map reliably.
 */
function normalizeBangla(str) {
  return str
    .replace(/\u09A1\u09BC/g, '\u09DC') // ড + ় -> ড়
    .replace(/\u09A2\u09BC/g, '\u09DD') // ঢ + ় -> ঢ়
    .replace(/\u09AF\u09BC/g, '\u09DF'); // য + ় -> য়
}

// Single-character consonant / symbol -> Bijoy English keystroke
// Uses explicit Unicode escapes for ড় (\u09DC), ঢ় (\u09DD), য় (\u09DF) to match normalizeBangla()
const CONSONANT_TO_KEY = {
  'ঙ': 'q', 'ং': 'Q',
  'য': 'w', '\u09DF': 'W',
  'ড': 'e', 'ঢ': 'E',
  'প': 'r', 'ফ': 'R',
  'ট': 't', 'ঠ': 'T',
  'চ': 'y', 'ছ': 'Y',
  'জ': 'u', 'ঝ': 'U',
  'হ': 'i', 'ঞ': 'I',
  'গ': 'o', 'ঘ': 'O',
  '\u09DC': 'p', '\u09DD': 'P',
  'ৎ': '\\', 'ঃ': '|',
  'ব': 'h', 'ভ': 'H',
  'ক': 'j', 'খ': 'J',
  'ত': 'k', 'থ': 'K',
  'দ': 'l', 'ধ': 'L',
  'র': 'v', 'ল': 'V',
  'ন': 'b', 'ণ': 'B',
  'স': 'n', 'ষ': 'N',
  'ম': 'm', 'শ': 'M',
};

const INDEPENDENT_VOWEL_TO_KEYS = {
  'অ': ['F'],
  'আ': ['g', 'f'],
  'ই': ['g', 'd'],
  'ঈ': ['g', 'D'],
  'উ': ['g', 's'],
  'ঊ': ['g', 'S'],
  'ঋ': ['g', 'a'],
  'এ': ['g', 'c'],
  'ঐ': ['g', 'C'],
  'ও': ['x'],
  'ঔ': ['g', 'X'],
};

const STANDALONE_SIGN_TO_KEYS = {
  'া': ['f'],
  'ি': ['d'],
  'ী': ['D'],
  'ু': ['s'],
  'ূ': ['S'],
  'ৃ': ['a'],
  'ে': ['c'],
  'ৈ': ['C'],
  'ো': ['c', 'f'],
  'ৌ': ['c', 'X'],
  'ৗ': ['X'],
  '্': ['g'],
  '।': ['G'],
  'ঁ': ['&'],
  '৳': ['$'],
  '০': ['0'], '১': ['1'], '২': ['2'], '৩': ['3'], '৪': ['4'],
  '৫': ['5'], '৬': ['6'], '৭': ['7'], '৮': ['8'], '৯': ['9'],
  ' ': [' '],
  ',': [','], '.': ['.'], '/': ['/'], '?': ['?'],
  ';': [';'], ':': [':'], '-': ['-'], '!': ['!'],
  '(': ['('], ')': [')'], "'": ["'"], '"': ['"'],
};

const KAR_SET = new Set(['া', 'ি', 'ী', 'ু', 'ূ', 'ৃ', 'ে', 'ৈ', 'ো', 'ৌ']);
const HASANTA = '্';
const ZWNJ_ZWJ = new Set(['\u200C', '\u200D']);

function isConsonant(ch) {
  return Object.prototype.hasOwnProperty.call(CONSONANT_TO_KEY, ch) && ch !== 'ং' && ch !== 'ঃ' && ch !== 'ৎ';
}

/**
 * Splits a normalized Bangla string into visual typing units (grapheme tokens),
 * then compiles each token into its exact Bijoy keystroke sequence!
 *
 * Each returned token:
 * {
 *   display: "কি",
 *   keys: ["d", "j"],       // exact English key chars expected in sequence
 *   steps: [StepInfo, ...], // full key + finger + Shift metadata per step
 *   note: "ই-কার আগে"       // optional quick micro-hint
 * }
 */
function compileTextToTokens(rawText, mode = 'classic') {
  const text = normalizeBangla(rawText);
  const chars = Array.from(text);
  const tokens = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    // Special standalone drill helpers: "্র", "্য", "র্" when written explicitly with hasanta
    // e.g., standalone "র্" (র + ্ not followed by consonant) or "্র" (্ + র) or "্য" (্ + য)
    if (ch === HASANTA && (chars[i + 1] === 'র' || chars[i + 1] === 'য')) {
      const next = chars[i + 1];
      const display = ch + next;
      const key = next === 'র' ? 'z' : 'Z';
      tokens.push(makeToken(display, [key]));
      i += 2;
      continue;
    }

    if (ch === 'র' && chars[i + 1] === HASANTA && (!chars[i + 2] || !isConsonant(chars[i + 2]))) {
      tokens.push(makeToken('র্', ['A']));
      i += 2;
      continue;
    }

    // Independent Vowels (স্বরবর্ণ) optionally followed by Chandrabindu
    if (Object.prototype.hasOwnProperty.call(INDEPENDENT_VOWEL_TO_KEYS, ch)) {
      let display = ch;
      const keys = [...INDEPENDENT_VOWEL_TO_KEYS[ch]];
      i += 1;
      if (chars[i] === 'ঁ') {
        display += 'ঁ';
        keys.push('&');
        i += 1;
      }
      tokens.push(makeToken(display, keys));
      continue;
    }

    // Consonant cluster (optional Reph + Base + Conjuncts/Folas + Kar + Chandrabindu)
    if (isConsonant(ch)) {
      const start = i;
      let hasReph = false;

      // Detect Reph: র + ্ + <consonant> (excluding র + ্ + য when preceded by ZWJ, though standard র্য uses Reph)
      if (ch === 'র' && chars[i + 1] === HASANTA && chars[i + 2] && isConsonant(chars[i + 2])) {
        hasReph = true;
        i += 2; // move to the base consonant sitting under Reph
      }

      // Parse base consonant + chained conjuncts/folas
      const bodyKeys = [];
      bodyKeys.push(CONSONANT_TO_KEY[chars[i]]);
      i += 1;

      while (i < chars.length) {
        if (chars[i] === HASANTA && chars[i + 1] && isConsonant(chars[i + 1])) {
          const nextC = chars[i + 1];
          // Check if trailing Rofola (্র) or Jofola (্য)
          const afterNextIsConjunct = chars[i + 2] === HASANTA && chars[i + 3] && isConsonant(chars[i + 3]);
          if (nextC === 'র' && !afterNextIsConjunct) {
            bodyKeys.push('z'); // র-ফলা
          } else if (nextC === 'য' && !afterNextIsConjunct) {
            bodyKeys.push('Z'); // য-ফলা
          } else {
            bodyKeys.push('g', CONSONANT_TO_KEY[nextC]);
          }
          i += 2;
        } else if (ZWNJ_ZWJ.has(chars[i])) {
          i += 1;
        } else {
          break;
        }
      }

      // Check trailing Hasanta (explicit halant at end of consonant, e.g. ক্)
      if (chars[i] === HASANTA && (!chars[i + 1] || !isConsonant(chars[i + 1]))) {
        bodyKeys.push('g');
        i += 1;
      }

      // Optional Kar (vowel sign)
      let kar = null;
      if (i < chars.length && KAR_SET.has(chars[i])) {
        kar = chars[i];
        i += 1;
      }

      // Optional trailing combining/modifier signs (ঁ, ং, ঃ) so tokens never render stray dotted circles
      const trailingKeys = [];
      while (i < chars.length && (chars[i] === 'ঁ' || chars[i] === 'ং' || chars[i] === 'ঃ')) {
        if (chars[i] === 'ঁ') trailingKeys.push('&');
        else if (chars[i] === 'ং') trailingKeys.push('Q');
        else if (chars[i] === 'ঃ') trailingKeys.push('|');
        i += 1;
      }

      const display = chars.slice(start, i).join('');
      const finalKeys = [];

      // Assemble Bijoy key sequence respecting Classic Visual Order vs Logical Order
      if (mode === 'classic') {
        // Pre-base kar comes BEFORE the consonant/conjunct body in Bijoy Classic!
        if (kar === 'ি') finalKeys.push('d');
        else if (kar === 'ে') finalKeys.push('c');
        else if (kar === 'ৈ') finalKeys.push('C');
        else if (kar === 'ো') finalKeys.push('c');
        else if (kar === 'ৌ') finalKeys.push('c');

        finalKeys.push(...bodyKeys);

        // Reph (Shift+A) is typed after the consonant body in Bijoy
        if (hasReph) finalKeys.push('A');

        // Post-base kar comes AFTER body (+ reph)
        if (kar === 'া') finalKeys.push('f');
        else if (kar === 'ী') finalKeys.push('D');
        else if (kar === 'ু') finalKeys.push('s');
        else if (kar === 'ূ') finalKeys.push('S');
        else if (kar === 'ৃ') finalKeys.push('a');
        else if (kar === 'ো') finalKeys.push('f');
        else if (kar === 'ৌ') finalKeys.push('X');

        finalKeys.push(...trailingKeys);
      } else {
        // Logical / Unicode Order: body first, then reph, then kar
        finalKeys.push(...bodyKeys);
        if (hasReph) finalKeys.push('A');
        if (kar === 'া') finalKeys.push('f');
        else if (kar === 'ি') finalKeys.push('d');
        else if (kar === 'ী') finalKeys.push('D');
        else if (kar === 'ু') finalKeys.push('s');
        else if (kar === 'ূ') finalKeys.push('S');
        else if (kar === 'ৃ') finalKeys.push('a');
        else if (kar === 'ে') finalKeys.push('c');
        else if (kar === 'ৈ') finalKeys.push('C');
        else if (kar === 'ো') finalKeys.push('c', 'f');
        else if (kar === 'ৌ') finalKeys.push('c', 'X');
        finalKeys.push(...trailingKeys);
      }

      tokens.push(makeToken(display, finalKeys));
      continue;
    }

    // Remaining single-char symbols / kars / digits / punctuation / ং / ঃ / ৎ
    if (Object.prototype.hasOwnProperty.call(CONSONANT_TO_KEY, ch)) {
      tokens.push(makeToken(ch, [CONSONANT_TO_KEY[ch]]));
      i += 1;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(STANDALONE_SIGN_TO_KEYS, ch)) {
      tokens.push(makeToken(ch, STANDALONE_SIGN_TO_KEYS[ch]));
      i += 1;
      continue;
    }

    // Fallback for any punctuation/space
    if (STEP_INFO_BY_CHAR.has(ch)) {
      tokens.push(makeToken(ch, [ch]));
    }
    i += 1;
  }

  return tokens;
}

function makeToken(display, keys) {
  const steps = keys.map((k) => STEP_INFO_BY_CHAR.get(k)).filter(Boolean);
  return { display, keys, steps };
}

/**
 * Convert a physical KeyboardEvent into the canonical English keyChar
 * (independent of OS Bangla IME, using e.code so students can practice
 * even if they don't have Bijoy installed!).
 */
function eventToEnglishChar(e) {
  const keyDef = KEY_BY_CODE.get(e.code);
  if (!keyDef || keyDef.isSpecial || keyDef.isModifier) return null;
  if (keyDef.isSpace) return ' ';
  return e.shiftKey ? (keyDef.shiftEn || keyDef.en) : keyDef.en;
}

/**
 * Live Bijoy Bayanno IME for Free Practice Sandbox!
 * Translates English keystrokes in real time into authentic Unicode Bangla
 * following Bijoy Classic Visual Order (including g+kar vowels, pre-base ি/ে/ৈ,
 * o-kar c+C+f, ou-kar c+C+X, Reph Shift+A, Rofola z, Jofola Z, Juktakkhor g).
 */
class BijoySandboxIME {
  constructor() {
    this.reset();
  }

  reset() {
    this.output = '';
    this.pendingPreKar = null; // 'ি' | 'ে' | 'ৈ'
    this.liftedPreKar = null;  // pre-kar temporarily lifted on 'g' in case next key is a consonant conjunct
    this.pendingLink = false;  // true right after pressing 'g'
    this.pendingConjunct = false; // waiting for consonant after consonant + g
    this.lastWasConsonantCluster = false;
    this.history = []; // last 10 keystrokes for visual display
  }

  getDisplayText() {
    let preview = this.output;
    if (this.pendingPreKar) preview += this.pendingPreKar;
    if (this.pendingLink && !this.pendingConjunct) preview += '্';
    return preview;
  }

  backspace() {
    if (this.pendingLink) {
      this.pendingLink = false;
      if (this.pendingConjunct) {
        this.pendingConjunct = false;
        this.output = this.output.slice(0, -1); // remove ্
        if (this.liftedPreKar) {
          this.output += this.liftedPreKar;
          this.pendingPreKar = null;
          this.liftedPreKar = null;
        }
      }
      return this.getDisplayText();
    }
    if (this.pendingPreKar) {
      this.pendingPreKar = null;
      return this.getDisplayText();
    }
    const arr = Array.from(this.output);
    arr.pop();
    this.output = arr.join('');
    this.lastWasConsonantCluster = false;
    return this.getDisplayText();
  }

  feed(enChar) {
    const step = STEP_INFO_BY_CHAR.get(enChar);
    if (!step) return this.getDisplayText();

    this.history.push({ en: step.enLabel, bn: step.bnLabel });
    if (this.history.length > 10) this.history.shift();

    // 1. Handle Link Key 'g' (Sworoborno maker OR Juktakkhor hasanta)
    if (enChar === 'g') {
      if (this.pendingLink) {
        // Pressing g twice outputs explicit ্
        if (!this.pendingConjunct) this.output += '্';
        this.pendingLink = false;
        this.pendingConjunct = false;
        this.liftedPreKar = null;
      } else if (this.lastWasConsonantCluster) {
        // If a pre-base kar (ি ে ৈ) was just attached to the preceding consonant,
        // temporarily lift it so conjuncts like ক্তি (d+j+g+k) work, while allowing rollback for vowels like ম্পিউ (g+s).
        const lastCh = this.output.slice(-1);
        if (lastCh === 'ি' || lastCh === 'ে' || lastCh === 'ৈ') {
          this.pendingPreKar = lastCh;
          this.liftedPreKar = lastCh;
          this.output = this.output.slice(0, -1);
        } else {
          this.liftedPreKar = null;
        }
        this.pendingLink = true;
        this.pendingConjunct = true;
        this.output += '্';
      } else {
        this.pendingLink = true;
        this.pendingConjunct = false;
        this.liftedPreKar = null;
      }
      return this.getDisplayText();
    }

    // 2. If 'g' was just pressed -> check Sworoborno combinations (g + f/d/D/s/S/a/c/C/X)
    if (this.pendingLink) {
      const gVowelMap = {
        f: 'আ', d: 'ই', D: 'ঈ', s: 'উ', S: 'ঊ',
        a: 'ঋ', c: 'এ', C: 'ঐ', X: 'ঔ',
      };
      if (gVowelMap[enChar]) {
        if (this.pendingConjunct) {
          // Cancel provisional conjunct hasanta and restore any lifted pre-kar to previous consonant
          this.output = this.output.slice(0, -1);
          if (this.liftedPreKar) {
            this.output += this.liftedPreKar;
            this.pendingPreKar = null;
            this.liftedPreKar = null;
          }
          this.pendingConjunct = false;
        }
        this.output += gVowelMap[enChar];
        this.pendingLink = false;
        this.lastWasConsonantCluster = false;
        return this.getDisplayText();
      }
      if (!this.pendingConjunct) {
        // Not a vowel -> flush ্ and continue processing current key
        this.output += '্';
        this.pendingLink = false;
      }
    }

    // 3. Pre-base Kars (ি = d, ে = c, ৈ = C) in Classic Visual Order
    if ((enChar === 'd' || enChar === 'c' || enChar === 'C') && !this.pendingConjunct) {
      if (this.pendingPreKar) {
        this.output += this.pendingPreKar;
      }
      this.pendingPreKar = enChar === 'd' ? 'ি' : enChar === 'c' ? 'ে' : 'ৈ';
      this.lastWasConsonantCluster = false;
      return this.getDisplayText();
    }

    // 4. Special modifiers: Rofola (z), Jofola (Z), Reph (A)
    if (enChar === 'z') {
      if (this.pendingPreKar && this.output.length > 0) {
        this.output += '্র';
      } else {
        // Insert ্র before trailing pre-kar if present at end of output
        this.insertBeforeTrailingKar('্র');
      }
      this.lastWasConsonantCluster = true;
      return this.getDisplayText();
    }
    if (enChar === 'Z') {
      this.insertBeforeTrailingKar('্য');
      this.lastWasConsonantCluster = true;
      return this.getDisplayText();
    }
    if (enChar === 'A') {
      // Insert Reph (র্) BEFORE the last consonant cluster in output!
      this.insertRephBeforeLastConsonant();
      return this.getDisplayText();
    }

    // 5. Post-base a-kar (f) or ou-sign (X) combining with preceding ে -> ো / ৌ!
    if (enChar === 'f' && this.output.endsWith('ে')) {
      this.output = this.output.slice(0, -1) + 'ো';
      this.lastWasConsonantCluster = false;
      return this.getDisplayText();
    }
    if (enChar === 'X' && this.output.endsWith('ে')) {
      this.output = this.output.slice(0, -1) + 'ৌ';
      this.lastWasConsonantCluster = false;
      return this.getDisplayText();
    }

    // 6. Regular consonant
    const bnChar = step.bnLabel === '␣' ? ' ' : step.bnLabel;
    if (isConsonant(bnChar)) {
      if (this.pendingConjunct) {
        // Attach to conjunct: move any pre-kar that was already placed after previous consonant
        this.pendingConjunct = false;
        this.pendingLink = false;
        this.output += bnChar;
        if (this.pendingPreKar) {
          this.output += this.pendingPreKar;
          this.pendingPreKar = null;
        }
      } else {
        this.output += bnChar;
        if (this.pendingPreKar) {
          this.output += this.pendingPreKar;
          this.pendingPreKar = null;
        }
      }
      this.lastWasConsonantCluster = true;
      return this.getDisplayText();
    }

    // 7. Everything else (spaces, digits, punctuation, post-base kars া ী ু ূ ৃ, অ, ও, ৎ, ঃ, ঁ, ।)
    if (this.pendingConjunct) {
      this.pendingConjunct = false;
      this.pendingLink = false;
    }
    if (this.pendingPreKar) {
      this.output += this.pendingPreKar;
      this.pendingPreKar = null;
    }
    this.output += bnChar;
    this.lastWasConsonantCluster = false;
    return this.getDisplayText();
  }

  insertBeforeTrailingKar(fola) {
    const last = this.output.slice(-1);
    if (KAR_SET.has(last)) {
      this.output = this.output.slice(0, -1) + fola + last;
    } else {
      this.output += fola;
    }
  }

  insertRephBeforeLastConsonant() {
    const arr = Array.from(this.output);
    if (arr.length === 0) {
      this.output += 'র্';
      return;
    }
    let idx = arr.length - 1;
    // Skip trailing kar / chandrabindu
    while (idx >= 0 && (KAR_SET.has(arr[idx]) || arr[idx] === 'ঁ')) idx--;
    // Walk back through conjunct chain
    while (idx >= 2 && arr[idx - 1] === HASANTA) idx -= 2;
    if (idx >= 0) {
      arr.splice(idx, 0, 'র', HASANTA);
      this.output = arr.join('');
    } else {
      this.output += 'র্';
    }
  }
}

  const api = {
    FINGERS,
    KEYBOARD_ROWS,
    KEY_BY_CODE,
    STEP_INFO_BY_CHAR,
    normalizeBangla,
    compileTextToTokens,
    eventToEnglishChar,
    BijoySandboxIME,
  };
  global.BijoyEngine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
