import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, Compass, Filter, Globe, Play, Search } from 'lucide-react';
import { fetchYtmExplore, fetchYtmMood, searchRemotePlaylists, searchRemoteTracks } from '../services/nativeBridge';
import { PlaylistDetailView } from './PlaylistDetailView';
import { HorizontalCardShelf, MediaCard, SongGridShelf } from './ShelfPrimitives';
import { ErrorBanner, LibrarySkeleton } from './StatusViews';

const FALLBACK_COUNTRIES = [
  { code: 'ZZ', label: 'Global' },
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'JP', label: 'Japan' },
  { code: 'KR', label: 'South Korea' },
  { code: 'DE', label: 'Germany' },
  { code: 'BR', label: 'Brazil' },
];

const regionFormatter =
  typeof Intl !== 'undefined' && Intl.DisplayNames
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function formatCountryName(code) {
  if (code === 'ZZ') return 'Global';
  try {
    return regionFormatter?.of(code) || code;
  } catch {
    return code;
  }
}

export function DiscoverPage({
  tracks = [],
  activeTrackId = null,
  isPlaying = false,
  onBack,
  onPlayTrack,
  onPlayQueue,
  onQueueNext,
  onAddTrack,
  onImportTracks,
  onOpenItem,
  onOpenArtist,
  onTrackContextMenu,
}) {
  const [explore, setExplore] = useState(null);
  const [isLoadingExplore, setIsLoadingExplore] = useState(true);
  const [isLoadingCharts, setIsLoadingCharts] = useState(false);
  const [exploreError, setExploreError] = useState('');
  const [country, setCountry] = useState(() => localStorage.getItem('brio_charts_country') || 'IN');
  const [showAllNewReleases, setShowAllNewReleases] = useState(false);
  const [selectedMood, setSelectedMood] = useState(null);
  const [moodData, setMoodData] = useState(null);
  const [isLoadingMood, setIsLoadingMood] = useState(false);
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);

  const [notInLibraryOnly, setNotInLibraryOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [searchTracks, setSearchTracks] = useState([]);
  const [searchPlaylists, setSearchPlaylists] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const libraryIds = useMemo(
    () => new Set(tracks.map((t) => t.videoId || t.youtube_id || t.id)),
    [tracks],
  );

  const countryOptions = useMemo(() => {
    const live = explore?.countries || [];
    if (live.length > 0) {
      return live.map((c) => ({ code: c.code, label: formatCountryName(c.code) }));
    }
    return FALLBACK_COUNTRIES;
  }, [explore?.countries]);

  const loadExplore = (gl = country, chartsOnly = false) => {
    if (chartsOnly) setIsLoadingCharts(true);
    else setIsLoadingExplore(true);
    setExploreError('');

    fetchYtmExplore({ gl })
      .then((data) => {
        setExplore((prev) =>
          chartsOnly && prev
            ? {
                ...prev,
                topSongs: data.topSongs,
                charts: data.charts,
                topArtists: data.topArtists,
              }
            : data,
        );
      })
      .catch((err) => setExploreError(err?.message || 'Could not load Explore feed.'))
      .finally(() => {
        setIsLoadingExplore(false);
        setIsLoadingCharts(false);
      });
  };

  useEffect(() => {
    loadExplore(country, Boolean(explore));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchTracks([]);
      setSearchPlaylists([]);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const [tHits, pHits] = await Promise.all([
          searchRemoteTracks(trimmed, 24),
          searchRemotePlaylists(trimmed, 12),
        ]);
        if (!cancelled) {
          setSearchTracks(tHits);
          setSearchPlaylists(pHits);
        }
      } catch {
        if (!cancelled) {
          setSearchTracks([]);
          setSearchPlaylists([]);
        }
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleOpenMood = (mood) => {
    setSelectedMood(mood);
    setMoodData(null);
    setIsLoadingMood(true);
    fetchYtmMood({ params: mood.params, gl: country })
      .then((data) => setMoodData(data))
      .catch(() => setMoodData({ title: mood.title, shelves: [] }))
      .finally(() => setIsLoadingMood(false));
  };

  const handleItemOpen = (item) => {
    if (!item) return;
    if (item.kind === 'playlist' && item.playlistId) {
      setSelectedPlaylist(item);
      return;
    }
    if (onOpenItem) {
      onOpenItem(item);
      return;
    }
    if (item.videoId) onPlayTrack?.(item);
  };

  if (selectedPlaylist) {
    return (
      <PlaylistDetailView
        playlist={selectedPlaylist}
        libraryIds={libraryIds}
        activeTrackId={activeTrackId}
        isPlaying={isPlaying}
        onBack={() => setSelectedPlaylist(null)}
        onPlayTrack={onPlayTrack}
        onPlayAll={(list) => onPlayQueue?.(list, 0)}
        onQueueNext={onQueueNext}
        onAddTrack={onAddTrack}
        onImportAll={onImportTracks}
        onOpenArtist={onOpenArtist}
      />
    );
  }

  if (selectedMood) {
    return (
      <div className="w-full space-y-6 pb-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedMood(null)}
            aria-label="Back to Explore"
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <span
              className="w-2 h-6 rounded-full"
              style={{ backgroundColor: selectedMood.color || 'var(--accent)' }}
            />
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {moodData?.title || selectedMood.title}
            </h1>
          </div>
        </div>

        {isLoadingMood ? (
          <LibrarySkeleton />
        ) : (
          <div className="space-y-8">
            {(moodData?.shelves || []).map((shelf) => (
              <HorizontalCardShelf
                key={shelf.id}
                title={shelf.title}
                strapline={shelf.strapline}
                items={shelf.items}
                activeTrackId={activeTrackId}
                isPlaying={isPlaying}
                onOpenItem={handleItemOpen}
                onOpenArtist={onOpenArtist}
                onContextMenu={onTrackContextMenu}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (showAllNewReleases && explore?.newReleases?.length) {
    return (
      <div className="w-full space-y-6 pb-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAllNewReleases(false)}
            aria-label="Back to Explore"
            className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight">New Releases</h1>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
          {explore.newReleases.map((item, idx) => (
            <MediaCard
              key={item.browseId || item.videoId || idx}
              item={item}
              isCurrent={Boolean(activeTrackId && item.videoId === activeTrackId)}
              isPlaying={isPlaying}
              onOpenItem={handleItemOpen}
              onOpenArtist={onOpenArtist}
              onContextMenu={onTrackContextMenu}
            />
          ))}
        </div>
      </div>
    );
  }

  const filterTracks = (list) =>
    notInLibraryOnly ? list.filter((t) => !libraryIds.has(t.videoId)) : list;

  const topSongs = filterTracks(explore?.topSongs || []);
  const filteredSearchTracks = filterTracks(searchTracks);

  return (
    <div className="w-full space-y-6 sm:space-y-8 pb-8 page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-white/6 border border-white/14 grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="type-display flex items-center gap-2">
              <Compass className="w-5 h-5 text-[var(--accent)]" />
              Explore
            </h1>
            <p className="hidden sm:block type-meta">
              New releases, country charts, vibes &amp; genres
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setNotInLibraryOnly((prev) => !prev)}
          className={`skin-pill inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border cursor-pointer transition-colors ${
            notInLibraryOnly
              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
              : 'bg-white/[0.05] border-white/12 text-[var(--text-dim)] hover:text-[var(--text)]'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          Not in Library
        </button>
      </div>

      <div className="relative max-w-xl">
        <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search songs, albums, or playlists on YouTube Music..."
          className="skin-pill w-full bg-[var(--surface)] border border-white/12 pl-10 pr-4 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-border)]"
        />
      </div>

      {query.trim().length >= 2 ? (
        isSearching ? (
          <LibrarySkeleton />
        ) : (
          <div className="space-y-8">
            <SongGridShelf
              title="Matching Tracks"
              tracks={filteredSearchTracks}
              rows={4}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              libraryIds={libraryIds}
              onPlayTrack={onPlayTrack}
              onAddTrack={onAddTrack}
              onOpenArtist={onOpenArtist}
              onContextMenu={onTrackContextMenu}
            />
            {searchPlaylists.length > 0 && (
              <HorizontalCardShelf
                title="Matching Playlists"
                items={searchPlaylists.map((p) => ({ ...p, kind: 'playlist' }))}
                onOpenItem={handleItemOpen}
              />
            )}
          </div>
        )
      ) : exploreError && !explore ? (
        <ErrorBanner message={exploreError} onRetry={() => loadExplore(country, false)} />
      ) : isLoadingExplore && !explore ? (
        <LibrarySkeleton />
      ) : (
        <>
          {explore?.newReleases?.length > 0 && (
            <HorizontalCardShelf
              title="New Releases"
              items={explore.newReleases.slice(0, 12)}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              onOpenItem={handleItemOpen}
              onOpenArtist={onOpenArtist}
              onContextMenu={onTrackContextMenu}
              actions={
                explore.newReleases.length > 12
                  ? [{ label: 'View All', onClick: () => setShowAllNewReleases(true) }]
                  : []
              }
            />
          )}

          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-[var(--accent)]" />
                <label htmlFor="brio-charts-country" className="text-xs font-medium text-[var(--text-dim)]">
                  Charts Region
                </label>
                <div className="relative inline-flex items-center">
                  <select
                    id="brio-charts-country"
                    value={country}
                    onChange={(e) => {
                      const next = e.target.value;
                      localStorage.setItem('brio_charts_country', next);
                      setCountry(next);
                    }}
                    className="appearance-none skin-pill bg-[var(--surface)] border border-white/14 pl-3 pr-8 py-1.5 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-border)] cursor-pointer"
                  >
                    {countryOptions.map((c) => (
                      <option key={c.code} value={c.code} className="bg-[#0e0e12] text-white">
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-dim)] pointer-events-none absolute right-2.5" />
                </div>
              </div>
            </div>

            {isLoadingCharts ? (
              <LibrarySkeleton />
            ) : (
              <>
                {topSongs.length > 0 && (
                  <SongGridShelf
                    title="Top Songs"
                    tracks={topSongs}
                    rows={4}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    libraryIds={libraryIds}
                    onPlayTrack={onPlayTrack}
                    onAddTrack={onAddTrack}
                    onOpenArtist={onOpenArtist}
                    onContextMenu={onTrackContextMenu}
                    actions={[
                      {
                        label: 'Play All',
                        icon: <Play className="w-3 h-3 fill-current" />,
                        onClick: () => onPlayQueue?.(topSongs, 0),
                      },
                    ]}
                  />
                )}

                {explore?.charts?.length > 0 && (
                  <HorizontalCardShelf
                    title="Charts"
                    items={explore.charts}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onOpenItem={handleItemOpen}
                    onOpenArtist={onOpenArtist}
                    onContextMenu={onTrackContextMenu}
                  />
                )}

                {explore?.topArtists?.length > 0 && (
                  <HorizontalCardShelf
                    title="Top Artists"
                    items={explore.topArtists}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    onOpenItem={handleItemOpen}
                    onOpenArtist={onOpenArtist}
                    onContextMenu={onTrackContextMenu}
                  />
                )}
              </>
            )}
          </div>

          {(explore?.moodGroups || []).map((group) => {
            const label = /mood/i.test(group.title)
              ? 'Vibes & Moments'
              : /genre/i.test(group.title)
              ? 'Sounds & Genres'
              : group.title;
            return (
              <section key={group.title} className="space-y-3.5">
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
                  {label}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                  {group.moods.map((mood) => (
                    <button
                      key={`${group.title}-${mood.title}`}
                      type="button"
                      onClick={() => handleOpenMood(mood)}
                      className="h-12 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] overflow-hidden flex items-center text-left transition-colors cursor-pointer group"
                    >
                      <span
                        className="w-1.5 h-full shrink-0"
                        style={{ backgroundColor: mood.color || 'var(--accent)' }}
                      />
                      <span className="px-3.5 text-sm font-semibold text-[var(--text)] truncate group-hover:text-[var(--accent)] transition-colors">
                        {mood.title}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
