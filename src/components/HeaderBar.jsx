import { useEffect, useRef, useState } from 'react';
import { Check, Command, ListMusic, ListPlus, LogIn, LogOut, Play, Plus, Search, X } from 'lucide-react';
import { searchRemoteArtists, searchRemotePlaylists, searchRemoteTracks } from '../services/nativeBridge';
import { formatTime } from '../utils/formatTime';
import { TrackArtwork } from './TrackArtwork';

export function HeaderBar({
  user,
  isCheckingAuth,
  hasCachedSession,
  searchQuery,
  searchResults,
  libraryIds,
  onSearchChange,
  onSelectTrack,
  onOpenPlayer,
  onQueueNext,
  onAddTrack,
  onSignIn,
  onSignOut,
  onOpenHome,
  onOpenSearch,
  onOpenArtist,
  onOpenPlaylist,
  onOpenCommandPalette,
  isUpNextOpen = false,
  upNextCount = 0,
  onToggleUpNext,
}) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState([]);
  const [remoteArtists, setRemoteArtists] = useState([]);
  const [remotePlaylists, setRemotePlaylists] = useState([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const searchWrapRef = useRef(null);

  const showAvatarImg = Boolean(user?.photoURL && failedAvatarUrl !== user.photoURL);
  const userInitial = (user?.displayName || user?.email || 'B').charAt(0).toUpperCase();
  const hasQuery = searchQuery.trim().length > 0;

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setIsSearchOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsSearchOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setRemoteArtists([]);
      setRemotePlaylists([]);
      setIsSearchingRemote(false);
      return undefined;
    }

    let isCancelled = false;
    setIsSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const [hits, artists, playlists] = await Promise.all([
          searchRemoteTracks(trimmed),
          searchRemoteArtists(trimmed, 4).catch(() => []),
          searchRemotePlaylists(trimmed, 4).catch(() => []),
        ]);
        if (!isCancelled) {
          setRemoteResults(hits.filter((t) => !libraryIds?.has(t.videoId)));
          setRemoteArtists(artists || []);
          setRemotePlaylists(playlists || []);
        }
      } catch {
        if (!isCancelled) {
          setRemoteResults([]);
          setRemoteArtists([]);
          setRemotePlaylists([]);
        }
      } finally {
        if (!isCancelled) setIsSearchingRemote(false);
      }
    }, 320);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, libraryIds]);

  const renderResultRow = (track, isRemote) => {
    const isAdded = libraryIds?.has(track.videoId);
    return (
      <div
        key={`${isRemote ? 'yt' : 'lib'}-${track.videoId}`}
        className="px-3 py-2 flex items-center gap-3 hover:bg-white/[0.06] transition-colors"
      >
        <button
          type="button"
          onClick={() => onSelectTrack(track)}
          title="Play (keep results open)"
          className="relative w-10 h-10 rounded-[var(--radius-art)] overflow-hidden shrink-0 bg-white/5 cursor-pointer group"
        >
          <TrackArtwork
            videoId={track.videoId}
            src={track.artworkUrl}
            alt={track.title}
            width={40}
            height={40}
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 bg-black/55 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Play className="w-3.5 h-3.5 text-white ml-0.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTrack(track);
            setIsSearchOpen(false);
            onOpenPlayer?.();
          }}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <p className="text-xs font-medium truncate hover:text-[var(--accent)] transition-colors">{track.title}</p>
          <p className="text-[11px] text-[var(--text-dim)] truncate">{track.artist}</p>
        </button>

        {track.durationSec > 0 && (
          <span className="font-mono-num text-[11px] text-[var(--text-faint)] hidden sm:inline">
            {formatTime(track.durationSec)}
          </span>
        )}

        {isRemote ? (
          <button
            type="button"
            disabled={isAdded}
            onClick={() => onAddTrack(track)}
            title={isAdded ? 'In Library' : 'Add to Library'}
            className="p-1.5 rounded-full text-[var(--accent)] hover:bg-white/10 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isAdded ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onQueueNext(track)}
            title="Play Next"
            className="p-1.5 rounded-full text-[var(--text-dim)] hover:text-[var(--accent)] hover:bg-white/10 cursor-pointer shrink-0"
          >
            <ListPlus className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  return (
    <header className="shrink-0 relative z-50 w-full liquid-glass rounded-none border-x-0 border-t-0 px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onOpenHome}
        aria-label="Go to Home"
        className="md:hidden flex items-center gap-2 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
      >
        <img
          src={`${import.meta.env.BASE_URL}brio-icon-dark.png`}
          alt="Brio icon"
          width={28}
          height={28}
          className="w-7 h-7 rounded-lg object-cover"
        />
        <span className="type-heading">Brio</span>
      </button>

      <div ref={searchWrapRef} className="hidden sm:flex relative flex-1 max-w-lg items-center gap-2">
        <div className="relative flex-1">
        <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onFocus={() => setIsSearchOpen(true)}
          onChange={(e) => {
            onSearchChange(e.target.value);
            setIsSearchOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onOpenSearch) {
              setIsSearchOpen(false);
              onOpenSearch();
            }
          }}
          placeholder="Search library or YouTube Music..."
          className="skin-pill w-full h-9 pl-10 pr-16 bg-white/[0.06] border border-white/[0.10] text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-border)]"
        />
        {hasQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-9 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {onOpenSearch && (
          <button
            type="button"
            onClick={() => {
              setIsSearchOpen(false);
              onOpenSearch();
            }}
            aria-label="View all search results"
            title="View all search results"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[var(--accent)] text-[#070709] grid place-items-center cursor-pointer hover:opacity-90"
          >
            <Search className="w-3 h-3" />
          </button>
        )}
        </div>

        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Command Palette (Ctrl+K)"
            aria-label="Open Command Palette"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full border border-white/12 bg-white/[0.04] text-[11px] font-mono-num text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.08] cursor-pointer shrink-0"
          >
            <Command className="w-3 h-3" />
            <span>K</span>
          </button>
        )}

        {isSearchOpen && hasQuery && (
          <div className="menu-popover absolute left-0 right-0 top-11 rounded-2xl max-h-[65dvh] overflow-y-auto z-[100]">
            {searchResults.length > 0 && (
              <div>
                <p className="px-3.5 pt-2.5 pb-1 font-mono-num text-[10px] uppercase tracking-[0.1em] text-[var(--text-faint)]">
                  In Your Library
                </p>
                <div className="divide-y divide-white/[0.05]">
                  {searchResults.map((track) => renderResultRow(track, false))}
                </div>
              </div>
            )}

            {onOpenArtist && remoteArtists.length > 0 && (
              <div>
                <p className="px-3.5 pt-2.5 pb-1 font-mono-num text-[10px] uppercase tracking-[0.1em] text-[var(--text-faint)]">
                  Artists
                </p>
                <div className="divide-y divide-white/[0.05]">
                  {remoteArtists.map((artist) => (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() => {
                        setIsSearchOpen(false);
                        onOpenArtist(artist.browseId);
                      }}
                      className="w-full px-3 py-2 flex items-center gap-3 hover:bg-white/[0.06] transition-colors text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-white/8 shrink-0">
                        <TrackArtwork
                          videoId={`ytm-${artist.id}`}
                          src={artist.artworkUrl}
                          alt={artist.name}
                          width={40}
                          height={40}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{artist.name}</p>
                        <p className="text-xs text-[var(--text-dim)] truncate">{artist.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {remotePlaylists.length > 0 && onOpenPlaylist && (
              <div>
                <p className="px-3.5 pt-2.5 pb-1 font-mono-num text-[10px] uppercase tracking-[0.1em] text-[var(--text-faint)]">
                  Playlists
                </p>
                <div className="divide-y divide-white/[0.05]">
                  {remotePlaylists.map((pl) => (
                    <button
                      key={pl.playlistId}
                      type="button"
                      onClick={() => {
                        setIsSearchOpen(false);
                        onOpenPlaylist(pl);
                      }}
                      className="w-full px-3 py-2 flex items-center gap-3 hover:bg-white/[0.06] transition-colors text-left cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-[var(--radius-art)] overflow-hidden bg-white/8 shrink-0">
                        <TrackArtwork
                          videoId={`ytm-${pl.playlistId}`}
                          src={pl.artworkUrl}
                          alt={pl.title}
                          width={36}
                          height={36}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{pl.title}</p>
                        <p className="text-xs text-[var(--text-dim)] truncate">{pl.author || 'YouTube Music'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="px-3.5 pt-2.5 pb-1 font-mono-num text-[10px] uppercase tracking-[0.1em] text-[var(--text-faint)]">
                {isSearchingRemote ? 'Searching YouTube Music...' : 'From YouTube Music'}
              </p>
              {remoteResults.length > 0 ? (
                <div className="divide-y divide-white/[0.05]">
                  {remoteResults.map((track) => renderResultRow(track, true))}
                </div>
              ) : (
                !isSearchingRemote &&
                searchResults.length === 0 && (
                  <p className="p-4 text-xs text-[var(--text-dim)] text-center">
                    No tracks matching &ldquo;{searchQuery}&rdquo;
                  </p>
                )
              )}
            </div>

            {onOpenSearch && (
              <div className="p-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    onOpenSearch();
                  }}
                  className="w-full py-2 rounded-xl text-xs font-semibold text-[var(--accent)] hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  View all results for &ldquo;{searchQuery.trim()}&rdquo;
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search library or YouTube Music"
            title="Search"
            className="sm:hidden w-9 h-9 rounded-full bg-white/[0.06] border border-white/12 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        )}
        {isCheckingAuth && hasCachedSession && !user ? (
          <div className="w-24 h-8 rounded-full bg-white/10 animate-pulse" aria-label="Loading account" />
        ) : user ? (
          <button
            type="button"
            onClick={onSignOut}
            title={`Signed in as ${user.email || user.displayName} — Click to sign out`}
            className="skin-pill inline-flex items-center gap-2 px-3 py-1.5 bg-white/6 border border-white/14 text-xs text-[var(--text)] hover:bg-white/12 cursor-pointer"
          >
            {showAvatarImg ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                width={20}
                height={20}
                referrerPolicy="no-referrer"
                onError={() => setFailedAvatarUrl(user.photoURL)}
                className="w-5 h-5 rounded-full object-cover shrink-0"
              />
            ) : (
              <span className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-bold grid place-items-center shrink-0">
                {userInitial}
              </span>
            )}
            <span className="hidden md:inline max-w-[110px] truncate">{user.displayName || 'Account'}</span>
            <LogOut className="w-3.5 h-3.5 text-[var(--text-dim)]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="skin-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-medium text-[var(--accent)] hover:opacity-90 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In</span>
          </button>
        )}

        {onToggleUpNext && (
          <button
            type="button"
            onClick={onToggleUpNext}
            aria-label={isUpNextOpen ? 'Hide Up Next sidebar' : 'Show Up Next sidebar'}
            title={isUpNextOpen ? 'Hide Up Next' : 'Show Up Next'}
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer transition-colors ${
              isUpNextOpen
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-white/6 border-white/14 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Up Next</span>
            {upNextCount > 0 && (
              <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--accent)] text-[#070709] font-bold leading-none">
                {upNextCount}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
