import { searchYouTubeTracks } from '../../src/services/ytPlaylistServer.js';

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }
  const url = new URL(req.url);
  const query = url.searchParams.get('q') || '';
  const limit = Number(url.searchParams.get('limit')) || 25;
  if (!query.trim()) {
    return Response.json({ tracks: [] }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  }

  try {
    const tracks = await searchYouTubeTracks(query, limit);
    return Response.json({ tracks }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  } catch (err) {
    console.error('Netlify yt-search error:', err);
    return Response.json(
      { error: err?.message || 'Search failed' },
      { status: 500, headers: { 'Access-Control-Allow-Origin': '*' } },
    );
  }
};
