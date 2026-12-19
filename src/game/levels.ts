import {
  BOSS_MIN_X,
  BOSS_MAX_X,
  BOSS_STANDOFF_BOSS_X,
  CEIL_HEIGHT,
  FLOOR_HEIGHT,
  LEVEL_THEMES,
  WORLD_END_X,
} from './constants';
import type {
  BgMonolith,
  BossEntity,
  Checkpoint,
  ChronoLaser,
  DataShard,
  EnemyMob,
  GravNode,
  Hazard,
  HoloBridge,
  LevelNumber,
  MovingPlatform,
  Platform,
  ShopStation,
} from './types';

export interface BuiltLevel {
  platforms: Platform[];
  movingPlats: MovingPlatform[];
  holoBridges: HoloBridge[];
  hazards: Hazard[];
  gravNodes: GravNode[];
  checkpoints: Checkpoint[];
  shopStations: ShopStation[];
  dataShards: DataShard[];
  drones: EnemyMob[];
  chronoLasers: ChronoLaser[];
  bgMonoliths: BgMonolith[];
  boss: BossEntity;
}

function makeMonoliths(seed: number): BgMonolith[] {
  const list: BgMonolith[] = [];
  for (let i = 0; i < 26; i++) {
    list.push({
      x: i * 250 + 60 + seed * 35,
      y: 110 + ((i + seed) % 3) * 115,
      size: 36 + ((i + seed) % 4) * 18,
      speed: 0.16 + (i % 3) * 0.06,
      rot: i * 0.7 + seed,
    });
  }
  return list;
}

function makeMob(
  x: number,
  y: number,
  vx: number,
  minX: number,
  maxX: number,
  hp: number,
  opts: Partial<EnemyMob> = {}
): EnemyMob {
  return {
    x,
    y,
    baseY: y,
    w: 44,
    h: opts.spriteKey ? 68 : 42,
    vx,
    vy: 0,
    minX,
    maxX,
    hp,
    maxHp: hp,
    onCeil: opts.onCeil ?? y < 140,
    spriteKey: opts.spriteKey,
    fireCd: 1.0 + Math.random() * 1.1,
    pounceCd: 1.4 + Math.random() * 1.4,
    pouncing: false,
    blinkCd: 1.6 + Math.random() * 1.5,
    blinkFlash: 0,
  };
}

