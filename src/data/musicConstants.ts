import {
  AccompanimentId,
  InstrumentCategory,
  InstrumentId,
  KeySignatureId,
  Meter,
  RhythmSuggestion,
  SongProject,
} from '../types/music';

export interface KeySignatureInfo {
  id: KeySignatureId;
  name: string;
  mode: 'major' | 'minor';
  badge: string;
  mood: string;
  tonicPc: number; // 0=C .. 11=B
  tonicSolfege: '도' | '레' | '미' | '파' | '솔' | '라';
  /** Major root pitch class for reference */
  majorRootPc: number;
  scalePcs: number[];
  accidentals: { type: 'sharp' | 'flat'; count: number; staffSteps: number[] };
  /** Diatonic root MIDI notes (octave 3) for auto-accompaniment I - IV - V - I / i - iv - V - i */
  progressionRoots: number[];
  progressionQualities: ('maj' | 'min')[];
}

export const KEY_SIGNATURES: Record<KeySignatureId, KeySignatureInfo> = {
  C: {
    id: 'C',
    name: '다장조',
    mode: 'major',
    badge: '조표 없음',
    mood: '밝고 맑으며 씩씩한 느낌',
    tonicPc: 0,
    tonicSolfege: '도',
    majorRootPc: 0,
    scalePcs: [0, 2, 4, 5, 7, 9, 11],
    accidentals: { type: 'sharp', count: 0, staffSteps: [] },
    progressionRoots: [48, 53, 55, 48], // C3, F3, G3, C3
    progressionQualities: ['maj', 'maj', 'maj', 'maj'],
  },
  G: {
    id: 'G',
    name: '사장조',
    mode: 'major',
    badge: '♯ 1개 (파♯)',
    mood: '경쾌하고 활기찬 느낌',
    tonicPc: 7,
    tonicSolfege: '솔',
    majorRootPc: 7,
    scalePcs: [7, 9, 11, 0, 2, 4, 6],
    accidentals: { type: 'sharp', count: 1, staffSteps: [10] }, // F5 top line
    progressionRoots: [43, 48, 50, 43], // G2, C3, D3, G2
    progressionQualities: ['maj', 'maj', 'maj', 'maj'],
  },
  F: {
    id: 'F',
    name: '바장조',
    mode: 'major',
    badge: '♭ 1개 (시♭)',
    mood: '따뜻하고 포근한 느낌',
    tonicPc: 5,
    tonicSolfege: '파',
    majorRootPc: 5,
    scalePcs: [5, 7, 9, 10, 0, 2, 4],
    accidentals: { type: 'flat', count: 1, staffSteps: [6] }, // B4 middle line
    progressionRoots: [41, 46, 48, 41], // F2, Bb2, C3, F2
    progressionQualities: ['maj', 'maj', 'maj', 'maj'],
  },
  Am: {
    id: 'Am',
    name: '가단조',
    mode: 'minor',
    badge: '조표 없음',
    mood: '차분하고 서정적인 느낌',
    tonicPc: 9,
    tonicSolfege: '라',
    majorRootPc: 0,
    scalePcs: [9, 11, 0, 2, 4, 5, 7],
    accidentals: { type: 'sharp', count: 0, staffSteps: [] },
    progressionRoots: [45, 50, 52, 45], // A2, D3, E3, A2
    progressionQualities: ['min', 'min', 'maj', 'min'],
  },
  Em: {
    id: 'Em',
    name: '마단조',
    mode: 'minor',
    badge: '♯ 1개 (파♯)',
    mood: '신비롭고 깊은 느낌',
    tonicPc: 4,
    tonicSolfege: '미',
    majorRootPc: 7,
    scalePcs: [4, 6, 7, 9, 11, 0, 2],
    accidentals: { type: 'sharp', count: 1, staffSteps: [10] },
    progressionRoots: [40, 45, 47, 40], // E2, A2, B2, E2
    progressionQualities: ['min', 'min', 'maj', 'min'],
  },
  Dm: {
    id: 'Dm',
    name: '라단조',
    mode: 'minor',
    badge: '♭ 1개 (시♭)',
    mood: '잔잔하고 이야기 같은 느낌',
    tonicPc: 2,
    tonicSolfege: '레',
    majorRootPc: 5,
    scalePcs: [2, 4, 5, 7, 9, 10, 0],
    accidentals: { type: 'flat', count: 1, staffSteps: [6] },
    progressionRoots: [50, 43, 45, 50], // D3, G2, A2, D3
    progressionQualities: ['min', 'min', 'maj', 'min'],
  },
};

export interface InstrumentInfo {
  id: InstrumentId;
  name: string;
  category: InstrumentCategory;
  categoryLabel: string;
  layout: 'bars' | 'piano';
  barMaterial?: 'wood' | 'metal';
  gmProgram: number;
  description: string;
  emoji: string;
}

