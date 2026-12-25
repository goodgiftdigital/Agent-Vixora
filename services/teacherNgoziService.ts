export const NGOZI_BRAND_NAME = "Teacher Ngozi's Little Learners";
export const NGOZI_BRAND_TAGLINE = 'READ • SPEAK • LEARN • GROW!';

export type NgoziLineType =
  | 'intro'
  | 'letter_sound'
  | 'word_blend'
  | 'question'
  | 'practice'
  | 'outro';

export type NgoziSfxType = 'none' | 'pop' | 'sparkle' | 'whoosh' | 'ding';
export type NgoziCameraMove = 'zoom-in' | 'pan-left' | 'pan-right' | 'bounce' | 'steady';

export type NgoziAnimationTheme =
  | 'phonics_classroom'
  | 'counting_garden'
  | 'space_galaxy'
  | 'animal_safari'
  | 'rainbow_colors'
  | 'shapes_world'
  | 'ocean_adventure';

export type NgoziMotionPreset =
  | '3d_flip_pop'
  | 'orbit_float'
  | 'elastic_drop'
  | 'rainbow_arc'
  | 'confetti_burst'
  | 'spotlight_zoom'
  | 'wave_sway';

export const NGOZI_ANIMATION_THEMES: Array<{
  id: NgoziAnimationTheme;
  label: string;
  description: string;
  accentHex: string;
}> = [
  {
    id: 'phonics_classroom',
    label: '3D Phonics Classroom',
    description: 'Sunny storybook hills, floating 3D alphabet blocks & gold sparkles',
    accentHex: '#F59E0B'
  },
  {
    id: 'counting_garden',
    label: '3D Counting Garden',
    description: 'Bouncing 3D number balloons, garden blossoms & counting bubbles',
    accentHex: '#10B981'
  },
  {
    id: 'space_galaxy',
    label: '3D Space & Planets',
    description: 'Orbiting 3D ringed planets, twinkling cosmos & flying rocket trails',
    accentHex: '#6366F1'
  },
  {
    id: 'animal_safari',
    label: '3D Sunny Safari',
    description: 'Warm savanna sky, playful animal friends & rhythmic bounce motion',
    accentHex: '#EA580C'
  },
  {
    id: 'rainbow_colors',
    label: '3D Rainbow Studio',
    description: 'Sweeping glowing 3D rainbow arch & floating glossy color orbs',
    accentHex: '#EC4899'
  },
  {
    id: 'shapes_world',
    label: '3D Shapes Playroom',
    description: 'Rotating 3D cubes, spheres, pyramids & bright geometric stars',
    accentHex: '#8B5CF6'
  },
  {
    id: 'ocean_adventure',
    label: '3D Ocean Adventure',
    description: 'Turquoise waves, rising 3D bubbles & swimming ocean friends',
    accentHex: '#0EA5E9'
  }
];

export const NGOZI_MOTION_PRESETS: Array<{ id: NgoziMotionPreset; label: string }> = [
  { id: '3d_flip_pop', label: '3D Flip & Pop' },
  { id: 'orbit_float', label: '3D Orbit Float' },
  { id: 'elastic_drop', label: '3D Elastic Drop' },
  { id: 'rainbow_arc', label: 'Rainbow Arc Sweep' },
  { id: 'confetti_burst', label: '3D Confetti Burst' },
  { id: 'spotlight_zoom', label: 'Spotlight Zoom' },
  { id: 'wave_sway', label: 'Ocean Wave Sway' }
];

export type NgoziTargetMinutes = 1 | 2 | 3;

export interface NgoziDurationSpec {
  targetMinutes: NgoziTargetMinutes;
  targetSec: number;
  label: string;
  sceneMin: number;
  sceneMax: number;
  wordMin: number;
  wordMax: number;
  questionCount: number;
}

export const NGOZI_DURATION_SPECS: Record<NgoziTargetMinutes, NgoziDurationSpec> = {
  1: {
    targetMinutes: 1,
    targetSec: 60,
    label: '1 Min (60s)',
    sceneMin: 8,
    sceneMax: 10,
    wordMin: 105,
    wordMax: 122,
    questionCount: 2
  },
  2: {
    targetMinutes: 2,
    targetSec: 120,
    label: '2 Min (120s)',
    sceneMin: 13,
    sceneMax: 15,
    wordMin: 215,
    wordMax: 245,
    questionCount: 3
  },
  3: {
    targetMinutes: 3,
    targetSec: 180,
    label: '3 Min (180s)',
    sceneMin: 17,
    sceneMax: 21,
    wordMin: 325,
    wordMax: 365,
    questionCount: 4
  }
};

export interface NgoziSectionSpec {
  sectionNumber: number;
  sectionTitle: string;
}

export const NGOZI_DEFAULT_SECTIONS: NgoziSectionSpec[] = [
  { sectionNumber: 1, sectionTitle: 'Intro & Hook' },
  { sectionNumber: 2, sectionTitle: 'Core Concept' },
  { sectionNumber: 3, sectionTitle: 'Real-World Examples & Guided Practice' },
  { sectionNumber: 4, sectionTitle: 'Kid Question & Recap' }
];

export interface NgoziLessonLine {
  id: string;
  sceneIndex: number;
  sectionNumber?: number;
  sectionTitle?: string;
  type: NgoziLineType;
  narrationText: string;
  ttsInputText: string;
  targetLetter?: string;
  phonicsSound?: string;
  exampleWord?: string;
  displayBadge?: string;
  highlightFirstLetter?: boolean;
  sfx: NgoziSfxType;
  pauseAfterSec: number;
  revealTextAfterPause?: string;
  cameraMove: NgoziCameraMove;
  animationTheme?: NgoziAnimationTheme;
  motionPreset?: NgoziMotionPreset;
  visualProp?: string;
  realDurationSec: number | null;
  audioBase64?: string;
  audioMimeType?: string;
  audioSource?: 'gemini-tts' | 'uploaded' | 'none';
  ttsVoiceUsed?: string;
  ttsError?: string;
}

export interface NgoziTimelineSegment {
  lineId: string;
  index: number;
  line: NgoziLessonLine;
  startSec: number;
  audioDurationSec: number;
  audioEndSec: number;
  pauseSec: number;
  pauseEndSec: number;
  revealSec: number;
  endSec: number;
  isRealAudio: boolean;
}

export interface NgoziComputedTimeline {
  segments: NgoziTimelineSegment[];
  totalDurationSec: number;
  measuredCount: number;
  totalLines: number;
  isAllAudioMeasured: boolean;
}

export interface NgoziAccuracyIssue {
  id: string;
  severity: 'error' | 'warning';
  lineId?: string;
  message: string;
  autoFixLabel?: string;
  autoFixPatch?: Partial<NgoziLessonLine>;
}

export interface NgoziTeacherVoiceOption {
  id: string;
  label: string;
  voiceName: string;
  description: string;
  speechStyle: string;
}

export const NGOZI_TEACHER_VOICES: NgoziTeacherVoiceOption[] = [
  {
    id: 'ngozi_kore',
    label: 'Teacher Ngozi (Kore · Warm Nigerian Female)',
    voiceName: 'Kore',
    description: 'Warm, expressive Nigerian female children’s teacher voice.',
    speechStyle:
      'Warm, joyful female preschool teacher speaking slowly, clearly, and playfully to children ages 4 to 7. Pronounce phonics sounds softly and crisply with zero extra "uh" vowel.'
  },
  {
    id: 'aoede_warm',
    label: 'Ms. Aoede (Warm Bright Female)',
    voiceName: 'Aoede',
    description: 'Bright, encouraging female storyteller & phonics teacher.',
    speechStyle:
      'Warm, lively female children’s phonics teacher speaking clearly to ages 4 to 7 with pure crisp consonant sounds.'
  },
  {
    id: 'zephyr_gentle',
    label: 'Ms. Zephyr (Gentle Studio Female)',
    voiceName: 'Zephyr',
    description: 'Calm, articulate female early-childhood narrator.',
    speechStyle:
      'Gentle, cheerful early-childhood female teacher articulating pure phonics sounds cleanly for ages 4 to 7.'
  }
];

export const PURE_PHONICS_GUIDE: Record<string, { sound: string; ttsTip: string; example: string }> = {
  A: { sound: '/a/', ttsTip: 'ah (short a as in apple)', example: 'Apple' },
  B: { sound: '/b/', ttsTip: 'b (crisp lip burst, never "buh")', example: 'Ball' },
  C: { sound: '/k/', ttsTip: 'k (crisp puff, never "cuh")', example: 'Cat' },
  D: { sound: '/d/', ttsTip: 'd (light tongue tap, never "duh")', example: 'Dog' },
  E: { sound: '/e/', ttsTip: 'eh (short e as in egg)', example: 'Egg' },
  F: { sound: '/f/', ttsTip: 'fff (soft air stream, never "fuh")', example: 'Fish' },
  G: { sound: '/g/', ttsTip: 'g (short throat tap, never "guh")', example: 'Goat' },
  H: { sound: '/h/', ttsTip: 'hhh (soft breathy puff, never "huh")', example: 'Hat' },
  I: { sound: '/i/', ttsTip: 'ih (short i as in igloo)', example: 'Igloo' },
  J: { sound: '/j/', ttsTip: 'j (crisp jump sound, never "juh")', example: 'Jug' },
  K: { sound: '/k/', ttsTip: 'k (crisp puff, never "kuh")', example: 'Kite' },
  L: { sound: '/l/', ttsTip: 'lll (smooth tongue hum, never "luh")', example: 'Lion' },
  M: { sound: '/m/', ttsTip: 'mmm (closed lips hum, never "muh")', example: 'Moon' },
  N: { sound: '/n/', ttsTip: 'nnn (nasal hum, never "nuh")', example: 'Nest' },
  O: { sound: '/o/', ttsTip: 'aw (short o as in orange)', example: 'Orange' },
  P: { sound: '/p/', ttsTip: 'p (soft lip puff, never "puh")', example: 'Pig' },
  Q: { sound: '/kw/', ttsTip: 'kw (quick blend, never "kwuh")', example: 'Queen' },
  R: { sound: '/r/', ttsTip: 'rrr (smooth sound, never "ruh")', example: 'Rain' },
  S: { sound: '/s/', ttsTip: 'sss (snake hiss, never "suh")', example: 'Sun' },
  T: { sound: '/t/', ttsTip: 't (crisp tap, never "tuh")', example: 'Tree' },
  U: { sound: '/u/', ttsTip: 'uh (short u as in umbrella)', example: 'Umbrella' },
  V: { sound: '/v/', ttsTip: 'vvv (lip buzz, never "vuh")', example: 'Van' },
  W: { sound: '/w/', ttsTip: 'w (rounded glide, never "wuh")', example: 'Whale' },
  X: { sound: '/ks/', ttsTip: 'ks (crisp ending as in box)', example: 'Box' },
  Y: { sound: '/y/', ttsTip: 'y (quick glide, never "yuh")', example: 'Yak' },
  Z: { sound: '/z/', ttsTip: 'zzz (bee buzz, never "zuh")', example: 'Zebra' }
};

export interface NgoziStarterLesson {
  id: string;
  title: string;
  subtitle: string;
  rawScript: string;
  lines: Omit<NgoziLessonLine, 'realDurationSec' | 'audioBase64' | 'audioSource'>[];
}

