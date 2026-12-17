import { fetchYouTubePlaylistTracks } from '../../src/services/ytPlaylistServer.js';

export default async (req) => {
  const url = new URL(req.url);
  const playlistId = url.searchParams.get('list');

  if (!playlistId) {
    return Response.json({ error: 'Missing ?list= playlist ID' }, { status: 400 });
  }

  try {
    const tracks = await fetchYouTubePlaylistTracks(playlistId);
    return Response.json({ tracks });
  } catch (err) {
    console.error('Netlify yt-playlist error:', err);
    return Response.json({ error: err?.message || 'Failed to fetch playlist' }, { status: 500 });
  }
};
