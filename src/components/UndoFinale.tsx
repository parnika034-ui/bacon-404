import { useEffect, useMemo, useState } from 'react';
import { ASSETS } from '../game/constants';
import {
  computeUndoFlashAlpha,
  getFallbackPartnerFighter,
  getReunionDialogue,
} from '../game/narrative';
import type { FinaleSnapshot } from '../game/types';

interface UndoFinaleProps {
  snapshot: FinaleSnapshot;
  onExecuteUndo: () => void;
  onAdvanceDialogue: () => void;
  onContinueFinale: () => void;
  onNewGamePlus: () => void;
  onReturnToTitle: () => void;
}

interface ConfettiPiece {
  left: number;
  size: number;
  color: string;
  delay: number;
  dur: number;
  round: boolean;
}

/** Auto-detects /assets/deleted_player.{png,jpg,webp} with graceful fallback to the alternate fighter sprite. */
function useDeletedPartnerSrc(activeFighter: FinaleSnapshot['fighter']): {
  src: string;
  isCustom: boolean;
} {
  const fallbackFighter = getFallbackPartnerFighter(activeFighter);
  const fallbackSrc = fallbackFighter === 'KAIRO-404' ? ASSETS.kairoSprite : ASSETS.vexSprite;
  const [resolved, setResolved] = useState<{ src: string; isCustom: boolean }>({
    src: fallbackSrc,
    isCustom: false,
  });

  useEffect(() => {
    let cancelled = false;
    const candidates = ASSETS.deletedPlayerCandidates;

    const tryNext = (idx: number) => {
      if (cancelled) return;
      if (idx >= candidates.length) {
        setResolved({ src: fallbackSrc, isCustom: false });
        return;
      }
      const img = new Image();
      img.onload = () => {
        if (!cancelled && img.naturalWidth > 0) {
          setResolved({ src: candidates[idx], isCustom: true });
        } else {
          tryNext(idx + 1);
        }
      };
      img.onerror = () => tryNext(idx + 1);
      img.src = candidates[idx];
    };

    tryNext(0);
    return () => {
      cancelled = true;
    };
  }, [fallbackSrc]);

  return resolved;
}

