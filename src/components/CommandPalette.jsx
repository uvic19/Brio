import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Compass,
  Disc3,
  FolderHeart,
  Home,
  Library,
  ListMusic,
  Mic2,
  Play,
  RefreshCw,
  Search,
  Settings,
  SkipForward,
  X,
} from 'lucide-react';

const PAGE_COMMANDS = [
  { id: 'page:home', group: 'Pages', label: 'Go to Home', keywords: 'home replay deck', icon: Home, page: 'home' },
  { id: 'page:discover', group: 'Pages', label: 'Go to Explore', keywords: 'explore discover charts moods', icon: Compass, page: 'discover' },
  { id: 'page:library', group: 'Pages', label: 'Go to Library', keywords: 'library tracks songs', icon: Library, page: 'library' },
  { id: 'page:search', group: 'Pages', label: 'Go to Search', keywords: 'search find youtube', icon: Search, page: 'search' },
  { id: 'page:sync', group: 'Pages', label: 'Go to Sync & Clean', keywords: 'sync youtube playlist', icon: RefreshCw, page: 'sync' },
  { id: 'page:wrapped', group: 'Pages', label: 'Open Brio Wrapped', keywords: 'wrapped stats analytics export', icon: BarChart3, page: 'wrapped' },
  { id: 'page:settings', group: 'Pages', label: 'Open Settings', keywords: 'settings preferences', icon: Settings, page: 'settings' },
  { id: 'page:info', group: 'Pages', label: 'Open Brio Guide', keywords: 'guide help changelog', icon: BookOpen, page: 'info' },
];

export function CommandPalette({
  isOpen,
  onClose,
  tracks = [],
  customLibraries = [],
  hasActiveTrack = false,
  isPlaying = false,
  playerView = 'turntable',
  onNavigate,
  onOpenSettingsTab,
  onSelectCollection,
  onPlayTrack,
  onTogglePlay,
  onNext,
  onToggleUpNext,
  onTogglePlayerView,
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [isOpen]);

  const allCommands = useMemo(() => {
    const items = [];

    if (hasActiveTrack) {
      items.push(
        {
          id: 'act:play-pause',
          group: 'Playback',
          label: isPlaying ? 'Pause playback' : 'Resume playback',
          keywords: 'play pause toggle',
          icon: Play,
          run: onTogglePlay,
        },
        {
          id: 'act:next',
          group: 'Playback',
          label: 'Skip to next track',
          keywords: 'next skip',
          icon: SkipForward,
          run: onNext,
        },
        {
          id: 'act:player',
          group: 'Playback',
          label: 'Open Now Playing',
          keywords: 'now playing turntable classic',
          icon: Disc3,
          run: () => onNavigate('player'),
        },
        {
          id: 'act:lyrics',
          group: 'Playback',
          label: 'Open Live Lyrics',
          keywords: 'lyrics sing',
          icon: Mic2,
          run: () => onNavigate('lyrics'),
        },
      );
    }

    items.push(
      {
        id: 'act:upnext',
        group: 'Workspace',
        label: 'Toggle Up Next sidebar',
        keywords: 'queue up next sidebar',
        icon: ListMusic,
        run: onToggleUpNext,
      },
      {
        id: 'act:view-mode',
        group: 'Workspace',
        label: `Switch to ${playerView === 'turntable' ? 'Classic' : 'Turntable'} View`,
        keywords: 'turntable classic view',
        icon: Disc3,
        run: onTogglePlayerView,
      },
    );

    for (const cmd of PAGE_COMMANDS) {
      items.push({ ...cmd, run: () => onNavigate(cmd.page) });
    }

    const settingsTabs = [
      ['youtube', 'Settings: YouTube & Sync'],
      ['audio', 'Settings: Audio & Crossfade'],
      ['lyrics', 'Settings: Live Lyrics'],
      ['filters', 'Settings: Filters & Hidden'],
      ['themes', 'Settings: Themes & Stage'],
      ['general', 'Settings: General & Desktop'],
      ['shortcuts', 'Settings: Shortcuts'],
      ['updates', 'Settings: Updates & Guide'],
    ];
    for (const [tabId, label] of settingsTabs) {
      items.push({
        id: `set:${tabId}`,
        group: 'Settings',
        label,
        keywords: `settings ${tabId} ${label}`,
        icon: Settings,
        run: () => onOpenSettingsTab?.(tabId),
      });
    }

    for (const lib of customLibraries) {
      items.push({
        id: `col:${lib.id}`,
        group: 'Collections',
        label: `Open collection: ${lib.label}`,
        keywords: `collection library ${lib.label}`,
        icon: FolderHeart,
        run: () => onSelectCollection?.(lib.id),
      });
    }

    return items;
  }, [
    customLibraries,
    hasActiveTrack,
    isPlaying,
    onNavigate,
    onNext,
    onOpenSettingsTab,
    onSelectCollection,
    onTogglePlay,
    onTogglePlayerView,
    onToggleUpNext,
    playerView,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCommands.slice(0, 12);

    const base = allCommands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );

    const trackMatches = tracks
      .filter(
        (t) =>
          t.title?.toLowerCase().includes(q) ||
          t.artist?.toLowerCase().includes(q),
      )
      .slice(0, 6)
      .map((t) => ({
        id: `track:${t.videoId}`,
        group: 'Library Tracks',
        label: t.title,
        subtitle: t.artist,
        icon: Play,
        run: () => onPlayTrack?.(t),
      }));

    return [...base, ...trackMatches].slice(0, 14);
  }, [allCommands, onPlayTrack, query, tracks]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const runItem = (item) => {
    if (!item) return;
    item.run?.();
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runItem(filtered[selectedIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-2xl border border-[var(--glass-border)] bg-[rgba(12,12,16,0.96)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, setting, collection, or song..."
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded-lg text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[54vh] overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-[var(--text-dim)]">
              No matching commands or tracks.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => runItem(item)}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] text-[var(--text)] border border-[var(--accent-border)]'
                      : 'text-[var(--text-dim)] hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[var(--accent)]' : ''}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text)] truncate">{item.label}</p>
                      {item.subtitle && (
                        <p className="text-xs text-[var(--text-dim)] truncate">{item.subtitle}</p>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-faint)] shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-[var(--text-faint)]">
          <span>↑↓ Navigate · Enter Run</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
