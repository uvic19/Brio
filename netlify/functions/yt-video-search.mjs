import { searchYouTubeVideoForTrack } from '../../src/services/ytPlaylistServer.js';

export default async (req) => {
  if (req.method !== 'POST') return Response.json({ error: 'POST is required.' }, { status: 405 });

  try {
    const track = await req.json();
    const video = await searchYouTubeVideoForTrack(track);
    return Response.json({ video });
  } catch (error) {
    console.error('Netlify yt-video-search error:', error);
    return Response.json({ error: 'Video search is temporarily unavailable.' }, { status: 502 });
  }
};
