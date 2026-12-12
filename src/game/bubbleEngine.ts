import { BubbleAudioEngine } from './audioEngine';
import { HAND_SKELETON_CONNECTIONS } from './handTracker';
import { DIFFICULTY_CONFIGS } from './storage';
import {
  BubbleEntity,
  BubbleKind,
  DifficultyId,
  FloatingText,
  GameState,
  HandCursor,
  HudSnapshot,
  InputMode,
  PopParticle,
  RippleRing,
  RoundStats,
} from './types';

const CALIBRATION_DURATION_MS = 2700;
const COMBO_DECAY_MS = 2600;
const FROST_EFFECT_MS = 3800;

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCountdownFinished: () => void;
  onRoundComplete: (stats: RoundStats) => void;
}

export class BubbleAtelierEngine {
  private bubbles: BubbleEntity[] = [];
  private particles: PopParticle[] = [];
  private ripples: RippleRing[] = [];
  private floatingTexts: FloatingText[] = [];

  private nextBubbleId = 1;
  private difficulty: DifficultyId = 'normal';
  private inputMode: InputMode = 'camera';
  private showSkeleton = true;
  private reducedMotion = false;

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private lastPopAtMs = 0;
  private totalPinches = 0;
  private successfulPinches = 0;
  private counts: Record<BubbleKind, number> = {
    classic: 0,
    golden: 0,
    chain: 0,
    frost: 0,
    spike: 0,
  };

  private timeLeftMs = 60000;
  private totalDurationMs = 60000;
  private spawnAccumMs = 0;
  private frostRemainingMs = 0;
  private calibrationElapsedMs = 0;
  private lastCountdownInt = 4;
  private hudEmitAccumMs = 0;
  private ambientTimeSec = 0;

