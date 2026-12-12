import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HandCursor, Point2D } from './types';

// Bundled locally (public/mediapipe) so the installed app works offline.
const ASSET_BASE = new URL(import.meta.env.BASE_URL, window.location.href).href;
const WASM_ROOT = `${ASSET_BASE}mediapipe/wasm`;
const HAND_MODEL_URL = `${ASSET_BASE}mediapipe/hand_landmarker.task`;

export const HAND_SKELETON_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

interface TrackedHandMemory {
  x: number;
  y: number;
  thumb: Point2D;
  index: Point2D;
  pinchProgress: number;
  isPinching: boolean;
  activeBurstMs: number;
  lastSeenMs: number;
  landmarks: Point2D[];
}

const PINCH_ENGAGE_RATIO = 0.34;
const PINCH_RELEASE_RATIO = 0.48;
const PINCH_OPEN_RATIO = 0.82;
const PINCH_BURST_WINDOW_MS = 175;
const SMOOTHING_ALPHA = 0.46;

export class MediaPipeHandTracker {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private lastVideoTime = -1;
  private memories = new Map<string, TrackedHandMemory>();
  private lastDetectMs = 0;

  async initialize(onStatus?: (message: string) => void): Promise<void> {
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      onStatus?.('MediaPipe 비전 런타임을 불러오는 중...');
      const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);