export const INSTRUMENTS: InstrumentInfo[] = [
  {
    id: 'xylophone',
    name: '실로폰',
    category: 'percussion',
    categoryLabel: '건반·타악기',
    layout: 'bars',
    barMaterial: 'wood',
    gmProgram: 13,
    description: '통통 튀는 따뜻한 나무 건반 소리',
    emoji: '🪵',
  },
  {
    id: 'metallophone',
    name: '철금',
    category: 'percussion',
    categoryLabel: '건반·타악기',
    layout: 'bars',
    barMaterial: 'metal',
    gmProgram: 11,
    description: '맑고 영롱하게 울리는 금속 건반',
    emoji: '✨',
  },
  {
    id: 'piano',
    name: '피아노',
    category: 'percussion',
    categoryLabel: '건반·타악기',
    layout: 'piano',
    gmProgram: 0,
    description: '또렷하고 풍부한 기본 건반 악기',
    emoji: '🎹',
  },
  {
    id: 'violin',
    name: '바이올린',
    category: 'strings',
    categoryLabel: '현악기',
    layout: 'piano',
    gmProgram: 40,
    description: '노래하듯 부드럽고 높은 현악기',
    emoji: '🎻',
  },
  {
    id: 'viola',
    name: '비올라',
    category: 'strings',
    categoryLabel: '현악기',
    layout: 'piano',
    gmProgram: 41,
    description: '포근하고 중후한 가운데 음역 현악기',
    emoji: '🎻',
  },
  {
    id: 'cello',
    name: '첼로',
    category: 'strings',
    categoryLabel: '현악기',
    layout: 'piano',
    gmProgram: 42,
    description: '깊고 따뜻한 저음의 감성 현악기',
    emoji: '🎻',
  },
  {
    id: 'contrabass',
    name: '콘트라베이스',
    category: 'strings',
    categoryLabel: '현악기',
    layout: 'piano',
    gmProgram: 43,
    description: '묵직하고 든든한 가장 낮은 현악기',
    emoji: '🎻',
  },
  {
    id: 'flute',
    name: '플루트',
    category: 'winds',
    categoryLabel: '관악기',
    layout: 'piano',
    gmProgram: 73,
    description: '바람처럼 맑고 청아한 목관 악기',
    emoji: '🪈',
  },
  {
    id: 'oboe',
    name: '오보에',
    category: 'winds',
    categoryLabel: '관악기',
    layout: 'piano',
    gmProgram: 68,
    description: '매력적이고 또렷한 겹리드 목관 악기',
    emoji: '🎶',
  },
  {
    id: 'clarinet',
    name: '클라리넷',
    category: 'winds',
    categoryLabel: '관악기',
    layout: 'piano',
    gmProgram: 71,
    description: '부드럽고 동글동글한 목관 악기',
    emoji: '🎷',
  },
  {
    id: 'recorder',
    name: '리코더',
    category: 'winds',
    categoryLabel: '관악기',
    layout: 'piano',
    gmProgram: 74,
    description: '학교 음악 시간에 친숙한 맑은 피리',
    emoji: '🪈',
  },
  {
    id: 'trumpet',
    name: '트럼펫',
    category: 'winds',
    categoryLabel: '관악기',
    layout: 'piano',
    gmProgram: 56,
    description: '씩씩하고 화려한 금관 악기',
    emoji: '🎺',
  },
  {
    id: 'guitar',
    name: '기타',
    category: 'plucked',
    categoryLabel: '발현악기',
    layout: 'piano',
    gmProgram: 24,
    description: '포근하게 줄을 튕기는 어쿠스틱 기타',
    emoji: '🎸',
  },
  {
    id: 'harp',
    name: '하프',
    category: 'plucked',
    categoryLabel: '발현악기',
    layout: 'piano',
    gmProgram: 46,
    description: '동화처럼 반짝이는 우아한 하프',
    emoji: '🪕',
  },
];

export const INSTRUMENT_MAP: Record<InstrumentId, InstrumentInfo> = INSTRUMENTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<InstrumentId, InstrumentInfo>
);

export interface AccompanimentInfo {
  id: AccompanimentId;
  name: string;
  description: string;
  emoji: string;
}

export const ACCOMPANIMENTS: AccompanimentInfo[] = [
  { id: 'none', name: '반주 없음', description: '내 멜로디만 또렷하게 들어요', emoji: '🎵' },
  { id: 'alberti', name: '알베르티 베이스', description: '모차르트풍 멜로디 맞춤 클래식 피아노 반주', emoji: '🎼' },
  { id: 'piano_arpeggio', name: '피아노 물결', description: '내 가락 화음에 맞춘 부드러운 아르페지오', emoji: '🎹' },
  { id: 'march', name: '씩씩한 행진곡', description: '쿵짝 쿵짝 신나는 리듬 반주', emoji: '🥁' },
  { id: 'waltz', name: '우아한 왈츠', description: '쿵-짝-짝 춤추듯 흐르는 하프·화음 반주', emoji: '💃' },
  { id: 'pop_bounce', name: '통통 팝 리듬', description: '밝고 경쾌한 통통 리듬과 기타 반주', emoji: '✨' },
  { id: 'warm_strings', name: '따뜻한 현악기', description: '포근하게 감싸 주는 오케스트라 화음', emoji: '🎻' },
];