function buildLevel1(W: number, H: number, difficulty: number): BuiltLevel {
  const floorY = H - FLOOR_HEIGHT;
  const ceilY = CEIL_HEIGHT;
  const theme = LEVEL_THEMES[1];
  void W;

  const platforms: Platform[] = [
    { x: 0, y: floorY, w: 520, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 800, y: floorY, w: 720, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 1050, y: floorY - 125, w: 260, h: 22, side: 'mid' },
    { x: 1800, y: floorY, w: 820, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 2100, y: floorY - 135, w: 240, h: 22, side: 'mid' },
    // Extended cleanly to WORLD_END_X (6000) so zoomed camera never sees a gap
    { x: 2660, y: floorY, w: WORLD_END_X - 2660, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 3180, y: floorY - 125, w: 260, h: 22, side: 'mid' },
    { x: 3860, y: ceilY + 115, w: 260, h: 22, side: 'mid' },

    { x: 0, y: 0, w: 520, h: ceilY, side: 'ceil' },
    { x: 800, y: 0, w: 720, h: ceilY, side: 'ceil' },
    { x: 1800, y: 0, w: 820, h: ceilY, side: 'ceil' },
    { x: 2660, y: 0, w: WORLD_END_X - 2660, h: ceilY, side: 'ceil' },
  ];

  const movingPlats: MovingPlatform[] = [
    { x: 1550, y: floorY - 95, w: 160, h: 18, vx: 75, minX: 1530, maxX: 1740, side: 'mid' },
    { x: 2650, y: ceilY + 95, w: 160, h: 18, vx: 85, minX: 2630, maxX: 2840, side: 'mid' },
    { x: 3560, y: floorY - 105, w: 160, h: 18, vx: 95, minX: 3500, maxX: 3780, side: 'mid' },
  ];

  const holoBridges: HoloBridge[] = [
    { x: 520, y: floorY, w: 280, h: 14 },
    { x: 520, y: ceilY - 14, w: 280, h: 14 },
    { x: 1520, y: floorY, w: 280, h: 14 },
    { x: 1520, y: ceilY - 14, w: 280, h: 14 },
    { x: 2380, y: floorY, w: 280, h: 14 },
    { x: 2380, y: ceilY - 14, w: 280, h: 14 },
  ];

  const hazards: Hazard[] = [
    { x: 920, y: floorY - 10, w: 85, h: 10 },
    { x: 1960, y: floorY - 10, w: 95, h: 10 },
    { x: 2220, y: ceilY, w: 95, h: 10 },
    { x: 2880, y: floorY - 10, w: 100, h: 10 },
    { x: 3420, y: floorY - 10, w: 110, h: 10 },
    { x: 3680, y: ceilY, w: 110, h: 10 },
    { x: 4160, y: floorY - 10, w: 110, h: 10 },
  ];

  const gravNodes: GravNode[] = [
    { x: 430, y: H * 0.5, dir: 1, cd: 0 },
    { x: 860, y: H * 0.5, dir: -1, cd: 0 },
    { x: 1660, y: H * 0.5, dir: 1, cd: 0 },
    { x: 2380, y: H * 0.5, dir: -1, cd: 0 },
    { x: 3020, y: H * 0.5, dir: 1, cd: 0 },
    { x: 3440, y: H * 0.5, dir: -1, cd: 0 },
    { x: 3980, y: H * 0.5, dir: 1, cd: 0 },
  ];

  const shopStations: ShopStation[] = [
    { x: 310, y: floorY - 42, label: 'WEAPON FORGE' },
    { x: 2020, y: floorY - 42, label: 'WEAPON FORGE' },
    { x: 3620, y: floorY - 42, label: 'WEAPON FORGE' },
  ];

  const checkpoints: Checkpoint[] = [
    { x: 1180, y: floorY - 125, active: false, name: 'SECTOR 01-A' },
    { x: 2220, y: floorY - 135, active: false, name: 'SECTOR 01-B' },
    { x: 3310, y: floorY - 125, active: false, name: 'SECTOR 01-C' },
    { x: 4460, y: floorY, active: false, name: 'BOSS AIRLOCK' },
  ];

  const dataShards: DataShard[] = [
    { x: 560, y: floorY - 42, taken: false },
    { x: 625, y: floorY - 82, taken: false },
    { x: 695, y: floorY - 82, taken: false },
    { x: 760, y: floorY - 42, taken: false },
    { x: 960, y: ceilY + 32, taken: false },
    { x: 1010, y: ceilY + 32, taken: false },
    { x: 1060, y: ceilY + 32, taken: false },
    { x: 1110, y: floorY - 156, taken: false },
    { x: 1160, y: floorY - 156, taken: false },
    { x: 2150, y: floorY - 166, taken: false },
    { x: 2200, y: floorY - 166, taken: false },
    { x: 3240, y: floorY - 156, taken: false },
    { x: 3300, y: floorY - 156, taken: false },
    { x: 3920, y: ceilY + 85, taken: false },
    { x: 3980, y: ceilY + 85, taken: false },
    { x: 4120, y: floorY - 32, taken: false },
    { x: 4170, y: floorY - 32, taken: false },
  ];

  // 10 Hunter Drones across the entire level including the 2660–4520 middle stretch
  const drones: EnemyMob[] = [
    makeMob(1060, floorY - 62, 75 * difficulty, 1015, 1390, 50),
    makeMob(1280, ceilY + 12, -85 * difficulty, 840, 1390, 55, { onCeil: true }),
    makeMob(1860, ceilY + 12, 95 * difficulty, 1740, 2100, 65, { onCeil: true }),
    makeMob(2180, floorY - 62, -90 * difficulty, 1760, 2340, 65),
    makeMob(2820, floorY - 62, 105 * difficulty, 2700, 3100, 70),
    makeMob(3120, floorY - 62, 110 * difficulty, 2990, 3390, 75),
    makeMob(3560, ceilY + 12, -115 * difficulty, 3350, 3660, 75, { onCeil: true }),
    makeMob(3940, floorY - 62, 120 * difficulty, 3800, 4130, 80),
    makeMob(4320, floorY - 62, 115 * difficulty, 4150, 4520, 80),
    makeMob(4360, ceilY + 12, -120 * difficulty, 4100, 4520, 85, { onCeil: true }),
  ];

  const boss: BossEntity = {
    x: BOSS_STANDOFF_BOSS_X,
    y: floorY - 155,
    w: 96,
    h: 155,
    name: theme.bossName,
    spriteKey: theme.bossKey,
    hp: 420,
    maxHp: 420,
    vx: -150,
    minX: BOSS_MIN_X,
    maxX: BOSS_MAX_X,
    laserTimer: 2.2,
    laserActive: 0,
    laserY: floorY - 26,
    active: false,
    bannerTimer: 0,
  };

  return {
    platforms,
    movingPlats,
    holoBridges,
    hazards,
    gravNodes,
    checkpoints,
    shopStations,
    dataShards,
    drones,
    chronoLasers: [],
    bgMonoliths: makeMonoliths(0),
    boss,
  };
}

