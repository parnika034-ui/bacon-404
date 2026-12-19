import { useRef, useState } from 'react';
import { Hammer } from 'lucide-react';

export interface MobileInputHandlers {
  onMoveLeft: (pressed: boolean) => void;
  onMoveRight: (pressed: boolean) => void;
  onJump: (pressed: boolean) => void;
  onAttack: (pressed: boolean) => void;
  onDash: () => void;
  onToggleSlow: () => void;
  onToggleForge: () => void;
}

interface MobileControlsProps extends MobileInputHandlers {
  visible: boolean;
  nearForge: boolean;
  slowActive: boolean;
  shopOpen: boolean;
}

interface TouchBtnProps {
  id: string;
  label: string;
  subLabel?: string;
  sizeClass: string;
  activeClass: string;
  baseClass: string;
  onPressChange: (pressed: boolean) => void;
  ariaLabel: string;
}

/** Multi-touch safe button tracking its own active pointerIds so simultaneous thumbs never conflict. */
function MultiTouchButton({
  id,
  label,
  subLabel,
  sizeClass,
  activeClass,
  baseClass,
  onPressChange,
  ariaLabel,
}: TouchBtnProps) {
  const pointersRef = useRef<Set<number>>(new Set());
  const [pressed, setPressed] = useState(false);

  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const wasEmpty = pointersRef.current.size === 0;
    pointersRef.current.add(e.pointerId);
    if (wasEmpty) {
      setPressed(true);
      onPressChange(true);
    }
  };

  const releasePointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      setPressed(false);
      onPressChange(false);
    }
  };

  return (
    <button
      id={id}
      type="button"
      aria-label={ariaLabel}
      onPointerDown={handleDown}
      onPointerUp={releasePointer}
      onPointerLeave={releasePointer}
      onPointerCancel={releasePointer}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-full border-2 font-mono-hud backdrop-blur-md transition-transform ${sizeClass} ${
        pressed ? `scale-95 ${activeClass}` : baseClass
      }`}
    >
      <span className="leading-none font-bold">{label}</span>
      {subLabel && (
        <span className="mt-0.5 text-[9px] font-bold tracking-wider opacity-90">{subLabel}</span>
      )}
    </button>
  );
}

export function MobileControls({
  visible,
  nearForge,
  slowActive,
  shopOpen,
  onMoveLeft,
  onMoveRight,
  onJump,
  onAttack,
  onDash,
  onToggleSlow,
  onToggleForge,
}: MobileControlsProps) {
  if (!visible) return null;

  return (
    <div
      id="mobile-controls"
      data-testid="mobile-controls"
      className="pointer-events-none fixed inset-0 z-40 select-none"
      style={{ touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
    >
      {/* Bottom-Left Movement Pad: 64×64 with 14px gap */}
      <div
        className="pointer-events-auto fixed bottom-5 left-5 flex items-center"
        style={{ gap: 14, touchAction: 'none' }}
      >
        <MultiTouchButton
          id="touch-left"
          ariaLabel="Move Left"
          label="◀"
          sizeClass="h-16 w-16 text-xl"
          baseClass="border-cyan-400/55 bg-slate-950/55 text-cyan-200 shadow-[0_0_16px_rgba(56,189,248,0.22)]"
          activeClass="border-cyan-200 bg-cyan-400/45 text-white shadow-[0_0_24px_rgba(56,189,248,0.75)]"
          onPressChange={onMoveLeft}
        />
        <MultiTouchButton
          id="touch-right"
          ariaLabel="Move Right"
          label="▶"
          sizeClass="h-16 w-16 text-xl"
          baseClass="border-cyan-400/55 bg-slate-950/55 text-cyan-200 shadow-[0_0_16px_rgba(56,189,248,0.22)]"
          activeClass="border-cyan-200 bg-cyan-400/45 text-white shadow-[0_0_24px_rgba(56,189,248,0.75)]"
          onPressChange={onMoveRight}
        />
      </div>

      {/* Bottom-Right Action Cluster (Ergonomic Thumb Arc) */}
      <div
        className="pointer-events-auto fixed right-5 bottom-5 flex flex-col items-end gap-3"
        style={{ touchAction: 'none' }}
      >
        {/* Contextual [E] FORGE Pop-Up Button */}
        {(nearForge || shopOpen) && (
          <button
            id="touch-forge"
            data-testid="touch-forge"
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleForge();
            }}
            style={{ touchAction: 'none', userSelect: 'none' }}
            className="undo-pulse-btn inline-flex cursor-pointer items-center gap-2 border-2 border-yellow-300 bg-amber-400/30 px-4 py-2.5 font-mono-hud text-xs font-bold tracking-wider text-yellow-200 backdrop-blur-md"
          >
            <Hammer className="h-4 w-4" />
            {shopOpen ? '[E] CLOSE FORGE' : '[E] FORGE'}
          </button>
        )}

        {/* Ergonomic Thumb Arc Layout */}
        <div className="relative h-[156px] w-[186px]">
          {/* ⏳ SLOW (50px gold button — upper-left of arc) */}
          <div className="absolute top-1 left-2">
            <MultiTouchButton
              id="touch-slow"
              ariaLabel="Toggle Chrono-Slow"
              label="⏳"
              subLabel="SLOW"
              sizeClass="h-[50px] w-[50px] text-sm"
              baseClass={
                slowActive
                  ? 'border-yellow-200 bg-amber-400/60 text-slate-950 shadow-[0_0_24px_rgba(250,204,21,0.85)]'
                  : 'border-amber-400/60 bg-slate-950/55 text-amber-300 shadow-[0_0_14px_rgba(250,204,21,0.22)]'
              }
              activeClass="border-yellow-100 bg-amber-400/70 text-slate-950 shadow-[0_0_26px_rgba(250,204,21,0.9)]"
              onPressChange={(p) => {
                if (p) onToggleSlow();
              }}
            />
          </div>

          {/* ⚡ DASH (54px purple button — left of attack) */}
          <div className="absolute bottom-2 left-0">
            <MultiTouchButton
              id="touch-dash"
              ariaLabel="Dash"
              label="⚡"
              subLabel="DASH"
              sizeClass="h-[54px] w-[54px] text-sm"
              baseClass="border-purple-400/65 bg-slate-950/55 text-purple-200 shadow-[0_0_14px_rgba(168,85,247,0.25)]"
              activeClass="border-purple-200 bg-purple-500/55 text-white shadow-[0_0_24px_rgba(168,85,247,0.8)]"
              onPressChange={(p) => {
                if (p) onDash();
              }}
            />
          </div>

          {/* ▲ JUMP (60px cyan button — upper-right of arc) */}
          <div className="absolute top-0 right-1">
            <MultiTouchButton
              id="touch-jump"
              ariaLabel="Jump"
              label="▲"
              subLabel="JUMP"
              sizeClass="h-[60px] w-[60px] text-base"
              baseClass="border-cyan-400/70 bg-slate-950/55 text-cyan-200 shadow-[0_0_16px_rgba(56,189,248,0.28)]"
              activeClass="border-cyan-100 bg-cyan-400/55 text-white shadow-[0_0_26px_rgba(56,189,248,0.85)]"
              onPressChange={onJump}
            />
          </div>

          {/* ⚔ ATK (68px crimson/cyan primary attack — lower-right anchor, supports hold-to-fire) */}
          <div className="absolute right-0 bottom-0">
            <MultiTouchButton
              id="touch-atk"
              ariaLabel="Attack"
              label="⚔"
              subLabel="ATK"
              sizeClass="h-[68px] w-[68px] text-lg"
              baseClass="border-rose-400/80 bg-rose-950/60 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.38)]"
              activeClass="border-cyan-200 bg-rose-500/70 text-white shadow-[0_0_28px_rgba(56,189,248,0.85)]"
              onPressChange={onAttack}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
