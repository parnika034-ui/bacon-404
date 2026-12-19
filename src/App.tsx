import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { BootLoader } from './components/BootLoader';
import { ControlsPopup } from './components/ControlsPopup';
import { MobileControls } from './components/MobileControls';
import { StarfieldBg } from './components/StarfieldBg';
import { RulesModal, SettingsModal } from './components/GameModals';
import { StoryCutscene } from './components/StoryCutscene';
import { TitleSplash, StoryScrollModal } from './components/TitleSplash';
import { UndoFinale } from './components/UndoFinale';
import { gameAudio } from './game/audio';
import { ASSETS } from './game/constants';
import { BaconGameEngine } from './game/engine';
import type {
  AppAct,
  ArenaHudState,
  FighterId,
  FinaleSnapshot,
  GameScreenState,
  GameSettings,
  StarSpeed,
  TouchControlsMode,
} from './game/types';

const INITIAL_FINALE: FinaleSnapshot = {
  phase: 'none',
  cash: 0,
  fighter: 'KAIRO-404',
  difficulty: 1,
  flashProgress: 0,
  portalProgress: 0,
  dialogueIndex: 0,
};

const INITIAL_HUD: ArenaHudState = {
  nearForge: false,
  slowActive: false,
  controlsPopupOpen: false,
  shopOpen: false,
  isPaused: false,
};

