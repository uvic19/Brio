import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Disc3, Minus, Plus, RefreshCw } from 'lucide-react';

export function LyricsPage({
  track,
  status = 'empty',
  lyricsKind = 'empty',
  lyrics = [],
  activeLineIndex = -1,
  onBack,
  onRetry,
  onSeek,
}) {
  const lyricsViewportRef = useRef(null);
  const wheelStepTimeoutRef = useRef(null);
  const scrollUpdateTimeoutRef = useRef(null);
  const [manualActiveLineIndex, setManualActiveLineIndex] = useState(null);
  const [fontSize, setFontSize] = useState(24);
  const [isFontControlsOpen, setIsFontControlsOpen] = useState(false);
  const displayedActiveLineIndex = manualActiveLineIndex ?? Math.max(activeLineIndex, 0);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onBack?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  useEffect(() => {
    setManualActiveLineIndex(null);
  }, [activeLineIndex, lyrics, track?.videoId]);

  useEffect(() => () => {
    window.clearTimeout(wheelStepTimeoutRef.current);
    window.clearTimeout(scrollUpdateTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (lyrics.length === 0 || displayedActiveLineIndex >= lyrics.length) return;

    const viewport = lyricsViewportRef.current;
    const activeLine = viewport?.querySelector(`[data-lyrics-index="${displayedActiveLineIndex}"]`);
    if (!viewport || !activeLine) return;

    const viewportTop = viewport.getBoundingClientRect().top;
    const lineTop = activeLine.getBoundingClientRect().top;
    const targetScrollTop = viewport.scrollTop + lineTop - viewportTop
      - (viewport.clientHeight - activeLine.clientHeight) / 2;
    const prefersReducedMotion = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

    viewport.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [displayedActiveLineIndex, fontSize, lyrics.length, status, track?.title, track?.videoId]);

  const activateLine = (index, shouldSeek = false) => {
    setManualActiveLineIndex(index);
    const line = lyrics[index];
    if (shouldSeek && line && line.timeMs !== null) onSeek?.(line.timeMs / 1000);
  };

  const handleLyricsWheel = (event) => {
    if (event.deltaY === 0) return;
    event.preventDefault();
    if (wheelStepTimeoutRef.current !== null) return;

    wheelStepTimeoutRef.current = window.setTimeout(() => {
      wheelStepTimeoutRef.current = null;
    }, 280);

    const currentIndex = Math.min(Math.max(displayedActiveLineIndex, 0), lyrics.length - 1);
    const nextIndex = Math.min(Math.max(currentIndex + Math.sign(event.deltaY), 0), lyrics.length - 1);
    if (nextIndex !== currentIndex) activateLine(nextIndex);
  };

  const handleLyricsScroll = () => {
    if (wheelStepTimeoutRef.current !== null) return;
    window.clearTimeout(scrollUpdateTimeoutRef.current);
    scrollUpdateTimeoutRef.current = window.setTimeout(() => {
      const viewport = lyricsViewportRef.current;
      if (!viewport) return;

      const viewportCenter = viewport.getBoundingClientRect().top + viewport.clientHeight / 2;
      const lines = [...viewport.querySelectorAll('[data-lyrics-index]')];
      const closestLine = lines.reduce((closest, line) => {
        const distance = Math.abs(line.getBoundingClientRect().top + line.clientHeight / 2 - viewportCenter);
        return distance < closest.distance
          ? { index: Number(line.dataset.lyricsIndex), distance }
          : closest;
      }, { index: displayedActiveLineIndex, distance: Infinity });

      if (closestLine.index !== displayedActiveLineIndex) activateLine(closestLine.index);
    }, 140);
  };

  return (
    <section className="relative flex-1 min-h-0 w-full overflow-hidden px-5 sm:px-8">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to player"
        className="absolute top-5 left-5 z-10 w-10 h-10 rounded-full bg-white/8 border border-white/14 text-[var(--text)] grid place-items-center cursor-pointer hover:bg-white/12"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>

      {status === 'ready' && lyricsKind === 'plain' && (
        <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 z-10">
          <span className="skin-pill px-3 py-1 text-[11px] font-medium bg-white/8 border border-white/12 text-[var(--text-dim)] backdrop-blur-md whitespace-nowrap">
            Unsynced lyrics • tap-to-seek unavailable
          </span>
        </div>
      )}

      <div
        role="group"
        aria-label="Lyrics font size"
        className={`absolute top-5 right-5 z-10 inline-flex h-11 items-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 text-[var(--text)] shadow-lg backdrop-blur-xl transition-[gap] duration-200 ${isFontControlsOpen ? 'gap-2' : 'gap-0'}`}
      >
        <button
          type="button"
          onClick={() => setIsFontControlsOpen((open) => !open)}
          aria-label={isFontControlsOpen ? 'Collapse lyrics font size controls' : 'Open lyrics font size controls'}
          aria-expanded={isFontControlsOpen}
          className="font-display text-sm font-bold text-[var(--text-faint)] opacity-70 hover:opacity-100 cursor-pointer"
        >
          Aa
        </button>
        {isFontControlsOpen && (
          <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFontSize((size) => Math.max(0, size - 2))}
            disabled={fontSize <= 0}
            aria-label="Decrease lyrics font size"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--text-dim)] transition-colors hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-9 shrink-0 text-center font-mono-num text-xs tabular-nums">{fontSize}px</span>
          <button
            type="button"
            onClick={() => setFontSize((size) => size + 2)}
            aria-label="Increase lyrics font size"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--text-dim)] transition-colors hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          </div>
        )}
      </div>

      <div className="relative max-w-6xl h-full mx-auto text-center">
        <div className="absolute inset-0 w-full flex items-center justify-center">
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
            <div
              ref={lyricsViewportRef}
              role="region"
              aria-label="Song lyrics"
              onWheel={handleLyricsWheel}
              onScroll={handleLyricsScroll}
              className="lyrics-scroll-viewport no-scrollbar w-full h-full overflow-x-hidden overflow-y-auto overscroll-contain snap-y snap-mandatory"
            >
              <div className="w-full flex flex-col items-center gap-5 py-[50vh]">
                {lyrics.map((line, index) => {
                  const isActive = index === displayedActiveLineIndex;
                  return (
                    <button
                      key={`${line.timeMs ?? 'plain'}-${index}`}
                      type="button"
                      data-lyrics-index={index}
                      onClick={() => activateLine(index, true)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`block w-full text-center font-display font-bold leading-relaxed transition-all duration-500 cursor-pointer ${
                        isActive
                          ? 'snap-center text-[var(--accent)] opacity-100 scale-[1.02]'
                          : 'snap-center text-[var(--text-dim)] opacity-45 hover:opacity-90 focus-visible:opacity-90'
                      }`}
                      style={{ fontSize: `${fontSize * (isActive ? 1.5 : 1)}px` }}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3" aria-live="polite">
              <Disc3 className="w-7 h-7 mx-auto text-[var(--accent)] opacity-80" />
              <p className="text-sm text-[var(--text-dim)]">No synced lyrics available for this track.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