/** LEVEL 02 · CHRONO COLLAPSE — Open-sky Emerald platforms, moving sky-bridges, aerial drones, Void Stalkers & CHRONO-SERAPH */
function buildLevel2(W: number, H: number, difficulty: number): BuiltLevel {
  const floorY = H - FLOOR_HEIGHT;
  const theme = LEVEL_THEMES[2];
  void W;

  const platforms: Platform[] = [
    // Continuous base sky-deck segments with crisp sky-bridge gaps (no upper ceiling!)
    { x: 0, y: floorY, w: 680, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 920, y: floorY, w: 620, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 1820, y: floorY, w: 740, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 2800, y: floorY, w: 640, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 3680, y: floorY, w: WORLD_END_X - 3680, h: FLOOR_HEIGHT, side: 'floor' },

    // Multi-tier elevated Emerald sky-bridges & high aerial challenge islands
    { x: 520, y: floorY - 120, w: 280, h: 20, side: 'mid' },
    { x: 840, y: floorY - 260, w: 200, h: 18, side: 'mid' },
    { x: 1020, y: floorY - 185, w: 340, h: 20, side: 'mid' },
    { x: 1440, y: floorY - 115, w: 240, h: 20, side: 'mid' },
    { x: 1680, y: floorY - 285, w: 220, h: 18, side: 'mid' },
    { x: 1980, y: floorY - 170, w: 380, h: 20, side: 'mid' },
    { x: 2420, y: floorY - 260, w: 260, h: 20, side: 'mid' },
    { x: 2940, y: floorY - 135, w: 320, h: 20, side: 'mid' },
    { x: 3280, y: floorY - 290, w: 220, h: 18, side: 'mid' },
    { x: 3360, y: floorY - 205, w: 280, h: 20, side: 'mid' },
    { x: 3860, y: floorY - 130, w: 340, h: 20, side: 'mid' },
    { x: 4040, y: floorY - 275, w: 220, h: 18, side: 'mid' },
  ];

  const movingPlats: MovingPlatform[] = [
    { x: 700, y: floorY - 75, w: 170, h: 18, vx: 95, minX: 670, maxX: 900, side: 'mid' },
    { x: 1290, y: floorY - 300, w: 150, h: 16, vx: 110, minX: 1240, maxX: 1560, side: 'mid' },
    { x: 1580, y: floorY - 150, w: 180, h: 18, vx: -105, minX: 1540, maxX: 1820, side: 'mid' },
    { x: 2560, y: floorY - 120, w: 180, h: 18, vx: 115, minX: 2520, maxX: 2800, side: 'mid' },
    { x: 2820, y: floorY - 290, w: 150, h: 16, vx: 125, minX: 2740, maxX: 3120, side: 'mid' },
    { x: 3440, y: floorY - 90, w: 180, h: 18, vx: -110, minX: 3380, maxX: 3680, side: 'mid' },
  ];

  const holoBridges: HoloBridge[] = [
    { x: 680, y: floorY, w: 240, h: 14 },
    { x: 1540, y: floorY, w: 280, h: 14 },
    { x: 2560, y: floorY, w: 240, h: 14 },
    { x: 3440, y: floorY, w: 240, h: 14 },
  ];

  const hazards: Hazard[] = [
    { x: 1080, y: floorY - 10, w: 110, h: 10 },
    { x: 1390, y: floorY - 10, w: 95, h: 10 },
    { x: 1940, y: floorY - 10, w: 120, h: 10 },
    { x: 2120, y: floorY - 180, w: 80, h: 10 },
    { x: 2300, y: floorY - 10, w: 100, h: 10 },
    { x: 3040, y: floorY - 10, w: 120, h: 10 },
    { x: 3820, y: floorY - 10, w: 120, h: 10 },
    { x: 4160, y: floorY - 10, w: 100, h: 10 },
  ];

  // Open-sky Chrono-Laser gates anchored by hovering emitter pylons
  const chronoLasers: ChronoLaser[] = [
    { x: 1320, y: floorY - 330, w: 18, h: 330, period: 2.8, phase: 0 },
    { x: 2460, y: floorY - 340, w: 18, h: 340, period: 2.5, phase: 1.1 },
    { x: 3180, y: floorY - 310, w: 18, h: 310, period: 2.6, phase: 1.9 },
    { x: 3680, y: floorY - 330, w: 18, h: 330, period: 2.3, phase: 0.5 },
  ];

  const shopStations: ShopStation[] = [
    { x: 320, y: floorY - 42, label: 'WEAPON FORGE' },
    { x: 2140, y: floorY - 170 - 42, label: 'WEAPON FORGE' },
    { x: 3740, y: floorY - 42, label: 'WEAPON FORGE' },
  ];

  const checkpoints: Checkpoint[] = [
    { x: 1180, y: floorY, active: false, name: 'BRIDGE 02-A' },
    { x: 2190, y: floorY, active: false, name: 'BRIDGE 02-B' },
    { x: 3100, y: floorY, active: false, name: 'BRIDGE 02-C' },
    { x: 4460, y: floorY, active: false, name: 'SERAPH GATE' },
  ];

  const dataShards: DataShard[] = [
    { x: 580, y: floorY - 154, taken: false },
    { x: 640, y: floorY - 154, taken: false },
    { x: 700, y: floorY - 154, taken: false },
    { x: 910, y: floorY - 294, taken: false },
    { x: 970, y: floorY - 294, taken: false },
    { x: 1080, y: floorY - 220, taken: false },
    { x: 1140, y: floorY - 220, taken: false },
    { x: 1510, y: floorY - 148, taken: false },
    { x: 1760, y: floorY - 320, taken: false },
    { x: 1820, y: floorY - 320, taken: false },
    { x: 2040, y: floorY - 204, taken: false },
    { x: 2100, y: floorY - 204, taken: false },
    { x: 2500, y: floorY - 294, taken: false },
    { x: 2560, y: floorY - 294, taken: false },
    { x: 3000, y: floorY - 169, taken: false },
    { x: 3060, y: floorY - 169, taken: false },
    { x: 3360, y: floorY - 324, taken: false },
    { x: 3420, y: floorY - 240, taken: false },
    { x: 3480, y: floorY - 240, taken: false },
    { x: 3940, y: floorY - 164, taken: false },
    { x: 4000, y: floorY - 164, taken: false },
    { x: 4130, y: floorY - 310, taken: false },
  ];

  // Grounded Void Stalkers + Open-Sky Hunter Drones (ZERO ceiling-flipped mobs)
  const stalkerH = 68;
  const drones: EnemyMob[] = [
    makeMob(1010, floorY - stalkerH, 125 * difficulty, 940, 1500, Math.round(85 * difficulty), { spriteKey: 'stalker', onCeil: false }),
    makeMob(1360, floorY - 260, -110 * difficulty, 1080, 1680, Math.round(70 * difficulty), { onCeil: false }),
    makeMob(2020, floorY - 170 - stalkerH, 120 * difficulty, 1990, 2320, Math.round(85 * difficulty), { spriteKey: 'stalker', onCeil: false }),
    makeMob(2240, floorY - stalkerH, -130 * difficulty, 1840, 2500, Math.round(90 * difficulty), { spriteKey: 'stalker', onCeil: false }),
    makeMob(2620, floorY - 310, 125 * difficulty, 2400, 3040, Math.round(75 * difficulty), { onCeil: false }),
    makeMob(2950, floorY - stalkerH, 130 * difficulty, 2820, 3400, Math.round(90 * difficulty), { spriteKey: 'stalker', onCeil: false }),
    makeMob(3480, floorY - 275, -130 * difficulty, 3260, 3860, Math.round(80 * difficulty), { onCeil: false }),
    makeMob(3910, floorY - 130 - stalkerH, 135 * difficulty, 3870, 4160, Math.round(95 * difficulty), { spriteKey: 'stalker', onCeil: false }),
    makeMob(4060, floorY - stalkerH, -135 * difficulty, 3720, 4420, Math.round(95 * difficulty), { spriteKey: 'stalker', onCeil: false }),
    makeMob(4220, floorY - 280, -135 * difficulty, 3920, 4420, Math.round(85 * difficulty), { onCeil: false }),
  ];

  const boss: BossEntity = {
    x: BOSS_STANDOFF_BOSS_X,
    y: floorY - 155,
    w: 98,
    h: 155,
    name: theme.bossName,
    spriteKey: theme.bossKey,
    hp: 680,
    maxHp: 680,
    vx: -165,
    minX: BOSS_MIN_X,
    maxX: BOSS_MAX_X,
    laserTimer: 1.9,
    laserActive: 0,
    laserY: floorY - 26,
    active: false,
    bannerTimer: 0,
  };

  return {
    platforms,
    movingPlats,
    holoBridges,
    hazards,
    gravNodes: [],
    checkpoints,
    shopStations,
    dataShards,
    drones,
    chronoLasers,
    bgMonoliths: makeMonoliths(2),
    boss,
  };
}

