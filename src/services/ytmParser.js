export const YTM_ORIGIN = 'https://music.youtube.com';
export const FALLBACK_WEB_REMIX_VERSION = '1.20261006.10.00';

export function buildWebRemixContext({
  clientVersion = FALLBACK_WEB_REMIX_VERSION,
  hl = 'en',
  gl = 'US',
  visitorData = '',
} = {}) {
  const client = {
    clientName: 'WEB_REMIX',
    clientVersion,
    hl,
    gl,
  };
  if (visitorData) client.visitorData = visitorData;
  return { client };
}

export function extractText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (Array.isArray(node.runs)) {
    return node.runs.map((r) => r?.text || '').join('');
  }
  return '';
}

export function extractRunsLinks(node) {
  if (!Array.isArray(node?.runs)) return [];
  const links = [];
  for (const run of node.runs) {
    const name = run?.text?.trim();
    if (!name || name === ',' || name === '&' || name === '•') continue;
    const browseEndpoint = run?.navigationEndpoint?.browseEndpoint;
    if (browseEndpoint?.browseId) {
      links.push({ name, id: browseEndpoint.browseId });
    } else if (links.length === 0 || !name.startsWith(' ')) {
      links.push({ name, id: null });
    }
  }
  return links;
}

export function pickBestThumbnail(thumbnails, fallbackVideoId = '') {
  const list =
    thumbnails?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    thumbnails?.croppedSquareThumbnailRenderer?.thumbnail?.thumbnails ||
    thumbnails?.thumbnail?.thumbnails ||
    (Array.isArray(thumbnails) ? thumbnails : []);
  if (Array.isArray(list) && list.length > 0) {
    return list[list.length - 1]?.url || list[0]?.url || '';
  }
  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg`;
  }
  return '';
}

export function parseDurationSeconds(text) {
  const parts = String(text || '')
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function parseResponsiveItem(renderer, fallbackArtists = []) {
  if (!renderer) return null;
  const videoId =
    renderer.playlistItemData?.videoId ||
    renderer.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    '';
  const setVideoId = renderer.playlistItemData?.playlistSetVideoId || null;
  const cols = renderer.flexColumns || [];
  const titleRun = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const subRun = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const title = extractText(titleRun) || 'Unknown Title';
  const artistLinks = extractRunsLinks(subRun).filter((l) => !l.id || l.id.startsWith('UC'));
  const artist =
    artistLinks.map((a) => a.name).join(', ') ||
    extractText(subRun).split('•')[0]?.trim() ||
    fallbackArtists.map((a) => a.name).join(', ') ||
    'Unknown Artist';

  let durationSec = 0;
  for (const fc of renderer.fixedColumns || []) {
    const txt = extractText(fc?.musicResponsiveListItemFixedColumnRenderer?.text);
    const parsed = parseDurationSeconds(txt);
    if (parsed > 0) {
      durationSec = parsed;
      break;
    }
  }
  if (!durationSec) {
    const subParts = extractText(subRun).split('•');
    for (const part of subParts) {
      const parsed = parseDurationSeconds(part);
      if (parsed > 0) {
        durationSec = parsed;
        break;
      }
    }
  }

  const browseEndpoint =
    renderer.navigationEndpoint?.browseEndpoint ||
    cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.navigationEndpoint?.browseEndpoint;
  const artworkUrl = pickBestThumbnail(renderer.thumbnail, videoId);

  if (videoId) {
    return {
      kind: 'song',
      videoId,
      setVideoId,
      title,
      artist,
      artistLinks,
      durationSec,
      artworkUrl,
      isExplicit: Boolean(
        renderer.badges?.some(
          (b) => b?.musicInlineBadgeRenderer?.icon?.iconType === 'MUSIC_EXPLICIT_BADGE',
        ),
      ),
    };
  }

  if (browseEndpoint?.browseId) {
    return {
      kind: browseEndpoint.browseId.startsWith('UC') ? 'artist' : 'collection',
      browseId: browseEndpoint.browseId,
      title,
      subtitle: extractText(subRun),
      artworkUrl,
    };
  }

  return null;
}

function parseTwoRowItem(renderer) {
  if (!renderer) return null;
  const title = extractText(renderer.title);
  const subtitle = extractText(renderer.subtitle);
  const subtitleLinks = extractRunsLinks(renderer.subtitle);
  const nav = renderer.navigationEndpoint || {};
  const watch = nav.watchEndpoint || nav.watchPlaylistEndpoint;
  const browse = nav.browseEndpoint;
  const videoId = watch?.videoId || '';
  const playlistId = watch?.playlistId || '';
  const browseId = browse?.browseId || '';
  const artworkUrl = pickBestThumbnail(renderer.thumbnailRenderer, videoId);

  if (videoId) {
    return {
      kind: 'song',
      videoId,
      playlistId: playlistId || undefined,
      title,
      artist: subtitle.split('•')[0]?.trim() || subtitle,
      artistLinks: subtitleLinks,
      subtitle,
      artworkUrl,
    };
  }

  if (browseId || playlistId) {
    const pageType = browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || '';
    let kind = 'playlist';
    if (pageType.includes('ALBUM') || browseId.startsWith('MPREb_')) kind = 'album';
    else if (pageType.includes('ARTIST') || browseId.startsWith('UC')) kind = 'artist';
    return {
      kind,
      browseId: browseId || (playlistId ? `VL${playlistId}` : ''),
      playlistId: playlistId || (browseId.startsWith('VL') ? browseId.slice(2) : ''),
      title,
      subtitle,
      artistLinks: subtitleLinks,
      artworkUrl,
    };
  }

  return null;
}

function parseSectionList(sections = []) {
  const shelves = [];
  for (const sec of sections) {
    const carousel = sec?.musicCarouselShelfRenderer;
    const listShelf = sec?.musicShelfRenderer;
    const grid = sec?.gridRenderer;
    if (grid) {
      const title = extractText(grid.header?.gridHeaderRenderer?.title) || 'Featured';
      const items = (grid.items || [])
        .map((c) => (c.musicTwoRowItemRenderer ? parseTwoRowItem(c.musicTwoRowItemRenderer) : null))
        .filter(Boolean);
      if (items.length > 0) {
        shelves.push({
          id: `${title}-${shelves.length}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          title,
          strapline: '',
          type: 'cards',
          speedDial: false,
          moreBrowseId: null,
          items,
        });
      }
      continue;
    }
    if (carousel) {
      const header = carousel.header?.musicCarouselShelfBasicHeaderRenderer;
      const title = extractText(header?.title);
      const strapline = extractText(header?.strapline);
      const items = (carousel.contents || [])
        .map((c) =>
          c.musicTwoRowItemRenderer
            ? parseTwoRowItem(c.musicTwoRowItemRenderer)
            : parseResponsiveItem(c.musicResponsiveListItemRenderer),
        )
        .filter(Boolean);
      if (items.length === 0) continue;
      const isSongGrid = items.every((i) => i.kind === 'song') && items.length >= 8;
      shelves.push({
        id: `${title}-${shelves.length}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        title,
        strapline,
        type: isSongGrid ? 'songs' : 'cards',
        speedDial: /listen again|speed dial/i.test(title),
        moreBrowseId: header?.moreContentButton?.buttonRenderer?.navigationEndpoint?.browseEndpoint?.browseId || null,
        items,
      });
    } else if (listShelf) {
      const title = extractText(listShelf.title);
      const items = (listShelf.contents || [])
        .map((c) => parseResponsiveItem(c.musicResponsiveListItemRenderer))
        .filter(Boolean);
      if (items.length === 0) continue;
      shelves.push({
        id: `${title}-${shelves.length}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        title,
        strapline: '',
        type: 'songs',
        speedDial: false,
        moreBrowseId: listShelf.bottomEndpoint?.browseEndpoint?.browseId || null,
        items,
      });
    }
  }
  return shelves;
}

