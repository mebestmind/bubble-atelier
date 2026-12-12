export type GameState =
  | 'TITLE_MENU'
  | 'CALIBRATING'
  | 'PLAYING'
  | 'PAUSED'
  | 'GAME_OVER';

export type DifficultyId = 'easy' | 'normal' | 'challenge';

export type InputMode = 'camera' | 'mouse';

export type BubbleKind = 'classic' | 'golden' | 'chain' | 'frost' | 'spike';

export type ArScrimLevel = 'clear' | 'soft' | 'bright';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  durationSec: number;
  spawnIntervalMs: number;
  maxBubbles: number;
  speedMultiplier: number;
  spikeChance: number;
  radiusRange: [number, number];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface HandCursor {
  id: string;
  handedness: 'Left' | 'Right' | 'Pointer';
  /** Mirrored stage pixel coordinates (0..width, 0..height) */
  x: number;
  y: number;
  thumb: Point2D;
  index: Point2D;
  /** 0 = wide open, 1 = fully pinched */
  pinchProgress: number;
  isPinching: boolean;
  /** True on the frame the pinch closes */
  justPinched: boolean;
  /** Remaining ms window after pinch closes where rapid sweep pops are valid */
  activeBurstMs: number;
  /** Optional mirrored 21 landmarks in stage pixel coordinates for skeleton overlay */
  landmarks?: Point2D[];
}

export interface BubbleEntity {
  id: number;
  kind: BubbleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  wobblePhase: number;
  wobbleSpeed: number;
  wobbleAmp: number;
  hueOffset: number;
  bornAt: number;
  /** 0..1 squash intensity when about to pop or brushed */
  hoverIntensity: number;
  /** Brief catch-squash animation before popping (ms remaining, 0 = normal) */
  popDelayMs: number;
  popping: boolean;
}

export interface PopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface RippleRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
  lineWidth: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface HudSnapshot {
  score: number;
  combo: number;
  maxCombo: number;
  timeLeftSec: number;
  totalDurationSec: number;
  frostActiveSec: number;
  handsDetected: number;
  pinchingCount: number;
  countdownValue: number;
}

export interface RoundStats {
  score: number;
  difficulty: DifficultyId;
  inputMode: InputMode;
  isNewBest: boolean;
  previousBest: number;
  maxCombo: number;
  totalPopped: number;
  totalPinches: number;
  accuracyPct: number;
  counts: Record<BubbleKind, number>;
}

export interface StoredRecords {
  bestScores: Record<DifficultyId, number>;
  bestCombo: number;
  totalLifetimePopped: number;
  roundsPlayed: number;
}

export interface UserPreferences {
  muted: boolean;
  showSkeleton: boolean;
  arScrim: ArScrimLevel;
  difficulty: DifficultyId;
}
