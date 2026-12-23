import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Clock,
  Disc3,
  Download,
  Flame,
  Music2,
  Play,
  Sparkles,
  Trophy,
  UserRound,
} from 'lucide-react';
import { PlayingBars } from './PlayingBars';
import { ErrorBanner } from './StatusViews';
import { createLongPressHandlers } from '../utils/longPress';
import { TrackArtwork } from './TrackArtwork';

const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

function StatCard({ icon: Icon, label, value, sub }) {
  return (
    <div className="skin-tile p-4 space-y-1.5">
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
  activeTrackId = null,
  isPlaying = false,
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
    for (const track of tracks) {
      const plays = track.play_count || 0;
      const primaryArtist = (track.artist || 'Unknown Artist').split(',')[0].trim();
      if (primaryArtist && primaryArtist.toLowerCase() !== 'unknown artist') {
        artistCounts.set(primaryArtist, (artistCounts.get(primaryArtist) || 0) + plays);
      }
    }

    const topArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, plays]) => ({ name, plays }));

    const topArtist = topArtists[0]?.name || '—';
    const topArtistPlays = topArtists[0]?.plays || 0;

    const topTracks = [...tracks]
      .sort((a, b) => (b.play_count || 0) - (a.play_count || 0))
      .slice(0, 5);
    const topTrack = topTracks[0] || null;

    const cutoff = Date.now() - SIXTY_DAYS_MS;
    const neglected = tracks
      .filter((track) => !track.last_played_at || track.last_played_at < cutoff)
      .slice(0, 10);

    const activeTracks = tracks.filter((track) => (track.play_count || 0) > 0).length;
    const exploredPct = tracks.length > 0 ? Math.round((activeTracks / tracks.length) * 100) : 0;

    return {
      totalPlays,
      totalHours,
      topArtist,
      topArtistPlays,
      topArtists,
      topTrack,
      topTracks,
      neglected,
      exploredPct,
      activeTracks,
    };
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
    setExportNotice(`${format.toUpperCase()} export is ready.`);
  };

  const maxTrackPlays = Math.max(1, stats.topTracks[0]?.play_count || 1);
  const maxArtistPlays = Math.max(1, stats.topArtists[0]?.plays || 1);

  return (
    <section className="w-full max-w-5xl mx-auto space-y-7 pb-12">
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
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Brio Wrapped
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-dim)]">
              Your listening story, top obsessions &amp; portable library backup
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
            Back to Settings
          </button>
        </div>
      ) : (
        <>
          <div className="relative overflow-hidden rounded-3xl border border-[var(--accent-border)] bg-gradient-to-br from-[var(--accent-soft)] via-[var(--surface)] to-[#070709] p-5 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2.5 max-w-xl">
                <span className="skin-pill inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[#070709]">
                  <Trophy className="w-3 h-3" />
                  Your #1 Soundscape
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                  {stats.topArtist !== '—'
                    ? `${stats.topArtist} led your rotation`
                    : 'Your rotation is warming up'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-dim)] leading-relaxed">
                  You&apos;ve logged{' '}
                  <span className="font-mono-num text-[var(--text)] font-semibold">
                    {stats.totalPlays} plays
                  </span>{' '}
                  ({stats.totalHours}h) across{' '}
                  <span className="font-mono-num text-[var(--text)] font-semibold">
                    {stats.exploredPct}%
                  </span>{' '}
                  of your {tracks.length}-track library.
                </p>
              </div>

              {stats.topTrack && (
                <button
                  type="button"
                  onClick={() => onPlayTrack?.(stats.topTrack)}
                  onContextMenu={(e) => onTrackContextMenu?.(e, stats.topTrack)}
                  className="skin-tile p-3 flex items-center gap-3.5 hover:bg-white/[0.08] transition-colors cursor-pointer text-left shrink-0 sm:max-w-xs"
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-white/10 shrink-0">
                    <TrackArtwork
                      videoId={stats.topTrack.videoId}
                      src={stats.topTrack.artworkUrl || stats.topTrack.cover_url}
                      alt={stats.topTrack.title}
                      width={56}
                      height={56}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                      Top Track
                    </p>
                    <p className="text-sm font-semibold text-[var(--text)] truncate">
                      {stats.topTrack.title}
                    </p>
                    <p className="text-xs text-[var(--text-dim)] truncate">
                      {stats.topTrack.artist}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              icon={Flame}
              label="Total Plays"
              value={stats.totalPlays}
              sub={`${stats.activeTracks} tracks spun`}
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
              icon={Disc3}
              label="Library Explored"
              value={`${stats.exploredPct}%`}
              sub={`${tracks.length} total tracks`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <Music2 className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-dim)]">
                  Top 5 Tracks
                </h2>
              </div>
              <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">
                {stats.topTracks.map((track, idx) => {
                  const key = track.videoId || track.youtube_id || track.id;
                  const plays = track.play_count || 0;
                  const pct = Math.max(8, Math.round((plays / maxTrackPlays) * 100));
                  const isCurrent = Boolean(activeTrackId && key === activeTrackId);
                  return (
                    <div
                      key={key}
                      {...createLongPressHandlers(track, onTrackContextMenu)}
                      className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                        isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayTrack?.(track)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <span className="font-mono-num text-xs font-bold text-[var(--accent)] w-5 shrink-0">
                          {isCurrent ? <PlayingBars isPlaying={isPlaying} /> : `#${idx + 1}`}
                        </span>
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/6 shrink-0">
                          <TrackArtwork
                            videoId={track.videoId}
                            src={track.artworkUrl || track.cover_url}
                            alt={track.title}
                            width={40}
                            height={40}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className={`text-sm font-medium truncate ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)] group-hover:text-[var(--accent)]'}`}>
                            {track.title}
                          </p>
                          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </button>
                      <span className="font-mono-num text-xs text-[var(--text-dim)] shrink-0">
                        {plays} plays
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <UserRound className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-dim)]">
                  Top 5 Artists
                </h2>
              </div>
              <div className="skin-tile divide-y divide-white/[0.06] overflow-hidden">
                {stats.topArtists.length === 0 ? (
                  <div className="p-5 text-xs text-[var(--text-dim)]">
                    Play a few tracks to build your artist leaderboard.
                  </div>
                ) : (
                  stats.topArtists.map((artist, idx) => {
                    const pct = Math.max(10, Math.round((artist.plays / maxArtistPlays) * 100));
                    return (
                      <div key={artist.name} className="px-4 py-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono-num text-xs font-bold text-[var(--accent)] w-5 shrink-0">
                              #{idx + 1}
                            </span>
                            <p className="text-sm font-medium text-[var(--text)] truncate">
                              {artist.name}
                            </p>
                          </div>
                          <span className="font-mono-num text-xs text-[var(--text-dim)] shrink-0">
                            {artist.plays} plays
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-dim)]">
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
                  const key = track.videoId || track.youtube_id || track.id;
                  const isCurrent = Boolean(activeTrackId && key === activeTrackId);
                  return (
                    <div
                      key={key}
                      {...createLongPressHandlers(track, onTrackContextMenu)}
                      className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                        isCurrent ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.03]'
                      }`}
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
                          <div className="flex items-center gap-2">
                            <p className={`text-sm font-medium truncate ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text)]'}`}>
                              {track.title}
                            </p>
                            {isCurrent && <PlayingBars isPlaying={isPlaying} />}
                          </div>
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
