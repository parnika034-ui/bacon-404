import {
  ASSETS,
  BOSS_DRAW_HEIGHT,
  BOSS_MAX_X,
  BOSS_MIN_X,
  BOSS_STANDOFF_BOSS_X,
  BOSS_TRIGGER_X,
  CAMERA_ZOOM,
  CEIL_HEIGHT,
  DELETED_PLAYER_CROP,
  DRONE_CROP,
  DRONE_DRAW_HEIGHT,
  FLOOR_HEIGHT,
  GRAV_CYCLE_PERIOD,
  LEVEL_THEMES,
  MOB_DRAW_HEIGHT,
  RESTORED_SKY_STOPS,
  SLOW_COOLDOWN_MAX,
  SLOW_MAX_TIME,
  UNDO_FLASH_DURATION,
  WORLD_END_X,
} from './constants';
import { gameAudio } from './audio';
import { buildLevelData } from './levels';
import { getFallbackPartnerFighter, getReunionDialogue, lerpHexColor } from './narrative';
import {
  applyPlayerDamage,
  computeBossStandoff,
  computeMobVisualPose,
  computeSpriteDrawSize,
  getEnemySliceRect,
  getGravityTimerLabel,
  getLevelMeta,
  getNextLevel,
  isMobOnCeiling,
  isPlayerDead,
  shouldTickGravityTimer,
  stepBossHorizontal,
} from './rules';
import type {
  ArenaHudState,
  BgMonolith,
  BossEntity,
  Checkpoint,
  ChronoLaser,
  DataShard,
  EnemyMob,
  EnemyShot,
  FighterId,
  FinalePhase,
  FinaleSnapshot,
  FloatText,
  GameScreenState,
  Hazard,
  HoloBridge,
  LevelNumber,
  MovingPlatform,
  Particle,
  Platform,
  PlayerState,
  Projectile,
  ShopStation,
} from './types';

const CUR = String.fromCharCode(36);

// Portal particle system for cosmic singularity gates
interface PortalParticle {
  angle: number;
  radius: number;
  speed: number;
  drift: number;
  size: number;
  hue: number;
  life: number;
}

declare global {
  interface Window {
    __portalParticles: PortalParticle[];
    __reunionPortalParticles: PortalParticle[];
  }
}

const getPortalParticles = (): PortalParticle[] => {
  if (!window.__portalParticles) window.__portalParticles = [];
  return window.__portalParticles as PortalParticle[];
};

const getReunionPortalParticles = (): PortalParticle[] => {
  if (!window.__reunionPortalParticles) window.__reunionPortalParticles = [];
  return window.__reunionPortalParticles as PortalParticle[];
};

export interface EngineCallbacks {
  onStateChange: (state: GameScreenState) => void;
  onExitToMenu: () => void;
  onFinaleChange?: (snapshot: FinaleSnapshot) => void;
  onHudChange?: (hud: ArenaHudState) => void;
}