      onStatus?.('핸드 트래킹 모델을 준비하는 중...');
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.52,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Automatic fallback to CPU delegate when WebGL/GPU delegate is unavailable
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.52,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }
    })();

    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  isReady(): boolean {
    return this.landmarker !== null;
  }

  resetTracking(): void {
    this.memories.clear();
    this.lastVideoTime = -1;
  }

  /**
   * Detects hands in the current video frame and projects landmarks accurately
   * onto a mirrored `object-cover` stage canvas.
   */
  detect(
    video: HTMLVideoElement,
    stageWidth: number,
    stageHeight: number,
    nowMs: number,
    dtMs: number
  ): HandCursor[] {
    if (
      !this.landmarker ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      stageWidth <= 0 ||
      stageHeight <= 0
    ) {
      return [];
    }

    // Avoid redundant detections if video hasn't advanced a frame; still decay activeBurstMs
    if (video.currentTime === this.lastVideoTime && nowMs - this.lastDetectMs < 40) {
      return this.getCachedCursors(dtMs);
    }

    this.lastVideoTime = video.currentTime;
    this.lastDetectMs = nowMs;

    const results = this.landmarker.detectForVideo(video, nowMs);
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    // Exact `object-cover` projection for mirrored video
    const coverScale = Math.max(stageWidth / vw, stageHeight / vh);
    const renderedW = vw * coverScale;
    const renderedH = vh * coverScale;
    const offsetX = (renderedW - stageWidth) / 2;
    const offsetY = (renderedH - stageHeight) / 2;

    const project = (nx: number, ny: number): Point2D => ({
      x: (1 - nx) * renderedW - offsetX,
      y: ny * renderedH - offsetY,
    });

    const cursors: HandCursor[] = [];
    const seenKeys = new Set<string>();
    const landmarksList = results.landmarks ?? [];
    const handednessList = results.handednesses ?? [];

    for (let i = 0; i < landmarksList.length; i++) {
      const lms = landmarksList[i];
      if (!lms || lms.length < 21) continue;

      const rawLabel = handednessList[i]?.[0]?.categoryName;
      // Because video is mirrored, MediaPipe Left/Right maps intuitively to mirrored screen side
      const handedness: 'Left' | 'Right' =
        rawLabel === 'Left' ? 'Left' : 'Right';
      const slotKey = `${handedness}-${i}`;
      seenKeys.add(slotKey);

      const wrist = lms[0];
      const thumbTip = lms[4];
      const indexMcp = lms[5];
      const indexTip = lms[8];
      const middleMcp = lms[9];
      const pinkyMcp = lms[17];

      // Isotropic hand scale in video pixel units so pinch ratio is invariant to camera distance & aspect ratio
      const distVideo = (a: { x: number; y: number }, b: { x: number; y: number }) =>
        Math.hypot((a.x - b.x) * vw, (a.y - b.y) * vh);

      const palmLength = distVideo(wrist, middleMcp);
      const palmWidth = distVideo(indexMcp, pinkyMcp);
      const handScale = Math.max(24, palmLength, palmWidth * 1.15);

      const pinchDist = distVideo(thumbTip, indexTip);
      const ratio = pinchDist / handScale;

      const rawThumb = project(thumbTip.x, thumbTip.y);
      const rawIndex = project(indexTip.x, indexTip.y);
      const rawMid: Point2D = {
        x: (rawThumb.x + rawIndex.x) * 0.5,
        y: (rawThumb.y + rawIndex.y) * 0.5,
      };

      const rawProgress = clamp01(
        (PINCH_OPEN_RATIO - ratio) / (PINCH_OPEN_RATIO - PINCH_ENGAGE_RATIO)
      );

      const prev = this.memories.get(slotKey);
      let x = rawMid.x;
      let y = rawMid.y;
      let thumb = rawThumb;
      let index = rawIndex;
      let pinchProgress = rawProgress;
      let isPinching = ratio < PINCH_ENGAGE_RATIO;
      let justPinched = false;
      let activeBurstMs = 0;

      if (prev && nowMs - prev.lastSeenMs < 350) {
        x = lerp(prev.x, rawMid.x, SMOOTHING_ALPHA);
        y = lerp(prev.y, rawMid.y, SMOOTHING_ALPHA);
        thumb = {
          x: lerp(prev.thumb.x, rawThumb.x, SMOOTHING_ALPHA),
          y: lerp(prev.thumb.y, rawThumb.y, SMOOTHING_ALPHA),
        };
        index = {
          x: lerp(prev.index.x, rawIndex.x, SMOOTHING_ALPHA),
          y: lerp(prev.index.y, rawIndex.y, SMOOTHING_ALPHA),
        };
        pinchProgress = lerp(prev.pinchProgress, rawProgress, 0.55);

        // Hysteresis prevents jittery rapid re-triggers around threshold
        if (prev.isPinching) {
          isPinching = ratio < PINCH_RELEASE_RATIO;
        } else {
          isPinching = ratio < PINCH_ENGAGE_RATIO;
        }

        justPinched = !prev.isPinching && isPinching;
        activeBurstMs = justPinched
          ? PINCH_BURST_WINDOW_MS
          : isPinching
            ? Math.max(0, prev.activeBurstMs - dtMs)
            : 0;
      } else {
        justPinched = isPinching;
        activeBurstMs = justPinched ? PINCH_BURST_WINDOW_MS : 0;
      }

      const projectedLandmarks: Point2D[] = lms.map((pt) => project(pt.x, pt.y));

      const memory: TrackedHandMemory = {
        x,
        y,
        thumb,
        index,
        pinchProgress,
        isPinching,
        activeBurstMs,
        lastSeenMs: nowMs,
        landmarks: projectedLandmarks,
      };
      this.memories.set(slotKey, memory);

      cursors.push({
        id: slotKey,
        handedness,
        x,
        y,
        thumb,
        index,
        pinchProgress,
        isPinching,
        justPinched,
        activeBurstMs,
        landmarks: projectedLandmarks,
      });
    }

    // Prune stale hand memories
    for (const [key, mem] of this.memories.entries()) {
      if (!seenKeys.has(key) && nowMs - mem.lastSeenMs > 400) {
        this.memories.delete(key);
      }
    }

    return cursors;
  }

  private getCachedCursors(dtMs: number): HandCursor[] {
    const out: HandCursor[] = [];
    for (const [key, mem] of this.memories.entries()) {
      mem.activeBurstMs = mem.isPinching
        ? Math.max(0, mem.activeBurstMs - dtMs)
        : 0;
      out.push({
        id: key,
        handedness: key.startsWith('Left') ? 'Left' : 'Right',
        x: mem.x,
        y: mem.y,
        thumb: mem.thumb,
        index: mem.index,
        pinchProgress: mem.pinchProgress,
        isPinching: mem.isPinching,
        justPinched: false,
        activeBurstMs: mem.activeBurstMs,
        landmarks: mem.landmarks,
      });
    }
    return out;
  }

  dispose(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.initPromise = null;
    this.memories.clear();
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
