import { useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export function VolumeControl({ volume, onChangeVolume, className = '' }) {
  const lastNonZeroRef = useRef(volume > 0 ? volume : 80);

  const handleToggleMute = () => {
    if (volume > 0) {
      lastNonZeroRef.current = volume;
      onChangeVolume(0);
    } else {
      onChangeVolume(lastNonZeroRef.current || 80);
    }
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <button
        type="button"
        onClick={handleToggleMute}
        aria-label={volume === 0 ? 'Unmute' : 'Mute'}
        className="p-1.5 rounded-full text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-white/8 cursor-pointer shrink-0"
      >
        {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        value={volume}
        onChange={(e) => onChangeVolume(Number(e.target.value))}
        aria-label="Volume"
        style={{
          background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${volume}%, rgba(255,255,255,0.16) ${volume}%, rgba(255,255,255,0.16) 100%)`,
        }}
        className="brio-range flex-1 min-w-[110px] sm:w-28 sm:flex-none cursor-pointer"
      />
    </div>
  );
}
