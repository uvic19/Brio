import {
  buildWebRemixContext,
  FALLBACK_WEB_REMIX_VERSION,
  parseAlbumResponse,
  parseArtistResponse,
  parseExploreResponse,
  parseHomeResponse,
  parseMoodResponse,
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
    const gl = String(qs.gl || 'US');
    const browseIdParam = qs.browseId ? String(qs.browseId) : '';
    const params = qs.params ? String(qs.params) : null;

    let body = {};
    if (kind === 'home') {
      body = { browseId: 'FEmusic_home' };
      if (params) body.params = params;
    } else if (kind === 'explore') {
      body = { browseId: 'FEmusic_explore' };
    } else if (kind === 'mood') {
      if (!params) return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'params is required' }) };
      body = { browseId: 'FEmusic_moods_and_genres_category', params };
    } else if (kind === 'artist' || kind === 'album') {
      if (!browseIdParam) return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'browseId is required' }) };
      body = { browseId: browseIdParam };
    } else {
      return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unsupported kind' }) };
    }

    const res = await fetch(`${YTM_ORIGIN}/youtubei/v1/browse?prettyPrint=false`, {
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
        ...body,
        context: buildWebRemixContext({ hl, gl }),
      }),
    });

    if (!res.ok) {
      return {
        statusCode: res.status,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: `YouTube Music browse failed (${res.status})` }),
      };
    }

    const json = await res.json();
    let parsed;
    if (kind === 'home') parsed = parseHomeResponse(json);
    else if (kind === 'explore') parsed = parseExploreResponse(json);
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
