const FREQUENCIES = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

export function EqualizerPanel({ enabled, bands, profile, onChangeProfile, onChangeBand }) {
  return (
    <div className={`py-4 border-t border-white/[0.05] ${enabled ? '' : 'opacity-55'}`}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-sm font-medium">10-Band Equalizer</p>
          <p className="text-xs text-[var(--text-dim)]">Adjust frequency bands from -12 to +12 dB</p>
        </div>
        <select
          value={profile}
          onChange={(event) => onChangeProfile(event.target.value)}
          aria-label="Equalizer profile"
          className="skin-pill h-9 px-3 bg-white/[0.06] border border-white/10 text-xs text-[var(--text)]"
        >
          <option value="default">Default</option>
          <option value="earbuds">Earbuds</option>
          <option value="car">Car</option>
          <option value="laptop">Laptop</option>
        </select>
      </div>
      <div className="flex items-end justify-between gap-2 sm:gap-3 px-1">
        {FREQUENCIES.map((frequency, index) => (
          <label key={frequency} className="flex-1 min-w-0 flex flex-col items-center gap-2">
            <input
              type="range"
              min="-12"
              max="12"
              step="1"
              value={bands[index] ?? 0}
              disabled={!enabled}
              onChange={(event) => onChangeBand(index, Number(event.target.value))}
              aria-label={`${frequency} Hz equalizer band`}
              className="h-20 sm:h-24 w-1 accent-[var(--accent)] [writing-mode:vertical-lr] [direction:rtl] cursor-pointer disabled:cursor-not-allowed"
            />
            <span className="font-mono-num text-[9px] sm:text-[10px] text-[var(--text-faint)]">{frequency}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
