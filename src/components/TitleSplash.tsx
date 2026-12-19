import { useEffect, useMemo, useState } from 'react';
import { gameAudio } from '../game/audio';
import { ASSETS } from '../game/constants';

interface TitleSplashProps {
  onEnter: () => void;
}

interface StarDot {
  left: number;
  top: number;
  size: number;
  delay: number;
  dur: number;
  color: string;
}

/**
 * Cyber-Ancient Holographic Parchment Scroll modal.
 * Unrolls smoothly (max-height transition, 500ms) between two metallic-gold
 * rollers with glowing cyan end-caps; rolled back up via [ ROLL UP & CLOSE ].
 */
export function StoryScrollModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const t = window.setTimeout(() => setExpanded(true), 30);
      return () => window.clearTimeout(t);
    }
    setExpanded(false);
    const t = window.setTimeout(() => setMounted(false), 540);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!mounted) return null;

  const close = () => {
    gameAudio.playTone(340, 0.06);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
      onClick={close}
    >
      <style>{`
        @keyframes rune-pulse {
          0%, 100% { opacity: 0.55; text-shadow: 0 0 6px rgba(56,189,248,0.5); }
          50% { opacity: 1; text-shadow: 0 0 16px rgba(56,189,248,0.95); }
        }
        .rune-pulse { animation: rune-pulse 1.8s ease-in-out infinite; }
      `}</style>
      <div className="w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        {/* Top metallic-gold scroll roller with glowing cyan end-caps */}
        <div className="relative z-10 h-10 rounded-full bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-700 shadow-[0_4px_18px_rgba(250,204,21,0.45)]">
          <span className="absolute left-1 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.95)]" />
          <span className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.95)]" />
        </div>

        {/* Parchment body — unrolls smoothly over 500ms */}
        <div
          className="overflow-hidden transition-[max-height,opacity] duration-500 ease-out"
          style={{ maxHeight: expanded ? '85dvh' : '0px', opacity: expanded ? 1 : 0 }}
        >
          <div className="mx-1.5 max-h-[75dvh] overflow-y-auto border-x-4 border-amber-800/50 bg-gradient-to-b from-[#f7ecd0] via-[#f0dfb6] to-[#e5cf99] px-4 sm:px-6 py-4 sm:py-5 text-[#43301f] shadow-[inset_0_0_40px_rgba(120,80,20,0.25)] safe-area-padding">
            <div className="rune-pulse text-center font-mono-hud text-sm tracking-[0.45em] text-cyan-700">
              ◈ ▲ ◆ ▲ ◈ ▲ ◆ ▲ ◈
            </div>
            <h3 className="mt-3 text-center font-pixel text-sm tracking-wider text-[#7a5410] drop-shadow-[0_0_10px_rgba(56,189,248,0.5)]">
              ~ ARCHIVE SCROLL // SECTOR-404 ~
            </h3>
            <div className="mx-auto mt-3 h-px w-40 bg-gradient-to-r from-transparent via-amber-700/60 to-transparent" />
            <p className="mt-4 text-sm leading-relaxed">
              In the depths of the Quantum Mainframe, a fatal{' '}
              <span className="font-bold text-rose-700">404 purge command</span> was triggered by mistake—erasing{' '}
              <span className="font-bold">UNIT-00</span>, your trusted co-pilot, into the void.
            </p>
            <p className="mt-3 text-sm leading-relaxed">
              Three rogue sentinels—<span className="font-bold text-amber-800">WARDEN.SYS</span>,{' '}
              <span className="font-bold text-emerald-700">CHRONO-SERAPH</span>, and{' '}
              <span className="font-bold text-purple-800">NULL-PRIME</span>—have sealed the timeline to block any
              rollback.
            </p>
            <p className="mt-3 text-sm leading-relaxed">
              Cross the three fractured realms, breach <span className="font-bold">Kernel Zero</span>, and press the
              master <span className="font-bold text-amber-700">⟲ UNDO</span> switch to bring your partner home.
            </p>
            <div className="rune-pulse mt-4 text-center font-mono-hud text-sm tracking-[0.45em] text-cyan-700">
              ◈ ▼ ◆ ▼ ◈ ▼ ◆ ▼ ◈
            </div>
          </div>
        </div>

        {/* Bottom metallic-gold roller with ornate [ ROLL UP & CLOSE ] button */}
        <div className="relative z-10 h-10 rounded-full bg-gradient-to-b from-amber-200 via-yellow-400 to-amber-700 shadow-[0_4px_18px_rgba(250,204,21,0.45)]">
          <span className="absolute left-1 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.95)]" />
          <span className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_16px_rgba(56,189,248,0.95)]" />
          <button
            type="button"
            onClick={close}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border-2 border-amber-900/70 bg-gradient-to-b from-amber-100 to-amber-300 px-4 py-1 font-mono-hud text-[11px] font-bold tracking-[0.14em] text-[#5a3d10] shadow-[0_0_14px_rgba(56,189,248,0.6)] transition-transform hover:scale-105 active:scale-95"
          >
            [ ROLL UP &amp; CLOSE ]
          </button>
        </div>
      </div>
    </div>
  );
}

