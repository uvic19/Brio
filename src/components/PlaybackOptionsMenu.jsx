import { AnimatePresence, motion } from 'framer-motion';
import { AudioLines, Bluetooth, Check, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import {
  PLAYBACK_FEATURES,
  isPlaybackFeatureSupported,
  playbackFeatureSupportHint,
} from '../config/playbackFeatures';
import { getRuntimePlatform } from '../services/nativeBridge';

const FEATURE_ICONS = {
  crossfadeEnabled: Volume2,
  volumeLeveling: VolumeX,
  silenceSkip: AudioLines,
  gaplessEnabled: ChevronRight,
  equalizerEnabled: AudioLines,
  bluetoothAutoSwitch: Bluetooth,
  pitchScrub: AudioLines,
};

export function PlaybackOptionsMenu({
  isOpen,
  pinnedFeatures,
  featureSettings,
  onToggleFeature,
  onOpenEditFeatures,
}) {
  const actions = PLAYBACK_FEATURES.filter((feature) => pinnedFeatures.includes(feature.id));
  const platform = getRuntimePlatform();

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: -6 }}
          transition={{ duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
          className="menu-popover absolute right-0 top-12 w-60 rounded-2xl py-1 z-20 origin-top-right"
        >
          {actions.length > 0 ? (
            <div className="divide-y divide-white/[0.07]">
              {actions.map((feature) => {
                const Icon = FEATURE_ICONS[feature.id] || Check;
                const isUnavailable = !isPlaybackFeatureSupported(feature.id, platform);
                const unavailableHint = playbackFeatureSupportHint(feature.id, platform);
                return (
                  <button
                    key={feature.id}
                    type="button"
                    aria-pressed={isUnavailable ? undefined : Boolean(featureSettings[feature.id])}
                    aria-disabled={isUnavailable}
                    disabled={isUnavailable}
                    onClick={() => onToggleFeature(feature.id)}
                    title={unavailableHint || undefined}
                    className={`w-full flex items-center justify-between text-xs px-4 py-3 ${
                      isUnavailable ? 'opacity-55 cursor-not-allowed' : 'hover:bg-white/[0.06] cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 text-[var(--text)]">
                      <Icon className="w-4 h-4 text-[var(--accent)]" />
                      {feature.menuLabel}
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-[var(--accent)]">
                      {isUnavailable ? 'UNAVAILABLE' : featureSettings[feature.id] ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-4 py-4 text-center">
              <p className="text-xs font-medium text-[var(--text)]">No quick features selected</p>
              <p className="text-[11px] text-[var(--text-dim)] mt-1">Choose actions for this menu in Settings.</p>
              <button
                type="button"
                onClick={onOpenEditFeatures}
                className="skin-pill mt-3 px-3.5 py-1.5 text-[11px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer"
              >
                Edit Features
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
