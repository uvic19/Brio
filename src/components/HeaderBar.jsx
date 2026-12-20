import { useEffect, useRef, useState } from 'react';
import { Check, Compass, Home, Library, ListPlus, LogIn, LogOut, Play, Plus, RefreshCw, Search, Settings, X } from 'lucide-react';
import { searchRemoteTracks } from '../services/nativeBridge';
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
  onOpenSettings,
  onOpenSync,
  onOpenHome,
  onOpenDiscover,
  onOpenLibrary,
  onOpenSearch,
  activePage,
}) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState([]);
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
      setIsSearchingRemote(false);
      return undefined;
    }

    let isCancelled = false;
    setIsSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const hits = await searchRemoteTracks(trimmed);
        if (!isCancelled) {
          setRemoteResults(hits.filter((t) => !libraryIds?.has(t.videoId)));
        }
      } catch {
        if (!isCancelled) setRemoteResults([]);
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
    <header className="shrink-0 relative z-50 w-full liquid-glass rounded-none border-x-0 border-t-0 px-4 sm:px-6 lg:px-8 py-2.5 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-2.5">
      <button
        type="button"
        onClick={onOpenHome}
        aria-label="Go to Home"
        className="order-1 flex items-center gap-3 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
      >
        <img
          src="/brio-icon-dark.png"
          alt="Brio icon"
          width={32}
          height={32}
          className="w-8 h-8 rounded-lg object-cover"
        />
        <span className="font-display text-xl font-bold tracking-[-0.02em]">Brio</span>
      </button>

      <div ref={searchWrapRef} className="order-3 basis-full sm:order-2 sm:basis-auto relative sm:flex-1 sm:max-w-md sm:mx-2">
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
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] grid place-items-center cursor-pointer hover:opacity-90"
          >
            <Search className="w-3 h-3" />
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

      <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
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

        {onOpenHome && (
          <button
            type="button"
            onClick={onOpenHome}
            aria-label="Home"
            title="Home"
            className={`hidden sm:grid w-9 h-9 rounded-full border place-items-center cursor-pointer transition-colors ${
              activePage === 'home'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-white/6 border-white/14 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            <Home className="w-4 h-4" />
          </button>
        )}

        {onOpenDiscover && (
          <button
            type="button"
            onClick={onOpenDiscover}
            aria-label="Open Explore"
            title="Explore"
            className={`hidden sm:grid w-9 h-9 rounded-full border place-items-center cursor-pointer transition-colors ${
              activePage === 'discover'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-white/6 border-white/14 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            <Compass className="w-4 h-4" />
          </button>
        )}

        {onOpenLibrary && (
          <button
            type="button"
            onClick={onOpenLibrary}
            aria-label="Open Library"
            title="Library"
            className={`hidden sm:grid w-9 h-9 rounded-full border place-items-center cursor-pointer transition-colors ${
              activePage === 'library'
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-white/6 border-white/14 text-[var(--text-dim)] hover:text-[var(--text)]'
            }`}
          >
            <Library className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSync}
          aria-label="Sync and clean"
          title="Sync & Clean"
          className="hidden sm:grid w-9 h-9 rounded-full bg-white/6 border border-white/14 text-[var(--text-dim)] hover:text-[var(--text)] place-items-center cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          className={`hidden sm:grid w-9 h-9 rounded-full border place-items-center cursor-pointer transition-colors ${
            activePage === 'settings'
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'bg-white/6 border-white/14 text-[var(--text-dim)] hover:text-[var(--text)]'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