export interface PlayableKey {
  midi: number;
  noteName: string; // e.g. 'G3', 'C4', 'F#4'
  isAccidental: boolean;
  naturalIndex?: number; // 0..15 for positioning
  betweenNatural?: number; // placed between naturalIndex and naturalIndex+1
  keyboardKey: string;
  koreanPitch: string; // 음이름 (사, 가, 나, 다, 라, 마, 바)
}

export const PLAYABLE_KEYS: PlayableKey[] = [
  { midi: 55, noteName: 'G3', isAccidental: false, naturalIndex: 0, keyboardKey: 'Z', koreanPitch: '사' },
  { midi: 56, noteName: 'G#3', isAccidental: true, betweenNatural: 0, keyboardKey: 'S', koreanPitch: '사♯' },
  { midi: 57, noteName: 'A3', isAccidental: false, naturalIndex: 1, keyboardKey: 'X', koreanPitch: '가' },
  { midi: 58, noteName: 'A#3', isAccidental: true, betweenNatural: 1, keyboardKey: 'D', koreanPitch: '가♯' },
  { midi: 59, noteName: 'B3', isAccidental: false, naturalIndex: 2, keyboardKey: 'C', koreanPitch: '나' },
  { midi: 60, noteName: 'C4', isAccidental: false, naturalIndex: 3, keyboardKey: 'V', koreanPitch: '다' },
  { midi: 61, noteName: 'C#4', isAccidental: true, betweenNatural: 3, keyboardKey: 'G', koreanPitch: '다♯' },
  { midi: 62, noteName: 'D4', isAccidental: false, naturalIndex: 4, keyboardKey: 'B', koreanPitch: '라' },
  { midi: 63, noteName: 'D#4', isAccidental: true, betweenNatural: 4, keyboardKey: 'H', koreanPitch: '라♯' },
  { midi: 64, noteName: 'E4', isAccidental: false, naturalIndex: 5, keyboardKey: 'N', koreanPitch: '마' },
  { midi: 65, noteName: 'F4', isAccidental: false, naturalIndex: 6, keyboardKey: 'M', koreanPitch: '바' },
  { midi: 66, noteName: 'F#4', isAccidental: true, betweenNatural: 6, keyboardKey: 'K', koreanPitch: '바♯' },
  { midi: 67, noteName: 'G4', isAccidental: false, naturalIndex: 7, keyboardKey: ',', koreanPitch: '사' },
  { midi: 68, noteName: 'G#4', isAccidental: true, betweenNatural: 7, keyboardKey: 'L', koreanPitch: '사♯' },
  { midi: 69, noteName: 'A4', isAccidental: false, naturalIndex: 8, keyboardKey: '.', koreanPitch: '가' },
  { midi: 70, noteName: 'A#4', isAccidental: true, betweenNatural: 8, keyboardKey: ';', koreanPitch: '가♯' },
  { midi: 71, noteName: 'B4', isAccidental: false, naturalIndex: 9, keyboardKey: '/', koreanPitch: '나' },
  { midi: 72, noteName: 'C5', isAccidental: false, naturalIndex: 10, keyboardKey: 'U', koreanPitch: '다' },
  { midi: 73, noteName: 'C#5', isAccidental: true, betweenNatural: 10, keyboardKey: '8', koreanPitch: '다♯' },
  { midi: 74, noteName: 'D5', isAccidental: false, naturalIndex: 11, keyboardKey: 'I', koreanPitch: '라' },
  { midi: 75, noteName: 'D#5', isAccidental: true, betweenNatural: 11, keyboardKey: '9', koreanPitch: '라♯' },
  { midi: 76, noteName: 'E5', isAccidental: false, naturalIndex: 12, keyboardKey: 'O', koreanPitch: '마' },
  { midi: 77, noteName: 'F5', isAccidental: false, naturalIndex: 13, keyboardKey: 'P', koreanPitch: '바' },
  { midi: 78, noteName: 'F#5', isAccidental: true, betweenNatural: 13, keyboardKey: '-', koreanPitch: '바♯' },
  { midi: 79, noteName: 'G5', isAccidental: false, naturalIndex: 14, keyboardKey: '[', koreanPitch: '사' },
  { midi: 80, noteName: 'G#5', isAccidental: true, betweenNatural: 14, keyboardKey: '=', koreanPitch: '사♯' },
  { midi: 81, noteName: 'A5', isAccidental: false, naturalIndex: 15, keyboardKey: ']', koreanPitch: '가' },
];

export const NATURAL_KEYS = PLAYABLE_KEYS.filter((k) => !k.isAccidental);
export const ACCIDENTAL_KEYS = PLAYABLE_KEYS.filter((k) => k.isAccidental);

