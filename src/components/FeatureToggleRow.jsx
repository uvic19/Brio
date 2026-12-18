export function FeatureToggleRow({ title, description, enabled, onToggle, disabled = false, hint = '' }) {
  return (
    <div className="py-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-[var(--text-dim)] mt-0.5">{description}</p>
        {hint && <p className="text-[11px] text-[var(--text-faint)] mt-1">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={title}
        disabled={disabled}
        onClick={onToggle}
        className={`skin-pill min-w-16 px-3.5 py-1.5 text-xs font-mono-num border ${
          disabled
            ? 'border-white/10 bg-white/5 text-[var(--text-faint)] cursor-not-allowed'
            : enabled
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer'
              : 'border-white/12 bg-white/5 text-[var(--text-dim)] cursor-pointer'
        }`}
      >
        {disabled ? 'N/A' : enabled ? 'ON' : 'OFF'}
      </button>
    </div>
  );
}
