import { AlertCircle, Disc3, RefreshCw } from 'lucide-react';

export function LibrarySkeleton() {
  return (
    <div className="divide-y divide-white/[0.06]" aria-label="Loading library">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={`skeleton-${idx}`} className="h-[70px] px-3 flex items-center gap-4 animate-pulse">
          <div className="w-5 h-3 rounded bg-white/10 hidden sm:block" />
          <div className="w-[46px] h-[46px] rounded-lg bg-white/10 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded bg-white/10" />
            <div className="h-3 w-1/4 rounded bg-white/10" />
          </div>
          <div className="h-3.5 w-10 rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export function EmptyLibraryState({ onSyncClick }) {
  return (
    <div className="py-16 text-center space-y-4">
      <div className="w-12 h-12 rounded-full mx-auto flex items-center justify-center bg-[var(--accent-soft)] border border-[var(--accent-border)]">
        <Disc3 className="w-6 h-6 text-[var(--accent)]" />
      </div>
      <div className="space-y-1">
        <h3 className="font-display text-base font-bold">No tracks match this view</h3>
        <p className="text-sm text-[var(--text-dim)]">
          Sync your YouTube Music master playlist or switch your active Pill filter.
        </p>
      </div>
      <button
        type="button"
        onClick={onSyncClick}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer hover:opacity-90 transition-opacity"
      >
        <RefreshCw className="w-4 h-4" />
        Open Sync &amp; Clean
      </button>
    </div>
  );
}

export function ErrorBanner({ message, onRetry, actionLabel, onAction }) {
  return (
    <div
      role="alert"
      className="skin-tile p-4 flex items-center justify-between gap-4 flex-wrap"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] grid place-items-center shrink-0">
          <AlertCircle className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--text)]">Connection issue</p>
          <p className="text-xs text-[var(--text-dim)] break-words text-left">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onAction && actionLabel && (
          <button
            type="button"
            onClick={onAction}
            className="skin-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90 transition-opacity"
          >
            {actionLabel}
          </button>
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`skin-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity ${
              onAction && actionLabel
                ? 'border border-white/14 bg-white/6 text-[var(--text)]'
                : 'bg-[var(--text)] text-[#070709]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
