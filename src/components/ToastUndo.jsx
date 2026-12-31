import { RotateCcw, X } from 'lucide-react';

export function ToastUndo({ toast, onUndo, onDismiss }) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 md:bottom-20 left-1/2 -translate-x-1/2 z-[115] px-4 py-2.5 rounded-full bg-[rgba(14,14,18,0.96)] border border-[var(--glass-border)] shadow-2xl flex items-center gap-3 max-w-[92vw]"
    >
      <span className="text-xs sm:text-sm text-[var(--text)] truncate">
        {toast.message}
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer shrink-0"
      >
        <RotateCcw className="w-3 h-3" />
        <span>Undo</span>
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