export const STARTER_LESSONS: NgoziStarterLesson[] = [
  {
    id: 'letter_h_hat',
    title: 'Letter H & /h/ Phonics Adventure',
    subtitle: 'Intro, Letter H, Hat & House words, plus a 3-second answer question',
    rawScript: `Hello little learners! Welcome to Teacher Ngozi's Little Learners! Read, speak, learn, grow!
Today we are learning the letter H. Look at big H and little h.
Letter H makes a soft breathy sound: hhh, hhh!
H is for Hat! Say hhh... Hat!
Your turn! What sound does Hat start with?
Well done! Hat starts with /h/!
Now let us say H is for House! Read, speak, learn, grow with Teacher Ngozi!`,
    lines: [
      {
        id: 'line_intro_1',
        sceneIndex: 1,
        sectionNumber: 1,
        sectionTitle: 'Intro & Hook',
        type: 'intro',
        narrationText: "Hello little learners! Welcome to Teacher Ngozi's Little Learners! Today we are going on a fun letter H phonics adventure together!",
        ttsInputText: "Hello little learners! Welcome to Teacher Ngozi's Little Learners! Today we are going on a fun letter H phonics adventure together!",
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in',
        visualProp: 'star'
      },
      {
        id: 'line_letter_h',
        sceneIndex: 2,
        sectionNumber: 2,
        sectionTitle: 'Core Concept',
        type: 'letter_sound',
        narrationText: 'Today we meet the letter H. Look closely at big H and little h! Letter H makes the soft breath sound /h/, /h/!',
        ttsInputText: 'Today we meet the letter H. Look closely at big H and little h! Letter H makes the soft breath sound: hhh! hhh!',
        targetLetter: 'H',
        phonicsSound: '/h/',
        exampleWord: 'Hat',
        highlightFirstLetter: true,
        sfx: 'pop',
        pauseAfterSec: 0,
        cameraMove: 'bounce',
        visualProp: 'hat'
      },
      {
        id: 'line_word_hat',
        sceneIndex: 3,
        sectionNumber: 3,
        sectionTitle: 'Real-World Examples & Guided Practice',
        type: 'word_blend',
        narrationText: 'H is for Hat! Put on a bright sunny hat and say it slowly with Teacher Ngozi: /h/, /h/, Hat!',
        ttsInputText: 'H is for Hat! Put on a bright sunny hat and say it slowly with Teacher Ngozi: hhh, hhh, Hat!',
        targetLetter: 'H',
        phonicsSound: '/h/',
        exampleWord: 'Hat',
        highlightFirstLetter: true,
        sfx: 'whoosh',
        pauseAfterSec: 0,
        cameraMove: 'pan-right',
        visualProp: 'hat'
      },
      {
        id: 'line_practice_house',
        sceneIndex: 4,
        sectionNumber: 3,
        sectionTitle: 'Real-World Examples & Guided Practice',
        type: 'practice',
        narrationText: 'Look at this cozy red-roof House! H is for House too! Let us point to the door and say /h/... House!',
        ttsInputText: 'Look at this cozy red-roof House! H is for House too! Let us point to the door and say hhh... House!',
        targetLetter: 'H',
        phonicsSound: '/h/',
        exampleWord: 'House',
        highlightFirstLetter: true,
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'pan-left',
        visualProp: 'house'
      },
      {
        id: 'line_question_h',
        sceneIndex: 5,
        sectionNumber: 4,
        sectionTitle: 'Kid Question & Recap',
        type: 'question',
        narrationText: 'Your turn, superstar! What pure breath sound does Hat and House start with? Shout your answer out loud now!',
        ttsInputText: 'Your turn, superstar! What pure breath sound does Hat and House start with? Shout your answer out loud now!',
        targetLetter: 'H',
        phonicsSound: '/h/',
        exampleWord: 'Hat',
        highlightFirstLetter: true,
        sfx: 'pop',
        pauseAfterSec: 3,
        revealTextAfterPause: '/h/ for Hat & House! Great job!',
        cameraMove: 'zoom-in',
        visualProp: 'hat'
      },
      {
        id: 'line_outro_h',
        sceneIndex: 6,
        sectionNumber: 4,
        sectionTitle: 'Kid Question & Recap',
        type: 'outro',
        narrationText: "Hooray! You know /h/ for Hat and House! Bye little learners! Remember: Read, speak, learn, grow with Teacher Ngozi's Little Learners!",
        ttsInputText: "Hooray! You know hhh for Hat and House! Bye little learners! Remember: Read, speak, learn, grow with Teacher Ngozi's Little Learners!",
        sfx: 'ding',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in',
        visualProp: 'house'
      }
    ]
  },
  {
    id: 'sounds_b_m_s',
    title: 'Pure Sounds: /b/, /m/ & /s/',
    subtitle: 'Clean consonant articulation with zero extra vowels',
    rawScript: `Welcome to Teacher Ngozi's Little Learners! Today we practice pure sounds!
Big B and little b make the crisp sound /b/, as in Ball!
Big M and little m hum gently: /m/, as in Moon!
Now tell Teacher Ngozi: what sound starts the word Sun?
Super star! Sun starts with /s/! Read, speak, learn, grow!`,
    lines: [
      {
        id: 'bms_intro',
        sceneIndex: 1,
        type: 'intro',
        narrationText: "Welcome to Teacher Ngozi's Little Learners! Today we practice pure sounds!",
        ttsInputText: "Welcome to Teacher Ngozi's Little Learners! Today we practice pure sounds!",
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in'
      },
      {
        id: 'bms_b',
        sceneIndex: 2,
        type: 'letter_sound',
        narrationText: 'Big B and little b say /b/! /b/ is for Ball!',
        ttsInputText: 'Big B and little b say: b! b! b is for Ball!',
        targetLetter: 'B',
        phonicsSound: '/b/',
        exampleWord: 'Ball',
        highlightFirstLetter: true,
        sfx: 'pop',
        pauseAfterSec: 0,
        cameraMove: 'bounce'
      },
      {
        id: 'bms_m',
        sceneIndex: 3,
        type: 'letter_sound',
        narrationText: 'Big M and little m hum /m/! /m/ is for Moon!',
        ttsInputText: 'Big M and little m hum: mmm! mmm is for Moon!',
        targetLetter: 'M',
        phonicsSound: '/m/',
        exampleWord: 'Moon',
        highlightFirstLetter: true,
        sfx: 'whoosh',
        pauseAfterSec: 0,
        cameraMove: 'pan-right'
      },
      {
        id: 'bms_q',
        sceneIndex: 4,
        type: 'question',
        narrationText: 'Your turn! Look at the Sun. What sound does Sun start with?',
        ttsInputText: 'Your turn! Look at the Sun. What sound does Sun start with?',
        targetLetter: 'S',
        phonicsSound: '/s/',
        exampleWord: 'Sun',
        highlightFirstLetter: true,
        sfx: 'pop',
        pauseAfterSec: 3,
        revealTextAfterPause: '/s/ for Sun! You got it!',
        cameraMove: 'zoom-in'
      },
      {
        id: 'bms_outro',
        sceneIndex: 5,
        type: 'outro',
        narrationText: "Super star! Sun starts with /s/! Keep reading, speaking, learning, and growing with Teacher Ngozi!",
        ttsInputText: "Super star! Sun starts with sss! Keep reading, speaking, learning, and growing with Teacher Ngozi!",
        targetLetter: 'S',
        phonicsSound: '/s/',
        exampleWord: 'Sun',
        highlightFirstLetter: true,
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in'
      }
    ]
  },
  {
    id: 'short_vowel_a',
    title: 'Short Vowel A (/a/) & Apple',
    subtitle: 'Friendly vowel lesson for early readers ages 4–7',
    rawScript: `Hello friends! Let's learn with Teacher Ngozi's Little Learners!
This is big A and little a. A says /a/, like in Apple!
Can you say /a/, /a/, Apple?
What letter makes the /a/ sound in Apple?
Letter A! Read, speak, learn, grow!`,
    lines: [
      {
        id: 'va_intro',
        sceneIndex: 1,
        type: 'intro',
        narrationText: "Hello friends! Let's learn together at Teacher Ngozi's Little Learners!",
        ttsInputText: "Hello friends! Let's learn together at Teacher Ngozi's Little Learners!",
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in'
      },
      {
        id: 'va_a',
        sceneIndex: 2,
        type: 'letter_sound',
        narrationText: 'This is big A and little a. Short A says /a/, just like Apple!',
        ttsInputText: 'This is big A and little a. Short A says ah, just like Apple!',
        targetLetter: 'A',
        phonicsSound: '/a/',
        exampleWord: 'Apple',
        highlightFirstLetter: true,
        sfx: 'pop',
        pauseAfterSec: 0,
        cameraMove: 'bounce'
      },
      {
        id: 'va_q',
        sceneIndex: 3,
        type: 'question',
        narrationText: 'Now your turn! Which letter makes the /a/ sound in Apple?',
        ttsInputText: 'Now your turn! Which letter makes the ah sound in Apple?',
        targetLetter: 'A',
        phonicsSound: '/a/',
        exampleWord: 'Apple',
        highlightFirstLetter: true,
        sfx: 'pop',
        pauseAfterSec: 3,
        revealTextAfterPause: 'Letter A! /a/ for Apple!',
        cameraMove: 'zoom-in'
      },
      {
        id: 'va_outro',
        sceneIndex: 4,
        type: 'outro',
        narrationText: "Hooray! You know Letter A! Read, speak, learn, grow with Teacher Ngozi's Little Learners!",
        ttsInputText: "Hooray! You know Letter A! Read, speak, learn, grow with Teacher Ngozi's Little Learners!",
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in'
      }
    ]
  }
];

const EXTRA_SCHWA_PATTERNS: Array<{ wrong: RegExp; word: string; suggestion: string }> = [
  { wrong: /\bbuh\b/gi, word: 'buh', suggestion: 'b' },
  { wrong: /\bcuh\b/gi, word: 'cuh', suggestion: 'k' },
  { wrong: /\bduh\b/gi, word: 'duh', suggestion: 'd' },
  { wrong: /\bfuh\b/gi, word: 'fuh', suggestion: 'fff' },
  { wrong: /\bguh\b/gi, word: 'guh', suggestion: 'g' },
  { wrong: /\bhuh\b/gi, word: 'huh', suggestion: 'hhh' },
  { wrong: /\bjuh\b/gi, word: 'juh', suggestion: 'j' },
  { wrong: /\bkuh\b/gi, word: 'kuh', suggestion: 'k' },
  { wrong: /\bluh\b/gi, word: 'luh', suggestion: 'lll' },
  { wrong: /\bmuh\b/gi, word: 'muh', suggestion: 'mmm' },
  { wrong: /\bnuh\b/gi, word: 'nuh', suggestion: 'nnn' },
  { wrong: /\bpuh\b/gi, word: 'puh', suggestion: 'p' },
  { wrong: /\bruh\b/gi, word: 'ruh', suggestion: 'rrr' },
  { wrong: /\bsuh\b/gi, word: 'suh', suggestion: 'sss' },
  { wrong: /\btuh\b/gi, word: 'tuh', suggestion: 't' },
  { wrong: /\bvuh\b/gi, word: 'vuh', suggestion: 'vvv' },
  { wrong: /\bwuh\b/gi, word: 'wuh', suggestion: 'w' },
  { wrong: /\byuh\b/gi, word: 'yuh', suggestion: 'y' },
  { wrong: /\bzuh\b/gi, word: 'zuh', suggestion: 'zzz' }
];

export function sanitizePurePhonicsTtsText(text: string): string {
  let clean = text;
  // Convert /h/ -> hhh or pure pronunciation cues for TTS
  clean = clean.replace(/\/([a-z]{1,2})\//gi, (_, sym: string) => {
    const upper = sym.toUpperCase();
    const guide = PURE_PHONICS_GUIDE[upper];
    if (guide) {
      return guide.ttsTip.split(' ')[0];
    }
    return sym.toLowerCase();
  });
  for (const item of EXTRA_SCHWA_PATTERNS) {
    clean = clean.replace(item.wrong, item.suggestion);
  }
  return clean;
}