/** Accessible Boomwhacker / Chroma-Notes color palette */
export const SOLFEGE_COLORS: Record<string, { bg: string; dark: string; light: string; text: string }> = {
  도: { bg: '#EF4444', dark: '#B91C1C', light: '#FEE2E2', text: '#FFFFFF' },
  레: { bg: '#F97316', dark: '#C2410C', light: '#FFEDD5', text: '#FFFFFF' },
  미: { bg: '#EAB308', dark: '#A16207', light: '#FEF9C3', text: '#422006' },
  파: { bg: '#22C55E', dark: '#15803D', light: '#DCFCE7', text: '#FFFFFF' },
  솔: { bg: '#0EA5E9', dark: '#0369A1', light: '#E0F2FE', text: '#FFFFFF' },
  라: { bg: '#6366F1', dark: '#4338CA', light: '#E0E7FF', text: '#FFFFFF' },
  시: { bg: '#A855F7', dark: '#7E22CE', light: '#F3E8FF', text: '#FFFFFF' },
};

export interface RhythmCardDef {
  id: string;
  label: string;
  sublabel: string;
  ticks: number;
  isRest?: boolean;
}

export const BASIC_RHYTHM_CARDS: RhythmCardDef[] = [
  { id: 'q', label: '타', sublabel: '1박', ticks: 4 },
  { id: 'e', label: '티', sublabel: '반 박', ticks: 2 },
  { id: 'dq', label: '타-이', sublabel: '1박 반', ticks: 6 },
  { id: 'h', label: '타-아', sublabel: '2박', ticks: 8 },
  { id: 'dh', label: '타-아-아', sublabel: '3박', ticks: 12 },
  { id: 'w', label: '타-아-아-아', sublabel: '4박', ticks: 16 },
];

export const TIRI_BUNDLES: { id: string; label: string; sublabel: string; ticksList: number[] }[] = [
  { id: 'tiritiri', label: '티리티리', sublabel: '16분×4 (1박)', ticksList: [1, 1, 1, 1] },
  { id: 'ti-tiri', label: '티-티리', sublabel: '8분+16분×2 (1박)', ticksList: [2, 1, 1] },
  { id: 'tiri-ti', label: '티리-티', sublabel: '16분×2+8분 (1박)', ticksList: [1, 1, 2] },
  { id: 'tii-ri', label: '티이-리', sublabel: '점8분+16분 (1박)', ticksList: [3, 1] },
];

export const REST_CHOICES: RhythmCardDef[] = [
  { id: 'r8', label: '반 박 쉼', sublabel: '8분쉼표', ticks: 2, isRest: true },
  { id: 'r4', label: '1박 쉼', sublabel: '4분쉼표', ticks: 4, isRest: true },
  { id: 'r2', label: '2박 쉼', sublabel: '2분쉼표', ticks: 8, isRest: true },
  { id: 'rFull', label: '한 마디 쉼', sublabel: '온쉼표', ticks: 16, isRest: true },
];

export const REQUIRED_RHYTHM_BY_METER: Record<Meter, { label: string; patterns: number[][] }> = {
  '4/4': {
    label: '교과서 필수 리듬 (4/4박자)',
    patterns: [
      [4, 2, 2, 4, 4], // 타 티티 타 타
      [6, 2, 4, 4], // 타-이 티 타 타
      [2, 2, 2, 2, 4, 4], // 티티 티티 타 타
      [4, 4, 8], // 타 타 타-아
    ],
  },
  '3/4': {
    label: '교과서 필수 리듬 (3/4박자)',
    patterns: [
      [4, 2, 2, 4], // 타 티티 타
      [6, 2, 4], // 타-이 티 타
      [4, 4, 4], // 타 타 타
      [4, 8], // 타 타-아
    ],
  },
  '2/4': {
    label: '교과서 필수 리듬 (2/4박자)',
    patterns: [
      [4, 2, 2], // 타 티티
      [2, 2, 4], // 티티 타
      [6, 2], // 타-이 티
      [8], // 타-아
    ],
  },
  '6/8': {
    label: '6/8박자 필수 리듬 (시칠리아노·동요)',
    patterns: [
      [4, 2, 4, 2], // 타 티 타 티
      [2, 2, 2, 4, 2], // 티티티 타 티
      [6, 4, 2], // 타-이 타 티
      [6, 6], // 타-이 타-이
    ],
  },
};

