export function PlayerIconButton({ label, title, pressed, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label}
      aria-pressed={pressed}
      className={`w-11 h-11 rounded-full grid place-items-center cursor-pointer transition-colors hover:bg-white/10 ${
        pressed ? 'text-[var(--accent)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'
      }`}
    >
      {children}
    </button>
  );
}
