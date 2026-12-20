import { useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  BarChart3,
  BookOpen,
  ChevronRight,
  Disc3,
  FolderPlus,
  Info,
  Laptop,
  LayoutGrid,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Youtube,
} from 'lucide-react';
import { ENABLE_YOUTUBE_SESSION_CONTROLS } from '../config/featureFlags';
import { THEME_PRESETS } from '../config/themes';
import { DSP_MODES } from '../services/audioDsp';
import { getRuntimePlatform } from '../services/nativeBridge';

function SettingsSection({ title, children }) {
  return (
    <div className="space-y-2.5">
      <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
        {title}
      </h2>
      <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">{children}</div>
    </div>
  );
}

function SettingsRow({ icon: Icon, title, description, right, onClick }) {
  const content = (
    <>
      <div className="flex items-center gap-3.5 min-w-0">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[var(--accent)] grid place-items-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0 text-left">
          <p className="text-sm font-medium text-[var(--text)] truncate">{title}</p>
          {description && (
            <p className="text-xs text-[var(--text-dim)] mt-0.5 leading-relaxed">{description}</p>
          )}
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
      {content}
    </div>
  );
}

export function SettingsPage({
  appVersion,
  youtubeSessionConnected,
  onConnectYouTubeSession,
  onClearYouTubeSession,
  themeId,
  playerView,
  customThemeColor,
  dspMode = 'off',
  isDspBypassed = false,
  handoffDevice = null,
  isCurrentDeviceActive = true,
  onBack,
  onChangeTheme,
  onChangeCustomThemeColor,
  onChangePlayerView,
  onChangeDspMode,
  onTakeoverHandoff,
  customLibraries = [],
  onAddCustomLibrary,
  onRenameCustomLibrary,
  onDeleteCustomLibrary,
  onResetRotation,
  onOpenSync,
  onOpenWrapped,
  onOpenInfo,
  updateStatus,
  onCheckForUpdates,
  onInstallUpdate,
}) {
  const [query, setQuery] = useState('');
  const [newLibraryName, setNewLibraryName] = useState('');
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [didReset, setDidReset] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const matchesQuery = (text) => !normalizedQuery || text.toLowerCase().includes(normalizedQuery);
  const platform = getRuntimePlatform();
  const isWeb = platform === 'web';
  const updateState = updateStatus?.state || 'idle';
  const updateBusy = updateState === 'checking' || updateState === 'downloading';

  const updateDescription =
    updateState === 'available'
      ? `Version ${updateStatus.version} is downloading...`
      : updateState === 'downloading'
      ? `Downloading update (${Math.round(updateStatus.percent || 0)}%)`
      : updateState === 'downloaded'
      ? `Version ${updateStatus.version} is ready to install.`
      : updateState === 'up-to-date'
      ? 'You are on the latest version.'
      : updateState === 'error'
      ? updateStatus.error || 'Could not check for updates.'
      : platform === 'electron'
      ? 'Check GitHub Releases for the latest Windows build'
      : 'Check GitHub Releases for the latest Android APK';

  const updateButtonLabel =
    updateState === 'checking'
      ? 'Checking...'
      : updateState === 'downloading'
      ? 'Downloading...'
      : updateState === 'downloaded'
      ? 'Restart & Install'
      : 'Check for updates';

  const showAppearance = matchesQuery('accent color theme preset custom player view turntable classic cd');
  const showPlayback = matchesQuery('youtube session android login playback device handoff active spatial 8d concert dsp');
  const showLibrary = matchesQuery('wrapped analytics neglected export sync clean duplicate reset rotation custom libraries collections pills gym');
  const showApp = matchesQuery('updates guide info version changelog');

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-20 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to library"
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">Settings</h1>
            <p className="text-xs text-[var(--text-dim)]">Appearance, playback, analytics &amp; device sync</p>
          </div>
        </div>
        <span className="skin-pill px-3 py-1 text-[11px] font-mono-num border border-white/12 bg-white/[0.04] text-[var(--accent)]">
          v{appVersion || '1.2.0'}
        </span>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter settings..."
          aria-label="Filter settings"
          className="w-full skin-pill bg-[var(--surface)] border border-white/12 pl-10 pr-4 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-border)]"
        />
      </div>

      {showAppearance && (
        <SettingsSection title="Appearance">
          {matchesQuery('accent color theme preset custom') && (
            <SettingsRow
              icon={Palette}
              title="Accent Color"
              description="Personalize player highlights, progress rings, and pills"
              right={
                <div className="flex items-center gap-2 flex-wrap">
                  {Object.values(THEME_PRESETS).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeTheme(preset.id)}
                      aria-label={`Select ${preset.label} accent`}
                      title={preset.label}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        themeId === preset.id
                          ? 'border-[var(--text)] scale-110'
                          : 'border-white/20 opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: preset.accent }}
                    />
                  ))}
                  <label
                    className={`relative w-7 h-7 rounded-full border-2 cursor-pointer overflow-hidden ${
                      themeId === 'custom' ? 'border-[var(--text)] scale-110' : 'border-white/20 opacity-80'
                    }`}
                    title="Custom color"
                  >
                    <input
                      type="color"
                      value={customThemeColor}
                      onInput={(e) => onChangeCustomThemeColor(e.target.value)}
                      onChange={(e) => onChangeCustomThemeColor(e.target.value)}
                      aria-label="Custom accent color"
                      className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                    />
                    <span
                      className="block w-full h-full"
                      style={{
                        background:
                          themeId === 'custom'
                            ? customThemeColor
                            : 'conic-gradient(#ff7f96, #ffd280, #88f0bd, #89c4ff, #ff7f96)',
                      }}
                    />
                  </label>
                </div>
              }
            />
          )}

          {matchesQuery('player view turntable classic cd') && (
            <SettingsRow
              icon={Disc3}
              title="Player View"
              description="Spinning Turntable CD or minimal Classic artwork"
              right={
                <div className="inline-flex p-1 rounded-full bg-white/[0.04] border border-white/10 gap-1">
                  <button
                    type="button"
                    onClick={() => onChangePlayerView('turntable')}
                    className={`skin-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer transition-colors ${
                      playerView === 'turntable'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                        : 'text-[var(--text-dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Disc3 className="w-3.5 h-3.5" />
                    Turntable
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePlayerView('classic')}
                    className={`skin-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs cursor-pointer transition-colors ${
                      playerView === 'classic'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                        : 'text-[var(--text-dim)] hover:text-[var(--text)]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Classic
                  </button>
                </div>
              }
            />
          )}
        </SettingsSection>
      )}

      {showPlayback && (
        <SettingsSection title="Playback & Devices">
          {matchesQuery('spatial 8d concert dsp audio mode') && onChangeDspMode && (
            <SettingsRow
              icon={AudioLines}
              title="Audio DSP Mode"
              description={
                isWeb
                  ? 'Requires Windows Desktop (Electron) — Web uses YouTube iframe audio'
                  : isDspBypassed
                  ? 'Bypassed on current track (playing via YouTube iframe fallback)'
                  : 'Optional Spatial widening, 8D orbital pan, or Live Concert hall'
              }
              right={
                <div className="flex flex-wrap gap-1.5">
                  {DSP_MODES.map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      disabled={isWeb && mode.id !== 'off'}
                      onClick={() => onChangeDspMode(mode.id)}
                      title={isWeb && mode.id !== 'off' ? 'Available on Windows Desktop (Electron)' : mode.description}
                      className={`skin-pill px-3 py-1 text-xs border transition-colors ${
                        dspMode === mode.id
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer'
                          : isWeb && mode.id !== 'off'
                          ? 'border-white/8 bg-white/[0.02] text-[var(--text-faint)] cursor-not-allowed opacity-50'
                          : 'border-white/10 bg-white/[0.04] text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              }
            />
          )}

          {matchesQuery('device handoff active sync phone laptop') && (
            <SettingsRow
              icon={platform === 'capacitor' ? Smartphone : Laptop}
              title="Device Handoff"
              description={
                handoffDevice && !isCurrentDeviceActive
                  ? `Active on ${handoffDevice.deviceName || 'another device'} • Tap to resume here`
                  : 'Instant remote playback switching across Phone & Laptop'
              }
              right={
                handoffDevice && !isCurrentDeviceActive && onTakeoverHandoff ? (
                  <button
                    type="button"
                    onClick={onTakeoverHandoff}
                    className="skin-pill px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
                  >
                    Switch Here
                  </button>
                ) : (
                  <span className="skin-pill inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                    This device
                  </span>
                )
              }
            />
          )}

          {ENABLE_YOUTUBE_SESSION_CONTROLS && !isWeb && matchesQuery('youtube session android login playback') && (
            <SettingsRow
              icon={Youtube}
              title="YouTube Session"
              description={
                youtubeSessionConnected
                  ? 'Connected locally on this device'
                  : 'Connect for authenticated Android playback'
              }
              right={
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
                      className="skin-pill px-3.5 py-1.5 text-xs border border-white/12 bg-white/5 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              }
            />
          )}
        </SettingsSection>
      )}

      {showLibrary && (
        <SettingsSection title="Library & Insights">
          {onOpenWrapped && matchesQuery('wrapped analytics stats neglected export backup') && (
            <SettingsRow
              icon={BarChart3}
              title="Brio Wrapped"
              description="Listening stats, 60+ days neglected gems & JSON/CSV export"
              onClick={onOpenWrapped}
              right={<ChevronRight className="w-4 h-4 text-[var(--text-dim)]" />}
            />
          )}

          {matchesQuery('sync clean youtube music duplicate dead link') && (
            <SettingsRow
              icon={RefreshCw}
              title="Sync & Clean"
              description="Delta-sync YouTube Music, resolve duplicates & flag dead links"
              onClick={onOpenSync}
              right={<ChevronRight className="w-4 h-4 text-[var(--text-dim)]" />}
            />
          )}

          {matchesQuery('custom libraries collections pills gym workout add rename delete') && onAddCustomLibrary && (
            <div className="px-4 py-3.5 space-y-3">
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[var(--accent)] grid place-items-center shrink-0">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">Custom Libraries</p>
                  <p className="text-xs text-[var(--text-dim)] mt-0.5">
                    Create, rename, or remove personal library pills (e.g. Workout, Drive, Focus)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newLibraryName}
                  onChange={(e) => setNewLibraryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newLibraryName.trim()) {
                      onAddCustomLibrary(newLibraryName.trim());
                      setNewLibraryName('');
                    }
                  }}
                  placeholder="New library name..."
                  aria-label="New custom library name"
                  className="flex-1 skin-pill bg-white/[0.04] border border-white/12 px-3.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-border)]"
                />
                <button
                  type="button"
                  disabled={!newLibraryName.trim()}
                  onClick={() => {
                    if (!newLibraryName.trim()) return;
                    onAddCustomLibrary(newLibraryName.trim());
                    setNewLibraryName('');
                  }}
                  className="skin-pill px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90 disabled:opacity-40"
                >
                  Add
                </button>
              </div>

              {customLibraries.length > 0 && (
                <div className="space-y-2">
                  {customLibraries.map((lib) => (
                    <div key={lib.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={lib.label}
                        onChange={(e) => onRenameCustomLibrary?.(lib.id, e.target.value)}
                        aria-label={`Rename ${lib.label}`}
                        className="flex-1 skin-pill bg-white/[0.03] border border-white/10 px-3 py-1 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-border)]"
                      />
                      <button
                        type="button"
                        onClick={() => onDeleteCustomLibrary?.(lib.id)}
                        aria-label={`Delete ${lib.label}`}
                        className="p-1.5 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {matchesQuery('clear reset smart rotation fresh history cooldown') && (
            <div className="px-4 py-3.5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[var(--accent)] grid place-items-center shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text)]">Clear Smart Rotation</p>
                    <p className="text-xs text-[var(--text-dim)] mt-0.5">
                      Reset play counts, 24h cooldowns, Spotlight &amp; Snooze
                    </p>
                  </div>
                </div>
                {!isConfirmingReset && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsConfirmingReset(true);
                      setDidReset(false);
                    }}
                    className="skin-pill px-3.5 py-1.5 text-xs font-medium border border-white/14 bg-white/6 text-[var(--text)] hover:bg-white/12 cursor-pointer shrink-0"
                  >
                    {didReset ? 'Cleared' : 'Clear'}
                  </button>
                )}
              </div>

              {isConfirmingReset && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-xs text-[var(--text)]">
                    Reset Smart Rotation history for all tracks? This cannot be undone.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsConfirmingReset(false)}
                      className="skin-pill px-3 py-1.5 text-xs bg-white/8 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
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
                      className="skin-pill px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
                    >
                      Confirm Clear
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </SettingsSection>
      )}

      {showApp && (
        <SettingsSection title="App & Updates">
          {matchesQuery('updates automatic update electron android') && platform !== 'web' && (
            <SettingsRow
              icon={platform === 'electron' ? RefreshCw : Smartphone}
              title="App Updates"
              description={updateDescription}
              right={
                <button
                  type="button"
                  onClick={updateState === 'downloaded' ? onInstallUpdate : onCheckForUpdates}
                  disabled={updateBusy}
                  className={`skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs border border-white/10 bg-white/5 ${
                    updateBusy
                      ? 'text-[var(--text-faint)] cursor-not-allowed'
                      : 'text-[var(--text)] hover:bg-white/10 cursor-pointer'
                  }`}
                >
                  {platform === 'electron' ? updateButtonLabel : 'Check for updates'}
                </button>
              }
            />
          )}

          {onOpenInfo && matchesQuery('guide info changelog features help') && (
            <SettingsRow
              icon={BookOpen}
              title="Brio Guide &amp; Release Notes"
              description="Features, platform capabilities &amp; keyboard shortcuts"
              onClick={onOpenInfo}
              right={<ChevronRight className="w-4 h-4 text-[var(--text-dim)]" />}
            />
          )}

          {matchesQuery('app version build version') && (
            <SettingsRow
              icon={Info}
              title="App Version"
              description="Installed Brio build"
              right={
                <span className="font-mono-num text-xs text-[var(--accent)]">
                  v{appVersion || '1.2.0'}
                </span>
              }
            />
          )}
        </SettingsSection>
      )}
    </section>
  );
}
