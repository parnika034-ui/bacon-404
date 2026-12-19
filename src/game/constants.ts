import type { EnemySpriteKey, LevelNumber, LevelTheme } from './types';

export const ASSETS = {
  kairoSprite: '/assets/aistudio/bacon_sprite_e9d033ca.jpg',
  vexSprite: '/assets/aistudio/guest_sprite_0b31d2cb.jpg',
  droneSprite: '/assets/aistudio/drone_sprite_52597a57.png',
  enemiesSheet: '/assets/aistudio/enemies_sheet_1e63b845.png',
  deletedPlayerCandidates: [
    '/assets/aistudio/deleted_player_69117fa3.png',
  ],
  bgSpriteCandidates: [
    '/assets/aistudio/bg_space_611da6cf.jpg',
  ],
  bgSpriteFallback: '/assets/aistudio/bg_space_611da6cf.jpg',
} as const;

export const UNDO_FLASH_DURATION = 2.5;
export const RESTORED_SKY_STOPS: [string, string, string] = ['#0c4a6e', '#38bdf8', '#fde68a'];

export const WORLD_END_X = 6000;
export const FLOOR_HEIGHT = 64;
export const CEIL_HEIGHT = 64;
export const CAMERA_ZOOM = 1.22;
export const GRAV_CYCLE_PERIOD = 45.0;
export const SLOW_MAX_TIME = 6.0;
export const SLOW_COOLDOWN_MAX = 5.0;

export const BOSS_TRIGGER_X = 4420;
export const BOSS_STANDOFF_PLAYER_X = 4540;
export const BOSS_STANDOFF_BOSS_X = 4920;
export const BOSS_MIN_X = 4620;
export const BOSS_MAX_X = 5040;
export const BOSS_BANNER_DURATION = 2.4;

export const BOSS_DRAW_HEIGHT = 165;
export const MOB_DRAW_HEIGHT = 88;
export const DRONE_DRAW_HEIGHT = 66;

/**
 * Horizontal crop on enemies_sheet.png keeps 100% of every character silhouette
 * (including Chrono-Seraph's spear tip at x=0.325..0.654) while excluding the
 * bottom-right watermark starting at x=0.684.
 */
export const ENEMY_SHEET_COL_SX = 0.28;
export const ENEMY_SHEET_COL_SW = 0.39;

/** Tight vertical slice bounds [y0, y1] measured directly from enemies_sheet_1e63b845.png */
export const ENEMY_SLICES: Record<EnemySpriteKey, [number, number]> = {
  warden: [0.012, 0.218],
  stalker: [0.232, 0.386],
  seraph: [0.398, 0.604],
  phantom: [0.616, 0.78],
  nullBoss: [0.782, 0.994],
};

/** Tight crop on drone_sprite_52597a57.png strictly inside the top 84% (watermark starts at y=0.937) */
export const DRONE_CROP = {
  sx: 0.1,
  sy: 0.3,
  sw: 0.82,
  sh: 0.42,
} as const;

/** Tight crop on deleted_player_69117fa3.png keeping full armor, golden scarf, katana & boots while excluding bottom-right HIGGSFIELD watermark */
export const DELETED_PLAYER_CROP = {
  sx: 0.24,
  sy: 0.09,
  sw: 0.6,
  sh: 0.835,
} as const;

export const LEVEL_THEMES: Record<LevelNumber, LevelTheme> = {
  1: {
    level: 1,
    subtitle: 'LEVEL 01 · QUANTUM SYNTH-RIFT',
    title: 'GRAVITY FRACTURE',
    clearLabel: 'LEVEL 01: GRAVITY FRACTURE',
    bossName: 'WARDEN.SYS',
    bossKey: 'warden',
    skyStops: ['#090617', '#160b2e', '#07111f'],
    gridColor: 'rgba(56, 189, 248, 0.08)',
    monolithColor: 'rgba(168, 85, 247, 0.22)',
    anomalyCore: 'rgba(56, 189, 248, 0.65)',
    anomalyMid: 'rgba(168, 85, 247, 0.35)',
    anomalyOuter: 'rgba(168, 85, 247, 0)',
    ringPrimary: '#38bdf8',
    ringSecondary: '#c084fc',
    platformFill: '#0c1222',
    platformStripe: 'rgba(56, 189, 248, 0.12)',
    platformTrim: '#38bdf8',
    movingTrim: '#f59e0b',
    accentColor: '#f59e0b',
    hazardColor: '#ef4444',
  },
  2: {
    level: 2,
    subtitle: 'LEVEL 02 · EMERALD MATRIX',
    title: 'CHRONO COLLAPSE',
    clearLabel: 'LEVEL 02: CHRONO COLLAPSE',
    bossName: 'CHRONO-SERAPH',
    bossKey: 'seraph',
    skyStops: ['#03150f', '#072b20', '#181304'],
    gridColor: 'rgba(16, 185, 129, 0.11)',
    monolithColor: 'rgba(245, 158, 11, 0.22)',
    anomalyCore: 'rgba(251, 191, 36, 0.72)',
    anomalyMid: 'rgba(16, 185, 129, 0.36)',
    anomalyOuter: 'rgba(16, 185, 129, 0)',
    ringPrimary: '#34d399',
    ringSecondary: '#fbbf24',
    platformFill: '#071b16',
    platformStripe: 'rgba(16, 185, 129, 0.14)',
    platformTrim: '#10b981',
    movingTrim: '#fbbf24',
    accentColor: '#fbbf24',
    hazardColor: '#f97316',
  },
  3: {
    level: 3,
    subtitle: 'LEVEL 03 · OBSIDIAN CORE',
    title: 'KERNEL ZERO',
    clearLabel: 'LEVEL 03: KERNEL ZERO',
    bossName: 'NULL-PRIME',
    bossKey: 'nullBoss',
    skyStops: ['#120308', '#240511', '#08040d'],
    gridColor: 'rgba(244, 63, 94, 0.1)',
    monolithColor: 'rgba(244, 63, 94, 0.24)',
    anomalyCore: 'rgba(244, 63, 94, 0.75)',
    anomalyMid: 'rgba(139, 92, 246, 0.3)',
    anomalyOuter: 'rgba(0, 0, 0, 0)',
    ringPrimary: '#f43f5e',
    ringSecondary: '#f59e0b',
    platformFill: '#18090f',
    platformStripe: 'rgba(244, 63, 94, 0.14)',
    platformTrim: '#f43f5e',
    movingTrim: '#c084fc',
    accentColor: '#f43f5e',
    hazardColor: '#ef4444',
  },
};
