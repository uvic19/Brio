function parseArtistTokens(artist, artistLinks = []) {
  const linked = (artistLinks || []).filter((a) => a?.name && a.name !== '•' && !/^(album|single|ep|chart|song)$/i.test(a.name));
  if (linked.length > 0 && linked.some((a) => a.id)) {
    return linked.map((a) => ({ name: a.name, id: a.id || null }));
  }

  return String(artist || '')
    .split(/\s*(?:,|&|feat\.|ft\.)\s*/i)
    .map((name) => name.trim())
    .filter((name) => name && !/^\d+[KMB]?\s*views?$/i.test(name))
    .map((name) => ({ name, id: null }));
}

export function ArtistLinks({
  artist,
  artistLinks = [],
  onOpenArtist,
  className = '',
  asButtons = false,
}) {
  const tokens = parseArtistTokens(artist, artistLinks);

  if (!onOpenArtist || tokens.length === 0) {
    return <span className={className}>{artist}</span>;
  }

  return (
    <span className={className}>
      {tokens.map((token, idx) => {
        const target = token.id || token.name;
        const handleActivate = (e) => {
          e.stopPropagation();
          onOpenArtist(target);
        };

        return (
          <span key={`${token.name}-${idx}`}>
            {idx > 0 && <span className="opacity-60">, </span>}
            {asButtons ? (
              <button
                type="button"
                onClick={handleActivate}
                className="hover:underline hover:text-[var(--accent)] cursor-pointer transition-colors"
              >
                {token.name}
              </button>
            ) : (
              <span
                role="link"
                tabIndex={0}
                onClick={handleActivate}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleActivate(e);
                  }
                }}
                className="hover:underline hover:text-[var(--accent)] cursor-pointer transition-colors"
              >
                {token.name}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
