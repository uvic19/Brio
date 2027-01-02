import {
  buildWebRemixContext,
  FALLBACK_WEB_REMIX_VERSION,
  parseAlbumResponse,
  parseArtistResponse,
  parseChartsResponse,
  parseExploreResponse,
  parseHomeResponse,
  parseMoodResponse,
  parseMoodsGridResponse,
  parseNewReleasesResponse,
  parseSearchArtists,
  parseSearchFirstArtistId,
  YTM_ORIGIN,
} from '../../src/services/ytmParser.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  try {
    const qs = event.queryStringParameters || {};
    const kind = String(qs.kind || 'explore');
    const hl = String(qs.hl || 'en');
    const rawGl = String(qs.gl || 'US');
    const clientGl = rawGl === 'ZZ' ? 'US' : rawGl;
    const browseIdParam = qs.browseId ? String(qs.browseId) : '';
    const params = qs.params ? String(qs.params) : null;

    const callBrowse = async (browseBody) => {
      const r = await fetch(`${YTM_ORIGIN}/youtubei/v1/browse?prettyPrint=false`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
          Origin: YTM_ORIGIN,
          Referer: `${YTM_ORIGIN}/`,
          Cookie: 'SOCS=CAISAiAD',
          'X-YouTube-Client-Name': '67',
          'X-YouTube-Client-Version': FALLBACK_WEB_REMIX_VERSION,
        },
        body: JSON.stringify({
          ...browseBody,
          context: buildWebRemixContext({ hl, gl: clientGl }),
        }),
      });
      if (!r.ok) throw new Error(`YouTube Music browse failed (${r.status})`);
      return r.json();
    };

    if (kind === 'explore') {
      const [exploreJson, newRelJson, chartsJson, moodsJson] = await Promise.all([
        callBrowse({ browseId: 'FEmusic_explore' }),
        callBrowse({ browseId: 'FEmusic_new_releases_albums' }),
        callBrowse({
          browseId: 'FEmusic_charts',
          params: 'sgYPRkVtdXNpY19leHBsb3Jl',
          formData: { selectedValues: [rawGl] },
        }),
        callBrowse({ browseId: 'FEmusic_moods_and_genres' }),
      ]);
      const chartsParsed = parseChartsResponse(chartsJson);
      const exploreFallback = parseExploreResponse(exploreJson);
      const parsedExplore = {
        newReleases: parseNewReleasesResponse(newRelJson),
        topSongs: chartsParsed.topSongs.length > 0 ? chartsParsed.topSongs : exploreFallback.topSongs,
        charts: chartsParsed.charts,
        topArtists: chartsParsed.topArtists,
        countries: chartsParsed.countries,
        moodGroups: parseMoodsGridResponse(moodsJson),
      };
      return {
        statusCode: 200,
        headers: { ...CORS_HEADERS, 'Cache-Control': 'public, max-age=300' },
        body: JSON.stringify(parsedExplore),
      };
    }

    if (kind === 'search_artist') {
      const q = String(qs.q || '').trim();
      if (!q) return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'q is required' }) };
      const r = await fetch(`${YTM_ORIGIN}/youtubei/v1/search?prettyPrint=false`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
          Origin: YTM_ORIGIN,
          Referer: `${YTM_ORIGIN}/`,
          Cookie: 'SOCS=CAISAiAD',
          'X-YouTube-Client-Name': '67',
          'X-YouTube-Client-Version': FALLBACK_WEB_REMIX_VERSION,
        },
        body: JSON.stringify({
          query: q,
          params: 'EgWKAQIgAWoKEAkQChADEAUQBA%3D%3D',
          context: buildWebRemixContext({ hl, gl: clientGl }),
        }),
      });
      if (!r.ok) throw new Error(`Artist search failed (${r.status})`);
      const searchJson = await r.json();
      return {
        statusCode: 200,
        headers: { ...CORS_HEADERS, 'Cache-Control': 'public, max-age=3600' },
        body: JSON.stringify({
          browseId: parseSearchFirstArtistId(searchJson),
          artists: parseSearchArtists(searchJson),
        }),
      };
    }

    let body = {};
    if (kind === 'home') {
      body = { browseId: 'FEmusic_home' };
      if (params) body.params = params;
    } else if (kind === 'mood') {
      if (!params) return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'params is required' }) };
      body = { browseId: 'FEmusic_moods_and_genres_category', params };
    } else if (kind === 'artist' || kind === 'album') {
      if (!browseIdParam) return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'browseId is required' }) };
      body = { browseId: browseIdParam };
    } else {
      return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unsupported kind' }) };
    }

    const json = await callBrowse(body);
    let parsed;
    if (kind === 'home') parsed = parseHomeResponse(json);
    else if (kind === 'artist') parsed = parseArtistResponse(json, browseIdParam);
    else if (kind === 'album') parsed = parseAlbumResponse(json, browseIdParam);
    else parsed = parseMoodResponse(json);

    return {
      statusCode: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=300',
      },
      body: JSON.stringify(parsed),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: err?.message || 'Browse request failed' }),
    };
  }
}
