import { useState } from 'react';
import { ArrowLeft, Disc3, LayoutGrid, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { ENABLE_YOUTUBE_SESSION_CONTROLS } from '../config/featureFlags';
import { THEME_PRESETS } from '../config/themes';
import { getRuntimePlatform } from '../services/nativeBridge';

export function SettingsPage({
  appVersion,
  youtubeSessionConnected,
  onConnectYouTubeSession,
  onClearYouTubeSession,
  themeId,
  playerView,
  crossfadeEnabled,
  onBack,
  onChangeTheme,
  onChangePlayerView,
  onToggleCrossfade,
  onResetRotation,
  onOpenSync,
}) {
  const [query, setQuery] = useState('');
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [didReset, setDidReset] = useState(false);
  const isWeb = getRuntimePlatform() === 'web';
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
          placeholder="Search settings (skin, theme, turntable, sync, crossfade)..."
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

        {matchesQuery('crossfade audio playback') && (
          <div className="py-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Crossfade (3s)</p>
              <p className="text-xs text-[var(--text-dim)]">
                {isWeb
                  ? 'Desktop (Electron) & Android APK only — browsers cannot overlap YouTube IFrames'
                  : 'Smooth fade between tracks'}
              </p>
            </div>
            <button
              type="button"
              disabled={isWeb}
              onClick={onToggleCrossfade}
              className={`skin-pill px-4 py-1.5 text-xs font-mono-num border ${
                isWeb
                  ? 'border-white/10 bg-white/5 text-[var(--text-faint)] cursor-not-allowed'
                  : crossfadeEnabled
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer'
                    : 'border-white/12 bg-white/5 text-[var(--text-dim)] cursor-pointer'
              }`}
            >
              {isWeb ? 'NATIVE' : crossfadeEnabled ? 'ON' : 'OFF'}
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
    </section>
  );
}
