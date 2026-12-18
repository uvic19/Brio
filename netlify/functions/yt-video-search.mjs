import { searchYouTubeVideoForTrack } from '../../src/services/ytPlaylistServer.js';

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }
  if (req.method !== 'POST') return Response.json({ error: 'POST is required.' }, { status: 405 });

  try {
    const track = await req.json();
    const video = await searchYouTubeVideoForTrack(track);
    return Response.json({ video }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  } catch (error) {
    console.error('Netlify yt-video-search error:', error);
    return Response.json(
      { error: 'Video search is temporarily unavailable.' },
      { status: 502, headers: { 'Access-Control-Allow-Origin': '*' } },
    );
  }
};