export function UndoFinale({
  snapshot,
  onExecuteUndo,
  onAdvanceDialogue,
  onContinueFinale,
  onNewGamePlus,
  onReturnToTitle,
}: UndoFinaleProps) {
  const { phase, cash, fighter, difficulty, flashProgress, dialogueIndex } = snapshot;
  const partner = useDeletedPartnerSrc(fighter);
  const activeSrc = fighter === 'KAIRO-404' ? ASSETS.kairoSprite : ASSETS.vexSprite;
  const partnerLabel = partner.isCustom
    ? 'UNIT-00 (RESTORED)'
    : `${getFallbackPartnerFighter(fighter)} (UNIT-00)`;

  const dialogue = useMemo(() => getReunionDialogue(fighter), [fighter]);
  const safeIdx = Math.max(0, Math.min(dialogue.length - 1, dialogueIndex));
  const currentLine = dialogue[safeIdx];
  const isFinalLine = safeIdx >= dialogue.length - 1;

  const confetti = useMemo<ConfettiPiece[]>(() => {
    const colors = ['#facc15', '#38bdf8', '#f472b6', '#fef08a', '#c084fc', '#34d399'];
    return Array.from({ length: 56 }, (_, i) => ({
      left: (i * 23.7 + 4) % 98,
      size: 5 + (i % 6),
      color: colors[i % colors.length],
      delay: (i % 12) * 0.24,
      dur: 2.6 + (i % 5) * 0.52,
      round: i % 3 === 0,
    }));
  }, []);

  // Keyboard shortcuts for prompt & dialogue progression
  useEffect(() => {
    if (phase === 'prompt') {
      const onKey = (e: KeyboardEvent) => {
        if (e.code === 'KeyU' || e.code === 'Enter') {
          e.preventDefault();
          onExecuteUndo();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
    if (phase === 'dialogue') {
      const onKey = (e: KeyboardEvent) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (isFinalLine) onContinueFinale();
          else onAdvanceDialogue();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
  }, [phase, isFinalLine, onExecuteUndo, onAdvanceDialogue, onContinueFinale]);

  if (phase === 'none') return null;

  const flashAlpha = phase === 'flash' ? computeUndoFlashAlpha(flashProgress) : 0;
  const showCongrats = phase === 'portal' || phase === 'dialogue';

  return (
    <>
      {/* Phase 1: Dramatic Glowing Terminal Prompt */}
      {phase === 'prompt' && (
        <div
          id="undo-prompt-overlay"
          data-testid="undo-prompt"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/45 px-6 text-center backdrop-blur-[2px]"
        >
          <div className="w-full max-w-xl border-2 border-yellow-300 bg-[#0b0816]/95 p-8 shadow-[0_0_60px_rgba(250,204,21,0.35)]">
            <div className="font-mono-hud text-xs font-bold tracking-[0.22em] text-rose-400">
              KERNEL ZERO // CORE BREACHED
            </div>
            <h2 className="mt-3 font-pixel text-sm leading-relaxed text-yellow-300 sm:text-base">
              NULL-PRIME TERMINATED · KERNEL UNDO UNLOCKED
            </h2>
            <p className="mt-3 font-mono-hud text-xs text-slate-300">
              Master rollback switch exposed. Ready to restore deleted co-pilot UNIT-00 from Error 404.
            </p>
            <button
              id="btn-execute-undo"
              data-testid="btn-execute-undo"
              type="button"
              onClick={onExecuteUndo}
              className="undo-pulse-btn mt-7 inline-flex cursor-pointer items-center justify-center border-2 border-white bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 px-8 py-4 font-pixel text-xs tracking-wider text-slate-950 transition-transform hover:scale-105 sm:text-sm"
            >
              [ ⟲ EXECUTE UNDO ]
            </button>
            <div className="mt-4 font-mono-hud text-[11px] text-amber-200/80">
              Click above or press [U] / [ENTER]
            </div>
          </div>
        </div>
      )}

      {/* Phase 2: 2.5-Second Bright Yellow-White Flash */}
      {phase === 'flash' && (
        <div
          id="undo-flash-overlay"
          data-testid="undo-flash"
          className="pointer-events-none fixed inset-0 z-50"
          style={{
            opacity: flashAlpha,
            background:
              'radial-gradient(circle at 50% 48%, #ffffff 0%, #fef08a 42%, #facc15 80%, #38bdf8 100%)',
          }}
        />
      )}

      {/* Phase 3 & 4: Floating Congratulations Banner + Sparkles over Live Arena Portal */}
      {showCongrats && (
        <>
          <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
            {confetti.map((p, i) => (
              <span
                key={i}
                className={`absolute top-0 ${p.round ? 'rounded-full' : ''}`}
                style={{
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.round ? p.size : p.size * 1.6,
                  backgroundColor: p.color,
                  boxShadow: `0 0 10px ${p.color}`,
                  animation: `confettiFall ${p.dur}s linear ${p.delay}s infinite`,
                }}
              />
            ))}
          </div>

          <div
            data-testid="undo-congrats-banner"
            className="pointer-events-none fixed inset-x-0 top-14 z-50 flex flex-col items-center px-4 text-center sm:top-16"
          >
            <h2 className="font-pixel text-sm leading-relaxed text-yellow-200 drop-shadow-[0_0_24px_rgba(250,204,21,0.95)] sm:text-xl">
              ★ CONGRATULATIONS! ★
            </h2>
            <div className="mt-1.5 font-mono-hud text-[11px] font-bold tracking-[0.22em] text-cyan-100 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] sm:text-xs">
              {phase === 'portal'
                ? 'PORTAL STABILIZED · UNIT-00 RETURNING...'
                : 'ERROR 404 UNDONE · CO-PILOT RESTORED'}
            </div>
          </div>
        </>
      )}

      {/* Phase 4: Interactive Tap-to-Proceed Reunion Conversation directly over live portal scene */}
      {phase === 'dialogue' && (
        <div
          id="undo-dialogue-overlay"
          data-testid="undo-dialogue"
          onClick={() => {
            if (!isFinalLine) onAdvanceDialogue();
          }}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-end px-5 pb-10 sm:pb-14 ${
            !isFinalLine ? 'cursor-pointer' : ''
          }`}
        >
          {/* Floating Dialogue Line anchored cleanly in the upper-middle sky above the characters */}
          <div className="pointer-events-none mb-auto mt-36 flex w-full max-w-2xl flex-col sm:mt-40">
            <div
              className={`flex w-full ${
                currentLine.side === 'left'
                  ? 'justify-start'
                  : currentLine.side === 'right'
                  ? 'justify-end'
                  : 'justify-center'
              }`}
            >
              <div
                className={`max-w-md rounded-2xl border-2 px-5 py-3.5 text-left shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all ${
                  currentLine.side === 'left'
                    ? 'border-cyan-300/90 bg-slate-950/80 text-cyan-50'
                    : currentLine.side === 'right'
                    ? 'border-yellow-300/90 bg-slate-950/80 text-yellow-50'
                    : 'border-amber-200 bg-gradient-to-r from-cyan-950/90 via-slate-950/90 to-amber-950/90 text-center text-yellow-200'
                }`}
              >
                <div
                  className={`font-pixel text-[9px] tracking-widest ${
                    currentLine.side === 'left'
                      ? 'text-cyan-300'
                      : currentLine.side === 'right'
                      ? 'text-yellow-300'
                      : 'text-amber-200'
                  }`}
                >
                  {currentLine.speaker}
                </div>
                <p
                  data-testid="dialogue-line-text"
                  className={`mt-1.5 font-mono-hud leading-snug ${
                    currentLine.side === 'center'
                      ? 'text-lg font-extrabold tracking-wide text-yellow-200 sm:text-2xl'
                      : 'text-sm font-semibold sm:text-base'
                  }`}
                >
                  {currentLine.text}
                </p>
              </div>
            </div>
          </div>

          {/* Bottom hint or borderless CONTINUE button on final line */}
          <div className="flex flex-col items-center gap-3">
            {isFinalLine ? (
              <button
                id="btn-dialogue-continue"
                data-testid="btn-dialogue-continue"
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onContinueFinale();
                }}
                className="cursor-pointer bg-transparent px-8 py-3 font-pixel text-sm tracking-[0.22em] text-yellow-200 drop-shadow-[0_0_18px_rgba(250,204,21,0.95)] transition-transform duration-200 hover:scale-110 hover:text-white active:scale-95 sm:text-base"
              >
                CONTINUE →
              </button>
            ) : (
              <div className="pointer-events-none animate-pulse font-mono-hud text-xs font-bold tracking-[0.2em] text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                TAP ANYWHERE TO CONTINUE · {safeIdx + 1}/{dialogue.length}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phase 5: Classic Celebratory Reunion Summary Popup Card */}
      {phase === 'reunion' && (
        <div
          id="undo-reunion-overlay"
          data-testid="undo-reunion"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-5 py-6 text-center"
          style={{
            background:
              'linear-gradient(180deg, rgba(12,74,110,0.42) 0%, rgba(56,189,248,0.18) 48%, rgba(253,224,71,0.22) 100%)',
          }}
        >
          {/* Continuous Falling Digital Sparkles & Confetti */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden">
            {confetti.map((p, i) => (
              <span
                key={i}
                className={`absolute top-0 ${p.round ? 'rounded-full' : ''}`}
                style={{
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.round ? p.size : p.size * 1.6,
                  backgroundColor: p.color,
                  boxShadow: `0 0 8px ${p.color}`,
                  animation: `confettiFall ${p.dur}s linear ${p.delay}s infinite`,
                }}
              />
            ))}
          </div>

          {/* Celebratory Card */}
          <div className="relative z-10 w-full max-w-2xl border-2 border-yellow-300 bg-[#061826]/90 p-6 shadow-[0_0_65px_rgba(250,204,21,0.4)] backdrop-blur-sm sm:p-8">
            <h2 className="font-pixel text-sm leading-relaxed text-yellow-300 drop-shadow-[0_0_16px_rgba(250,204,21,0.7)] sm:text-lg">
              ★ CONGRATULATIONS! UNDO COMPLETE ★
            </h2>
            <p className="mt-3 font-mono-hud text-xs font-bold tracking-wider text-cyan-200 sm:text-sm">
              ERROR 404 RESOLVED — YOUR PARTNER HAS BEEN RESTORED TO THE TIMELINE!
            </p>

            {/* Side-by-Side Reunion Portrait Showcase */}
            <div className="mt-6 flex items-end justify-center gap-6 border-y border-cyan-300/30 bg-gradient-to-b from-cyan-950/35 to-amber-500/15 py-5 sm:gap-12">
              <div className="flex flex-col items-center">
                <img
                  src={activeSrc}
                  alt={fighter}
                  className="pixelated h-36 w-auto object-contain mix-blend-screen sm:h-40"
                  style={{ clipPath: 'inset(2% 10% 3% 10%)' }}
                />
                <span className="mt-2 font-mono-hud text-[11px] font-bold text-cyan-300">
                  {fighter}
                </span>
              </div>

              <div className="mb-14 flex flex-col items-center">
                <span className="font-pixel text-lg text-yellow-300">★</span>
                <span className="mt-1 font-mono-hud text-[10px] font-bold text-yellow-200">
                  REUNITED
                </span>
              </div>

              <div className="flex flex-col items-center">
                <div className="flex h-36 items-end justify-center overflow-hidden sm:h-40">
                  <img
                    src={partner.src}
                    alt={partnerLabel}
                    data-testid="restored-partner-img"
                    className="pixelated h-36 w-auto object-contain mix-blend-screen sm:h-40"
                    style={
                      partner.isCustom
                        ? {
                            clipPath: 'inset(9% 16% 7.5% 24%)',
                            transform: 'scale(1.18) translateY(3%)',
                            transformOrigin: 'center bottom',
                          }
                        : { clipPath: 'inset(2% 10% 3% 10%)' }
                    }
                  />
                </div>
                <span className="mt-2 font-mono-hud text-[11px] font-bold text-yellow-300">
                  {partnerLabel}
                </span>
              </div>
            </div>

            {/* Run Stats Summary */}
            <div className="mt-5 grid grid-cols-3 gap-3 font-mono-hud">
              <div className="border border-cyan-400/40 bg-slate-950/70 px-3 py-2.5">
                <div className="text-[10px] text-slate-400">TOTAL SHARDS</div>
                <div className="mt-1 text-sm font-bold text-cyan-300">◆ ${cash}</div>
              </div>
              <div className="border border-amber-400/40 bg-slate-950/70 px-3 py-2.5">
                <div className="text-[10px] text-slate-400">ACTIVE FIGHTER</div>
                <div className="mt-1 text-sm font-bold text-amber-300">{fighter}</div>
              </div>
              <div className="border border-pink-400/40 bg-slate-950/70 px-3 py-2.5">
                <div className="text-[10px] text-slate-400">DIFFICULTY</div>
                <div className="mt-1 text-sm font-bold text-pink-300">
                  {difficulty.toFixed(2)}x
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <button
                id="btn-new-game-plus"
                type="button"
                onClick={onNewGamePlus}
                className="cursor-pointer border-2 border-yellow-300 bg-yellow-400/20 px-6 py-3 font-mono-hud text-xs font-bold tracking-wider text-yellow-200 transition-colors hover:bg-yellow-400/35"
              >
                [ PLAY NEW GAME+ ]
              </button>
              <button
                id="btn-return-title"
                type="button"
                onClick={onReturnToTitle}
                className="cursor-pointer border border-cyan-300/70 bg-slate-950/80 px-6 py-3 font-mono-hud text-xs font-bold tracking-wider text-cyan-200 transition-colors hover:border-white hover:text-white"
              >
                [ RETURN TO TITLE ]
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
