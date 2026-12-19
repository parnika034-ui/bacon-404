import { Gamepad2, Keyboard, X } from 'lucide-react';

interface ControlsPopupProps {
  open: boolean;
  onClose: () => void;
}

export function ControlsPopup({ open, onClose }: ControlsPopupProps) {
  if (!open) return null;

  return (
    <div
      id="controls-guide-popup"
      data-testid="controls-popup"
      role="dialog"
      aria-modal="true"
      aria-labelledby="controls-guide-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div className="relative w-full max-w-xl border-2 border-cyan-400/80 bg-[#080d1e]/92 p-6 shadow-[0_0_50px_rgba(56,189,248,0.28)] sm:p-7">
        <button
          id="btn-controls-close"
          type="button"
          aria-label="Close controls guide"
          onClick={onClose}
          className="absolute top-4 right-4 flex h-9 w-9 cursor-pointer items-center justify-center border border-white/20 bg-slate-900/90 text-slate-200 hover:border-cyan-400 hover:text-cyan-300"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="font-mono-hud text-[11px] font-bold tracking-[0.2em] text-cyan-300">
          SECTOR-404 // COMBAT BRIEFING
        </div>
        <h2
          id="controls-guide-heading"
          className="mt-1.5 font-pixel text-sm tracking-wider text-amber-300 sm:text-base"
        >
          CONTROLS GUIDE
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Touch Controls Card */}
          <div className="border border-cyan-400/40 bg-slate-950/70 p-4">
            <div className="mb-2.5 flex items-center gap-2 font-mono-hud text-xs font-bold text-cyan-300">
              <Gamepad2 className="h-4 w-4" />
              TOUCH CONTROLS
            </div>
            <ul className="space-y-1.5 font-mono-hud text-[11px] text-slate-200">
              <li>
                <span className="font-bold text-cyan-300">◀ / ▶</span> Move Left / Right
              </li>
              <li>
                <span className="font-bold text-rose-300">⚔ ATK</span> Attack (Tap or Hold)
              </li>
              <li>
                <span className="font-bold text-cyan-300">▲ JUMP</span> Jump / Flip Land
              </li>
              <li>
                <span className="font-bold text-purple-300">⚡ DASH</span> Phase Dash
              </li>
              <li>
                <span className="font-bold text-amber-300">⏳ SLOW</span> Toggle Chrono-Slow
              </li>
              <li>
                <span className="font-bold text-yellow-300">[E] FORGE</span> Pops near Forge
              </li>
            </ul>
          </div>

          {/* Keyboard Shortcuts Card */}
          <div className="border border-purple-400/40 bg-slate-950/70 p-4">
            <div className="mb-2.5 flex items-center gap-2 font-mono-hud text-xs font-bold text-purple-300">
              <Keyboard className="h-4 w-4" />
              KEYBOARD
            </div>
            <ul className="space-y-1.5 font-mono-hud text-[11px] text-slate-200">
              <li>
                <span className="font-bold text-cyan-300">A / D</span> or Arrows · Move
              </li>
              <li>
                <span className="font-bold text-cyan-300">SPACE / W</span> Jump
              </li>
              <li>
                <span className="font-bold text-rose-300">CLICK / J</span> Attack
              </li>
              <li>
                <span className="font-bold text-purple-300">SHIFT</span> Phase Dash
              </li>
              <li>
                <span className="font-bold text-amber-300">HOLD Q</span> Chrono-Slow
              </li>
              <li>
                <span className="font-bold text-yellow-300">1 / 2 / 3</span> Switch Weapons
              </li>
              <li>
                <span className="font-bold text-emerald-300">E / ESC</span> Forge · Pause
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-4 text-center font-mono-hud text-[11px] text-slate-300">
          Tap weapon rows directly in the top-left HUD to switch weapons anytime.
        </p>

        <button
          id="btn-controls-engage"
          data-testid="btn-controls-engage"
          type="button"
          onClick={onClose}
          className="mt-5 w-full cursor-pointer border-2 border-amber-400 bg-amber-400/20 py-3.5 font-pixel text-xs tracking-wider text-amber-200 transition-colors hover:bg-amber-400/35 sm:text-sm"
        >
          [ GOT IT · ENGAGE ]
        </button>
      </div>
    </div>
  );
}
