import { searchYouTubeTracks } from '../../src/services/ytPlaylistServer.js';

export default async (req) => {
  const url = new URL(req.url);
  const query = url.searchParams.get('q') || '';
  if (!query.trim()) {
    return Response.json({ tracks: [] });
  }

  try {
    const tracks = await searchYouTubeTracks(query);
    return Response.json({ tracks });
  } catch (err) {
    console.error('Netlify yt-search error:', err);
    return Response.json({ error: err?.message || 'Search failed' }, { status: 500 });
  }
};
