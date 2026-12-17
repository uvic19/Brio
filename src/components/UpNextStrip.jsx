import { ListMusic, X } from 'lucide-react';
import { TrackArtwork } from './TrackArtwork';

export function UpNextStrip({ queue, onRemove, onClear, onPlayTrack }) {
  if (queue.length === 0) return null;

  return (
    <section className="space-y-2.5" aria-label="Up Next Queue">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-[var(--accent)]" />
          <span className="text-xs font-semibold tracking-wide uppercase text-[var(--text-dim)]">
            Up Next ({queue.length})
          </span>
          <span className="text-xs text-[var(--text-faint)] hidden sm:inline">
            · Smart Rotation resumes after
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-[var(--text-dim)] hover:text-[var(--text)] cursor-pointer"
        >
          Clear
        </button>
      </div>

      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {queue.map((track, idx) => (
          <div
            key={`${track.videoId}-${idx}`}
            className="skin-tile flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 shrink-0 max-w-[240px]"
          >
            <button
              type="button"
              onClick={() => onPlayTrack(track, idx)}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <span className="font-mono-num text-[11px] font-bold text-[var(--accent)] w-4 text-center shrink-0">
                {idx + 1}
              </span>
              <TrackArtwork
                videoId={track.videoId}
                src={track.artworkUrl}
                alt={track.title}
                width={32}
                height={32}
                className="w-8 h-8 rounded-[var(--radius-art)] object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{track.title}</p>
                <p className="text-[11px] text-[var(--text-dim)] truncate">{track.artist}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onRemove(idx)}
              aria-label={`Remove ${track.title} from Up Next`}
              className="p-1 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
