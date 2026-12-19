export type FighterId = 'KAIRO-404' | 'VEX-01';
export type StarSpeed = 'Cruise' | 'Hyper' | 'Still';
export type EnemySpriteKey = 'warden' | 'stalker' | 'seraph' | 'phantom' | 'nullBoss';
export type LevelNumber = 1 | 2 | 3;
export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';
export type AppAct = 'boot' | 'story' | 'splash' | 'title' | 'arena';
export type FinalePhase = 'none' | 'prompt' | 'flash' | 'portal' | 'dialogue' | 'reunion';
export type TouchControlsMode = 'Auto' | 'On' | 'Off';

export interface ArenaHudState {
  nearForge: boolean;
  slowActive: boolean;
  controlsPopupOpen: boolean;
  shopOpen: boolean;
  isPaused: boolean;
}

export interface FinaleSnapshot {
  phase: FinalePhase;
  cash: number;
  fighter: FighterId;
  difficulty: number;
  flashProgress: number; // 0..1 across 2.5s flash
  portalProgress: number; // 0..1 across portal emerge animation
  dialogueIndex: number; // active index in reunion dialogue
}

export interface GameSettings {
  audioOn: boolean;
  volume: number; // 0..1
  crtOn: boolean;
  starSpeed: StarSpeed;
  touchControls: TouchControlsMode;
}

export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  side: 'floor' | 'ceil' | 'mid';
}

export interface MovingPlatform extends Platform {
  vx: number;
  minX: number;
  maxX: number;
}

export interface HoloBridge {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Hazard {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GravNode {
  x: number;
  y: number;
  dir: 1 | -1;
  cd: number;
}

export interface Checkpoint {
  x: number;
  y: number;
  active: boolean;
  name: string;
}

export interface ShopStation {
  x: number;
  y: number;
  label: string;
}

export interface DataShard {
  x: number;
  y: number;
  taken: boolean;
}

export interface ChronoLaser {
  x: number;
  y: number;
  w: number;
  h: number;
  period: number;
  phase: number;
}

export interface EnemyMob {
  x: number;
  y: number;
  baseY: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  minX: number;
  maxX: number;
  hp: number;
  maxHp: number;
  onCeil?: boolean;
  spriteKey?: 'stalker' | 'phantom';
  fireCd?: number;
  pounceCd?: number;
  pouncing?: boolean;
  blinkCd?: number;
  blinkFlash?: number;
}

export interface BossEntity {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
  spriteKey: 'warden' | 'seraph' | 'nullBoss';
  hp: number;
  maxHp: number;
  vx: number;
  minX: number;
  maxX: number;
  laserTimer: number;
  laserActive: number;
  laserY: number;
  laserWarn?: number;
  attackPhase?: number;
  active: boolean;
  bannerTimer: number;
}

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  gravityDir: 1 | -1;
  grounded: boolean;
  coyote: number;
  jumpBuffer: number;
  stridePhase: number;
  dashTimer: number;
  dashCooldown: number;
  atkTimer: number;
  invulnTimer: number;
  weaponSlot: 1 | 2;
  railgunUnlocked: boolean;
  hp: number;
  maxHp: number;
  mem: number;
  checkpointX: number;
  checkpointY: number;
  checkpointGrav: 1 | -1;
  ghosts: { x: number; y: number; life: number }[];
}

export interface Projectile {
  type: 'orb' | 'rail';
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  life: number;
}

export interface EnemyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  color?: string;
  radius?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export interface FloatText {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
}

export interface BgMonolith {
  x: number;
  y: number;
  size: number;
  speed: number;
  rot: number;
}

export interface LevelTheme {
  level: LevelNumber;
  subtitle: string;
  title: string;
  clearLabel: string;
  bossName: string;
  bossKey: 'warden' | 'seraph' | 'nullBoss';
  skyStops: [string, string, string];
  gridColor: string;
  monolithColor: string;
  anomalyCore: string;
  anomalyMid: string;
  anomalyOuter: string;
  ringPrimary: string;
  ringSecondary: string;
  platformFill: string;
  platformStripe: string;
  platformTrim: string;
  movingTrim: string;
  accentColor: string;
  hazardColor: string;
}