  constructor(
    private readonly audio: BubbleAudioEngine,
    private readonly callbacks: EngineCallbacks
  ) {
    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
    }
  }

  setPreferences(showSkeleton: boolean): void {
    this.showSkeleton = showSkeleton;
  }

  prepareRound(
    difficulty: DifficultyId,
    inputMode: InputMode,
    stageWidth: number,
    stageHeight: number
  ): void {
    const cfg = DIFFICULTY_CONFIGS[difficulty];
    this.difficulty = difficulty;
    this.inputMode = inputMode;
    this.bubbles = [];
    this.particles = [];
    this.ripples = [];
    this.floatingTexts = [];
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastPopAtMs = 0;
    this.totalPinches = 0;
    this.successfulPinches = 0;
    this.counts = {
      classic: 0,
      golden: 0,
      chain: 0,
      frost: 0,
      spike: 0,
    };
    this.totalDurationMs = cfg.durationSec * 1000;
    this.timeLeftMs = this.totalDurationMs;
    this.spawnAccumMs = 0;
    this.frostRemainingMs = 0;
    this.calibrationElapsedMs = 0;
    this.lastCountdownInt = 4;
    this.hudEmitAccumMs = 0;

    // Seed gentle decorative bubbles for the calibration countdown so the stage feels alive
    if (stageWidth > 0 && stageHeight > 0) {
      for (let i = 0; i < 6; i++) {
        this.spawnBubble(stageWidth, stageHeight, true, 'classic');
      }
    }

    this.emitHud(0, 0);
  }

  seedAmbientBubbles(stageWidth: number, stageHeight: number): void {
    this.bubbles = [];
    this.particles = [];
    this.ripples = [];
    this.floatingTexts = [];
    if (stageWidth <= 0 || stageHeight <= 0) return;
    for (let i = 0; i < 10; i++) {
      this.spawnBubble(stageWidth, stageHeight, true, 'classic');
    }
  }

  update(
    gameState: GameState,
    cursors: HandCursor[],
    stageWidth: number,
    stageHeight: number,
    dtMs: number,
    nowMs: number
  ): void {
    const clampedDt = Math.min(dtMs, 50);
    this.ambientTimeSec += clampedDt / 1000;

    if (gameState === 'PAUSED') {
      return;
    }

    // Decorative gentle drift during Title Menu or Game Over
    if (gameState === 'TITLE_MENU' || gameState === 'GAME_OVER') {
      this.updateAmbientBubbles(stageWidth, stageHeight, clampedDt);
      this.updateEffects(clampedDt);
      return;
    }

    // Calibration countdown (3 - 2 - 1) where players can test pinching bubbles live!
    if (gameState === 'CALIBRATING') {
      this.calibrationElapsedMs += clampedDt;
      const remainingSec = Math.ceil(
        (CALIBRATION_DURATION_MS - this.calibrationElapsedMs) / 1000
      );
      if (remainingSec < this.lastCountdownInt && remainingSec >= 1) {
        this.lastCountdownInt = remainingSec;
        this.audio.playCountdownTick(false);
      }

      this.updateAmbientBubbles(stageWidth, stageHeight, clampedDt);
      this.handleCalibrationPracticePinches(cursors);
      this.updateEffects(clampedDt);

      this.hudEmitAccumMs += clampedDt;
      if (this.hudEmitAccumMs >= 60) {
        this.hudEmitAccumMs = 0;
        this.emitHud(
          cursors.length,
          cursors.filter((c) => c.isPinching).length
        );
      }

      if (this.calibrationElapsedMs >= CALIBRATION_DURATION_MS) {
        this.audio.playCountdownTick(true);
        // Clear practice bubbles and immediately spawn a rich opening wave
        this.bubbles = [];
        for (let i = 0; i < 5; i++) {
          this.spawnBubble(stageWidth, stageHeight, false);
        }
        this.callbacks.onCountdownFinished();
      }
      return;
    }

    // PLAYING state
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    this.timeLeftMs = Math.max(0, this.timeLeftMs - clampedDt);

    if (this.frostRemainingMs > 0) {
      this.frostRemainingMs = Math.max(0, this.frostRemainingMs - clampedDt);
    }

    if (this.combo > 0 && nowMs - this.lastPopAtMs > COMBO_DECAY_MS) {
      this.combo = 0;
    }

    // Dynamic pacing curve: ramps slightly in the final 20 seconds
    const elapsedRatio = 1 - this.timeLeftMs / this.totalDurationMs;
    const pacingFactor = 1 + elapsedRatio * 0.25;
    const effectiveInterval = cfg.spawnIntervalMs / pacingFactor;

    this.spawnAccumMs += clampedDt;
    if (
      this.spawnAccumMs >= effectiveInterval &&
      this.bubbles.length < cfg.maxBubbles
    ) {
      this.spawnAccumMs = 0;
      this.spawnBubble(stageWidth, stageHeight, false);
    }

    const slowFactor = this.frostRemainingMs > 0 ? 0.48 : 1.0;

    // Update bubbles physics
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      if (b.popping) {
        b.popDelayMs -= clampedDt;
        if (b.popDelayMs <= 0) {
          this.bubbles.splice(i, 1);
        }
        continue;
      }

      b.wobblePhase += b.wobbleSpeed * (clampedDt / 1000) * slowFactor;
      const swayX = Math.sin(b.wobblePhase) * b.wobbleAmp;
      b.x += (b.vx + swayX) * (clampedDt / 1000) * slowFactor;
      b.y += b.vy * (clampedDt / 1000) * slowFactor;

      // Soft side wall bounce
      const margin = b.radius + 14;
      if (b.x < margin) {
        b.x = margin;
        b.vx = Math.abs(b.vx) * 0.7;
      } else if (b.x > stageWidth - margin) {
        b.x = stageWidth - margin;
        b.vx = -Math.abs(b.vx) * 0.7;
      }

      // Decay hover reaction
      b.hoverIntensity = Math.max(0, b.hoverIntensity - clampedDt / 160);

      // Remove bubbles that float past the top
      if (b.y < -b.radius - 32) {
        this.bubbles.splice(i, 1);
      }
    }

    // Evaluate hand pinch interactions
    this.handleActivePinches(cursors, nowMs);
    this.updateEffects(clampedDt);

    // Emit HUD snapshot at ~18Hz to keep React UI crisp without excessive renders
    this.hudEmitAccumMs += clampedDt;
    if (this.hudEmitAccumMs >= 55 || this.timeLeftMs <= 0) {
      this.hudEmitAccumMs = 0;
      this.emitHud(
        cursors.length,
        cursors.filter((c) => c.isPinching).length
      );
    }

    if (this.timeLeftMs <= 0) {
      this.audio.playRoundFinish();
      const totalGoodPopped =
        this.counts.classic +
        this.counts.golden +
        this.counts.chain +
        this.counts.frost;
      const accuracyPct =
        this.totalPinches > 0
          ? Math.min(
              100,
              Math.round((this.successfulPinches / this.totalPinches) * 100)
            )
          : 0;

      this.callbacks.onRoundComplete({
        score: this.score,
        difficulty: this.difficulty,
        inputMode: this.inputMode,
        isNewBest: false, // Filled by App against localStorage
        previousBest: 0,
        maxCombo: this.maxCombo,
        totalPopped: totalGoodPopped,
        totalPinches: this.totalPinches,
        accuracyPct,
        counts: { ...this.counts },
      });
    }
  }

  private updateAmbientBubbles(
    stageWidth: number,
    stageHeight: number,
    dtMs: number
  ): void {
    if (stageWidth <= 0 || stageHeight <= 0) return;
    if (this.bubbles.length < 9 && Math.random() < 0.04) {
      this.spawnBubble(stageWidth, stageHeight, false, 'classic');
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.wobblePhase += b.wobbleSpeed * (dtMs / 1000);
      b.x += (b.vx + Math.sin(b.wobblePhase) * b.wobbleAmp) * (dtMs / 1000);
      b.y += b.vy * 0.65 * (dtMs / 1000);
      b.hoverIntensity = Math.max(0, b.hoverIntensity - dtMs / 160);
      if (b.y < -b.radius - 30) {
        this.bubbles.splice(i, 1);
      }
    }
  }

  private handleCalibrationPracticePinches(cursors: HandCursor[]): void {
    for (const cursor of cursors) {
      if (cursor.justPinched) {
        this.ripples.push({
          x: cursor.x,
          y: cursor.y,
          radius: 10,
          maxRadius: 48,
          color: '#0284C7',
          alpha: 0.75,
          lineWidth: 2.5,
        });
      }
      const canPop = cursor.justPinched || cursor.activeBurstMs > 0;
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        const d = Math.hypot(b.x - cursor.x, b.y - cursor.y);
        if (d < b.radius + 26) {
          b.hoverIntensity = Math.min(1, b.hoverIntensity + 0.35);
          if (canPop) {
            this.spawnPopVisuals(b);
            this.audio.playClassicPop(1);
            this.bubbles.splice(i, 1);
          }
        }
      }
    }
  }

  private handleActivePinches(cursors: HandCursor[], nowMs: number): void {
    for (const cursor of cursors) {
      let poppedThisPinch = false;

      if (cursor.justPinched) {
        this.totalPinches += 1;
        this.ripples.push({
          x: cursor.x,
          y: cursor.y,
          radius: 8,
          maxRadius: 44,
          color: '#0284C7',
          alpha: 0.65,
          lineWidth: 2,
        });
      }

      const canPop = cursor.justPinched || cursor.activeBurstMs > 0;
      const catchTolerance = cursor.handedness === 'Pointer' ? 14 : 24;

      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        if (b.popping) continue;

        const dist = Math.hypot(b.x - cursor.x, b.y - cursor.y);
        if (dist <= b.radius + catchTolerance + 14) {
          b.hoverIntensity = Math.min(1, b.hoverIntensity + 0.4);
        }

        if (canPop && dist <= b.radius + catchTolerance) {
          this.popBubble(b, nowMs, false);
          poppedThisPinch = true;
          // Consume most of burst window after catching one bubble per pinch unless chain triggers
          cursor.activeBurstMs = Math.min(cursor.activeBurstMs, 45);
        }
      }

      if (poppedThisPinch && cursor.justPinched) {
        this.successfulPinches += 1;
      } else if (poppedThisPinch && !cursor.justPinched && this.successfulPinches < this.totalPinches) {
        this.successfulPinches += 1;
      }
    }
  }

  private popBubble(
    bubble: BubbleEntity,
    nowMs: number,
    isChainSecondary: boolean
  ): void {
    if (bubble.popping) return;
    bubble.popping = true;
    bubble.popDelayMs = 45;

    this.counts[bubble.kind] += 1;
    this.spawnPopVisuals(bubble);

    if (bubble.kind === 'spike') {
      this.combo = 0;
      this.score = Math.max(0, this.score - 150);
      this.audio.playSpikeHit();
      this.floatingTexts.push({
        x: bubble.x,
        y: bubble.y,
        vy: -54,
        text: '-150',
        subtext: '콤보 초기화',
        color: '#BE123C',
        life: 0,
        maxLife: 820,
        scale: 1.05,
      });
      return;
    }

    // Helpful bubble popped
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.lastPopAtMs = nowMs;

    const comboMultiplier = 1 + Math.min(Math.floor((this.combo - 1) / 3) * 0.25, 2.0);
    let basePoints = 100;
    let accentColor = '#0284C7';
    let subtext: string | undefined =
      this.combo >= 3 ? `${this.combo} COMBO` : undefined;

    if (bubble.kind === 'golden') {
      basePoints = 300;
      accentColor = '#B45309';
      this.timeLeftMs = Math.min(this.totalDurationMs + 10000, this.timeLeftMs + 3000);
      subtext = '+3초 보너스';
      this.audio.playGoldenPop();
    } else if (bubble.kind === 'chain') {
      basePoints = 180;
      accentColor = '#0369A1';
      subtext = '연쇄 폭발';
      this.audio.playChainPop();
      this.triggerChainExplosion(bubble, nowMs);
    } else if (bubble.kind === 'frost') {
      basePoints = 150;
      accentColor = '#0284C7';
      this.frostRemainingMs = FROST_EFFECT_MS;
      subtext = '슬로우 모션';
      this.audio.playFrostPop();
    } else if (!isChainSecondary) {
      this.audio.playClassicPop(this.combo);
    }

    const earned = Math.round(basePoints * comboMultiplier);
    this.score += earned;

    this.floatingTexts.push({
      x: bubble.x,
      y: bubble.y - 6,
      vy: -64,
      text: `+${earned}`,
      subtext,
      color: accentColor,
      life: 0,
      maxLife: 760,
      scale: bubble.kind === 'golden' ? 1.2 : 1.0,
    });
  }

  private triggerChainExplosion(source: BubbleEntity, nowMs: number): void {
    const chainRadius = Math.max(195, source.radius * 4.2);
    this.ripples.push({
      x: source.x,
      y: source.y,
      radius: source.radius * 0.6,
      maxRadius: chainRadius,
      color: '#0284C7',
      alpha: 0.7,
      lineWidth: 3,
    });

    for (const candidate of this.bubbles) {
      if (candidate.id === source.id || candidate.popping || candidate.kind === 'spike') {
        continue;
      }
      const d = Math.hypot(candidate.x - source.x, candidate.y - source.y);
      if (d <= chainRadius) {
        this.popBubble(candidate, nowMs, true);
      }
    }
  }

  private spawnBubble(
    stageWidth: number,
    stageHeight: number,
    randomY: boolean,
    forcedKind?: BubbleKind
  ): void {
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    const [minR, maxR] = cfg.radiusRange;
    const radius = minR + Math.random() * (maxR - minR);

    let kind: BubbleKind = forcedKind ?? 'classic';
    if (!forcedKind) {
      const roll = Math.random();
      if (roll < cfg.spikeChance) {
        kind = 'spike';
      } else if (roll < cfg.spikeChance + 0.085) {
        kind = 'golden';
      } else if (roll < cfg.spikeChance + 0.165) {
        kind = 'chain';
      } else if (roll < cfg.spikeChance + 0.235) {
        kind = 'frost';
      } else {
        kind = 'classic';
      }
    }

    const xPadding = radius + 36;
    const x =
      xPadding + Math.random() * Math.max(20, stageWidth - xPadding * 2);
    const y = randomY
      ? stageHeight * 0.25 + Math.random() * (stageHeight * 0.65)
      : stageHeight + radius + 12 + Math.random() * 40;

    // Larger bubbles rise slightly more gently; golden bubbles are brisker
    const sizeSpeedBias = (maxR - radius) / Math.max(1, maxR - minR);
    const baseRise = (88 + sizeSpeedBias * 64) * cfg.speedMultiplier;
    const vy = -(kind === 'golden' ? baseRise * 1.24 : baseRise);
    const vx = (Math.random() - 0.5) * 28;

    this.bubbles.push({
      id: this.nextBubbleId++,
      kind,
      x,
      y,
      vx,
      vy,
      radius: kind === 'golden' ? radius * 0.88 : radius,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 1.5 + Math.random() * 1.4,
      wobbleAmp: 18 + Math.random() * 24,
      hueOffset: Math.random() * 360,
      bornAt: performance.now(),
      hoverIntensity: 0,
      popDelayMs: 0,
      popping: false,
    });
  }

  private spawnPopVisuals(b: BubbleEntity): void {
    const paletteMap: Record<BubbleKind, string[]> = {
      classic: ['#38BDF8', '#7DD3FC', '#F472B6', '#A5F3FC', '#FFFFFF'],
      golden: ['#F59E0B', '#FCD34D', '#FEF3C7', '#FFFFFF'],
      chain: ['#0284C7', '#38BDF8', '#67E8F9', '#FFFFFF'],
      frost: ['#0EA5E9', '#BAE6FD', '#E0F2FE', '#FFFFFF'],
      spike: ['#BE123C', '#FB7185', '#475569'],
    };
    const colors = paletteMap[b.kind];
    const count = this.reducedMotion ? 6 : 14;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 95 + Math.random() * 190;
      this.particles.push({
        x: b.x + Math.cos(angle) * b.radius * 0.45,
        y: b.y + Math.sin(angle) * b.radius * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        radius: 2.5 + Math.random() * 4.5,
        color: colors[i % colors.length],
        alpha: 0.92,
        life: 0,
        maxLife: 360 + Math.random() * 240,
      });
    }

    this.ripples.push({
      x: b.x,
      y: b.y,
      radius: b.radius * 0.72,
      maxRadius: b.radius * 1.85,
      color: colors[0],
      alpha: 0.82,
      lineWidth: 2.5,
    });
  }

  private updateEffects(dtMs: number): void {
    const dtSec = dtMs / 1000;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dtMs;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 290 * dtSec; // Gentle gravity on water droplets
      p.vx *= 0.96;
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += (r.maxRadius - r.radius) * Math.min(1, dtSec * 12);
      r.alpha -= dtSec * 2.4;
      if (r.alpha <= 0.02) {
        this.ripples.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      t.life += dtMs;
      if (t.life >= t.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dtSec;
      t.vy *= 0.94;
    }
  }

  private emitHud(handsDetected: number, pinchingCount: number): void {
    const countdownValue = Math.max(
      1,
      Math.ceil((CALIBRATION_DURATION_MS - this.calibrationElapsedMs) / 1000)
    );
    this.callbacks.onHudUpdate({
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      timeLeftSec: this.timeLeftMs / 1000,
      totalDurationSec: this.totalDurationMs / 1000,
      frostActiveSec: this.frostRemainingMs / 1000,
      handsDetected,
      pinchingCount,
      countdownValue,
    });
  }

  /**
   * Renders all bubbles, water droplet bursts, floating score popups,
   * hand skeleton guide, and pinch cursors onto the AR canvas.
   */
  render(
    ctx: CanvasRenderingContext2D,
    stageWidth: number,
    stageHeight: number,
    cursors: HandCursor[],
    gameState: GameState
  ): void {
    ctx.clearRect(0, 0, stageWidth, stageHeight);

    // Subtle cool glacier vignette when Frost Slow-Mo is active
    if (this.frostRemainingMs > 0 && gameState === 'PLAYING') {
      const intensity = Math.min(1, this.frostRemainingMs / 600) * 0.22;
      const grad = ctx.createRadialGradient(
        stageWidth / 2,
        stageHeight / 2,
        Math.min(stageWidth, stageHeight) * 0.3,
        stageWidth / 2,
        stageHeight / 2,
        Math.max(stageWidth, stageHeight) * 0.72
      );
      grad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      grad.addColorStop(1, `rgba(14, 165, 233, ${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, stageWidth, stageHeight);
    }

    // 1. Expanding ripples
    for (const r of this.ripples) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.lineWidth = r.lineWidth;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Soap bubbles
    for (const b of this.bubbles) {
      this.drawBubble(ctx, b);
    }

    // 3. Water droplet particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Hand skeleton & pinch cursors
    if (gameState === 'CALIBRATING' || gameState === 'PLAYING') {
      for (const cursor of cursors) {
        if (this.showSkeleton && cursor.landmarks && cursor.landmarks.length === 21) {
          this.drawHandSkeleton(ctx, cursor);
        }
        this.drawPinchCursor(ctx, cursor);
      }
    }

    // 5. Floating score / combo popups
    for (const ft of this.floatingTexts) {
      const progress = ft.life / ft.maxLife;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Subtle white outline so scores stay sharp over bright OR dark webcam clothes
      ctx.font = `700 ${Math.round(24 * ft.scale)}px "JetBrains Mono", monospace`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);

      if (ft.subtext) {
        ctx.font = '600 12px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(ft.subtext, ft.x, ft.y + 20);
        ctx.fillStyle = '#0F2537';
        ctx.fillText(ft.subtext, ft.x, ft.y + 20);
      }
      ctx.restore();
    }
  }

  private drawBubble(ctx: CanvasRenderingContext2D, b: BubbleEntity): void {
    ctx.save();
    ctx.translate(b.x, b.y);

    // Subtle organic breathing & catch-squash deformation
    const breath = Math.sin(this.ambientTimeSec * 3.4 + b.wobblePhase) * 0.025;
    const popSquash = b.popping ? 0.14 : b.hoverIntensity * 0.06;
    ctx.scale(1 + breath + popSquash, 1 - breath - popSquash * 0.7);

    const r = b.radius;

    if (b.kind === 'spike') {
      this.drawSpikeBubble(ctx, r);
      ctx.restore();
      return;
    }

    // Translucent glass soap bubble body
    const bodyGrad = ctx.createRadialGradient(
      -r * 0.3,
      -r * 0.35,
      r * 0.1,
      0,
      0,
      r
    );

    if (b.kind === 'golden') {
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
      bodyGrad.addColorStop(0.55, 'rgba(254, 243, 199, 0.24)');
      bodyGrad.addColorStop(0.84, 'rgba(245, 158, 11, 0.44)');
      bodyGrad.addColorStop(1, 'rgba(217, 119, 6, 0.78)');
    } else if (b.kind === 'chain') {
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
      bodyGrad.addColorStop(0.55, 'rgba(224, 242, 254, 0.24)');
      bodyGrad.addColorStop(0.84, 'rgba(14, 165, 233, 0.46)');
      bodyGrad.addColorStop(1, 'rgba(2, 132, 199, 0.82)');
    } else if (b.kind === 'frost') {
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.84)');
      bodyGrad.addColorStop(0.6, 'rgba(240, 249, 255, 0.32)');
      bodyGrad.addColorStop(0.88, 'rgba(125, 211, 252, 0.54)');
      bodyGrad.addColorStop(1, 'rgba(56, 189, 248, 0.8)');
    } else {
      // Iridescent sunlit soap bubble
      const h1 = (b.hueOffset + this.ambientTimeSec * 28) % 360;
      const h2 = (h1 + 115) % 360;
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
      bodyGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.11)');
      bodyGrad.addColorStop(0.82, `hsla(${h1}, 82%, 74%, 0.34)`);
      bodyGrad.addColorStop(1, `hsla(${h2}, 86%, 64%, 0.68)`);
    }

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Outer glass refraction rim
    ctx.lineWidth = b.hoverIntensity > 0.2 ? 2.4 : 1.5;
    ctx.strokeStyle =
      b.kind === 'golden'
        ? 'rgba(217, 119, 6, 0.85)'
        : b.kind === 'chain'
          ? 'rgba(2, 132, 199, 0.88)'
          : b.kind === 'frost'
            ? 'rgba(14, 165, 233, 0.85)'
            : 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();

    // Secondary inner ring for Chain bubble (non-hue-only visual marker)
    if (b.kind === 'chain') {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Crisp sunlit studio window reflection (top-left curved crescent)
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.34, r * 0.24, r * 0.12, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.fill();

    // Small secondary sparkle dot
    ctx.beginPath();
    ctx.arc(-r * 0.54, -r * 0.08, r * 0.06, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();

    // Soft bottom-right caustics bounce arc
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0.15 * Math.PI, 0.42 * Math.PI);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Non-hue-only interior emblems for special bubbles
    if (b.kind === 'golden') {
      this.drawFourPointStar(ctx, 0, -2, r * 0.32, '#B45309');
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#92400E';
      ctx.fillText('+3s', 0, r * 0.48);
    } else if (b.kind === 'chain') {
      this.drawBurstIcon(ctx, 0, 0, r * 0.3, '#0369A1');
    } else if (b.kind === 'frost') {
      this.drawSnowflakeIcon(ctx, 0, 0, r * 0.32, '#0369A1');
    }

    ctx.restore();
  }

  private drawSpikeBubble(ctx: CanvasRenderingContext2D, r: number): void {
    const spikes = 12;
    const outerR = r * 1.12;
    const innerR = r * 0.86;

    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (Math.PI * i) / spikes;
      const rad = i % 2 === 0 ? outerR : innerR;
      const px = Math.cos(angle) * rad;
      const py = Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 4, 0, 0, outerR);
    grad.addColorStop(0, 'rgba(71, 85, 105, 0.86)');
    grad.addColorStop(0.7, 'rgba(30, 41, 59, 0.92)');
    grad.addColorStop(1, 'rgba(159, 18, 57, 0.95)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.95)';
    ctx.stroke();

    // Clear X mark inside for immediate color-independent recognition
    const arm = r * 0.28;
    ctx.beginPath();
    ctx.moveTo(-arm, -arm);
    ctx.lineTo(arm, arm);
    ctx.moveTo(arm, -arm);
    ctx.lineTo(-arm, arm);
    ctx.strokeStyle = '#FFF1F2';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  private drawFourPointStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * i) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? size : size * 0.36;
      const px = Math.cos(angle) * rad;
      const py = Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  private drawBurstIcon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * size * 0.35, Math.sin(a) * size * 0.35);
      ctx.lineTo(Math.cos(a) * size, Math.sin(a) * size);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  private drawSnowflakeIcon(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * i) / 3;
      const dx = Math.cos(a) * size;
      const dy = Math.sin(a) * size;
      ctx.beginPath();
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHandSkeleton(
    ctx: CanvasRenderingContext2D,
    cursor: HandCursor
  ): void {
    const lms = cursor.landmarks;
    if (!lms) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle dark halo for legibility over sunlit areas
    ctx.strokeStyle = 'rgba(15, 37, 55, 0.22)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (const [a, b] of HAND_SKELETON_CONNECTIONS) {
      ctx.moveTo(lms[a].x, lms[a].y);
      ctx.lineTo(lms[b].x, lms[b].y);
    }
    ctx.stroke();

    // Crisp translucent white skeleton lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.75;
    ctx.stroke();

    // Highlight thumb tip (4) and index tip (8) clearly
    for (let i = 0; i < lms.length; i++) {
      const isPinchTip = i === 4 || i === 8;
      ctx.beginPath();
      ctx.arc(lms[i].x, lms[i].y, isPinchTip ? 5.5 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = isPinchTip
        ? cursor.isPinching
          ? '#0284C7'
          : '#FFFFFF'
        : 'rgba(255, 255, 255, 0.78)';
      ctx.fill();
      if (isPinchTip) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0284C7';
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawPinchCursor(
    ctx: CanvasRenderingContext2D,
    cursor: HandCursor
  ): void {
    ctx.save();

    // Connect thumb and index with a delicate pinch caliper line (camera mode)
    if (cursor.handedness !== 'Pointer') {
      ctx.beginPath();
      ctx.moveTo(cursor.thumb.x, cursor.thumb.y);
      ctx.lineTo(cursor.index.x, cursor.index.y);
      ctx.strokeStyle = cursor.isPinching
        ? 'rgba(2, 132, 199, 0.92)'
        : 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = cursor.isPinching ? 3 : 1.75;
      ctx.setLineDash(cursor.isPinching ? [] : [4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Pinch ring shrinks cleanly as thumb and index approach each other
    const ringRadius = 30 - cursor.pinchProgress * 16;

    // Outer contrast halo
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = cursor.isPinching ? 5.5 : 4;
    ctx.stroke();

    // Primary cerulean ring
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = cursor.isPinching ? '#0284C7' : '#0F2537';
    ctx.lineWidth = cursor.isPinching ? 3 : 2;
    ctx.stroke();

    // Center focus bead when pinched
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, cursor.isPinching ? 5.5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = cursor.isPinching ? '#0284C7' : 'rgba(2, 132, 199, 0.85)';
    ctx.fill();

    // Radial progress arc showing pinch closure progress
    if (!cursor.isPinching && cursor.pinchProgress > 0.15) {
      ctx.beginPath();
      ctx.arc(
        cursor.x,
        cursor.y,
        ringRadius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * cursor.pinchProgress
      );
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }
}
