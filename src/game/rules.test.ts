import test from 'node:test';
import assert from 'node:assert/strict';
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
import { BOSS_DRAW_HEIGHT, BOSS_MAX_X, BOSS_MIN_X, MOB_DRAW_HEIGHT, WORLD_END_X } from './constants';
import { buildLevelData } from './levels';
import {
  BOOT_STAGES,
  computeUndoFlashAlpha,
  getBootStageForProgress,
  getFallbackPartnerFighter,
  getNextSlideIndex,
  getPrevSlideIndex,
  getReunionDialogue,
  lerpHexColor,
  STORY_SLIDES,
} from './narrative';

test('player HP can reach 0 without any hidden floor', () => {
  assert.equal(applyPlayerDamage(12, 20), 0);
  assert.equal(applyPlayerDamage(5, 5), 0);
  assert.equal(applyPlayerDamage(100, 15), 85);
  assert.equal(isPlayerDead(0), true);
  assert.equal(isPlayerDead(1), false);
});

test('gravity inversion timer only ticks in Level 01 outside boss fights', () => {
  assert.equal(shouldTickGravityTimer(1, false, false), true);
  assert.equal(shouldTickGravityTimer(1, true, false), false);
  assert.equal(shouldTickGravityTimer(1, false, true), false);
  assert.equal(shouldTickGravityTimer(2, false, false), false);
  assert.equal(shouldTickGravityTimer(3, false, false), false);
});

test('gravity timer HUD label reflects level and boss lock states', () => {
  assert.equal(getGravityTimerLabel(1, false, 15, 45), 'AUTO-INVERSION IN 30s');
  assert.equal(getGravityTimerLabel(1, true, 15, 45), 'GRAVITY LOCKED');
  assert.equal(getGravityTimerLabel(2, false, 10, 45), 'CHRONO STABILIZED');
  assert.equal(getGravityTimerLabel(2, true, 10, 45), 'GRAVITY LOCKED');
  assert.equal(getGravityTimerLabel(3, false, 10, 45), 'CORE LOCKED');
  assert.equal(getGravityTimerLabel(3, true, 10, 45), 'GRAVITY LOCKED');
});

test('boss standoff places player on left (4540) and boss on right (4920) upright on floor', () => {
  const s = computeBossStandoff(636, 74, 155);
  assert.equal(s.playerX, 4540);
  assert.equal(s.playerY, 636 - 74);
  assert.equal(s.playerFacing, 1);
  assert.equal(s.playerGravityDir, 1);
  assert.equal(s.bossX, 4920);
  assert.equal(s.bossY, 636 - 155);
  assert.equal(s.bannerTimer, 2.4);
});

test('boss stays planted on floor and moves strictly within 4620..5040 after banner ends', () => {
  const duringBanner = stepBossHorizontal({
    x: 4920,
    vx: -150,
    dt: 0.016,
    enraged: false,
    bannerTimer: 1.5,
    floorY: 636,
    bossH: 155,
    now: 1000,
  });
  assert.equal(duringBanner.x, 4920);
  assert.equal(duringBanner.y, 636 - 155);
  assert.equal(duringBanner.strideBounceY, 0);

  const clampedLeft = stepBossHorizontal({
    x: BOSS_MIN_X + 1,
    vx: -500,
    dt: 0.05,
    enraged: true,
    bannerTimer: 0,
    floorY: 636,
    bossH: 155,
    now: 2000,
  });
  assert.equal(clampedLeft.x, BOSS_MIN_X);
  assert.equal(clampedLeft.y, 636 - 155);
  assert.ok(clampedLeft.vx > 0);
  assert.equal(clampedLeft.leanRad, 0.08);
  assert.ok(clampedLeft.strideBounceY <= 0 && clampedLeft.strideBounceY >= -5);

  const clampedRight = stepBossHorizontal({
    x: BOSS_MAX_X - 1,
    vx: 500,
    dt: 0.05,
    enraged: false,
    bannerTimer: 0,
    floorY: 636,
    bossH: 155,
    now: 2500,
  });
  assert.equal(clampedRight.x, BOSS_MAX_X);
  assert.ok(clampedRight.vx < 0);
  assert.equal(clampedRight.leanRad, -0.08);
});

test('sprite aspect ratio scales drawW proportionally without squishing', () => {
  const rect = getEnemySliceRect(864, 1152, 'warden');
  assert.ok(rect.sx + rect.sw <= 864 * 0.68, 'crop must stay left of watermark');
  const bossSize = computeSpriteDrawSize(rect.sw, rect.sh, BOSS_DRAW_HEIGHT);
  assert.equal(bossSize.drawH, 165);
  assert.ok(Math.abs(bossSize.drawW / bossSize.drawH - rect.sw / rect.sh) < 0.001);

  const mobRect = getEnemySliceRect(864, 1152, 'stalker');
  const mobSize = computeSpriteDrawSize(mobRect.sw, mobRect.sh, MOB_DRAW_HEIGHT);
  assert.equal(mobSize.drawH, 88);
  assert.ok(Math.abs(mobSize.drawW / mobSize.drawH - mobRect.sw / mobRect.sh) < 0.001);
});

test('ceiling orientation detection respects explicit onCeil and falls back to y < 140', () => {
  assert.equal(isMobOnCeiling({ onCeil: true, y: 500 }), true);
  assert.equal(isMobOnCeiling({ onCeil: false, y: 82 }), false);
  assert.equal(isMobOnCeiling({ y: 82 }), true);
  assert.equal(isMobOnCeiling({ onCeil: false, y: 400 }), false);
});