export function validateLessonAccuracy(
  lines: NgoziLessonLine[],
  hasTeacherPhoto: boolean
): NgoziAccuracyIssue[] {
  const issues: NgoziAccuracyIssue[] = [];

  if (!hasTeacherPhoto) {
    issues.push({
      id: 'missing_teacher_photo',
      severity: 'warning',
      message:
        "No photo uploaded for Teacher Ngozi yet. Upload Teacher Ngozi's real photo to feature her in the Intro, Lesson & Outro (we never replace her with a generated person)."
    });
  }

  if (lines.length === 0) {
    issues.push({
      id: 'no_lines',
      severity: 'error',
      message: 'Lesson has no scenes or narration lines yet.'
    });
    return issues;
  }

  const hasIntro = lines.some(l => l.type === 'intro');
  const hasOutro = lines.some(l => l.type === 'outro');
  if (!hasIntro) {
    issues.push({
      id: 'missing_intro',
      severity: 'warning',
      message: `Add an Intro line so "${NGOZI_BRAND_NAME}" and tagline appear at the start.`
    });
  }
  if (!hasOutro) {
    issues.push({
      id: 'missing_outro',
      severity: 'warning',
      message: `Add an Outro line so "${NGOZI_BRAND_NAME}" and "${NGOZI_BRAND_TAGLINE}" close the lesson.`
    });
  }

  for (const line of lines) {
    // 1. Check empty narration
    if (!line.narrationText.trim()) {
      issues.push({
        id: `empty_${line.id}`,
        severity: 'error',
        lineId: line.id,
        message: `Scene ${line.sceneIndex} has empty narration text.`
      });
    }

    // 2. Check pure phonics schwa violations (e.g., "buh", "huh")
    for (const pat of EXTRA_SCHWA_PATTERNS) {
      if (pat.wrong.test(line.ttsInputText) || pat.wrong.test(line.narrationText)) {
        const fixedText = sanitizePurePhonicsTtsText(line.ttsInputText || line.narrationText);
        issues.push({
          id: `schwa_${line.id}_${pat.word}`,
          severity: 'warning',
          lineId: line.id,
          message: `Scene ${line.sceneIndex}: "${pat.word}" adds an extra vowel. Pure phonics sounds should be clipped (e.g. "${pat.suggestion}").`,
          autoFixLabel: 'Use Pure Sound Spelling',
          autoFixPatch: { ttsInputText: fixedText }
        });
        break;
      }
    }

    // 3. Check letter vs example word alignment
    if (line.targetLetter && line.exampleWord) {
      const letter = line.targetLetter.trim().toUpperCase().slice(0, 1);
      const firstChar = line.exampleWord.trim().toUpperCase().slice(0, 1);
      if (letter && firstChar && letter !== firstChar && letter !== 'X') {
        issues.push({
          id: `mismatch_${line.id}`,
          severity: 'error',
          lineId: line.id,
          message: `Scene ${line.sceneIndex}: Letter "${letter}" does not match example word "${line.exampleWord}" (starts with "${firstChar}").`
        });
      }
    }

    // 4. Check phonics slash notation (/h/)
    if (line.phonicsSound && !/^\/[^/]+\/$/.test(line.phonicsSound.trim())) {
      const normalized = `/${line.phonicsSound.replace(/\//g, '').trim()}/`;
      issues.push({
        id: `slash_${line.id}`,
        severity: 'warning',
        lineId: line.id,
        message: `Scene ${line.sceneIndex}: Show phonics sound in slash notation (${normalized}).`,
        autoFixLabel: `Format as ${normalized}`,
        autoFixPatch: { phonicsSound: normalized }
      });
    }

    // 5. Question lines must have >= 3s silent pause
    if (line.type === 'question' && line.pauseAfterSec < 3) {
      issues.push({
        id: `pause_${line.id}`,
        severity: 'warning',
        lineId: line.id,
        message: `Scene ${line.sceneIndex} is a question and should include a 3-second silent pause for children to answer.`,
        autoFixLabel: 'Add 3s Pause',
        autoFixPatch: { pauseAfterSec: 3 }
      });
    }

    // 6. Real voice measurement honesty check
    if (line.realDurationSec === null || line.realDurationSec <= 0) {
      issues.push({
        id: `no_audio_${line.id}`,
        severity: 'warning',
        lineId: line.id,
        message: `Scene ${line.sceneIndex} does not have a measured Gemini TTS or uploaded audio clip yet.`
      });
    }
  }

  return issues;
}

export function parseTargetMinutesFromText(text?: string): NgoziTargetMinutes {
  const t = String(text || '').toLowerCase();
  if (/\b(3\s*[- ]?\s*min(?:ute)?s?|three\s+minutes?|180\s*s(?:ec(?:ond)?s?)?)\b/.test(t)) return 3;
  if (/\b(2\s*[- ]?\s*min(?:ute)?s?|two\s+minutes?|120\s*s(?:ec(?:ond)?s?)?)\b/.test(t)) return 2;
  return 1;
}

export function getDurationMatchStatus(
  totalSec: number,
  targetMinutes: NgoziTargetMinutes
): {
  targetSec: number;
  deltaSec: number;
  percentOfTarget: number;
  status: 'under' | 'on_target' | 'over';
  label: string;
} {
  const targetSec = targetMinutes * 60;
  const deltaSec = Number((totalSec - targetSec).toFixed(1));
  const percentOfTarget = targetSec > 0 ? Math.min(130, Math.round((totalSec / targetSec) * 100)) : 0;
  const tolerance = Math.max(3, targetSec * 0.05);

  if (Math.abs(deltaSec) <= tolerance) {
    return {
      targetSec,
      deltaSec,
      percentOfTarget,
      status: 'on_target',
      label: `On Target (${totalSec.toFixed(1)}s / ${targetSec}s)`
    };
  }
  if (deltaSec < 0) {
    return {
      targetSec,
      deltaSec,
      percentOfTarget,
      status: 'under',
      label: `${Math.abs(deltaSec).toFixed(1)}s short of ${targetMinutes}m`
    };
  }
  return {
    targetSec,
    deltaSec,
    percentOfTarget,
    status: 'over',
    label: `+${deltaSec.toFixed(1)}s over ${targetMinutes}m`
  };
}

export function inferSectionForLine(
  lineType: NgoziLineType,
  idx: number,
  totalLines: number
): NgoziSectionSpec {
  if (lineType === 'intro' || idx === 0) {
    return NGOZI_DEFAULT_SECTIONS[0];
  }
  if (lineType === 'outro' || idx === totalLines - 1) {
    return NGOZI_DEFAULT_SECTIONS[3];
  }
  const progress = totalLines > 1 ? idx / (totalLines - 1) : 0.5;
  if (progress <= 0.36 || (lineType === 'letter_sound' && progress < 0.48)) {
    return NGOZI_DEFAULT_SECTIONS[1];
  }
  if (progress >= 0.74 || (lineType === 'question' && progress >= 0.65)) {
    return NGOZI_DEFAULT_SECTIONS[3];
  }
  return NGOZI_DEFAULT_SECTIONS[2];
}

export function computeRealTimeline(lines: NgoziLessonLine[]): NgoziComputedTimeline {
  let cursor = 0;
  let measuredCount = 0;
  const segments: NgoziTimelineSegment[] = [];

  lines.forEach((line, index) => {
    const isRealAudio = typeof line.realDurationSec === 'number' && line.realDurationSec > 0;
    if (isRealAudio) measuredCount += 1;

    // For timeline preview scrubbing before TTS is generated, estimate at 126 WPM warm preschool pace
    // while keeping isRealAudio = false until actual WAV audio clips are measured.
    const wordCount = line.narrationText.split(/\s+/).filter(Boolean).length;
    const wordEstimate = Math.max(2.4, Number(((wordCount / 126) * 60).toFixed(2)));
    const audioDurationSec = isRealAudio ? Number(line.realDurationSec) : wordEstimate;

    const startSec = Number(cursor.toFixed(3));
    const audioEndSec = Number((startSec + audioDurationSec).toFixed(3));
    const pauseSec = Math.max(0, Number(line.pauseAfterSec || 0));
    const pauseEndSec = Number((audioEndSec + pauseSec).toFixed(3));
    const revealSec = line.type === 'question' && line.revealTextAfterPause ? 1.15 : 0;
    const endSec = Number((pauseEndSec + revealSec).toFixed(3));

    segments.push({
      lineId: line.id,
      index,
      line,
      startSec,
      audioDurationSec,
      audioEndSec,
      pauseSec,
      pauseEndSec,
      revealSec,
      endSec,
      isRealAudio
    });

    cursor = endSec;
  });

  return {
    segments,
    totalDurationSec: Number(cursor.toFixed(3)),
    measuredCount,
    totalLines: lines.length,
    isAllAudioMeasured: lines.length > 0 && measuredCount === lines.length
  };
}

export function getSectionBreakdown(
  lines: NgoziLessonLine[],
  timeline: NgoziComputedTimeline
): Array<{
  sectionNumber: number;
  sectionTitle: string;
  sceneCount: number;
  durationSec: number;
  startSec: number;
}> {
  const map = new Map<number, { sectionNumber: number; sectionTitle: string; sceneCount: number; durationSec: number; startSec: number }>();
  lines.forEach((line, idx) => {
    const fallbackSec = inferSectionForLine(line.type, idx, lines.length);
    const secNum = line.sectionNumber && line.sectionNumber >= 1 ? line.sectionNumber : fallbackSec.sectionNumber;
    const secTitle = (line.sectionTitle || '').trim() || fallbackSec.sectionTitle;
    const seg = timeline.segments[idx];
    const segDur = seg ? seg.endSec - seg.startSec : 0;
    const existing = map.get(secNum);
    if (!existing) {
      map.set(secNum, {
        sectionNumber: secNum,
        sectionTitle: secTitle,
        sceneCount: 1,
        durationSec: segDur,
        startSec: seg?.startSec ?? 0
      });
    } else {
      existing.sceneCount += 1;
      existing.durationSec += segDur;
    }
  });
  return Array.from(map.values()).sort((a, b) => a.sectionNumber - b.sectionNumber);
}

export function inferAnimationThemeFromText(text: string): NgoziAnimationTheme {
  const t = text.toLowerCase();
  if (/\b(space|planet|planets|moon|mars|earth|rocket|astronaut|galaxy|solar system|orbit|airplane)\b/.test(t)) {
    return 'space_galaxy';
  }
  if (/\b(ocean|sea|whale|fish|dolphin|water|swim|coral|shark|crab|ship|boat|sail)\b/.test(t)) {
    return 'ocean_adventure';
  }
  if (/\b(color|colors|colour|colours|rainbow|red|blue|yellow|green|purple|orange|paint)\b/.test(t)) {
    return 'rainbow_colors';
  }
  if (/\b(shape|shapes|circle|square|triangle|rectangle|oval|diamond|pyramid|cube)\b/.test(t)) {
    return 'shapes_world';
  }
  if (/\b(count|counting|number|numbers|1 to 5|1 to 10|add|plus|math|one|two|three|four|five)\b/.test(t)) {
    return 'counting_garden';
  }
  if (/\b(animal|animals|farm|safari|lion|elephant|giraffe|zebra|cow|dog|cat|duck|frog|bird|butterfly|jungle)\b/.test(t)) {
    return 'animal_safari';
  }
  return 'phonics_classroom';
}