export function parseHomeResponse(json) {
  const root =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer;
  const chips = (root?.header?.chipCloudRenderer?.chips || [])
    .map((c) => {
      const r = c?.chipCloudChipRenderer;
      if (!r) return null;
      return {
        label: extractText(r.text),
        params: r.navigationEndpoint?.browseEndpoint?.params || null,
        selected: Boolean(r.isSelected),
      };
    })
    .filter(Boolean);
  const shelves = parseSectionList(root?.contents || []);
  return { chips, shelves };
}

export function parseNewReleasesResponse(json) {
  const sections =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const items = [];
  for (const sec of sections) {
    const grid = sec?.gridRenderer?.items || [];
    const carousel = sec?.musicCarouselShelfRenderer?.contents || [];
    for (const c of [...grid, ...carousel]) {
      const parsed = c?.musicTwoRowItemRenderer ? parseTwoRowItem(c.musicTwoRowItemRenderer) : null;
      if (parsed) items.push(parsed);
    }
  }
  return items;
}

export function parseChartsResponse(json) {
  const mutations = json?.frameworkUpdates?.entityBatchUpdate?.mutations || [];
  const countries = mutations
    .map((m) => m?.payload?.musicFormBooleanChoice)
    .filter((c) => c?.opaqueToken)
    .map((c) => ({ code: c.opaqueToken, selected: Boolean(c.selected) }));

  const sections =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const topSongs = [];
  const charts = [];
  const topArtists = [];

  for (const sec of sections) {
    const items =
      sec?.musicCarouselShelfRenderer?.contents ||
      sec?.musicShelfRenderer?.contents ||
      [];
    for (const item of items) {
      if (item?.musicTwoRowItemRenderer) {
        const card = parseTwoRowItem(item.musicTwoRowItemRenderer);
        if (card?.kind === 'artist') topArtists.push(card);
        else if (card) charts.push(card);
      } else if (item?.musicResponsiveListItemRenderer) {
        const parsed = parseResponsiveItem(item.musicResponsiveListItemRenderer);
        if (parsed?.kind === 'artist') {
          topArtists.push(parsed);
        } else if (parsed?.kind === 'song' && topSongs.length < 100) {
          topSongs.push(parsed);
        }
      }
    }
  }

  return { topSongs, charts, topArtists, countries };
}

