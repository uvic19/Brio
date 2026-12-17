import { useEffect, useRef, useState } from 'react';
import { Minus, Square, X } from 'lucide-react';

/**
 * Hover-triggered frameless window bar for Electron desktop.
 * Uses pointer Y-coordinates with a close grace delay so -webkit-app-region: drag
 * never causes CSS :hover flicker at the top edge.
 */
export function DesktopWindowBar() {
  const isElectron = typeof window !== 'undefined' && Boolean(window.brioDesktop?.windowAction);
  const [isVisible, setIsVisible] = useState(false);
  const hideTimerRef = useRef(null);

  useEffect(() => {
    if (!isElectron) return undefined;

    const clearHideTimer = () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };

    const onMouseMove = (e) => {
      if (e.clientY <= 14) {
        clearHideTimer();
        setIsVisible(true);
      } else if (e.clientY > 44) {
        if (!hideTimerRef.current) {
          hideTimerRef.current = setTimeout(() => {
            setIsVisible(false);
            hideTimerRef.current = null;
          }, 180);
        }
      } else {
        clearHideTimer();
      }
    };

    const onMouseLeave = () => {
      clearHideTimer();
      hideTimerRef.current = setTimeout(() => {
        setIsVisible(false);
        hideTimerRef.current = null;
      }, 180);
    };

    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseleave', onMouseLeave);
    return () => {
      clearHideTimer();
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [isElectron]);

  if (!isElectron) return null;

  const sendAction = (action) => window.brioDesktop.windowAction(action);

  return (
    <div
      className={`fixed top-0 left-0 right-0 h-9 z-[100] px-4 flex items-center justify-between bg-[rgba(12,12,16,0.92)] backdrop-blur-xl border-b border-[var(--glass-border)] transition-all duration-200 ${
        isVisible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 -translate-y-full pointer-events-none'
      }`}
    >
      <div className="flex-1 flex items-center gap-2 text-xs font-medium text-[var(--text-dim)]" style={{ WebkitAppRegion: 'drag' }}>
        <img src="/brio-icon-dark.png" alt="" className="w-4 h-4 rounded-sm" />
        <span className="font-display text-[var(--text)]">Brio</span>
      </div>

      <div className="flex items-center gap-1" style={{ WebkitAppRegion: 'no-drag' }}>
        <button
          type="button"
          aria-label="Minimize window"
          onClick={() => sendAction('minimize')}
          className="w-7 h-6 rounded-md grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/10 cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Maximize window"
          onClick={() => sendAction('maximize')}
          className="w-7 h-6 rounded-md grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/10 cursor-pointer"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          type="button"
          aria-label="Close window"
          onClick={() => sendAction('close')}
          className="w-7 h-6 rounded-md grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/15 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
