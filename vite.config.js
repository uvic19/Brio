import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {
  fetchArtistImage,
  fetchYouTubePlaylistTracks,
  searchYouTubePlaylists,
  searchYouTubeVideoForTrack,
  searchYouTubeTracks,
} from './src/services/ytPlaylistServer.js';
import { handler as ytBrowseHandler } from './netlify/functions/yt-browse.mjs';

const packageVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

function brioDevMiddleware() {
  return {
    name: 'brio-dev-routes',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (
          req.url === '/app' ||
          req.url?.startsWith('/app?') ||
          req.url === '/app/' ||
          req.url === '/authenticate' ||
          req.url?.startsWith('/authenticate?')
        ) {
          req.url = '/app/index.html';
          next();
          return;
        }

        if (req.url?.startsWith('/api/yt-browse')) {
          const reqUrl = new URL(req.url, 'http://localhost');
          const queryStringParameters = Object.fromEntries(reqUrl.searchParams.entries());
          const result = await ytBrowseHandler({
            httpMethod: req.method || 'GET',
            queryStringParameters,
          });
          res.statusCode = result.statusCode || 200;
          for (const [k, v] of Object.entries(result.headers || {})) {
            res.setHeader(k, v);
          }
          res.end(result.body || '');
          return;
        }

        if (req.url?.startsWith('/api/yt-artist')) {
          const reqUrl = new URL(req.url, 'http://localhost');
          const name = reqUrl.searchParams.get('name') || '';
          res.setHeader('Content-Type', 'application/json');
          const url = await fetchArtistImage(name);
          res.statusCode = 200;
          res.end(JSON.stringify({ url }));
          return;
        }

        if (req.url?.startsWith('/api/yt-playlists')) {
          const reqUrl = new URL(req.url, 'http://localhost');
          const query = reqUrl.searchParams.get('q') || '';
          const limit = Number(reqUrl.searchParams.get('limit')) || 16;
          res.setHeader('Content-Type', 'application/json');
          try {
            const playlists = await searchYouTubePlaylists(query, limit);
            res.statusCode = 200;
            res.end(JSON.stringify({ playlists }));
          } catch (err) {
            console.error('Dev yt-playlists error:', err);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err?.message || 'Playlist search failed' }));
          }
          return;
        }

        if (req.url?.startsWith('/api/yt-search')) {
          const reqUrl = new URL(req.url, 'http://localhost');
          const query = reqUrl.searchParams.get('q') || '';
          const limit = Number(reqUrl.searchParams.get('limit')) || 25;
          res.setHeader('Content-Type', 'application/json');
          try {
            const tracks = await searchYouTubeTracks(query, limit);
            res.statusCode = 200;
            res.end(JSON.stringify({ tracks }));
          } catch (err) {
            console.error('Dev yt-search error:', err);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err?.message || 'Search failed' }));
          }
          return;
        }

        if (req.url?.startsWith('/api/yt-video-search')) {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
            if (body.length > 65536) req.destroy();
          });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const track = JSON.parse(body || '{}');
              const video = await searchYouTubeVideoForTrack(track);
              res.statusCode = 200;
              res.end(JSON.stringify({ video }));
            } catch (err) {
              console.error('Dev yt-video-search error:', err);
              res.statusCode = 502;
              res.end(JSON.stringify({ error: 'Video search is temporarily unavailable.' }));
            }
          });
          return;
        }

        if (req.url?.startsWith('/api/yt-playlist')) {
          const reqUrl = new URL(req.url, 'http://localhost');
          const playlistId = reqUrl.searchParams.get('list');
          const isStream = reqUrl.searchParams.get('stream') === '1';

          if (isStream) {
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            try {
              const tracks = await fetchYouTubePlaylistTracks(playlistId, 20, (progress) => {
                res.write(`data: ${JSON.stringify({ type: 'progress', ...progress })}\n\n`);
              });
              res.write(`data: ${JSON.stringify({ type: 'done', tracks })}\n\n`);
            } catch (err) {
              console.error('Dev yt-playlist stream error:', err);
              res.write(`data: ${JSON.stringify({ type: 'error', error: err?.message || 'Failed to fetch playlist' })}\n\n`);
            }
            res.end();
            return;
          }

          res.setHeader('Content-Type', 'application/json');
          try {
            const tracks = await fetchYouTubePlaylistTracks(playlistId);
            res.statusCode = 200;
            res.end(JSON.stringify({ tracks }));
          } catch (err) {
            console.error('Dev yt-playlist error:', err);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err?.message || 'Failed to fetch playlist' }));
          }
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), brioDevMiddleware()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(packageVersion),
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app/index.html'),
      },
    },
  },
});
