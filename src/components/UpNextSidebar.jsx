import { useState } from 'react';
import { GripVertical, ListMusic, PanelRightClose, Play, Trash2, X } from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';

export function UpNextSidebar({
  isOpen,
  activeTrack,
  queue = [],
  onClose,
  onRemove,
  onClear,
  onReorder,
  onPlayTrack,
  onOpenExplore,
}) {
  const [dragIdx, setDragIdx] = useState(null);
  if (!isOpen) return null;

  return (
    <aside
      aria-label="Up Next Queue Sidebar"
      className="hidden md:flex flex-col shrink-0 w-[300px] h-full border-l border-[var(--glass-border)] bg-[var(--glass-bg)] backdrop-blur-xl select-none"
    >
      <div className="shrink-0 h-14 px-4 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <div className="flex items-center gap-2 min-w-0">
          <ListMusic className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h2 className="font-display text-sm font-bold tracking-tight truncate">
            Up Next
          </h2>
          {queue.length > 0 && (
            <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] leading-none">
              {queue.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {queue.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear Up Next queue"
              title="Clear queue"
              className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.06] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse Up Next sidebar"
            title="Collapse Up Next"
            className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.06] cursor-pointer"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4">
        {activeTrack && (
          <div className="space-y-1.5">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
              Now Playing
            </p>
            <div className="skin-tile p-2.5 flex items-center gap-2.5 border border-[var(--accent-border)] bg-[var(--accent-soft)]">
              <TrackArtwork
                videoId={activeTrack.videoId}
                src={activeTrack.artworkUrl}
                alt={activeTrack.title}
                width={40}
                height={40}
                className="w-10 h-10 rounded-[var(--radius-art)] object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text)] truncate">{activeTrack.title}</p>
                <p className="text-[11px] text-[var(--text-dim)] truncate">{activeTrack.artist}</p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="px-1 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">
              Queued Next
            </p>
            <span className="text-[10px] text-[var(--text-faint)]">Smart Rotation follows</span>
          </div>

          {queue.length === 0 ? (
            <div className="skin-tile p-4 text-center space-y-2.5">
              <p className="text-xs text-[var(--text-dim)]">
                Your Up Next queue is empty. Smart Rotation will pick your next fresh track automatically.
              </p>
              {onOpenExplore && (
                <button
                  type="button"
                  onClick={onOpenExplore}
                  className="skin-pill px-3 py-1.5 text-xs font-medium bg-white/[0.06] border border-white/12 text-[var(--text)] hover:bg-white/10 cursor-pointer"
                >
                  Browse Explore
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {queue.map((track, idx) => (
                <div
                  key={`${track.videoId}-${idx}`}
                  draggable={Boolean(onReorder)}
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => {
                    if (dragIdx !== null) e.preventDefault();
                  }}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) {
                      onReorder?.(dragIdx, idx);
                    }
                    setDragIdx(null);
                  }}
                  onDragEnd={() => setDragIdx(null)}
                  className={`group flex items-center gap-2 p-2 rounded-xl hover:bg-white/[0.05] transition-colors ${
                    dragIdx === idx ? 'opacity-45' : ''
                  }`}
                >
                  {onReorder && (
                    <GripVertical className="w-3.5 h-3.5 text-[var(--text-faint)] opacity-0 group-hover:opacity-100 cursor-grab shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, idx)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span className="font-mono-num text-[11px] text-[var(--text-faint)] group-hover:hidden w-4 text-center shrink-0">
                      {idx + 1}
                    </span>
                    <Play className="w-3.5 h-3.5 text-[var(--accent)] hidden group-hover:block w-4 shrink-0" />
                    <TrackArtwork
                      videoId={track.videoId}
                      src={track.artworkUrl}
                      alt={track.title}
                      width={34}
                      height={34}
                      className="w-8 h-8 rounded-[var(--radius-art)] object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text)] truncate">{track.title}</p>
                      <p className="text-[11px] text-[var(--text-dim)] truncate">{track.artist}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(idx)}
                    aria-label={`Remove ${track.title} from Up Next`}
                    className="p-1 rounded-full text-[var(--text-faint)] hover:text-[var(--text)] hover:bg-white/10 opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