function defaultMotionForTheme(theme: NgoziAnimationTheme, type: NgoziLineType, idx: number): NgoziMotionPreset {
  if (type === 'outro') return 'confetti_burst';
  if (type === 'intro') return '3d_flip_pop';
  if (theme === 'space_galaxy') return 'orbit_float';
  if (theme === 'ocean_adventure') return 'wave_sway';
  if (theme === 'rainbow_colors') return 'rainbow_arc';
  if (theme === 'counting_garden') return idx % 2 === 0 ? 'elastic_drop' : '3d_flip_pop';
  if (theme === 'shapes_world') return '3d_flip_pop';
  if (theme === 'animal_safari') return 'elastic_drop';
  return idx % 2 === 0 ? '3d_flip_pop' : 'spotlight_zoom';
}

const WORD_NUM_TO_DIGIT: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10'
};

const COUNTABLE_NOUN_NORMALIZE: Record<string, string> = {
  cars: 'car', car: 'car',
  ships: 'ship', ship: 'ship',
  boats: 'boat', boat: 'boat',
  trains: 'train', train: 'train',
  airplanes: 'airplane', airplane: 'airplane',
  planes: 'airplane', plane: 'airplane',
  buses: 'bus', bus: 'bus',
  bicycles: 'bicycle', bicycle: 'bicycle',
  bikes: 'bicycle', bike: 'bicycle',
  houses: 'house', house: 'house',
  trees: 'tree', tree: 'tree',
  apples: 'apple', apple: 'apple',
  balls: 'ball', ball: 'ball',
  stars: 'star', star: 'star',
  hearts: 'heart', heart: 'heart',
  flowers: 'flower', flower: 'flower',
  ducks: 'duck', duck: 'duck',
  frogs: 'frog', frog: 'frog',
  cats: 'cat', cat: 'cat',
  dogs: 'dog', dog: 'dog',
  fish: 'fish', fishes: 'fish',
  whales: 'whale', whale: 'whale',
  birds: 'bird', bird: 'bird',
  butterflies: 'butterfly', butterfly: 'butterfly',
  elephants: 'elephant', elephant: 'elephant',
  lions: 'lion', lion: 'lion',
  rockets: 'rocket', rocket: 'rocket',
  planets: 'planet', planet: 'planet',
  hats: 'hat', hat: 'hat',
  books: 'book', book: 'book',
  clouds: 'cloud', cloud: 'cloud'
};

export function isPhonicsTopicOrScript(text: string): boolean {
  const t = String(text || '');
  return (
    /\b(phonics|alphabet|phonemic|vowel|vowels|consonant|consonants)\b/i.test(t) ||
    /\bletter\s+[A-Za-z](?=\s+(?:says|makes|sound|is)\b|[.,!?]|$)/i.test(t) ||
    /\b[A-Z]\s+is\s+for\s+[A-Za-z]+\b/.test(t) ||
    /\/[a-z]{1,2}\//i.test(t)
  );
}

const PROP_TITLE_MAP: Record<string, string> = {
  car: 'Car',
  ship: 'Ship',
  boat: 'Boat',
  train: 'Train',
  airplane: 'Airplane',
  bus: 'Bus',
  bicycle: 'Bicycle',
  house: 'House',
  apple: 'Apple',
  cat: 'Cat',
  dog: 'Dog',
  star: 'Star',
  heart: 'Heart',
  hero: 'Hero',
  friend: 'Friend',
  trophy: 'Trophy',
  smile: 'Smile',
  tree: 'Tree',
  flower: 'Flower',
  hat: 'Hat',
  ball: 'Ball',
  book: 'Book',
  cloud: 'Cloud',
  rocket: 'Rocket',
  planet: 'Planet',
  sun: 'Sun',
  moon: 'Moon',
  rainbow: 'Rainbow',
  circle: 'Circle',
  square: 'Square',
  triangle: 'Triangle',
  whale: 'Whale',
  dolphin: 'Dolphin',
  fish: 'Fish',
  lion: 'Lion',
  frog: 'Frog',
  duck: 'Duck',
  bird: 'Bird',
  butterfly: 'Butterfly',
  elephant: 'Elephant'
};

export function inferVisualPropFromText(text: string, fallbackWord?: string): string {
  const combined = `${text} ${fallbackWord || ''}`.toLowerCase();

  // 1. Check countable combinations like "3 cars", "five apples", "2 red ships"
  const countRegex = /\b(10|[1-9]|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:(?:red|blue|yellow|green|orange|purple|big|little|tiny|shiny|fast|happy|good|kind)\s+)?(cars?|ships?|boats?|trains?|airplanes?|planes?|buses?|bicycles?|bikes?|houses?|trees?|apples?|balls?|stars?|hearts?|flowers?|ducks?|frogs?|cats?|dogs?|fish(?:es)?|whales?|birds?|butterflies|butterfly|elephants?|lions?|rockets?|planets?|hats?|books?|clouds?|friends?|heroes?)\b/i;
  const countMatch = combined.match(countRegex);
  if (countMatch) {
    const rawNum = countMatch[1].toLowerCase();
    const digit = WORD_NUM_TO_DIGIT[rawNum] || rawNum;
    const rawNoun = countMatch[2].toLowerCase();
    const noun =
      COUNTABLE_NOUN_NORMALIZE[rawNoun] ||
      (rawNoun.startsWith('friend') ? 'friend' : rawNoun.startsWith('hero') ? 'hero' : rawNoun);
    return `${digit} ${noun}`;
  }

  // 2. Match concrete real-world vehicles, objects, animals, shapes, and character/story props
  const knownProps: Array<[RegExp, string]> = [
    [/\b(car|cars|racecar|auto|vehicle|automobile)\b/, 'car'],
    [/\b(ship|ships|cruise|sailboat)\b/, 'ship'],
    [/\b(boat|boats|ferry|yacht)\b/, 'boat'],
    [/\b(train|trains|locomotive|choo|railroad)\b/, 'train'],
    [/\b(airplane|airplanes|aeroplane|plane|planes|jet)\b/, 'airplane'],
    [/\b(bus|buses|school bus)\b/, 'bus'],
    [/\b(bicycle|bicycles|bike|bikes)\b/, 'bicycle'],
    [/\b(elephant|elephants)\b/, 'elephant'],
    [/\b(butterfly|butterflies)\b/, 'butterfly'],
    [/\b(bird|birds|robin|sparrow)\b/, 'bird'],
    [/\b(rocket|rockets|spaceship)\b/, 'rocket'],
    [/\b(planet|planets|mars|saturn|earth|mercury|venus|jupiter|uranus|neptune)\b/, 'planet'],
    [/\b(rainbow|rainbows)\b/, 'rainbow'],
    [/\b(circle|circles)\b/, 'circle'],
    [/\b(square|squares|cube)\b/, 'square'],
    [/\b(triangle|triangles|pyramid)\b/, 'triangle'],
    [/\b(heart|hearts|love|kind|kindness|care|caring)\b/, 'heart'],
    [/\b(whale|whales)\b/, 'whale'],
    [/\b(dolphin|dolphins)\b/, 'dolphin'],
    [/\b(fish|fishes)\b/, 'fish'],
    [/\b(lion|lions)\b/, 'lion'],
    [/\b(frog|frogs)\b/, 'frog'],
    [/\b(duck|ducks)\b/, 'duck'],
    [/\b(cat|cats|kitten)\b/, 'cat'],
    [/\b(dog|dogs|puppy)\b/, 'dog'],
    [/\b(house|houses|home|homes|cottage)\b/, 'house'],
    [/\b(tree|trees|oak|forest)\b/, 'tree'],
    [/\b(flower|flowers|blossom|rose|daisy)\b/, 'flower'],
    [/\b(hat|hats|cap)\b/, 'hat'],
    [/\b(ball|balls|soccer|basketball)\b/, 'ball'],
    [/\b(sun|sunny|sunshine)\b/, 'sun'],
    [/\b(moon|crescent)\b/, 'moon'],
    [/\b(apple|apples)\b/, 'apple'],
    [/\b(book|books|storybook)\b/, 'book'],
    [/\b(cloud|clouds)\b/, 'cloud'],
    [/\b(hero|heroes|cape|shield|brave)\b/, 'hero'],
    [/\b(friend|friends|buddy|buddies|share|sharing|help|helpful|teamwork)\b/, 'friend'],
    [/\b(trophy|medal|award|winner|champion)\b/, 'trophy'],
    [/\b(smile|smiling|happy|laugh)\b/, 'smile'],
    [/\b(star|stars)\b/, 'star'],
    [/\b(red|blue|yellow|green|orange|purple)\b/, combined.match(/\b(red|blue|yellow|green|orange|purple)\b/)?.[1] || 'rainbow']
  ];

  for (const [regex, propName] of knownProps) {
    if (regex.test(combined)) return propName;
  }

  const numMatch = combined.match(/\b(10|[1-9])\b/);
  if (numMatch) return numMatch[1];
  return (fallbackWord || 'star').toLowerCase();
}

