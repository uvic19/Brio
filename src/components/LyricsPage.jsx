import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, Disc3, Languages, Minus, Plus, RefreshCw } from 'lucide-react';
import { findActiveWordIndex } from '../services/lyrics';
import { translateLyricsLines } from '../services/lyricsTranslate';

export function LyricsPage({
  track,
  status = 'empty',
  lyricsKind = 'empty',
  lyricsSource = '',
  lyrics = [],
  activeLineIndex = -1,
  positionSec = 0,
  translationEnabled = false,
  translationLang = 'en',
  translationFallbackLang = 'none',
  lyricOffsetMs = 0,
  onChangeLyricOffset,
  onBack,
  onRetry,
  onSeek,
}) {
  const lyricsViewportRef = useRef(null);
  const isProgrammaticScrollRef = useRef(false);
  const [isAutoFollowPaused, setIsAutoFollowPaused] = useState(false);
  const [fontSize, setFontSize] = useState(24);
  const [isFontControlsOpen, setIsFontControlsOpen] = useState(false);
  const [showTranslation, setShowTranslation] = useState(translationEnabled);
  const [translations, setTranslations] = useState(null);

  const displayedActiveLineIndex = Math.max(activeLineIndex, 0);
  const effectivePositionMs = Math.max(0, positionSec * 1000 + lyricOffsetMs);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onBack?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  useEffect(() => {
    setIsAutoFollowPaused(false);
    setTranslations(null);
  }, [track?.videoId, lyrics]);

  useEffect(() => {
    setShowTranslation(translationEnabled);
  }, [translationEnabled]);

  useEffect(() => {
    if (!showTranslation || lyrics.length === 0) return;
    let cancelled = false;
    translateLyricsLines(lyrics, {
      targetLang: translationLang,
      fallbackLang: translationFallbackLang,
    })
      .then((res) => {
        if (!cancelled && res) setTranslations(res);
      })
      .catch(() => {
        // Keep lyrics visible even if translation fails
      });
    return () => {
      cancelled = true;
    };
  }, [lyrics, showTranslation, translationFallbackLang, translationLang]);

  const scrollToActiveLine = (behavior = 'smooth') => {
    if (lyrics.length === 0 || displayedActiveLineIndex >= lyrics.length) return;
    const viewport = lyricsViewportRef.current;
    const activeLine = viewport?.querySelector(`[data-lyrics-index="${displayedActiveLineIndex}"]`);
    if (!viewport || !activeLine) return;

    const viewportTop = viewport.getBoundingClientRect().top;
    const lineTop = activeLine.getBoundingClientRect().top;
    const targetScrollTop =
      viewport.scrollTop + lineTop - viewportTop - (viewport.clientHeight - activeLine.clientHeight) / 2;

    isProgrammaticScrollRef.current = true;
    viewport.scrollTo({
      top: Math.max(0, targetScrollTop),
      behavior,
    });
    window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 350);
  };

  useEffect(() => {
    if (isAutoFollowPaused) return;
    const prefersReducedMotion = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
    scrollToActiveLine(prefersReducedMotion ? 'auto' : 'smooth');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedActiveLineIndex, fontSize, isAutoFollowPaused, lyrics.length, showTranslation]);

  const handleUserScrollIntent = () => {
    if (isProgrammaticScrollRef.current) return;
    setIsAutoFollowPaused(true);
  };

  const handleSnapToLive = () => {
    setIsAutoFollowPaused(false);
    scrollToActiveLine('smooth');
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

      {status === 'ready' && (
        <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2">
          {lyricsKind === 'plain' && (
            <span className="skin-pill px-3 py-1 text-[11px] font-medium bg-white/8 border border-white/12 text-[var(--text-dim)] backdrop-blur-md whitespace-nowrap">
              Unsynced lyrics • tap-to-seek unavailable
            </span>
          )}
          {lyricsSource && (
            <span className="skin-pill px-2.5 py-1 text-[10px] font-mono-num uppercase tracking-wider bg-white/[0.06] border border-white/10 text-[var(--text-faint)] backdrop-blur-md hidden sm:inline">
              {lyricsSource}
            </span>
          )}
        </div>
      )}

      <div className="absolute top-5 right-5 z-10 flex items-center gap-2">
        {onChangeLyricOffset && lyricsKind !== 'plain' && (
          <div className="hidden sm:inline-flex h-11 items-center gap-1 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 text-[var(--text)] shadow-lg backdrop-blur-xl">
            <button
              type="button"
              onClick={() => onChangeLyricOffset(lyricOffsetMs - 250)}
              title="Delay lyrics (-250ms)"
              className="px-1.5 py-0.5 rounded text-xs text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => onChangeLyricOffset(0)}
              title="Reset timing offset"
              className="font-mono-num text-[11px] text-[var(--text-dim)] hover:text-[var(--accent)] px-1 cursor-pointer"
            >
              {lyricOffsetMs > 0 ? `+${lyricOffsetMs}ms` : `${lyricOffsetMs}ms`}
            </button>
            <button
              type="button"
              onClick={() => onChangeLyricOffset(lyricOffsetMs + 250)}
              title="Advance lyrics (+250ms)"
              className="px-1.5 py-0.5 rounded text-xs text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
            >
              +
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowTranslation((prev) => !prev)}
          title={showTranslation ? 'Hide translation' : 'Translate lyrics'}
          aria-label="Toggle lyrics translation"
          className={`h-11 w-11 rounded-full border grid place-items-center shadow-lg backdrop-blur-xl cursor-pointer transition-colors ${
            showTranslation
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--glass-border)] bg-[var(--glass-bg)] text-[var(--text-dim)] hover:text-[var(--text)]'
          }`}
        >
          <Languages className="w-4 h-4" />
        </button>

        <div
          role="group"
          aria-label="Lyrics font size"
          className={`inline-flex h-11 items-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 text-[var(--text)] shadow-lg backdrop-blur-xl transition-[gap] duration-200 ${
            isFontControlsOpen ? 'gap-2' : 'gap-0'
          }`}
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
                onClick={() => setFontSize((size) => Math.max(14, size - 2))}
                disabled={fontSize <= 14}
                aria-label="Decrease lyrics font size"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--text-dim)] transition-colors hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-9 shrink-0 text-center font-mono-num text-xs tabular-nums">{fontSize}px</span>
              <button
                type="button"
                onClick={() => setFontSize((size) => Math.min(48, size + 2))}
                aria-label="Increase lyrics font size"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--text-dim)] transition-colors hover:bg-white/10 hover:text-[var(--text)] disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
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
              onWheel={handleUserScrollIntent}
              onTouchMove={handleUserScrollIntent}
              onScroll={handleUserScrollIntent}
              className="lyrics-scroll-viewport no-scrollbar w-full h-full overflow-x-hidden overflow-y-auto overscroll-contain"
            >
              <div className="w-full flex flex-col items-center gap-6 py-[44vh]">
                {lyrics.map((line, index) => {
                  const isActive = index === displayedActiveLineIndex;
                  const activeWordIdx =
                    isActive && line.words?.length
                      ? findActiveWordIndex(line.words, effectivePositionMs)
                      : -1;
                  const translatedLine = showTranslation ? translations?.trans?.[index] : null;
                  const romanLine = showTranslation ? translations?.roman?.[index] : null;

                  return (
                    <button
                      key={`${line.timeMs ?? 'plain'}-${index}`}
                      type="button"
                      data-lyrics-index={index}
                      onClick={() => {
                        if (line.timeMs !== null) {
                          onSeek?.(Math.max(0, (line.timeMs - lyricOffsetMs) / 1000));
                        }
                        setIsAutoFollowPaused(false);
                      }}
                      aria-current={isActive ? 'true' : undefined}
                      className={`block w-full text-center font-display font-bold leading-snug transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'text-[var(--accent)] opacity-100 scale-[1.02]'
                          : 'text-[var(--text-dim)] opacity-45 hover:opacity-90 focus-visible:opacity-90'
                      }`}
                      style={{ fontSize: `${fontSize * (isActive ? 1.35 : 1)}px` }}
                    >
                      {isActive && line.words?.length ? (
                        <span>
                          {line.words.map((w, wIdx) => (
                            <span
                              key={`${w.timeMs}-${wIdx}`}
                              className={wIdx <= activeWordIdx ? 'text-[var(--accent)]' : 'opacity-45'}
                            >
                              {w.text}{' '}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span>{line.text}</span>
                      )}
                      {romanLine && (
                        <span className="block text-xs sm:text-sm font-sans font-normal text-[var(--text-faint)] mt-1">
                          {romanLine}
                        </span>
                      )}
                      {translatedLine && (
                        <span className="block text-xs sm:text-sm font-sans font-normal text-[var(--text-dim)] opacity-85 mt-1">
                          {translatedLine}
                        </span>
                      )}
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

      {isAutoFollowPaused && lyrics.length > 0 && lyricsKind !== 'plain' && (
        <button
          type="button"
          onClick={handleSnapToLive}
          className="fixed bottom-8 left-1/2 -translate-x-1/2 z-20 skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] shadow-2xl hover:opacity-90 cursor-pointer"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          Snap to Live
        </button>
      )}
    </section>
  );
}