export function parseSearchFirstArtistId(json) {
  const sections =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  for (const sec of sections) {
    const contents = sec?.musicShelfRenderer?.contents || [];
    for (const c of contents) {
      const id = c?.musicResponsiveListItemRenderer?.navigationEndpoint?.browseEndpoint?.browseId;
      if (id && id.startsWith('UC')) return id;
    }
  }
  return null;
}

export function parseSearchArtists(json, limit = 6) {
  const sections =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const artists = [];
  const seen = new Set();
  for (const sec of sections) {
    const contents = sec?.musicShelfRenderer?.contents || [];
    for (const c of contents) {
      const renderer = c?.musicResponsiveListItemRenderer;
      const browseId = renderer?.navigationEndpoint?.browseEndpoint?.browseId;
      if (!browseId || !browseId.startsWith('UC') || seen.has(browseId)) continue;
      seen.add(browseId);
      const cols = renderer?.flexColumns || [];
      const name = extractText(cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text) || '';
      const subtitle = extractText(cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text) || 'Artist';
      const thumbs = renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
      const rawUrl = thumbs[thumbs.length - 1]?.url || '';
      const artworkUrl = rawUrl
        ? rawUrl.replace(/=w\d+-h\d+[^&\s]*/g, '=w544-h544-l90-rj').replace(/=s\d+[^&\s]*/g, '=s544')
        : '';
      if (name) {
        artists.push({
          kind: 'artist',
          id: browseId,
          browseId,
          name,
          title: name,
          subtitle,
          artworkUrl,
        });
      }
      if (artists.length >= limit) return artists;
    }
  }
  return artists;
}

export function parseSearchVideoCandidates(json, targetTitle = '', targetDurationSec = 0) {
  const sections =
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const normTarget = String(targetTitle || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const bannedPattern = /\b(lyric|lyrics|status|ringtone|teaser|trailer|shorts|8d audio|slowed|reverb)\b/i;

  const scored = [];
  const seen = new Set();

  for (const sec of sections) {
    const contents = sec?.musicShelfRenderer?.contents || [];
    for (const c of contents.slice(0, 10)) {
      const item = parseResponsiveItem(c?.musicResponsiveListItemRenderer);
      if (!item?.videoId || seen.has(item.videoId)) continue;
      seen.add(item.videoId);

      // Reject short clips/teasers (< 45s) unless the song itself is short
      if (item.durationSec > 0 && item.durationSec < 45 && !(targetDurationSec > 0 && targetDurationSec < 50)) {
        continue;
      }

      let score = 0;
      const titleStr = String(item.title || '');
      const normItem = titleStr.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normTarget && (normItem.includes(normTarget) || normTarget.includes(normItem))) score += 30;
      if (!bannedPattern.test(titleStr)) score += 20;
      if (targetDurationSec > 0 && item.durationSec > 0) {
        const diff = Math.abs(item.durationSec - targetDurationSec);
        if (diff <= 15) score += 25;
        else if (diff <= 45) score += 10;
        else if (diff > 90) score -= 20;
      }
      scored.push({ videoId: item.videoId, score });
    }
  }

  return scored.sort((a, b) => b.score - a.score).map((s) => s.videoId);
}

