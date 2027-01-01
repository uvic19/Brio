import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Compass,
  FolderHeart,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';

const PRIMARY_NAV = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Explore', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'search', label: 'Search', icon: Search },
];

const UTILITY_NAV = [
  { id: 'sync', label: 'Sync & Clean', icon: RefreshCw },
  { id: 'wrapped', label: 'Brio Wrapped', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'info', label: 'Brio Guide', icon: BookOpen },
];

export function SidebarNav({
  activePage,
  isCollapsed,
  onToggleCollapse,
  onNavigate,
  customLibraries = [],
  ytmPlaylists = [],
  youtubeSessionConnected = false,
  onSelectCollection,
  onDropTrackToCollection,
  onSelectYtmPlaylist,
  onDropTrackToYtmPlaylist,
  onCreateYtmPlaylist,
}) {
  const [isCreatingPl, setIsCreatingPl] = useState(false);
  const [newPlTitle, setNewPlTitle] = useState('');
  const renderNavItem = (item) => {
    const { id, label } = item;
    const NavIcon = item.icon;
    const isActive = activePage === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onNavigate(id)}
        title={isCollapsed ? label : undefined}
        aria-label={label}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center gap-3 rounded-xl transition-colors cursor-pointer ${
          isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
        } ${
          isActive
            ? 'bg-white/[0.11] text-[var(--text)] border border-white/[0.12] font-semibold'
            : 'text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.05] border border-transparent'
        }`}
      >
        <NavIcon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--accent)]' : ''}`} />
        {!isCollapsed && <span className="text-sm truncate">{label}</span>}
      </button>
    );
  };

  return (
    <aside
      aria-label="Primary Navigation"
      className={`hidden md:flex flex-col shrink-0 h-full border-r border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-xl transition-[width] duration-200 select-none ${
        isCollapsed ? 'w-[68px]' : 'w-[228px]'
      }`}
    >
      <div
        className={`shrink-0 h-14 flex items-center border-b border-white/[0.06] ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        {!isCollapsed && (
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          >
            <img
              src={`${import.meta.env.BASE_URL}brio-icon-dark.png`}
              alt="Brio"
              width={26}
              height={26}
              className="w-[26px] h-[26px] object-contain shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[var(--text)] group-hover:text-[var(--accent)] transition-colors truncate">
              Brio
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="w-8 h-8 rounded-lg grid place-items-center text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
        >
          {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-5">
        <nav className="space-y-1">{PRIMARY_NAV.map(renderNavItem)}</nav>

        <div className="border-t border-white/[0.06] pt-3">
          <nav className="space-y-1">{UTILITY_NAV.map(renderNavItem)}</nav>
        </div>

        {!isCollapsed && customLibraries.length > 0 && (
          <div className="border-t border-white/[0.06] pt-3 space-y-1.5">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
              Collections
            </p>
            <div className="space-y-0.5">
              {customLibraries.map((lib) => (
                <button
                  key={lib.id}
                  type="button"
                  onClick={() => onSelectCollection?.(lib.id)}
                  onDragOver={(e) => {
                    if (e.dataTransfer?.types?.includes('application/x-brio-track')) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer?.getData('application/x-brio-track');
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      const track = JSON.parse(raw);
                      onDropTrackToCollection?.(lib.id, track);
                    } catch {
                      // Ignore malformed drag payload
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.05] transition-colors cursor-pointer text-left"
                >
                  <FolderHeart className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">{lib.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {!isCollapsed && (youtubeSessionConnected || ytmPlaylists.length > 0) && (
          <div className="border-t border-white/[0.06] pt-3 space-y-1.5">
            <div className="px-3 flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
                YouTube Music
              </p>
              {onCreateYtmPlaylist && (
                <button
                  type="button"
                  onClick={() => setIsCreatingPl((prev) => !prev)}
                  title="New YouTube Music playlist"
                  className="text-[11px] font-semibold text-[var(--accent)] hover:opacity-80 cursor-pointer"
                >
                  {isCreatingPl ? 'Cancel' : '+ New'}
                </button>
              )}
            </div>
            {isCreatingPl && (
              <div className="px-2 pb-1 flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPlTitle}
                  onChange={(e) => setNewPlTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newPlTitle.trim()) {
                      onCreateYtmPlaylist?.(newPlTitle.trim());
                      setNewPlTitle('');
                      setIsCreatingPl(false);
                    }
                  }}
                  placeholder="Playlist name..."
                  className="flex-1 min-w-0 rounded-lg bg-white/[0.06] border border-white/12 px-2 py-1 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent-border)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newPlTitle.trim()) return;
                    onCreateYtmPlaylist?.(newPlTitle.trim());
                    setNewPlTitle('');
                    setIsCreatingPl(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-[var(--accent)] text-[#070709] text-[11px] font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}
            <div className="space-y-0.5">
              {ytmPlaylists.map((pl) => (
                <button
                  key={pl.browseId || pl.playlistId}
                  type="button"
                  onClick={() => onSelectYtmPlaylist?.(pl)}
                  onDragOver={(e) => {
                    if (e.dataTransfer?.types?.includes('application/x-brio-track')) {
                      e.preventDefault();
                    }
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer?.getData('application/x-brio-track');
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      const track = JSON.parse(raw);
                      onDropTrackToYtmPlaylist?.(pl, track);
                    } catch {
                      // Ignore malformed drag payload
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.05] transition-colors cursor-pointer text-left"
                >
                  {pl.artworkUrl ? (
                    <img
                      src={pl.artworkUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded object-cover shrink-0 bg-white/10"
                    />
                  ) : (
                    <FolderHeart className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  )}
                  <span className="truncate">{pl.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
