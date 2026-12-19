import { useEffect, useMemo, useRef, useState } from 'react';
import { gameAudio } from '../game/audio';
import { BOOT_STAGES } from '../game/narrative';

interface BootLoaderProps {
  onComplete: () => void;
}

interface StarDot {
  left: number;
  top: number;
  size: number;
  delay: number;
  dur: number;
  color: string;
}

const TOTAL_SEGMENTS = 20;

export function BootLoader({ onComplete }: BootLoaderProps) {
  const [stageIndex, setStageIndex] = useState(0);
  const [phase, setPhase] = useState<'loading' | 'pulse' | 'opening' | 'done'>('loading');
  const completedRef = useRef(false);

  const stars = useMemo<StarDot[]>(() => {
    const palette = ['#e0f2fe', '#7dd3fc', '#c084fc', '#fde68a', '#f8fafc'];
    return Array.from({ length: 68 }, (_, i) => ({
      left: (i * 37.3 + 11) % 100,
      top: (i * 53.7 + 7) % 100,
      size: 1 + (i % 3),
      delay: (i % 9) * 0.35,
      dur: 1.8 + (i % 5) * 0.55,
      color: palette[i % palette.length],
    }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    let idx = 0;
    let timer: number | undefined;

    const advance = () => {
      if (cancelled) return;
      const stage = BOOT_STAGES[idx];
      setStageIndex(idx);

      if (idx < BOOT_STAGES.length - 1) {
        timer = window.setTimeout(() => {
          idx += 1;
          advance();
        }, stage.durationMs);
      } else {
        // Reached 100% — pulse cyan 250ms, play chime, then open blast-door shutters over 650ms
        setPhase('pulse');
        gameAudio.playBootChime();
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setPhase('opening');
          timer = window.setTimeout(() => {
            if (cancelled) return;
            setPhase('done');
            if (!completedRef.current) {
              completedRef.current = true;
              onComplete();
            }
          }, 680);
        }, 250);
      }
    };

    advance();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [onComplete]);

  if (phase === 'done') return null;

  const currentStage = BOOT_STAGES[stageIndex] ?? BOOT_STAGES[0];
  const percent = currentStage.percent;
  const filledSegments = Math.round((percent / 100) * TOTAL_SEGMENTS);
  const opening = phase === 'opening';
  const pulsing = phase === 'pulse';

  return (
    <div
      id="boot-loader"
      data-testid="boot-loader"
      data-phase={phase}
      data-percent={percent}
      className="fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* Top Armored Blast-Door Shutter */}
      <div
        id="shutter-top"
        className="fixed inset-x-0 top-0 h-1/2 overflow-hidden transition-transform duration-[650ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
        style={{
          transform: opening ? 'translateY(-100%)' : 'translateY(0%)',
          background: 'linear-gradient(180deg, #05030e 0%, #09061a 100%)',
          borderBottom: '2px solid #38bdf8',
          boxShadow: pulsing
            ? '0 0 42px rgba(56, 189, 248, 0.95), inset 0 -18px 48px rgba(56, 189, 248, 0.32)'
            : '0 0 18px rgba(56, 189, 248, 0.55)',
        }}
      >
        {/* Subtle armored seam rivets & plating */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(56,189,248,0.12) 0px, rgba(56,189,248,0.12) 1px, transparent 1px, transparent 28px)',
          }}
        />
        <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] bg-gradient-to-r from-transparent via-cyan-300 to-transparent" />
        {/* Drifting stars on upper panel */}
        {stars
          .filter((s) => s.top < 50)
          .map((s, i) => (
            <span
              key={`st-${i}`}
              className="pointer-events-none absolute rounded-full"
              style={{
                left: `${s.left}%`,
                top: `${s.top * 2}%`,
                width: s.size,
                height: s.size,
                backgroundColor: s.color,
                animation: `twinkleStar ${s.dur}s ease-in-out ${s.delay}s infinite`,
              }}
            />
          ))}
      </div>

      {/* Bottom Armored Blast-Door Shutter */}
      <div
        id="shutter-bottom"
        className="fixed inset-x-0 bottom-0 h-1/2 overflow-hidden transition-transform duration-[650ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
        style={{
          transform: opening ? 'translateY(100%)' : 'translateY(0%)',
          background: 'linear-gradient(180deg, #09061a 0%, #05030e 100%)',
          borderTop: '2px solid #c084fc',
          boxShadow: pulsing
            ? '0 0 42px rgba(56, 189, 248, 0.95), inset 0 18px 48px rgba(192, 132, 252, 0.35)'
            : '0 0 18px rgba(192, 132, 252, 0.55)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(192,132,252,0.12) 0px, rgba(192,132,252,0.12) 1px, transparent 1px, transparent 28px)',
          }}
        />
        <div className="pointer-events-none absolute top-0 right-0 left-0 h-[3px] bg-gradient-to-r from-transparent via-purple-300 to-transparent" />
        {stars
          .filter((s) => s.top >= 50)
          .map((s, i) => (
            <span
              key={`sb-${i}`}
              className="pointer-events-none absolute rounded-full"
              style={{
                left: `${s.left}%`,
                top: `${(s.top - 50) * 2}%`,
                width: s.size,
                height: s.size,
                backgroundColor: s.color,
                animation: `twinkleStar ${s.dur}s ease-in-out ${s.delay}s infinite`,
              }}
            />
          ))}
      </div>

      {/* Centered Orbital Core + Glitch Emblem + Segmented Plasma Bar (fades as doors split) */}
      <div
        className={`relative z-10 flex h-full w-full flex-col items-center justify-center px-3 sm:px-6 transition-all duration-300 safe-area-padding ${
          opening ? 'scale-105 opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        {/* Rotating Holographic Orbital Rings & Glowing Cyan/Violet Core — responsive */}
        <div className="relative mb-6 sm:mb-8 flex w-32 h-32 sm:w-44 sm:h-44 md:w-48 md:h-48 items-center justify-center">
          <div className="orbit-cw absolute inset-0 rounded-full border border-dashed border-cyan-400/55" />
          <div
            className="orbit-ccw absolute inset-3 rounded-full border-2 border-purple-400/60"
            style={{
              borderTopColor: '#38bdf8',
              borderBottomColor: 'transparent',
            }}
          />
          <div
            className="orbit-cw absolute inset-7 rounded-full border border-cyan-300/70"
            style={{
              borderLeftColor: 'transparent',
              borderRightColor: '#c084fc',
            }}
          />
          {/* Core glow — responsive */}
          <div
            className="flex w-16 h-16 sm:w-20 sm:h-20 items-center justify-center rounded-full border border-cyan-200/80 transition-all duration-200"
            style={{
              background: pulsing
                ? 'radial-gradient(circle, #ffffff 0%, #38bdf8 55%, rgba(168,85,247,0.4) 100%)'
                : 'radial-gradient(circle, #e0f2fe 0%, #38bdf8 38%, #7c3aed 82%, transparent 100%)',
              boxShadow: pulsing
                ? '0 0 65px rgba(56, 189, 248, 1), 0 0 110px rgba(192, 132, 252, 0.85)'
                : '0 0 38px rgba(56, 189, 248, 0.7), 0 0 68px rgba(124, 58, 237, 0.45)',
            }}
          >
            <span className="font-mono-hud text-xs sm:text-sm font-bold text-slate-950">{percent}%</span>
          </div>
        </div>

        {/* Glitch-Neon Emblem — responsive */}
        <h1 className="font-pixel glitch-neon text-center text-2xl sm:text-3xl md:text-4xl tracking-wider text-white">
          BACON_404
        </h1>
        <p className="mt-3 sm:mt-4 text-center font-mono-hud text-[10px] sm:text-[11px] tracking-[0.2em] text-cyan-300/90">
          SECTOR-404 NEURAL TIMELINE INITIALIZING...
        </p>

        {/* Segmented Plasma Progress Bar — responsive */}
        <div className="mt-6 sm:mt-8 w-full max-w-md border border-cyan-400/50 bg-[#05030e]/90 p-2 sm:p-3 shadow-[0_0_24px_rgba(56,189,248,0.22)]">
          <div className="mb-2 flex items-center justify-between font-mono-hud text-[10px] sm:text-[11px]">
            <span className={pulsing ? 'font-bold text-cyan-200' : 'text-cyan-300/90'}>
              {currentStage.label}
            </span>
            <span className="font-bold text-amber-300">{String(percent).padStart(3, '0')}%</span>
          </div>
          <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-0.5 sm:gap-1">
            {Array.from({ length: TOTAL_SEGMENTS }).map((_, i) => {
              const active = i < filledSegments;
              const isTip = active && i === filledSegments - 1;
              return (
                <div
                  key={i}
                  className="h-2.5 sm:h-3 transition-all duration-150"
                  style={{
                    backgroundColor: active
                      ? pulsing
                        ? '#e0f2fe'
                        : isTip
                        ? '#fde047'
                        : i < TOTAL_SEGMENTS * 0.5
                        ? '#38bdf8'
                        : '#a855f7'
                      : 'rgba(30, 41, 59, 0.75)',
                    boxShadow: active
                      ? pulsing
                        ? '0 0 8px #38bdf8'
                        : isTip
                        ? '0 0 6px #facc15'
                        : '0 0 5px rgba(56,189,248,0.6)'
                      : 'none',
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Brief full-screen cyan flash pulse right at 100% */}
      {pulsing && (
        <div
          className="pointer-events-none fixed inset-0 z-20"
          style={{
            background:
              'radial-gradient(circle, rgba(56,189,248,0.34) 0%, rgba(168,85,247,0.12) 60%, transparent 100%)',
          }}
        />
      )}
    </div>
  );
}
