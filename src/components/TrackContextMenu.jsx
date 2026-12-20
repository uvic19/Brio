import { useEffect, useState } from 'react';
import { Check, ChevronRight, Copy, FolderHeart, ListPlus, Play, Plus, Trash2 } from 'lucide-react';

export function TrackContextMenu({
  menu,
  isInLibrary,
  customLibraries = [],
  onClose,
  onPlayTrack,
  onQueueNext,
  onAddTrack,
  onRemoveTrack,
  onToggleCollection,
}) {
  const [isSubmenuOpen, setIsSubmenuOpen] = useState(false);

  useEffect(() => {
    setIsSubmenuOpen(false);
  }, [menu]);

  useEffect(() => {
    if (!menu) return undefined;
    const handleClose = () => onClose?.();
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu?.track) return null;

  const { track, x, y } = menu;
  const videoId = track.videoId || track.youtube_id || track.id;
  const menuWidth = 236;
  const menuHeight = 250;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.max(8, Math.min(x, vw - menuWidth - 12));
  const top = Math.max(8, Math.min(y, vh - menuHeight - 12));
  const openSubmenuLeft = left + menuWidth + 190 > vw;

  const handleCopyLink = () => {
    if (!videoId || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(`https://music.youtube.com/watch?v=${videoId}`).catch(() => {});
    onClose?.();
  };

  return (
    <div
      role="menu"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left, top, width: menuWidth }}
      className="fixed z-[120] rounded-2xl border border-white/15 bg-[#111218]/98 shadow-2xl backdrop-blur-2xl py-1.5"
    >
      <div className="px-3.5 py-2 border-b border-white/[0.08]">
        <p className="text-xs font-semibold text-[var(--text)] truncate">{track.title}</p>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <p className="text-[11px] text-[var(--text-dim)] truncate">{track.artist}</p>
          <span
            className={`text-[10px] font-medium shrink-0 ${
              isInLibrary ? 'text-[var(--accent)]' : 'text-[var(--text-faint)]'
            }`}
          >
            {isInLibrary ? 'In Library' : 'Not in Library'}
          </span>
        </div>
      </div>

      <div className="py-1">
        <button
          type="button"
          onClick={() => {
            onPlayTrack?.(track);
            onClose?.();
          }}
          className="w-full px-3.5 py-2 text-xs text-[var(--text)] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer text-left"
        >
          <Play className="w-3.5 h-3.5 text-[var(--accent)]" />
          Play Now
        </button>

        <button
          type="button"
          onClick={() => {
            onQueueNext?.(track);
            onClose?.();
          }}
          className="w-full px-3.5 py-2 text-xs text-[var(--text)] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer text-left"
        >
          <ListPlus className="w-3.5 h-3.5 text-[var(--text-dim)]" />
          Queue Next
        </button>

        {!isInLibrary ? (
          <button
            type="button"
            onClick={() => {
              onAddTrack?.(track);
              onClose?.();
            }}
            className="w-full px-3.5 py-2 text-xs text-[var(--accent)] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer text-left font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Add to Library
          </button>
        ) : (
          <div className="px-3.5 py-1.5 text-xs text-[var(--text-dim)] flex items-center gap-2.5">
            <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
            Added to Library
          </div>
        )}

        {isInLibrary && onToggleCollection && customLibraries.length > 0 && (
          <div
            className="relative"
            onMouseEnter={() => setIsSubmenuOpen(true)}
            onMouseLeave={() => setIsSubmenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setIsSubmenuOpen((prev) => !prev)}
              className="w-full px-3.5 py-2 text-xs text-[var(--text)] hover:bg-white/[0.06] flex items-center justify-between gap-2 cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5">
                <FolderHeart className="w-3.5 h-3.5 text-[var(--text-dim)]" />
                Add to Custom Library
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-dim)]" />
            </button>

            {isSubmenuOpen && (
              <div
                className={`absolute top-0 w-48 rounded-2xl border border-white/15 bg-[#111218]/98 shadow-2xl backdrop-blur-2xl py-1.5 z-[130] ${
                  openSubmenuLeft ? 'right-full mr-1' : 'left-full ml-1'
                }`}
              >
                {customLibraries.map((lib) => {
                  const inCol =
                    (lib.id === 'gym' && Boolean(track.isGym)) ||
                    (Array.isArray(track.collections) && track.collections.includes(lib.id));
                  return (
                    <button
                      key={lib.id}
                      type="button"
                      onClick={() => {
                        onToggleCollection(videoId, lib.id);
                        onClose?.();
                      }}
                      className="w-full px-3.5 py-2 text-xs text-[var(--text)] hover:bg-white/[0.06] flex items-center justify-between gap-2 cursor-pointer text-left"
                    >
                      <span className="truncate">{lib.label}</span>
                      {inCol && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleCopyLink}
          className="w-full px-3.5 py-2 text-xs text-[var(--text)] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer text-left"
        >
          <Copy className="w-3.5 h-3.5 text-[var(--text-dim)]" />
          Copy Song Link
        </button>

        {isInLibrary && onRemoveTrack && (
          <button
            type="button"
            onClick={() => {
              onRemoveTrack(track);
              onClose?.();
            }}
            className="w-full px-3.5 py-2 text-xs text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer text-left border-t border-white/[0.06] mt-1 pt-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove from Library
          </button>
        )}
      </div>
    </div>
  );
}