export default function App() {
  const [selectedFighter, setSelectedFighter] = useState<FighterId>('KAIRO-404');
  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [appAct, setAppAct] = useState<AppAct>(() => {
    if (typeof window === 'undefined') return 'boot';
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'arena';
    if (params.get('skipboot') === '1') return 'title';
    return 'boot';
  });
  const [finaleSnapshot, setFinaleSnapshot] = useState<FinaleSnapshot>(INITIAL_FINALE);
  const [arenaHud, setArenaHud] = useState<ArenaHudState>(INITIAL_HUD);
  const [autoTouchCapable, setAutoTouchCapable] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [menuScrollOpen, setMenuScrollOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // CRT scanlines MUST start disabled (crtOn = false)
  const [settings, setSettings] = useState<GameSettings>({
    audioOn: true,
    volume: 0.55,
    crtOn: false,
    starSpeed: 'Cruise',
    touchControls: 'Auto',
  });

  // Detect touch-capable device or mobile/tablet viewport width (<= 1024px)
  useEffect(() => {
    const check = () => {
      const hasTouch =
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0);
      const narrow = typeof window !== 'undefined' && window.innerWidth <= 1024;
      const mobile = hasTouch || narrow;
      setAutoTouchCapable(mobile);
      setIsMobile(mobile);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BaconGameEngine | null>(null);
  const scanlinesRef = useRef<HTMLDivElement | null>(null);

  // Sync audio & CRT DOM overlay whenever settings change
  useEffect(() => {
    gameAudio.audioOn = settings.audioOn;
    gameAudio.volume = settings.volume;
    if (scanlinesRef.current) {
      scanlinesRef.current.style.display = settings.crtOn ? 'block' : 'none';
    }
  }, [settings]);

  // Mount Canvas 2D engine once
  useEffect(() => {
    document.body.dataset.state = 'title';
    const canvas = arenaCanvasRef.current;
    if (!canvas) return;

    const engine = new BaconGameEngine(canvas, {
      onStateChange: (next) => setScreenState(next),
      onExitToMenu: () => {
        setScreenState('title');
        setAppAct('title');
      },
      onFinaleChange: (snap) => setFinaleSnapshot(snap),
      onHudChange: (hud) => setArenaHud(hud),
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setAppAct('arena');
      engine.startGame('KAIRO-404');
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleSelectFighter = useCallback((fighter: FighterId) => {
    setSelectedFighter(fighter);
    engineRef.current?.setFighter(fighter);
    gameAudio.playTone(fighter === 'KAIRO-404' ? 520 : 420, 0.1);
  }, []);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setSettingsOpen(false);
    setRulesOpen(false);
    setAppAct('arena');
    engineRef.current?.startGame(selectedFighter);
  }, [selectedFighter]);

  const handleBootComplete = useCallback(() => {
    setAppAct('splash');
  }, []);

  const handleStoryFinish = useCallback(() => {
    setAppAct('title');
  }, []);

  // Support Enter/Space to start on title screen when no modal is open
  useEffect(() => {
    if (appAct !== 'title' || screenState !== 'title' || settingsOpen || rulesOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT') return;
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appAct, screenState, settingsOpen, rulesOpen, handleStart]);

  const cycleStarSpeed = useCallback(() => {
    setSettings((prev) => {
      const next: StarSpeed =
        prev.starSpeed === 'Cruise' ? 'Hyper' : prev.starSpeed === 'Hyper' ? 'Still' : 'Cruise';
      return { ...prev, starSpeed: next };
    });
    gameAudio.playTone(600, 0.06);
  }, []);

  const toggleAudio = useCallback(() => {
    setSettings((prev) => {
      const nextOn = !prev.audioOn;
      gameAudio.audioOn = nextOn;
      if (nextOn) gameAudio.playTone(660, 0.08);
      return { ...prev, audioOn: nextOn };
    });
  }, []);

  const toggleCrt = useCallback(() => {
    setSettings((prev) => ({ ...prev, crtOn: !prev.crtOn }));
    gameAudio.playTone(540, 0.06);
  }, []);

  const cycleTouchControls = useCallback(() => {
    setSettings((prev) => {
      const next: TouchControlsMode =
        prev.touchControls === 'Auto' ? 'On' : prev.touchControls === 'On' ? 'Off' : 'Auto';
      return { ...prev, touchControls: next };
    });
    gameAudio.playTone(580, 0.06);
  }, []);

  const inArena = screenState !== 'title';
  const showTitle = !inArena && appAct === 'title';
  const showSplash = !inArena && appAct === 'splash';
  const showTouchControls =
    inArena &&
    !arenaHud.isPaused &&
    !arenaHud.controlsPopupOpen &&
    finaleSnapshot.phase === 'none' &&
    (settings.touchControls === 'On' ||
      (settings.touchControls === 'Auto' && autoTouchCapable));

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#05030d]">
      {/* Start-page Pixel-Art Cosmic Background (instant preloaded img) */}
      {showTitle && (
        <div
          id="title-bg-sprite"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05030d]"
        >
          <img
            src={ASSETS.bgSpriteFallback}
            alt=""
            decoding="sync"
            fetchPriority="high"
            className="h-full w-full object-cover object-[50%_42%] scale-[1.06]"
            style={{ imageRendering: 'pixelated' }}
          />
          <div className="absolute inset-0 bg-[#05030d]/22" />
        </div>
      )}

      {/* Cosmic starfield background (blends softly over bg_sprite on title; unmounted in arena for max FPS) */}
      {!inArena && (
        <div className={showTitle ? 'pointer-events-none fixed inset-0 z-[1] opacity-55 mix-blend-screen' : 'pointer-events-none fixed inset-0 z-0'}>
          <StarfieldBg starSpeed={settings.starSpeed} />
        </div>
      )}

      {/* Optional CRT Scanlines Overlay — strictly hidden by default */}
      <div ref={scanlinesRef} id="scanlines" style={{ display: settings.crtOn ? 'block' : 'none' }} />

      {/* Act 2: Full-Bleed Animated Canvas Cinematic Cutscene */}
      {!inArena && appAct === 'story' && (
        <StoryCutscene selectedFighter={selectedFighter} onFinish={handleStoryFinish} />
      )}

      {/* Act 1.5: Hero Title Splash Screen (after BootLoader, before Main Menu) */}
      {showSplash && (
        <TitleSplash onEnter={() => {
          setAppAct('title');
          gameAudio.playTone(520, 0.1);
        }} />
      )}

      {/* Act 1: Space Boot Loading Screen + Blast-Door Shutter Reveal */}
      {!inArena && appAct === 'boot' && (
        <>
          <StoryCutscene
            selectedFighter={selectedFighter}
            interactive={false}
            onFinish={handleStoryFinish}
          />
          <BootLoader onComplete={handleBootComplete} />
        </>
      )}

      {/* Top Utility Row — dedicated full-width bar above title screen (STORY, CUTSCENE, STAR SPEED, AUDIO) */}
      {showTitle && (
        <div
          id="top-utility-bar"
          className="fixed top-0 left-0 right-0 z-20 w-full flex items-center justify-end gap-1.5 px-2 pt-1 shrink-0 safe-area-inset-left safe-area-inset-right"
        >
          <button
            id="btn-story-scroll"
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setRulesOpen(false);
              setMenuScrollOpen(true);
              gameAudio.playTone(540, 0.08);
            }}
            className="inline-flex cursor-pointer items-center gap-1 border border-amber-400/50 bg-slate-950/80 px-2.5 py-1.5 font-mono-hud text-[10px] sm:text-xs font-bold text-amber-200 whitespace-nowrap hover:border-amber-300 hover:text-amber-300"
          >
            📜 STORY
          </button>
          <button
            id="btn-replay-story"
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setRulesOpen(false);
              setAppAct('story');
              gameAudio.playTone(540, 0.08);
            }}
            className="inline-flex cursor-pointer items-center gap-1 border border-cyan-400/50 bg-slate-950/80 px-2.5 py-1.5 font-mono-hud text-[10px] sm:text-xs font-bold text-cyan-200 whitespace-nowrap hover:border-amber-400 hover:text-amber-300"
          >
            <BookOpen className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            CUTSCENE
          </button>
          <button
            id="btn-cruise"
            type="button"
            onClick={cycleStarSpeed}
            className="cruise-btn inline-flex cursor-pointer items-center gap-1 border border-purple-400/50 bg-slate-950/80 px-2.5 py-1.5 font-mono-hud text-[10px] sm:text-xs font-bold text-purple-200 whitespace-nowrap hover:border-amber-400 hover:text-amber-300"
          >
            <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            {settings.starSpeed}
          </button>
          <button
            id="btn-audio"
            type="button"
            aria-label={settings.audioOn ? 'Mute audio' : 'Unmute audio'}
            onClick={toggleAudio}
            className="audio-btn inline-flex h-7 w-7 sm:h-9 sm:w-9 cursor-pointer items-center justify-center border border-cyan-400/50 bg-slate-950/80 text-cyan-300 hover:border-amber-400 hover:text-amber-300"
          >
            {settings.audioOn ? <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
          </button>
        </div>
      )}

      {/* Player Status Pill — shown in-game only (top-left when playing) */}
      {showTitle && screenState !== 'title' && (
        <header
          id="top-header"
          className="fixed top-0 left-0 z-20 flex items-center px-3 py-2 safe-area-inset-left"
        >
          <div
            id="status-pill"
            className="status-pill flex items-center gap-2.5 sm:gap-3 rounded-full border border-cyan-400/75 bg-slate-950/85 px-3 py-2 shadow-[0_0_16px_rgba(56,189,248,0.18)] backdrop-blur-sm"
          >
            <div className="h-7 w-7 sm:h-9 sm:w-9 overflow-hidden rounded-full border border-cyan-400/80 bg-black">
              <img
                id="status-portrait"
                src={selectedFighter === 'KAIRO-404' ? ASSETS.kairoSprite : ASSETS.vexSprite}
                alt={selectedFighter}
                referrerPolicy="no-referrer"
                className="pixelated h-full w-full scale-150 object-cover object-top mix-blend-screen"
              />
            </div>
            <div className="flex flex-col">
              <span id="active-name" className="fighter-name font-mono-hud text-[10px] sm:text-xs font-bold text-white">
                {selectedFighter}
              </span>
              <span id="active-sub" className="fighter-weapon text-[9px] sm:text-[10px] text-cyan-300">
                {selectedFighter === 'KAIRO-404' ? 'Cyan Plasma Katana' : 'Singularity Core Orb'}
              </span>
            </div>
          </div>
        </header>
      )}

      {/* Title Screen — mobile-first 100dvh layout: header top, fighter cards middle, action bar bottom — LOCKED, no scroll */}
      {showTitle && (
        <main
          id="screen-title"
          className="fixed inset-0 z-10 h-[100dvh] w-full flex flex-col justify-between items-center px-3 py-2 sm:py-5 overflow-hidden overscroll-none touch-none select-none safe-area-inset-left safe-area-inset-right safe-area-inset-bottom"
        >
          {/* Content wrapper: scaled down on mobile (< 1024px) for breathing room, full scale on desktop */}
          <div className="w-full h-full flex flex-col justify-between items-center max-lg:scale-[0.9] max-lg:origin-center">
            {/* Compact Mobile-First Header — always visible at top */}
            <header className="w-full max-w-3xl flex flex-col items-center text-center shrink-0 pt-1">
            <h1
              id="title-logo"
              className="font-pixel font-black bg-gradient-to-b from-amber-300 via-orange-400 to-amber-500 bg-clip-text text-2xl sm:text-4xl md:text-5xl tracking-wider text-transparent drop-shadow-[0_4px_14px_rgba(245,158,11,0.5)] leading-tight mt-1"
            >
              BACON_404
            </h1>
            <p
              id="title-tagline"
              className="mt-1.5 font-pixel text-[8px] sm:text-[9px] tracking-widest text-cyan-300 drop-shadow-[0_2px_8px_rgba(56,189,248,0.5)]"
            >
              STOLEN PIXEL MODELS · ZERO MERCY · 60:00 LEFT.
            </p>
          </header>

          {/* Fighter Cards — horizontal layout on mobile: sprite left, stats right */}
          <section className="flex w-full max-w-2xl items-center justify-center my-auto shrink-0">
            <div id="fighter-row" className="fighter-row w-full grid grid-cols-2 gap-2 sm:gap-5">
              {/* KAIRO-404 Card */}
              <button
                type="button"
                data-fighter="kairo"
                onClick={() => handleSelectFighter('KAIRO-404')}
                className={`fighter-card group relative flex cursor-pointer flex-row lg:flex-col items-center gap-2.5 p-2 sm:p-4 lg:p-6 rounded-xl border-2 bg-slate-950/82 text-left backdrop-blur-sm transition-all ${
                  selectedFighter === 'KAIRO-404'
                    ? 'active border-amber-400/90 shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                    : 'border-white/20 hover:border-cyan-400/75'
                }`}
              >
                {/* Sprite — left on mobile, top on desktop */}
                <div className="flex w-14 h-14 sm:w-24 sm:h-24 lg:w-32 lg:h-32 shrink-0 items-center justify-center overflow-hidden mx-auto lg:mx-0">
                  <img
                    src={ASSETS.kairoSprite}
                    alt="KAIRO-404"
                    referrerPolicy="no-referrer"
                    className="pixelated h-full w-auto max-w-full object-contain object-center mix-blend-screen"
                    style={{ clipPath: 'inset(2% 10% 3% 10%)' }}
                  />
                </div>

                {/* Stats — right on mobile, below on desktop */}
                <div className="flex-1 min-w-0 text-left lg:text-center">
                  <div className="fighter-name font-pixel text-[11px] sm:text-xs text-white leading-snug">
                    KAIRO-404
                  </div>
                  <div className="fighter-weapon mt-0.5 font-mono-hud text-[11px] sm:text-xs text-cyan-300 leading-snug">
                    Neon Blade Striker
                  </div>
                  {/* Compact ability summary — mobile only (block lg:hidden) */}
                  <div className="mt-2 space-y-1.5 font-mono-hud text-[11px] sm:text-xs leading-snug block lg:hidden">
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Power</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-4/5 bg-cyan-400" />
                      </div>
                      <span className="text-slate-200">4/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Agility</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-full bg-amber-400" />
                      </div>
                      <span className="text-slate-200">5/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Range</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-3/5 bg-purple-400" />
                      </div>
                      <span className="text-slate-200">3/5</span>
                    </div>
                  </div>
                </div>

                {/* Hover Ability Card Tooltip — desktop only (lg:block), hidden on mobile */}
                <div className="ability-tooltip absolute -top-2 right-full z-30 mr-3 hidden lg:block w-56 sm:w-64 border border-cyan-400/70 bg-[#0b1020] p-3 sm:p-4 shadow-2xl">
                  <div className="font-pixel text-[9px] text-cyan-300">KAIRO-404</div>
                  <div className="mt-1 font-mono-hud text-[9px] text-slate-400">
                    Neon Blade Striker · Plasma Katana
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-slate-200">
                    High-speed cyber swordsman armed with a phase-forged cyan plasma katana.
                  </p>
                  <div className="mt-3 space-y-1.5 font-mono-hud text-[9px]">
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Power</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-4/5 bg-cyan-400" />
                      </div>
                      <span className="text-slate-200">4/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Agility</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-full bg-amber-400" />
                      </div>
                      <span className="text-slate-200">5/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Range</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-3/5 bg-purple-400" />
                      </div>
                      <span className="text-slate-200">3/5</span>
                    </div>
                  </div>
                </div>
              </button>

              {/* VEX-01 Card */}
              <button
                type="button"
                data-fighter="vex"
                onClick={() => handleSelectFighter('VEX-01')}
                className={`fighter-card group relative flex cursor-pointer flex-row lg:flex-col items-center gap-2.5 p-2 sm:p-4 lg:p-6 rounded-xl border-2 bg-slate-950/82 text-left backdrop-blur-sm transition-all ${
                  selectedFighter === 'VEX-01'
                    ? 'active border-amber-400/90 shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                    : 'border-white/20 hover:border-rose-400/75'
                }`}
              >
                {/* Sprite — left on mobile, top on desktop */}
                <div className="flex w-14 h-14 sm:w-24 sm:h-24 lg:w-32 lg:h-32 shrink-0 items-center justify-center overflow-hidden mx-auto lg:mx-0">
                  <img
                    src={ASSETS.vexSprite}
                    alt="VEX-01"
                    referrerPolicy="no-referrer"
                    className="pixelated h-full w-auto max-w-full object-contain object-center mix-blend-screen"
                    style={{ clipPath: 'inset(2% 10% 3% 10%)' }}
                  />
                </div>

                {/* Stats — right on mobile, below on desktop */}
                <div className="flex-1 min-w-0 text-left lg:text-center">
                  <div className="fighter-name font-pixel text-[11px] sm:text-xs text-white leading-snug">
                    VEX-01
                  </div>
                  <div className="fighter-weapon mt-0.5 font-mono-hud text-[11px] sm:text-xs text-rose-300 leading-snug">
                    Singularity Core Orb
                  </div>
                  {/* Compact ability summary — mobile only (block lg:hidden) */}
                  <div className="mt-2 space-y-1.5 font-mono-hud text-[11px] sm:text-xs leading-snug block lg:hidden">
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Power</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-full bg-rose-400" />
                      </div>
                      <span className="text-slate-200">5/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Agility</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-4/5 bg-amber-400" />
                      </div>
                      <span className="text-slate-200">4/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Range</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-full bg-purple-400" />
                      </div>
                      <span className="text-slate-200">5/5</span>
                    </div>
                  </div>
                </div>

                {/* Hover Ability Card Tooltip — desktop only (lg:block), hidden on mobile */}
                <div className="ability-tooltip absolute -top-2 left-full z-30 ml-3 hidden lg:block w-56 sm:w-64 border border-rose-400/70 bg-[#0b1020] p-3 sm:p-4 shadow-2xl">
                  <div className="font-pixel text-[9px] text-rose-300">VEX-01</div>
                  <div className="mt-1 font-mono-hud text-[9px] text-slate-400">
                    Crimson Void Rogue · Core Orb
                  </div>
                  <p className="mt-2 text-[11px] leading-snug text-slate-200">
                    Stealth-hooded technomancer channeling bouncing crimson singularity spheres.
                  </p>
                  <div className="mt-3 space-y-1.5 font-mono-hud text-[9px]">
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Power</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-full bg-rose-400" />
                      </div>
                      <span className="text-slate-200">5/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Agility</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-4/5 bg-amber-400" />
                      </div>
                      <span className="text-slate-200">4/5</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 text-slate-400">Range</span>
                      <div className="h-1.5 flex-1 bg-slate-800">
                        <div className="h-full w-full bg-purple-400" />
                      </div>
                      <span className="text-slate-200">5/5</span>
                    </div>
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Active Player Label — hidden on mobile, shown on desktop */}
          <p id="active-player-label" className="hidden sm:block font-mono-hud text-[10px] sm:text-xs text-slate-400 shrink-0">
            Click either fighter to equip · Active Player: {selectedFighter}
          </p>

          {/* Bottom Action & Menu Bar — always visible, wrapped flex */}
          <footer className="w-full max-w-2xl flex flex-wrap items-center justify-center gap-2 pb-2 sm:pb-4 shrink-0">
            {/* Primary: START MISSION */}
            <button
              id="btn-start"
              type="button"
              data-start="true"
              onClick={handleStart}
              className="btn-start cursor-pointer rounded-xl border-2 border-amber-300/90 bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 px-4 sm:px-6 py-2 sm:py-2.5 font-pixel text-[11px] sm:text-sm tracking-wider text-white shadow-[0_0_20px_rgba(249,115,22,0.45)] transition-transform hover:scale-[1.02] whitespace-nowrap"
            >
              [ ▶ START MISSION ]
            </button>

            {/* Secondary buttons: SETTINGS, RULES & CONDITIONS, STORY */}
            <button
              id="btn-settings"
              type="button"
              onClick={() => {
                setRulesOpen(false);
                setSettingsOpen(true);
                gameAudio.playTone(480, 0.07);
              }}
              className="btn-secondary cursor-pointer rounded-xl border border-amber-400/70 bg-slate-950/82 px-3 py-1.5 sm:px-4 sm:py-2 font-pixel text-xs sm:text-[11px] tracking-widest text-amber-200 transition-colors hover:border-cyan-400 hover:text-cyan-200 whitespace-nowrap"
            >
              [ ⚙ SETTINGS ]
            </button>
            <button
              id="btn-rules"
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setRulesOpen(true);
                gameAudio.playTone(480, 0.07);
              }}
              className="btn-secondary cursor-pointer rounded-xl border border-amber-400/70 bg-slate-950/82 px-3 py-1.5 sm:px-4 sm:py-2 font-pixel text-xs sm:text-[11px] tracking-widest text-amber-200 transition-colors hover:border-purple-400 hover:text-purple-200 whitespace-nowrap"
            >
              [ 📜 RULES &amp; CONDITIONS ]
            </button>
            <button
              id="btn-story"
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setRulesOpen(false);
                setMenuScrollOpen(true);
                gameAudio.playTone(540, 0.08);
              }}
              className="btn-secondary cursor-pointer rounded-xl border border-cyan-400/70 bg-slate-950/82 px-3 py-1.5 sm:px-4 sm:py-2 font-pixel text-xs sm:text-[11px] tracking-widest text-cyan-200 transition-colors hover:border-amber-400 hover:text-amber-200 whitespace-nowrap"
            >
              [ 📖 STORY ]
            </button>
          </footer>
          </div>
        </main>
      )}

      {/* Settings Modal (z-index: 9999) */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => {
          setSettingsOpen(false);
          gameAudio.playTone(340, 0.06);
        }}
        onToggleAudio={toggleAudio}
        onVolumeChange={(v) => setSettings((prev) => ({ ...prev, volume: v }))}
        onToggleCrt={toggleCrt}
        onCycleStarSpeed={cycleStarSpeed}
        onCycleTouchControls={cycleTouchControls}
      />

      {/* Rules Modal (z-index: 9999) */}
      <RulesModal
        open={rulesOpen}
        onClose={() => {
          setRulesOpen(false);
          gameAudio.playTone(340, 0.06);
        }}
      />

      {/* Cyber-Ancient Data Scroll (from Main Menu 📜 STORY button) */}
      <StoryScrollModal open={menuScrollOpen} onClose={() => setMenuScrollOpen(false)} />

      {/* Fullscreen Gameplay Arena Canvas */}
      <div
        id="screen-arena"
        className="fixed inset-0 z-40"
        style={{ display: inArena ? 'block' : 'none', touchAction: 'none' }}
      >
        <canvas
          ref={arenaCanvasRef}
          id="arena-canvas"
          data-testid="arena-canvas"
          style={{ touchAction: 'none' }}
          className="block h-full w-full bg-[#090617]"
        />
      </div>

      {/* Multi-Touch On-Screen Mobile Controls */}
      <MobileControls
        visible={showTouchControls}
        nearForge={arenaHud.nearForge}
        slowActive={arenaHud.slowActive}
        shopOpen={arenaHud.shopOpen}
        onMoveLeft={(p) => engineRef.current?.setVirtualMoveLeft(p)}
        onMoveRight={(p) => engineRef.current?.setVirtualMoveRight(p)}
        onJump={(p) => engineRef.current?.setVirtualJump(p)}
        onAttack={(p) => engineRef.current?.setVirtualAttack(p)}
        onDash={() => engineRef.current?.triggerDashAction()}
        onToggleSlow={() => engineRef.current?.toggleSlowMo()}
        onToggleForge={() => engineRef.current?.toggleForge()}
      />

      {/* Post-Banner Controls Guide Popup (also re-opened via ? icon next to Pause) */}
      {inArena && (
        <ControlsPopup
          open={arenaHud.controlsPopupOpen}
          onClose={() => engineRef.current?.setControlsPopupOpen(false)}
        />
      )}

      {/* Act 3: Level 03 [ ⟲ EXECUTE UNDO ] Prompt, Flash, Portal Exit, Dialogue & Partner Reunion Finale */}
      {inArena && (
        <UndoFinale
          snapshot={finaleSnapshot}
          onExecuteUndo={() => engineRef.current?.executeUndo()}
          onAdvanceDialogue={() => engineRef.current?.advanceReunionDialogue()}
          onContinueFinale={() => engineRef.current?.openReunionSummary()}
          onNewGamePlus={() => engineRef.current?.startNewGamePlus()}
          onReturnToTitle={() => engineRef.current?.exitToMenu()}
        />
      )}
    </div>
  );
}