function textMentionsWord(text: string, candidate?: string): boolean {
  const w = (candidate || '').trim().toLowerCase();
  if (!w) return false;
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}(?:s|es|ed|ing)?\\b`, 'i').test(text);
}

function cleanPropTitle(prop: string): string | undefined {
  const base = prop.replace(/^(10|[1-9])\s+/, '').trim().toLowerCase();
  return PROP_TITLE_MAP[base];
}

export function alignSceneWithNarration(
  line: NgoziLessonLine,
  lessonContext = '',
  forcePhonics?: boolean
): NgoziLessonLine {
  const narration = String(line.narrationText || '').trim();
  const fullContext = `${lessonContext} ${narration}`;
  const isPhonics = typeof forcePhonics === 'boolean' ? forcePhonics : isPhonicsTopicOrScript(lessonContext || narration);

  // 1. Infer concrete prop strictly from THIS scene's spoken narration (no stale fallback bleed)
  const spokenProp = inferVisualPropFromText(narration);
  const rawProp = String(line.visualProp || '').trim().toLowerCase();
  const rawPropBase = rawProp.replace(/^(10|[1-9])\s+/, '').trim();
  const rawPropSpokenInLine = Boolean(rawPropBase && textMentionsWord(narration, rawPropBase));

  let alignedProp = spokenProp;
  if (rawProp && rawPropSpokenInLine) {
    // Preserve richer color/count modifier if user explicitly set e.g. "blue car" and narration mentions "car"
    alignedProp = /^(10|[1-9])\s+/.test(spokenProp) ? spokenProp : rawProp;
  } else if (spokenProp === 'star' && !textMentionsWord(narration, 'star') && rawProp) {
    // Only keep rawProp if it's generic thematic decoration (hero/friend/heart/trophy/smile/star) when context matches
    if (['hero', 'friend', 'heart', 'trophy', 'smile', 'book'].includes(rawProp) && !isPhonics) {
      alignedProp = rawProp;
    }
  }

  // 2. Keep exampleWord strictly aligned to what is actually spoken in this scene
  let alignedExampleWord = line.exampleWord ? String(line.exampleWord).trim() : undefined;
  const combinedSpoken = `${narration} ${line.revealTextAfterPause || ''}`;
  if (alignedExampleWord && !textMentionsWord(combinedSpoken, alignedExampleWord)) {
    alignedExampleWord = undefined;
  }
  if (!alignedExampleWord) {
    const titleFromProp = cleanPropTitle(alignedProp);
    if (titleFromProp && textMentionsWord(narration, titleFromProp)) {
      alignedExampleWord = titleFromProp;
    }
  }

  // 3. Keep displayBadge aligned (clear stale leftover badges like "CAR" or "H" on unrelated scenes)
  let alignedBadge = line.displayBadge ? String(line.displayBadge).trim().slice(0, 12) : undefined;
  if (alignedBadge) {
    const badgeLower = alignedBadge.toLowerCase();
    const countMatch = alignedProp.match(/^(10|[1-9])\s+/);
    const badgeMatchesProp = alignedProp === badgeLower || alignedProp.includes(badgeLower) || countMatch?.[1] === badgeLower;
    if (!badgeMatchesProp && !textMentionsWord(combinedSpoken, badgeLower)) {
      alignedBadge = countMatch ? countMatch[1] : undefined;
    }
  }

  // 4. Only populate targetLetter / phonicsSound when in phonics mode or explicitly taught in this scene's narration
  const lineExplicitlyTeachesPhonics =
    /\/[a-z]{1,2}\//i.test(narration) ||
    /\bletter\s+[A-Z]\b/i.test(narration) ||
    /\b[A-Z]\s+is\s+for\b/.test(narration);

  let targetLetter = line.targetLetter ? String(line.targetLetter).toUpperCase().slice(0, 1) : undefined;
  let phonicsSound = line.phonicsSound ? `/${String(line.phonicsSound).replace(/\//g, '').trim()}/` : undefined;
  let highlightFirstLetter = Boolean(line.highlightFirstLetter);

  if (!isPhonics && !lineExplicitlyTeachesPhonics) {
    targetLetter = undefined;
    phonicsSound = undefined;
    highlightFirstLetter = false;
  } else if (targetLetter && alignedExampleWord) {
    const first = alignedExampleWord.slice(0, 1).toUpperCase();
    if (first && first !== targetLetter) {
      // Do not pair mismatched letter & word
      targetLetter = undefined;
      phonicsSound = undefined;
      highlightFirstLetter = false;
    }
  }

  // Suppress false positives in non-phonics scripts where fullContext had no phonics intent
  if (!isPhonics && line.type === 'letter_sound' && !lineExplicitlyTeachesPhonics) {
    return {
      ...line,
      type: 'practice',
      visualProp: alignedProp,
      exampleWord: alignedExampleWord,
      displayBadge: alignedBadge,
      targetLetter: undefined,
      phonicsSound: undefined,
      highlightFirstLetter: false,
      ttsInputText: sanitizePurePhonicsTtsText(line.ttsInputText || narration)
    };
  }

  return {
    ...line,
    visualProp: alignedProp,
    exampleWord: alignedExampleWord,
    displayBadge: alignedBadge,
    targetLetter,
    phonicsSound,
    highlightFirstLetter: Boolean(highlightFirstLetter && targetLetter && alignedExampleWord),
    ttsInputText: sanitizePurePhonicsTtsText(line.ttsInputText || narration)
  };
}

export function parseScriptLocally(
  rawScript: string,
  topicHint?: string,
  targetMinutes: NgoziTargetMinutes = 1
): NgoziLessonLine[] {
  const rawLines = rawScript
    .split(/\n+/)
    .map(s => s.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return [];
  const lessonContext = `${topicHint || ''} ${rawScript}`;
  const isPhonics = isPhonicsTopicOrScript(lessonContext);
  const theme = inferAnimationThemeFromText(lessonContext);

  const baseLines = rawLines.map((text, idx) => {
    const lower = text.toLowerCase();
    const isQuestion =
      text.includes('?') || lower.includes('your turn') || lower.includes('what sound') || lower.includes('can you');
    const isIntro = idx === 0 && (lower.includes('welcome') || lower.includes('hello') || lower.includes('ngozi'));
    const isOutro =
      idx === rawLines.length - 1 && (lower.includes('bye') || lower.includes('grow') || lower.includes('great job'));

    const letterMatch =
      (isPhonics
        ? text.match(/\bletter\s+([A-Z])(?=\s+(?:says|makes|sound|is)\b|[.,!?]|$)/i)
        : null) || text.match(/\b([A-Z])\s+is\s+for\s+([A-Za-z]+)\b/);
    const soundMatch = text.match(/\/([a-z]{1,2})\//i);
    const forWordMatch = text.match(/\bis\s+for\s+([A-Za-z]+)/i);
    const numMatch = text.match(/\b(1|2|3|4|5|6|7|8|9|10)\b/);

    const targetLetter =
      isPhonics || letterMatch || soundMatch
        ? letterMatch?.[1]?.toUpperCase() || soundMatch?.[1]?.toUpperCase().slice(0, 1)
        : undefined;
    const guide = targetLetter ? PURE_PHONICS_GUIDE[targetLetter] : undefined;
    const spokenProp = inferVisualPropFromText(text);
    const propTitle = cleanPropTitle(spokenProp);
    const exampleWord = forWordMatch?.[1] || letterMatch?.[2] || propTitle;
    const phonicsSound = targetLetter ? (soundMatch ? `/${soundMatch[1].toLowerCase()}/` : guide?.sound) : undefined;

    const type: NgoziLineType = isIntro
      ? 'intro'
      : isOutro
      ? 'outro'
      : isQuestion
      ? 'question'
      : targetLetter
      ? 'letter_sound'
      : 'practice';

    const sec = inferSectionForLine(type, idx, rawLines.length);

    return alignSceneWithNarration(
      {
        id: `line_${Date.now()}_${idx}`,
        sceneIndex: idx + 1,
        sectionNumber: sec.sectionNumber,
        sectionTitle: sec.sectionTitle,
        type,
        narrationText: text,
        ttsInputText: sanitizePurePhonicsTtsText(text),
        targetLetter,
        phonicsSound,
        exampleWord,
        displayBadge: numMatch ? numMatch[1] : undefined,
        highlightFirstLetter: Boolean(exampleWord && targetLetter),
        sfx: (isQuestion ? 'pop' : isIntro || isOutro ? 'sparkle' : 'whoosh') as NgoziSfxType,
        pauseAfterSec: isQuestion ? 3 : 0,
        revealTextAfterPause:
          isQuestion && phonicsSound && exampleWord
            ? `${phonicsSound} for ${exampleWord}!`
            : isQuestion
            ? 'Superstar Answer!'
            : undefined,
        cameraMove: (isIntro || isOutro ? 'zoom-in' : idx % 2 === 0 ? 'bounce' : 'pan-right') as NgoziCameraMove,
        animationTheme: theme,
        motionPreset: defaultMotionForTheme(theme, type, idx),
        visualProp: spokenProp,
        realDurationSec: null,
        audioSource: 'none' as const
      },
      lessonContext,
      isPhonics
    );
  });

  return ensureLessonMeetsTargetDuration(baseLines, topicHint || rawScript, targetMinutes, theme);
}

function normalizeParsedLines(
  parsed: any[],
  themeFallback: NgoziAnimationTheme,
  lessonContext = ''
): NgoziLessonLine[] {
  const validThemes: NgoziAnimationTheme[] = [
    'phonics_classroom',
    'counting_garden',
    'space_galaxy',
    'animal_safari',
    'rainbow_colors',
    'shapes_world',
    'ocean_adventure'
  ];
  const validMotions: NgoziMotionPreset[] = [
    '3d_flip_pop',
    'orbit_float',
    'elastic_drop',
    'rainbow_arc',
    'confetti_burst',
    'spotlight_zoom',
    'wave_sway'
  ];
  const fullContext = `${lessonContext} ${parsed.map(p => String(p?.narrationText || '')).join(' ')}`;
  const isPhonics = isPhonicsTopicOrScript(fullContext);

  return parsed.map((item: any, idx: number) => {
    const type: NgoziLineType = ['intro', 'letter_sound', 'word_blend', 'question', 'practice', 'outro'].includes(item.type)
      ? item.type
      : 'practice';
    const narrationText = String(item.narrationText || '').trim();
    const ttsInputText = sanitizePurePhonicsTtsText(String(item.ttsInputText || narrationText).trim());
    const animationTheme: NgoziAnimationTheme = validThemes.includes(item.animationTheme)
      ? item.animationTheme
      : themeFallback;
    const motionPreset: NgoziMotionPreset = validMotions.includes(item.motionPreset)
      ? item.motionPreset
      : defaultMotionForTheme(animationTheme, type, idx);

    const inferredSec = inferSectionForLine(type, idx, parsed.length);
    const parsedSecNum = Number(item.sectionNumber);
    const sectionNumber = Number.isFinite(parsedSecNum) && parsedSecNum >= 1 && parsedSecNum <= 6
      ? Math.round(parsedSecNum)
      : inferredSec.sectionNumber;
    const sectionTitle = item.sectionTitle ? String(item.sectionTitle).trim() : inferredSec.sectionTitle;

    const spokenProp = inferVisualPropFromText(narrationText);
    const rawProp = item.visualProp ? String(item.visualProp).toLowerCase().trim() : '';
    const visualProp = spokenProp !== 'star' ? spokenProp : rawProp || 'star';

    return alignSceneWithNarration(
      {
        id: `line_${Date.now()}_${idx}`,
        sceneIndex: idx + 1,
        sectionNumber,
        sectionTitle,
        type,
        narrationText,
        ttsInputText,
        targetLetter: item.targetLetter ? String(item.targetLetter).toUpperCase().slice(0, 1) : undefined,
        phonicsSound: item.phonicsSound ? `/${String(item.phonicsSound).replace(/\//g, '').trim()}/` : undefined,
        exampleWord: item.exampleWord ? String(item.exampleWord).trim() : undefined,
        displayBadge: item.displayBadge ? String(item.displayBadge).trim().slice(0, 12) : undefined,
        highlightFirstLetter: Boolean(item.highlightFirstLetter ?? Boolean(item.exampleWord && item.targetLetter)),
        sfx: ['none', 'pop', 'sparkle', 'whoosh', 'ding'].includes(item.sfx)
          ? item.sfx
          : type === 'question'
          ? 'pop'
          : type === 'intro' || type === 'outro'
          ? 'sparkle'
          : 'whoosh',
        pauseAfterSec:
          type === 'question'
            ? Math.max(3, Number(item.pauseAfterSec || 3))
            : Math.max(0, Number(item.pauseAfterSec || 0)),
        revealTextAfterPause: item.revealTextAfterPause ? String(item.revealTextAfterPause) : undefined,
        cameraMove: ['zoom-in', 'pan-left', 'pan-right', 'bounce', 'steady'].includes(item.cameraMove)
          ? item.cameraMove
          : 'zoom-in',
        animationTheme,
        motionPreset,
        visualProp,
        realDurationSec: null,
        audioSource: 'none'
      },
      fullContext,
      isPhonics
    );
  });
}

function buildTopicObjectBank(topicText: string, theme: NgoziAnimationTheme): Array<{
  word: string;
  prop: string;
  letter?: string;
  sound?: string;
  badge?: string;
  fact: string;
}> {
  const t = topicText.toLowerCase();
  const phonicsAllowed = isPhonicsTopicOrScript(topicText);

  if (/\b(hero|heroes|friend|friends|friendship|kind|kindness|share|sharing|help|helping|helpful|care|caring|respect|manners|honest|brave|teamwork)\b/.test(t)) {
    return [
      { word: 'Hero', prop: 'hero', fact: 'A real everyday hero uses kind words and helps anyone in need!' },
      { word: 'Friend', prop: 'friend', fact: 'A good friend listens closely, takes turns, and includes everyone in play!' },
      { word: 'Heart', prop: 'heart', fact: 'Showing care from the heart makes our friends feel safe and happy!' },
      { word: 'Smile', prop: 'smile', fact: 'Sharing a warm friendly smile brightens a classmate’s whole day right away!' },
      { word: 'Trophy', prop: 'trophy', fact: 'When we help friends and tell the truth, kindness wins every time!' },
      { word: 'Star', prop: 'star', fact: 'Every helpful, caring choice makes you shine like a bright star!' }
    ];
  }

  if (/\b(car|ship|boat|train|airplane|vehicle|transport|travel)\b/.test(t)) {
    return [
      { word: 'Car', prop: 'car', ...(phonicsAllowed ? { letter: 'C', sound: '/k/' } : { badge: 'CAR' }), fact: 'Look at this bright red car zooming smoothly on four spinning wheels!' },
      { word: 'Ship', prop: 'ship', ...(phonicsAllowed ? { letter: 'S', sound: '/s/' } : { badge: 'SHIP' }), fact: 'Watch the tall white ship sail across the sparkling blue ocean waves!' },
      { word: 'Train', prop: 'train', ...(phonicsAllowed ? { letter: 'T', sound: '/t/' } : { badge: 'TRAIN' }), fact: 'Choo-choo! Here comes the steam train puffing white clouds down the track!' },
      { word: 'Airplane', prop: 'airplane', ...(phonicsAllowed ? { letter: 'A', sound: '/a/' } : { badge: 'PLANE' }), fact: 'Look up high! The silver airplane spreads wide wings past fluffy clouds!' },
      { word: 'Bus', prop: 'bus', ...(phonicsAllowed ? { letter: 'B', sound: '/b/' } : { badge: 'BUS' }), fact: 'Here rolls the bright yellow school bus taking happy friends to class!' },
      { word: 'Bicycle', prop: 'bicycle', ...(phonicsAllowed ? { letter: 'B', sound: '/b/' } : { badge: 'BIKE' }), fact: 'Pedal, pedal! A fast two-wheel bicycle rolls happily in the sunshine!' }
    ];
  }
  if (theme === 'space_galaxy') {
    return [
      { word: 'Rocket', prop: 'rocket', badge: 'ROCKET', fact: 'Three, two, one, blast off! Watch our shiny space rocket zoom upward!' },
      { word: 'Earth', prop: 'planet', badge: 'EARTH', fact: 'Look at planet Earth spinning in space with blue oceans and green land!' },
      { word: 'Moon', prop: 'moon', badge: 'MOON', fact: 'High in the velvet sky glows the silver moon shining very softly!' },
      { word: 'Sun', prop: 'sun', badge: 'SUN', fact: 'At the center shines the bright golden Sun warming every single planet!' }
    ];
  }
  if (theme === 'ocean_adventure') {
    return [
      { word: 'Ship', prop: 'ship', badge: 'SHIP', fact: 'Up on the turquoise waves glides a sturdy ship catching ocean breezes!' },
      { word: 'Whale', prop: 'whale', badge: 'WHALE', fact: 'Down below swims a friendly blue whale splashing happily with its tail!' },
      { word: 'Fish', prop: '3 fish', badge: '3', fact: 'Count three colorful little fish swimming together around the coral garden!' },
      { word: 'Boat', prop: 'boat', badge: 'BOAT', fact: 'Our little wooden boat bobs gently while white seagulls soar up high!' }
    ];
  }
  if (theme === 'counting_garden') {
    return [
      { word: 'Apple', prop: '2 apple', badge: '2', fact: 'Let us count two crunchy red apples growing in the garden: one, two!' },
      { word: 'Car', prop: '3 car', badge: '3', fact: 'Beep beep! Count three shiny red cars lined up: one, two, three!' },
      { word: 'Tree', prop: '4 tree', badge: '4', fact: 'Count four leafy green trees standing tall: one, two, three, four!' },
      { word: 'Star', prop: '5 star', badge: '5', fact: 'Look at five golden stars twinkling brightly: one, two, three, four, five!' }
    ];
  }
  if (theme === 'animal_safari') {
    return [
      { word: 'Elephant', prop: 'elephant', ...(phonicsAllowed ? { letter: 'E', sound: '/e/' } : {}), fact: 'Stomp, stomp! Meet the gray elephant waving his long trunk and big ears!' },
      { word: 'Lion', prop: 'lion', ...(phonicsAllowed ? { letter: 'L', sound: '/l/' } : {}), fact: 'Look at the friendly golden lion smiling warmly in the sunny savanna!' },
      { word: 'Bird', prop: 'bird', ...(phonicsAllowed ? { letter: 'B', sound: '/b/' } : {}), fact: 'Tweet, tweet! A cheerful blue bird flaps both wings above green trees!' },
      { word: 'Butterfly', prop: 'butterfly', ...(phonicsAllowed ? { letter: 'B', sound: '/b/' } : {}), fact: 'Flutter, flutter! Watch the colorful butterfly dance softly near bright flowers!' }
    ];
  }
  if (theme === 'shapes_world') {
    return [
      { word: 'Circle', prop: 'circle', badge: 'CIRCLE', fact: 'A round circle has zero corners, just like the glowing sun or ball!' },
      { word: 'Square', prop: 'square', badge: 'SQUARE', fact: 'A neat square has four equal straight sides, just like a cozy window!' },
      { word: 'Triangle', prop: 'triangle', badge: 'TRIANGLE', fact: 'A pointy triangle has three crisp sides, just like a house roof!' },
      { word: 'Star', prop: 'star', badge: 'STAR', fact: 'A sparkling five-point star shines brightly whenever little learners try hard!' }
    ];
  }
  if (theme === 'rainbow_colors') {
    return [
      { word: 'Apple', prop: 'apple', badge: 'RED', fact: 'Red is bright and bold! Look at a juicy red apple and car!' },
      { word: 'Sun', prop: 'sun', badge: 'YELLOW', fact: 'Yellow glows like warm sunshine and cheerful little ducks on a pond!' },
      { word: 'Ship', prop: 'ship', badge: 'BLUE', fact: 'Blue shimmers like the deep ocean where tall ships sail with pride!' },
      { word: 'Tree', prop: 'tree', badge: 'GREEN', fact: 'Green grows in tall leafy trees and cool grass beside our house!' }
    ];
  }

  // Strictly match phonics letter requested if phonics mode is active
  if (phonicsAllowed) {
    const letterReq = topicText.match(/\bletter\s+([A-Z])\b/i)?.[1]?.toUpperCase() ||
      topicText.match(/\/([a-z])\//i)?.[1]?.toUpperCase() ||
      'H';
    const guide = PURE_PHONICS_GUIDE[letterReq] || PURE_PHONICS_GUIDE.H;
    const exProp = inferVisualPropFromText(guide.example);
    return [
      {
        word: guide.example,
        prop: exProp,
        letter: letterReq,
        sound: guide.sound,
        fact: `Look closely at big ${letterReq} and little ${letterReq.toLowerCase()}! ${letterReq} says ${guide.sound}, just like ${guide.example}!`
      },
      {
        word: guide.example,
        prop: exProp,
        letter: letterReq,
        sound: guide.sound,
        fact: `Say the pure sound ${guide.sound} together slowly and point to ${guide.example}!`
      }
    ];
  }

  // Generic topic-faithful reflection bank (NEVER injects unrelated Car/House/H/Phonics!)
  const cleanLabel = topicText.split(/\n/)[0].replace(/[^a-zA-Z0-9\s'-]/g, ' ').trim().split(/\s+/).slice(0, 5).join(' ') || 'this lesson';
  const inferredProp = inferVisualPropFromText(topicText);
  const propWord = cleanPropTitle(inferredProp) || 'Star';
  return [
    {
      word: propWord,
      prop: inferredProp,
      fact: `Let us practice what we just learned about ${cleanLabel} step by step together!`
    },
    {
      word: 'Book',
      prop: 'book',
      fact: `Open your mind like a storybook and remember the big idea from ${cleanLabel}!`
    },
    {
      word: 'Smile',
      prop: 'smile',
      fact: `Give a big happy smile and tell a grown-up one fun fact about ${cleanLabel}!`
    },
    {
      word: 'Star',
      prop: 'star',
      fact: `You are shining like a bright star as we review ${cleanLabel} together!`
    }
  ];
}

export function ensureLessonMeetsTargetDuration(
  inputLines: NgoziLessonLine[],
  topicHint: string,
  targetMinutes: NgoziTargetMinutes,
  themeFallback?: NgoziAnimationTheme
): NgoziLessonLine[] {
  const fullContext = `${topicHint} ${inputLines.map(w => w.narrationText).join(' ')}`;
  const isPhonics = isPhonicsTopicOrScript(fullContext);
  const theme = themeFallback || inputLines[0]?.animationTheme || inferAnimationThemeFromText(fullContext);
  const spec = NGOZI_DURATION_SPECS[targetMinutes];

  // Ensure every incoming line is strictly aligned with its own narration before measuring
  const alignedInput = inputLines.map(l => alignSceneWithNarration(l, fullContext, isPhonics));
  const currentTimeline = computeRealTimeline(alignedInput);

  // If already near target duration (90%–106%), ensure section tags are populated cleanly and return
  if (
    alignedInput.length >= 4 &&
    currentTimeline.totalDurationSec >= spec.targetSec * 0.9 &&
    currentTimeline.totalDurationSec <= spec.targetSec * 1.06
  ) {
    return alignedInput.map((l, idx) => {
      const sec = inferSectionForLine(l.type, idx, alignedInput.length);
      return {
        ...l,
        sceneIndex: idx + 1,
        sectionNumber: l.sectionNumber || sec.sectionNumber,
        sectionTitle: l.sectionTitle || sec.sectionTitle
      };
    });
  }

  // Otherwise preserve any existing intro/core/outro lines while expanding structured Section 2/3/4 teaching scenes
  // strictly within the SAME lesson topic so runtime hits 60s / 120s / 180s cleanly.
  const work = [...alignedInput];
  const bank = buildTopicObjectBank(fullContext, theme);

  const outroIdx = work.findIndex(l => l.type === 'outro');
  const outroLine = outroIdx >= 0 ? work.splice(outroIdx, 1)[0] : null;
  if (work.length === 0) {
    work.push(
      alignSceneWithNarration(
        {
          id: `line_intro_${Date.now()}`,
          sceneIndex: 1,
          sectionNumber: 1,
          sectionTitle: NGOZI_DEFAULT_SECTIONS[0].sectionTitle,
          type: 'intro',
          narrationText: `Hello little learners! Welcome to ${NGOZI_BRAND_NAME}! Today we are exploring ${topicHint || 'an exciting lesson'}!`,
          ttsInputText: `Hello little learners! Welcome to ${NGOZI_BRAND_NAME}! Today we are exploring ${topicHint || 'an exciting lesson'}!`,
          sfx: 'sparkle',
          pauseAfterSec: 0,
          cameraMove: 'zoom-in',
          animationTheme: theme,
          motionPreset: '3d_flip_pop',
          visualProp: bank[0]?.prop || 'star',
          realDurationSec: null,
          audioSource: 'none'
        },
        fullContext,
        isPhonics
      )
    );
  }

  const finalOutro: NgoziLessonLine =
    outroLine ||
    alignSceneWithNarration(
      {
        id: `line_outro_${Date.now()}`,
        sceneIndex: work.length + 1,
        sectionNumber: 4,
        sectionTitle: NGOZI_DEFAULT_SECTIONS[3].sectionTitle,
        type: 'outro',
        narrationText: `Amazing work today, little learners! Remember our motto: ${NGOZI_BRAND_TAGLINE} with ${NGOZI_BRAND_NAME}!`,
        ttsInputText: `Amazing work today, little learners! Remember our motto: Read, speak, learn, grow with ${NGOZI_BRAND_NAME}!`,
        sfx: 'ding',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in',
        animationTheme: theme,
        motionPreset: 'confetti_burst',
        visualProp: bank[0]?.prop || 'star',
        realDurationSec: null,
        audioSource: 'none'
      },
      fullContext,
      isPhonics
    );

  let cursorBank = 0;
  let safety = 0;
  while (safety < 28) {
    safety += 1;
    const estTotal = computeRealTimeline([...work, finalOutro]).totalDurationSec;
    const remaining = spec.targetSec - estTotal;
    if (remaining <= 3.2) break;

    const item = bank[cursorBank % bank.length];
    const shouldAddQuestion =
      remaining >= 9.5 &&
      (cursorBank % 4 === 2 || (cursorBank === 1 && targetMinutes === 1));

    if (shouldAddQuestion) {
      const questionText =
        remaining >= 12.5
          ? `Your turn, superstar! Point to the ${item.word} on your screen and say ${item.word} out loud right now!`
          : `Your turn! Can you find and say ${item.word} out loud now?`;
      work.push(
        alignSceneWithNarration(
          {
            id: `line_exp_q_${Date.now()}_${cursorBank}`,
            sceneIndex: work.length + 1,
            sectionNumber: 4,
            sectionTitle: NGOZI_DEFAULT_SECTIONS[3].sectionTitle,
            type: 'question',
            narrationText: questionText,
            ttsInputText: questionText,
            targetLetter: isPhonics ? item.letter : undefined,
            phonicsSound: isPhonics ? item.sound : undefined,
            exampleWord: item.word,
            displayBadge: item.badge,
            highlightFirstLetter: Boolean(isPhonics && item.letter),
            sfx: 'pop',
            pauseAfterSec: 3,
            revealTextAfterPause: `Yes! ${item.word}! Superstar job!`,
            cameraMove: 'zoom-in',
            animationTheme: theme,
            motionPreset: defaultMotionForTheme(theme, 'question', cursorBank),
            visualProp: item.prop,
            realDurationSec: null,
            audioSource: 'none'
          },
          fullContext,
          isPhonics
        )
      );
    } else {
      const secNum = work.length < 3 ? 2 : 3;
      const secTitle = NGOZI_DEFAULT_SECTIONS[secNum - 1].sectionTitle;
      const lineText =
        remaining >= 11
          ? `${item.fact} Say ${item.word} together: ${item.word}!`
          : remaining >= 6.5
          ? item.fact
          : `Look closely at the ${item.word}! Say ${item.word}!`;
      work.push(
        alignSceneWithNarration(
          {
            id: `line_exp_${Date.now()}_${cursorBank}`,
            sceneIndex: work.length + 1,
            sectionNumber: secNum,
            sectionTitle: secTitle,
            type: cursorBank % 2 === 0 ? 'word_blend' : 'practice',
            narrationText: lineText,
            ttsInputText: sanitizePurePhonicsTtsText(lineText),
            targetLetter: isPhonics ? item.letter : undefined,
            phonicsSound: isPhonics ? item.sound : undefined,
            exampleWord: item.word,
            displayBadge: item.badge,
            highlightFirstLetter: Boolean(isPhonics && item.letter),
            sfx: cursorBank % 2 === 0 ? 'whoosh' : 'sparkle',
            pauseAfterSec: 0,
            cameraMove: cursorBank % 2 === 0 ? 'pan-right' : 'bounce',
            animationTheme: theme,
            motionPreset: defaultMotionForTheme(theme, 'practice', cursorBank),
            visualProp: item.prop,
            realDurationSec: null,
            audioSource: 'none'
          },
          fullContext,
          isPhonics
        )
      );
    }
    cursorBank += 1;
  }

  const assembled = [...work, finalOutro];
  // Sort non-intro/non-outro scenes softly so Section 1 -> Section 2 -> Section 3 -> Section 4 flow monotonically
  const intro = assembled[0];
  const outro = assembled[assembled.length - 1];
  const middle = assembled.slice(1, -1).sort((a, b) => (a.sectionNumber || 2) - (b.sectionNumber || 2));
  const ordered = assembled.length >= 2 ? [intro, ...middle, outro] : assembled;

  const tagged = ordered.map((l, idx) => {
    const inferred = inferSectionForLine(l.type, idx, ordered.length);
    return alignSceneWithNarration(
      {
        ...l,
        sceneIndex: idx + 1,
        sectionNumber: l.sectionNumber || inferred.sectionNumber,
        sectionTitle: l.sectionTitle || inferred.sectionTitle
      },
      fullContext,
      isPhonics
    );
  });

  // Gentle beat calibration (+0.3s to +1.2s per scene if slightly under target, never pushing > +2s over)
  const taggedDur = computeRealTimeline(tagged).totalDurationSec;
  if (taggedDur < spec.targetSec - 2.5 || taggedDur > spec.targetSec + 3) {
    return calibratePausesToTargetDuration(tagged, targetMinutes);
  }
  return tagged;
}

export function calibratePausesToTargetDuration(
  lines: NgoziLessonLine[],
  targetMinutes: NgoziTargetMinutes
): NgoziLessonLine[] {
  const targetSec = targetMinutes * 60;
  const tl = computeRealTimeline(lines);
  const diff = Number((targetSec - tl.totalDurationSec).toFixed(2));
  if (Math.abs(diff) <= 1.2 || lines.length === 0) return lines;

  if (diff > 0) {
    // Distribute gentle 0.5s–2.0s breathing/exploration beats across non-intro scenes (keeping question >= 3s)
    const adjustableIndices = lines
      .map((l, i) => (l.type !== 'intro' ? i : -1))
      .filter(i => i >= 0);
    if (adjustableIndices.length === 0) return lines;
    const addPerScene = Math.min(2.5, Number((diff / adjustableIndices.length).toFixed(2)));
    let remaining = diff;
    return lines.map((l, idx) => {
      if (l.type === 'intro' || remaining <= 0.1) return l;
      const bump = Math.min(remaining, addPerScene);
      remaining = Number((remaining - bump).toFixed(2));
      const basePause = l.type === 'question' ? Math.max(3, l.pauseAfterSec) : l.pauseAfterSec;
      return { ...l, pauseAfterSec: Number((basePause + bump).toFixed(2)) };
    });
  } else {
    // Reduce optional non-question pauses first, never dropping question pause below 3s
    let excess = Math.abs(diff);
    return lines.map(l => {
      if (excess <= 0.1) return l;
      const floor = l.type === 'question' ? 3 : 0;
      const reducible = Math.max(0, l.pauseAfterSec - floor);
      if (reducible <= 0) return l;
      const cut = Math.min(excess, reducible);
      excess = Number((excess - cut).toFixed(2));
      return { ...l, pauseAfterSec: Number((l.pauseAfterSec - cut).toFixed(2)) };
    });
  }
}

export async function splitScriptWithGemini(
  rawScript: string,
  topicHint?: string,
  targetMinutes: NgoziTargetMinutes = 1
): Promise<NgoziLessonLine[]> {
  const fullContext = `${topicHint || ''} ${rawScript}`;
  const inferredTheme = inferAnimationThemeFromText(fullContext);
  const spec = NGOZI_DURATION_SPECS[targetMinutes];
  const isPhonics = isPhonicsTopicOrScript(fullContext);

  const prompt = `You are an expert children's educational video director for "${NGOZI_BRAND_NAME}" (Tagline: "${NGOZI_BRAND_TAGLINE}", ages 4-7).
Transform/split the provided script or topic into a 100% cohesive, single-topic ${targetMinutes}-MINUTE (${spec.targetSec} SECONDS total runtime) animated lesson video.

CRITICAL STRICT TOPIC & SCENE ALIGNMENT RULES:
1. STAY 100% ON THE SINGLE TOPIC/SCRIPT PROVIDED:
   - Every scene's narrationText, exampleWord, displayBadge, and visualProp MUST strictly match the provided topic/script!
   - NEVER inject unrelated words/objects (like "Car", "Hat", "House", "Ship") unless actually spoken in that scene!
   - ${isPhonics ? 'Phonics mode: display pure sounds as "/x/" and keep targetLetter matching the first letter of exampleWord.' : 'NON-PHONICS MODE: Leave targetLetter and phonicsSound NULL/OMITTED unless a line explicitly teaches an alphabet letter sound! Do NOT invent random letters like H or /h/.'}
2. EXACT SPOKEN-OBJECT PROPS:
   - Whenever narration mentions a concrete object (car, ship, boat, train, airplane, bus, bicycle, house, apple, cat, dog, star, heart, tree, flower, hat, ball, book, rocket, planet, sun, moon, rainbow, circle, square, triangle, lion, elephant, bird, butterfly, hero, friend, trophy, smile, or counts like "3 car", "4 apple"), set visualProp and exampleWord to THAT exact object spoken in that scene!
3. TARGET RUNTIME = ~${spec.targetSec} SECONDS (${targetMinutes} minute${targetMinutes > 1 ? 's' : ''}):
   - Write ${spec.sceneMin}–${spec.sceneMax} scenes totaling ${spec.wordMin}–${spec.wordMax} spoken words across all narrationText lines PLUS ${spec.questionCount} interactive "question" scenes (pauseAfterSec: 3 + revealTextAfterPause).
4. TEACH ALL 4 STRUCTURED SECTIONS:
   - sectionNumber 1: "Intro & Hook"
   - sectionNumber 2: "Core Concept"
   - sectionNumber 3: "Real-World Examples & Guided Practice"
   - sectionNumber 4: "Kid Question & Recap" (ends with "${NGOZI_BRAND_NAME}" and "${NGOZI_BRAND_TAGLINE}")

Return ONLY a valid JSON array of scene objects with keys:
sectionNumber (1|2|3|4), sectionTitle, type ("intro"|"letter_sound"|"word_blend"|"question"|"practice"|"outro"),
narrationText, ttsInputText, targetLetter (null unless phonics), phonicsSound (null unless phonics), exampleWord (word actually spoken in this scene, or null), displayBadge (optional short badge actually matching this scene, or null), highlightFirstLetter (boolean), sfx ("none"|"pop"|"sparkle"|"whoosh"|"ding"), pauseAfterSec (3 for question else 0), revealTextAfterPause (optional), cameraMove ("zoom-in"|"pan-left"|"pan-right"|"bounce"|"steady"), animationTheme ("${inferredTheme}" or better match), motionPreset ("3d_flip_pop"|"orbit_float"|"elastic_drop"|"rainbow_arc"|"confetti_burst"|"spotlight_zoom"|"wave_sway"), visualProp.

Target Duration: ${targetMinutes} minute (${spec.targetSec}s)
Topic/Script:
${topicHint ? `Topic: ${topicHint}\n` : ''}${rawScript}`;

  try {
    const res = await fetch('/api/gemini/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json'
        }
      })
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.text) {
      return parseScriptLocally(rawScript, topicHint, targetMinutes);
    }

    const cleaned = String(data.text)
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return parseScriptLocally(rawScript, topicHint, targetMinutes);
    }

    const normalized = normalizeParsedLines(parsed, inferredTheme, fullContext);
    return ensureLessonMeetsTargetDuration(normalized, fullContext, targetMinutes, inferredTheme);
  } catch {
    return parseScriptLocally(rawScript, topicHint, targetMinutes);
  }
}

export async function generateLessonScriptWithGemini(
  topicInput?: string,
  targetMinutes: NgoziTargetMinutes = 1
): Promise<{
  title: string;
  rawScript: string;
  animationTheme: NgoziAnimationTheme;
  targetMinutes: NgoziTargetMinutes;
  lines: NgoziLessonLine[];
}> {
  const cleanTopic =
    (topicInput || '').trim() ||
    'Choose a fun, cohesive early-learning topic for ages 4–7 (such as Being a Hero & Good Friend; Vehicles like Car, Ship & Train; Counting 1 to 5; Space Planets; Safari Animals; or Phonics)';

  const inferredTheme = inferAnimationThemeFromText(cleanTopic);
  const spec = NGOZI_DURATION_SPECS[targetMinutes];
  const isPhonics = isPhonicsTopicOrScript(cleanTopic);

  const prompt = `You are Teacher Ngozi's creative children's curriculum writer & 3D motion director for "${NGOZI_BRAND_NAME}" (Tagline: "${NGOZI_BRAND_TAGLINE}", audience ages 4–7).
Write a complete, single-topic, cohesive 4-section ${targetMinutes}-MINUTE (${spec.targetSec} SECONDS total runtime) children's lesson from scratch on the topic below.

Topic Request: "${cleanTopic}"
Target Runtime: ${targetMinutes} minute (${spec.targetSec} seconds)

CRITICAL STRICT ALIGNMENT & TIMING RULES:
1. 100% TOPIC COHESION: Every single scene (narrationText, exampleWord, displayBadge, visualProp) MUST stay strictly about "${cleanTopic}". NEVER mix unrelated objects (like Car or House or H / /h/) unless they belong to "${cleanTopic}".
   - ${isPhonics ? 'Phonics mode: show pure sounds as "/x/" and never use "buh"/"huh" in ttsInputText.' : 'NON-PHONICS LESSON: Do NOT include targetLetter or phonicsSound (leave them null/omitted) unless the topic is specifically about letters/phonics!'}
2. EXACT SPOKEN-OBJECT VISUALS: Whenever a scene's narration speaks of a concrete object (car, ship, boat, train, airplane, bus, bicycle, house, apple, cat, dog, star, heart, tree, flower, hat, ball, book, rocket, planet, sun, moon, rainbow, circle, square, triangle, lion, elephant, bird, butterfly, hero, friend, trophy, smile, or counts like "3 car", "4 apple"), set visualProp and exampleWord strictly to THAT spoken object!
3. EXACT DURATION BUDGET (~${spec.targetSec} SECONDS):
   - Write ${spec.sceneMin} to ${spec.sceneMax} scenes totaling ${spec.wordMin}–${spec.wordMax} spoken words at ~126 words per minute, INCLUDING ${spec.questionCount} interactive "question" scenes (pauseAfterSec: 3 + revealTextAfterPause).
4. TEACH ALL 4 STRUCTURED SECTIONS:
   - Section 1 ("Intro & Hook"): Welcome to "${NGOZI_BRAND_NAME}" and introduce "${cleanTopic}".
   - Section 2 ("Core Concept"): Teach the core idea clearly.
   - Section 3 ("Real-World Examples & Guided Practice"): Concrete examples and kid call-and-response strictly about "${cleanTopic}".
   - Section 4 ("Kid Question & Recap"): Interactive 3-second kid question + joyful recap + "${NGOZI_BRAND_NAME}" and "${NGOZI_BRAND_TAGLINE}" outro.
5. Pick ONE matching "animationTheme": "phonics_classroom" | "counting_garden" | "space_galaxy" | "animal_safari" | "rainbow_colors" | "shapes_world" | "ocean_adventure".

Return ONLY valid JSON object:
{
  "title": "Short cohesive title matching the topic",
  "animationTheme": "...",
  "rawScript": "Line 1\\nLine 2\\n...",
  "scenes": [
    {
      "sectionNumber": 1,
      "sectionTitle": "Intro & Hook",
      "type": "intro" | "letter_sound" | "word_blend" | "question" | "practice" | "outro",
      "narrationText": "...",
      "ttsInputText": "...",
      "targetLetter": null,
      "phonicsSound": null,
      "exampleWord": "optional word spoken in this scene",
      "displayBadge": "optional short badge matching this scene",
      "highlightFirstLetter": false,
      "sfx": "sparkle" | "pop" | "whoosh" | "ding",
      "pauseAfterSec": 0,
      "revealTextAfterPause": "optional reveal",
      "cameraMove": "zoom-in" | "bounce" | "pan-right" | "pan-left",
      "motionPreset": "3d_flip_pop" | "orbit_float" | "elastic_drop" | "rainbow_arc" | "confetti_burst" | "spotlight_zoom" | "wave_sway",
      "visualProp": "..."
    }
  ]
}`;

  try {
    const res = await fetch('/api/gemini/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json'
        }
      })
    });
    const data = await res.json();
    if (res.ok && data.ok && data.text) {
      const cleaned = String(data.text)
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      const validTheme: NgoziAnimationTheme = NGOZI_ANIMATION_THEMES.some(t => t.id === parsed?.animationTheme)
        ? parsed.animationTheme
        : inferredTheme;
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        const normalized = normalizeParsedLines(parsed.scenes, validTheme, cleanTopic);
        const lines = ensureLessonMeetsTargetDuration(normalized, cleanTopic, targetMinutes, validTheme);
        const rawScript = lines.map(l => l.narrationText).join('\n');
        return {
          title: String(parsed.title || cleanTopic).slice(0, 70),
          rawScript,
          animationTheme: validTheme,
          targetMinutes,
          lines
        };
      }
    }
  } catch {}

  // Deterministic multi-section scaled fallback strictly staying on cleanTopic
  const bank = buildTopicObjectBank(cleanTopic, inferredTheme);
  const seedLines: NgoziLessonLine[] = [
    alignSceneWithNarration(
      {
        id: `line_fb_intro_${Date.now()}`,
        sceneIndex: 1,
        sectionNumber: 1,
        sectionTitle: NGOZI_DEFAULT_SECTIONS[0].sectionTitle,
        type: 'intro',
        narrationText: `Hello little learners! Welcome to ${NGOZI_BRAND_NAME}! Today we are learning all about ${cleanTopic}!`,
        ttsInputText: `Hello little learners! Welcome to ${NGOZI_BRAND_NAME}! Today we are learning all about ${cleanTopic}!`,
        sfx: 'sparkle',
        pauseAfterSec: 0,
        cameraMove: 'zoom-in',
        animationTheme: inferredTheme,
        motionPreset: '3d_flip_pop',
        visualProp: bank[0]?.prop || 'star',
        realDurationSec: null,
        audioSource: 'none'
      },
      cleanTopic,
      isPhonics
    ),
    alignSceneWithNarration(
      {
        id: `line_fb_core_${Date.now()}`,
        sceneIndex: 2,
        sectionNumber: 2,
        sectionTitle: NGOZI_DEFAULT_SECTIONS[1].sectionTitle,
        type: isPhonics && bank[0]?.letter ? 'letter_sound' : 'practice',
        narrationText: bank[0]?.fact || `Let us explore the key idea of ${cleanTopic} together with bright eyes and listening ears!`,
        ttsInputText: sanitizePurePhonicsTtsText(bank[0]?.fact || `Let us explore ${cleanTopic} together!`),
        targetLetter: isPhonics ? bank[0]?.letter : undefined,
        phonicsSound: isPhonics ? bank[0]?.sound : undefined,
        exampleWord: bank[0]?.word,
        displayBadge: bank[0]?.badge,
        highlightFirstLetter: Boolean(isPhonics && bank[0]?.letter),
        sfx: 'pop',
        pauseAfterSec: 0,
        cameraMove: 'bounce',
        animationTheme: inferredTheme,
        motionPreset: defaultMotionForTheme(inferredTheme, 'practice', 1),
        visualProp: bank[0]?.prop || 'star',
        realDurationSec: null,
        audioSource: 'none'
      },
      cleanTopic,
      isPhonics
    )
  ];
  const lines = ensureLessonMeetsTargetDuration(seedLines, cleanTopic, targetMinutes, inferredTheme);
  const fallbackScript = lines.map(l => l.narrationText).join('\n');
  return {
    title: cleanTopic.slice(0, 60) || STARTER_LESSONS[0].title,
    rawScript: fallbackScript,
    animationTheme: inferredTheme,
    targetMinutes,
    lines
  };
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function decodeAudioBase64ToBuffer(
  base64: string,
  audioCtx?: AudioContext
): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  const ctx = audioCtx || new Ctx();
  const shouldClose = !audioCtx;
  try {
    const ab = base64ToArrayBuffer(base64);
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    return decoded;
  } finally {
    if (shouldClose) {
      ctx.close().catch(() => {});
    }
  }
}