export const RHYTHM_SUGGESTIONS: Record<Meter, RhythmSuggestion[]> = {
  '4/4': [
    { id: '44_walk', title: '또박또박 걷기', syllables: '타 타 타 타', ticksList: [4, 4, 4, 4] },
    { id: '44_skip', title: '경쾌한 발걸음', syllables: '타 티티 타 타', ticksList: [4, 2, 2, 4, 4] },
    { id: '44_dotted', title: '신나는 깡총', syllables: '타-이 티 타 타', ticksList: [6, 2, 4, 4] },
    { id: '44_run', title: '살랑살랑 뛰기', syllables: '티티 타 티티 타', ticksList: [2, 2, 4, 2, 2, 4] },
    { id: '44_end1', title: '줄 마무리', syllables: '타 티티 타-아', ticksList: [4, 2, 2, 8], badge: '마무리 추천' },
    { id: '44_end2', title: '포근한 끝맺음', syllables: '타 타 타-아', ticksList: [4, 4, 8], badge: '마무리 추천' },
    { id: '44_end3', title: '여운 남기기', syllables: '타-아 타-아', ticksList: [8, 8], badge: '마무리 추천' },
    { id: '44_fast', title: '재빠른 리듬', syllables: '티리티리 타 타 타', ticksList: [1, 1, 1, 1, 4, 4, 4] },
    { id: '44_hold', title: '길게 노래하기', syllables: '타-아-아 타', ticksList: [12, 4] },
  ],
  '3/4': [
    { id: '34_waltz', title: '기본 왈츠', syllables: '타 타 타', ticksList: [4, 4, 4] },
    { id: '34_sway', title: '살랑이는 왈츠', syllables: '타-이 티 타', ticksList: [6, 2, 4] },
    { id: '34_skip', title: '통통 세 박자', syllables: '타 티티 타', ticksList: [4, 2, 2, 4] },
    { id: '34_end1', title: '줄 마무리', syllables: '타 타-아', ticksList: [4, 8], badge: '마무리 추천' },
    { id: '34_end2', title: '긴 마무리', syllables: '타-아-아', ticksList: [12], badge: '마무리 추천' },
    { id: '34_dance', title: '경쾌한 춤곡', syllables: '티티 티티 타', ticksList: [2, 2, 2, 2, 4] },
  ],
  '2/4': [
    { id: '24_march', title: '씩씩한 행진', syllables: '타 타', ticksList: [4, 4] },
    { id: '24_skip', title: '통통 발걸음', syllables: '타 티티', ticksList: [4, 2, 2] },
    { id: '24_bounce', title: '경쾌한 시작', syllables: '티티 타', ticksList: [2, 2, 4] },
    { id: '24_dotted', title: '깡총 리듬', syllables: '타-이 티', ticksList: [6, 2] },
    { id: '24_end', title: '줄 마무리', syllables: '타-아', ticksList: [8], badge: '마무리 추천' },
    { id: '24_run', title: '종종걸음', syllables: '티티 티티', ticksList: [2, 2, 2, 2] },
  ],
  '6/8': [
    { id: '68_sway', title: '물결치듯 6박', syllables: '타 티 타 티', ticksList: [4, 2, 4, 2] },
    { id: '68_dance', title: '시칠리아노 춤곡', syllables: '티티티 타 티', ticksList: [2, 2, 2, 4, 2] },
    { id: '68_flow', title: '부드러운 흐름', syllables: '티티티 티티티', ticksList: [2, 2, 2, 2, 2, 2] },
    { id: '68_end1', title: '줄 마무리', syllables: '타-이 타-이', ticksList: [6, 6], badge: '마무리 추천' },
    { id: '68_end2', title: '포근한 끝맺음', syllables: '타-아-아', ticksList: [12], badge: '마무리 추천' },
    { id: '68_lilt', title: '살랑살랑 노래', syllables: '타-이 타 티', ticksList: [6, 4, 2] },
  ],
};

export const INTENT_PROMPTS = [
  '어떤 장면이 떠올랐나요?',
  '어떤 기분을 표현했나요?',
  '왜 이 조성을 골랐나요?',
  '왜 이 악기를 골랐나요?',
  '가장 마음에 드는 부분은 어디인가요?',
  '누구에게 들려주고 싶나요?',
];

export interface GuideTab {
  id: string;
  title: string;
  subtitle: string;
  bullets: { heading: string; body: string; tip?: string }[];
}

