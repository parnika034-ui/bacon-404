import { Volume2, VolumeX, X } from 'lucide-react';
import type { GameSettings } from '../game/types';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  onClose: () => void;
  onToggleAudio: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleCrt: () => void;
  onCycleStarSpeed: () => void;
  onCycleTouchControls: () => void;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onToggleAudio,
  onVolumeChange,
  onToggleCrt,
  onCycleStarSpeed,
  onCycleTouchControls,
}: SettingsModalProps) {
  if (!open) return null;

  return (
    <div
      id="modal-settings"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
      className="fixed inset-0 flex items-center justify-center bg-black/75 p-3 sm:p-4 safe-area-inset-left safe-area-inset-right"
      style={{ display: 'flex', zIndex: 9999 }}
    >
      <div className="modal-content w-full max-w-md max-h-[92dvh] overflow-y-auto border-2 border-cyan-400/70 bg-[#0b0f1f] shadow-2xl">
        <div className="modal-header relative border-b border-white/10 px-6 py-4">
          <h2 id="settings-heading" className="font-pixel text-sm tracking-wider text-amber-400">
            SETTINGS
          </h2>
          <p className="mt-1.5 text-xs text-slate-400">
            Audio, CRT glass filter, and cosmic backdrop speed
          </p>
          <button
            id="btn-settings-close"
            type="button"
            data-close="true"
            aria-label="Close settings"
            onClick={onClose}
            className="modal-close close-btn absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center border border-white/20 bg-slate-900 text-slate-200 hover:border-rose-400 hover:text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="modal-body space-y-5 px-6 py-5">
          <div className="setting-row flex items-center justify-between gap-4">
            <label htmlFor="btn-audio-toggle" className="text-sm font-medium text-slate-100">
              Arcade UI Audio
            </label>
            <button
              id="btn-audio-toggle"
              type="button"
              onClick={onToggleAudio}
              className={`toggle-btn inline-flex min-w-[112px] cursor-pointer items-center justify-center gap-2 border px-3 py-2 font-mono-hud text-xs font-bold whitespace-nowrap transition-colors ${
                settings.audioOn
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }`}
            >
              {settings.audioOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              {settings.audioOn ? 'On' : 'Off'}
            </button>
          </div>

          <div className="setting-row flex items-center justify-between gap-4">
            <label htmlFor="volume-slider" className="text-sm font-medium text-slate-100">
              Volume Level
            </label>
            <div className="volume-wrap flex items-center gap-3">
              <input
                type="range"
                id="volume-slider"
                className="cyber-slider"
                min={0}
                max={100}
                value={Math.round(settings.volume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              />
              <span id="volume-val" className="w-10 text-right font-mono-hud text-xs font-bold text-cyan-300">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
          </div>

          <div className="setting-row flex items-center justify-between gap-4">
            <label htmlFor="btn-scanlines-toggle" className="text-sm font-medium text-slate-100">
              CRT Scanlines
            </label>
            <button
              id="btn-scanlines-toggle"
              type="button"
              onClick={onToggleCrt}
              className={`toggle-btn min-w-[112px] cursor-pointer border px-3 py-2 font-mono-hud text-xs font-bold whitespace-nowrap transition-colors ${
                settings.crtOn
                  ? 'border-cyan-400 bg-cyan-950/60 text-cyan-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }`}
            >
              {settings.crtOn ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div className="setting-row flex items-center justify-between gap-4">
            <label htmlFor="btn-warp-toggle" className="text-sm font-medium text-slate-100">
              Hyper Warp Starfield
            </label>
            <button
              id="btn-warp-toggle"
              type="button"
              onClick={onCycleStarSpeed}
              className={`toggle-btn min-w-[112px] cursor-pointer border px-3 py-2 font-mono-hud text-xs font-bold whitespace-nowrap transition-colors ${
                settings.starSpeed === 'Hyper'
                  ? 'border-amber-400 bg-amber-950/60 text-amber-300'
                  : settings.starSpeed === 'Cruise'
                  ? 'border-purple-400 bg-purple-950/60 text-purple-200'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }`}
            >
              {settings.starSpeed}
            </button>
          </div>

          <div className="setting-row flex items-center justify-between gap-4">
            <label htmlFor="btn-touch-toggle" className="text-sm font-medium text-slate-100">
              Touch Controls
            </label>
            <button
              id="btn-touch-toggle"
              type="button"
              onClick={onCycleTouchControls}
              className={`toggle-btn min-w-[112px] cursor-pointer border px-3 py-2 font-mono-hud text-xs font-bold whitespace-nowrap transition-colors ${
                settings.touchControls === 'On'
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
                  : settings.touchControls === 'Auto'
                  ? 'border-cyan-400 bg-cyan-950/60 text-cyan-300'
                  : 'border-slate-600 bg-slate-900 text-slate-400'
              }`}
            >
              {settings.touchControls}
            </button>
          </div>

          <button
            id="btn-settings-done"
            type="button"
            data-close="true"
            onClick={onClose}
            className="btn-done close-btn mt-2 w-full cursor-pointer border-2 border-amber-400 bg-amber-500/15 py-2.5 font-mono-hud text-xs font-bold tracking-widest text-amber-300 transition-colors hover:bg-amber-500/25"
          >
            [ DONE ]
          </button>
        </div>
      </div>
    </div>
  );
}

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      id="modal-rules"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-heading"
      className="fixed inset-0 flex items-center justify-center bg-black/75 p-3 sm:p-4 safe-area-inset-left safe-area-inset-right"
      style={{ display: 'flex', zIndex: 9999 }}
    >
      <div className="modal-content w-full max-w-lg max-h-[92dvh] overflow-y-auto border-2 border-purple-400/70 bg-[#0b0f1f] shadow-2xl">
        <div className="modal-header relative border-b border-white/10 px-6 py-4">
          <h2 id="rules-heading" className="font-pixel text-sm tracking-wider text-amber-400">
            RULES &amp; CONDITIONS
          </h2>
          <p className="mt-1.5 text-xs text-slate-400">BACON_404 tournament &amp; match protocol</p>
          <button
            id="btn-rules-close"
            type="button"
            data-close="true"
            aria-label="Close rules"
            onClick={onClose}
            className="modal-close close-btn absolute top-4 right-4 flex h-8 w-8 cursor-pointer items-center justify-center border border-white/20 bg-slate-900 text-slate-200 hover:border-rose-400 hover:text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="modal-body rules-body space-y-4 px-6 py-5">
          <div className="flex gap-4 border border-white/10 bg-slate-950/60 p-3.5">
            <span className="font-pixel text-xs text-cyan-400">01</span>
            <div>
              <strong className="block font-mono-hud text-xs text-white">STOLEN PIXEL MODELS</strong>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                All fighters, weapons, and sprites in Sector-404 are stolen free models. Random properties and virus flags apply per run.
              </p>
            </div>
          </div>

          <div className="flex gap-4 border border-white/10 bg-slate-950/60 p-3.5">
            <span className="font-pixel text-xs text-amber-400">02</span>
            <div>
              <strong className="block font-mono-hud text-xs text-white">ZERO MERCY CLAUSE</strong>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Reach 0 HP and you are burst-respawned at your last activated checkpoint, clearing active enemy plasma shots and resetting any active boss fight.
              </p>
            </div>
          </div>

          <div className="flex gap-4 border border-white/10 bg-slate-950/60 p-3.5">
            <span className="font-pixel text-xs text-rose-400">03</span>
            <div>
              <strong className="block font-mono-hud text-xs text-white">VICTORY CONDITION</strong>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Clear all three sectors — Gravity Fracture, Chrono Collapse, and Kernel Zero — before the 60:00 shutdown timer hits zero.
              </p>
            </div>
          </div>

          <button
            id="btn-rules-back"
            type="button"
            data-close="true"
            onClick={onClose}
            className="btn-back close-btn mt-2 w-full cursor-pointer border-2 border-purple-400 bg-purple-500/15 py-2.5 font-mono-hud text-xs font-bold tracking-widest text-purple-200 transition-colors hover:bg-purple-500/25"
          >
            [ BACK TO PREVIEW ]
          </button>
        </div>
      </div>
    </div>
  );
}
