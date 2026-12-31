import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronRight,
  Command,
  Disc3,
  EyeOff,
  FolderPlus,
  Globe,
  Info,
  Keyboard,
  LayoutGrid,
  Mic2,
  Palette,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Youtube,
} from 'lucide-react';
import { ENABLE_YOUTUBE_SESSION_CONTROLS } from '../config/featureFlags';
import { THEME_PRESETS } from '../config/themes';
import { getRuntimePlatform } from '../services/nativeBridge';

const SETTINGS_TABS = [
  { id: 'youtube', group: 'Account & Library', label: 'YouTube & Sync', icon: Youtube, keywords: 'youtube session sync clean custom libraries collections wrapped reset rotation' },
  { id: 'audio', group: 'Playback', label: 'Audio & Crossfade', icon: SlidersHorizontal, keywords: 'crossfade curve even fade silk beat swap sponsorblock playback speed' },
  { id: 'lyrics', group: 'Playback', label: 'Live Lyrics', icon: Mic2, keywords: 'lyrics sources translation romanization waterfall' },
  { id: 'filters', group: 'Content', label: 'Filters & Hidden', icon: EyeOff, keywords: 'explicit hidden artists home sections' },
  { id: 'themes', group: 'Appearance', label: 'Themes & Stage', icon: Palette, keywords: 'theme accent color preset custom turntable classic player view' },
  { id: 'general', group: 'App', label: 'General & Desktop', icon: Globe, keywords: 'language country region charts start page' },
  { id: 'shortcuts', group: 'App', label: 'Shortcuts', icon: Keyboard, keywords: 'keyboard shortcuts ctrl k command palette' },
  { id: 'updates', group: 'App', label: 'Updates & Guide', icon: Info, keywords: 'updates guide info version changelog apk' },
];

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

