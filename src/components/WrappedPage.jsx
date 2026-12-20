import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Clock,
  Download,
  Flame,
  Music2,
  Play,
  Sparkles,
} from 'lucide-react';
import { ErrorBanner } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

function StatCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="skin-tile p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-faint)]">
          {label}
        </span>
        {Icon && <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />}
      </div>
      <p className="font-display font-mono-num text-xl sm:text-2xl font-bold text-[var(--text)] truncate">
        {value}
      </p>
      {sub && <p className="text-xs text-[var(--text-dim)] truncate">{sub}</p>}
    </div>
  );
}

export function WrappedPage({
  tracks = [],
  onBack,
  onPlayTrack,
  onExportJson,
  onExportCsv,
  onTrackContextMenu,
  isLoading = false,
  error = null,
  onRetry,
}) {
  const [exportNotice, setExportNotice] = useState('');

  const stats = useMemo(() => {
    const totalPlays = tracks.reduce((sum, track) => sum + (track.play_count || 0), 0);
    const totalSeconds = tracks.reduce(
      (sum, track) => sum + (track.play_count || 0) * (track.durationSec || track.duration || 210),
      0,
    );
    const totalHours = (totalSeconds / 3600).toFixed(1);

    const artistCounts = new Map();
    let topTrack = null;
    for (const track of tracks) {
      const plays = track.play_count || 0;
      if (!topTrack || plays > (topTrack.play_count || 0)) {
        topTrack = track;
      }
      const primaryArtist = (track.artist || 'Unknown Artist').split(',')[0].trim();
      artistCounts.set(primaryArtist, (artistCounts.get(primaryArtist) || 0) + plays);
    }

    let topArtist = '—';
    let topArtistPlays = -1;
    for (const [artist, plays] of artistCounts.entries()) {
      if (plays > topArtistPlays) {
        topArtist = artist;
        topArtistPlays = plays;
      }
    }

    const cutoff = Date.now() - SIXTY_DAYS_MS;
    const neglected = tracks
      .filter((track) => !track.last_played_at || track.last_played_at < cutoff)
      .slice(0, 10);

    return { totalPlays, totalHours, topArtist, topArtistPlays, topTrack, neglected };
  }, [tracks]);

  const handleExport = (format) => {
    if (format === 'json' && onExportJson) {
      onExportJson();
      return;
    }
    if (format === 'csv' && onExportCsv) {
      onExportCsv();
      return;
    }
    setExportNotice(`${format.toUpperCase()} export wiring activates in Step 3.`);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to settings"
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
              Brio Wrapped
            </h1>
            <p className="text-xs text-[var(--text-dim)]">
              Listening insights, neglected gems &amp; portable library backup
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('json')}
            disabled={tracks.length === 0}
            className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-white/12 bg-white/5 text-[var(--text)] hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            disabled={tracks.length === 0}
            className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-white/12 bg-white/5 text-[var(--text)] hover:bg-white/10 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
            Export CSV
          </button>
        </div>
      </div>

      {exportNotice && (
        <p role="status" className="text-xs text-[var(--accent)] px-1">
          {exportNotice}
        </p>
      )}

      {error && <ErrorBanner message={error} onRetry={onRetry} />}

      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="skin-tile p-4 h-24 animate-pulse" />
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="skin-tile p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] grid place-items-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold">No listening stats yet</h2>
            <p className="text-xs text-[var(--text-dim)] max-w-md mx-auto">
              Import a playlist and spin a few tracks to unlock your Brio Wrapped report.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="skin-pill px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[#070709] cursor-pointer hover:opacity-90"
          >
            Back to Library
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              icon={Flame}
              label="Total Plays"
              value={stats.totalPlays}
              sub={`${tracks.length} library tracks`}
            />
            <StatCard
              icon={Clock}
              label="Est. Hours"
              value={`${stats.totalHours}h`}
              sub="Across all sessions"
            />
            <StatCard
              icon={Sparkles}
              label="Top Artist"
              value={stats.topArtist}
              sub={stats.topArtistPlays > 0 ? `${stats.topArtistPlays} plays` : 'Start spinning'}
            />
            <StatCard
              icon={Music2}
              label="Top Track"
              value={stats.topTrack?.title || '—'}
              sub={stats.topTrack?.artist || 'No plays recorded'}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
                60+ Days Neglected Gems
              </h2>
              <span className="text-xs font-mono-num text-[var(--text-dim)]">
                {stats.neglected.length} shown
              </span>
            </div>

            {stats.neglected.length === 0 ? (
              <div className="skin-tile p-5 text-xs text-[var(--text-dim)]">
                Every track in your library has been played recently. Nice rotation!
              </div>
            ) : (
              <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">
                {stats.neglected.map((track) => {
                  const key = track.youtube_id || track.id;
                  return (
                    <div
                      key={key}
                      onContextMenu={(e) => onTrackContextMenu?.(e, track)}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl overflow-hidden bg-white/6 shrink-0">
                          <TrackArtwork
                            videoId={track.videoId}
                            src={track.artworkUrl || track.cover_url}
                            alt={track.title}
                            width={40}
                            height={40}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)] truncate">
                            {track.title}
                          </p>
                          <p className="text-xs text-[var(--text-dim)] truncate">{track.artist}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayTrack?.(track)}
                        className="skin-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer hover:opacity-90 shrink-0"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Play
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
