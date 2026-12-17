import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/**
 * Theme-matched animated startup splash screen.
 * Uses GPU-composited transform/opacity and centralized CSS theme tokens.
 */
export function SplashScreen({ onComplete }) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setIsVisible(false), 900);
    const doneTimer = setTimeout(() => onComplete?.(), 1300);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="brio-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[200] bg-[var(--bg)] flex flex-col items-center justify-center gap-5 select-none pointer-events-auto"
          aria-hidden="true"
        >
          <div className="ambient-field">
            <div className="orb orb-1" />
            <div className="orb orb-2" />
          </div>

          <motion.div
            initial={{ scale: 0.84, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-24 h-24 grid place-items-center"
          >
            <svg width="96" height="96" viewBox="0 0 96 96" className="absolute inset-0 -rotate-90">
              <circle cx="48" cy="48" r="44" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2.5" />
              <motion.circle
                cx="48"
                cy="48"
                r="44"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={276.46}
                initial={{ strokeDashoffset: 276.46 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <motion.img
              src="/brio-icon-dark.png"
              alt="Brio"
              width={72}
              height={72}
              animate={{ rotate: 360 }}
              transition={{ duration: 3.2, ease: 'linear', repeat: Infinity }}
              className="w-[72px] h-[72px] rounded-full border border-white/15 object-cover"
            />
          </motion.div>

          <motion.div
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 text-center space-y-1"
          >
            <p className="font-display text-2xl font-bold tracking-tight text-[var(--text)]">Brio</p>
            <p className="font-mono-num text-[11px] uppercase tracking-[0.2em] text-[var(--accent)]">
              Smart Rotation
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