test('all 3 levels have distinct titles, bosses, mobs, open-sky L2/L3, and floors extended to x=6000', () => {
  const l1 = buildLevelData(1, 1440, 900, 1.0);
  const l2 = buildLevelData(2, 1440, 900, 1.0);
  const l3 = buildLevelData(3, 1440, 900, 1.0);

  for (const data of [l1, l2, l3]) {
    const maxFloorEnd = Math.max(...data.platforms.filter((p) => p.side === 'floor').map((p) => p.x + p.w));
    assert.ok(maxFloorEnd >= WORLD_END_X, `floor must reach ${WORLD_END_X}, got ${maxFloorEnd}`);
  }

  // Only Level 01 retains an upper ceiling for gravity inversion
  const l1CeilEnd = Math.max(...l1.platforms.filter((p) => p.side === 'ceil').map((p) => p.x + p.w));
  assert.ok(l1CeilEnd >= WORLD_END_X);
  assert.equal(l2.platforms.filter((p) => p.side === 'ceil').length, 0);
  assert.equal(l3.platforms.filter((p) => p.side === 'ceil').length, 0);
  assert.equal(l2.drones.filter((d) => d.onCeil).length, 0);
  assert.equal(l3.drones.filter((d) => d.onCeil).length, 0);

  // Level 03 has 3 reachable lower-deck checkpoints before KERNEL GATE
  const l3FloorY = 900 - 64;
  const l3MidFloorCps = l3.checkpoints.filter((cp) => cp.x < 4400 && Math.abs(cp.y - l3FloorY) <= 1);
  assert.equal(l3MidFloorCps.length, 3);

  assert.equal(getLevelMeta(1).title, 'GRAVITY FRACTURE');
  assert.equal(getLevelMeta(2).title, 'CHRONO COLLAPSE');
  assert.equal(getLevelMeta(3).title, 'KERNEL ZERO');
  assert.equal(getNextLevel(1), 2);
  assert.equal(getNextLevel(2), 3);
  assert.equal(getNextLevel(3), 1);

  assert.equal(l1.boss.name, 'WARDEN.SYS');
  assert.equal(l2.boss.name, 'CHRONO-SERAPH');
  assert.equal(l3.boss.name, 'NULL-PRIME');

  assert.equal(l1.drones.length, 10);
  assert.ok(l2.drones.some((d) => d.spriteKey === 'stalker'));
  assert.ok(l3.drones.some((d) => d.spriteKey === 'phantom'));
  assert.notEqual(l1.platforms.length, l2.platforms.length);
  assert.notEqual(l2.platforms.length, l3.platforms.length);
});

test('mob movement poses match sprite archetype', () => {
  const stalkerPose = computeMobVisualPose('stalker', 120, -250, 1000, 500, false);
  assert.ok(stalkerPose.tilt < 0);
  const phantomPose = computeMobVisualPose('phantom', 150, 0, 1000, 500, false);
  assert.equal(phantomPose.tilt, 0.1);
  const ceilPose = computeMobVisualPose('stalker', 120, 0, 1000, 500, true);
  assert.ok(ceilPose.offsetY >= 0);
});

test('boot sequence hits 0, 10, 20, 30, 45, 77, 89, 90, 99, 100 at medium speed', () => {
  const percents = BOOT_STAGES.map((s) => s.percent);
  assert.deepEqual(percents, [0, 10, 20, 30, 45, 77, 89, 90, 99, 100]);
  const totalMs = BOOT_STAGES.reduce((sum, s) => sum + s.durationMs, 0);
  assert.ok(totalMs >= 3800 && totalMs <= 4800, `expected ~4.2s total, got ${totalMs}ms`);
  assert.equal(getBootStageForProgress(45).label, 'CALIBRATING GRAVITY FRACTURE ENGINE...');
  assert.equal(getBootStageForProgress(100).label, 'SYSTEM ONLINE · READY');
});

test('story scroll has 4 distinct archive logs and clamps navigation', () => {
  assert.equal(STORY_SLIDES.length, 4);
  assert.equal(STORY_SLIDES[0].title, 'GONE IN A BLINK');
  assert.equal(STORY_SLIDES[3].title, 'PRESS UNDO');
  assert.equal(getNextSlideIndex(0), 1);
  assert.equal(getNextSlideIndex(3), 3);
  assert.equal(getPrevSlideIndex(0), 0);
  assert.equal(getPrevSlideIndex(2), 1);
});

test('reunion dialogue greets partner and ends with YAYY celebration', () => {
  const lines = getReunionDialogue('KAIRO-404');
  assert.ok(lines.length >= 4);
  assert.equal(lines[0].speaker, 'UNIT-00');
  assert.equal(lines[lines.length - 1].speaker, 'BOTH');
  assert.equal(lines[lines.length - 1].text, 'YAYY!! WE DID IT!!');
});

test('undo finale flash curve, partner fallback, and sky interpolation work cleanly', () => {
  assert.equal(getFallbackPartnerFighter('KAIRO-404'), 'VEX-01');
  assert.equal(getFallbackPartnerFighter('VEX-01'), 'KAIRO-404');
  assert.equal(computeUndoFlashAlpha(0), 0);
  assert.equal(computeUndoFlashAlpha(0.4), 1);
  assert.equal(computeUndoFlashAlpha(1), 0);
  assert.equal(lerpHexColor('#000000', '#ffffff', 0.5), 'rgb(128, 128, 128)');
});
