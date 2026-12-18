import { useState } from 'react';

export function PlayerIconButton({
  label,
  title,
  pressed,
  onClick,
  children,
  disabled = false,
  disabledHint,
  onDisabledClick,
  className = '',
}) {
  const [isHintVisible, setIsHintVisible] = useState(false);

  return (
    <span
      className="relative inline-flex"
      tabIndex={disabled && disabledHint ? 0 : undefined}
      role={disabled && disabledHint ? 'group' : undefined}
      aria-label={disabled && disabledHint ? `${label}. ${disabledHint}` : undefined}
      onMouseEnter={() => disabled && disabledHint && setIsHintVisible(true)}
      onMouseLeave={() => setIsHintVisible(false)}
      onFocus={() => disabled && disabledHint && setIsHintVisible(true)}
      onBlur={() => setIsHintVisible(false)}
      onClick={() => {
        if (!disabled || !disabledHint) return;
        setIsHintVisible(true);
        onDisabledClick?.();
      }}
    >
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={label}
        aria-pressed={pressed}
        disabled={disabled}
        className={`${className || 'w-11 h-11'} rounded-full grid place-items-center transition-colors hover:bg-white/10 ${
          disabled
            ? 'opacity-40 cursor-not-allowed pointer-events-none'
            : `cursor-pointer ${pressed ? 'text-[var(--accent)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]'}`
        }`}
      >
        {children}
      </button>
      {disabled && disabledHint && isHintVisible && (
        <span
          role="tooltip"
          className="absolute left-1/2 bottom-full z-50 mb-2 w-max max-w-48 -translate-x-1/2 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 py-2 text-center text-[10px] leading-tight text-[var(--text)] shadow-xl backdrop-blur-xl"
        >
          {disabledHint}
        </span>
      )}
    </span>
  );
}
