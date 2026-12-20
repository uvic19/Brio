import { Clock, Dumbbell, FolderHeart, Shuffle, Sparkles } from 'lucide-react';

export function PillsBar({
  activePill,
  pillCounts,
  customLibraries = [],
  isSmartRotationActive,
  onSelectPill,
  onToggleSmartRotation,
}) {
  const pills = [
    { id: 'fresh', label: 'Fresh', icon: Sparkles },
    ...customLibraries.map((lib) => ({
      id: lib.id,
      label: lib.label,
      icon: lib.id === 'gym' ? Dumbbell : FolderHeart,
    })),
    { id: 'unheard', label: '60+ Days Unheard', icon: Clock },
  ];

  return (
    <div className="flex items-center justify-center sm:justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {pills.map((pill) => {
          const Icon = pill.icon;
          const isSelected = activePill === pill.id;
          const count = pillCounts?.[pill.id] ?? 0;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => onSelectPill(pill.id)}
              className={`skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-[var(--text)] text-[#070709]'
                  : 'bg-white/[0.08] text-[var(--text)] hover:bg-white/[0.14]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-none">{pill.label}</span>
              <span
                className={`font-mono-num text-xs leading-none ${
                  isSelected ? 'text-[#070709]/70' : 'text-[var(--text-dim)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onToggleSmartRotation}
        aria-pressed={isSmartRotationActive}
        title={isSmartRotationActive ? 'Smart Rotation ON — Click for normal shuffle' : 'Normal Shuffle — Click to enable Smart Rotation'}
        className={`skin-pill mx-auto sm:mx-0 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
          isSmartRotationActive
            ? 'bg-[var(--accent)] text-[#070709] hover:opacity-90'
            : 'bg-white/[0.08] text-[var(--text-dim)] border border-white/12 hover:text-[var(--text)]'
        }`}
      >
        <Shuffle className="w-3.5 h-3.5 shrink-0" />
        <span className="leading-none">Smart Rotation</span>
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            isSmartRotationActive ? 'bg-[#070709]' : 'bg-white/30'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
