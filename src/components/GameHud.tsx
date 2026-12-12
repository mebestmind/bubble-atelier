import {
  Hand,
  Pause,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ArScrimLevel,
  GameState,
  HudSnapshot,
  InputMode,
} from '../game/types';

interface GameHudProps {
  gameState: GameState;
  hud: HudSnapshot;
  inputMode: InputMode;
  muted: boolean;
  showSkeleton: boolean;
  arScrim: ArScrimLevel;
  onToggleMute: () => void;
  onToggleSkeleton: () => void;
  onCycleScrim: () => void;
  onPause: () => void;
}

const SCRIM_LABELS: Record<ArScrimLevel, string> = {
  clear: '원본',
  soft: '은은',
  bright: '밝게',
};

export function GameHud({
  gameState,
  hud,
  inputMode,
  muted,
  showSkeleton,
  arScrim,
  onToggleMute,
  onToggleSkeleton,
  onCycleScrim,
  onPause,
}: GameHudProps) {
  const timeProgress = Math.max(
    0,
    Math.min(1, hud.timeLeftSec / Math.max(1, hud.totalDurationSec))
  );
  const isUrgent = gameState === 'PLAYING' && hud.timeLeftSec <= 10;

  return (
    <>
      {/* Slim Top AR Bar — keeps center playfield completely unobstructed */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 p-3 sm:p-4">
        <div className="pointer-events-auto atelier-glass mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl px-4 py-2.5 sm:px-5">
          {/* Left: Score & Combo */}
          <div className="flex items-baseline gap-4 min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-medium text-[#4B6578] whitespace-nowrap">
                점수
              </span>
              <span className="font-mono-num text-2xl font-bold tracking-tight text-[#0F2537] sm:text-[1.65rem]">
                {hud.score.toLocaleString()}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-[#4B6578] whitespace-nowrap">
              <span aria-hidden="true">·</span>
              <span
                className={
                  hud.combo >= 3
                    ? 'font-mono-num font-bold text-[#0284C7]'
                    : 'font-mono-num text-[#355064]'
                }
              >
                {hud.combo} 콤보
              </span>
              {hud.frostActiveSec > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#0369A1]">
                    슬로우 {hud.frostActiveSec.toFixed(1)}s
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Center: Countdown Timer & Clean Hairline Progress Bar */}
          <div className="flex flex-1 max-w-xs flex-col items-center gap-1">
            <div className="flex w-full items-baseline justify-between text-xs">
              <span className="text-[#4B6578] whitespace-nowrap">남은 시간</span>
              <span
                className={`font-mono-num text-sm font-bold ${
                  isUrgent ? 'text-[#BE123C]' : 'text-[#0F2537]'
                }`}
              >
                {hud.timeLeftSec.toFixed(1)}s
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCE9F1]">
              <div
                className={`h-full rounded-full transition-[width] duration-100 ${
                  isUrgent ? 'bg-[#BE123C]' : 'bg-[#0284C7]'
                }`}
                style={{ width: `${timeProgress * 100}%` }}
              />
            </div>
          </div>

          {/* Right: Live Tracking Text & Functional Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden lg:inline text-xs font-medium text-[#4B6578] mr-1 whitespace-nowrap">
              {inputMode === 'camera'
                ? hud.handsDetected > 0
                  ? `손 ${hud.handsDetected}개 인식`
                  : '손을 보여주세요'
                : '마우스 연습'}
            </span>

            {inputMode === 'camera' && (
              <>
                <button
                  type="button"
                  onClick={onCycleScrim}
                  title="AR 배경 밝기 전환"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#0F2537] transition-colors hover:bg-[#E8F2F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
                >
                  <Sun className="h-4 w-4 text-[#0284C7]" />
                  <span className="hidden md:inline">{SCRIM_LABELS[arScrim]}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSkeleton}
                  title="손 뼈대 가이드 표시 전환"
                  aria-pressed={showSkeleton}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0 ${
                    showSkeleton
                      ? 'bg-[#E0F2FE] text-[#0369A1]'
                      : 'text-[#4B6578] hover:bg-[#E8F2F8]'
                  }`}
                >
                  <Hand className="h-4 w-4" />
                  <span className="hidden xl:inline">가이드</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? '사운드 켜기' : '사운드 끄기'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#0F2537] transition-colors hover:bg-[#E8F2F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] shrink-0"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="일시정지"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F2537] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E3A52] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
            >
              <Pause className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">일시정지</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-blocking Calibration Countdown Overlay */}
      {gameState === 'CALIBRATING' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center p-6">
          <div className="atelier-glass-strong animate-modal-reveal flex flex-col items-center rounded-2xl px-8 py-6 text-center shadow-sm">
            <span className="font-mono-num text-5xl font-bold text-[#0284C7]">
              {hud.countdownValue}
            </span>
            <p className="mt-2 text-base font-semibold text-[#0F2537]">
              {inputMode === 'camera'
                ? '엄지와 검지를 맞대어 핀치를 테스트하세요'
                : '마우스로 비눗방울을 클릭해 보세요'}
            </p>
            <p className="mt-1 text-xs text-[#4B6578]">
              {inputMode === 'camera'
                ? hud.handsDetected > 0
                  ? `손 ${hud.handsDetected}개 추적 중 · 곧 게임이 시작됩니다`
                  : '카메라 화면 안에 손을 들어 올려주세요'
                : '곧 60초 라운드가 시작됩니다'}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
