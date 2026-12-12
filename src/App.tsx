import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseModal, ResultModal } from './components/GameModals';
import { TitleOverlay } from './components/TitleOverlay';
import { BubbleAudioEngine } from './game/audioEngine';
import { BubbleAtelierEngine } from './game/bubbleEngine';
import { MediaPipeHandTracker } from './game/handTracker';
import {
  ATELIER_BACKDROP_SRC,
  DIFFICULTY_CONFIGS,
  loadPreferences,
  loadRecords,
  savePreferences,
  saveRecords,
} from './game/storage';
import {
  ArScrimLevel,
  DifficultyId,
  GameState,
  HandCursor,
  HudSnapshot,
  InputMode,
  RoundStats,
  StoredRecords,
  UserPreferences,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  combo: 0,
  maxCombo: 0,
  timeLeftSec: 60,
  totalDurationSec: 60,
  frostActiveSec: 0,
  handsDetected: 0,
  pinchingCount: 0,
  countdownValue: 3,
};

const SCRIM_CLASSES: Record<ArScrimLevel, string> = {
  clear: 'bg-white/5',
  soft: 'bg-white/22',
  bright: 'bg-white/42',
};

const SCRIM_ORDER: ArScrimLevel[] = ['clear', 'soft', 'bright'];

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [inputMode, setInputMode] = useState<InputMode>('camera');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [records, setRecords] = useState<StoredRecords>(() => loadRecords());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [roundStats, setRoundStats] = useState<RoundStats | null>(null);

  const [isInitializing, setIsInitializing] = useState(false);
  const [initStatus, setInitStatus] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const audioRef = useRef<BubbleAudioEngine | null>(null);
  const trackerRef = useRef<MediaPipeHandTracker | null>(null);
  const engineRef = useRef<BubbleAtelierEngine | null>(null);

  // Refs synced for the 60fps requestAnimationFrame loop
  const gameStateRef = useRef<GameState>(gameState);
  const inputModeRef = useRef<InputMode>(inputMode);
  const stageSizeRef = useRef<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });

  // Mouse fallback pointer state
  const pointerRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    isDown: boolean;
    justPressed: boolean;
    burstMs: number;
  }>({
    active: false,
    x: 0,
    y: 0,
    isDown: false,
    justPressed: false,
    burstMs: 0,
  });

  gameStateRef.current = gameState;
  inputModeRef.current = inputMode;

  // Persist preference changes and sync engines
  useEffect(() => {
    savePreferences(prefs);
    audioRef.current?.setMuted(prefs.muted);
    engineRef.current?.setPreferences(prefs.showSkeleton);
  }, [prefs]);

  const handleRoundComplete = useCallback((stats: RoundStats) => {
    setRecords((prev) => {
      const previousBest = prev.bestScores[stats.difficulty] ?? 0;
      const isNewBest = stats.score > previousBest;
      const next: StoredRecords = {
        bestScores: {
          ...prev.bestScores,
          [stats.difficulty]: Math.max(previousBest, stats.score),
        },
        bestCombo: Math.max(prev.bestCombo, stats.maxCombo),
        totalLifetimePopped: prev.totalLifetimePopped + stats.totalPopped,
        roundsPlayed: prev.roundsPlayed + 1,
      };
      saveRecords(next);
      setRoundStats({
        ...stats,
        isNewBest,
        previousBest,
      });
      return next;
    });
    setGameState('GAME_OVER');
  }, []);

  // Initialize singleton engines once
  if (!audioRef.current) {
    audioRef.current = new BubbleAudioEngine();
    audioRef.current.setMuted(prefs.muted);
  }
  if (!trackerRef.current) {
    trackerRef.current = new MediaPipeHandTracker();
  }
  if (!engineRef.current) {
    engineRef.current = new BubbleAtelierEngine(audioRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onCountdownFinished: () => setGameState('PLAYING'),
      onRoundComplete: handleRoundComplete,
    });
    engineRef.current.setPreferences(prefs.showSkeleton);
  }

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    trackerRef.current?.resetTracking();
    setCameraReady(false);
  }, []);

  const ensureCameraAndVision = useCallback(async (): Promise<boolean> => {
    setCameraError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError('이 브라우저에서는 웹캠 API를 지원하지 않습니다.');
      return false;
    }

    setIsInitializing(true);
    try {
      // 1. Start webcam stream if not already active
      if (!streamRef.current) {
        setInitStatus('웹캠 권한을 확인하는 중...');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await new Promise<void>((resolve, reject) => {
            const onLoaded = () => {
              video.removeEventListener('loadeddata', onLoaded);
              video.removeEventListener('error', onError);
              video
                .play()
                .then(() => resolve())
                .catch(() => resolve());
            };
            const onError = () => {
              video.removeEventListener('loadeddata', onLoaded);
              video.removeEventListener('error', onError);
              reject(new Error('비디오 스트림을 불러오지 못했습니다.'));
            };
            if (video.readyState >= 2) {
              onLoaded();
            } else {
              video.addEventListener('loadeddata', onLoaded);
              video.addEventListener('error', onError);
            }
          });
        }
        setCameraReady(true);
      }

      // 2. Initialize MediaPipe HandLandmarker
      await trackerRef.current!.initialize((msg) => setInitStatus(msg));
      setInitStatus('');
      setIsInitializing(false);
      return true;
    } catch (err) {
      stopCameraStream();
      setIsInitializing(false);
      setInitStatus('');
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setCameraError('카메라 접근 권한이 거부되었습니다.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setCameraError('연결된 웹캠 장치를 찾지 못했습니다.');
      } else {
        setCameraError(
          '카메라 또는 MediaPipe 모델 초기화 중 오류가 발생했습니다.'
        );
      }
      return false;
    }
  }, [stopCameraStream]);

  const startRound = useCallback(
    (mode: InputMode) => {
      audioRef.current?.unlock();
      setRoundStats(null);
      setInputMode(mode);
      const { width, height } = stageSizeRef.current;
      engineRef.current?.prepareRound(prefs.difficulty, mode, width, height);
      setHud({
        ...INITIAL_HUD,
        timeLeftSec: DIFFICULTY_CONFIGS[prefs.difficulty].durationSec,
        totalDurationSec: DIFFICULTY_CONFIGS[prefs.difficulty].durationSec,
      });
      setGameState('CALIBRATING');
    },
    [prefs.difficulty]
  );

  const handleStartCameraGame = useCallback(async () => {
    audioRef.current?.unlock();
    const ok = await ensureCameraAndVision();
    if (ok) {
      startRound('camera');
    }
  }, [ensureCameraAndVision, startRound]);

  const handleStartMouseGame = useCallback(() => {
    setCameraError(null);
    stopCameraStream();
    startRound('mouse');
  }, [startRound, stopCameraStream]);

  const handleBackToTitle = useCallback(() => {
    setRoundStats(null);
    stopCameraStream();
    const { width, height } = stageSizeRef.current;
    engineRef.current?.seedAmbientBubbles(width, height);
    setGameState('TITLE_MENU');
  }, [stopCameraStream]);

  const handlePlayAgain = useCallback(async () => {
    if (inputModeRef.current === 'camera' && !streamRef.current) {
      const ok = await ensureCameraAndVision();
      if (!ok) {
        setGameState('TITLE_MENU');
        return;
      }
    }
    startRound(inputModeRef.current);
  }, [ensureCameraAndVision, startRound]);

  // Keyboard shortcuts (Space / Escape to pause or resume)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        if (gameStateRef.current === 'PLAYING') {
          e.preventDefault();
          setGameState('PAUSED');
        } else if (gameStateRef.current === 'PAUSED') {
          e.preventDefault();
          setGameState('PLAYING');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // ResizeObserver for crisp DPR-scaled full-viewport canvas
  useEffect(() => {
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    if (!stageEl || !canvasEl) return;

    const updateSize = () => {
      const rect = stageEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      stageSizeRef.current = { width: rect.width, height: rect.height };
      canvasEl.width = Math.max(1, Math.round(rect.width * dpr));
      canvasEl.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvasEl.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    updateSize();
    engineRef.current?.seedAmbientBubbles(
      stageSizeRef.current.width,
      stageSizeRef.current.height
    );

    const observer = new ResizeObserver(updateSize);
    observer.observe(stageEl);
    return () => observer.disconnect();
  }, []);

  // Main 60fps simulation & AR rendering loop
  useEffect(() => {
    let rafId = 0;
    let lastTimeMs = performance.now();

    const frame = (nowMs: number) => {
      const dtMs = Math.max(0, Math.min(50, nowMs - lastTimeMs));
      lastTimeMs = nowMs;

      const state = gameStateRef.current;
      const mode = inputModeRef.current;
      const { width, height } = stageSizeRef.current;

      let cursors: HandCursor[] = [];

      if (state === 'CALIBRATING' || state === 'PLAYING') {
        if (mode === 'camera' && videoRef.current && trackerRef.current?.isReady()) {
          cursors = trackerRef.current.detect(
            videoRef.current,
            width,
            height,
            nowMs,
            dtMs
          );
        } else if (mode === 'mouse' && pointerRef.current.active) {
          const ptr = pointerRef.current;
          if (ptr.burstMs > 0) {
            ptr.burstMs = Math.max(0, ptr.burstMs - dtMs);
          }
          cursors = [
            {
              id: 'mouse-pointer',
              handedness: 'Pointer',
              x: ptr.x,
              y: ptr.y,
              thumb: { x: ptr.x - 10, y: ptr.y + 8 },
              index: { x: ptr.x + 10, y: ptr.y - 8 },
              pinchProgress: ptr.isDown ? 1 : 0.2,
              isPinching: ptr.isDown,
              justPinched: ptr.justPressed,
              activeBurstMs: ptr.burstMs,
            },
          ];
          ptr.justPressed = false;
        }
      }

      engineRef.current?.update(state, cursors, width, height, dtMs, nowMs);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        engineRef.current?.render(ctx, width, height, cursors, state);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  // Clean up camera & MediaPipe resources on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
      trackerRef.current?.dispose();
    };
  }, [stopCameraStream]);

  // Pointer handlers for mouse/touch practice fallback mode
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (inputMode !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.active = true;
    pointerRef.current.x = e.clientX - rect.left;
    pointerRef.current.y = e.clientY - rect.top;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      inputMode !== 'mouse' ||
      (gameState !== 'CALIBRATING' && gameState !== 'PLAYING')
    ) {
      return;
    }
    audioRef.current?.unlock();
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.active = true;
    pointerRef.current.x = e.clientX - rect.left;
    pointerRef.current.y = e.clientY - rect.top;
    pointerRef.current.isDown = true;
    pointerRef.current.justPressed = true;
    pointerRef.current.burstMs = 150;
  };

  const handleStagePointerUp = () => {
    pointerRef.current.isDown = false;
  };

  const toggleMute = () =>
    setPrefs((prev) => ({ ...prev, muted: !prev.muted }));

  const toggleSkeleton = () =>
    setPrefs((prev) => ({ ...prev, showSkeleton: !prev.showSkeleton }));

  const cycleScrim = () =>
    setPrefs((prev) => {
      const idx = SCRIM_ORDER.indexOf(prev.arScrim);
      const next = SCRIM_ORDER[(idx + 1) % SCRIM_ORDER.length];
      return { ...prev, arScrim: next };
    });

  const selectDifficulty = (difficulty: DifficultyId) =>
    setPrefs((prev) => ({ ...prev, difficulty }));

  const showLiveVideo =
    inputMode === 'camera' && cameraReady && gameState !== 'TITLE_MENU';

  return (
    <div
      ref={stageRef}
      onPointerMove={handleStagePointerMove}
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerLeave={handleStagePointerUp}
      className={`relative h-screen w-screen overflow-hidden select-none bg-[#F6FAFC] ${
        inputMode === 'mouse' &&
        (gameState === 'PLAYING' || gameState === 'CALIBRATING')
          ? 'cursor-none'
          : ''
      }`}
    >
      {/* Layer 0: Sunlit Glass Atelier Backdrop (Title Menu & Mouse Mode + zero-broken-image fallback) */}
      <div className="pointer-events-none absolute inset-0 z-0">
        {!backdropFailed ? (
          <img
            src={ATELIER_BACKDROP_SRC}
            alt="햇살이 비추는 밝은 유리 비눗방울 아틀리에 배경"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#F8FCFE] via-[#EAF4FA] to-[#DCEEF8]" />
        )}
        {/* Soft sunlit air scrim so typography & glass bubbles read crisply */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/75 via-white/60 to-[#EEF7FC]/78" />
      </div>

      {/* Layer 1: Mirrored Live Webcam Video (AR Stage) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 h-full w-full scale-x-[-1] object-cover transition-opacity duration-300 ${
          showLiveVideo ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Layer 2: Tunable Sunlight AR Scrim over webcam */}
      {showLiveVideo && (
        <div
          className={`pointer-events-none absolute inset-0 z-10 transition-colors duration-200 ${SCRIM_CLASSES[prefs.arScrim]}`}
        />
      )}

      {/* Layer 3: Full-Viewport 60fps Glass Bubble & Pinch AR Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      />

      {/* Layer 4: State-Driven UI */}
      {gameState === 'TITLE_MENU' && (
        <TitleOverlay
          difficulty={prefs.difficulty}
          onSelectDifficulty={selectDifficulty}
          records={records}
          muted={prefs.muted}
          onToggleMute={toggleMute}
          isInitializing={isInitializing}
          initStatus={initStatus}
          cameraError={cameraError}
          onStartCamera={handleStartCameraGame}
          onStartMouse={handleStartMouseGame}
        />
      )}

      {(gameState === 'CALIBRATING' ||
        gameState === 'PLAYING' ||
        gameState === 'PAUSED') && (
        <GameHud
          gameState={gameState}
          hud={hud}
          inputMode={inputMode}
          muted={prefs.muted}
          showSkeleton={prefs.showSkeleton}
          arScrim={prefs.arScrim}
          onToggleMute={toggleMute}
          onToggleSkeleton={toggleSkeleton}
          onCycleScrim={cycleScrim}
          onPause={() => setGameState('PAUSED')}
        />
      )}

      {gameState === 'PAUSED' && (
        <PauseModal
          inputMode={inputMode}
          muted={prefs.muted}
          showSkeleton={prefs.showSkeleton}
          arScrim={prefs.arScrim}
          onToggleMute={toggleMute}
          onToggleSkeleton={toggleSkeleton}
          onCycleScrim={cycleScrim}
          onResume={() => setGameState('PLAYING')}
          onRestart={handlePlayAgain}
          onQuitToTitle={handleBackToTitle}
        />
      )}

      {gameState === 'GAME_OVER' && roundStats && (
        <ResultModal
          stats={roundStats}
          onPlayAgain={handlePlayAgain}
          onBackToTitle={handleBackToTitle}
        />
      )}
    </div>
  );
}
