import { Play, RotateCcw, Home } from 'lucide-react';
import { DIFFICULTY_CONFIGS } from '../game/storage';
import {
  ArScrimLevel,
  InputMode,
  RoundStats,
} from '../game/types';

interface PauseModalProps {
  inputMode: InputMode;
  muted: boolean;
  showSkeleton: boolean;
  arScrim: ArScrimLevel;
  onToggleMute: () => void;
  onToggleSkeleton: () => void;
  onCycleScrim: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

const SCRIM_TEXT: Record<ArScrimLevel, string> = {
  clear: '원본 영상',
  soft: '은은한 선라이트',
  bright: '밝은 아틀리에',
};

export function PauseModal({
  inputMode,
  muted,
  showSkeleton,
  arScrim,
  onToggleMute,
  onToggleSkeleton,
  onCycleScrim,
  onResume,
  onRestart,
  onQuitToTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2537]/25 p-4 backdrop-blur-[3px]"
    >
      <div className="atelier-glass-strong animate-modal-reveal w-full max-w-md rounded-2xl p-6 sm:p-7 shadow-lg">
        <h2
          id="pause-modal-title"
          className="font-display text-2xl font-bold text-[#0F2537]"
        >
          일시정지
        </h2>
        <p className="mt-1 text-sm text-[#4B6578]">
          잠시 숨을 고른 뒤 이어서 플레이할 수 있습니다.
        </p>

        {/* Quick preferences list */}
        <div className="mt-5 divide-y divide-[#E4EEF4] border-y border-[#E4EEF4] text-sm">
          <div className="flex items-center justify-between py-3">
            <span className="text-[#355064]">효과음</span>
            <button
              type="button"
              onClick={onToggleMute}
              className="font-semibold text-[#0284C7] hover:text-[#0369A1] whitespace-nowrap"
            >
              {muted ? '꺼짐' : '켜짐'}
            </button>
          </div>
          {inputMode === 'camera' && (
            <>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#355064]">손 뼈대 가이드</span>
                <button
                  type="button"
                  onClick={onToggleSkeleton}
                  className="font-semibold text-[#0284C7] hover:text-[#0369A1] whitespace-nowrap"
                >
                  {showSkeleton ? '표시' : '숨김'}
                </button>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-[#355064]">AR 배경 밝기</span>
                <button
                  type="button"
                  onClick={onCycleScrim}
                  className="font-semibold text-[#0284C7] hover:text-[#0369A1] whitespace-nowrap"
                >
                  {SCRIM_TEXT[arScrim]}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap"
          >
            <Play className="h-4 w-4" />
            <span>이어하기</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="atelier-glass inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-[#0F2537] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4 text-[#0284C7]" />
              <span>다시 시작</span>
            </button>
            <button
              type="button"
              onClick={onQuitToTitle}
              className="atelier-glass inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-[#0F2537] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap"
            >
              <Home className="h-4 w-4 text-[#4B6578]" />
              <span>타이틀로</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  stats: RoundStats;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export function ResultModal({
  stats,
  onPlayAgain,
  onBackToTitle,
}: ResultModalProps) {
  const diffLabel = DIFFICULTY_CONFIGS[stats.difficulty].label;
  const modeLabel =
    stats.inputMode === 'camera' ? 'AR 핸드 트래킹' : '마우스 연습';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0F2537]/28 p-4 backdrop-blur-[4px]"
    >
      <div className="atelier-glass-strong animate-modal-reveal w-full max-w-lg rounded-2xl p-6 sm:p-8 shadow-xl">
        {/* Header & Final Score */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0284C7]">
              {stats.isNewBest ? '최고 기록 경신' : '라운드 완료'}
            </p>
            <h2
              id="result-modal-title"
              className="font-mono-num mt-1 text-4xl font-bold tracking-tight text-[#0F2537] sm:text-5xl"
            >
              {stats.score.toLocaleString()}
              <span className="ml-1.5 font-sans text-lg font-medium text-[#4B6578]">
                점
              </span>
            </h2>
          </div>
          <div className="text-right text-xs text-[#4B6578]">
            <p className="font-medium text-[#0F2537]">{diffLabel} 난이도</p>
            <p className="mt-0.5">{modeLabel}</p>
          </div>
        </div>

        {/* 3-Column Core Metrics with clean hairline dividers */}
        <div className="mt-6 grid grid-cols-3 divide-x divide-[#DCE8F0] border-y border-[#DCE8F0] py-4 text-center">
          <div className="px-2">
            <p className="text-xs text-[#4B6578]">최대 콤보</p>
            <p className="font-mono-num mt-1 text-xl font-bold text-[#0F2537]">
              {stats.maxCombo}
            </p>
          </div>
          <div className="px-2">
            <p className="text-xs text-[#4B6578]">터뜨린 버블</p>
            <p className="font-mono-num mt-1 text-xl font-bold text-[#0F2537]">
              {stats.totalPopped}
            </p>
          </div>
          <div className="px-2">
            <p className="text-xs text-[#4B6578]">핀치 정확도</p>
            <p className="font-mono-num mt-1 text-xl font-bold text-[#0F2537]">
              {stats.accuracyPct}%
            </p>
          </div>
        </div>

        {/* Compact Bubble Breakdown */}
        <div className="mt-5">
          <p className="text-xs font-medium text-[#4B6578]">버블 종류별 기록</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[#355064]">
            <span>
              투명{' '}
              <strong className="font-mono-num font-semibold text-[#0F2537]">
                {stats.counts.classic}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#CBDCE7]">
              ·
            </span>
            <span>
              골든{' '}
              <strong className="font-mono-num font-semibold text-[#B45309]">
                {stats.counts.golden}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#CBDCE7]">
              ·
            </span>
            <span>
              연쇄{' '}
              <strong className="font-mono-num font-semibold text-[#0284C7]">
                {stats.counts.chain}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#CBDCE7]">
              ·
            </span>
            <span>
              프로스트{' '}
              <strong className="font-mono-num font-semibold text-[#0369A1]">
                {stats.counts.frost}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#CBDCE7]">
              ·
            </span>
            <span>
              가시 충돌{' '}
              <strong className="font-mono-num font-semibold text-[#BE123C]">
                {stats.counts.spike}
              </strong>
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span>다시 플레이</span>
          </button>

          <button
            type="button"
            onClick={onBackToTitle}
            className="atelier-glass inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-[#0F2537] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
          >
            <Home className="h-4 w-4 text-[#4B6578]" />
            <span>난이도 변경</span>
          </button>
        </div>
      </div>
    </div>
  );
}