export const GUIDE_TABS: GuideTab[] = [
  {
    id: 'what',
    title: '1. 작곡이 뭐예요?',
    subtitle: '내 머릿속의 느낌과 이야기를 소리로 그려 내는 활동이에요!',
    bullets: [
      {
        heading: '작곡은 그림 그리기와 같아요',
        body: '음의 높낮이(계이름)는 선의 오르내림, 음표의 길이(리듬)는 붓의 움직임이에요. 정답은 없으니 자유롭게 눌러 보며 나만의 가락을 찾아 보세요.',
      },
      {
        heading: '리듬 먼저, 음정은 나중에!',
        body: '악보에 회색 물음표(?) 리듬 틀을 먼저 넣은 뒤, 아래 악기를 눌러 원하는 음으로 바꾸면 누구나 쉽게 멋진 곡을 만들 수 있어요.',
        tip: '꿀팁: 상단에서 14가지 악기와 자동 반주를 바꿔 들으면 곡 분위기가 확 달라져요!',
      },
    ],
  },
  {
    id: 'meter',
    title: '2. 박자와 마디',
    subtitle: '음악의 심장 박동인 박자와, 박자를 담는 그릇인 마디를 알아봐요.',
    bullets: [
      {
        heading: '2/4 · 3/4 · 4/4박자의 차이',
        body: '2/4박자는 씩씩한 행진곡(하나-둘), 3/4박자는 춤추는 왈츠(하나-둘-셋), 4/4박자는 가장 익숙한 동요·팝(하나-둘-셋-넷) 느낌이에요.',
      },
      {
        heading: '한 마디를 딱 맞게 채워요',
        body: '4/4박자 한 마디에는 4박(타 4개)이 들어가요. 박자가 모자라면 마디 오른쪽 위에 빨간 숫자로 알려 주니 금방 채울 수 있어요.',
      },
    ],
  },
  {
    id: 'keys',
    title: '3. 장조와 단조',
    subtitle: '조성을 바꾸면 같은 리듬도 완전히 다른 이야기가 돼요.',
    bullets: [
      {
        heading: '밝고 신나는 장조 (다·사·바장조)',
        body: '으뜸음이 “도(★)”예요. 햇살 가득한 아침, 소풍, 신나는 놀이 같은 밝은 장면에 잘 어울려요.',
      },
      {
        heading: '서정적이고 신비로운 단조 (가·마·라단조)',
        body: '으뜸음이 “라(★)”예요. 밤하늘, 비 오는 날, 동화 속 신비로운 숲을 표현할 때 써 보세요.',
        tip: '음계 도우미를 켜면 현재 조성에 어울리는 건반만 환하게 빛나요!',
      },
    ],
  },
  {
    id: 'tips',
    title: '4. 가락 꿀팁',
    subtitle: '듣기 좋고 기억에 남는 멜로디를 만드는 3가지 비결이에요.',
    bullets: [
      {
        heading: '비슷한 리듬을 반복해요',
        body: '“앞 마디 따라”나 “앞 줄 따라” 버튼으로 리듬을 반복하고 끝음만 살짝 바꾸면 훨씬 완성도 높은 노래가 돼요.',
      },
      {
        heading: '이웃한 음으로 자연스럽게 움직여요',
        body: '도-레-미처럼 가까운 음으로 오르내리다가, 강조하고 싶은 곳에서만 껑충 뛰어 보세요.',
      },
      {
        heading: '마지막 음은 으뜸음(★)으로!',
        body: '곡의 맨 마지막 음을 장조는 “도(★)”, 단조는 “라(★)”로 끝내면 노래가 편안하게 마무리돼요.',
      },
    ],
  },
  {
    id: 'steps',
    title: '5. 만드는 순서',
    subtitle: '차근차근 따라오면 어느새 나만의 음원과 악보가 완성돼요!',
    bullets: [
      {
        heading: '1단계: 제목·조성·박자·악기 고르기',
        body: '곡 제목과 내 정보를 적고, 어울리는 조성(장조/단조), 박자, 악기, 자동 반주를 골라요.',
      },
      {
        heading: '2단계: 리듬 채우고 음정 입히기',
        body: '“꼭 넣을 리듬”이나 “리듬 추천”으로 리듬 틀을 채우고, 악기 건반이나 키보드 자판으로 멜로디를 만들어요.',
      },
      {
        heading: '3단계: 가사·화음·작곡 의도 쓰고 내보내기',
        body: '가사와 화음을 더하고 “감상실”에서 들어 본 뒤, MP3 소리 파일·MIDI·악보 PNG 그림으로 저장해요!',
      },
    ],
  },
];

export interface TourStep {
  id: string;
  targetSelector: string;
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'instrument',
    targetSelector: '[data-tour="instrument-picker"]',
    title: '1. 14가지 악기 고르기',
    body: '실로폰·철금·피아노부터 바이올린, 플루트, 트럼펫, 하프까지! 원하는 악기를 한눈에 골라 소리를 바꿔 보세요.',
  },
  {
    id: 'info',
    targetSelector: '[data-tour="song-info"]',
    title: '2. 곡 제목·조성·박자·반주 설정',
    body: '곡 제목과 학번·이름을 적고, 조성(장조/단조), 박자·길이·빠르기, 자동 반주, 가사, 작곡 의도를 설정해요.',
  },
  {
    id: 'score',
    targetSelector: '[data-tour="score-stage"]',
    title: '3. 실시간 오선 악보',
    body: '마디나 음표를 클릭해 수정할 수 있어요. 확대/축소 버튼으로 크기를 조절하고, 재생하면 연주 위치가 따라 움직여요.',
  },
  {
    id: 'playback',
    targetSelector: '[data-tour="playback-bar"]',
    title: '4. 들어 보기 & 화음 고치기',
    body: '처음부터 듣기, 이 줄만 듣기, 메트로놈, 그리고 선택한 음표의 높낮이 조절·자동 화음 쌓기를 바로 할 수 있어요.',
  },
  {
    id: 'rhythm',
    targetSelector: '[data-tour="rhythm-panel"]',
    title: '5. 리듬 추천 & 리듬 카드',
    body: '꼭 넣을 리듬이나 마디별 맞춤 리듬 추천을 누르면 리듬 틀이 한 번에 들어가요. 실행 취소/다시 실행도 지원해요!',
  },
  {
    id: 'keyboard',
    targetSelector: '[data-tour="instrument-stage"]',
    title: '6. 악기 연주 & 키보드 입력',
    body: '알록달록한 음판이나 피아노 건반을 눌러 음을 입력해요. 음계 도우미를 켜면 조성에 맞는 음만 또렷하게 보여요.',
  },
  {
    id: 'mascot',
    targetSelector: '[data-tour="mascot-coach"]',
    title: '7. 푸른우리 작곡 코치',
    body: '지금 무엇을 하면 좋을지 막힐 때마다 푸른우리가 친절하게 다음 단계를 알려 줘요!',
  },
  {
    id: 'submit',
    targetSelector: '[data-tour="submit-btn"]',
    title: '8. 완성하고 내기 & 감상실',
    body: '곡이 완성되면 MP3(다시 불러오기 지원), MIDI, 고화질 악보 PNG로 저장하고, 감상실에서 친구 작품도 함께 들을 수 있어요.',
  },
];

