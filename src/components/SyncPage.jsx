import { useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Copy, ListMusic, Pause, Play, RefreshCw } from 'lucide-react';
import { computeDeltaSync } from '../services/deltaSync';
import {
  fetchMyYouTubePlaylists,
  getStoredYouTubeToken,
  saveUserLibrarySnapshot,
  signInWithGoogle,
} from '../services/firebase';
import { getRuntimePlatform, syncRemotePlaylist } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { ErrorBanner } from './StatusViews';
import { TrackArtwork } from './TrackArtwork';

function extractPlaylistId(input) {
  const trimmed = input.trim();
  const match = trimmed.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  return match ? match[1] : trimmed;
}

export function SyncPage({
  user,
  tracks,
  activeTrackId,
  isPlaying,
  onPlayTrack,
  onTogglePlay,
  onTracksUpdated,
  onBack,
}) {
  const [playlistInput, setPlaylistInput] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStage, setSyncStage] = useState('');
  const [syncPercent, setSyncPercent] = useState(0);
  const [syncError, setSyncError] = useState('');
  const [syncReport, setSyncReport] = useState(null);
  const [myPlaylists, setMyPlaylists] = useState([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const platform = getRuntimePlatform();

  const runImportById = async (playlistId) => {
    if (!playlistId) {
      setSyncError('Paste a YouTube Music playlist URL or ID.');
      return;
    }

    setIsSyncing(true);
    setSyncError('');
    setSyncStage('Connecting to YouTube Music...');
    setSyncPercent(8);

    try {
      const remoteTracks = await syncRemotePlaylist(playlistId, ({ page, fetched, hasMore }) => {
        setSyncStage(`Fetching YouTube Music (Page ${page} · ${fetched} tracks found)`);
        setSyncPercent(hasMore ? Math.min(68, 12 + page * 6) : 72);
      });

      setSyncStage(`Computing delta diff (${remoteTracks.length} tracks)...`);
      setSyncPercent(78);
      const delta = computeDeltaSync(remoteTracks, tracks);
      const remoteById = new Map(remoteTracks.map((t) => [t.videoId, t]));
      const enrichedExisting = tracks.map((t) => {
        const remote = remoteById.get(t.videoId);
        if (!remote) return t;
        const needsAlbum = !t.album && remote.album;
        const needsUnflag = Boolean(t.isDeadLink);
        if (!needsAlbum && !needsUnflag) return t;
        return {
          ...t,
          ...(needsAlbum ? { album: remote.album } : {}),
          ...(needsUnflag ? { isDeadLink: false } : {}),
        };
      });
      const updatedExisting = enrichedExisting.filter((t, idx) => t !== tracks[idx]);
      const toWrite = [...delta.toAdd, ...updatedExisting];

      const nextTracks = [...enrichedExisting, ...delta.toAdd];
      const nextReport = computeDeltaSync(remoteTracks, nextTracks);
      if (user && toWrite.length > 0) {
        setSyncStage(`Saving ${nextTracks.length} tracks to Firestore (1-doc snapshot)...`);
        await saveUserLibrarySnapshot(user.uid, nextTracks);
        setSyncPercent(98);
      }

      if (toWrite.length > 0) {
        onTracksUpdated(nextTracks);
      }
      setSyncReport(nextReport);
      setSyncPercent(100);
      setSyncStage(`Sync complete — ${remoteTracks.length} tracks scanned`);
    } catch (err) {
      console.error('Sync failed:', err);
      setSyncError(err?.message || 'Playlist sync failed.');
      setSyncPercent(0);
      setSyncStage('');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRunSync = async (e) => {
    e.preventDefault();
    await runImportById(extractPlaylistId(playlistInput));
  };

  const handleLoadMyPlaylists = async () => {
    setIsLoadingPlaylists(true);
    setSyncError('');
    try {
      let token = getStoredYouTubeToken();
      if (!token) {
        await signInWithGoogle(true);
        token = getStoredYouTubeToken();
      }
      const list = await fetchMyYouTubePlaylists(token);
      setMyPlaylists(list);
    } catch (err) {
      console.error('Load playlists failed:', err);
      setSyncError(err?.message || 'Could not load your YouTube playlists.');
    } finally {
      setIsLoadingPlaylists(false);
    }
  };

  const handleResolveDuplicate = async (group, keepVideoId) => {
    const toRemove = group.filter((t) => t.videoId !== keepVideoId);
    if (toRemove.length === 0) return;

    const removeIds = new Set(toRemove.map((t) => t.videoId));
    const nextTracks = tracks.filter((t) => !removeIds.has(t.videoId));
    onTracksUpdated(nextTracks);
    setSyncReport((prev) =>
      prev ? { ...prev, duplicates: prev.duplicates.filter((g) => g !== group) } : prev
    );

    if (user) {
      try {
        await saveUserLibrarySnapshot(user.uid, nextTracks);
      } catch (err) {
        console.error('Failed to remove duplicate from Firestore:', err);
        setSyncError(err?.message || 'Could not remove duplicate from Firestore.');
      }
    }
  };

  const handleRestoreDeadLinks = async () => {
    const nextTracks = tracks.map((t) => (t.isDeadLink ? { ...t, isDeadLink: false } : t));
    onTracksUpdated(nextTracks);
    setSyncReport((prev) => (prev ? { ...prev, deadLinks: [] } : prev));
    if (user) {
      try {
        await saveUserLibrarySnapshot(user.uid, nextTracks);
      } catch (err) {
        console.error('Failed to restore dead links:', err);
        setSyncError(err?.message || 'Could not save restored tracks.');
      }
    }
  };

  return (
    <section className="max-w-3xl mx-auto w-full space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white/8 border border-white/14 text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Library
        </button>
        <h1 className="font-display text-2xl font-bold tracking-tight">Sync &amp; Clean</h1>
        <span className="font-mono-num text-[11px] uppercase text-[var(--text-dim)]">{platform}</span>
      </div>

      <form onSubmit={handleRunSync} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={playlistInput}
          onChange={(e) => setPlaylistInput(e.target.value)}
          placeholder="Paste YouTube Music playlist URL or ID (import one or multiple)..."
          className="skin-pill flex-1 h-11 px-4 bg-white/[0.05] border border-white/[0.10] text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-border)]"
        />
        <button
          type="submit"
          disabled={isSyncing}
          className="skin-pill px-6 h-11 font-semibold text-sm bg-[var(--accent)] text-[#070709] inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90 disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Syncing...' : 'Import / Delta Sync'}
        </button>
      </form>

      {(isSyncing || syncStage) && (
        <div className="skin-tile p-4 space-y-2.5" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[var(--text)]">{syncStage}</span>
            <span className="font-mono-num text-xs text-[var(--accent)]">{syncPercent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] rounded-full transition-[width] duration-200 ease-out"
              style={{ width: `${syncPercent}%` }}
            />
          </div>
        </div>
      )}

      {platform === 'web' && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-[var(--text-dim)]">
            Paste any public or unlisted YouTube Music playlist URL, or load playlists from your Google account.
          </p>
          <button
            type="button"
            disabled={isLoadingPlaylists || isSyncing}
            onClick={handleLoadMyPlaylists}
            className="skin-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-[var(--text)] cursor-pointer disabled:opacity-50"
          >
            <ListMusic className="w-3.5 h-3.5 text-[var(--accent)]" />
            {isLoadingPlaylists ? 'Loading...' : 'Load My YouTube Playlists'}
          </button>
        </div>
      )}

      {myPlaylists.length > 0 && (
        <div className="divide-y divide-white/[0.07]">
          {myPlaylists.map((pl) => (
            <div key={pl.id} className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {pl.artworkUrl && (
                  <img
                    src={pl.artworkUrl}
                    alt={pl.title}
                    width={40}
                    height={40}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-lg object-cover shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{pl.title}</p>
                  <p className="font-mono-num text-xs text-[var(--text-dim)]">{pl.itemCount} tracks</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => runImportById(pl.id)}
                className="skin-pill px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer hover:opacity-90 disabled:opacity-50 shrink-0"
              >
                Import
              </button>
            </div>
          ))}
        </div>
      )}

      {syncError && <ErrorBanner message={syncError} onRetry={() => setSyncError('')} />}

      <div className="grid grid-cols-3 gap-6 py-4 border-y border-white/[0.07] text-center">
        <div>
          <p className="font-mono-num text-2xl font-bold text-[var(--accent)]">
            +{syncReport ? syncReport.toAdd.length : 0}
          </p>
          <p className="text-xs text-[var(--text-dim)]">Delta Added</p>
        </div>
        <div>
          <p className="font-mono-num text-2xl font-bold text-[var(--text)]">
            {syncReport ? syncReport.duplicates.length : 0}
          </p>
          <p className="text-xs text-[var(--text-dim)]">Duplicates</p>
        </div>
        <div>
          <p className="font-mono-num text-2xl font-bold text-[var(--text)]">
            {syncReport ? syncReport.deadLinks.length : tracks.filter((t) => t.isDeadLink).length}
          </p>
          <div className="flex items-center justify-center gap-2">
            <p className="text-xs text-[var(--text-dim)]">Dead Links</p>
            {(syncReport ? syncReport.deadLinks.length : tracks.filter((t) => t.isDeadLink).length) > 0 && (
              <button
                type="button"
                onClick={handleRestoreDeadLinks}
                className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Restore All
              </button>
            )}
          </div>
        </div>
      </div>

      {syncReport && (
        <div className="divide-y divide-white/[0.07]">
          {syncReport.duplicates.map((group, idx) => (
            <div key={`dup-${idx}`} className="py-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <Copy className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <p className="text-sm font-medium truncate">
                  Duplicate Group ({group.length}): {group[0].title}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.map((item) => {
                  const isCurrent = item.videoId === activeTrackId;
                  return (
                    <div
                      key={item.videoId}
                      className={`skin-tile p-3 flex items-center justify-between gap-2.5 ${
                        isCurrent ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => (isCurrent ? onTogglePlay?.() : onPlayTrack?.(item))}
                        title={isCurrent && isPlaying ? 'Pause' : 'Play to compare'}
                        className="relative w-10 h-10 rounded-[var(--radius-art)] overflow-hidden shrink-0 bg-white/5 cursor-pointer group"
                      >
                        <TrackArtwork
                          videoId={item.videoId}
                          src={item.artworkUrl}
                          alt={item.title}
                          width={40}
                          height={40}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/55 grid place-items-center opacity-85 group-hover:opacity-100">
                          {isCurrent && isPlaying ? (
                            <Pause className="w-3.5 h-3.5 text-white" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-white ml-0.5" />
                          )}
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{item.title}</p>
                        <p className="font-mono-num text-[11px] text-[var(--text-dim)] truncate">
                          {item.artist} · {formatTime(item.durationSec)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResolveDuplicate(group, item.videoId)}
                        className="skin-pill px-3 py-1 text-[11px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] cursor-pointer shrink-0 hover:opacity-90"
                      >
                        <CheckCircle2 className="w-3 h-3 inline mr-1" />
                        Keep
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {syncReport.deadLinks.map((track) => (
            <div key={track.videoId} className="py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">Dead Link: {track.title}</p>
                  <p className="text-xs text-[var(--text-dim)]">Flagged &amp; excluded from Smart Rotation</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
