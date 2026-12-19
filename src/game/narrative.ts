import type { FighterId } from './types';

export interface BootStage {
  percent: number;
  label: string;
  durationMs: number;
}

/** Medium-speed staged boot sequence: 0 → 10 → 20 → 30 → 45 → 77 → 89 → 90 → 99 → 100 (~4.2s total). */
export const BOOT_STAGES: BootStage[] = [
  { percent: 0, label: 'SECTOR-404 NEURAL TIMELINE INITIALIZING...', durationMs: 220 },
  { percent: 10, label: 'MOUNTING QUANTUM KERNEL...', durationMs: 420 },
  { percent: 20, label: 'PRELOADING COSMIC BACKDROP...', durationMs: 420 },
  { percent: 30, label: 'SYNCING FIGHTER SIGNATURES...', durationMs: 440 },
  { percent: 45, label: 'CALIBRATING GRAVITY FRACTURE ENGINE...', durationMs: 520 },
  { percent: 77, label: 'INDEXING WEAPON FORGE & BOSS ARENAS...', durationMs: 540 },
  { percent: 89, label: 'STABILIZING CHRONO-LASER GATES...', durationMs: 420 },
  { percent: 90, label: 'OPENING ERROR-404 ARCHIVE...', durationMs: 360 },
  { percent: 99, label: 'BYPASSING TIMELINE LOCK...', durationMs: 520 },
  { percent: 100, label: 'SYSTEM ONLINE · READY', durationMs: 340 },
];

export interface StorySlide {
  id: number;
  tag: string;
  title: string;
  body: string;
  accent: string;
  border: string;
}

export const STORY_SLIDES: StorySlide[] = [
  {
    id: 1,
    tag: 'REEL 01 // THE GLITCH',
    title: 'GONE IN A BLINK',
    body: 'One mistyped command tore Sector-404 wide open—and pulled UNIT-00 straight into Error 404 static.',
    accent: '#f43f5e',
    border: 'border-rose-500/70',
  },
  {
    id: 2,
    tag: 'REEL 02 // LOCKED OUT',
    title: 'THREE ROGUE WARDENS',
    body: 'WARDEN.SYS, CHRONO-SERAPH, and NULL-PRIME seized the timeline and chained the master UNDO core.',
    accent: '#f59e0b',
    border: 'border-amber-400/70',
  },
  {
    id: 3,
    tag: 'REEL 03 // BREAKTHROUGH',
    title: 'RUN THE GAUNTLET',
    body: 'Cross inverted rifts, open emerald skies, and obsidian citadels to reach the last gate.',
    accent: '#38bdf8',
    border: 'border-cyan-400/70',
  },
  {
    id: 4,
    tag: 'REEL 04 // ONE SWITCH LEFT',
    title: 'PRESS UNDO',
    body: 'UNIT-00 is still waiting on the other side of the portal. Beat NULL-PRIME and bring them home.',
    accent: '#facc15',
    border: 'border-yellow-300/80',
  },
];

export interface ReunionLine {
  speaker: 'UNIT-00' | FighterId | 'BOTH';
  side: 'left' | 'right' | 'center';
  text: string;
}

export function getReunionDialogue(activeFighter: FighterId): ReunionLine[] {
  return [
    {
      speaker: 'UNIT-00',
      side: 'right',
      text: 'Whoa... hello?! Wait—is that really the sky?',
    },
    {
      speaker: activeFighter,
      side: 'left',
      text: 'Hi! You made it back! You were trapped inside Error 404!',
    },
    {
      speaker: 'UNIT-00',
      side: 'right',
      text: 'Hello again, partner! I thought I was deleted for good...',
    },
    {
      speaker: activeFighter,
      side: 'left',
      text: 'Never leaving my co-pilot behind. Three bosses later, one UNDO did the trick.',
    },
    {
      speaker: 'UNIT-00',
      side: 'right',
      text: 'Haha, best rescue mission ever. Everything looks so bright again!',
    },
    {
      speaker: 'BOTH',
      side: 'center',
      text: 'YAYY!! WE DID IT!!',
    },
  ];
}

/** Returns the active stage metadata for a given progress percentage. */
export function getBootStageForProgress(pct: number): BootStage {
  let chosen = BOOT_STAGES[0];
  for (const s of BOOT_STAGES) {
    if (pct >= s.percent) chosen = s;
  }
  return chosen;
}

/** Clamped story slide navigation index. */
export function getNextSlideIndex(current: number, total = STORY_SLIDES.length): number {
  return Math.min(total - 1, Math.max(0, current + 1));
}

export function getPrevSlideIndex(current: number, total = STORY_SLIDES.length): number {
  return Math.min(total - 1, Math.max(0, current - 1));
}

/** Clean fallback partner fighter ID when assets/deleted_player.png is not uploaded yet. */
export function getFallbackPartnerFighter(activeFighter: FighterId): FighterId {
  return activeFighter === 'KAIRO-404' ? 'VEX-01' : 'KAIRO-404';
}

/** Smoothly maps flash progress [0..1] over 2.5s to flash opacity (fast surge, sustained peak, graceful fade). */
export function computeUndoFlashAlpha(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0 || p >= 1) return 0;
  if (p < 0.14) return p / 0.14;
  if (p < 0.68) return 1;
  return Math.max(0, 1 - (p - 0.68) / 0.32);
}

/** Parse #rrggbb hex to [r, g, b]. */
function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Linearly interpolate two #rrggbb colors into an rgb() string. */
export function lerpHexColor(fromHex: string, toHex: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHex(fromHex);
  const [r2, g2, b2] = parseHex(toHex);
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const b = Math.round(b1 + (b2 - b1) * k);
  return `rgb(${r}, ${g}, ${b})`;
}
