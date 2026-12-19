import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { gameAudio } from '../game/audio';
import { ASSETS, DELETED_PLAYER_CROP, DRONE_CROP } from '../game/constants';
import { getNextSlideIndex, getPrevSlideIndex, STORY_SLIDES } from '../game/narrative';
import { computeSpriteDrawSize, getEnemySliceRect } from '../game/rules';
import type { EnemySpriteKey, FighterId } from '../game/types';

interface StoryCutsceneProps {
  selectedFighter?: FighterId;
  interactive?: boolean;
  onFinish: () => void;
}

interface CutParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SkylineBar {
  x: number;
  w: number;
  h: number;
  layer: number;
}

// Window type extensions for persistent cutscene state
interface DroneState {
  alive: boolean[];
  destroyTime: number[];
  explodeParticles: CutParticle[][];
}

declare global {
  interface Window {
    __portalParticles: { angle: number; radius: number; speed: number; drift: number; size: number; hue: number; life: number }[];
    __droneStates: DroneState[];
  }
}

function drawLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  segments = 8,
  jitter = 18
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const bx = x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter;
    const by = y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter;
    ctx.lineTo(bx, by);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function StoryCutscene({
  selectedFighter = 'KAIRO-404',
  interactive = true,
  onFinish,
}: StoryCutsceneProps) {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [typedLen, setTypedLen] = useState(0);
  const [flashAlpha, setFlashAlpha] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneIdxRef = useRef(0);
  const sceneTimeRef = useRef(0);
  const dragStartX = useRef<number | null>(null);
  const interactiveRef = useRef(interactive);

  interactiveRef.current = interactive;
  sceneIdxRef.current = sceneIdx;

  const slide = STORY_SLIDES[sceneIdx];
  const isLast = sceneIdx === STORY_SLIDES.length - 1;

  // Typewriter subtitle animation
  useEffect(() => {
    if (!interactive) {
      setTypedLen(0);
      return;
    }
    sceneTimeRef.current = 0;
    setTypedLen(0);
    setFlashAlpha(0.7);
    const fadeTimer = window.setTimeout(() => setFlashAlpha(0), 120);
    const text = STORY_SLIDES[sceneIdx].body;
    let i = 0;
    const id = window.setInterval(() => {
      i += 3;
      if (i >= text.length) {
        setTypedLen(text.length);
        window.clearInterval(id);
      } else {
        setTypedLen(i);
      }
    }, 18);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearInterval(id);
    };
  }, [sceneIdx, interactive]);

  // Subtle sci-fi synth cues when advancing scenes
  const playCueForScene = useCallback((idx: number) => {
    if (idx === 0) gameAudio.playGlitchZap();
    else if (idx === 1) gameAudio.playCutsceneHum();
    else if (idx === 2) gameAudio.playWhoosh();
    else gameAudio.playBootChime();
  }, []);

  const handleNext = useCallback(() => {
    if (sceneIdx >= STORY_SLIDES.length - 1) {
      gameAudio.playWhoosh();
      onFinish();
      return;
    }
    const next = getNextSlideIndex(sceneIdx);
    setSceneIdx(next);
    playCueForScene(next);
  }, [sceneIdx, onFinish, playCueForScene]);

  const handlePrev = useCallback(() => {
    if (sceneIdx <= 0) return;
    const prev = getPrevSlideIndex(sceneIdx);
    setSceneIdx(prev);
    playCueForScene(prev);
  }, [sceneIdx, playCueForScene]);

  const handleSkip = useCallback(() => {
    gameAudio.playWhoosh();
    onFinish();
  }, [onFinish]);

  useEffect(() => {
    if (!interactive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowRight' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.code === 'Escape') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [interactive, handleNext, handlePrev, handleSkip]);

  // Play initial scene cue once interactive becomes true
  useEffect(() => {
    if (interactive) {
      gameAudio.playGlitchZap();
    }
  }, [interactive]);

  // Full-bleed HTML5 Canvas Cutscene Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const kairoImg = new Image();
    kairoImg.src = ASSETS.kairoSprite;
    const vexImg = new Image();
    vexImg.src = ASSETS.vexSprite;
    const droneImg = new Image();
    droneImg.src = ASSETS.droneSprite;
    const sheetImg = new Image();
    sheetImg.src = ASSETS.enemiesSheet;
    const deletedImg = new Image();
    let hasCustomDeleted = false;

    const probeDeleted = (i: number) => {
      if (i >= ASSETS.deletedPlayerCandidates.length) return;
      const p = new Image();
      p.onload = () => {
        if (p.naturalWidth > 0) {
          deletedImg.src = ASSETS.deletedPlayerCandidates[i];
          hasCustomDeleted = true;
        } else {
          probeDeleted(i + 1);
        }
      };
      p.onerror = () => probeDeleted(i + 1);
      p.src = ASSETS.deletedPlayerCandidates[i];
    };
    probeDeleted(0);

    const stars = Array.from({ length: 90 }, (_, i) => ({
      x: ((i * 97.3) % 100) / 100,
      y: ((i * 61.7) % 100) / 100,
      r: 0.8 + (i % 3) * 0.7,
      spd: 0.01 + (i % 5) * 0.006,
      layer: i % 3,
      col: i % 4 === 0 ? '#38bdf8' : i % 3 === 0 ? '#f472b6' : '#e2e8f0',
    }));

    const skyline: SkylineBar[] = [];
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < 24; i++) {
        skyline.push({
          x: i * 95 + layer * 40,
          w: 44 + ((i * 17) % 48),
          h: (layer === 0 ? 150 : 95) + ((i * 53) % (layer === 0 ? 180 : 110)),
          layer,
        });
      }
    }

    let dissolveParticles: CutParticle[] = [];
    let slashParticles: CutParticle[] = [];
    let droneHitFlash = 0;

    let W = window.innerWidth;
    let H = window.innerHeight;
    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W;
      canvas.height = H;
    };
    resize();
    window.addEventListener('resize', resize);

    const drawSheetBoss = (
      key: EnemySpriteKey,
      cx: number,
      bottomY: number,
      drawH: number,
      alpha = 1
    ) => {
      if (!sheetImg.complete || sheetImg.naturalWidth === 0) return;
      const rect = getEnemySliceRect(sheetImg.naturalWidth, sheetImg.naturalHeight, key);
      const { drawW } = computeSpriteDrawSize(rect.sw, rect.sh, drawH);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(sheetImg, rect.sx, rect.sy, rect.sw, rect.sh, cx - drawW / 2, bottomY - drawH, drawW, drawH);
      ctx.drawImage(sheetImg, rect.sx, rect.sy, rect.sw, rect.sh, cx - drawW / 2, bottomY - drawH, drawW, drawH);
      ctx.restore();
    };

    const drawSpriteUpright = (
      img: HTMLImageElement,
      cx: number,
      bottomY: number,
      targetH: number,
      alpha = 1,
      cropSides = true,
      tilt = 0,
      customCrop?: { sx: number; sy: number; sw: number; sh: number }
    ) => {
      if (!img.complete || img.naturalWidth === 0) return;
      const sx = customCrop
        ? img.naturalWidth * customCrop.sx
        : cropSides
        ? img.naturalWidth * 0.1
        : 0;
      const sy = customCrop ? img.naturalHeight * customCrop.sy : 0;
      const sw = customCrop
        ? img.naturalWidth * customCrop.sw
        : cropSides
        ? img.naturalWidth * 0.8
        : img.naturalWidth;
      const sh = customCrop
        ? img.naturalHeight * customCrop.sh
        : cropSides
        ? img.naturalHeight * 0.94
        : img.naturalHeight;
      const { drawW, drawH } = computeSpriteDrawSize(sw, sh, targetH);
      ctx.save();
      ctx.translate(cx, bottomY - drawH / 2);
      if (tilt) ctx.rotate(tilt);
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    };

    const activeImg = () => (selectedFighter === 'KAIRO-404' ? kairoImg : vexImg);
    const partnerImg = () =>
      hasCustomDeleted && deletedImg.complete && deletedImg.naturalWidth > 0
        ? deletedImg
        : selectedFighter === 'KAIRO-404'
        ? vexImg
        : kairoImg;

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      if (interactiveRef.current) {
        sceneTimeRef.current += dt;
      }
      const st = sceneTimeRef.current;
      const idx = sceneIdxRef.current;
      const deckY = H * 0.72;

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // ================== SCENE 1: THE ACCIDENTAL DELETION ==================
      if (idx === 0) {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#07020e');
        bg.addColorStop(0.55, '#190624');
        bg.addColorStop(1, '#090717');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Camera shake once vortex surges
        const cycleT = st % 6.5;
        const pullPhase = Math.max(0, Math.min(1, (cycleT - 0.8) / 3.8));
        const shakeAmt = pullPhase > 0.05 && pullPhase < 0.95 ? (Math.sin(pullPhase * Math.PI) * 9) : 0;
        ctx.save();
        if (shakeAmt > 0.2) {
          ctx.translate((Math.random() - 0.5) * shakeAmt, (Math.random() - 0.5) * shakeAmt);
        }

        // Stars
        stars.forEach((s) => {
          ctx.fillStyle = s.col;
          ctx.globalAlpha = 0.45 + 0.35 * Math.sin(ts * 0.002 + s.x * 20);
          ctx.fillRect(s.x * W, s.y * H, s.r * 2, s.r * 2);
        });
        ctx.globalAlpha = 1;

        // Glowing Cyber Deck Floor with perspective lines
        ctx.fillStyle = '#0c0a1d';
        ctx.fillRect(0, deckY, W, H - deckY);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, deckY);
        ctx.lineTo(W, deckY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1;
        for (let i = -8; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(W * 0.5 + i * 70, deckY);
          ctx.lineTo(W * 0.5 + i * 195, H);
          ctx.stroke();
        }

        // Swirling Crimson-Purple Black Hole Rift opening above UNIT-00
        const vortexX = W * 0.59;
        const vortexY = H * 0.28;
        const vortexRadius = Math.max(12, Math.min(1, cycleT / 1.1) * Math.min(130, W * 0.13));

        const vAura = ctx.createRadialGradient(vortexX, vortexY, 10, vortexX, vortexY, vortexRadius * 2.1);
        vAura.addColorStop(0, 'rgba(0,0,0,0.95)');
        vAura.addColorStop(0.32, 'rgba(244,63,94,0.85)');
        vAura.addColorStop(0.65, 'rgba(168,85,247,0.45)');
        vAura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = vAura;
        ctx.beginPath();
        ctx.arc(vortexX, vortexY, Math.max(0.1, vortexRadius * 2.1), 0, Math.PI * 2);
        ctx.fill();

        for (let r = 0; r < 3; r++) {
          ctx.save();
          ctx.translate(vortexX, vortexY);
          ctx.rotate(ts * 0.002 * (r % 2 === 0 ? 1 : -1) + r);
          ctx.strokeStyle = r === 0 ? '#fb7185' : r === 1 ? '#c084fc' : '#facc15';
          ctx.lineWidth = 3 - r * 0.6;
          ctx.setLineDash([28, 16]);
          ctx.beginPath();
          ctx.ellipse(0, 0, vortexRadius * (1.25 - r * 0.2), vortexRadius * (0.48 - r * 0.08), 0.25 * r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Main fighter on the left reaching out toward UNIT-00
        const fighterX = W * 0.36;
        drawSpriteUpright(activeImg(), fighterX, deckY, Math.min(220, H * 0.31), 1, true, 0.08 * pullPhase);

        // Energy tether reaching out briefly
        if (pullPhase > 0.1 && pullPhase < 0.72) {
          drawLightning(ctx, fighterX + 30, deckY - 95, vortexX, deckY - 85 - pullPhase * (deckY - vortexY - 40), '#38bdf8', 7, 16);
        }

        // UNIT-00 being pulled upward into the vortex & dissolving into static
        const unitLift = pullPhase * (deckY - vortexY);
        const unitAlpha = Math.max(0, 1 - Math.pow(pullPhase, 1.55));
        const unitX = vortexX + (pullPhase > 0.1 ? Math.sin(ts * 0.04) * 6 : 0);
        const unitBottomY = deckY - unitLift;
        const unitH = Math.min(210, H * 0.29) * (1 - pullPhase * 0.45);

        if (unitAlpha > 0.04) {
          drawSpriteUpright(
            partnerImg(),
            unitX,
            unitBottomY,
            unitH,
            unitAlpha,
            !hasCustomDeleted,
            pullPhase * 0.35,
            hasCustomDeleted ? DELETED_PLAYER_CROP : undefined
          );
          // Floating holographic distress callout above UNIT-00
          ctx.save();
          ctx.globalAlpha = unitAlpha;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(unitX - 74, unitBottomY - unitH - 42, 148, 26, 13);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fda4af';
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('WAIT—NO! 404!!', unitX, unitBottomY - unitH - 25);
          ctx.restore();
        }

        // Pixel-dissolve particles sucked upward into the void rift
        if (pullPhase > 0.05 && pullPhase < 0.92 && Math.random() < 0.85) {
          for (let k = 0; k < 4; k++) {
            dissolveParticles.push({
              x: vortexX + (Math.random() - 0.5) * 90,
              y: unitBottomY - Math.random() * unitH,
              vx: (vortexX - (vortexX + (Math.random() - 0.5) * 90)) * 2,
              vy: -120 - Math.random() * 190,
              life: 0.75,
              maxLife: 0.75,
              size: 3 + Math.random() * 5,
              color: Math.random() > 0.45 ? '#f43f5e' : '#38bdf8',
            });
          }
        }
        dissolveParticles.forEach((p) => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.size, p.size);
        });
        // Cap dissolve particle array for smooth 60 FPS
        if (dissolveParticles.length > 180) dissolveParticles.splice(0, dissolveParticles.length - 180);
        dissolveParticles = dissolveParticles.filter((p) => p.life > 0);
        ctx.globalAlpha = 1;

        // Chromatic RGB glitch tear slices
        if (Math.random() < 0.22 * (0.3 + pullPhase)) {
          const gy = Math.random() * H;
          const gh = 6 + Math.random() * 18;
          ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
          ctx.fillRect(0, gy, W, gh);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.fillRect(14, gy + 3, W, gh * 0.5);
        }

        // Floating hero callout on left
        if (pullPhase > 0.25) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, (pullPhase - 0.25) * 2.5);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          const bx = fighterX;
          const by = deckY - Math.min(220, H * 0.31) - 42;
          ctx.beginPath();
          ctx.roundRect(bx - 78, by, 156, 26, 13);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#7dd3fc';
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('HOLD ON! I GOT YOU—', bx, by + 17);
          ctx.restore();
        }

        ctx.restore();
      }

      // ================== SCENE 2: THREE ROGUE WARDENS ==================
      else if (idx === 1) {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0d0209');
        bg.addColorStop(0.5, '#250612');
        bg.addColorStop(1, '#09030c');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Smooth camera pan across the boss chamber
        const panOffset = Math.sin(st * 0.6) * Math.min(70, W * 0.055);
        ctx.save();
        ctx.translate(panOffset, 0);

        // Giant Chained [ ⟲ UNDO ] Core in the background
        const coreX = W * 0.5;
        const coreY = H * 0.34;
        const coreGlow = ctx.createRadialGradient(coreX, coreY, 16, coreX, coreY, 190);
        coreGlow.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
        coreGlow.addColorStop(0.45, 'rgba(244, 63, 94, 0.32)');
        coreGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(coreX, coreY, Math.max(0.1, 190), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(coreX, coreY, Math.max(0.1, 64), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 20px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⟲ UNDO', coreX, coreY + 7);

        // Floor deck
        ctx.fillStyle = '#14060d';
        ctx.fillRect(-120, deckY, W + 240, H - deckY);
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-120, deckY);
        ctx.lineTo(W + 120, deckY);
        ctx.stroke();

        // Towering Boss Trio positions
        const spread = Math.min(340, W * 0.27);
        const bosses: { key: EnemySpriteKey; name: string; x: number; col: string; h: number }[] = [
          { key: 'warden', name: 'WARDEN.SYS', x: W * 0.5 - spread, col: '#fb7185', h: Math.min(230, H * 0.32) },
          { key: 'nullBoss', name: 'NULL-PRIME', x: W * 0.5, col: '#facc15', h: Math.min(265, H * 0.37) },
          { key: 'seraph', name: 'CHRONO-SERAPH', x: W * 0.5 + spread, col: '#34d399', h: Math.min(235, H * 0.33) },
        ];

        // Glowing Laser Energy Chains locking down the UNDO core
        bosses.forEach((b) => {
          ctx.save();
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
          ctx.lineWidth = 4;
          ctx.setLineDash([14, 8]);
          ctx.beginPath();
          ctx.moveTo(b.x, deckY - b.h * 0.55);
          ctx.lineTo(coreX, coreY);
          ctx.stroke();
          ctx.restore();

          // Lightning arcs crackling between bosses and core
          if (Math.random() < 0.35) {
            drawLightning(ctx, b.x, deckY - b.h * 0.55, coreX, coreY, '#fda4af', 6, 22);
          }
        });

        // Draw backlit bosses
        bosses.forEach((b) => {
          const back = ctx.createRadialGradient(b.x, deckY - b.h * 0.48, 18, b.x, deckY - b.h * 0.48, b.h * 0.65);
          back.addColorStop(0, 'rgba(244,63,94,0.42)');
          back.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = back;
          ctx.beginPath();
          ctx.arc(b.x, deckY - b.h * 0.48, Math.max(0.1, b.h * 0.65), 0, Math.PI * 2);
          ctx.fill();

          drawSheetBoss(b.key, b.x, deckY, b.h, 1);

          ctx.fillStyle = b.col;
          ctx.font = 'bold 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(b.name, b.x, deckY + 24);
        });

        ctx.restore();
      }

      // ================== SCENE 3: RUN THE GAUNTLET ==================
      else if (idx === 2) {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#030512');
        bg.addColorStop(0.4, '#0a0f2a');
        bg.addColorStop(0.7, '#150a30');
        bg.addColorStop(1, '#080418');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Deep starfield with parallax drift
        stars.forEach((s) => {
          const sx = (s.x + st * 0.008 * (s.layer || 0)) % 1;
          const sy = (s.y + st * 0.004) % 1;
          ctx.globalAlpha = 0.3 + 0.5 * Math.sin(ts * 0.0015 + s.x * 50);
          ctx.fillStyle = s.col;
          ctx.fillRect(sx * W, sy * H, s.r * 2, s.r * 2);
        });
        ctx.globalAlpha = 1;

        // Scrolling neon parallax skyline
        skyline.forEach((bar) => {
          const spd = bar.layer === 0 ? 90 : 220;
          const totalW = 24 * 95;
          const x = (((bar.x - st * spd) % totalW) + totalW) % totalW - 100;
          ctx.fillStyle = bar.layer === 0 ? '#0c1630' : '#081022';
          ctx.fillRect(x, deckY - bar.h, bar.w, bar.h);
          ctx.fillStyle = bar.layer === 0 ? 'rgba(168,85,247,0.22)' : 'rgba(56,189,248,0.35)';
          ctx.fillRect(x, deckY - bar.h, bar.w, 2);
        });

        // Intense hyper-speed radial speed lines converging on portal
        ctx.strokeStyle = 'rgba(56,189,248,0.18)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 48; i++) {
          const angle = (i / 48) * Math.PI * 2;
          const len = 300 + Math.sin(st * 8 + i) * 80;
          const portalX = W * 0.84;
          const portalY = H * 0.44;
          ctx.beginPath();
          ctx.moveTo(portalX + Math.cos(angle) * 140, portalY + Math.sin(angle) * 140);
          ctx.lineTo(portalX + Math.cos(angle) * (140 + len), portalY + Math.sin(angle) * (140 + len));
          ctx.stroke();
        }

        // Deck highway floor with energy strips
        ctx.fillStyle = '#050814';
        ctx.fillRect(0, deckY, W, H - deckY);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, deckY, W, 3);
        // Pulsing energy strips
        for (let s = 0; s < 4; s++) {
          const stripX = (W * 0.15 + s * W * 0.22 - st * 400) % (W + 200) - 100;
          ctx.fillStyle = `rgba(56,189,248,${0.15 + Math.sin(st * 6 + s) * 0.1})`;
          ctx.fillRect(stripX, deckY, 60, H - deckY);
        }

        // ===== COSMIC SINGULARITY PORTAL =====
        const portalX = W * 0.84;
        const portalY = H * 0.44;
        const portalTime = st * 1.2;

        // Deep void singularity core - absolute black with event horizon glow
        const singularityRadius = 85 + Math.sin(portalTime * 0.7) * 8;
        const coreGradient = ctx.createRadialGradient(portalX, portalY, 0, portalX, portalY, singularityRadius * 1.5);
        coreGradient.addColorStop(0, '#000000');
        coreGradient.addColorStop(0.15, '#050210');
        coreGradient.addColorStop(0.4, 'rgba(30, 10, 60, 0.8)');
        coreGradient.addColorStop(0.7, 'rgba(56, 189, 248, 0.25)');
        coreGradient.addColorStop(1, 'rgba(168, 85, 247, 0.08)');
        ctx.fillStyle = coreGradient;
        ctx.beginPath();
        ctx.arc(portalX, portalY, Math.max(0.1, singularityRadius * 1.5), 0, Math.PI * 2);
        ctx.fill();

        // Spiraling energy arms (3 arms rotating)
        for (let arm = 0; arm < 3; arm++) {
          ctx.save();
          ctx.translate(portalX, portalY);
          ctx.rotate(portalTime * (arm % 2 === 0 ? 0.6 : -0.8) + arm * 2.094);
          const armGrad = ctx.createLinearGradient(0, 0, 220, 0);
          armGrad.addColorStop(0, 'rgba(56,189,248,0)');
          armGrad.addColorStop(0.3, `rgba(${arm === 0 ? '56,189,248' : arm === 1 ? '168,85,247' : '244,63,94'},0.7)`);
          armGrad.addColorStop(0.7, `rgba(${arm === 0 ? '56,189,248' : arm === 1 ? '168,85,247' : '244,63,94'},0.4)`);
          armGrad.addColorStop(1, 'rgba(56,189,248,0)');
          ctx.strokeStyle = armGrad;
          ctx.lineWidth = 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(90, 0);
          ctx.bezierCurveTo(130, -40 * Math.sin(portalTime * 2), 170, 40 * Math.cos(portalTime * 2), 220, 0);
          ctx.stroke();
          ctx.restore();
        }

        // Rotating cyber-runes orbiting the singularity (inner ring)
        const innerRuneCount = 8;
        const innerOrbitRadius = 110;
        for (let r = 0; r < innerRuneCount; r++) {
          const angle = portalTime * 1.5 + (r / innerRuneCount) * Math.PI * 2;
          const rx = portalX + Math.cos(angle) * innerOrbitRadius;
          const ry = portalY + Math.sin(angle) * innerOrbitRadius;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(angle + Math.PI / 2);
          const runes = ['◈', '◆', '◇', '◆', '◈', '◇', '◆', '◈'];
          ctx.fillStyle = `rgba(56, 189, 248, ${0.6 + Math.sin(portalTime * 4 + r) * 0.3})`;
          ctx.font = 'bold 20px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(runes[r % runes.length], 0, 0);
          ctx.restore();
        }

        // Outer rotating cyber-runes (counter-rotating)
        const outerRuneCount = 12;
        const outerOrbitRadius = 165;
        for (let r = 0; r < outerRuneCount; r++) {
          const angle = -portalTime * 0.9 + (r / outerRuneCount) * Math.PI * 2;
          const rx = portalX + Math.cos(angle) * outerOrbitRadius;
          const ry = portalY + Math.sin(angle) * outerOrbitRadius;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(angle + Math.PI / 2 + Math.PI / 4);
          const outerRunes = ['▲', '▼', '●', '■', '▲', '▼', '●', '■', '▲', '▼', '●', '■'];
          ctx.fillStyle = `rgba(168, 85, 247, ${0.5 + Math.sin(portalTime * 3 + r * 2) * 0.3})`;
          ctx.font = '14px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(outerRunes[r % outerRunes.length], 0, 0);
          ctx.restore();
        }

        // Event horizon ring - intense energy boundary
        const horizonPulse = 1 + Math.sin(portalTime * 3) * 0.08;
        ctx.save();
        ctx.translate(portalX, portalY);
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.9 * horizonPulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.1, singularityRadius * horizonPulse), 0, Math.PI * 2);
        ctx.stroke();
        // Inner glow ring
        ctx.strokeStyle = `rgba(168, 85, 247, ${0.6 * horizonPulse})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.1, singularityRadius * 0.7 * horizonPulse), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Particle accretion disk - spiraling matter being pulled in
        if (!window.__portalParticles) window.__portalParticles = [];
        const pParts = window.__portalParticles;
        if (pParts.length < 60 && Math.random() < 0.7) {
          const ang = Math.random() * Math.PI * 2;
          const rad = singularityRadius * 1.2 + Math.random() * 60;
          pParts.push({
            angle: ang,
            radius: rad,
            speed: 0.8 + Math.random() * 1.5,
            drift: -0.5 - Math.random() * 1.2,
            size: 1.5 + Math.random() * 2.5,
            hue: Math.random() < 0.5 ? 199 : 278, // cyan or magenta
            life: 1,
          });
        }
        pParts.forEach((p, i) => {
          p.angle += p.speed * dt * (p.radius / 150);
          p.radius += p.drift * dt * 30;
          p.life -= dt * 0.3;
          const px = portalX + Math.cos(p.angle) * p.radius;
          const py = portalY + Math.sin(p.angle) * p.radius;
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = `hsla(${p.hue}, 90%, 65%, ${0.8 * p.life})`;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.1, p.size * p.life), 0, Math.PI * 2);
          ctx.fill();
        });
        // Remove dead particles
        for (let i = pParts.length - 1; i >= 0; i--) {
          if (pParts[i].life <= 0 || pParts[i].radius < singularityRadius * 0.5) {
            pParts.splice(i, 1);
          }
        }
        ctx.globalAlpha = 1;

        // ===== HYPER-SPEED SLASH COMBO SEQUENCE =====
        // Choreographed 4.5-second loop: sprint → 3 rapid slashes destroying drones → leap into portal
        const loopDuration = 4.8;
        const loopT = st % loopDuration;

        // Phase timings
        const sprintEnd = 1.0;           // 0.0-1.0: sprinting toward first drone wave
        const slash1Start = 1.0, slash1End = 1.35;  // First slash
        const slash2Start = 1.5, slash2End = 1.85;  // Second slash
        const slash3Start = 2.0, slash3End = 2.35;  // Third slash
        const leapStart = 2.5, leapEnd = 4.2;       // Leap through portal
        const postLeap = 4.2;             // 4.2-4.8: pause before loop repeats

        // Fighter position along path
        let fighterX, fighterY, fighterTilt = 0, fighterScale = 1;
        const startX = W * 0.15;
        const midX1 = W * 0.35;   // First drone wave
        const midX2 = W * 0.5;    // Second drone wave
        const midX3 = W * 0.62;   // Third drone wave
        const portalEntryX = portalX - 20;

        // Drone positions (3 waves, each with 2 drones)
        const droneWaves = [
          { x: midX1, y: deckY - 110, count: 2, offset: 0 },
          { x: midX2, y: deckY - 160, count: 2, offset: 30 },
          { x: midX3, y: deckY - 80, count: 2, offset: -25 },
        ];

        // Determine fighter position and state
        if (loopT < sprintEnd) {
          // Sprinting to first wave
          const prog = loopT / sprintEnd;
          fighterX = startX + (midX1 - startX) * prog;
          fighterY = deckY - Math.abs(Math.sin(loopT * 20)) * 6;
        } else if (loopT < slash1End) {
          // First slash combo
          const prog = (loopT - slash1Start) / (slash1End - slash1Start);
          fighterX = midX1;
          fighterY = deckY;
          fighterTilt = Math.sin(prog * Math.PI) * 0.4;
        } else if (loopT < slash2Start) {
          // Dash to second wave
          const prog = (loopT - slash1End) / (slash2Start - slash1End);
          fighterX = midX1 + (midX2 - midX1) * prog;
          fighterY = deckY - Math.sin(prog * Math.PI) * 40;
        } else if (loopT < slash2End) {
          // Second slash combo (aerial)
          const prog = (loopT - slash2Start) / (slash2End - slash2Start);
          fighterX = midX2;
          fighterY = deckY - 40 + Math.sin(prog * Math.PI) * 20;
          fighterTilt = -0.3 + Math.sin(prog * Math.PI) * 0.5;
        } else if (loopT < slash3Start) {
          // Dash to third wave
          const prog = (loopT - slash2End) / (slash3Start - slash2End);
          fighterX = midX2 + (midX3 - midX2) * prog;
          fighterY = deckY - Math.sin(prog * Math.PI) * 30;
        } else if (loopT < slash3End) {
          // Third slash combo (ground)
          const prog = (loopT - slash3Start) / (slash3End - slash3Start);
          fighterX = midX3;
          fighterY = deckY;
          fighterTilt = Math.sin(prog * Math.PI) * -0.35;
        } else if (loopT < leapStart) {
          // Brief charge before leap
          const prog = (loopT - slash3End) / (leapStart - slash3End);
          fighterX = midX3 + (portalEntryX - midX3) * prog * 0.3;
          fighterY = deckY;
        } else if (loopT < leapEnd) {
          // Leaping into portal - parabolic arc
          const prog = (loopT - leapStart) / (leapEnd - leapStart);
          fighterX = midX3 + (portalEntryX - midX3) * prog;
          // Parabolic leap: up then down into portal
          const leapHeight = Math.sin(prog * Math.PI) * 180;
          const forwardLean = prog * 0.5;
          fighterY = deckY - leapHeight;
          fighterTilt = -0.6 - forwardLean;
          fighterScale = 1 - prog * 0.3; // Shrink as entering portal
        } else {
          // Post-leap - fighter gone, portal reacts
          fighterX = portalEntryX;
          fighterY = portalY;
          fighterScale = 0;
        }

        // ===== DRONE ANIMATION & DESTRUCTION =====
        // Track which drones are destroyed
        if (!window.__droneStates) window.__droneStates = droneWaves.map(w => ({
          alive: Array(w.count).fill(true) as boolean[],
          destroyTime: Array(w.count).fill(0) as number[],
          explodeParticles: [] as CutParticle[][],
        }));

        const droneStates = window.__droneStates;

        // Spawn explosion particles when slashes hit
        const spawnDroneExplosion = (dx: number, dy: number, color: string, count: number) => {
          for (let p = 0; p < count; p++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 80 + Math.random() * 200;
            slashParticles.push({
              x: dx,
              y: dy,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd - 50, // Slight upward bias
              life: 0.5 + Math.random() * 0.3,
              maxLife: 0.5 + Math.random() * 0.3,
              size: 3 + Math.random() * 5,
              color: p % 3 === 0 ? '#38bdf8' : p % 3 === 1 ? '#facc15' : '#fb7185',
            });
          }
          // Also add expanding ring shockwave
          slashParticles.push({
            x: dx, y: dy, vx: 0, vy: 0,
            life: 0.25, maxLife: 0.25, size: 0, color: color,
          });
        };

        // Check slash collisions and trigger explosions
        const slashColor = selectedFighter === 'KAIRO-404' ? '#38bdf8' : '#f43f5e';

        // Slash 1 hits wave 0
        if (loopT >= slash1Start && loopT <= slash1End && droneStates[0].alive.some(a => a)) {
          const slashProg = (loopT - slash1Start) / (slash1End - slash1Start);
          if (slashProg > 0.5) { // Hit at mid-slash
            droneStates[0].alive.forEach((alive, i) => {
              if (alive && droneStates[0].destroyTime[i] === 0) {
                droneStates[0].alive[i] = false;
                droneStates[0].destroyTime[i] = loopT;
                const dx = midX1 + (i - 0.5) * 50;
                const dy = droneWaves[0].y;
                spawnDroneExplosion(dx, dy, slashColor, 20);
              }
            });
          }
        }

        // Slash 2 hits wave 1
        if (loopT >= slash2Start && loopT <= slash2End && droneStates[1].alive.some(a => a)) {
          const slashProg = (loopT - slash2Start) / (slash2End - slash2Start);
          if (slashProg > 0.5) {
            droneStates[1].alive.forEach((alive, i) => {
              if (alive && droneStates[1].destroyTime[i] === 0) {
                droneStates[1].alive[i] = false;
                droneStates[1].destroyTime[i] = loopT;
                const dx = midX2 + (i - 0.5) * 60;
                const dy = droneWaves[1].y;
                spawnDroneExplosion(dx, dy, slashColor, 22);
              }
            });
          }
        }

        // Slash 3 hits wave 2
        if (loopT >= slash3Start && loopT <= slash3End && droneStates[2].alive.some(a => a)) {
          const slashProg = (loopT - slash3Start) / (slash3End - slash3Start);
          if (slashProg > 0.5) {
            droneStates[2].alive.forEach((alive, i) => {
              if (alive && droneStates[2].destroyTime[i] === 0) {
                droneStates[2].alive[i] = false;
                droneStates[2].destroyTime[i] = loopT;
                const dx = midX3 + (i - 0.5) * 50;
                const dy = droneWaves[2].y;
                spawnDroneExplosion(dx, dy, slashColor, 24);
              }
            });
          }
        }

        // Reset drones at loop end
        if (loopT > postLeap && loopT < loopDuration) {
          droneStates.forEach(ds => {
            ds.alive = ds.alive.map(() => true);
            ds.destroyTime = ds.destroyTime.map(() => 0);
          });
        }

        // Draw drones (alive ones flying, destroyed ones exploding)
        if (droneImg.complete && droneImg.naturalWidth > 0) {
          const sx = droneImg.naturalWidth * DRONE_CROP.sx;
          const sy = droneImg.naturalHeight * DRONE_CROP.sy;
          const sw = droneImg.naturalWidth * DRONE_CROP.sw;
          const sh = droneImg.naturalHeight * DRONE_CROP.sh;
          const { drawW, drawH } = computeSpriteDrawSize(sw, sh, 68);

          droneWaves.forEach((wave, wi) => {
            const ds = droneStates[wi];
            for (let d = 0; d < wave.count; d++) {
              const dx = wave.x + (d - 0.5) * (wi === 1 ? 60 : 50);
              const dy = wave.y + wave.offset + Math.sin(st * 3 + d * 2 + wi * 5) * 15;

              if (ds.alive[d]) {
                // Alive drone - flying toward fighter
                const droneTilt = Math.sin(st * 8 + d + wi) * 0.15;
                ctx.save();
                ctx.translate(dx, dy);
                ctx.rotate(droneTilt);
                ctx.scale(-1, 1);
                ctx.globalCompositeOperation = 'screen';
                ctx.globalAlpha = 1;
                ctx.drawImage(droneImg, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
                ctx.drawImage(droneImg, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
                ctx.restore();

                // Thrust glow
                ctx.fillStyle = 'rgba(254, 240, 138, 0.6)';
                ctx.beginPath();
                ctx.ellipse(dx + drawW * 0.6, dy, 12, 6, droneTilt, 0, Math.PI * 2);
                ctx.fill();
              } else if (ds.destroyTime[d] > 0 && loopT - ds.destroyTime[d] < 1.0) {
                // Destroyed - show expanding shockwave ring
                const destroyProg = (loopT - ds.destroyTime[d]) / 1.0;
                const ringRadius = 10 + destroyProg * 80;
                const ringAlpha = 1 - destroyProg;
                ctx.strokeStyle = `rgba(${slashColor === '#38bdf8' ? '56,189,248' : '244,63,94'}, ${ringAlpha * 0.8})`;
                ctx.lineWidth = 3 * (1 - destroyProg * 0.5);
                ctx.beginPath();
                ctx.arc(dx, dy, Math.max(0.1, ringRadius), 0, Math.PI * 2);
                ctx.stroke();

                // Debris fragments
                if (!ds.explodeParticles[d]) ds.explodeParticles[d] = [];
                let ep = ds.explodeParticles[d];
                if (ep.length === 0) {
                  for (let pd = 0; pd < 8; pd++) {
                    ep.push({
                      x: dx, y: dy,
                      vx: Math.cos(pd * 0.785) * (60 + Math.random() * 100),
                      vy: Math.sin(pd * 0.785) * (60 + Math.random() * 100) - 50,
                      life: 0.8, maxLife: 0.8, size: 3 + Math.random() * 3,
                      color: pd % 2 === 0 ? '#38bdf8' : '#facc15',
                    });
                  }
                }
                ep.forEach(p => {
                  p.x += p.vx * dt;
                  p.y += p.vy * dt + 200 * dt; // Gravity
                  p.life -= dt;
                  ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
                  ctx.fillStyle = p.color;
                  ctx.fillRect(p.x, p.y, p.size, p.size);
                });
                ep = ep.filter(p => p.life > 0);
                ctx.globalAlpha = 1;
              }
            }
          });
        }

        // ===== SPEED LINES DURING SLASHES & LEAP =====
        // Radial speed lines emanating from fighter during slashes
        const inSlash = (loopT >= slash1Start && loopT <= slash1End) ||
                       (loopT >= slash2Start && loopT <= slash2End) ||
                       (loopT >= slash3Start && loopT <= slash3End);
        const inLeap = loopT >= leapStart && loopT <= leapEnd;

        if (inSlash || inLeap) {
          const intensity = inLeap ? 1.5 : 1.0;
          const lineCount = Math.floor(24 * intensity);
          ctx.strokeStyle = `rgba(56,189,248,${0.25 * intensity})`;
          ctx.lineWidth = 1.5;
          for (let i = 0; i < lineCount; i++) {
            const angle = (i / lineCount) * Math.PI * 2 + st * 4;
            const len = 100 + Math.random() * 150 * intensity;
            ctx.beginPath();
            ctx.moveTo(fighterX + Math.cos(angle) * 40, fighterY + Math.sin(angle) * 40);
            ctx.lineTo(fighterX + Math.cos(angle) * (40 + len), fighterY + Math.sin(angle) * (40 + len));
            ctx.stroke();
          }
          // Forward motion blur lines
          ctx.strokeStyle = `rgba(250,204,21,${0.3 * intensity})`;
          for (let i = 0; i < 12; i++) {
            const ly = fighterY - 60 + i * 12;
            const lx = fighterX - (((st * 1200 + i * 180) % (W + 200)) - 100);
            ctx.beginPath();
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx - 120 * intensity, ly);
            ctx.stroke();
          }
        }

        // ===== SLASH ARC VISUALS =====
        // Slash 1
        if (loopT >= slash1Start && loopT <= slash1End) {
          const prog = (loopT - slash1Start) / (slash1End - slash1Start);
          const arcAlpha = Math.sin(prog * Math.PI);
          ctx.save();
          ctx.globalAlpha = arcAlpha;
          ctx.strokeStyle = slashColor;
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          const slashR = 85;
          ctx.arc(fighterX + 50, fighterY - 70, slashR, -1.8 * prog - 0.5, 1.8 * prog - 0.5);
          ctx.stroke();
          // Inner glow
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 3;
          ctx.globalAlpha = arcAlpha * 0.6;
          ctx.beginPath();
          ctx.arc(fighterX + 50, fighterY - 70, slashR, -1.8 * prog - 0.5, 1.8 * prog - 0.5);
          ctx.stroke();
          ctx.restore();
        }
        // Slash 2 (aerial, dual arc)
        if (loopT >= slash2Start && loopT <= slash2End) {
          const prog = (loopT - slash2Start) / (slash2End - slash2Start);
          const arcAlpha = Math.sin(prog * Math.PI);
          ctx.save();
          ctx.globalAlpha = arcAlpha;
          ctx.strokeStyle = slashColor;
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          // Upper arc
          ctx.beginPath();
          ctx.arc(fighterX + 40, fighterY - 100, 75, -2.0 * prog - 0.3, 1.5 * prog - 0.3);
          ctx.stroke();
          // Lower arc
          ctx.beginPath();
          ctx.arc(fighterX + 40, fighterY - 50, 65, -1.5 * prog - 0.5, 2.0 * prog - 0.5);
          ctx.stroke();
          ctx.restore();
        }
        // Slash 3 (ground, wide sweep)
        if (loopT >= slash3Start && loopT <= slash3End) {
          const prog = (loopT - slash3Start) / (slash3End - slash3Start);
          const arcAlpha = Math.sin(prog * Math.PI);
          ctx.save();
          ctx.globalAlpha = arcAlpha;
          ctx.strokeStyle = slashColor;
          ctx.lineWidth = 12;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(fighterX + 55, fighterY - 60, 95, -2.2 * prog - 0.4, 2.2 * prog - 0.4);
          ctx.stroke();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 4;
          ctx.globalAlpha = arcAlpha * 0.5;
          ctx.beginPath();
          ctx.arc(fighterX + 55, fighterY - 60, 95, -2.2 * prog - 0.4, 2.2 * prog - 0.4);
          ctx.stroke();
          ctx.restore();
        }

        // ===== AFTERIMAGE GHOSTS DURING HIGH-SPEED MOVEMENT =====
        const highSpeed = inSlash || inLeap || (loopT > sprintEnd && loopT < slash1Start) || (loopT > slash1End && loopT < slash2Start) || (loopT > slash2End && loopT < slash3Start);
        if (highSpeed && fighterScale > 0) {
          for (let g = 1; g <= 6; g++) {
            const ghostAlpha = 0.35 - g * 0.05;
            const ghostOffset = g * (inLeap ? 28 : 22);
            drawSpriteUpright(
              activeImg(),
              fighterX - ghostOffset,
              fighterY + g * 3,
              Math.min(190, H * 0.26) * fighterScale,
              ghostAlpha * fighterScale,
              true,
              fighterTilt * 0.5
            );
          }
        }

        // ===== MAIN FIGHTER SPRITE =====
        if (fighterScale > 0.05) {
          drawSpriteUpright(activeImg(), fighterX, fighterY, Math.min(195, H * 0.27) * fighterScale, fighterScale, true, fighterTilt);
        }

        // ===== PORTAL ENTRY FLASH =====
        if (loopT >= leapEnd - 0.3 && loopT < leapEnd) {
          const flashProg = (loopT - (leapEnd - 0.3)) / 0.3;
          const flashAlpha = Math.sin(flashProg * Math.PI);
          ctx.fillStyle = `rgba(56, 189, 248, ${flashAlpha * 0.4})`;
          ctx.fillRect(0, 0, W, H);
          // Portal expands briefly
          ctx.save();
          ctx.translate(portalX, portalY);
          const expandRadius = singularityRadius * (1 + flashProg * 0.5);
          const expGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, expandRadius);
          expGrad.addColorStop(0, `rgba(56,189,248,${flashAlpha * 0.3})`);
          expGrad.addColorStop(1, 'rgba(56,189,248,0)');
          ctx.fillStyle = expGrad;
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(0.1, expandRadius), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // ===== SLASH PARTICLES (from explosions) =====
        slashParticles.forEach((p) => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 150 * dt; // Gravity
          p.life -= dt;
          if (p.size === 0 && p.maxLife === 0.25) {
            // Shockwave ring
            const ringProg = 1 - p.life / p.maxLife;
            ctx.globalAlpha = Math.max(0, 1 - ringProg) * 0.8;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2 * (1 - ringProg);
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.1, ringProg * 120), 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x, p.y, p.size, p.size);
          }
        });
        // Cap slash particle array so the gauntlet loop never accumulates unbounded
        if (slashParticles.length > 180) slashParticles.splice(0, slashParticles.length - 180);
        slashParticles = slashParticles.filter((p) => p.life > 0);
        ctx.globalAlpha = 1;
      }

      // ================== SCENE 4: EXECUTE UNDO ==================
      else {
        const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.45, Math.max(W, H) * 0.72);
        bg.addColorStop(0, '#1e293b');
        bg.addColorStop(0.45, '#0b142c');
        bg.addColorStop(1, '#04030c');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        const cx = W * 0.5;
        const cy = H * 0.44;
        const pulse = 1 + Math.sin(ts * 0.004) * 0.06;

        // Golden-Cyan Rays
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ts * 0.00025);
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(250,204,21,0.06)' : 'rgba(56,189,248,0.06)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-28, -Math.max(W, H));
          ctx.lineTo(28, -Math.max(W, H));
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Massive pulsing golden-cyan orbital core
        const aura = ctx.createRadialGradient(cx, cy, 24, cx, cy, 240 * pulse);
        aura.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
        aura.addColorStop(0.32, 'rgba(254, 240, 138, 0.58)');
        aura.addColorStop(0.65, 'rgba(56, 189, 248, 0.34)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(0.1, 240 * pulse), 0, Math.PI * 2);
        ctx.fill();

        // Rotating orbital rings around core
        for (let r = 0; r < 3; r++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ts * 0.0012 * (r % 2 === 0 ? 1 : -1));
          ctx.strokeStyle = r === 0 ? '#fef08a' : r === 1 ? '#38bdf8' : '#c084fc';
          ctx.lineWidth = 3 - r * 0.5;
          ctx.setLineDash(r === 1 ? [20, 14] : []);
          ctx.beginPath();
          ctx.ellipse(0, 0, (140 + r * 28) * pulse, (128 - r * 14) * pulse, 0.3 * r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Ghostly static UNIT-00 trapped inside the core (clear, unoccluded silhouette)
        const flickerAlpha = 0.42 + Math.random() * 0.24;
        drawSpriteUpright(
          partnerImg(),
          cx + (Math.random() - 0.5) * 4,
          cy + 88,
          196,
          flickerAlpha,
          !hasCustomDeleted,
          0,
          hasCustomDeleted ? DELETED_PLAYER_CROP : undefined
        );

        // Bold [ ⟲ UNDO ] glyph badge anchored cleanly below UNIT-00
        const badgeY = cy + 126;
        ctx.fillStyle = 'rgba(9, 13, 28, 0.92)';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(cx - 72, badgeY - 19, 144, 38, 19);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⟲  UNDO', cx, badgeY + 6);

        // Floating hopeful whisper from inside the portal core
        ctx.save();
        ctx.globalAlpha = 0.75 + Math.sin(ts * 0.006) * 0.22;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(cx - 94, cy - 134, 188, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillText('"...I can hear you!"', cx, cy - 117);
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [selectedFighter]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartX.current = e.clientX;
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (dx < -48) handleNext();
    else if (dx > 48) handlePrev();
  };

  return (
    <div
      id="story-scroll"
      data-testid="story-scroll"
      data-slide={sceneIdx + 1}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      className="fixed inset-0 z-40 overflow-hidden bg-[#05030d] select-none"
    >
      {/* Full-Bleed Animated HTML5 Canvas Stage */}
      <canvas
        ref={canvasRef}
        id="cutscene-canvas"
        className="block h-full w-full"
      />

      {/* Smooth Cinema Reel Transition Flash */}
      <div
        className="pointer-events-none fixed inset-0 z-20 transition-opacity duration-500 ease-out"
        style={{
          opacity: flashAlpha,
          background: `radial-gradient(circle at 50% 50%, ${slide.accent} 0%, rgba(5,3,13,0.4) 65%, transparent 100%)`,
        }}
      />

      {/* Minimal Floating Top Bar (no opaque PPT header!) */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/55 via-black/20 to-transparent px-6 pt-5 pb-10 sm:px-10">
        <div className="flex items-center gap-2.5 font-mono-hud text-[11px] font-bold tracking-[0.26em] text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
          <span
            className="inline-block h-2 w-2 rounded-full animate-pulse"
            style={{ backgroundColor: slide.accent, boxShadow: `0 0 10px ${slide.accent}` }}
          />
          {slide.tag}
        </div>
        <button
          id="btn-skip-story"
          type="button"
          onClick={handleSkip}
          className="pointer-events-auto cursor-pointer bg-transparent px-3 py-1 font-mono-hud text-xs font-bold tracking-[0.22em] text-white/80 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] transition-all hover:scale-105 hover:text-amber-300"
        >
          SKIP →
        </button>
      </div>

      {/* Kinetic Title + Seamless Gradient Caption over Live Canvas (no boxed slide chrome!) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col justify-end bg-gradient-to-t from-black/82 via-black/38 to-transparent px-6 pt-20 pb-7 sm:px-12 sm:pb-9">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl text-left">
            <h2
              className="font-pixel text-lg tracking-wider drop-shadow-[0_4px_20px_rgba(0,0,0,0.95)] sm:text-2xl"
              style={{ color: slide.accent }}
            >
              {slide.title}
            </h2>
            <p className="mt-2.5 min-h-[2.6em] font-mono-hud text-sm leading-relaxed text-slate-100 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] sm:text-base">
              {slide.body.slice(0, typedLen)}
              {typedLen < slide.body.length && (
                <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-cyan-300 align-middle" />
              )}
            </p>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center justify-between gap-5 sm:justify-end">
            <div className="flex items-center gap-2">
              {STORY_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Scene ${idx + 1}`}
                  onClick={() => {
                    setSceneIdx(idx);
                    playCueForScene(idx);
                  }}
                  className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                    idx === sceneIdx
                      ? 'w-8 shadow-[0_0_10px_currentColor]'
                      : 'w-2 bg-white/35 hover:bg-white/65'
                  }`}
                  style={idx === sceneIdx ? { backgroundColor: slide.accent, color: slide.accent } : undefined}
                />
              ))}
            </div>

            <button
              id="btn-story-next"
              type="button"
              onClick={handleNext}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2.5 font-mono-hud text-xs font-bold tracking-[0.18em] whitespace-nowrap transition-transform hover:scale-105 ${
                isLast
                  ? 'undo-pulse-btn bg-amber-300 text-slate-950 shadow-[0_0_24px_rgba(250,204,21,0.7)]'
                  : 'bg-white/12 text-white backdrop-blur-sm hover:bg-white/24'
              }`}
            >
              {isLast ? 'PLAY NOW' : 'NEXT'}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
