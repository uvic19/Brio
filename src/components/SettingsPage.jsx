import { useState } from 'react';
import { ArrowLeft, Disc3, LayoutGrid, Pencil, RefreshCw, RotateCcw, Search, Smartphone } from 'lucide-react';
import { ENABLE_YOUTUBE_SESSION_CONTROLS } from '../config/featureFlags';
import { isPlaybackFeatureSupported, playbackFeatureSupportHint } from '../config/playbackFeatures';
import { THEME_PRESETS } from '../config/themes';
import { getRuntimePlatform } from '../services/nativeBridge';
import { EditFeaturesModal } from './EditFeaturesModal';
import { EqualizerPanel } from './EqualizerPanel';
import { FeatureToggleRow } from './FeatureToggleRow';

export function SettingsPage({
  appVersion,
  youtubeSessionConnected,
  onConnectYouTubeSession,
  onClearYouTubeSession,
  themeId,
  playerView,
  crossfadeEnabled,
  playbackFeatures,
  pinnedMenuActions,
  eqProfile,
  eqBands,
  bluetoothProfiles,
  isEditFeaturesOpen,
  onBack,
  onChangeTheme,
  onChangePlayerView,
  onToggleCrossfade,
  onToggleFeature,
  onTogglePinnedFeature,
  onChangeEqProfile,
  onChangeEqBand,
  onChangeBluetoothProfile,
  onOpenEditFeatures,
  onCloseEditFeatures,
  onResetRotation,
  onOpenSync,
  updateStatus,
  onCheckForUpdates,
  onInstallUpdate,
}) {
  const [query, setQuery] = useState('');
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [didReset, setDidReset] = useState(false);
  const platform = getRuntimePlatform();
  const isWeb = platform === 'web';
  const updateState = updateStatus?.status || 'idle';
  const updateBusy = ['checking', 'available', 'downloading', 'installing', 'unsupported'].includes(updateState);
  const updateButtonLabel = updateState === 'downloaded'
    ? 'Restart to update'
    : updateState === 'checking'
      ? 'Checking...'
      : updateState === 'available' || updateState === 'downloading'
        ? `Downloading${Number.isFinite(updateStatus?.percent) ? ` ${updateStatus.percent}%` : '...'}`
        : updateState === 'installing'
          ? 'Restarting...'
          : 'Check for updates';
  const updateDescription = updateState === 'not-available'
    ? `You're up to date${updateStatus?.version ? ` (${updateStatus.version})` : ''}.`
    : updateState === 'downloaded'
      ? `Update ${updateStatus?.version || ''} is ready to apply.`
    : updateState === 'error'
      ? updateStatus.message || 'Update check failed. Try again.'
      : updateState === 'unsupported'
        ? 'Updates are available in installed Windows builds.'
        : platform === 'electron'
          ? 'Windows updates download automatically when available.'
          : 'Checks for a compatible Android live update.';
  const normalizedQuery = query.trim().toLowerCase();
  const matchesQuery = (text) => !normalizedQuery || text.toLowerCase().includes(normalizedQuery);

  return (
    <section className="max-w-4xl mx-auto w-full space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white/8 border border-white/14 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Library
        </button>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
        <span className="w-16" aria-hidden="true" />
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search settings (theme, player, equalizer, silence skip, updates)..."
          className="skin-pill w-full h-11 pl-11 pr-4 bg-white/[0.05] border border-white/[0.10] text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-border)]"
        />
      </div>

      <div className="divide-y divide-white/[0.07]">
        {matchesQuery('theme preset coral mint lilac accent dark') && (
          <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Neon Pastel Accent</p>
              <p className="text-xs text-[var(--text-dim)]">Accent color for controls, rings &amp; active highlights</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.values(THEME_PRESETS).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeTheme(preset.id)}
                  className={`skin-pill px-3.5 py-1.5 text-xs font-medium border flex items-center gap-2 cursor-pointer ${
                    themeId === preset.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-white/12 bg-white/5 text-[var(--text-dim)] hover:text-[var(--text)]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: preset.accent }} />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {matchesQuery('player view turntable classic cd') && (
          <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Player View</p>
              <p className="text-xs text-[var(--text-dim)]">Default Turntable CD or Classic artwork</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onChangePlayerView('turntable')}
                className={`skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs border cursor-pointer ${
                  playerView === 'turntable'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-white/12 bg-white/5 text-[var(--text-dim)]'
                }`}
              >
                <Disc3 className="w-3.5 h-3.5" />
                Turntable
              </button>
              <button
                type="button"
                onClick={() => onChangePlayerView('classic')}
                className={`skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs border cursor-pointer ${
                  playerView === 'classic'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-white/12 bg-white/5 text-[var(--text-dim)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Classic
              </button>
            </div>
          </div>
        )}

        {matchesQuery('crossfade audio playback transition') && (
          <FeatureToggleRow
            title="Crossfade (3s)"
            description="Smoothly blend between tracks."
            enabled={crossfadeEnabled}
            onToggle={onToggleCrossfade}
            disabled={platform !== 'electron'}
            hint={platform !== 'electron' ? 'Available only with the Electron audio player.' : ''}
          />
        )}

        {matchesQuery('auto volume leveling loudness') && (
          <FeatureToggleRow
            title="Auto-Volume Leveling"
            description="Keep perceived loudness consistent between tracks."
            enabled={Boolean(playbackFeatures.volumeLeveling)}
            onToggle={() => onToggleFeature('volumeLeveling')}
            disabled={!isPlaybackFeatureSupported('volumeLeveling', platform)}
            hint={playbackFeatureSupportHint('volumeLeveling', platform)}
          />
        )}

        {matchesQuery('intro outro silence skip') && (
          <FeatureToggleRow
            title="Intro / Outro Silence Skip"
            description="Skip quiet sections at the start and end of tracks."
            enabled={Boolean(playbackFeatures.silenceSkip)}
            onToggle={() => onToggleFeature('silenceSkip')}
            disabled={!isPlaybackFeatureSupported('silenceSkip', platform)}
            hint={playbackFeatureSupportHint('silenceSkip', platform)}
          />
        )}

        {matchesQuery('gapless playback transition') && (
          <FeatureToggleRow
            title="Gapless Playback"
            description="Reduce the pause between consecutive tracks."
            enabled={Boolean(playbackFeatures.gaplessEnabled)}
            onToggle={() => onToggleFeature('gaplessEnabled')}
            disabled={!isPlaybackFeatureSupported('gaplessEnabled', platform)}
            hint={playbackFeatureSupportHint('gaplessEnabled', platform)}
          />
        )}

        {matchesQuery('pitch scrub turntable playback speed') && (
          <FeatureToggleRow
            title="Pitch Scrub"
            description="Hear playback speed and pitch change while dragging the turntable."
            enabled={Boolean(playbackFeatures.pitchScrub)}
            onToggle={() => onToggleFeature('pitchScrub')}
            disabled={!isPlaybackFeatureSupported('pitchScrub', platform)}
            hint={playbackFeatureSupportHint('pitchScrub', platform)}
          />
        )}

        {matchesQuery('equalizer eq 10 band profile sound') && (
          <>
            <FeatureToggleRow
              title="10-Band Equalizer"
              description="Enable custom frequency shaping and saved sound profiles."
              enabled={Boolean(playbackFeatures.equalizerEnabled)}
              onToggle={() => onToggleFeature('equalizerEnabled')}
              disabled={!isPlaybackFeatureSupported('equalizerEnabled', platform)}
              hint={playbackFeatureSupportHint('equalizerEnabled', platform)}
            />
            <EqualizerPanel
              enabled={
                Boolean(playbackFeatures.equalizerEnabled) &&
                isPlaybackFeatureSupported('equalizerEnabled', platform)
              }
              bands={eqBands}
              profile={eqProfile}
              onChangeProfile={onChangeEqProfile}
              onChangeBand={onChangeEqBand}
            />
          </>
        )}

        {matchesQuery('bluetooth auto switch earbuds car profile') && (
          <>
            <FeatureToggleRow
              title="Bluetooth Auto-Switch"
              description="Select a sound profile when your output device changes."
              enabled={Boolean(playbackFeatures.bluetoothAutoSwitch)}
              onToggle={() => onToggleFeature('bluetoothAutoSwitch')}
              disabled={!isPlaybackFeatureSupported('bluetoothAutoSwitch', platform)}
              hint={
                platform === 'capacitor'
                  ? 'Device switching is managed by Android.'
                  : playbackFeatureSupportHint('bluetoothAutoSwitch', platform)
              }
            />
            <div className="py-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {['earbuds', 'car'].map((device) => (
                <label key={device} className="flex items-center justify-between gap-3 text-xs text-[var(--text-dim)]">
                  <span className="capitalize">{device} profile</span>
                  <select
                    value={bluetoothProfiles[device]}
                    onChange={(event) => onChangeBluetoothProfile(device, event.target.value)}
                    disabled={
                      !playbackFeatures.bluetoothAutoSwitch ||
                      !isPlaybackFeatureSupported('bluetoothAutoSwitch', platform)
                    }
                    aria-label={`${device} Bluetooth profile`}
                    className="skin-pill h-9 px-3 bg-white/[0.06] border border-white/10 text-xs text-[var(--text)]"
                  >
                    <option value="default">Default</option>
                    <option value="earbuds">Earbuds</option>
                    <option value="car">Car</option>
                    <option value="laptop">Laptop</option>
                  </select>
                </label>
              ))}
            </div>
          </>
        )}

        {matchesQuery('edit features menu quick access player three dot') && (
          <button
            type="button"
            onClick={onOpenEditFeatures}
            className="w-full py-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-xl cursor-pointer"
          >
            <div>
              <p className="text-sm font-medium">Edit Features</p>
              <p className="text-xs text-[var(--text-dim)]">
                Choose which enabled playback features appear in the three-dot menu
              </p>
            </div>
            <Pencil className="w-4 h-4 text-[var(--accent)]" />
          </button>
        )}

        {matchesQuery('updates automatic update electron android') && platform !== 'web' && (
          <div className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">App Updates</p>
              <p
                role={updateState === 'error' ? 'alert' : 'status'}
                className="text-xs mt-1 text-[var(--text-dim)]"
              >
                {updateDescription}
              </p>
            </div>
            <button
              type="button"
              onClick={updateState === 'downloaded' ? onInstallUpdate : onCheckForUpdates}
              disabled={platform === 'web' || updateBusy}
              className={`skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs border border-white/10 bg-white/5 ${
                platform === 'web' || updateBusy
                  ? 'text-[var(--text-faint)] cursor-not-allowed'
                  : 'text-[var(--text)] hover:bg-white/10 cursor-pointer'
              }`}
            >
              {platform === 'electron' ? <RefreshCw className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
              {platform === 'electron' ? updateButtonLabel : 'Check for updates'}
            </button>
          </div>
        )}

        {ENABLE_YOUTUBE_SESSION_CONTROLS && !isWeb && matchesQuery('youtube session android login playback') && (
          <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">YouTube Session</p>
              <p className="text-xs text-[var(--text-dim)]">
                {youtubeSessionConnected ? 'Connected locally on this device' : 'Connect for authenticated Android playback'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onConnectYouTubeSession}
                className="skin-pill px-3.5 py-1.5 text-xs font-semibold border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
              >
                {youtubeSessionConnected ? 'Reconnect' : 'Connect'}
              </button>
              {youtubeSessionConnected && (
                <button
                  type="button"
                  onClick={onClearYouTubeSession}
                  className="skin-pill px-3.5 py-1.5 text-xs border border-white/12 bg-white/5 text-[var(--text-dim)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {matchesQuery('clear reset smart rotation fresh history cooldown') && (
          <div className="py-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Clear Smart Rotation</p>
                <p className="text-xs text-[var(--text-dim)]">
                  Reset play counts, 24h cooldowns, Spotlight, and Snooze so rotation starts fresh
                </p>
              </div>
              {!isConfirmingReset && (
                <button
                  type="button"
                  onClick={() => {
                    setIsConfirmingReset(true);
                    setDidReset(false);
                  }}
                  className="skin-pill inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium border border-white/14 bg-white/6 text-[var(--text)] hover:bg-white/12 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {didReset ? 'Cleared' : 'Clear Rotation'}
                </button>
              )}
            </div>

            {isConfirmingReset && (
              <div className="skin-tile p-3.5 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs text-[var(--text)]">
                  Reset Smart Rotation history for all tracks? This cannot be undone.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsConfirmingReset(false)}
                    className="skin-pill px-3.5 py-1.5 text-xs bg-white/8 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetRotation?.();
                      setIsConfirmingReset(false);
                      setDidReset(true);
                    }}
                    className="skin-pill px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
                  >
                    Confirm Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {matchesQuery('sync clean youtube music duplicate dead link') && (
          <button
            type="button"
            onClick={onOpenSync}
            className="w-full py-5 flex items-center justify-between hover:bg-white/[0.03] px-2 -mx-2 rounded-xl cursor-pointer text-left"
          >
            <div>
              <p className="text-sm font-medium">Sync &amp; Clean</p>
              <p className="text-xs text-[var(--text-dim)]">
                Delta-sync YouTube Music, resolve duplicates, flag dead links
              </p>
            </div>
            <RefreshCw className="w-4 h-4 text-[var(--accent)]" />
          </button>
        )}

        {matchesQuery('app version build version') && (
          <div className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">App Version</p>
              <p className="text-xs text-[var(--text-dim)]">Installed Brio build</p>
            </div>
            <span className="font-mono-num text-xs text-[var(--accent)]">v{appVersion || '1.0.2'}</span>
          </div>
        )}
      </div>
      <EditFeaturesModal
        isOpen={isEditFeaturesOpen}
        pinnedFeatures={pinnedMenuActions}
        onChange={onTogglePinnedFeature}
        onClose={onCloseEditFeatures}
      />
    </section>
  );
}