export function parseSearchFirstVideoId(json, targetTitle = '', targetDurationSec = 0) {
  return parseSearchVideoCandidates(json, targetTitle, targetDurationSec)[0] || null;
}

export function parseMoodsGridResponse(json) {
  const sections =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const moodGroups = [];
  for (const sec of sections) {
    const grid = sec?.gridRenderer;
    if (!grid) continue;
    const title = extractText(grid.header?.gridHeaderRenderer?.title);
    const moods = (grid.items || [])
      .map((item) => {
        const btn = item?.musicNavigationButtonRenderer;
        if (!btn) return null;
        const colorInt = btn.solid?.leftStripeColor || 0xfffda4af;
        const hex = `#${(colorInt >>> 0).toString(16).padStart(8, '0').slice(2)}`;
        return {
          title: extractText(btn.buttonText),
          color: hex,
          params: btn.clickCommand?.browseEndpoint?.params || '',
        };
      })
      .filter((m) => m && m.params);
    if (title && moods.length > 0) {
      moodGroups.push({ title, moods });
    }
  }
  return moodGroups;
}

export function parseExploreResponse(json) {
  const root =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer;
  const sections = root?.contents || [];
  let newReleases = [];
  let topSongs = [];
  let charts = [];
  const moodGroups = [];

  for (const sec of sections) {
    const carousel = sec?.musicCarouselShelfRenderer;
    const grid = sec?.gridRenderer;
    if (carousel) {
      const title = extractText(carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title);
      const items = (carousel.contents || [])
        .map((c) =>
          c.musicTwoRowItemRenderer
            ? parseTwoRowItem(c.musicTwoRowItemRenderer)
            : parseResponsiveItem(c.musicResponsiveListItemRenderer),
        )
        .filter(Boolean);
      if (/new release/i.test(title)) {
        newReleases = items;
      } else if (/top song|chart/i.test(title) && items.every((i) => i.kind === 'song')) {
        topSongs = items;
      } else if (items.length > 0) {
        const hasSongs = items.some((i) => i.kind === 'song');
        if (hasSongs && topSongs.length === 0) topSongs = items.filter((i) => i.kind === 'song');
        else charts.push(...items);
      }
    } else if (grid) {
      const title = extractText(grid.header?.gridHeaderRenderer?.title) || 'Vibes & Genres';
      const moods = (grid.items || [])
        .map((item) => {
          const btn = item?.musicNavigationButtonRenderer;
          if (!btn) return null;
          const colorInt = btn.solid?.leftStripeColor || 0xfffda4af;
          const hex = `#${(colorInt >>> 0).toString(16).padStart(8, '0').slice(2)}`;
          return {
            title: extractText(btn.buttonText),
            color: hex,
            params: btn.clickCommand?.browseEndpoint?.params || '',
          };
        })
        .filter((m) => m && m.params);
      if (moods.length > 0) {
        moodGroups.push({ title, moods });
      }
    }
  }

  return { newReleases, topSongs, charts, moodGroups };
}