export class BaconGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private rafId: number | null = null;
  private lastTime = 0;

  private W = window.innerWidth;
  private H = window.innerHeight;

  private kairoImg = new Image();
  private vexImg = new Image();
  private droneImg = new Image();
  private enemiesSheet = new Image();
  private deletedPlayerImg = new Image();
  private hasCustomDeletedSprite = false;

  public inGame = false;
  public isPaused = false;
  public shopOpen = false;
  public controlsPopupOpen = false;
  private controlsShownOnce = false;
  public levelCleared = false;
  public selectedFighter: FighterId = 'KAIRO-404';
  public currentLevel: LevelNumber = 1;
  private finalePhase: FinalePhase = 'none';
  private undoFlashTimer = 0;
  private undoFlashStartMs = 0;
  private portalStartMs = 0;
  private portalProgress = 0;
  private dialogueIndex = 0;
  private skyRestoreProgress = 0;
  private confettiSpawnTimer = 0;
  private lastFinaleEmit = 0;
  private lastHudKey = '';

  // Independent virtual multi-touch input state
  private virtualLeft = false;
  private virtualRight = false;
  private virtualAttackHeld = false;

  private timeLeft = 3600;
  private cash = 0;
  private difficulty = 1.0;

  private shutterTimer = 0;
  private bannerTimer = 0;
  private camX = 0;
  private camY = 0;
  private finaleZoom = CAMERA_ZOOM;
  private kairoStrip: HTMLCanvasElement | null = null;
  private vexStrip: HTMLCanvasElement | null = null;
  private deletedStrip: HTMLCanvasElement | null = null;
  private continuePillRect: { x: number; y: number; w: number; h: number } | null = null;
  private shake = 0;
  private hitstopTimer = 0;
  private deathFlash = 0;

  private gravCycleTimer = 0;
  private lastWarningBeep = -1;
  private slowTimer = SLOW_MAX_TIME;
  private slowCooldown = 0;
  private slowActive = false;

  private keys: Record<string, boolean> = {};

  private player: PlayerState = {
    x: 140,
    y: 300,
    w: 38,
    h: 74,
    vx: 0,
    vy: 0,
    facing: 1,
    gravityDir: 1,
    grounded: false,
    coyote: 0,
    jumpBuffer: 0,
    stridePhase: 0,
    dashTimer: 0,
    dashCooldown: 0,
    atkTimer: 0,
    invulnTimer: 0,
    weaponSlot: 1,
    railgunUnlocked: false,
    hp: 100,
    maxHp: 100,
    mem: 100,
    checkpointX: 140,
    checkpointY: 300,
    checkpointGrav: 1,
    ghosts: [],
  };

  private platforms: Platform[] = [];
  private movingPlats: MovingPlatform[] = [];
  private holoBridges: HoloBridge[] = [];
  private hazards: Hazard[] = [];
  private gravNodes: { x: number; y: number; dir: 1 | -1; cd: number }[] = [];
  private checkpoints: Checkpoint[] = [];
  private shopStations: ShopStation[] = [];
  private dataShards: DataShard[] = [];
  private drones: EnemyMob[] = [];
  private chronoLasers: ChronoLaser[] = [];
  private bgMonoliths: BgMonolith[] = [];
  private boss: BossEntity | null = null;

  private projectiles: Projectile[] = [];
  private enemyShots: EnemyShot[] = [];
  private particles: Particle[] = [];
  private floatTexts: FloatText[] = [];

  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handleResizeBound: () => void;
  private handleBlurBound: () => void;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.kairoImg.src = ASSETS.kairoSprite;
    this.vexImg.src = ASSETS.vexSprite;
    this.droneImg.src = ASSETS.droneSprite;
    this.enemiesSheet.src = ASSETS.enemiesSheet;
    this.probeDeletedPlayerSprite(0);

    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handleResizeBound = this.onResize.bind(this);
    this.handleBlurBound = this.clearKeys.bind(this);

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('blur', this.handleBlurBound);
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);

    this.onResize();
    this.lastTime = performance.now();
    this.loop(this.lastTime);

    // Lightweight test inspection hook (no visible debug UI)
    (window as unknown as Record<string, unknown>).__BACON_GAME__ = {
      getState: () => ({
        inGame: this.inGame,
        isPaused: this.isPaused,
        shopOpen: this.shopOpen,
        levelCleared: this.levelCleared,
        currentLevel: this.currentLevel,
        selectedFighter: this.selectedFighter,
        hp: this.player.hp,
        cash: this.cash,
        weaponSlot: this.player.weaponSlot,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
        gravityDir: this.player.gravityDir,
        gravTimerLabel: getGravityTimerLabel(
          this.currentLevel,
          Boolean(this.boss?.active),
          this.gravCycleTimer,
          GRAV_CYCLE_PERIOD
        ),
        bossActive: Boolean(this.boss?.active),
        bossName: this.boss?.name ?? null,
        bossX: this.boss ? Math.round(this.boss.x) : null,
        bossY: this.boss ? Math.round(this.boss.y) : null,
        bossBannerTimer: this.boss ? Number(this.boss.bannerTimer.toFixed(2)) : 0,
        enemyShotsCount: this.enemyShots.length,
        camX: Math.round(this.camX),
        finalePhase: this.finalePhase,
        portalProgress: Number(this.portalProgress.toFixed(2)),
        dialogueIndex: this.dialogueIndex,
        skyRestoreProgress: Number(this.skyRestoreProgress.toFixed(2)),
        controlsPopupOpen: this.controlsPopupOpen,
        nearForge: this.isNearForge(),
        slowActive: this.slowActive,
      }),
      setControlsPopup: (open: boolean) => {
        this.setControlsPopupOpen(open);
      },
      loadLevel: (lvl: LevelNumber) => {
        if (!this.inGame) return;
        this.loadLevel(lvl);
      },
      triggerBossArena: () => {
        if (!this.inGame || !this.boss) return;
        this.player.x = BOSS_TRIGGER_X + 20;
        this.activateBossStandoff();
      },
      defeatBoss: () => {
        if (!this.inGame || !this.boss) return;
        this.boss.active = true;
        this.boss.bannerTimer = 0;
        this.boss.hp = 0;
      },
      executeUndo: () => {
        this.executeUndo();
      },
      advanceDialogue: () => {
        this.advanceReunionDialogue();
      },
      openReunionSummary: () => {
        this.openReunionSummary();
      },
      damagePlayer: (amt: number) => {
        if (!this.inGame) return;
        this.hurtPlayer(amt, false);
      },
      openShop: () => {
        if (!this.inGame) return;
        this.shopOpen = true;
      },
      grantShards: (amt: number) => {
        this.cash += amt;
      },
    };
  }

  private probeDeletedPlayerSprite(idx: number): void {
    if (idx >= ASSETS.deletedPlayerCandidates.length) return;
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth > 0) {
        this.deletedPlayerImg = probe;
        this.deletedStrip = this.buildBlackStrippedCanvas(probe);
        this.hasCustomDeletedSprite = true;
      } else {
        this.probeDeletedPlayerSprite(idx + 1);
      }
    };
    probe.onerror = () => this.probeDeletedPlayerSprite(idx + 1);
    probe.src = ASSETS.deletedPlayerCandidates[idx];
  }

  /**
   * Pre-render a sprite onto a black background, then use that black as chroma-key
   * (alpha=0) to produce a transparent canvas. Drawing this canvas with plain
   * 'source-over' keeps 100% of the sprite's true colors — zero white washout —
   * unlike the in-game double-pass 'screen' blend which lifts everything toward white.
   */
  private buildBlackStrippedCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    try {
      if (!img.complete || img.naturalWidth === 0) return null;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const cctx = c.getContext('2d');
      if (!cctx) return null;
      cctx.fillStyle = '#000000';
      cctx.fillRect(0, 0, c.width, c.height);
      cctx.drawImage(img, 0, 0);
      const data = cctx.getImageData(0, 0, c.width, c.height);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        // Near-black background pixels become fully transparent
        if (px[i] < 14 && px[i + 1] < 14 && px[i + 2] < 14) {
          px[i + 3] = 0;
        }
      }
      cctx.putImageData(data, 0, 0);
      return c;
    } catch {
      return null;
    }
  }

  /** Lazily build stripped canvases once the fighter sprites finish loading. */
  private ensureStrippedSprites(): void {
    const kairo = this.kairoImg;
    if (kairo.complete && kairo.naturalWidth > 0 && !this.kairoStrip) {
      this.kairoStrip = this.buildBlackStrippedCanvas(kairo);
    }
    const vex = this.vexImg;
    if (vex.complete && vex.naturalWidth > 0 && !this.vexStrip) {
      this.vexStrip = this.buildBlackStrippedCanvas(vex);
    }
  }

  private emitFinale(): void {
    this.callbacks.onFinaleChange?.({
      phase: this.finalePhase,
      cash: this.cash,
      fighter: this.selectedFighter,
      difficulty: this.difficulty,
      flashProgress: Math.min(1, this.undoFlashTimer / UNDO_FLASH_DURATION),
      portalProgress: Math.min(1, Math.max(0, this.portalProgress)),
      dialogueIndex: this.dialogueIndex,
    });
  }

  public executeUndo(): void {
    if (this.finalePhase !== 'prompt') return;
    this.finalePhase = 'flash';
    this.undoFlashTimer = 0;
    this.undoFlashStartMs = performance.now();
    this.portalStartMs = 0;
    this.portalProgress = 0;
    this.dialogueIndex = 0;
    this.skyRestoreProgress = 0;
    this.lastFinaleEmit = 0;
    this.enemyShots = [];
    this.projectiles = [];
    this.player.gravityDir = 1;
    this.player.facing = 1;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.x = 4630;
    this.player.y = this.getArenaFloorY() - this.player.h;
    this.shake = 16;
    gameAudio.playUndoChord();
    this.emitFinale();
  }

  public advanceReunionDialogue(): void {
    if (this.finalePhase !== 'dialogue') return;
    const total = getReunionDialogue(this.selectedFighter).length;
    if (this.dialogueIndex < total - 1) {
      this.dialogueIndex += 1;
      gameAudio.playTone(this.dialogueIndex === total - 1 ? 880 : 560, 0.08, 'triangle', 0.11);
      this.emitFinale();
    } else {
      this.openReunionSummary();
    }
  }

  public openReunionSummary(): void {
    if (this.finalePhase !== 'dialogue' && this.finalePhase !== 'portal') return;
    this.finalePhase = 'reunion';
    gameAudio.playBootChime();
    this.emitFinale();
  }

  public startNewGamePlus(): void {
    this.finalePhase = 'none';
    this.undoFlashTimer = 0;
    this.portalProgress = 0;
    this.dialogueIndex = 0;
    this.skyRestoreProgress = 0;
    this.emitFinale();
    this.inGame = true;
    this.isPaused = false;
    this.shopOpen = false;
    this.loadLevel(1);
    document.body.dataset.state = 'playing';
    this.callbacks.onStateChange('playing');
    gameAudio.playTone(520, 0.2, 'triangle', 0.14);
  }

  private isNearForge(): boolean {
    return this.shopStations.some(
      (s) =>
        Math.abs(this.player.x + this.player.w / 2 - s.x) < 110 &&
        Math.abs(this.player.y + this.player.h / 2 - s.y) < 115
    );
  }

  private emitHudIfChanged(): void {
    const nearForge = this.isNearForge();
    const key = `${nearForge ? 1 : 0}|${this.slowActive ? 1 : 0}|${this.controlsPopupOpen ? 1 : 0}|${this.shopOpen ? 1 : 0}|${this.isPaused ? 1 : 0}`;
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.callbacks.onHudChange?.({
      nearForge,
      slowActive: this.slowActive,
      controlsPopupOpen: this.controlsPopupOpen,
      shopOpen: this.shopOpen,
      isPaused: this.isPaused,
    });
  }

  public setControlsPopupOpen(open: boolean): void {
    this.controlsPopupOpen = open;
    if (open) {
      this.virtualLeft = false;
      this.virtualRight = false;
      this.virtualAttackHeld = false;
      this.slowActive = false;
    }
    this.emitHudIfChanged();
    gameAudio.playTone(open ? 520 : 660, 0.08);
  }

  public setVirtualMoveLeft(pressed: boolean): void {
    this.virtualLeft = pressed;
  }

  public setVirtualMoveRight(pressed: boolean): void {
    this.virtualRight = pressed;
  }

  public setVirtualJump(pressed: boolean): void {
    if (!this.inGame || this.isPaused || this.shopOpen || this.controlsPopupOpen) return;
    if (pressed) {
      this.player.jumpBuffer = 0.16;
    } else if (
      (this.player.gravityDir === 1 && this.player.vy < -220) ||
      (this.player.gravityDir === -1 && this.player.vy > 220)
    ) {
      this.player.vy *= 0.58;
    }
  }

  public setVirtualAttack(pressed: boolean): void {
    this.virtualAttackHeld = pressed;
    if (pressed && this.inGame && !this.isPaused && !this.shopOpen && !this.controlsPopupOpen) {
      this.triggerAttack();
    }
  }

  public triggerDashAction(): void {
    if (!this.inGame || this.isPaused || this.shopOpen || this.controlsPopupOpen) return;
    this.triggerDash();
  }

  public toggleSlowMo(): void {
    if (!this.inGame || this.isPaused || this.shopOpen || this.controlsPopupOpen) return;
    if (this.slowActive) {
      this.slowActive = false;
      gameAudio.playTone(340, 0.08, 'sine', 0.1);
    } else if (this.slowCooldown <= 0 && this.slowTimer > 0.1) {
      this.slowActive = true;
      gameAudio.playTone(260, 0.14, 'sine', 0.12);
    }
    this.emitHudIfChanged();
  }

  public toggleForge(): void {
    if (!this.inGame || this.isPaused || this.controlsPopupOpen) return;
    if (this.shopOpen || this.isNearForge()) {
      this.shopOpen = !this.shopOpen;
      gameAudio.playTone(this.shopOpen ? 640 : 380, 0.08);
      this.emitHudIfChanged();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('blur', this.handleBlurBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
  }

  public setFighter(fighter: FighterId): void {
    this.selectedFighter = fighter;
  }

  public startGame(fighter: FighterId): void {
    this.selectedFighter = fighter;
    this.timeLeft = 3600;
    this.cash = 0;
    this.difficulty = 1.0;
    this.player.weaponSlot = 1;
    this.player.railgunUnlocked = false;
    this.inGame = true;
    this.isPaused = false;
    this.shopOpen = false;
    this.controlsPopupOpen = false;
    this.controlsShownOnce = false;
    this.clearKeys();
    this.onResize();
    this.loadLevel(1);
    this.callbacks.onStateChange('playing');
    document.body.dataset.state = 'playing';
    this.emitHudIfChanged();
    gameAudio.playTone(330, 0.25, 'sawtooth', 0.12);
  }

  public exitToMenu(): void {
    this.inGame = false;
    this.isPaused = false;
    this.shopOpen = false;
    this.controlsPopupOpen = false;
    this.finalePhase = 'none';
    this.undoFlashTimer = 0;
    this.portalProgress = 0;
    this.dialogueIndex = 0;
    this.skyRestoreProgress = 0;
    this.emitFinale();
    this.emitHudIfChanged();
    this.clearKeys();
    document.body.dataset.state = 'title';
    this.callbacks.onStateChange('title');
    this.callbacks.onExitToMenu();
    gameAudio.playTone(300, 0.08);
  }

  public loadLevel(level: LevelNumber): void {
    this.onResize();
    this.currentLevel = level;
    const floorY = this.H - FLOOR_HEIGHT;

    const built = buildLevelData(level, this.W, this.H, this.difficulty);
    this.platforms = built.platforms;
    this.movingPlats = built.movingPlats;
    this.holoBridges = built.holoBridges;
    this.hazards = built.hazards;
    this.gravNodes = built.gravNodes;
    this.checkpoints = built.checkpoints;
    this.shopStations = built.shopStations;
    this.dataShards = built.dataShards;
    this.drones = built.drones;
    this.chronoLasers = built.chronoLasers;
    this.bgMonoliths = built.bgMonoliths;
    this.boss = built.boss;

    this.shutterTimer = 0;
    this.bannerTimer = 0;
    this.gravCycleTimer = 0;
    this.lastWarningBeep = -1;
    this.slowTimer = SLOW_MAX_TIME;
    this.slowCooldown = 0;
    this.slowActive = false;
    this.camX = 0;
    this.camY = (this.H * 0.5) * (1 - 1 / CAMERA_ZOOM);
    this.shake = 0;
    this.hitstopTimer = 0;
    this.deathFlash = 0;
    this.levelCleared = false;
    this.finalePhase = 'none';
    this.undoFlashTimer = 0;
    this.skyRestoreProgress = 0;
    this.confettiSpawnTimer = 0;
    this.emitFinale();
    this.shopOpen = false;
    this.isPaused = false;

    this.player.x = 140;
    this.player.y = floorY - this.player.h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.player.gravityDir = 1;
    this.player.grounded = false;
    this.player.coyote = 0;
    this.player.jumpBuffer = 0;
    this.player.dashTimer = 0;
    this.player.dashCooldown = 0;
    this.player.atkTimer = 0;
    this.player.invulnTimer = 0;
    this.player.hp = 100;
    this.player.mem = 100;
    this.player.checkpointX = 140;
    this.player.checkpointY = floorY - this.player.h;
    this.player.checkpointGrav = 1;
    this.player.ghosts = [];

    this.projectiles = [];
    this.enemyShots = [];
    this.particles = [];
    this.floatTexts = [];
    document.body.dataset.state = 'playing';
  }

  private clearKeys(): void {
    this.keys = {};
    this.virtualLeft = false;
    this.virtualRight = false;
    this.virtualAttackHeld = false;
    this.slowActive = false;
  }

  private getArenaFloorY(): number {
    const arenaFloor = this.platforms.find(
      (pl) => pl.side === 'floor' && BOSS_STANDOFF_BOSS_X >= pl.x && BOSS_STANDOFF_BOSS_X <= pl.x + pl.w
    );
    return arenaFloor ? arenaFloor.y : this.H - FLOOR_HEIGHT;
  }

  private onResize(): void {
    const oldH = this.H;
    const newW = window.innerWidth;
    const newH = window.innerHeight;
    const deltaH = newH - oldH;
    this.W = newW;
    this.H = newH;
    this.canvas.width = newW;
    this.canvas.height = newH;

    // Keep all world floors, platforms, mobs, checkpoints & bosses strictly aligned when viewport height changes
    if (this.inGame && Math.abs(deltaH) > 0.5) {
      this.platforms.forEach((pl) => {
        if (pl.side !== 'ceil') pl.y += deltaH;
      });
      this.movingPlats.forEach((mp) => {
        mp.y += deltaH;
      });
      this.holoBridges.forEach((hb) => {
        if (hb.y > CEIL_HEIGHT + 40) hb.y += deltaH;
      });
      this.hazards.forEach((hz) => {
        if (hz.y > CEIL_HEIGHT + 40) hz.y += deltaH;
      });
      this.shopStations.forEach((s) => {
        s.y += deltaH;
      });
      this.checkpoints.forEach((cp) => {
        cp.y += deltaH;
      });
      this.dataShards.forEach((d) => {
        if (d.y > CEIL_HEIGHT + 60) d.y += deltaH;
      });
      this.drones.forEach((d) => {
        if (!d.onCeil) {
          d.y += deltaH;
          d.baseY += deltaH;
        }
      });
      this.chronoLasers.forEach((cl) => {
        cl.y += deltaH;
      });
      if (this.player.gravityDir === 1 || this.player.y > CEIL_HEIGHT + 40) {
        this.player.y += deltaH;
      }
      this.player.checkpointY += deltaH;
      if (this.boss) {
        const arenaFloorY = this.getArenaFloorY();
        this.boss.y = arenaFloorY - this.boss.h;
        this.boss.laserY = arenaFloorY - 26;
      }
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.inGame) return;
    this.keys[e.code] = true;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (this.controlsPopupOpen) {
      if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.setControlsPopupOpen(false);
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.shopOpen) {
        this.shopOpen = false;
        this.emitHudIfChanged();
      } else {
        this.isPaused = !this.isPaused;
        document.body.dataset.state = this.isPaused ? 'paused' : 'playing';
        this.callbacks.onStateChange(this.isPaused ? 'paused' : 'playing');
        this.emitHudIfChanged();
        gameAudio.playTone(this.isPaused ? 360 : 580, 0.08);
      }
      return;
    }

    if (this.isPaused) return;

    if (e.code === 'KeyE') {
      if (this.isNearForge()) {
        this.shopOpen = !this.shopOpen;
        this.emitHudIfChanged();
        gameAudio.playTone(this.shopOpen ? 640 : 380, 0.08);
      } else if (this.shopOpen) {
        this.shopOpen = false;
        this.emitHudIfChanged();
      }
    }

    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (!this.shopOpen) this.player.jumpBuffer = 0.14;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!this.shopOpen) this.triggerDash();
    }
    if (e.code === 'KeyJ') {
      if (!this.shopOpen) this.triggerAttack();
    }
    if (e.code === 'KeyQ' && !this.shopOpen && this.slowCooldown <= 0 && this.slowTimer > 0.1) {
      this.slowActive = true;
      gameAudio.playTone(260, 0.14, 'sine', 0.12);
    }

    if (e.code === 'Digit1') {
      this.selectWeapon(1);
    } else if (e.code === 'Digit2') {
      this.selectWeapon(2);
    }

    if (e.code === 'KeyR' && this.levelCleared) {
      this.loadLevel(this.currentLevel);
    }
    if (e.code === 'KeyN' && this.levelCleared) {
      this.loadLevel(getNextLevel(this.currentLevel));
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
    if (e.code === 'KeyQ') {
      this.slowActive = false;
    }
    if (this.inGame && !this.isPaused && (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp')) {
      if (
        (this.player.gravityDir === 1 && this.player.vy < -220) ||
        (this.player.gravityDir === -1 && this.player.vy > 220)
      ) {
        this.player.vy *= 0.58;
      }
    }
  }

  private selectWeapon(slot: 1 | 2): void {
    if (slot === 1) {
      this.player.weaponSlot = 1;
      gameAudio.playTone(520, 0.06);
      return;
    }
    if (this.player.railgunUnlocked) {
      this.player.weaponSlot = 2;
      gameAudio.playTone(680, 0.08);
    } else if (this.cash >= 50) {
      this.cash -= 50;
      this.player.railgunUnlocked = true;
      this.player.weaponSlot = 2;
      gameAudio.playTone(840, 0.15);
      this.addFloatText('ORBIT RAILGUN UNLOCKED!', this.player.x, this.player.y - 24, '#facc15');
      this.spawnBurst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#facc15', 18);
    } else {
      gameAudio.playTone(200, 0.12, 'sawtooth');
      this.addFloatText(`NEED ${CUR}50 SHARDS`, this.player.x, this.player.y - 20, '#f43f5e');
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.inGame) return;
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // High-contrast [ CONTINUE · X/6 ] pill during reunion dialogue
    const pill = this.continuePillRect;
    if (this.finalePhase === 'dialogue' && pill && mx >= pill.x && mx <= pill.x + pill.w && my >= pill.y && my <= pill.y + pill.h) {
      this.advanceReunionDialogue();
      return;
    }

    // Safe right margin: at least 16px, plus any safe-area-inset-right equivalent
    // On mobile, reserve extra space to avoid rounded corners / camera cutouts
    const safeRightMargin = this.W < 768 ? 56 : 16; // Extra margin on small screens
    const hudRightX = this.W - safeRightMargin;

    // Top-right HUD Controls Guide (?) Button (36x34)
    const helpBtnW = 36;
    const helpBtnH = 34;
    const helpBtnX = hudRightX - helpBtnW - 95 - 114; // Account for pause + exit buttons
    if (mx >= helpBtnX && mx <= helpBtnX + helpBtnW && my >= 16 && my <= 50) {
      this.setControlsPopupOpen(!this.controlsPopupOpen);
      return;
    }

    // Top-right HUD Pause Button (95x34)
    const pauseBtnW = 95;
    const pauseBtnX = hudRightX - pauseBtnW - 114; // Account for exit button
    if (mx >= pauseBtnX && mx <= pauseBtnX + pauseBtnW && my >= 16 && my <= 50) {
      this.isPaused = !this.isPaused;
      document.body.dataset.state = this.isPaused ? 'paused' : 'playing';
      this.callbacks.onStateChange(this.isPaused ? 'paused' : 'playing');
      this.emitHudIfChanged();
      gameAudio.playTone(this.isPaused ? 360 : 580, 0.08);
      return;
    }
    // Top-right HUD Exit Button (114x34)
    const exitBtnW = 114;
    const exitBtnX = hudRightX - exitBtnW;
    if (mx >= exitBtnX && mx <= exitBtnX + exitBtnW && my >= 16 && my <= 50) {
      this.exitToMenu();
      return;
    }

    if (this.controlsPopupOpen) return;

    // Pause Menu Buttons
    if (this.isPaused) {
      const pw = 264;
      const px = this.W - pw - 16;
      const py = 60;
      if (mx >= px + 18 && mx <= px + pw - 18 && my >= py + 48 && my <= py + 88) {
        this.isPaused = false;
        document.body.dataset.state = 'playing';
        this.callbacks.onStateChange('playing');
        this.emitHudIfChanged();
        gameAudio.playTone(580, 0.08);
        return;
      }
      if (mx >= px + 18 && mx <= px + pw - 18 && my >= py + 98 && my <= py + 138) {
        this.loadLevel(this.currentLevel);
        gameAudio.playTone(460, 0.1);
        return;
      }
      if (mx >= px + 18 && mx <= px + pw - 18 && my >= py + 148 && my <= py + 188) {
        this.exitToMenu();
        return;
      }
      return;
    }

    // Top-left tactical weapon loadout click/tap support (2 weapons)
    const wx = 14;
    const wy = 82;
    const ww = 285;
    const wh = 76;
    if (!this.shopOpen && mx >= wx && mx <= wx + ww && my >= wy && my <= wy + wh) {
      if (my >= wy + 18 && my < wy + 46) {
        this.selectWeapon(1);
        return;
      }
      if (my >= wy + 46 && my <= wy + wh) {
        this.selectWeapon(2);
        return;
      }
    }

    // Weapon Forge Modal Clicks (2 weapons)
    if (this.shopOpen) {
      const boxW = 460;
      const boxH = 194;
      const bx = this.W / 2 - boxW / 2;
      const by = this.H / 2 - boxH / 2;
      if (mx < bx || mx > bx + boxW || my < by || my > by + boxH) {
        this.shopOpen = false;
        return;
      }
      if (mx >= bx + 20 && mx <= bx + boxW - 20) {
        if (my >= by + 62 && my <= by + 110) {
          this.selectWeapon(1);
        } else if (my >= by + 120 && my <= by + 168) {
          this.selectWeapon(2);
        }
      }
      return;
    }

    this.triggerAttack();
  }

  private addFloatText(text: string, x: number, y: number, color = '#38bdf8'): void {
    this.floatTexts.push({ text, x, y, life: 1.25, color });
    if (this.floatTexts.length > 24) this.floatTexts.splice(0, this.floatTexts.length - 24);
  }

  private spawnBurst(x: number, y: number, color: string, count = 14): void {
    const budget = Math.min(count, Math.max(0, 180 - this.particles.length));
    for (let i = 0; i < budget; i++) {
      const a = (Math.PI * 2 * i) / Math.max(1, budget) + Math.random() * 0.4;
      const spd = 80 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45,
        color,
        size: 3 + Math.random() * 3,
      });
    }
  }

  private triggerDash(): void {
    if (this.player.dashCooldown > 0 || this.player.dashTimer > 0) return;
    this.player.dashTimer = 0.16;
    this.player.dashCooldown = 0.65;
    this.player.vx = this.player.facing * 480;
    this.player.vy = 0;
    gameAudio.playTone(740, 0.1, 'sawtooth', 0.1);
    this.spawnBurst(
      this.player.x + this.player.w / 2,
      this.player.y + this.player.h / 2,
      this.selectedFighter === 'KAIRO-404' ? '#38bdf8' : '#f43f5e',
      10
    );
  }

  private triggerAttack(): void {
    if (this.player.atkTimer > 0 || this.levelCleared) return;

    if (this.player.weaponSlot === 2 && this.player.railgunUnlocked) {
      this.player.atkTimer = 0.35;
      this.player.vx -= this.player.facing * 150;
      gameAudio.playTone(880, 0.14, 'sawtooth', 0.15);
      this.projectiles.push({
        type: 'rail',
        x: this.player.x + this.player.w / 2 + this.player.facing * 26,
        y: this.player.y + this.player.h * 0.4,
        vx: this.player.facing * 840,
        vy: 0,
        bounces: 0,
        life: 0.9,
      });
      return;
    }

    if (this.selectedFighter === 'KAIRO-404') {
      this.player.atkTimer = 0.25;
      this.player.vx += this.player.facing * 105;
      gameAudio.playTone(620, 0.09, 'sawtooth', 0.12);
      const reach = 108;
      const hx = this.player.facing === 1 ? this.player.x + this.player.w : this.player.x - reach;
      this.drones.forEach((d) => {
        if (d.hp > 0 && d.x < hx + reach && d.x + d.w > hx && Math.abs(d.y - this.player.y) < 95) {
          d.hp -= 35;
          this.shake = 6;
          this.hitstopTimer = 0.03;
          this.spawnBurst(d.x + d.w / 2, d.y + d.h / 2, '#38bdf8', 12);
          if (d.hp <= 0) {
            this.cash += 25;
            this.addFloatText(`+${CUR}25`, d.x, d.y - 12, '#38bdf8');
            gameAudio.playTone(880, 0.12);
          }
        }
      });
      if (
        this.boss &&
        this.boss.hp > 0 &&
        this.boss.x < hx + reach &&
        this.boss.x + this.boss.w > hx &&
        Math.abs(this.boss.y - this.player.y) < 160
      ) {
        this.boss.hp -= 30;
        this.shake = 8;
        this.hitstopTimer = 0.035;
        this.spawnBurst(this.boss.x + this.boss.w / 2, this.boss.y + this.boss.h / 2, '#38bdf8', 16);
      }
    } else {
      this.player.atkTimer = 0.24;
      gameAudio.playTone(460, 0.11, 'sine', 0.16);
      const spawnX = this.player.x + this.player.w / 2 + this.player.facing * 26;
      const spawnY = this.player.y + this.player.h * 0.42;
      this.spawnBurst(spawnX, spawnY, '#f43f5e', 7);
      this.projectiles.push({
        type: 'orb',
        x: spawnX,
        y: spawnY,
        vx: this.player.facing * 460,
        vy: -45 * this.player.gravityDir,
        bounces: 4,
        life: 2.5,
      });
    }
  }

  private hurtPlayer(damage: number, knockback = true): void {
    this.player.hp = applyPlayerDamage(this.player.hp, damage);
    if (knockback) {
      this.shake = Math.max(this.shake, 7);
    }
    if (isPlayerDead(this.player.hp)) {
      this.respawnAtCheckpoint();
    }
  }

  private respawnAtCheckpoint(): void {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    this.spawnBurst(px, py, '#ef4444', 30);
    gameAudio.playTone(140, 0.42, 'sawtooth', 0.22);
    this.deathFlash = 0.55;
    this.shake = 14;

    this.player.hp = 100;
    this.player.mem = 100;
    this.player.x = this.player.checkpointX;
    this.player.y = this.player.checkpointY;
    this.player.gravityDir = this.player.checkpointGrav;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 1.0;

    // Clear active enemy plasma shots
    this.enemyShots = [];
    this.projectiles = [];

    // Reset boss fight if it was active
    if (this.boss && this.boss.active) {
      const arenaFloorY = this.getArenaFloorY();
      this.boss.active = false;
      this.boss.hp = this.boss.maxHp;
      this.boss.x = BOSS_STANDOFF_BOSS_X;
      this.boss.y = arenaFloorY - this.boss.h;
      this.boss.laserY = arenaFloorY - 26;
      this.boss.vx = -Math.abs(this.boss.vx || 150);
      this.boss.laserActive = 0;
      this.boss.laserWarn = 0;
      this.boss.attackPhase = 0;
      this.boss.laserTimer = 1.0;
      this.boss.bannerTimer = 0;
    }

    this.addFloatText('RESPAWNED AT CHECKPOINT', this.player.x + 18, this.player.y - 26, '#facc15');
  }

  private activateBossStandoff(): void {
    if (!this.boss) return;
    const arenaFloorY = this.getArenaFloorY();
    const standoff = computeBossStandoff(arenaFloorY, this.player.h, this.boss.h);
    this.boss.active = true;
    this.boss.bannerTimer = standoff.bannerTimer;
    this.boss.x = standoff.bossX;
    this.boss.y = standoff.bossY;
    this.boss.laserY = arenaFloorY - 26;
    this.boss.vx = standoff.bossVx;
    this.boss.laserActive = 0;
    this.boss.laserWarn = 0;
    this.boss.attackPhase = 0;
    this.boss.laserTimer = 0.75;

    this.player.gravityDir = standoff.playerGravityDir;
    this.player.x = standoff.playerX;
    this.player.y = standoff.playerY;
    this.player.facing = standoff.playerFacing;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.invulnTimer = 1.2;
    this.shutterTimer = 1.3;
    this.bannerTimer = 2.0;
    this.enemyShots = [];
    this.shake = 10;
    const visibleWorldW = this.W / CAMERA_ZOOM;
    this.camX = Math.max(0, Math.min(WORLD_END_X - visibleWorldW, 4750 - this.W * 0.5));
    this.camY = (this.H * 0.5) * (1 - 1 / CAMERA_ZOOM);
    gameAudio.playTone(170, 0.45, 'sawtooth', 0.22);
  }

  private loop(now: number): void {
    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.inGame) {
      this.update(rawDt, now);
      this.render(now);
    }

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  private update(rawDt: number, now: number): void {
    void now;
    const frozen = this.shopOpen || this.isPaused || this.controlsPopupOpen;

    if (this.deathFlash > 0) this.deathFlash = Math.max(0, this.deathFlash - rawDt);

    if (!frozen) {
      this.shutterTimer += rawDt;
      if (this.shutterTimer >= 1.2) {
        this.bannerTimer += rawDt;
        // Pop up the Controls Guide once right after the initial Level 01 title banner fades
        if (this.currentLevel === 1 && !this.controlsShownOnce && this.bannerTimer >= 2.0) {
          this.controlsShownOnce = true;
          this.controlsPopupOpen = true;
          this.emitHudIfChanged();
          gameAudio.playTone(540, 0.08);
        }
      }
      this.timeLeft = Math.max(0, this.timeLeft - rawDt);

      // Gravity inversion cycle runs ONLY in Level 01 outside boss fight
      if (shouldTickGravityTimer(this.currentLevel, Boolean(this.boss?.active), this.levelCleared)) {
        this.gravCycleTimer += rawDt;
        const secLeft = Math.ceil(GRAV_CYCLE_PERIOD - this.gravCycleTimer);
        if (secLeft <= 3 && secLeft > 0 && secLeft !== this.lastWarningBeep) {
          this.lastWarningBeep = secLeft;
          gameAudio.playTone(760, 0.09, 'sawtooth', 0.14);
        }
        if (this.gravCycleTimer >= GRAV_CYCLE_PERIOD) {
          this.gravCycleTimer = 0;
          this.lastWarningBeep = -1;
          this.player.gravityDir = (this.player.gravityDir * -1) as 1 | -1;
          this.player.vy = 160 * this.player.gravityDir;
          this.shake = 12;
          const label =
            this.player.gravityDir === -1 ? 'WORLD GRAVITY INVERTED (CEILING ▲)' : 'WORLD GRAVITY RESTORED (FLOOR ▼)';
          this.addFloatText(label, this.player.x, this.player.y - 24, this.player.gravityDir === -1 ? '#38bdf8' : '#f59e0b');
          this.spawnBurst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#f59e0b', 22);
          gameAudio.playTone(this.player.gravityDir === -1 ? 820 : 340, 0.25, 'sawtooth', 0.16);
        }
      }

      if (this.slowActive) {
        this.slowTimer -= rawDt;
        this.player.mem = Math.round((this.slowTimer / SLOW_MAX_TIME) * 100);
        if (Math.random() < 0.45) {
          this.player.ghosts.push({ x: this.player.x, y: this.player.y, life: 0.28 });
        }
        if (this.slowTimer <= 0) {
          this.slowTimer = 0;
          this.slowActive = false;
          this.slowCooldown = SLOW_COOLDOWN_MAX;
          this.addFloatText('CHRONO RECHARGING (5s)', this.player.x, this.player.y - 20, '#f43f5e');
        }
      } else if (this.slowCooldown > 0) {
        this.slowCooldown = Math.max(0, this.slowCooldown - rawDt);
        this.player.mem = Math.round((1 - this.slowCooldown / SLOW_COOLDOWN_MAX) * 100);
        if (this.slowCooldown === 0) this.slowTimer = SLOW_MAX_TIME;
      } else if (this.slowTimer < SLOW_MAX_TIME) {
        this.slowTimer = Math.min(SLOW_MAX_TIME, this.slowTimer + rawDt * 0.8);
        this.player.mem = Math.round((this.slowTimer / SLOW_MAX_TIME) * 100);
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      if (this.shake > 0.3) this.shake *= 0.88;
      return;
    }

    const slowMo = this.slowActive && !frozen;
    const dt = frozen ? 0 : slowMo ? rawDt * 0.25 : rawDt;
    const floorY = this.getArenaFloorY();

    if (!this.levelCleared && !frozen) {
      // Hold Q smoothly activates slow-mo
      if (this.keys['KeyQ'] && this.slowCooldown <= 0 && this.slowTimer > 0.05) {
        this.slowActive = true;
      }
      // Hold virtual Attack button for continuous rapid fire on touchscreens
      if (this.virtualAttackHeld && this.player.atkTimer <= 0) {
        this.triggerAttack();
      }

      if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - rawDt);

      let move = 0;
      if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.virtualRight) move += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.virtualLeft) move -= 1;

      if (this.player.dashTimer > 0) {
        this.player.dashTimer -= rawDt;
      } else {
        const moveSpeed = 235;
        if (move !== 0) {
          this.player.facing = move as 1 | -1;
          this.player.vx += (move * moveSpeed - this.player.vx) * Math.min(1, 16 * dt);
        } else {
          this.player.vx *= Math.pow(0.001, dt);
        }
        if (this.player.grounded) this.player.coyote = 0.14;
        else this.player.coyote -= dt;
        if (this.player.jumpBuffer > 0) this.player.jumpBuffer -= dt;

        if (this.player.jumpBuffer > 0 && this.player.coyote > 0) {
          this.player.vy = -640 * this.player.gravityDir;
          this.player.grounded = false;
          this.player.coyote = 0;
          this.player.jumpBuffer = 0;
          gameAudio.playTone(420, 0.09);
        }
        this.player.vy += 1260 * this.player.gravityDir * dt;
      }

      if (this.player.dashCooldown > 0) this.player.dashCooldown -= rawDt;
      if (this.player.atkTimer > 0) this.player.atkTimer -= rawDt;

      this.movingPlats.forEach((mp) => {
        mp.x += mp.vx * dt;
        if (mp.x < mp.minX || mp.x > mp.maxX) mp.vx *= -1;
      });

      this.player.x = Math.max(0, Math.min(WORLD_END_X - this.player.w, this.player.x + this.player.vx * dt));
      this.player.y += this.player.vy * dt;
      // Open-sky Levels 2 & 3 have no ceiling — soft clamp top of screen so player stays in view
      if (this.currentLevel !== 1 && this.player.y < 18) {
        this.player.y = 18;
        if (this.player.vy < 0) this.player.vy = 0;
      }

      if (this.player.grounded && Math.abs(this.player.vx) > 15) {
        this.player.stridePhase += Math.abs(this.player.vx) * dt * 0.075;
      }

      // Solid platform collisions
      this.player.grounded = false;
      const activeSolids: Platform[] = (slowMo ? [...this.platforms, ...this.holoBridges.map((h) => ({ ...h, side: 'floor' as const }))] : this.platforms).concat(this.movingPlats);
      activeSolids.forEach((pl) => {
        if (
          this.player.x + this.player.w > pl.x &&
          this.player.x < pl.x + pl.w &&
          this.player.y + this.player.h > pl.y &&
          this.player.y < pl.y + pl.h
        ) {
          if (this.player.gravityDir === 1 && this.player.vy >= 0 && this.player.y + this.player.h - this.player.vy * dt <= pl.y + 22) {
            this.player.y = pl.y - this.player.h;
            this.player.vy = 0;
            this.player.grounded = true;
            if ('vx' in pl) this.player.x += (pl as MovingPlatform).vx * dt;
          } else if (this.player.gravityDir === -1 && this.player.vy <= 0 && this.player.y - this.player.vy * dt >= pl.y + pl.h - 22) {
            this.player.y = pl.y + pl.h;
            this.player.vy = 0;
            this.player.grounded = true;
            if ('vx' in pl) this.player.x += (pl as MovingPlatform).vx * dt;
          }
        }
      });

      // Red plasma hazards (no HP floor!)
      this.hazards.forEach((hz) => {
        if (
          this.player.dashTimer <= 0 &&
          this.player.invulnTimer <= 0 &&
          this.player.x + this.player.w > hz.x &&
          this.player.x < hz.x + hz.w &&
          this.player.y + this.player.h > hz.y &&
          this.player.y < hz.y + hz.h
        ) {
          this.player.vy = -480 * this.player.gravityDir;
          this.player.invulnTimer = 0.35;
          this.spawnBurst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#ef4444', 10);
          gameAudio.playTone(200, 0.14, 'sawtooth');
          this.hurtPlayer(18, true);
        }
      });

      // Chrono-Laser Grids (Level 02 & 03)
      const tSec = performance.now() / 1000;
      this.chronoLasers.forEach((cl) => {
        const cycle = (tSec + cl.phase) % cl.period;
        const active = cycle < cl.period * 0.45;
        if (
          active &&
          !slowMo &&
          this.player.dashTimer <= 0 &&
          this.player.invulnTimer <= 0 &&
          this.player.x + this.player.w > cl.x &&
          this.player.x < cl.x + cl.w &&
          this.player.y + this.player.h > cl.y &&
          this.player.y < cl.y + cl.h
        ) {
          this.player.invulnTimer = 0.45;
          this.spawnBurst(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#fbbf24', 12);
          gameAudio.playTone(170, 0.16, 'sawtooth');
          this.hurtPlayer(20, true);
        }
      });

      // Gravity Flip Diamonds (Level 01 only)
      this.gravNodes.forEach((n) => {
        if (n.cd > 0) n.cd -= dt;
        if (
          n.cd <= 0 &&
          Math.hypot(this.player.x + this.player.w / 2 - n.x, this.player.y + this.player.h / 2 - n.y) < 38
        ) {
          if (this.player.gravityDir !== n.dir) {
            this.player.gravityDir = n.dir;
            this.player.vy = 120 * n.dir;
            n.cd = 0.7;
            this.spawnBurst(n.x, n.y, n.dir === -1 ? '#38bdf8' : '#f59e0b', 16);
            gameAudio.playTone(n.dir === -1 ? 680 : 380, 0.14);
          }
        }
      });

      // Collectible Data Shards
      this.dataShards.forEach((c) => {
        if (
          !c.taken &&
          Math.hypot(this.player.x + this.player.w / 2 - c.x, this.player.y + this.player.h / 2 - c.y) < 34
        ) {
          c.taken = true;
          this.cash += 10;
          this.spawnBurst(c.x, c.y, '#38bdf8', 10);
          this.addFloatText(`+${CUR}10`, c.x, c.y - 12, '#38bdf8');
          gameAudio.playTone(920, 0.08, 'sine', 0.12);
        }
      });

      // Checkpoints
      this.checkpoints.forEach((cp) => {
        if (
          !cp.active &&
          Math.abs(this.player.x + this.player.w / 2 - cp.x) < 58 &&
          Math.abs(this.player.y + this.player.h - cp.y) < 95
        ) {
          cp.active = true;
          this.player.checkpointX = cp.x - this.player.w / 2;
          this.player.checkpointY = cp.y - this.player.h;
          this.player.checkpointGrav = this.player.gravityDir;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
          this.spawnBurst(cp.x, cp.y - 30, '#10b981', 20);
          this.addFloatText(`CHECKPOINT: ${cp.name} (+25 HP)`, cp.x, cp.y - 68, '#10b981');
          gameAudio.playTone(780, 0.16);
        }
      });

      // Void Fall
      if (this.player.y < -120 || this.player.y > this.H + 120) {
        this.hurtPlayer(35, true);
        if (!isPlayerDead(this.player.hp)) {
          this.player.x = this.player.checkpointX;
          this.player.y = this.player.checkpointY;
          this.player.gravityDir = this.player.checkpointGrav;
          this.player.vx = 0;
          this.player.vy = 0;
          this.addFloatText('RESTORED AT CHECKPOINT (-35 HP)', this.player.x, this.player.y - 20, '#f43f5e');
          gameAudio.playTone(180, 0.2, 'sawtooth');
        }
      }

      // Mobs (patrol + sprite-matched movement + ranged plasma attacks)
      this.drones.forEach((d) => {
        if (d.hp <= 0) return;
        const onCeil = isMobOnCeiling(d);

        if (d.spriteKey === 'stalker') {
          // Grounded patrol + periodic pounce leaps (no idle floating)
          d.x += d.vx * dt;
          if (d.x < d.minX) {
            d.x = d.minX;
            d.vx = Math.abs(d.vx);
          } else if (d.x > d.maxX) {
            d.x = d.maxX;
            d.vx = -Math.abs(d.vx);
          }
          d.pounceCd = (d.pounceCd ?? 2.0) - dt;
          if (!d.pouncing && d.pounceCd <= 0) {
            d.pouncing = true;
            d.vy = onCeil ? 320 : -340;
            d.pounceCd = 2.4 + Math.random() * 1.4;
          }
          if (d.pouncing) {
            const gravDir = onCeil ? -1 : 1;
            d.vy += 900 * gravDir * dt;
            d.y += d.vy * dt;
            if ((!onCeil && d.y >= d.baseY) || (onCeil && d.y <= d.baseY)) {
              d.y = d.baseY;
              d.vy = 0;
              d.pouncing = false;
            }
          }
        } else if (d.spriteKey === 'phantom') {
          // Grounded human-like stride + periodic phase-blink dashes
          d.blinkCd = (d.blinkCd ?? 2.0) - dt;
          if ((d.blinkFlash ?? 0) > 0) d.blinkFlash = Math.max(0, (d.blinkFlash ?? 0) - rawDt);
          if (d.blinkCd <= 0) {
            const dir = d.vx >= 0 ? 1 : -1;
            this.spawnBurst(d.x + d.w / 2, d.y + d.h / 2, '#c084fc', 8);
            d.x = Math.max(d.minX, Math.min(d.maxX, d.x + dir * 115));
            d.blinkFlash = 0.25;
            d.blinkCd = 2.2 + Math.random() * 1.5;
            this.spawnBurst(d.x + d.w / 2, d.y + d.h / 2, '#e879f9', 8);
          }
          d.x += d.vx * dt;
          if (d.x < d.minX) {
            d.x = d.minX;
            d.vx = Math.abs(d.vx);
          } else if (d.x > d.maxX) {
            d.x = d.maxX;
            d.vx = -Math.abs(d.vx);
          }
          d.y = d.baseY;
        } else {
          // Level 01 drone patrol
          d.x += d.vx * dt;
          if (d.x < d.minX) {
            d.x = d.minX;
            d.vx = Math.abs(d.vx);
          } else if (d.x > d.maxX) {
            d.x = d.maxX;
            d.vx = -Math.abs(d.vx);
          }
        }

        // Aimed ranged shot (paused during dramatic boss standoff banner)
        d.fireCd = (d.fireCd ?? 1.5) - dt;
        const distToPlayer = Math.hypot(
          this.player.x + this.player.w / 2 - (d.x + d.w / 2),
          this.player.y + this.player.h / 2 - (d.y + d.h / 2)
        );
        const inBossIntro = Boolean(this.boss?.active && this.boss.bannerTimer > 0);
        if (!inBossIntro && distToPlayer < 560 && d.fireCd <= 0) {
          d.fireCd = Math.max(1.1, 2.4 / this.difficulty);
          const angle = Math.atan2(
            this.player.y + this.player.h * 0.45 - (d.y + d.h / 2),
            this.player.x + this.player.w / 2 - (d.x + d.w / 2)
          );
          const spd = 290 * this.difficulty;
          this.enemyShots.push({
            x: d.x + d.w / 2,
            y: d.y + d.h / 2,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            dmg: Math.round(12 * this.difficulty),
            life: 2.6,
          });
          gameAudio.playTone(310, 0.06, 'sawtooth', 0.08);
        }

        // Contact damage (no HP floor!)
        if (
          this.player.dashTimer <= 0 &&
          this.player.invulnTimer <= 0 &&
          this.player.x + this.player.w > d.x &&
          this.player.x < d.x + d.w &&
          this.player.y + this.player.h > d.y &&
          this.player.y < d.y + d.h
        ) {
          this.hurtPlayer(20 * this.difficulty * dt, false);
        }
      });

      // Enemy plasma shots
      this.enemyShots.forEach((es) => {
        es.life -= dt;
        es.x += es.vx * dt;
        es.y += es.vy * dt;
        if (
          this.player.dashTimer <= 0 &&
          this.player.invulnTimer <= 0 &&
          es.x > this.player.x &&
          es.x < this.player.x + this.player.w &&
          es.y > this.player.y &&
          es.y < this.player.y + this.player.h
        ) {
          es.life = -1;
          this.spawnBurst(es.x, es.y, '#f43f5e', 10);
          this.addFloatText(`-${es.dmg} HP`, this.player.x + 18, this.player.y - 10, '#f43f5e');
          gameAudio.playTone(190, 0.12, 'sawtooth', 0.14);
          this.hurtPlayer(es.dmg, true);
        }
      });
      this.enemyShots = this.enemyShots.filter((es) => es.life > 0);

      // Player projectiles
      this.projectiles.forEach((b) => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.type === 'orb') {
          this.platforms.forEach((pl) => {
            if (b.x + 10 > pl.x && b.x - 10 < pl.x + pl.w && b.y + 10 > pl.y && b.y - 10 < pl.y + pl.h) {
              b.vy *= -1;
              b.bounces--;
              this.spawnBurst(b.x, b.y, '#f43f5e', 5);
            }
          });
        }

        this.drones.forEach((d) => {
          const hitR = 12;
          if (d.hp > 0 && b.x + hitR > d.x && b.x - hitR < d.x + d.w && b.y + hitR > d.y && b.y - hitR < d.y + d.h) {
            const dmg = b.type === 'rail' ? 75 : 40;
            d.hp -= dmg;
            if (b.type === 'orb') b.life = -1;
            this.hitstopTimer = 0.025;
            this.spawnBurst(d.x + d.w / 2, d.y + d.h / 2, '#f43f5e', 14);
            if (d.hp <= 0) {
              this.cash += 25;
              this.addFloatText(`+${CUR}25`, d.x, d.y - 12, '#f43f5e');
            }
          }
        });

        const bossHitR = 14;
        if (
          this.boss &&
          this.boss.hp > 0 &&
          b.x + bossHitR > this.boss.x &&
          b.x - bossHitR < this.boss.x + this.boss.w &&
          b.y + bossHitR > this.boss.y &&
          b.y - bossHitR < this.boss.y + this.boss.h
        ) {
          const bossDmg = b.type === 'rail' ? 55 : 30;
          this.boss.hp -= bossDmg;
          if (b.type !== 'rail') b.life = -1;
          this.hitstopTimer = 0.03;
          this.spawnBurst(b.x, b.y, '#f43f5e', 16);
        }
      });
      this.projectiles = this.projectiles.filter((b) => b.life > 0 && b.bounces >= 0);

      // Boss Arena Face-to-Face Standoff, Grounded Movement & 3-Way Barrage + Ground Laser
      if (this.boss && this.boss.hp > 0) {
        if (this.player.x > BOSS_TRIGGER_X && !this.boss.active) {
          this.activateBossStandoff();
        }
        if (this.boss.active) {
          if (this.boss.bannerTimer > 0) {
            this.boss.bannerTimer = Math.max(0, this.boss.bannerTimer - rawDt);
          }

          const enraged = this.boss.hp < this.boss.maxHp * 0.5;
          const step = stepBossHorizontal({
            x: this.boss.x,
            vx: this.boss.vx,
            dt,
            enraged,
            bannerTimer: this.boss.bannerTimer,
            floorY,
            bossH: this.boss.h,
            now: performance.now(),
          });
          this.boss.x = step.x;
          this.boss.y = step.y;
          this.boss.vx = step.vx;

          if (this.boss.bannerTimer <= 0) {
            this.boss.laserTimer -= dt;
            const bx = this.boss.x + this.boss.w / 2;
            const by = this.boss.y + this.boss.h * 0.42;
            const aim = Math.atan2(
              this.player.y + this.player.h / 2 - by,
              this.player.x + this.player.w / 2 - bx
            );

            // Telegraph ground laser warning for 0.45s before attack fires
            if (this.boss.laserTimer <= 0.45 && this.boss.laserTimer > 0 && this.boss.laserActive <= 0) {
              this.boss.laserWarn = 0.45 - this.boss.laserTimer;
              this.boss.laserY = floorY - 22;
            } else {
              this.boss.laserWarn = 0;
            }

            if (this.boss.laserTimer <= 0) {
              const phase = ((this.boss.attackPhase ?? 0) + 1) % 3;
              this.boss.attackPhase = phase;
              this.boss.laserWarn = 0;
              this.boss.laserY = floorY - 22;

              if (this.boss.spriteKey === 'warden') {
                // WARDEN.SYS: heavy dual-cannon 3-way crimson plasma volley + ground laser
                this.boss.laserTimer = enraged ? 1.55 : 2.15;
                this.spawnBurst(bx - 18, by, '#fb7185', 10);
                const spreads = enraged ? [-0.34, -0.17, 0, 0.17, 0.34] : [-0.24, 0, 0.24];
                for (const sp of spreads) {
                  this.enemyShots.push({
                    x: bx - 14,
                    y: by,
                    vx: Math.cos(aim + sp) * (enraged ? 380 : 340) * this.difficulty,
                    vy: Math.sin(aim + sp) * (enraged ? 380 : 340) * this.difficulty,
                    dmg: Math.round(15 * this.difficulty),
                    life: 2.8,
                    color: '#f43f5e',
                    radius: 7,
                  });
                }
                this.boss.laserActive = phase === 1 ? 0.65 : 0.48;
                gameAudio.playTone(190, 0.28, 'sawtooth', 0.16);
              } else if (this.boss.spriteKey === 'seraph') {
                // CHRONO-SERAPH: 5-way emerald/gold Chrono-fan + high/low lance barrage + laser
                this.boss.laserTimer = enraged ? 1.4 : 1.95;
                this.spawnBurst(bx, by, '#34d399', 12);
                const fan = [-0.42, -0.21, 0, 0.21, 0.42];
                for (const sp of fan) {
                  this.enemyShots.push({
                    x: bx,
                    y: by,
                    vx: Math.cos(aim + sp) * 355 * this.difficulty,
                    vy: Math.sin(aim + sp) * 355 * this.difficulty,
                    dmg: Math.round(15 * this.difficulty),
                    life: 2.9,
                    color: Math.abs(sp) < 0.05 ? '#facc15' : '#34d399',
                    radius: 6.5,
                  });
                }
                if (phase === 2 || enraged) {
                  // Staggered horizontal Chrono-lances at head & knee height
                  for (const ly of [floorY - 26, floorY - 96]) {
                    this.enemyShots.push({
                      x: bx - 22,
                      y: ly,
                      vx: -430 * this.difficulty,
                      vy: 0,
                      dmg: Math.round(14 * this.difficulty),
                      life: 2.5,
                      color: '#fde047',
                      radius: 8,
                    });
                  }
                }
                this.boss.laserActive = 0.56;
                gameAudio.playTone(260, 0.26, 'triangle', 0.16);
              } else {
                // NULL-PRIME: rapid alternating 5-way void spiral + fast aimed sniper bolt + laser
                this.boss.laserTimer = enraged ? 1.2 : 1.7;
                this.spawnBurst(bx, by, '#c084fc', 14);
                const offset = phase * 0.12 - 0.12;
                for (const sp of [-0.44, -0.22, 0, 0.22, 0.44]) {
                  this.enemyShots.push({
                    x: bx,
                    y: by,
                    vx: Math.cos(aim + sp + offset) * 370 * this.difficulty,
                    vy: Math.sin(aim + sp + offset) * 370 * this.difficulty,
                    dmg: Math.round(16 * this.difficulty),
                    life: 2.9,
                    color: '#a855f7',
                    radius: 7,
                  });
                }
                // High-speed aimed sniper orb
                this.enemyShots.push({
                  x: bx,
                  y: by - 12,
                  vx: Math.cos(aim) * 510 * this.difficulty,
                  vy: Math.sin(aim) * 510 * this.difficulty,
                  dmg: Math.round(18 * this.difficulty),
                  life: 2.4,
                  color: '#facc15',
                  radius: 8.5,
                });
                this.boss.laserActive = phase === 0 ? 0.68 : 0.45;
                gameAudio.playTone(155, 0.3, 'sawtooth', 0.17);
              }
            }

            if (this.boss.laserActive > 0) {
              this.boss.laserActive -= dt;
              if (
                Math.abs(this.player.y + this.player.h / 2 - this.boss.laserY) < 28 &&
                this.player.dashTimer <= 0 &&
                this.player.invulnTimer <= 0
              ) {
                this.hurtPlayer(28 * this.difficulty * dt, false);
              }
            }
          }
        }
      } else if (this.boss && this.boss.hp <= 0 && !this.levelCleared) {
        this.levelCleared = true;
        this.cash += 150;
        this.difficulty += 0.25;
        this.enemyShots = [];
        this.spawnBurst(this.boss.x + this.boss.w / 2, this.boss.y + this.boss.h / 2, '#f59e0b', 40);
        if (this.currentLevel === 3) {
          this.finalePhase = 'prompt';
          this.undoFlashTimer = 0;
          this.skyRestoreProgress = 0;
          gameAudio.playBootChime();
          this.emitFinale();
        } else {
          gameAudio.playTone(880, 0.35);
        }
      }

      // Camera target (clamped cleanly to extended 6000 world width + full floor/ceil slab visibility)
      const visibleWorldW = this.W / CAMERA_ZOOM;
      let targetCam = Math.max(0, Math.min(WORLD_END_X - visibleWorldW, this.player.x - this.W * 0.32));
      if (this.boss && this.boss.active) {
        targetCam = Math.max(0, Math.min(WORLD_END_X - visibleWorldW, 4750 - this.W * 0.5));
      }
      this.camX += (targetCam - this.camX) * 0.12;

      const maxCamY = (this.H * 0.5) * (1 - 1 / CAMERA_ZOOM);
      const targetCamY = this.boss?.active || this.player.gravityDir === 1 ? maxCamY : -maxCamY;
      this.camY += (targetCamY - this.camY) * 0.12;
    }

    if (!frozen) {
      // Level 03 Undo Flash (2.5s) -> Portal Exit (2.2s) -> Interactive Dialogue -> Reunion Summary
      if (this.finalePhase === 'flash') {
        this.slowActive = false;
        this.undoFlashTimer = Math.max(0, (performance.now() - this.undoFlashStartMs) / 1000);
        this.skyRestoreProgress = Math.min(1, this.undoFlashTimer / UNDO_FLASH_DURATION);
        this.lastFinaleEmit += rawDt;
        if (this.lastFinaleEmit >= 0.04 || this.undoFlashTimer >= UNDO_FLASH_DURATION) {
          this.lastFinaleEmit = 0;
          this.emitFinale();
        }
        if (this.undoFlashTimer >= UNDO_FLASH_DURATION) {
          this.finalePhase = 'portal';
          this.portalStartMs = performance.now();
          this.portalProgress = 0;
          this.dialogueIndex = 0;
          this.skyRestoreProgress = 1;
          this.spawnBurst(this.player.x + 150, this.player.y + 10, '#38bdf8', 32);
          this.spawnBurst(this.player.x + 150, this.player.y + 10, '#facc15', 28);
          gameAudio.playBootChime();
          this.emitFinale();
        }
      } else if (this.finalePhase === 'portal' || this.finalePhase === 'dialogue' || this.finalePhase === 'reunion') {
        this.slowActive = false;
        // Ending reunion frames at zoom 1.0 so the whole duo + floor deck fit on screen
        const inReunionFrame = this.finalePhase === 'dialogue' || this.finalePhase === 'reunion';
        const visibleWorldW = inReunionFrame ? this.W / 1.0 : this.W / CAMERA_ZOOM;

        // During dialogue/reunion, center camera between KAIRO-404 and restored partner
        let targetCam: number;
        if (inReunionFrame) {
          const partnerX = this.player.x + 102; // Partner position relative to player
          const midX = (this.player.x + partnerX) * 0.5;
          targetCam = Math.max(0, Math.min(WORLD_END_X - visibleWorldW, midX - visibleWorldW * 0.5));
        } else {
          targetCam = Math.max(0, Math.min(WORLD_END_X - visibleWorldW, this.player.x + 68 - visibleWorldW * 0.5));
        }
        this.camX += (targetCam - this.camX) * 0.08;
        // Zoom 1.0 shows the full viewport height; anchor camY so floorY sits ~110px above the bottom edge
        const targetCamY = inReunionFrame
          ? Math.max(0, this.getArenaFloorY() + 110 - this.H)
          : (this.H * 0.5) * (1 - 1 / CAMERA_ZOOM);
        this.camY += (targetCamY - this.camY) * 0.08;

        if (this.finalePhase === 'portal') {
          const elapsed = (performance.now() - this.portalStartMs) / 1000;
          this.portalProgress = Math.min(1, Math.max(0, elapsed / 2.2));
          this.lastFinaleEmit += rawDt;
          if (this.lastFinaleEmit >= 0.08 || this.portalProgress >= 1) {
            this.lastFinaleEmit = 0;
            this.emitFinale();
          }
          if (this.portalProgress >= 1) {
            this.finalePhase = 'dialogue';
            this.dialogueIndex = 0;
            this.spawnBurst(this.player.x + 102, this.player.y + 15, '#fde047', 26);
            gameAudio.playTone(660, 0.14, 'triangle', 0.12);
            this.emitFinale();
          }
        }

        this.confettiSpawnTimer -= rawDt;
        if (this.confettiSpawnTimer <= 0) {
          this.confettiSpawnTimer = 0.09;
          const colors = ['#facc15', '#38bdf8', '#f472b6', '#fef08a', '#c084fc'];
          for (let i = 0; i < 3; i++) {
            if (this.particles.length < 180) {
              this.particles.push({
                x: this.camX + Math.random() * visibleWorldW,
                y: this.camY - 10,
                vx: (Math.random() - 0.5) * 90,
                vy: 90 + Math.random() * 140,
                life: 3.4,
                color: colors[Math.floor(Math.random() * colors.length)],
                size: 4 + Math.random() * 4,
              });
            }
          }
        }
      }

      const particleDt =
        this.finalePhase === 'flash' ||
        this.finalePhase === 'portal' ||
        this.finalePhase === 'dialogue' ||
        this.finalePhase === 'reunion'
          ? rawDt
          : dt;
      this.player.ghosts.forEach((g) => (g.life -= rawDt));
      this.player.ghosts = this.player.ghosts.filter((g) => g.life > 0);
      this.particles.forEach((pt) => {
        pt.x += pt.vx * particleDt;
        pt.y += pt.vy * particleDt;
        pt.life -= particleDt;
      });
      this.particles = this.particles.filter((pt) => pt.life > 0);
      this.floatTexts.forEach((ft) => {
        ft.y -= 28 * rawDt;
        ft.life -= rawDt;
      });
      this.floatTexts = this.floatTexts.filter((ft) => ft.life > 0);
      if (this.shake > 0.3) this.shake *= 0.85;
    }

    this.emitHudIfChanged();
  }

  private drawSlicedEnemy(
    key: 'warden' | 'stalker' | 'seraph' | 'phantom' | 'nullBoss',
    cx: number,
    cy: number,
    drawH: number,
    flipX = false,
    flipY = false,
    tilt = 0
  ): boolean {
    if (!this.enemiesSheet.complete || this.enemiesSheet.naturalWidth === 0) return false;
    const { sx, sy, sw, sh } = getEnemySliceRect(
      this.enemiesSheet.naturalWidth,
      this.enemiesSheet.naturalHeight,
      key
    );
    const { drawW } = computeSpriteDrawSize(sw, sh, drawH);

    this.ctx.save();
    this.ctx.translate(cx, cy);
    if (tilt !== 0) this.ctx.rotate(tilt);
    this.ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    this.ctx.globalAlpha = 1;
    this.ctx.globalCompositeOperation = 'screen';
    // Double-pass screen blend makes dark backgrounds vanish while keeping sprites 100% solid/opaque
    this.ctx.drawImage(this.enemiesSheet, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    this.ctx.drawImage(this.enemiesSheet, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    this.ctx.restore();
    return true;
  }

  private drawDrones(now: number): void {
    // Hide lingering mobs during Level 03 restored timeline reunion
    if (this.finalePhase === 'reunion') return;
    const ctx = this.ctx;
    this.drones.forEach((d) => {
      if (d.hp <= 0) return;
      const onCeil = isMobOnCeiling(d);
      const pose = computeMobVisualPose(d.spriteKey, d.vx, d.vy, d.x, now, onCeil);
      const renderY = d.y + pose.offsetY;
      const cx = d.x + d.w / 2;
      const cy = renderY + d.h / 2;

      if (d.spriteKey) {
        ctx.save();
        if ((d.blinkFlash ?? 0) > 0) {
          ctx.filter = 'brightness(1.85)';
        }
        this.drawSlicedEnemy(d.spriteKey, cx, cy, MOB_DRAW_HEIGHT, d.vx < 0, onCeil, pose.tilt);
        ctx.restore();
      } else if (this.droneImg.complete && this.droneImg.naturalWidth > 0) {
        const sx = this.droneImg.naturalWidth * DRONE_CROP.sx;
        const sy = this.droneImg.naturalHeight * DRONE_CROP.sy;
        const sw = this.droneImg.naturalWidth * DRONE_CROP.sw;
        const sh = this.droneImg.naturalHeight * DRONE_CROP.sh;
        const { drawW, drawH } = computeSpriteDrawSize(sw, sh, DRONE_DRAW_HEIGHT);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(d.vx < 0 ? -1 : 1, onCeil ? -1 : 1);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(this.droneImg, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.drawImage(this.droneImg, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }

      // Compact enemy HP bar
      const barY = onCeil ? renderY + d.h + 8 : renderY - 14;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(d.x, barY, d.w, 4);
      ctx.fillStyle = this.currentLevel === 2 ? '#34d399' : this.currentLevel === 3 ? '#f43f5e' : '#10b981';
      ctx.fillRect(d.x, barY, d.w * Math.max(0, d.hp / d.maxHp), 4);
    });
  }

  private drawBoss(now: number): void {
    if (!this.boss || this.boss.hp <= 0) return;
    const ctx = this.ctx;
    const floorY = this.getArenaFloorY();
    const standing = this.boss.active && this.boss.bannerTimer <= 0;
    const strideBounceY = standing ? -Math.abs(Math.sin(now * 0.013)) * 5 : 0;
    const leanRad = standing ? (this.boss.vx >= 0 ? 0.08 : -0.08) : 0;
    const faceRight = this.boss.vx > 0 && standing;

    const cx = this.boss.x + this.boss.w / 2;
    const feetY = floorY + strideBounceY;
    const cy = feetY - BOSS_DRAW_HEIGHT / 2;

    // Grounded contact shadow so boss looks firmly planted on the floor
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, floorY + 2, 52, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.drawSlicedEnemy(this.boss.spriteKey, cx, cy, BOSS_DRAW_HEIGHT, faceRight, false, leanRad);

    // Boss Ground Laser Telegraph Warning Line
    if ((this.boss.laserWarn ?? 0) > 0 && this.boss.laserActive <= 0) {
      const pulse = 0.4 + Math.sin(now * 0.06) * 0.35;
      ctx.save();
      ctx.strokeStyle = `rgba(254, 240, 138, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(4300, this.boss.laserY);
      ctx.lineTo(5900, this.boss.laserY);
      ctx.stroke();
      ctx.restore();
    }

    // Boss Ground Laser Beam
    if (this.boss.laserActive > 0) {
      const beamColor =
        this.boss.spriteKey === 'seraph'
          ? 'rgba(52, 211, 153, 0.88)'
          : this.boss.spriteKey === 'nullBoss'
          ? 'rgba(168, 85, 247, 0.90)'
          : 'rgba(239, 68, 68, 0.88)';
      ctx.fillStyle = beamColor;
      ctx.fillRect(4300, this.boss.laserY - 12, 1600, 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4300, this.boss.laserY - 3, 1600, 6);
    }
  }

  private drawFighter(): void {
    const ctx = this.ctx;
    const cx = this.player.x + this.player.w / 2;
    const cy = this.player.y + this.player.h / 2;
    const isKairo = this.selectedFighter === 'KAIRO-404';
    const accent = isKairo ? '#38bdf8' : '#f43f5e';
    const img = isKairo ? this.kairoImg : this.vexImg;

    this.player.ghosts.forEach((g) => {
      ctx.save();
      ctx.globalAlpha = g.life * 1.4;
      ctx.fillStyle = accent;
      ctx.fillRect(g.x + 6, g.y + 8, this.player.w - 12, this.player.h - 14);
      ctx.restore();
    });

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(this.player.facing, this.player.gravityDir);

    const bob = this.player.grounded ? Math.abs(Math.sin(this.player.stridePhase)) * -3 : -2;
    const lean = (this.player.vx / 400) * 0.12;
    ctx.rotate(lean);

    if (
      this.player.invulnTimer > 0 &&
      !(this.boss?.active && this.boss.bannerTimer > 0) &&
      Math.floor(performance.now() * 0.02) % 2 === 0
    ) {
      ctx.globalAlpha = 0.6;
    }

    // 1. Articulated 2-Segment Folding Legs
    const hipY = 6 + bob;
    for (let leg = 0; leg < 2; leg++) {
      const phase = this.player.stridePhase + leg * Math.PI;
      let thighAngle = 0;
      let kneeBend = 0.15;

      if (!this.player.grounded) {
        thighAngle = leg === 0 ? -0.45 : 0.35;
        kneeBend = leg === 0 ? 0.85 : 0.55;
      } else if (Math.abs(this.player.vx) > 15) {
        thighAngle = Math.sin(phase) * 0.65;
        kneeBend = Math.max(0.12, Math.sin(phase + 1.3) * 0.95);
      }

      const thighLen = 15;
      const shinLen = 15;
      const kneeX = Math.sin(thighAngle) * thighLen;
      const kneeY = hipY + Math.cos(thighAngle) * thighLen;
      const shinAngle = thighAngle - kneeBend;
      const footX = kneeX + Math.sin(shinAngle) * shinLen;
      const footY = kneeY + Math.cos(shinAngle) * shinLen;

      ctx.strokeStyle = leg === 0 ? '#1e293b' : '#0f172a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(leg === 0 ? -3 : 3, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.stroke();

      ctx.strokeStyle = leg === 0 ? '#334155' : '#1e293b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.fillRect(footX - 3, footY - 3, 9, 5);
    }

    // 2. Upper Body Sprite (proportional crop; reunion uses stripped canvas in source-over for vivid true colors)
    if (img.complete && img.naturalWidth > 0) {
      const sh = img.naturalHeight * 0.58;
      const { drawW, drawH } = computeSpriteDrawSize(img.naturalWidth, sh, 52);
      const inReunionFrame = this.finalePhase === 'dialogue' || this.finalePhase === 'reunion';
      if (inReunionFrame) {
        this.ensureStrippedSprites();
        const strip = isKairo ? this.kairoStrip : this.vexStrip;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        if (strip) {
          ctx.drawImage(strip, 0, 0, strip.width, sh, -drawW / 2, -40 + bob, drawW, drawH);
        } else {
          ctx.drawImage(img, 0, 0, img.naturalWidth, sh, -drawW / 2, -40 + bob, drawW, drawH);
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(img, 0, 0, img.naturalWidth, sh, -drawW / 2, -40 + bob, drawW, drawH);
        ctx.drawImage(img, 0, 0, img.naturalWidth, sh, -drawW / 2, -40 + bob, drawW, drawH);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-12, -30 + bob, 24, 36);
      ctx.fillStyle = accent;
      ctx.fillRect(2, -22 + bob, 10, 4);
    }

    // 3. Visible Equipped Weapon in Hand (fast layered glows — zero expensive shadowBlur)
    ctx.save();
    ctx.translate(12, -2 + bob);
    if (this.player.weaponSlot === 2 && this.player.railgunUnlocked) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, -4, 28, 8);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fillRect(2, -4, 24, 8);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(4, -2, 20, 3);
    } else if (isKairo) {
      let swingAngle = -0.55;
      if (this.player.atkTimer > 0) {
        swingAngle = -1.2 + (1 - this.player.atkTimer / 0.25) * 2.5;
      }
      ctx.rotate(swingAngle);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-4, -3, 10, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(5, -5, 3, 10);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect(7, -4.5, 37, 9);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(8, -2, 34, 4);
    } else {
      const pulse = 6 + Math.sin(performance.now() * 0.01) * 1.8;
      ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
      ctx.beginPath();
      ctx.arc(12, -2, Math.max(0.1, pulse + 5), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(12, -2, Math.max(0.1, pulse), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12, -2, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (this.player.atkTimer > 0 && isKairo && this.player.weaponSlot === 1) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(14, -4 + bob, 48, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(14, -4 + bob, 48, -1.1, 1.1);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawCreativeHUD(now: number): void {
    const ctx = this.ctx;
    const theme = LEVEL_THEMES[this.currentLevel];
    const mins = String(Math.floor(this.timeLeft / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.timeLeft % 60)).padStart(2, '0');
    const timerLabel = getGravityTimerLabel(
      this.currentLevel,
      Boolean(this.boss?.active),
      this.gravCycleTimer,
      GRAV_CYCLE_PERIOD
    );

    // Responsive HUD scaling: clamp between 0.68x (mobile) and 1x (desktop >= 1024px)
    const hudScale = Math.max(0.68, Math.min(1, this.W / 1024));
    const s = hudScale;

    // Safe-area insets (CSS env() not available in canvas; approximate from viewport)
    // Use small margins so HUD doesn't clip near rounded corners or camera cutouts
    const safeL = 8 * s; // left safe margin
    const safeT = 8 * s; // top safe margin
    const safeR = 8 * s; // right safe margin

    ctx.save();
    ctx.scale(s, s); // Scale entire HUD

    // 1. Top-Left Fighter & Segmented HP / MEM Capsule
    const capsuleX = 14 + safeL;
    const capsuleY = 14 + safeT;
    const capsuleW = 338 * s;
    const capsuleH = 54 * s;

    ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
    ctx.strokeStyle = theme.platformTrim;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(capsuleX, capsuleY);
    ctx.lineTo(capsuleX + capsuleW, capsuleY);
    ctx.lineTo(capsuleX + capsuleW * 0.95, capsuleY + capsuleH);
    ctx.lineTo(capsuleX, capsuleY + capsuleH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `bold ${Math.round(11 * s)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.fillText(this.selectedFighter, capsuleX + 12 * s, capsuleY + 17 * s);

    const gravText = this.player.gravityDir === 1 ? 'GRAV: FLOOR ▼' : 'GRAV: CEILING ▲';
    ctx.fillStyle = this.player.gravityDir === 1 ? theme.accentColor : '#38bdf8';
    ctx.fillText(gravText, capsuleX + 116 * s, capsuleY + 17 * s);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `bold ${Math.round(9 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText('HP', capsuleX + 12 * s, capsuleY + 33 * s);
    const activeCells = Math.ceil((this.player.hp / this.player.maxHp) * 10);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i < activeCells ? (this.player.hp > 35 ? '#10b981' : '#ef4444') : 'rgba(255,255,255,0.1)';
      ctx.fillRect(capsuleX + 32 * s + i * 11 * s, capsuleY + 25 * s, 8 * s, 9 * s);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.fillText('MEM', capsuleX + 156 * s, capsuleY + 33 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(capsuleX + 180 * s, capsuleY + 25 * s, 118 * s, 9 * s);
    ctx.fillStyle = this.slowCooldown > 0 ? '#f43f5e' : '#38bdf8';
    ctx.fillRect(capsuleX + 180 * s, capsuleY + 25 * s, 118 * s * (this.player.mem / 100), 9 * s);

    ctx.fillStyle =
      this.boss?.active
        ? '#f43f5e'
        : this.currentLevel === 2
        ? '#34d399'
        : this.currentLevel === 3
        ? '#fb7185'
        : '#94a3b8';
    ctx.font = `bold ${Math.round(9.5 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText(timerLabel, capsuleX + 12 * s, capsuleY + 48 * s);

    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'right';
    ctx.fillText(`LVL 0${this.currentLevel}`, capsuleX + 314 * s, capsuleY + 48 * s);

    // 2. Top-Center Chronometer & Data Shards Capsule
    const cx = this.W / (2 * s); // account for scale
    const centerCapsuleY = 14 + safeT;
    const centerCapsuleW = 250 * s;
    const centerCapsuleH = 38 * s;

    ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
    ctx.strokeStyle = theme.ringSecondary;
    ctx.beginPath();
    ctx.moveTo(cx - centerCapsuleW / 2, centerCapsuleY);
    ctx.lineTo(cx + centerCapsuleW / 2, centerCapsuleY);
    ctx.lineTo(cx + centerCapsuleW * 0.44, centerCapsuleY + centerCapsuleH);
    ctx.lineTo(cx - centerCapsuleW * 0.44, centerCapsuleY + centerCapsuleH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `bold ${Math.round(14 * s)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`⏱ ${mins}:${secs}`, cx - 44 * s, centerCapsuleY + 24 * s);

    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`◆ ${CUR}${this.cash}`, cx + 52 * s, centerCapsuleY + 24 * s);

    // 3. Top-Right ? HELP, PAUSE & EXIT Action Buttons
    // Safe right margin: at least 16px, plus extra 40px on mobile (< 768px) for rounded corners / camera cutouts
    const safeRightMarginRaw = this.W < 768 ? 56 : 16;
    const safeRightMargin = safeRightMarginRaw * s;
    const rightX = this.W / s - safeRightMarginRaw; // Work in unscaled coordinates then apply scale
    const btnY = 16 + safeT;

    // Help button (36x34)
    const helpBtnW = 36 * s;
    const helpBtnH = 34 * s;
    const helpBtnX = rightX - helpBtnW / s - 95 - 114; // Position relative to pause + exit
    ctx.fillStyle = this.controlsPopupOpen ? 'rgba(56, 189, 248, 0.28)' : 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(helpBtnX * s, btnY, helpBtnW, helpBtnH);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `bold ${Math.round(13 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText('?', (helpBtnX + 18) * s, btnY + 22 * s);

    // Pause button (95x34)
    const pauseBtnW = 95 * s;
    const pauseBtnX = rightX - pauseBtnW / s - 114;
    ctx.fillStyle = this.isPaused ? 'rgba(245, 158, 11, 0.25)' : 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#f59e0b';
    ctx.strokeRect(pauseBtnX * s, btnY, pauseBtnW, helpBtnH);
    ctx.fillStyle = '#f59e0b';
    ctx.font = `bold ${Math.round(11 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText(this.isPaused ? '▶ RESUME' : '⏸ PAUSE', (pauseBtnX + 12) * s, btnY + 21 * s);

    // Exit button (114x34)
    const exitBtnW = 114 * s;
    const exitBtnX = rightX - exitBtnW / s;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.45)';
    ctx.strokeStyle = '#f43f5e';
    ctx.strokeRect(exitBtnX * s, btnY, exitBtnW, helpBtnH);
    ctx.fillStyle = '#fda4af';
    ctx.fillText('EXIT MENU', (exitBtnX + exitBtnW / s / 2) * s, btnY + 21 * s);

    // 4. 45-Second Gravity Inversion Flashing Warning Banner (Level 01 outside boss fight)
    if (
      shouldTickGravityTimer(this.currentLevel, Boolean(this.boss?.active), this.levelCleared) &&
      this.gravCycleTimer >= GRAV_CYCLE_PERIOD - 4.0
    ) {
      const rem = (GRAV_CYCLE_PERIOD - this.gravCycleTimer).toFixed(1);
      const flash = Math.sin(now * 0.025) > 0;
      ctx.fillStyle = flash ? 'rgba(245, 158, 11, 0.92)' : 'rgba(220, 38, 38, 0.92)';
      ctx.fillRect(cx - 220 * s, 62 * s, 440 * s, 34 * s);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * s;
      ctx.strokeRect(cx - 220 * s, 62 * s, 440 * s, 34 * s);
      ctx.fillStyle = '#090d16';
      ctx.font = `bold ${Math.round(12 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(`⚠ GRAVITY INVERSION IN ${rem}s — PREPARE FOR CEILING!`, cx, 83 * s);
    }

    ctx.restore();
  }

  private render(now: number): void {
    const ctx = this.ctx;
    const theme = LEVEL_THEMES[this.currentLevel];
    const slowMo = this.slowActive && !this.isPaused && !this.shopOpen;
    const frozen = this.shopOpen || this.isPaused;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';

    // Sky Backdrop unique to each level (smoothly rolls back to sunrise-cyan & gold on Level 03 UNDO)
    const sky = ctx.createLinearGradient(0, 0, 0, this.H);
    if (this.currentLevel === 3 && this.skyRestoreProgress > 0) {
      sky.addColorStop(0, lerpHexColor(theme.skyStops[0], RESTORED_SKY_STOPS[0], this.skyRestoreProgress));
      sky.addColorStop(0.5, lerpHexColor(theme.skyStops[1], RESTORED_SKY_STOPS[1], this.skyRestoreProgress));
      sky.addColorStop(1, lerpHexColor(theme.skyStops[2], RESTORED_SKY_STOPS[2], this.skyRestoreProgress));
    } else {
      sky.addColorStop(0, theme.skyStops[0]);
      sky.addColorStop(0.5, theme.skyStops[1]);
      sky.addColorStop(1, theme.skyStops[2]);
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.W, this.H);

    // Subtle parallax grid
    ctx.strokeStyle =
      this.currentLevel === 3 && this.skyRestoreProgress > 0.5
        ? 'rgba(255, 255, 255, 0.14)'
        : theme.gridColor;
    ctx.lineWidth = 1;
    for (let gx = -(this.camX * 0.2) % 80; gx < this.W; gx += 80) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, this.H);
      ctx.stroke();
    }

    // Parallax monoliths
    this.bgMonoliths.forEach((m) => {
      const mx = (((m.x - this.camX * m.speed) % (this.W + 300)) + (this.W + 300)) % (this.W + 300) - 100;
      ctx.save();
      ctx.translate(mx, m.y + Math.sin(now * 0.0015 + m.rot) * 12);
      ctx.strokeStyle = theme.monolithColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -m.size);
      ctx.lineTo(m.size * 0.8, m.size * 0.6);
      ctx.lineTo(-m.size * 0.8, m.size * 0.6);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    });

    // ===== MULTI-LAYERED COSMIC SINGULARITY GATES =====
    // Persistent portal particles stored on window to survive frames
    const pParts = getPortalParticles();

    // Level-specific cosmic anomaly / sun / singularity (transforms into warm rising sun when restored)
    const riftX = this.W * 0.76 - this.camX * 0.05;
    const riftY = this.H * 0.29;
    const portalTime = now * 0.001;

    // Deep void singularity core - absolute black with event horizon glow
    const singularityRadius = 80 + Math.sin(portalTime * 0.7) * 6;
    const coreGradient = ctx.createRadialGradient(riftX, riftY, 0, riftX, riftY, singularityRadius * 1.8);
    if (this.currentLevel === 3 && this.skyRestoreProgress > 0.4) {
      coreGradient.addColorStop(0, '#000000');
      coreGradient.addColorStop(0.1, '#050210');
      coreGradient.addColorStop(0.3, 'rgba(30, 10, 60, 0.8)');
      coreGradient.addColorStop(0.6, 'rgba(254, 240, 138, 0.5)');
      coreGradient.addColorStop(1, 'rgba(56, 189, 248, 0)');
    } else {
      coreGradient.addColorStop(0, '#000000');
      coreGradient.addColorStop(0.15, theme.anomalyCore);
      coreGradient.addColorStop(0.45, theme.anomalyMid);
      coreGradient.addColorStop(1, theme.anomalyOuter);
    }
    ctx.fillStyle = coreGradient;
    ctx.beginPath();
    ctx.arc(riftX, riftY, Math.max(0.1, singularityRadius * 1.8), 0, Math.PI * 2);
    ctx.fill();

    // Spiraling energy arms (3 arms rotating)
    for (let arm = 0; arm < 3; arm++) {
      ctx.save();
      ctx.translate(riftX, riftY);
      const armSpeed = this.currentLevel === 2 ? 0.4 : this.currentLevel === 3 ? 0.6 : 0.5;
      const armDir = arm % 2 === 0 ? 1 : -1;
      ctx.rotate(portalTime * armSpeed * armDir + arm * 2.094);
      const armGrad = ctx.createLinearGradient(0, 0, 200, 0);
      const c1 = this.currentLevel === 2 ? '52,211,153' : this.currentLevel === 3 ? '244,63,94' : '56,189,248';
      const c2 = this.currentLevel === 2 ? '250,204,21' : this.currentLevel === 3 ? '168,85,247' : '244,63,94';
      armGrad.addColorStop(0, 'rgba(' + c1 + ',0)');
      armGrad.addColorStop(0.3, 'rgba(' + c1 + ',0.7)');
      armGrad.addColorStop(0.7, 'rgba(' + c2 + ',0.4)');
      armGrad.addColorStop(1, 'rgba(' + c1 + ',0)');
      ctx.strokeStyle = armGrad;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(85, 0);
      ctx.bezierCurveTo(120, -35 * Math.sin(portalTime * 2), 160, 35 * Math.cos(portalTime * 2), 200, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Rotating cyber-runes orbiting the singularity (inner ring)
    const innerRuneCount = 8;
    const innerOrbitRadius = 105;
    for (let r = 0; r < innerRuneCount; r++) {
      const angle = portalTime * 1.5 + (r / innerRuneCount) * Math.PI * 2;
      const rx = riftX + Math.cos(angle) * innerOrbitRadius;
      const ry = riftY + Math.sin(angle) * innerOrbitRadius;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(angle + Math.PI / 2);
      const runes = ['◈', '◆', '◇', '◆', '◈', '◇', '◆', '◈'];
      ctx.fillStyle = `rgba(56, 189, 248, ${0.6 + Math.sin(portalTime * 4 + r) * 0.3})`;
      ctx.font = 'bold 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(runes[r % runes.length], 0, 0);
      ctx.restore();
    }

    // Outer rotating cyber-runes (counter-rotating)
    const outerRuneCount = 12;
    const outerOrbitRadius = 155;
    for (let r = 0; r < outerRuneCount; r++) {
      const angle = -portalTime * 0.9 + (r / outerRuneCount) * Math.PI * 2;
      const rx = riftX + Math.cos(angle) * outerOrbitRadius;
      const ry = riftY + Math.sin(angle) * outerOrbitRadius;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(angle + Math.PI / 2 + Math.PI / 4);
      const outerRunes = ['▲', '▼', '●', '■', '▲', '▼', '●', '■', '▲', '▼', '●', '■'];
      ctx.fillStyle = `rgba(168, 85, 247, ${0.5 + Math.sin(portalTime * 3 + r * 2) * 0.3})`;
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(outerRunes[r % outerRunes.length], 0, 0);
      ctx.restore();
    }

    // Event horizon ring - intense energy boundary
    const horizonPulse = 1 + Math.sin(portalTime * 3) * 0.08;
    ctx.save();
    ctx.translate(riftX, riftY);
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
    pParts.forEach((p: PortalParticle, i: number) => {
      p.angle += p.speed * 0.016 * (p.radius / 150);
      p.radius += p.drift * 0.016 * 30;
      p.life -= 0.016 * 0.3;
      const px = riftX + Math.cos(p.angle) * p.radius;
      const py = riftY + Math.sin(p.angle) * p.radius;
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

    // Central core glow
    ctx.fillStyle =
      this.currentLevel === 3 && this.skyRestoreProgress > 0.4
        ? '#fef9c3'
        : this.currentLevel === 2
        ? '#0b251b'
        : '#05030d';
    ctx.beginPath();
    ctx.arc(riftX, riftY, 50, 0, Math.PI * 2);
    ctx.fill();

    // ================= WORLD CAMERA (smooth zoom, imageSmoothingEnabled=false) =================
    ctx.save();
    ctx.imageSmoothingEnabled = false; // Razor-sharp pixel rendering
    if (this.shake > 0.4 && !frozen) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    // Ending reunion (dialogue/reunion) frames the whole duo at zoom 1.0
    this.finaleZoom +=
      ((this.finalePhase === 'dialogue' || this.finalePhase === 'reunion' ? 1.0 : CAMERA_ZOOM) - this.finaleZoom) * 0.1;
    const effectiveZoom = this.finaleZoom;
    ctx.translate(this.W * 0.5, this.H * 0.5);
    ctx.scale(effectiveZoom, effectiveZoom);
    ctx.translate(-this.W * 0.5 - this.camX, -this.H * 0.5 - this.camY);

    // Ending reunion: rich midnight-blue/indigo lower horizon so characters' true colors pop (no white washout)
    if (this.finalePhase === 'dialogue' || this.finalePhase === 'reunion') {
      const floorY = this.getArenaFloorY();
      const horizon = ctx.createLinearGradient(0, floorY - 320, 0, floorY + 40);
      horizon.addColorStop(0, 'rgba(11, 17, 32, 0)');
      horizon.addColorStop(0.55, 'rgba(11, 17, 32, 0.6)');
      horizon.addColorStop(1, 'rgba(11, 17, 32, 0.92)');
      ctx.fillStyle = horizon;
      ctx.fillRect(this.camX, floorY - 320, this.W / effectiveZoom + 2, 360);
      // Solid glowing cyber-platform floor deck clearly visible in the lower screen
      const deckGrad = ctx.createLinearGradient(0, floorY, 0, floorY + FLOOR_HEIGHT);
      deckGrad.addColorStop(0, '#101b36');
      deckGrad.addColorStop(0.35, '#0b1120');
      deckGrad.addColorStop(1, '#060a16');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(this.camX, floorY, this.W / effectiveZoom + 2, FLOOR_HEIGHT);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.fillRect(this.camX, floorY, this.W / effectiveZoom + 2, 2);
      const glow = ctx.createLinearGradient(0, floorY, 0, floorY + 26);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(this.camX, floorY, this.W / effectiveZoom + 2, 26);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
      for (let sx = Math.floor(this.camX / 40) * 40; sx < this.camX + this.W / effectiveZoom; sx += 40) {
        ctx.fillRect(sx, floorY + 8, 18, 3);
      }
    }

    // Platforms
    this.platforms.concat(this.movingPlats).forEach((pl) => {
      ctx.fillStyle = theme.platformFill;
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.strokeStyle = theme.platformStripe;
      ctx.lineWidth = 1;
      for (let sx = pl.x + 12; sx < pl.x + pl.w - 10; sx += 28) {
        ctx.beginPath();
        ctx.moveTo(sx, pl.y + 6);
        ctx.lineTo(sx + 10, pl.y + pl.h - 6);
        ctx.stroke();
      }
      ctx.fillStyle = 'vx' in pl ? theme.movingTrim : theme.platformTrim;
      if (pl.side === 'floor' || pl.side === 'mid') ctx.fillRect(pl.x, pl.y, pl.w, 3);
      if (pl.side === 'ceil') ctx.fillRect(pl.x, pl.y + pl.h - 3, pl.w, 3);
    });

    // Hazards
    this.hazards.forEach((hz) => {
      ctx.fillStyle = theme.hazardColor;
      ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(hz.x + 4, hz.y + 2, hz.w - 8, 3);
    });

    // Chrono-Laser Grids with floating emitter pylon caps for open-sky Levels 2 & 3
    const tSec = performance.now() / 1000;
    this.chronoLasers.forEach((cl) => {
      const cycle = (tSec + cl.phase) % cl.period;
      const active = cycle < cl.period * 0.45;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = active ? '#f43f5e' : '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.fillRect(cl.x - 8, cl.y - 4, cl.w + 16, 16);
      ctx.strokeRect(cl.x - 8, cl.y - 4, cl.w + 16, 16);
      ctx.fillRect(cl.x - 8, cl.y + cl.h - 12, cl.w + 16, 16);
      ctx.strokeRect(cl.x - 8, cl.y + cl.h - 12, cl.w + 16, 16);
      // Glowing emitter lens dots
      ctx.fillStyle = active ? '#f43f5e' : '#fbbf24';
      ctx.fillRect(cl.x + 5, cl.y + 8, cl.w - 10, 4);
      ctx.fillRect(cl.x + 5, cl.y + cl.h - 12, cl.w - 10, 4);
      if (active) {
        ctx.fillStyle = slowMo ? 'rgba(251, 191, 36, 0.25)' : 'rgba(244, 63, 94, 0.72)';
        ctx.fillRect(cl.x + 2, cl.y + 12, cl.w - 4, cl.h - 24);
        ctx.fillStyle = slowMo ? '#fde68a' : '#ffffff';
        ctx.fillRect(cl.x + 7, cl.y + 12, 4, cl.h - 24);
      } else {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
        ctx.setLineDash([8, 10]);
        ctx.beginPath();
        ctx.moveTo(cl.x + cl.w / 2, cl.y + 12);
        ctx.lineTo(cl.x + cl.w / 2, cl.y + cl.h - 12);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Holo Bridges
    this.holoBridges.forEach((hb) => {
      ctx.save();
      ctx.strokeStyle = theme.platformTrim;
      ctx.fillStyle = slowMo ? 'rgba(56, 189, 248, 0.45)' : 'rgba(56, 189, 248, 0.14)';
      if (!slowMo) ctx.setLineDash([12, 8]);
      ctx.lineWidth = 2;
      ctx.fillRect(hb.x, hb.y, hb.w, hb.h);
      ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
      ctx.restore();
    });

    // Gravity Flip Diamonds
    this.gravNodes.forEach((n) => {
      const col = n.dir === -1 ? '#38bdf8' : '#f59e0b';
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();
      ctx.fillStyle = col;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(n.dir === -1 ? '▲' : '▼', n.x, n.y + 4);
    });

    // Weapon Forge Kiosks
    this.shopStations.forEach((s) => {
      const near =
        Math.abs(this.player.x + this.player.w / 2 - s.x) < 95 &&
        Math.abs(this.player.y + this.player.h / 2 - s.y) < 105;
      const primary = near ? '#facc15' : '#a855f7';
      const baseY = s.y + 42;

      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.x - 46, baseY);
      ctx.lineTo(s.x - 32, baseY - 24);
      ctx.lineTo(s.x + 32, baseY - 24);
      ctx.lineTo(s.x + 46, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const beam = ctx.createLinearGradient(0, baseY - 96, 0, baseY - 24);
      beam.addColorStop(0, 'rgba(168, 85, 247, 0)');
      beam.addColorStop(1, near ? 'rgba(250, 204, 21, 0.38)' : 'rgba(168, 85, 247, 0.28)');
      ctx.fillStyle = beam;
      ctx.fillRect(s.x - 28, baseY - 96, 56, 72);

      const floatY = baseY - 56 + Math.sin(now * 0.004) * 4;
      ctx.save();
      ctx.translate(s.x, floatY);
      ctx.rotate(now * 0.002);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = primary;
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.restore();

      ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
      ctx.fillRect(s.x - 54, baseY - 116, 108, 22);
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(s.x - 54, baseY - 116, 108, 22);
      ctx.fillStyle = primary;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ FORGE ⚡', s.x, baseY - 101);

      if (near) {
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('[PRESS E TO SHOP]', s.x, baseY - 124);
      }
      ctx.restore();
    });

    // Checkpoints
    this.checkpoints.forEach((cp) => {
      const col = cp.active ? '#10b981' : '#64748b';
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cp.x - 16, cp.y - 6, 32, 6);
      if (cp.active) {
        const beam = ctx.createLinearGradient(0, cp.y - 65, 0, cp.y);
        beam.addColorStop(0, 'rgba(16, 185, 129, 0)');
        beam.addColorStop(1, 'rgba(16, 185, 129, 0.45)');
        ctx.fillStyle = beam;
        ctx.fillRect(cp.x - 10, cp.y - 65, 20, 60);
      }
      ctx.save();
      ctx.translate(cp.x, cp.y - 34 + Math.sin(now * 0.005) * 4);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = col;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    });

    // Data Shards (fast crisp layered glow without expensive shadowBlur)
    this.dataShards.forEach((c) => {
      if (c.taken) return;
      const bobY = c.y + Math.sin(now * 0.005 + c.x * 0.03) * 4;
      ctx.save();
      ctx.translate(c.x, bobY);
      ctx.rotate(now * 0.003 + c.x);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    });

    // Mobs & Boss
    this.drawDrones(now);
    this.drawBoss(now);

    // Projectiles
    this.projectiles.forEach((b) => {
      if (b.type === 'rail') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.fillRect(b.x - 32, b.y - 7, 64, 14);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(b.x - 28, b.y - 4, 56, 8);
      } else {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.32)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    this.enemyShots.forEach((es) => {
      const col = es.color ?? '#f43f5e';
      const r = es.radius ?? 6;
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(es.x, es.y, Math.max(0.1, r + 4), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(es.x, es.y, Math.max(0.1, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(es.x, es.y, Math.max(2.2, r * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    this.particles.forEach((pt) => {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    });

    this.floatTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });

    this.drawFighter();

    // Cosmic Singularity Reunion Portal & restored partner during Level 03 Undo finale
    if (this.finalePhase === 'portal' || this.finalePhase === 'dialogue' || this.finalePhase === 'reunion') {
      const floorY = this.getArenaFloorY();
      const portalX = this.player.x + 178;
      const portalY = floorY - 62;
      const emergeT =
        this.finalePhase === 'portal'
          ? Math.max(0, Math.min(1, (this.portalProgress - 0.2) / 0.72))
          : 1;
      const openScale =
        this.finalePhase === 'portal'
          ? Math.min(1, this.portalProgress / 0.28)
          : 0.92 + Math.sin(now * 0.004) * 0.04;

      const portalTime = now * 0.001;

      // ===== COSMIC SINGULARITY PORTAL =====
      // Deep void singularity core
      const singularityRadius = 70 + Math.sin(portalTime * 0.7) * 5;
      const coreGradient = ctx.createRadialGradient(portalX, portalY, 0, portalX, portalY, singularityRadius * 1.8);
      coreGradient.addColorStop(0, '#000000');
      coreGradient.addColorStop(0.1, '#050210');
      coreGradient.addColorStop(0.3, 'rgba(30, 10, 60, 0.8)');
      coreGradient.addColorStop(0.6, 'rgba(254, 240, 138, 0.5)');
      coreGradient.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(portalX, portalY, Math.max(0.1, singularityRadius * 1.8 * openScale), 0, Math.PI * 2);
      ctx.fill();

      // Spiraling energy arms (3 arms rotating)
      for (let arm = 0; arm < 3; arm++) {
        ctx.save();
        ctx.translate(portalX, portalY);
        ctx.scale(openScale, openScale);
        ctx.rotate(portalTime * 0.6 * (arm % 2 === 0 ? 1 : -1) + arm * 2.094);
        const armGrad = ctx.createLinearGradient(0, 0, 180, 0);
        armGrad.addColorStop(0, 'rgba(56,189,248,0)');
        armGrad.addColorStop(0.3, 'rgba(56,189,248,0.7)');
        armGrad.addColorStop(0.7, 'rgba(168,85,247,0.4)');
        armGrad.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.strokeStyle = armGrad;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(80, 0);
        ctx.bezierCurveTo(110, -30 * Math.sin(portalTime * 2), 150, 30 * Math.cos(portalTime * 2), 180, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Inner rotating cyber-runes
      const innerRuneCount = 8;
      const innerOrbitRadius = 95;
      for (let r = 0; r < innerRuneCount; r++) {
        const angle = portalTime * 1.5 + (r / innerRuneCount) * Math.PI * 2;
        const rx = portalX + Math.cos(angle) * innerOrbitRadius * openScale;
        const ry = portalY + Math.sin(angle) * innerOrbitRadius * openScale;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(angle + Math.PI / 2);
        const runes = ['◈', '◆', '◇', '◆', '◈', '◇', '◆', '◈'];
        ctx.fillStyle = `rgba(56, 189, 248, ${0.6 + Math.sin(portalTime * 4 + r) * 0.3})`;
        ctx.font = 'bold 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(runes[r % runes.length], 0, 0);
        ctx.restore();
      }

      // Outer rotating cyber-runes (counter-rotating)
      const outerRuneCount = 10;
      const outerOrbitRadius = 140;
      for (let r = 0; r < outerRuneCount; r++) {
        const angle = -portalTime * 0.9 + (r / outerRuneCount) * Math.PI * 2;
        const rx = portalX + Math.cos(angle) * outerOrbitRadius * openScale;
        const ry = portalY + Math.sin(angle) * outerOrbitRadius * openScale;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(angle + Math.PI / 2 + Math.PI / 4);
        const outerRunes = ['▲', '▼', '●', '■', '▲', '▼', '●', '■', '▲', '▼'];
        ctx.fillStyle = `rgba(168, 85, 247, ${0.5 + Math.sin(portalTime * 3 + r * 2) * 0.3})`;
        ctx.font = '12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(outerRunes[r % outerRunes.length], 0, 0);
        ctx.restore();
      }

      // Event horizon ring - intense energy boundary
      const horizonPulse = 1 + Math.sin(portalTime * 3) * 0.08;
      ctx.save();
      ctx.translate(portalX, portalY);
      ctx.scale(openScale, openScale);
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

      // Accretion disk particles
      const rpParts = getReunionPortalParticles();
      if (rpParts.length < 40 && Math.random() < 0.6) {
        const ang = Math.random() * Math.PI * 2;
        const rad = singularityRadius * 1.1 + Math.random() * 50;
        rpParts.push({
          angle: ang,
          radius: rad,
          speed: 0.8 + Math.random() * 1.2,
          drift: -0.4 - Math.random() * 1.0,
          size: 1.5 + Math.random() * 2,
          hue: Math.random() < 0.5 ? 199 : 278,
          life: 1,
        });
      }
      rpParts.forEach((p: PortalParticle, i: number) => {
        p.angle += p.speed * 0.016 * (p.radius / 130);
        p.radius += p.drift * 0.016 * 25;
        p.life -= 0.016 * 0.3;
        const px = portalX + Math.cos(p.angle) * p.radius * openScale;
        const py = portalY + Math.sin(p.angle) * p.radius * openScale;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = `hsla(${p.hue}, 90%, 65%, ${0.8 * p.life})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.1, p.size * p.life), 0, Math.PI * 2);
        ctx.fill();
      });
      for (let i = rpParts.length - 1; i >= 0; i--) {
        if (rpParts[i].life <= 0 || rpParts[i].radius < singularityRadius * 0.5) {
          rpParts.splice(i, 1);
        }
      }
      ctx.globalAlpha = 1;

      // Central core glow
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(portalX, portalY, Math.max(0.1, 45 * openScale), 0, Math.PI * 2);
      ctx.fill();

      // Restored partner emerging smoothly from portal and standing beside player
      if (emergeT > 0.02) {
        const partnerX = portalX + (this.player.x + 102 - portalX) * (1 - Math.pow(1 - emergeT, 2.2));
        const fallbackFighter = getFallbackPartnerFighter(this.selectedFighter);
        const pImg =
          this.hasCustomDeletedSprite && this.deletedPlayerImg.complete && this.deletedPlayerImg.naturalWidth > 0
            ? this.deletedPlayerImg
            : fallbackFighter === 'KAIRO-404'
            ? this.kairoImg
            : this.vexImg;

        if (pImg.complete && pImg.naturalWidth > 0) {
          const sx = this.hasCustomDeletedSprite ? pImg.naturalWidth * DELETED_PLAYER_CROP.sx : 0;
          const sy = this.hasCustomDeletedSprite ? pImg.naturalHeight * DELETED_PLAYER_CROP.sy : 0;
          const sw = this.hasCustomDeletedSprite
            ? pImg.naturalWidth * DELETED_PLAYER_CROP.sw
            : pImg.naturalWidth;
          const sh = this.hasCustomDeletedSprite
            ? pImg.naturalHeight * DELETED_PLAYER_CROP.sh
            : pImg.naturalHeight * 0.96;
          const scaleIn = 0.35 + 0.65 * emergeT;
          const { drawW, drawH } = computeSpriteDrawSize(sw, sh, 98 * scaleIn);
          const walkBob = this.finalePhase === 'portal' && emergeT < 0.98 ? Math.abs(Math.sin(now * 0.015)) * 5 : Math.sin(now * 0.004) * 3;
          ctx.save();
          ctx.globalAlpha = Math.min(1, emergeT * 1.4);
          const halo = ctx.createRadialGradient(
            partnerX,
            floorY - drawH / 2,
            8,
            partnerX,
            floorY - drawH / 2,
            58
          );
          halo.addColorStop(0, 'rgba(254, 240, 138, 0.52)');
          halo.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(partnerX, floorY - drawH / 2, 58, 0, Math.PI * 2);
          ctx.fill();

          // Stripped-canvas source-over keeps UNIT-00's true colors vivid (zero white washout)
          const strip = this.hasCustomDeletedSprite
            ? this.deletedStrip
            : fallbackFighter === 'KAIRO-404'
            ? this.kairoStrip
            : this.vexStrip;
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          if (strip) {
            const rsx = sx;
            const rsy = sy;
            ctx.drawImage(strip, rsx, rsy, sw, sh, partnerX - drawW / 2, floorY - drawH - walkBob, drawW, drawH);
          } else {
            ctx.globalCompositeOperation = 'screen';
            ctx.drawImage(pImg, sx, sy, sw, sh, partnerX - drawW / 2, floorY - drawH - walkBob, drawW, drawH);
            ctx.drawImage(pImg, sx, sy, sw, sh, partnerX - drawW / 2, floorY - drawH - walkBob, drawW, drawH);
          }
          ctx.restore();
        }
      }
    }

    ctx.restore(); // end world camera

    // Death respawn flash overlay
    if (this.deathFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(220, 38, 38, ${(this.deathFlash * 0.55).toFixed(2)})`;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.restore();
    }

    // Slow-Mo subtle vignette
    if (slowMo) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, this.W, this.H);
      ctx.restore();
    }

    // Screen-Space HUD
    this.drawCreativeHUD(now);

    // Top-Left Tactical Weapon Loadout HUD (2 weapons, clickable!)
    const wx = 14;
    const wy = 82;
    const ww = 285;
    const wh = 76;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.86)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeRect(wx, wy, ww, wh);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('Primary Weapon:', wx + 10, wy + 15);

    const sigLabel = this.selectedFighter === 'KAIRO-404' ? '1 Plasma Katana' : '1 Singularity Orb';
    const railLabel = this.player.railgunUnlocked ? '2 Orbit Railgun' : `2 Orbit Railgun (${CUR}50)`;

    const loadout: { slot: 1 | 2; name: string; unlocked: boolean; type: 'sig' | 'rail' }[] = [
      { slot: 1, name: sigLabel, unlocked: true, type: 'sig' },
      { slot: 2, name: railLabel, unlocked: this.player.railgunUnlocked, type: 'rail' },
    ];

    loadout.forEach((w, idx) => {
      const rowY = wy + 34 + idx * 24;
      const isEquipped = this.player.weaponSlot === w.slot;
      ctx.save();
      ctx.translate(wx + 12, rowY - 6);
      ctx.fillStyle = isEquipped ? '#4ade80' : w.unlocked ? '#94a3b8' : '#475569';
      if (w.type === 'sig') {
        ctx.fillRect(0, 2, 7, 3);
        ctx.fillRect(7, 0, 2, 7);
        ctx.fillRect(9, 2, 18, 2);
      } else {
        ctx.fillRect(0, 2, 28, 3);
        ctx.fillRect(4, 5, 5, 4);
        ctx.fillRect(10, 0, 8, 2);
      }
      ctx.restore();

      ctx.fillStyle = isEquipped ? '#4ade80' : w.unlocked ? '#f8fafc' : '#64748b';
      ctx.font = isEquipped ? 'bold 11px "JetBrains Mono", monospace' : '11px "JetBrains Mono", monospace';
      ctx.fillText(w.name + (isEquipped ? ' [EQUIPPED]' : ''), wx + 46, rowY);
    });

    // Weapon Forge Shop Modal (2 weapons)
    if (this.shopOpen) {
      const sigName = this.selectedFighter === 'KAIRO-404' ? 'PLASMA KATANA' : 'SINGULARITY ORB';
      const boxW = 460;
      const boxH = 194;
      const bx = this.W / 2 - boxW / 2;
      const by = this.H / 2 - boxH / 2;

      ctx.fillStyle = 'rgba(10, 14, 26, 0.96)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`SECTOR-404 WEAPON FORGE  (SHARDS: ${CUR}${this.cash})`, this.W / 2, by + 32);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText('Click an item or press [1] [2] · Press [E] or [ESC] to close', this.W / 2, by + 48);

      const s1 = this.player.weaponSlot === 1 ? 'EQUIPPED' : 'EQUIP';
      const s2 = this.player.railgunUnlocked
        ? this.player.weaponSlot === 2
          ? 'EQUIPPED'
          : 'EQUIP'
        : `UNLOCK ${CUR}50`;

      const items = [
        { slot: 1, title: ` [1] ${sigName}`, desc: 'Signature Fighter Weapon', status: s1, col: '#38bdf8' },
        { slot: 2, title: ' [2] ORBIT RAILGUN', desc: 'Piercing Hyper-Laser + Recoil Boost', status: s2, col: '#facc15' },
      ];
      items.forEach((it, idx) => {
        const ry = by + 62 + idx * 58;
        ctx.fillStyle = this.player.weaponSlot === it.slot ? 'rgba(56, 189, 248, 0.16)' : 'rgba(30, 41, 59, 0.6)';
        ctx.fillRect(bx + 20, ry, boxW - 40, 48);
        ctx.strokeStyle = it.col;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx + 20, ry, boxW - 40, 48);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillText(it.title, bx + 32, ry + 20);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(it.desc, bx + 32, ry + 36);
        ctx.textAlign = 'right';
        ctx.fillStyle = it.col;
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillText(it.status, bx + boxW - 32, ry + 28);
      });
    }

    // Pause Menu
    if (this.isPaused) {
      const pw = 264;
      const ph = 204;
      const px = this.W - pw - 16;
      const py = 60;
      ctx.fillStyle = 'rgba(13, 19, 36, 0.96)';
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, pw, ph);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SYSTEM PAUSED', px + pw / 2, py + 28);

      const btns = [
        { label: '▶ RESUME', y: py + 48, col: '#10b981' },
        { label: '↻ RESTART LEVEL', y: py + 98, col: '#f59e0b' },
        { label: '✕ EXIT TO MENU', y: py + 148, col: '#f43f5e' },
      ];
      btns.forEach((b) => {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
        ctx.fillRect(px + 18, b.y, pw - 36, 40);
        ctx.strokeStyle = b.col;
        ctx.strokeRect(px + 18, b.y, pw - 36, 40);
        ctx.fillStyle = b.col;
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillText(b.label, px + pw / 2, b.y + 24);
      });
    }

    // Boss HP Bar & Bold Centered "BOSS FIGHT NOW!" Banner
    if (this.boss && this.boss.active && this.boss.hp > 0) {
      const bw = Math.min(440, this.W * 0.5);
      const bx = (this.W - bw) / 2;
      ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
      ctx.fillRect(bx, 74, bw, 22);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx + 2, 76, (bw - 4) * Math.max(0, this.boss.hp / this.boss.maxHp), 18);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, 74, bw, 22);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${this.boss.name}  //  ${Math.ceil(this.boss.hp)} HP`, this.W / 2, 89);

      if (this.boss.bannerTimer > 0) {
        const alpha = Math.min(1, this.boss.bannerTimer * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        const banW = Math.min(540, this.W - 40);
        ctx.fillStyle = 'rgba(127, 29, 29, 0.95)';
        ctx.fillRect(this.W / 2 - banW / 2, this.H * 0.34, banW, 60);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.strokeRect(this.W / 2 - banW / 2, this.H * 0.34, banW, 60);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 20px "JetBrains Mono", monospace';
        ctx.fillText(`⚠ BOSS FIGHT NOW: ${this.boss.name} ⚠`, this.W / 2, this.H * 0.34 + 37);
        ctx.restore();
      }
    }

    // High-Contrast [ ▶ CONTINUE · X/6 ] pill during the Level 03 reunion dialogue
    if (this.finalePhase === 'dialogue') {
      const total = getReunionDialogue(this.selectedFighter).length;
      const label = `[ ▶ CONTINUE · ${Math.min(this.dialogueIndex + 1, total)}/${total} ]`;
      ctx.font = 'bold 15px "JetBrains Mono", monospace';
      const textW = ctx.measureText(label).width;
      const pillW = textW + 48;
      const pillH = 46;
      const pillX = this.W / 2 - pillW / 2;
      const pillY = this.H - pillH - 26;
      const pulse = 0.72 + Math.sin(now * 0.006) * 0.28;
      ctx.save();
      // Dark obsidian fill + glowing gold border, unmistakable on desktop & mobile
      ctx.fillStyle = 'rgba(9, 13, 22, 0.95)';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, 23);
      else ctx.rect(pillX, pillY, pillW, pillH);
      ctx.fill();
      ctx.stroke();
      // Soft gold glow ring pulsing behind the border
      ctx.globalAlpha = 0.35 * pulse;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 6;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(pillX - 3, pillY - 3, pillW + 6, pillH + 6, 26);
      else ctx.rect(pillX - 3, pillY - 3, pillW + 6, pillH + 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Crisp bold gold label
      ctx.fillStyle = '#facc15';
      ctx.textAlign = 'center';
      ctx.fillText(label, this.W / 2, pillY + 30);
      ctx.restore();
      this.continuePillRect = { x: pillX, y: pillY, w: pillW, h: pillH };
    } else {
      this.continuePillRect = null;
    }

    // Level Cleared Banner (Levels 01 & 02; Level 03 uses UndoFinale React overlay)
    if (this.levelCleared && this.finalePhase === 'none') {
      const meta = getLevelMeta(this.currentLevel);
      const titleTxt =
        this.currentLevel < 3
          ? `${meta.clearLabel} CLEARED!`
          : 'ALL 3 LEVELS CLEARED — CAMPAIGN COMPLETE!';
      const subTxt =
        this.currentLevel < 3
          ? 'Press [N] for Next Level  ·  [R] Replay'
          : `Difficulty ${this.difficulty.toFixed(2)}x  ·  Press [N] to Loop Campaign`;
      ctx.fillStyle = 'rgba(9, 13, 22, 0.94)';
      ctx.fillRect(this.W / 2 - 255, this.H / 2 - 70, 510, 140);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(this.W / 2 - 255, this.H / 2 - 70, 510, 140);
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(titleTxt, this.W / 2, this.H / 2 - 18);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillText(subTxt, this.W / 2, this.H / 2 + 20);
    }

    // Split-Window Cinema Shutter Transition
    if (this.shutterTimer < 1.3) {
      const p = Math.min(1, this.shutterTimer / 1.3);
      const ease = 1 - Math.pow(1 - p, 3);
      const sh = (this.H / 2) * (1 - ease);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.W, sh);
      ctx.fillRect(0, this.H - sh, this.W, sh);
    }

    // Big Center Level Banner (matches Level 01, 02, and 03 dynamically!)
    if (this.shutterTimer >= 1.2 && this.bannerTimer < 2.0) {
      const meta = getLevelMeta(this.currentLevel);
      const t = this.bannerTimer / 2.0;
      const alpha = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1;
      const liftY = t > 0.55 ? ((t - 0.55) / 0.45) * -18 : 0;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = meta.accentColor;
      ctx.font = 'bold 15px "JetBrains Mono", monospace';
      ctx.fillText(meta.subtitle, this.W / 2, this.H * 0.36 + liftY);
      ctx.font = 'bold 46px "JetBrains Mono", monospace';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(meta.title, this.W / 2, this.H * 0.44 + liftY);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(meta.title, this.W / 2, this.H * 0.44 + liftY);
      ctx.restore();
    }
  }
}