/** LEVEL 03 · KERNEL ZERO — Open-sky obsidian citadel, 3 clear floor checkpoints, aerial drones, Glitch Phantoms & NULL-PRIME */
function buildLevel3(W: number, H: number, difficulty: number): BuiltLevel {
  const floorY = H - FLOOR_HEIGHT;
  const midDeckY = floorY - 190;
  const highDeckY = floorY - 340;
  const theme = LEVEL_THEMES[3];
  void W;

  const platforms: Platform[] = [
    // Lower obsidian citadel deck extended to x = 6000 (no upper ceiling!)
    { x: 0, y: floorY, w: 1200, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 1380, y: floorY, w: 1320, h: FLOOR_HEIGHT, side: 'floor' },
    { x: 2880, y: floorY, w: WORLD_END_X - 2880, h: FLOOR_HEIGHT, side: 'floor' },

    // Armored mid-tier battle decks
    { x: 640, y: midDeckY, w: 560, h: 24, side: 'mid' },
    { x: 1460, y: midDeckY - 20, w: 620, h: 24, side: 'mid' },
    { x: 2320, y: midDeckY + 10, w: 540, h: 24, side: 'mid' },
    { x: 3120, y: midDeckY - 12, w: 640, h: 24, side: 'mid' },
    { x: 3940, y: midDeckY + 18, w: 420, h: 24, side: 'mid' },

    // Open-sky high-altitude challenge islands
    { x: 880, y: highDeckY, w: 220, h: 18, side: 'mid' },
    { x: 1780, y: highDeckY - 12, w: 240, h: 18, side: 'mid' },
    { x: 2680, y: highDeckY + 10, w: 220, h: 18, side: 'mid' },
    { x: 3540, y: highDeckY - 16, w: 240, h: 18, side: 'mid' },
  ];

  const movingPlats: MovingPlatform[] = [
    { x: 1220, y: midDeckY - 10, w: 150, h: 18, vx: 115, minX: 1190, maxX: 1420, side: 'mid' },
    { x: 1440, y: highDeckY + 10, w: 150, h: 16, vx: 130, minX: 1340, maxX: 1690, side: 'mid' },
    { x: 2700, y: floorY - 88, w: 150, h: 18, vx: 125, minX: 2680, maxX: 2890, side: 'mid' },
    { x: 3060, y: highDeckY - 6, w: 150, h: 16, vx: -130, minX: 2980, maxX: 3380, side: 'mid' },
    { x: 3760, y: midDeckY - 30, w: 160, h: 18, vx: -120, minX: 3690, maxX: 3930, side: 'mid' },
  ];

  const holoBridges: HoloBridge[] = [
    { x: 1200, y: floorY, w: 180, h: 14 },
    { x: 2700, y: floorY, w: 180, h: 14 },
  ];

  const hazards: Hazard[] = [
    { x: 800, y: floorY - 10, w: 110, h: 10 },
    { x: 1540, y: floorY - 10, w: 120, h: 10 },
    { x: 1780, y: midDeckY - 30, w: 90, h: 10 },
    { x: 2220, y: floorY - 10, w: 130, h: 10 },
    { x: 2560, y: floorY - 10, w: 110, h: 10 },
    { x: 3040, y: floorY - 10, w: 120, h: 10 },
    { x: 3440, y: floorY - 10, w: 130, h: 10 },
    { x: 3420, y: midDeckY - 22, w: 95, h: 10 },
    { x: 4080, y: floorY - 10, w: 120, h: 10 },
  ];

  // Open-sky high-voltage Chrono-Laser gates anchored by hovering emitter pylons
  const chronoLasers: ChronoLaser[] = [
    { x: 1140, y: floorY - 340, w: 18, h: 340, period: 2.2, phase: 0 },
    { x: 2180, y: floorY - 350, w: 18, h: 350, period: 2.0, phase: 0.9 },
    { x: 2980, y: floorY - 320, w: 18, h: 320, period: 2.1, phase: 1.8 },
    { x: 3260, y: floorY - 350, w: 18, h: 350, period: 1.9, phase: 1.5 },
    { x: 4220, y: floorY - 340, w: 18, h: 340, period: 1.8, phase: 0.4 },
  ];

  const shopStations: ShopStation[] = [
    { x: 310, y: floorY - 42, label: 'WEAPON FORGE' },
    { x: 1720, y: midDeckY - 20 - 42, label: 'WEAPON FORGE' },
    { x: 3820, y: floorY - 42, label: 'WEAPON FORGE' },
  ];

  // 3 clear lower-deck checkpoints spaced evenly across Level 3 + KERNEL GATE boss airlock
  const checkpoints: Checkpoint[] = [
    { x: 980, y: floorY, active: false, name: 'VAULT 03-A' },
    { x: 1980, y: floorY, active: false, name: 'VAULT 03-B' },
    { x: 3320, y: floorY, active: false, name: 'VAULT 03-C' },
    { x: 4460, y: floorY, active: false, name: 'KERNEL GATE' },
  ];

  const dataShards: DataShard[] = [
    { x: 720, y: midDeckY - 36, taken: false },
    { x: 780, y: midDeckY - 36, taken: false },
    { x: 840, y: midDeckY - 36, taken: false },
    { x: 960, y: highDeckY - 34, taken: false },
    { x: 1020, y: highDeckY - 34, taken: false },
    { x: 1540, y: midDeckY - 56, taken: false },
    { x: 1600, y: midDeckY - 56, taken: false },
    { x: 1860, y: highDeckY - 46, taken: false },
    { x: 1920, y: highDeckY - 46, taken: false },
    { x: 1920, y: floorY - 38, taken: false },
    { x: 1980, y: floorY - 38, taken: false },
    { x: 2420, y: midDeckY - 26, taken: false },
    { x: 2480, y: midDeckY - 26, taken: false },
    { x: 2760, y: highDeckY - 24, taken: false },
    { x: 3180, y: midDeckY - 48, taken: false },
    { x: 3240, y: midDeckY - 48, taken: false },
    { x: 3560, y: floorY - 38, taken: false },
    { x: 3620, y: floorY - 38, taken: false },
    { x: 3620, y: highDeckY - 50, taken: false },
    { x: 4010, y: midDeckY - 18, taken: false },
    { x: 4070, y: midDeckY - 18, taken: false },
  ];

  // Glitch Phantoms + Open-Sky Hunter Drones (ZERO ceiling-flipped mobs)
  const pH = 68;
  const drones: EnemyMob[] = [
    makeMob(760, midDeckY - pH, 145 * difficulty, 660, 1140, Math.round(110 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(1040, floorY - pH, -150 * difficulty, 620, 1160, Math.round(110 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(1260, highDeckY - 10, 130 * difficulty, 960, 1520, Math.round(90 * difficulty), { onCeil: false }),
    makeMob(1520, midDeckY - 20 - pH, 150 * difficulty, 1470, 2020, Math.round(110 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(2180, highDeckY - 20, -140 * difficulty, 1860, 2460, Math.round(95 * difficulty), { onCeil: false }),
    makeMob(2400, floorY - pH, 155 * difficulty, 1980, 2660, Math.round(115 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(2520, midDeckY + 10 - pH, -150 * difficulty, 2340, 2810, Math.round(115 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(3200, floorY - pH, 160 * difficulty, 2940, 3680, Math.round(120 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(3480, highDeckY - 24, 145 * difficulty, 3140, 3760, Math.round(100 * difficulty), { onCeil: false }),
    makeMob(4020, midDeckY + 18 - pH, 155 * difficulty, 3950, 4310, Math.round(120 * difficulty), { spriteKey: 'phantom', onCeil: false }),
    makeMob(4260, floorY - pH, -160 * difficulty, 3920, 4440, Math.round(125 * difficulty), { spriteKey: 'phantom', onCeil: false }),
  ];

  const boss: BossEntity = {
    x: BOSS_STANDOFF_BOSS_X,
    y: floorY - 155,
    w: 102,
    h: 155,
    name: theme.bossName,
    spriteKey: theme.bossKey,
    hp: 980,
    maxHp: 980,
    vx: -180,
    minX: BOSS_MIN_X,
    maxX: BOSS_MAX_X,
    laserTimer: 1.6,
    laserActive: 0,
    laserY: floorY - 26,
    active: false,
    bannerTimer: 0,
  };

  return {
    platforms,
    movingPlats,
    holoBridges,
    hazards,
    gravNodes: [],
    checkpoints,
    shopStations,
    dataShards,
    drones,
    chronoLasers,
    bgMonoliths: makeMonoliths(5),
    boss,
  };
}

export function buildLevelData(level: LevelNumber, W: number, H: number, difficulty: number): BuiltLevel {
  if (level === 2) return buildLevel2(W, H, difficulty);
  if (level === 3) return buildLevel3(W, H, difficulty);
  return buildLevel1(W, H, difficulty);
}