export function parseArtistResponse(json, browseId) {
  const header =
    json?.header?.musicImmersiveHeaderRenderer ||
    json?.header?.musicVisualHeaderRenderer ||
    json?.header?.musicDetailHeaderRenderer ||
    {};
  const name = extractText(header.title) || 'Artist';
  const description = extractText(header.description);
  const bannerUrl = pickBestThumbnail(header.thumbnail || header.foregroundThumbnail);
  const subBtn = header.subscriptionButton?.subscribeButtonRenderer;
  const channelId = subBtn?.channelId || (browseId?.startsWith('UC') ? browseId : null);
  const subscribed = Boolean(subBtn?.subscribed);
  const subscribers = extractText(subBtn?.subscriberCountText) || extractText(header.monthlyListenerCount) || '';

  const root =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer;
  const shelves = parseSectionList(root?.contents || []);

  return {
    id: browseId,
    name,
    description,
    bannerUrl,
    channelId,
    subscribed,
    subscribers,
    shelves,
  };
}

export function parseAlbumResponse(json, browseId) {
  const twoCol = json?.contents?.twoColumnBrowseResultsRenderer;
  const twoColHeader =
    twoCol?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.find(
      (c) => c?.musicResponsiveHeaderRenderer || c?.musicEditablePlaylistDetailHeaderRenderer,
    );
  const header =
    twoColHeader?.musicResponsiveHeaderRenderer ||
    twoColHeader?.musicEditablePlaylistDetailHeaderRenderer?.header?.musicResponsiveHeaderRenderer ||
    json?.header?.musicResponsiveHeaderRenderer ||
    json?.header?.musicDetailHeaderRenderer ||
    {};
  const title = extractText(header.title) || 'Album';
  const subtitle = extractText(header.subtitle);
  const secondSubtitle = extractText(header.secondSubtitle);
  const artworkUrl = pickBestThumbnail(header.thumbnail);
  const artists = extractRunsLinks(header.straplineTextOne || header.subtitle);
  const playlistId =
    header.buttons?.find((b) => b?.musicPlayButtonRenderer)?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.playlistId ||
    (browseId?.startsWith('VL') ? browseId.slice(2) : null);

  const secondarySections =
    twoCol?.secondaryContents?.sectionListRenderer?.contents ||
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ||
    [];

  const tracks = [];
  for (const sec of secondarySections) {
    const shelf = sec?.musicShelfRenderer || sec?.musicPlaylistShelfRenderer;
    if (!shelf) continue;
    for (const c of shelf.contents || []) {
      const parsed = parseResponsiveItem(c.musicResponsiveListItemRenderer, artists);
      if (parsed && parsed.kind === 'song') {
        tracks.push({
          ...parsed,
          album: title,
          artworkUrl: parsed.artworkUrl || artworkUrl,
        });
      }
    }
  }

  return {
    id: browseId,
    title,
    subtitle,
    secondSubtitle,
    artworkUrl,
    artists,
    playlistId,
    tracks,
  };
}

export function parseUserPlaylistsResponse(json) {
  const sections =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const playlists = [];
  for (const sec of sections) {
    const items = sec?.gridRenderer?.items || sec?.musicCarouselShelfRenderer?.contents || [];
    for (const c of items) {
      const card = c?.musicTwoRowItemRenderer ? parseTwoRowItem(c.musicTwoRowItemRenderer) : null;
      if (!card || !card.playlistId) continue;
      if (card.browseId === 'FEmusic_liked_playlists' || card.playlistId === 'SE') continue;
      playlists.push(card);
    }
  }
  return playlists;
}

export function parseMoodResponse(json) {
  const title = extractText(json?.header?.musicHeaderRenderer?.title) || 'Vibe';
  const root =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer;
  return {
    title,
    shelves: parseSectionList(root?.contents || []),
  };
}

export function parseNextVideoCounterpart(json) {
  const contents =
    json?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || [];
  for (const item of contents) {
    const wrapper = item?.playlistPanelVideoWrapperRenderer;
    if (!wrapper) continue;
    const counterpartId =
      wrapper.counterpart?.[0]?.counterpartRenderer?.playlistPanelVideoRenderer?.videoId;
    if (counterpartId) return counterpartId;
  }
  return null;
}

export function isOriginalAudioFormat(format) {
  const xtags = format?.xtags;
  if (!xtags || typeof xtags !== 'string') {
    return Boolean(format?.audioTrack?.audioIsDefault ?? true);
  }
  try {
    const normalized = xtags.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(normalized);
    if (decoded.includes('acont') && decoded.includes('dubbed')) {
      return decoded.includes('original');
    }
    return true;
  } catch {
    return true;
  }
}