let uidCounter = 1;
export function makeNoteId(): string {
  uidCounter += 1;
  return `n_${Date.now().toString(36)}_${uidCounter}`;
}

export function createStarterTemplates(): SongProject[] {
  const now = new Date().toISOString();

  // 1. 봄바람 노래 (Default 8-measure C major bright song with some placeholders or complete demo)
  const springSong: SongProject = {
    id: 'tpl_spring_breeze',
    version: 2,
    title: '봄바람 노래',
    studentId: '40101',
    studentName: '김푸른',
    keyId: 'C',
    meter: '4/4',
    measureCount: 8,
    bpm: 96,
    instrument: 'xylophone',
    accompaniment: 'piano_arpeggio',
    requireRhythmRule: true,
    lyricsLines: ['', ''],
    lyricsDisplay: 'solfege',
    intent: '따뜻한 봄날 운동장에 불어오는 부드러운 바람과 흩날리는 벚꽃잎을 떠올리며 밝은 다장조로 작곡했어요.',
    updatedAt: now,
    measures: [
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 1',
        notes: [
          { id: makeNoteId(), pitches: [60], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 2',
        notes: [
          { id: makeNoteId(), pitches: [67], ticks: 6 },
          { id: makeNoteId(), pitches: [64], ticks: 2 },
          { id: makeNoteId(), pitches: [62], ticks: 4 },
          { id: makeNoteId(), pitches: [60], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 3',
        notes: [
          { id: makeNoteId(), pitches: [62], ticks: 2 },
          { id: makeNoteId(), pitches: [64], ticks: 2 },
          { id: makeNoteId(), pitches: [65], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 2 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 4',
        notes: [
          { id: makeNoteId(), pitches: [64], ticks: 4 },
          { id: makeNoteId(), pitches: [62], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 8 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [72], ticks: 4 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [65], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [64], ticks: 4 },
          { id: makeNoteId(), pitches: [62], ticks: 2 },
          { id: makeNoteId(), pitches: [64], ticks: 2 },
          { id: makeNoteId(), pitches: [65], ticks: 4 },
          { id: makeNoteId(), pitches: [62], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [64], ticks: 4 },
          { id: makeNoteId(), pitches: [62], ticks: 4 },
          { id: makeNoteId(), pitches: [60, 64], ticks: 8 },
        ],
      },
    ],
  };

  // 2. 별빛 자장가 (3/4 F major gentle waltz)
  const lullabySong: SongProject = {
    id: 'tpl_starlight_waltz',
    version: 2,
    title: '별빛 자장가',
    studentId: '40208',
    studentName: '이별빛',
    keyId: 'F',
    meter: '3/4',
    measureCount: 8,
    bpm: 80,
    instrument: 'harp',
    accompaniment: 'waltz',
    requireRhythmRule: true,
    lyricsLines: ['', ''],
    lyricsDisplay: 'solfege',
    intent: '창밖으로 보이는 고요한 별빛을 바라보며 동생이 편안히 잠들기를 바라는 마음으로 3/4박자 바장조 왈츠를 만들었어요.',
    updatedAt: now,
    measures: [
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 1',
        notes: [
          { id: makeNoteId(), pitches: [65], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [70], ticks: 2 },
          { id: makeNoteId(), pitches: [72], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 2',
        notes: [
          { id: makeNoteId(), pitches: [70], ticks: 6 },
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 3',
        notes: [
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [65], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 4',
        notes: [
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 8 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [72], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
          { id: makeNoteId(), pitches: [72], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [70], ticks: 6 },
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [65, 69], ticks: 12 },
        ],
      },
    ],
  };

  // 3. 신나는 소풍길 (4/4 G major energetic)
  const picnicSong: SongProject = {
    id: 'tpl_picnic_day',
    version: 2,
    title: '신나는 소풍길',
    studentId: '50312',
    studentName: '박하늘',
    keyId: 'G',
    meter: '4/4',
    measureCount: 8,
    bpm: 112,
    instrument: 'metallophone',
    accompaniment: 'pop_bounce',
    requireRhythmRule: true,
    lyricsLines: ['', ''],
    lyricsDisplay: 'solfege',
    intent: '기다리던 현장체험학습 날 아침, 친구들과 손잡고 신나게 걸어가는 설레는 마음을 사장조 철금 소리로 표현했어요.',
    updatedAt: now,
    measures: [
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 1',
        notes: [
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [74], ticks: 2 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
          { id: makeNoteId(), pitches: [76], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 2',
        notes: [
          { id: makeNoteId(), pitches: [74], ticks: 6 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 3',
        notes: [
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [72], ticks: 2 },
          { id: makeNoteId(), pitches: [74], ticks: 2 },
          { id: makeNoteId(), pitches: [76], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 4',
        notes: [
          { id: makeNoteId(), pitches: [71], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 8 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [79], ticks: 4 },
          { id: makeNoteId(), pitches: [76], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
          { id: makeNoteId(), pitches: [71], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [72], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
          { id: makeNoteId(), pitches: [76], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [71], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [72], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [66], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67, 71], ticks: 8 },
        ],
      },
    ],
  };

  // 4. 숲속의 비밀 이야기 (Am mysterious)
  const forestSong: SongProject = {
    id: 'tpl_forest_story',
    version: 2,
    title: '숲속의 비밀 이야기',
    studentId: '60105',
    studentName: '최다솜',
    keyId: 'Am',
    meter: '4/4',
    measureCount: 8,
    bpm: 86,
    instrument: 'flute',
    accompaniment: 'warm_strings',
    requireRhythmRule: true,
    lyricsLines: ['', ''],
    lyricsDisplay: 'solfege',
    intent: '동화책 속 안개 낀 푸른 숲을 플루트와 따뜻한 현악기 반주, 그리고 가단조의 신비로운 음색으로 그려 보았어요.',
    updatedAt: now,
    measures: [
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 1',
        notes: [
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [72], ticks: 2 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 2',
        notes: [
          { id: makeNoteId(), pitches: [65], ticks: 6 },
          { id: makeNoteId(), pitches: [64], ticks: 2 },
          { id: makeNoteId(), pitches: [62], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 3',
        notes: [
          { id: makeNoteId(), pitches: [69], ticks: 2 },
          { id: makeNoteId(), pitches: [71], ticks: 2 },
          { id: makeNoteId(), pitches: [72], ticks: 2 },
          { id: makeNoteId(), pitches: [74], ticks: 2 },
          { id: makeNoteId(), pitches: [76], ticks: 4 },
          { id: makeNoteId(), pitches: [72], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 4',
        notes: [
          { id: makeNoteId(), pitches: [71], ticks: 4 },
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [76], ticks: 8 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [76], ticks: 4 },
          { id: makeNoteId(), pitches: [74], ticks: 4 },
          { id: makeNoteId(), pitches: [72], ticks: 4 },
          { id: makeNoteId(), pitches: [71], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [69], ticks: 4 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [65], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [62], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
          { id: makeNoteId(), pitches: [65], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        notes: [
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [71], ticks: 4 },
          { id: makeNoteId(), pitches: [69, 72], ticks: 8 },
        ],
      },
    ],
  };

  return [springSong, lullabySong, picnicSong, forestSong];
}

export function createBlankSong(): SongProject {
  return {
    id: `song_${Date.now().toString(36)}`,
    version: 3,
    title: '',
    studentId: '',
    studentName: '',
    keyId: 'C',
    meter: '4/4',
    measureCount: 8,
    bpm: 92,
    instrument: 'xylophone',
    accompaniment: 'none',
    requireRhythmRule: true,
    lyricsLines: ['', ''],
    lyricsDisplay: 'solfege',
    intent: '',
    updatedAt: new Date().toISOString(),
    measures: Array.from({ length: 8 }, () => ({ notes: [] })),
  };
}

export function createInitialWorkspaceSong(): SongProject {
  const now = new Date().toISOString();
  const req = REQUIRED_RHYTHM_BY_METER['4/4'].patterns;
  // Start with a fresh inviting 8-measure C major song where Measures 1-4 have required rhythm templates ready (with measure 1 pre-seeded as a friendly starter motif!)
  return {
    id: `song_${Date.now().toString(36)}`,
    version: 2,
    title: '봄바람 노래',
    studentId: '40101',
    studentName: '김푸른',
    keyId: 'C',
    meter: '4/4',
    measureCount: 8,
    bpm: 92,
    instrument: 'xylophone',
    accompaniment: 'none',
    requireRhythmRule: true,
    lyricsLines: ['', ''],
    lyricsDisplay: 'solfege',
    intent: '',
    updatedAt: now,
    measures: [
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 1',
        notes: [
          { id: makeNoteId(), pitches: [60], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 2 },
          { id: makeNoteId(), pitches: [67], ticks: 4 },
          { id: makeNoteId(), pitches: [64], ticks: 4 },
        ],
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 2',
        notes: req[1].map((t) => ({ id: makeNoteId(), pitches: [], ticks: t, isPlaceholder: true })),
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 3',
        notes: req[2].map((t) => ({ id: makeNoteId(), pitches: [], ticks: t, isPlaceholder: true })),
      },
      {
        isRequiredRhythm: true,
        requiredLabel: '필수 리듬 4',
        notes: req[3].map((t) => ({ id: makeNoteId(), pitches: [], ticks: t, isPlaceholder: true })),
      },
      { notes: [] },
      { notes: [] },
      { notes: [] },
      { notes: [] },
    ],
  };
}