export async function synthesizeNgoziLineVoice(
  line: NgoziLessonLine,
  voiceName: string,
  speechStyle: string
): Promise<{
  ok: true;
  audioBase64: string;
  audioBuffer: AudioBuffer;
  realDurationSec: number;
  voiceUsed: string;
} | {
  ok: false;
  error: string;
  errorCode: 'quota' | 'config' | 'network';
}> {
  const spokenText = (line.ttsInputText || line.narrationText || '').trim();
  if (!spokenText) {
    return { ok: false, error: 'Narration text is empty.', errorCode: 'config' };
  }

  try {
    const res = await fetch('/api/audio/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: spokenText,
        voice: voiceName,
        speed: 1.0,
        speechStyle
      })
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: String(data?.error || 'Gemini TTS service returned an error.').slice(0, 180),
        errorCode: res.status === 429 ? 'quota' : 'network'
      };
    }

    // Honesty rule: if Gemini TTS is unavailable and server fell back to browser-speech with empty audio, return clean concise message
    if (data.audio_format !== 'wav' || !data.audio_base64) {
      const rawErr = String(data.tts_error || '');
      const isQuota =
        data.tts_error_code === 'QUOTA_EXCEEDED' ||
        rawErr.includes('429') ||
        rawErr.includes('RESOURCE_EXHAUSTED') ||
        /quota/i.test(rawErr);
      if (isQuota) {
        return {
          ok: false,
          errorCode: 'quota',
          error:
            'Gemini TTS quota reached (429). Use Browser Voice Preview to listen now, or upload WAV/MP3 audio clips per scene for MP4/WebM export.'
        };
      }
      const cleanSummary =
        rawErr.trim().startsWith('{') || rawErr.length > 200
          ? 'Gemini TTS did not return audio right now. Try again shortly or upload a WAV/MP3 clip.'
          : rawErr || 'Gemini TTS did not return a WAV audio clip. Upload a recorded WAV/MP3 clip or check GEMINI_API_KEY.';
      return {
        ok: false,
        errorCode: data.tts_error_code === 'KEY_ERROR' ? 'config' : 'network',
        error: cleanSummary
      };
    }

    const audioBuffer = await decodeAudioBase64ToBuffer(data.audio_base64);
    const realDurationSec = Number(audioBuffer.duration.toFixed(3));
    if (!Number.isFinite(realDurationSec) || realDurationSec <= 0) {
      return { ok: false, error: 'Decoded audio clip had zero duration.', errorCode: 'network' };
    }

    return {
      ok: true,
      audioBase64: data.audio_base64,
      audioBuffer,
      realDurationSec,
      voiceUsed: data.voice || voiceName
    };
  } catch (err: any) {
    return {
      ok: false,
      errorCode: 'network',
      error: err?.message || 'Failed to synthesize voice clip with Gemini TTS.'
    };
  }
}

// ============================================================================
// INDEXEDDB PERSISTENCE FOR PHOTO, AUDIO CLIPS & PROJECT STATE
// ============================================================================
const DB_NAME = 'vixora_teacher_ngozi_lab_db';
const DB_VERSION = 1;
const STORE_NAME = 'ngozi_state';

function openNgoziDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveNgoziWorkspaceState(key: string, value: any): Promise<void> {
  try {
    const db = await openNgoziDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB save warning:', err);
  }
}

export async function loadNgoziWorkspaceState<T = any>(key: string): Promise<T | null> {
  try {
    const db = await openNgoziDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}