/** Hero Title Splash Screen — pixel-art cosmos, glowing emblem, and story scroll access. */
export function TitleSplash({ onEnter }: TitleSplashProps) {
  const [bgSrc, setBgSrc] = useState('/assets/bg_sprite.png');
  const [logoSrc, setLogoSrc] = useState('/assets/game_logo.png');
  const [scrollOpen, setScrollOpen] = useState(false);

  const stars = useMemo<StarDot[]>(() => {
    const palette = ['#e0f2fe', '#7dd3fc', '#c084fc', '#fde68a', '#f8fafc'];
    return Array.from({ length: 46 }, (_, i) => ({
      left: (i * 41.7 + 9) % 100,
      top: (i * 61.3 + 5) % 100,
      size: 1 + (i % 3),
      delay: (i % 8) * 0.4,
      dur: 1.6 + (i % 5) * 0.5,
      color: palette[i % palette.length],
    }));
  }, []);

  return (
    <div id="title-splash" className="fixed inset-0 z-30 select-none overflow-hidden">
      <style>{`
        @keyframes splash-twinkle {
          0%, 100% { opacity: 0.15; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.15); }
        }
        @keyframes emblem-float {
          0%, 100% { transform: translateY(-6px); }
          50% { transform: translateY(6px); }
        }
        @keyframes ring-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .splash-star { animation: splash-twinkle 2.6s ease-in-out infinite; }
        .emblem-float { animation: emblem-float 4.2s ease-in-out infinite; }
      `}</style>

      {/* Full-screen pixel-art space background */}
      <img
        src={bgSrc}
        onError={() => setBgSrc(ASSETS.bgSpriteFallback)}
        alt=""
        decoding="sync"
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover"
        style={{ imageRendering: 'pixelated' }}
      />

      {/* Twinkling starlight particles */}
      {stars.map((s, i) => (
        <span
          key={i}
          className="splash-star absolute rounded-full"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size * 2,
            height: s.size * 2,
            backgroundColor: s.color,
            boxShadow: `0 0 ${s.size * 3}px ${s.color}`,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}

      {/* Dark cosmic edge vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(5,3,13,0.05) 40%, rgba(5,3,13,0.72) 100%)',
        }}
      />

      {/* Hero content — fully responsive with safe-area insets */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-4 px-3 sm:px-6 py-4 sm:py-10 text-center safe-area-padding">
        {/* Circular glowing cyber-hero emblem — responsive */}
        <div className="emblem-float relative w-24 h-24 sm:w-32 md:w-36 sm:h-32 md:h-36">
          <div
            className="absolute -inset-2.5 rounded-full border border-dashed border-cyan-300/60"
            style={{ boxShadow: '0 0 22px rgba(56,189,248,0.5)', animation: 'ring-spin 14s linear infinite' }}
          />
          <div className="absolute inset-0 rounded-full border-2 border-amber-300/90 shadow-[0_0_30px_rgba(250,204,21,0.6),0_0_70px_rgba(56,189,248,0.35)]" />
          <img
            src={logoSrc}
            onError={() => setLogoSrc(ASSETS.kairoSprite)}
            alt="BACON_404 emblem"
            className="h-full w-full rounded-full object-cover"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Game title — responsive clamp sizing */}
        <h1
          id="splash-title"
          className="font-pixel bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-3xl sm:text-4xl md:text-5xl lg:text-6xl tracking-wider text-transparent drop-shadow-[0_4px_16px_rgba(245,158,11,0.55)]"
        >
          BACON_404
        </h1>
        <p className="font-mono-hud text-[10px] sm:text-[11px] font-bold tracking-[0.35em] text-cyan-300 drop-shadow-[0_0_10px_rgba(56,189,248,0.6)]">
          RESTORE THE DELETED TIMELINE
        </p>

        {/* Action buttons — responsive sizing */}
        <div className="mt-2 sm:mt-3 flex w-full max-w-md flex-col items-center gap-2.5 sm:gap-3.5">
          <button
            id="btn-enter-sector"
            type="button"
            onClick={() => {
              gameAudio.playTone(660, 0.12, 'triangle', 0.14);
              onEnter();
            }}
            className="w-full cursor-pointer rounded-xl border-2 border-amber-300/90 bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 py-3 sm:py-3.5 font-pixel text-[11px] sm:text-sm tracking-wider text-white shadow-[0_0_24px_rgba(249,115,22,0.5)] transition-transform hover:scale-[1.02] active:scale-95"
          >
            [ ▶ ENTER SECTOR-404 ]
          </button>
          <button
            id="btn-ancient-scroll"
            type="button"
            onClick={() => {
              gameAudio.playTone(540, 0.08);
              setScrollOpen(true);
            }}
            className="w-full cursor-pointer rounded-xl border-2 border-cyan-300/70 bg-slate-950/80 py-2.5 sm:py-3 font-pixel text-[10px] sm:text-[11px] tracking-widest text-cyan-200 shadow-[0_0_18px_rgba(56,189,248,0.25)] transition-colors hover:border-amber-400 hover:text-amber-200"
          >
            [ 📜 ANCIENT DATA SCROLL ]
          </button>
        </div>
      </div>

      {/* Cyber-Ancient Holographic Parchment Scroll modal */}
      <StoryScrollModal open={scrollOpen} onClose={() => setScrollOpen(false)} />
    </div>
  );
}
