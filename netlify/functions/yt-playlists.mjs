import { searchYouTubePlaylists } from '../../src/services/ytPlaylistServer.js';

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
  const limit = Number(url.searchParams.get('limit')) || 16;
  if (!query.trim()) {
    return Response.json({ playlists: [] }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  }

  try {
    const playlists = await searchYouTubePlaylists(query, limit);
    return Response.json({ playlists }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  } catch (err) {
    console.error('Netlify yt-playlists error:', err);
    return Response.json(
      { error: err?.message || 'Playlist search failed' },
      { status: 500, headers: { 'Access-Control-Allow-Origin': '*' } },
    );
  }
};
