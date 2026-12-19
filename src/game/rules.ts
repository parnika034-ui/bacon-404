import {
  BOSS_BANNER_DURATION,
  BOSS_MAX_X,
  BOSS_MIN_X,
  BOSS_STANDOFF_BOSS_X,
  BOSS_STANDOFF_PLAYER_X,
  ENEMY_SHEET_COL_SW,
  ENEMY_SLICES,
  GRAV_CYCLE_PERIOD,
  LEVEL_THEMES,
} from './constants';
import type { EnemySpriteKey, LevelNumber, LevelTheme } from './types';

/** Compute exact proportional draw width from cropped slice dimensions (zero squishing). */
export function computeSpriteDrawSize(sw: number, sh: number, drawH: number): { drawW: number; drawH: number } {
  if (sw <= 0 || sh <= 0 || drawH <= 0) return { drawW: drawH, drawH };
  const aspect = sw / sh;
  return { drawW: drawH * aspect, drawH };
}

/** Exact cropped source rect on enemies_sheet.png for a given enemy key. */
export function getEnemySliceRect(
  naturalWidth: number,
  naturalHeight: number,
  key: EnemySpriteKey,
  colSx = 0.28,
  colSw = ENEMY_SHEET_COL_SW
): { sx: number; sy: number; sw: number; sh: number } {
  const [y0, y1] = ENEMY_SLICES[key];
  return {
    sx: naturalWidth * colSx,
    sy: naturalHeight * y0,
    sw: naturalWidth * colSw,
    sh: naturalHeight * (y1 - y0),
  };
}

/** True ONLY during Level 01 outside any active boss fight and before level clear. */
export function shouldTickGravityTimer(level: LevelNumber, bossActive: boolean, levelCleared: boolean): boolean {
  return level === 1 && !bossActive && !levelCleared;
}

/** Top-left HUD timer text honoring gravity lock rules per level & boss state. */
export function getGravityTimerLabel(
  level: LevelNumber,
  bossActive: boolean,
  gravCycleTimer: number,
  cyclePeriod = GRAV_CYCLE_PERIOD
): string {
  if (bossActive) return 'GRAVITY LOCKED';
  if (level === 2) return 'CHRONO STABILIZED';
  if (level === 3) return 'CORE LOCKED';
  const remaining = Math.max(0, Math.ceil(cyclePeriod - gravCycleTimer));
  return `AUTO-INVERSION IN ${remaining}s`;
}

/** Remove any artificial HP floor so player.hp can cleanly reach 0. */
export function applyPlayerDamage(currentHp: number, damage: number): number {
  return Math.max(0, currentHp - damage);
}

/** Returns true when player should die and respawn at the last checkpoint. */
export function isPlayerDead(hp: number): boolean {
  return hp <= 0;
}

/** Initial face-to-face boss standoff coordinates, upright on the floor. */
export function computeBossStandoff(floorY: number, playerH: number, bossH: number) {
  return {
    playerX: BOSS_STANDOFF_PLAYER_X,
    playerY: floorY - playerH,
    playerFacing: 1 as const,
    playerGravityDir: 1 as const,
    bossX: BOSS_STANDOFF_BOSS_X,
    bossY: floorY - bossH,
    bossVx: -150,
    bannerTimer: BOSS_BANNER_DURATION,
  };
}

/** Grounded horizontal boss motion (4620..5040) with walking stride bounce & subtle combat lean. */
export function stepBossHorizontal(params: {
  x: number;
  vx: number;
  dt: number;
  enraged: boolean;
  bannerTimer: number;
  floorY: number;
  bossH: number;
  now: number;
}): { x: number; y: number; vx: number; strideBounceY: number; leanRad: number } {
  const { x: startX, vx: startVx, dt, enraged, bannerTimer, floorY, bossH, now } = params;
  const groundedY = floorY - bossH;

  if (bannerTimer > 0) {
    // Hold grounded standoff facing left while banner plays
    return {
      x: startX,
      y: groundedY,
      vx: -Math.abs(startVx || 150),
      strideBounceY: 0,
      leanRad: 0,
    };
  }

  const spdMult = enraged ? 1.45 : 1;
  let vx = startVx || -150;
  let x = startX + vx * spdMult * dt;
  if (x < BOSS_MIN_X) {
    x = BOSS_MIN_X;
    vx = Math.abs(vx);
  }
  if (x > BOSS_MAX_X) {
    x = BOSS_MAX_X;
    vx = -Math.abs(vx);
  }

  const strideBounceY = -Math.abs(Math.sin(now * 0.013)) * 5;
  const leanRad = vx >= 0 ? 0.08 : -0.08;

  return { x, y: groundedY, vx, strideBounceY, leanRad };
}

/** Ceiling orientation rule: respect explicit onCeil flag; otherwise flip when near top deck (< 140). */
export function isMobOnCeiling(mob: { onCeil?: boolean; y: number }): boolean {
  if (mob.onCeil !== undefined) return mob.onCeil;
  return mob.y < 140;
}

/** Retrieve level metadata (banner subtitle, title, boss name, palette). */
export function getLevelMeta(level: LevelNumber): LevelTheme {
  return LEVEL_THEMES[level] || LEVEL_THEMES[1];
}

/** Next level helper when pressing [N] after clearing a level. */
export function getNextLevel(currentLevel: LevelNumber): LevelNumber {
  return currentLevel < 3 ? ((currentLevel + 1) as LevelNumber) : 1;
}

/** Compute sprite-matched grounded stride offset & lean for mobs. */
export function computeMobVisualPose(
  spriteKey: 'stalker' | 'phantom' | undefined,
  vx: number,
  vy: number,
  x: number,
  now: number,
  onCeil: boolean
): { offsetY: number; tilt: number } {
  if (!spriteKey) {
    // Level 01 drone: smooth aerial hover
    return {
      offsetY: Math.sin(now * 0.0025 + x * 0.02) * 4,
      tilt: 0,
    };
  }
  const dir = vx >= 0 ? 1 : -1;
  const ceilSign = onCeil ? -1 : 1;
  if (spriteKey === 'stalker') {
    // Level 02 Void Stalker: grounded running stride + forward lean + pounce pitch
    const stride = Math.abs(Math.sin(now * 0.014 + x * 0.05)) * 4;
    const isPouncing = Math.abs(vy) > 40;
    const tilt = isPouncing ? -0.18 * dir : 0.09 * dir;
    return { offsetY: -stride * ceilSign, tilt };
  }
  // Level 03 Glitch Phantom: grounded human-like stride + combat lean
  const stride = Math.abs(Math.sin(now * 0.012 + x * 0.04)) * 3.5;
  return { offsetY: -stride * ceilSign, tilt: 0.1 * dir };
}