function SettingsRow({ icon: Icon, title, description, right, onClick, badge }) {
  const content = (
    <>
      <div className="flex items-center gap-3.5 min-w-0">
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[var(--accent)] grid place-items-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0 text-left">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-[var(--text)] truncate">{title}</p>
            {badge && (
              <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[var(--text-faint)] shrink-0">
                {badge}
              </span>
            )}
          </div>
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
  initialTab = 'themes',
  youtubeSessionConnected,
  onConnectYouTubeSession,
  onClearYouTubeSession,
  themeId,
  playerView,
  customThemeColor,
  onBack,
  onChangeTheme,
  onChangeCustomThemeColor,
  onChangePlayerView,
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
  const [activeTab, setActiveTab] = useState(initialTab || 'themes');
  const [mobileDrillOpen, setMobileDrillOpen] = useState(false);
  const [newLibraryName, setNewLibraryName] = useState('');
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [didReset, setDidReset] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const normalizedQuery = query.trim().toLowerCase();
  const matchesQuery = (text) => !normalizedQuery || text.toLowerCase().includes(normalizedQuery);
  const platform = getRuntimePlatform();
  const isWeb = platform === 'web';
  const updateState = updateStatus?.status || 'idle';
  const updateBusy = updateState === 'checking' || updateState === 'downloading' || updateState === 'installing';
  const needsManualApk =
    platform === 'capacitor' &&
    updateState === 'error' &&
    typeof updateStatus?.message === 'string' &&
    updateStatus.message.includes('different Android app version');

  const updateDescription =
    updateState === 'checking'
      ? 'Checking for updates...'
      : updateState === 'available'
      ? `Version ${updateStatus.version} is downloading...`
      : updateState === 'downloading'
      ? `Downloading update (${Math.round(updateStatus.percent || 0)}%)`
      : updateState === 'downloaded'
      ? `Version ${updateStatus.version} is ready to install.`
      : updateState === 'installing'
      ? 'Installing update and restarting...'
      : updateState === 'not-available'
      ? 'You are on the latest version.'
      : updateState === 'unsupported'
      ? 'Automatic updates are only supported in packaged desktop or Android builds.'
      : updateState === 'error'
      ? updateStatus.message || 'Could not check for updates.'
      : platform === 'electron'
      ? 'Check GitHub Releases for the latest Windows build'
      : 'Check for over-the-air updates or install the latest Android APK';

  const updateButtonLabel =
    updateState === 'checking'
      ? 'Checking...'
      : updateState === 'downloading'
      ? 'Downloading...'
      : updateState === 'installing'
      ? 'Installing...'
      : updateState === 'downloaded'
      ? 'Restart & Install'
      : 'Check for updates';

  const showTabContent = (tabId) => {
    if (normalizedQuery) {
      const meta = SETTINGS_TABS.find((t) => t.id === tabId);
      return matchesQuery(`${meta?.label || ''} ${meta?.keywords || ''}`);
    }
    return activeTab === tabId;
  };

  const currentTabMeta = SETTINGS_TABS.find((t) => t.id === activeTab) || SETTINGS_TABS[0];

  const renderTabBody = () => (
    <div className="space-y-6">
      {showTabContent('youtube') && (
        <SettingsSection title="YouTube &amp; Sync">
          {ENABLE_YOUTUBE_SESSION_CONTROLS && !isWeb && (
            <SettingsRow
              icon={Youtube}
              title="YouTube Music Connection"
              description={
                youtubeSessionConnected
                  ? 'Connected locally on this device'
                  : 'One-time sign-in for personalized Home, Artists, Albums & Subscriptions (full WEB_REMIX wiring in Phase 2)'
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

          {isWeb && (
            <SettingsRow
              icon={Youtube}
              title="YouTube Music Account"
              description="Signed-in YouTube Music sessions run on Electron & Android; Web uses anonymous Explore & Search."
              badge="Electron / Android"
            />
          )}

          <SettingsRow
            icon={RefreshCw}
            title="Sync &amp; Clean"
            description="Delta-sync YouTube Music playlists, resolve duplicates &amp; flag dead links"
            onClick={onOpenSync}
            right={<ChevronRight className="w-4 h-4 text-[var(--text-dim)]" />}
          />

          {onOpenWrapped && (
            <SettingsRow
              icon={BarChart3}
              title="Brio Wrapped"
              description="Listening stats, 60+ days neglected gems &amp; JSON/CSV backup export"
              onClick={onOpenWrapped}
              right={<ChevronRight className="w-4 h-4 text-[var(--text-dim)]" />}
            />
          )}

          {onAddCustomLibrary && (
            <div className="px-4 py-3.5 space-y-3">
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[var(--accent)] grid place-items-center shrink-0">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">Custom Libraries</p>
                  <p className="text-xs text-[var(--text-dim)] mt-0.5">
                    Create, rename, or remove personal collection pills (synced via Firestore)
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
        </SettingsSection>
      )}

      {showTabContent('audio') && (
        <SettingsSection title="Audio &amp; Crossfade">
          <SettingsRow
            icon={SlidersHorizontal}
            title="Crossfade Curve"
            description="Dual-deck transitions (Even Fade, Silk Curve, Beat Swap) with micro-fades on Electron &amp; Android"
            badge="Phase 4"
          />
          <SettingsRow
            icon={Sparkles}
            title="SponsorBlock Non-Music Skip"
            description="Automatically skip talking intros and skits in music videos"
            badge="Phase 4"
          />
        </SettingsSection>
      )}

      {showTabContent('lyrics') && (
        <SettingsSection title="Live Lyrics">
          <SettingsRow
            icon={Mic2}
            title="Lyrics Sources &amp; Translation"
            description="Reorderable Syllable Sweep / Word Sync / Line Sync sources, Translate into &amp; Fallback language, and Snap to Live"
            badge="Phase 5"
          />
        </SettingsSection>
      )}

      {showTabContent('filters') && (
        <SettingsSection title="Filters &amp; Hidden">
          <SettingsRow
            icon={EyeOff}
            title="Hidden Artists &amp; Home Sections"
            description="Manage artists hidden from Artist pages and sections hidden from Home"
            badge="Phase 3"
          />
        </SettingsSection>
      )}

      {showTabContent('themes') && (
        <SettingsSection title="Themes &amp; Stage">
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
        </SettingsSection>
      )}

      {showTabContent('general') && (
        <SettingsSection title="General &amp; Desktop">
          <SettingsRow
            icon={Globe}
            title="Charts &amp; Song Info Region"
            description="Localized YouTube Music charts and Explore feeds"
            badge="Phase 3"
          />
        </SettingsSection>
      )}

      {showTabContent('shortcuts') && (
        <SettingsSection title="Shortcuts">
          <SettingsRow
            icon={Command}
            title="Command Palette"
            description="Quick-jump to any page, setting, collection, or track"
            right={
              <span className="font-mono-num text-xs px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/12 text-[var(--text)]">
                Ctrl + K
              </span>
            }
          />
          <SettingsRow
            icon={Keyboard}
            title="Playback Controls"
            description="Play/Pause, Skip Next/Previous, and Seek"
            right={
              <span className="font-mono-num text-xs text-[var(--text-dim)]">
                Space · J / L · S
              </span>
            }
          />
        </SettingsSection>
      )}

      {showTabContent('updates') && (
        <SettingsSection title="Updates &amp; Guide">
          {platform !== 'web' && (
            <SettingsRow
              icon={platform === 'electron' ? RefreshCw : Smartphone}
              title="App Updates"
              description={updateDescription}
              right={
                <div className="flex items-center gap-2">
                  {needsManualApk && (
                    <a
                      href="https://github.com/uvic19/Brio/releases/latest"
                      target="_blank"
                      rel="noreferrer"
                      className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[var(--accent)] text-[#070709] hover:opacity-90"
                    >
                      Download APK
                    </a>
                  )}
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
                    {updateButtonLabel}
                  </button>
                </div>
              }
            />
          )}

          {onOpenInfo && (
            <SettingsRow
              icon={BookOpen}
              title="Brio Guide &amp; Release Notes"
              description="Features, platform capabilities &amp; keyboard shortcuts"
              onClick={onOpenInfo}
              right={<ChevronRight className="w-4 h-4 text-[var(--text-dim)]" />}
            />
          )}

          <SettingsRow
            icon={Info}
            title="App Version"
            description="Installed Brio build"
            right={
              <span className="font-mono-num text-xs text-[var(--accent)]">
                v{appVersion || '1.2.3'}
              </span>
            }
          />
        </SettingsSection>
      )}
    </div>
  );

  return (
    <section className="max-w-5xl mx-auto pb-16 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (mobileDrillOpen && !normalizedQuery) {
                setMobileDrillOpen(false);
              } else {
                onBack();
              }
            }}
            aria-label={mobileDrillOpen ? 'Back to settings categories' : 'Back'}
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
              {mobileDrillOpen && !normalizedQuery ? currentTabMeta.label : 'Settings'}
            </h1>
            <p className="text-xs text-[var(--text-dim)]">
              Appearance, playback, lyrics &amp; YouTube sync
            </p>
          </div>
        </div>
        <span className="skin-pill px-3 py-1 text-[11px] font-mono-num border border-white/12 bg-white/[0.04] text-[var(--accent)]">
          v{appVersion || '1.2.3'}
        </span>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search settings..."
          aria-label="Search settings"
          className="w-full skin-pill bg-[var(--surface)] border border-white/12 pl-10 pr-4 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-border)]"
        />
      </div>

      <div className="md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-6 items-start">
        <nav
          aria-label="Settings categories"
          className={`${mobileDrillOpen && !normalizedQuery ? 'hidden md:block' : ''} ${
            normalizedQuery ? 'hidden md:block' : ''
          } space-y-1 mb-6 md:mb-0`}
        >
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setMobileDrillOpen(true);
                }}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'md:bg-[var(--accent-soft)] md:text-[var(--accent)] md:border md:border-[var(--accent-border)] bg-white/[0.04] text-[var(--text)] border border-white/10'
                    : 'text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-sm font-medium truncate">{tab.label}</span>
                </span>
                <ChevronRight className="w-4 h-4 md:hidden text-[var(--text-faint)] shrink-0" />
              </button>
            );
          })}
        </nav>

        <div className={`${!mobileDrillOpen && !normalizedQuery ? 'hidden md:block' : 'block'}`}>
          {renderTabBody()}
        </div>
      </div>
    </section>
  );
}
