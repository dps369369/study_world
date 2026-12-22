import { DEMO_PRESETS, type DemoPresetId, type DemoPresetMeta } from '../data/demoWorkspace';

interface DemoSandboxBarProps {
  activePreset: DemoPresetId;
  onSelectPreset: (preset: DemoPresetId) => void;
  onResetCurrent: () => void;
}

function presetButtonClass(meta: DemoPresetMeta, active: boolean): string {
  if (active) {
    switch (meta.tone) {
      case 'amber':
        return 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm';
      case 'emerald':
        return 'bg-emerald-500 text-white border-emerald-400 shadow-sm';
      case 'rose':
        return 'bg-rose-600 text-white border-rose-500 shadow-sm';
      case 'blue':
        return 'bg-sky-500 text-white border-sky-400 shadow-sm';
      default:
        return 'bg-white text-slate-950 border-white shadow-sm';
    }
  }
  return 'bg-white/10 hover:bg-white/15 text-slate-200 border-white/15';
}

export function DemoSandboxBar({
  activePreset,
  onSelectPreset,
  onResetCurrent,
}: DemoSandboxBarProps) {
  const activeMeta = DEMO_PRESETS.find((p) => p.id === activePreset) ?? DEMO_PRESETS[0];

  return (
    <section
      aria-label="Demo sandbox status switcher"
      className="rounded-2xl bg-slate-900 text-white border border-slate-800 px-4 py-3 sm:px-5 shadow-md"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold uppercase tracking-wider shrink-0">
            <span className="material-symbols-rounded text-[14px]" aria-hidden="true">
              science
            </span>
            <span>Demo Sandbox</span>
          </span>
          <p className="text-xs text-slate-300 leading-snug min-w-0 truncate">
            <strong className="text-white">{activeMeta.label}:</strong> {activeMeta.description}
            <span className="hidden sm:inline text-emerald-300 font-semibold"> · No rules</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 xl:pb-0 shrink-0">
          {DEMO_PRESETS.map((preset) => {
            const active = preset.id === activePreset;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                title={preset.description}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${presetButtonClass(
                  preset,
                  active
                )}`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onResetCurrent}
            title="Reset current demo preset"
            aria-label="Reset current demo preset"
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 transition cursor-pointer shrink-0"
          >
            <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
              restart_alt
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
