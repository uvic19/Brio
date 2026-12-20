export function PlayingBars({ isPlaying = true, className = '' }) {
  return (
    <span
      aria-label={isPlaying ? 'Currently playing' : 'Paused'}
      className={`inline-flex items-end gap-[2px] h-3.5 shrink-0 ${className}`}
    >
      <span
        className={`w-[2.5px] rounded-full bg-[var(--accent)] ${
          isPlaying ? 'h-3 animate-pulse' : 'h-1.5 opacity-75'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-[var(--accent)] ${
          isPlaying ? 'h-2 animate-pulse [animation-delay:150ms]' : 'h-2.5 opacity-75'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-[var(--accent)] ${
          isPlaying ? 'h-3.5 animate-pulse [animation-delay:300ms]' : 'h-1.5 opacity-75'
        }`}
      />
    </span>
  );
}
