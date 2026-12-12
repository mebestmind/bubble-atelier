import { Camera, MousePointerClick, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTY_CONFIGS } from '../game/storage';
import { DifficultyId, StoredRecords } from '../game/types';

interface TitleOverlayProps {
  difficulty: DifficultyId;
  onSelectDifficulty: (id: DifficultyId) => void;
  records: StoredRecords;
  muted: boolean;
  onToggleMute: () => void;
  isInitializing: boolean;
  initStatus: string;
  cameraError: string | null;
  onStartCamera: () => void;
  onStartMouse: () => void;
}

const DIFFICULTY_ORDER: DifficultyId[] = ['easy', 'normal', 'challenge'];

export function TitleOverlay({
  difficulty,
  onSelectDifficulty,
  records,
  muted,
  onToggleMute,
  isInitializing,
  initStatus,
  cameraError,
  onStartCamera,
  onStartMouse,
}: TitleOverlayProps) {
  const activeConfig = DIFFICULTY_CONFIGS[difficulty];
  const currentBest = records.bestScores[difficulty] ?? 0;

  return (
    <div className="relative z-20 flex h-full w-full flex-col justify-between overflow-y-auto px-6 py-6 md:px-12 md:py-8">
      {/* Slim top bar following clean 3-zone balance */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-8">
        <span className="font-display text-lg font-semibold tracking-tight text-[#0F2537] whitespace-nowrap shrink-0">
          비눗방울 아틀리에
        </span>

        <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-[#4B6578] whitespace-nowrap">
          <span>MediaPipe Hands AR</span>
          <span aria-hidden="true">·</span>
          <span>양손 핀치 지원</span>
          <span aria-hidden="true">·</span>
          <span>60초 타임어택</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? '사운드 켜기' : '사운드 끄기'}
          className="atelier-glass inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-xs font-medium text-[#0F2537] transition-colors duration-150 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{muted ? '음소거됨' : '사운드 켜짐'}</span>
        </button>
      </header>

      {/* Main focal split */}
      <main className="mx-auto my-auto grid w-full max-w-6xl grid-cols-1 items-stretch gap-8 py-6 lg:grid-cols-12 lg:gap-12">
        {/* Left: Primary Headline, Difficulty & CTA */}
        <section className="flex min-w-0 flex-col justify-center lg:col-span-7">
          <p className="text-sm font-medium text-[#0284C7]">
            실시간 웹캠 AR 모션 아케이드
          </p>
          <h1
            className="font-display mt-2.5 text-4xl font-bold tracking-tight text-[#0F2537] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            손끝 핀치로 터뜨리는
            <br />
            투명한 비눗방울
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#355064]">
            카메라 화면 위로 둥실 떠오르는 유리 비눗방울에 엄지와 검지를 모으세요.
            정확한 핀치 타이밍으로 콤보를 이어가며 60초 안에 최고 점수를 경신해 보세요.
          </p>

          {/* Clean unboxed personal records metadata */}
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4B6578]">
            <span>
              {activeConfig.label} 최고{' '}
              <strong className="font-mono-num font-semibold text-[#0F2537]">
                {currentBest.toLocaleString()}
              </strong>
              점
            </span>
            <span aria-hidden="true">·</span>
            <span>
              역대 최대 콤보{' '}
              <strong className="font-mono-num font-semibold text-[#0F2537]">
                {records.bestCombo}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              누적{' '}
              <strong className="font-mono-num font-semibold text-[#0F2537]">
                {records.totalLifetimePopped.toLocaleString()}
              </strong>
              개 팝
            </span>
          </div>

          {/* Difficulty segmented selector */}
          <div className="mt-7 max-w-md">
            <div
              role="radiogroup"
              aria-label="난이도 선택"
              className="atelier-glass inline-flex w-full items-center gap-1 rounded-xl p-1"
            >
              {DIFFICULTY_ORDER.map((id) => {
                const cfg = DIFFICULTY_CONFIGS[id];
                const active = difficulty === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectDifficulty(id)}
                    className={`min-w-0 flex-1 rounded-lg px-2 py-2.5 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap sm:px-4 ${
                      active
                        ? 'bg-[#0F2537] text-white shadow-xs'
                        : 'text-[#355064] hover:bg-white/70 hover:text-[#0F2537]'
                    }`}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#4B6578]">{activeConfig.subtitle}</p>
          </div>

          {/* Primary & Fallback CTAs */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isInitializing}
              onClick={onStartCamera}
              className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#0284C7] px-6 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#0369A1] active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
            >
              <Camera className="h-4 w-4 shrink-0" />
              <span>{isInitializing ? '카메라 준비 중...' : '카메라로 게임 시작'}</span>
            </button>

            <button
              type="button"
              disabled={isInitializing}
              onClick={onStartMouse}
              className="atelier-glass inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-[#0F2537] transition-colors duration-150 hover:bg-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
            >
              <MousePointerClick className="h-4 w-4 shrink-0 text-[#0284C7]" />
              <span>마우스로 연습하기</span>
            </button>
          </div>

          {/* Live model/camera initialization status or recovery notice */}
          {isInitializing && initStatus && (
            <p
              role="status"
              className="mt-4 text-sm font-medium text-[#0369A1]"
            >
              {initStatus}
            </p>
          )}

          {cameraError && (
            <div
              role="alert"
              className="atelier-glass-strong mt-4 max-w-xl rounded-xl p-4 text-sm text-[#0F2537]"
            >
              <p className="font-semibold text-[#BE123C]">
                카메라를 시작할 수 없습니다
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#355064]">
                {cameraError} 브라우저 주소창에서 카메라 권한을 허용하거나,
                아래 버튼으로 마우스 연습 모드를 바로 체험할 수 있습니다.
              </p>
            </div>
          )}
        </section>

        {/* Right: Single-elevation Frosted Atelier Guide Panel */}
        <aside className="atelier-glass-strong flex min-w-0 flex-col justify-between rounded-2xl p-6 sm:p-7 lg:col-span-5">
          {/* Pinch Gesture Visual Diagram */}
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F2537]">
              핀치 조작 가이드
            </h2>
            <div className="mt-4 flex items-center gap-5 border-b border-[#D8E6EE] pb-5">
              <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-[#F0F7FB]">
                <PinchGestureSvg />
              </div>
              <div className="space-y-1.5 text-sm leading-snug text-[#355064]">
                <p className="font-semibold text-[#0F2537]">
                  엄지와 검지를 맞대어 톡 잡기
                </p>
                <p className="text-xs leading-relaxed text-[#4B6578]">
                  손을 펼친 상태에서 버블 위로 링을 맞춘 뒤, 엄지와 검지를 가볍게
                  모으면 버블이 터집니다. 양손을 함께 사용하면 더 빠르게 콤보를
                  쌓을 수 있습니다.
                </p>
              </div>
            </div>
          </div>

          {/* Bubble Field Guide (non-hue-only icons, clean hairline list) */}
          <div className="mt-5">
            <h3 className="text-xs font-semibold tracking-wide text-[#4B6578]">
              버블 도감
            </h3>
            <ul className="mt-3 divide-y divide-[#E6EFF4] text-sm">
              <BubbleGuideRow
                icon={<BubbleSwatch kind="classic" />}
                name="투명 비눗방울"
                effect="+100점 · 콤보 배율 누적"
              />
              <BubbleGuideRow
                icon={<BubbleSwatch kind="golden" />}
                name="골든 프리즘"
                effect="+300점 · 남은 시간 +3초"
              />
              <BubbleGuideRow
                icon={<BubbleSwatch kind="chain" />}
                name="연쇄 버블"
                effect="+180점 · 주변 버블 동시 폭발"
              />
              <BubbleGuideRow
                icon={<BubbleSwatch kind="frost" />}
                name="프로스트 버블"
                effect="+150점 · 3.8초 슬로우 모션"
              />
              <BubbleGuideRow
                icon={<BubbleSwatch kind="spike" />}
                name="가시 버블"
                effect="피하세요 · -150점 및 콤보 초기화"
                danger
              />
            </ul>
          </div>
        </aside>
      </main>

      {/* Quiet footer */}
      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between text-xs text-[#5E7688]">
        <span>웹캠 영상은 브라우저 내부에서만 처리되며 외부로 전송되지 않습니다.</span>
        <span className="hidden sm:inline">일시정지: Space 또는 Esc</span>
      </footer>
    </div>
  );
}

function BubbleGuideRow({
  icon,
  name,
  effect,
  danger,
}: {
  icon: React.ReactNode;
  name: string;
  effect: string;
  danger?: boolean;
}) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0">
      <div className="flex items-center gap-3">
        <span className="shrink-0">{icon}</span>
        <span
          className={`font-medium ${danger ? 'text-[#BE123C]' : 'text-[#0F2537]'}`}
        >
          {name}
        </span>
      </div>
      <span className="text-xs text-[#4B6578] whitespace-nowrap">{effect}</span>
    </li>
  );
}

function BubbleSwatch({
  kind,
}: {
  kind: 'classic' | 'golden' | 'chain' | 'frost' | 'spike';
}) {
  if (kind === 'spike') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <polygon
          points="13,1 16,5 21,3 20,8 25,11 21,15 23,20 18,19 15,25 11,21 6,23 7,18 1,15 5,11 3,6 8,7"
          fill="#1E293B"
          stroke="#FB7185"
          strokeWidth="1.4"
        />
        <path
          d="M10 10 L16 16 M16 10 L10 16"
          stroke="#FFF1F2"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (kind === 'golden') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle
          cx="13"
          cy="13"
          r="11"
          fill="#FEF3C7"
          fillOpacity="0.7"
          stroke="#D97706"
          strokeWidth="1.6"
        />
        <polygon
          points="13,6 14.8,11.2 20,13 14.8,14.8 13,20 11.2,14.8 6,13 11.2,11.2"
          fill="#B45309"
        />
      </svg>
    );
  }
  if (kind === 'chain') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle
          cx="13"
          cy="13"
          r="11"
          fill="#E0F2FE"
          fillOpacity="0.75"
          stroke="#0284C7"
          strokeWidth="1.6"
        />
        <circle
          cx="13"
          cy="13"
          r="7.5"
          fill="none"
          stroke="#0284C7"
          strokeWidth="1.2"
          strokeDasharray="2.5 2.5"
        />
        <circle cx="13" cy="13" r="2.6" fill="#0369A1" />
      </svg>
    );
  }
  if (kind === 'frost') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <circle
          cx="13"
          cy="13"
          r="11"
          fill="#F0F9FF"
          stroke="#0EA5E9"
          strokeWidth="1.6"
        />
        <path
          d="M13 7 V19 M7.8 10 L18.2 16 M18.2 10 L7.8 16"
          stroke="#0369A1"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <defs>
        <radialGradient id="classicSwatch" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#E0F2FE" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0.95" />
        </radialGradient>
      </defs>
      <circle
        cx="13"
        cy="13"
        r="11"
        fill="url(#classicSwatch)"
        stroke="#38BDF8"
        strokeWidth="1.5"
      />
      <ellipse
        cx="9.5"
        cy="9"
        rx="3"
        ry="1.5"
        transform="rotate(-38 9.5 9)"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function PinchGestureSvg() {
  return (
    <svg width="72" height="60" viewBox="0 0 72 60" aria-hidden="true">
      {/* Target Soap Bubble */}
      <circle
        cx="45"
        cy="24"
        r="15"
        fill="#E0F2FE"
        fillOpacity="0.65"
        stroke="#0284C7"
        strokeWidth="1.75"
      />
      <ellipse
        cx="39.5"
        cy="18.5"
        rx="4"
        ry="2"
        transform="rotate(-38 39.5 18.5)"
        fill="#FFFFFF"
      />
      {/* Pinch Ring */}
      <circle
        cx="38"
        cy="28"
        r="9"
        fill="none"
        stroke="#0284C7"
        strokeWidth="1.6"
        strokeDasharray="3 2.5"
      />
      {/* Stylized Index & Thumb approaching pinch point */}
      <path
        d="M11 45 C18 39, 25 34, 34 31"
        fill="none"
        stroke="#0F2537"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M15 21 C22 21, 28 23, 34 26"
        fill="none"
        stroke="#0F2537"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="34" cy="26" r="3.2" fill="#0284C7" />
      <circle cx="34" cy="31" r="3.2" fill="#0284C7" />
    </svg>
  );
}
