const RELEASES_API_URL = 'https://api.github.com/repos/uvic19/Brio/releases/latest';
const MANIFEST_ASSET_NAME = 'Brio-live-update.json';

function response(body, status = 200) {
  return new Response(status === 204 ? null : body, {
    status,
    headers: {
      'Cache-Control': 'public, max-age=60, s-maxage=60',
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') return response(null, 204);
  if (req.method !== 'GET') return response(JSON.stringify({ error: 'Method not allowed.' }), 405);

  try {
    const releaseResponse = await fetch(RELEASES_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Brio-Live-Update',
      },
      signal: AbortSignal.timeout(8000),
    });
    // GitHub returns 404 when this repository has no published release yet.
    // That is a valid "no update" state, not a failed update check.
    if (releaseResponse.status === 404) return response(null, 204);
    if (!releaseResponse.ok) throw new Error(`GitHub release lookup failed (HTTP ${releaseResponse.status}).`);

    const release = await releaseResponse.json();
    const asset = release.assets?.find((item) => item.name === MANIFEST_ASSET_NAME);
    if (!asset?.browser_download_url) return response(null, 204);

    const manifestResponse = await fetch(asset.browser_download_url, {
      headers: { 'User-Agent': 'Brio-Live-Update' },
      signal: AbortSignal.timeout(8000),
    });
    if (!manifestResponse.ok) throw new Error(`Live-update manifest fetch failed (HTTP ${manifestResponse.status}).`);
    const manifest = await manifestResponse.json();
    if (
      manifest.bundleId !== release.tag_name ||
      typeof manifest.url !== 'string' ||
      typeof manifest.checksum !== 'string' ||
      !Number.isSafeInteger(manifest.nativeVersionCode)
    ) {
      throw new Error('The published live-update manifest is invalid.');
    }
    return response(JSON.stringify(manifest));
  } catch (error) {
    console.error('Netlify live-update lookup failed:', error);
    return response(JSON.stringify({ error: 'Live-update service is temporarily unavailable.' }), 502);
  }
}
