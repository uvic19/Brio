import { useState } from 'react';
import { Disc3 } from 'lucide-react';

function upgradeArtworkResolution(url) {
  if (!url) return url;
  // Upgrade YouTube Music lh3.googleusercontent.com / yt3.ggpht.com thumbnails from 60px/120px to 544px
  if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
    return url.replace(/=w\d+-h\d+[^&]*/i, '=w544-h544-l90-rj');
  }
  return url;
}

export function TrackArtwork({ videoId, src, alt, className = '', width, height }) {
  const upgradedSrc = upgradeArtworkResolution(src);
  const fallbackUrl = videoId && !videoId.startsWith('ytm-')
    ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    : null;

  const [activeSrc, setActiveSrc] = useState(upgradedSrc || fallbackUrl);
  const [prevPropSrc, setPrevPropSrc] = useState(src);

  if (src !== prevPropSrc) {
    setPrevPropSrc(src);
    setActiveSrc(upgradedSrc || fallbackUrl);
  }

  const handleError = () => {
    if (fallbackUrl && activeSrc !== fallbackUrl) {
      setActiveSrc(fallbackUrl);
    } else {
      setActiveSrc(null);
    }
  };

  if (!activeSrc) {
    return (
      <div className={`bg-white/8 grid place-items-center text-[var(--text-faint)] ${className}`}>
        <Disc3 className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={handleError}
      className={className}
    />
  );
}
