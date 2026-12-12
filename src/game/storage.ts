import {
  DifficultyConfig,
  DifficultyId,
  StoredRecords,
  UserPreferences,
} from './types';

import atelierBackdrop from '../assets/images/atelier_sunlit_backdrop_1796998284753.jpg';

export const ATELIER_BACKDROP_SRC = atelierBackdrop;

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: '여유',
    subtitle: '크고 느린 비눗방울 · 입문 추천',
    durationSec: 60,
    spawnIntervalMs: 820,
    maxBubbles: 14,
    speedMultiplier: 0.78,
    spikeChance: 0.06,
    radiusRange: [44, 62],
  },
  normal: {
    id: 'normal',
    label: '표준',
    subtitle: '균형 잡힌 속도와 콤보 리듬',
    durationSec: 60,
    spawnIntervalMs: 620,
    maxBubbles: 18,
    speedMultiplier: 1.0,
    spikeChance: 0.12,
    radiusRange: [36, 54],
  },
  challenge: {
    id: 'challenge',
    label: '챌린지',
    subtitle: '빠른 상승과 정밀한 핀치 판단',
    durationSec: 60,
    spawnIntervalMs: 470,
    maxBubbles: 23,
    speedMultiplier: 1.28,
    spikeChance: 0.18,
    radiusRange: [30, 48],
  },
};

const RECORDS_KEY = 'bubble_atelier_records_v1';
const PREFS_KEY = 'bubble_atelier_prefs_v1';

const DEFAULT_RECORDS: StoredRecords = {
  bestScores: {
    easy: 0,
    normal: 0,
    challenge: 0,
  },
  bestCombo: 0,
  totalLifetimePopped: 0,
  roundsPlayed: 0,
};

const DEFAULT_PREFS: UserPreferences = {
  muted: false,
  showSkeleton: true,
  arScrim: 'soft',
  difficulty: 'normal',
};

export function loadRecords(): StoredRecords {
  try {
    const raw = window.localStorage.getItem(RECORDS_KEY);
    if (!raw) return { ...DEFAULT_RECORDS, bestScores: { ...DEFAULT_RECORDS.bestScores } };
    const parsed = JSON.parse(raw) as Partial<StoredRecords>;
    return {
      bestScores: {
        easy: Number(parsed.bestScores?.easy) || 0,
        normal: Number(parsed.bestScores?.normal) || 0,
        challenge: Number(parsed.bestScores?.challenge) || 0,
      },
      bestCombo: Number(parsed.bestCombo) || 0,
      totalLifetimePopped: Number(parsed.totalLifetimePopped) || 0,
      roundsPlayed: Number(parsed.roundsPlayed) || 0,
    };
  } catch {
    return { ...DEFAULT_RECORDS, bestScores: { ...DEFAULT_RECORDS.bestScores } };
  }
}

export function saveRecords(records: StoredRecords): void {
  try {
    window.localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      muted: Boolean(parsed.muted),
      showSkeleton: parsed.showSkeleton !== undefined ? Boolean(parsed.showSkeleton) : true,
      arScrim:
        parsed.arScrim === 'clear' || parsed.arScrim === 'soft' || parsed.arScrim === 'bright'
          ? parsed.arScrim
          : 'soft',
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'normal' ||
        parsed.difficulty === 'challenge'
          ? parsed.difficulty
          : 'normal',
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota failures
  }
}
