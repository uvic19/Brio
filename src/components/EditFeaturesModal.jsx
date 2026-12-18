import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { PLAYBACK_FEATURES } from '../config/playbackFeatures';

export function EditFeaturesModal({ isOpen, pinnedFeatures, onChange, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-features-title"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            className="menu-popover w-full max-w-lg rounded-3xl p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="edit-features-title" className="font-display text-xl font-bold">Edit Features</h2>
                <p className="text-xs text-[var(--text-dim)] mt-1">
                  Choose which enabled features appear in the playback quick menu.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Edit Features"
                className="w-9 h-9 rounded-full grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-white/[0.07]">
              {PLAYBACK_FEATURES.map((feature) => {
                const isPinned = pinnedFeatures.includes(feature.id);
                return (
                  <button
                    key={feature.id}
                    type="button"
                    aria-pressed={isPinned}
                    onClick={() => onChange(feature.id)}
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{feature.label}</span>
                      <span className="block text-xs text-[var(--text-dim)] mt-0.5">{feature.description}</span>
                    </span>
                    <span
                      className={`w-6 h-6 rounded-full border grid place-items-center shrink-0 ${
                        isPinned
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : 'border-white/20 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-5">
              <button
                type="button"
                onClick={onClose}
                className="skin-pill px-5 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
              >
                Done
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
