import { useEffect } from 'react';
import { ArrowLeft, Disc3, RefreshCw } from 'lucide-react';

export function LyricsPage({ track, status = 'empty', lyrics = [], activeLineIndex = -1, onBack, onRetry, onSeek }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onBack?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  return (
    <section className="flex-1 min-h-0 w-full overflow-y-auto relative px-5 sm:px-8 py-5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to player"
        className="w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12 relative z-10"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>

      <div className="max-w-3xl min-h-[calc(100%-5rem)] mx-auto flex flex-col items-center justify-center text-center">
        <p className="text-xs text-[var(--text-dim)] truncate max-w-full">{track?.artist || 'Live Lyrics'}</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1 mb-8 line-clamp-2">
          {track?.title || 'Live Lyrics'}
        </h1>

        {status === 'loading' ? (
          <div className="w-full space-y-5 animate-pulse" aria-label="Loading lyrics">
            {[0, 1, 2, 3].map((line) => (
              <div key={line} className="h-6 mx-auto rounded bg-white/10" style={{ width: `${62 - line * 8}%` }} />
            ))}
          </div>
        ) : status === 'error' ? (
          <div role="alert" className="space-y-3">
            <p className="text-sm text-[var(--text-dim)]">Lyrics could not be loaded.</p>
            <button
              type="button"
              onClick={onRetry}
              className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        ) : lyrics.length > 0 ? (
          <div className="w-full space-y-5 py-4">
            {lyrics.map((line, index) => (
              line.timeMs === null ? (
                <p key={`plain-${index}`} className="font-display text-lg sm:text-xl font-semibold leading-relaxed text-[var(--text-dim)]">
                  {line.text}
                </p>
              ) : (
                <button
                  key={`${line.timeMs}-${index}`}
                  type="button"
                  onClick={() => onSeek?.(line.timeMs / 1000)}
                  aria-current={index === activeLineIndex ? 'true' : undefined}
                  className={`block w-full text-center font-display text-xl sm:text-2xl font-bold leading-relaxed transition-colors cursor-pointer ${
                    index === activeLineIndex ? 'text-[var(--text)]' : 'text-[var(--text-faint)] hover:text-[var(--text-dim)]'
                  }`}
                >
                  {line.text}
                </button>
              )
            ))}
          </div>
        ) : (
          <div className="space-y-3" aria-live="polite">
            <Disc3 className="w-7 h-7 mx-auto text-[var(--accent)] opacity-80" />
            <p className="text-sm text-[var(--text-dim)]">No synced lyrics available for this track.</p>
          </div>
        )}
      </div>
    </section>
  );
}
