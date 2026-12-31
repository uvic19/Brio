const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { Readable } = require('node:stream');
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, session, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const ytmClient = require('./ytmClient.cjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

let mainWindow = null;
let tray = null;
let staticServer = null;
let streamProxyServer = null;
let streamProxyPort = 0;
let innertubeClient = null;
let playlistServerModule = null;
let updateDownloaded = false;
const streamCache = new Map();
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  });
}

async function getPlaylistServer() {
  if (!playlistServerModule) {
    playlistServerModule = await import('../src/services/ytPlaylistServer.js');
  }
  return playlistServerModule;
}

async function getInnertube() {
  if (innertubeClient) return innertubeClient;
  const { Innertube, Platform, UniversalCache } = await import('youtubei.js');

  // Required by youtubei.js to decipher player rolling-cipher signatures
  Platform.shim.eval = async (data) => new Function(data.output)();
  innertubeClient = await Innertube.create({
    cache: new UniversalCache(true),
    generate_session_locally: true,
  });
  return innertubeClient;
}

function startStaticDistServer() {
  if (staticServer) return Promise.resolve(staticServer.address().port);
  const distDir = path.join(__dirname, '../dist');

  return new Promise((resolve, reject) => {
    staticServer = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let relPath = urlPath;
      if (urlPath === '/' || urlPath === '/app' || urlPath === '/app/' || urlPath === '/authenticate') {
        relPath = '/app/index.html';
      }
      const filePath = path.join(distDir, relPath);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        const fallback = path.join(distDir, 'app/index.html');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(fallback).pipe(res);
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    const usePort = (port) => {
      staticServer.once('error', (error) => {
        if (error.code === 'EADDRINUSE' && port !== 0) {
          staticServer.close(() => usePort(0));
          return;
        }
        staticServer = null;
        reject(error);
      });
      staticServer.listen(port, '127.0.0.1', () => resolve(staticServer.address().port));
    };
    usePort(41731);
  });
}

async function createWindow() {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 390,
    minHeight: 680,
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: '#000000',
    icon: path.join(__dirname, '../public/brio-icon-dark.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (!app.isPackaged) {
    mainWindow.webContents.on('before-input-event', (_event, input) => {
      if (
        input.type === 'keyDown' &&
        (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))
      ) {
        mainWindow.webContents.toggleDevTools();
      }
    });
  }

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    await mainWindow.loadURL(`${devUrl.replace(/\/$/, '')}/app`);
  } else {
    const port = await startStaticDistServer();
    await mainWindow.loadURL(`http://localhost:${port}/app`);
  }

  mainWindow.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '../public/brio-icon-dark.png'));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('Brio');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show Brio', click: () => mainWindow?.show() },
      { type: 'separator' },
      { label: 'Play / Pause', click: () => mainWindow?.webContents.send('brio:tray-action', 'togglePlay') },
      { label: 'Next Track', click: () => mainWindow?.webContents.send('brio:tray-action', 'next') },
      { label: 'Previous Track', click: () => mainWindow?.webContents.send('brio:tray-action', 'prev') },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          app.isQuiting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on('click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function sendUpdateStatus(status, detail = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('brio:update-status', { status, ...detail });
}

function getUpdaterErrorMessage(error) {
  const message = error?.message || 'Update check failed.';
  if (message.includes('releases.atom') || message.includes('HttpError: 404')) {
    return 'Automatic updates are unavailable while the Brio GitHub repository is private. Download the latest release manually after the repository is public.';
  }
  return message;
}

function initializeAutoUpdater() {
  if (!app.isPackaged || process.platform !== 'win32') return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdateStatus('checking'));
  autoUpdater.on('update-available', (info) => sendUpdateStatus('available', { version: info.version }));
  autoUpdater.on('update-not-available', (info) => sendUpdateStatus('not-available', { version: info.version }));
  autoUpdater.on('download-progress', (progress) =>
    sendUpdateStatus('downloading', { percent: Math.round(progress.percent) })
  );
  autoUpdater.on('update-downloaded', (info) => {
    updateDownloaded = true;
    sendUpdateStatus('downloaded', { version: info.version });
  });
  autoUpdater.on('error', (error) => {
    console.error('Electron auto-update failed:', error);
    sendUpdateStatus('error', { message: getUpdaterErrorMessage(error) });
  });

  setTimeout(() => {
    autoUpdater.checkForUpdates().catch((error) => {
      console.error('Electron auto-update check failed:', error);
      sendUpdateStatus('error', { message: error.message || 'Update check failed.' });
    });
  }, 10_000);
}

ipcMain.handle('brio:check-updates', async (event) => {
  if (event.sender !== mainWindow?.webContents) throw new Error('Untrusted update request.');
  if (!app.isPackaged || process.platform !== 'win32') return { status: 'unsupported' };
  sendUpdateStatus('checking');
  try {
    await autoUpdater.checkForUpdates();
    return { status: 'checking' };
  } catch (error) {
    sendUpdateStatus('error', { message: getUpdaterErrorMessage(error) });
    throw error;
  }
});

ipcMain.handle('brio:install-update', (event) => {
  if (event.sender !== mainWindow?.webContents) throw new Error('Untrusted update request.');
  if (!updateDownloaded) throw new Error('No downloaded update is ready to install.');
  autoUpdater.quitAndInstall(false, true);
  return { status: 'installing' };
});

ipcMain.handle('brio:sync-playlist', async (_event, playlistId) => {
  const { fetchYouTubePlaylistTracks } = await getPlaylistServer();
  return fetchYouTubePlaylistTracks(playlistId);
});

ipcMain.handle('brio:search-tracks', async (_event, query, limit) => {
  const { searchYouTubeTracks } = await getPlaylistServer();
  return searchYouTubeTracks(query, limit);
});

ipcMain.handle('brio:search-playlists', async (_event, query, limit) => {
  const { searchYouTubePlaylists } = await getPlaylistServer();
  return searchYouTubePlaylists(query, limit);
});

ipcMain.handle('brio:search-video-for-track', async (_event, track) => {
  const { searchYouTubeVideoForTrack } = await getPlaylistServer();
  return searchYouTubeVideoForTrack(track);
});

ipcMain.on('brio:window-action', (_event, action) => {
  if (!mainWindow) return;
  if (action === 'minimize') mainWindow.minimize();
  else if (action === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  } else if (action === 'close') mainWindow.close();
});

ipcMain.handle('brio:oauth-browser', async () => {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const baseUrl = devUrl
    ? `${devUrl.replace(/\/$/, '')}/app`
    : `http://localhost:${await startStaticDistServer()}/app`;

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      server.close();
      fn(value);
    };

    const server = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.method === 'POST' && req.url === '/auth/callback') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > 65536) req.destroy();
        });
        req.on('end', () => {
          try {
            const payload = JSON.parse(body || '{}');
            if (!payload.idToken) throw new Error('Missing idToken');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            mainWindow?.show();
            mainWindow?.focus();
            finish(resolve, { idToken: payload.idToken, accessToken: payload.accessToken || '' });
          } catch (err) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
            finish(reject, err);
          }
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const timeoutId = setTimeout(() => {
      finish(reject, new Error('Browser sign-in timed out. Please try again.'));
    }, 120000);

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      shell.openExternal(`${baseUrl}?brioOAuthPort=${port}`).catch((err) => finish(reject, err));
    });
  });
});

async function resolveDirectAudioStream(videoId) {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  try {
    const visionEntry = await ytmClient.resolveVisionOsAudioStream(videoId);
    if (visionEntry?.url) {
      streamCache.set(videoId, visionEntry);
      return visionEntry;
    }
  } catch {
    // Fall back to youtubei.js below
  }

  const yt = await getInnertube();
  const clients = ['IOS', 'ANDROID', 'TV', 'WEB'];
  let lastError = null;

  for (const client of clients) {
    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const formats = (info.streaming_data?.adaptive_formats || []).filter(
        (f) => f.mime_type?.includes('audio')
      );
      formats.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

      for (const format of formats) {
        let resolvedUrl = null;
        if (format.url && !format.has_cipher) {
          resolvedUrl = format.url;
        } else if (format.url || format.signature_cipher || format.cipher) {
          resolvedUrl = await format.decipher(yt.session.player);
        }
        if (!resolvedUrl) continue;
        if (resolvedUrl.includes('.m3u8') || resolvedUrl.includes('hls_playlist')) continue;

        const entry = {
          url: resolvedUrl,
          mimeType: format.mime_type?.split(';')[0] || 'audio/mp4',
          expiresAt: Date.now() + 5 * 60 * 60 * 1000,
        };
        streamCache.set(videoId, entry);
        return entry;
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Could not resolve audio stream');
}

function startStreamProxyServer() {
  if (streamProxyServer && streamProxyPort) return Promise.resolve(streamProxyPort);
  return new Promise((resolve) => {
    streamProxyServer = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname !== '/stream') {
          res.writeHead(404);
          res.end();
          return;
        }
        const corsHeaders = {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': 'Range',
          'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Length, Content-Range',
        };
        if (req.method === 'OPTIONS') {
          res.writeHead(204, corsHeaders);
          res.end();
          return;
        }
        const videoId = reqUrl.searchParams.get('v');
        if (!videoId) {
          res.writeHead(400, corsHeaders);
          res.end('Missing videoId');
          return;
        }
        let entry = await resolveDirectAudioStream(videoId);
        const buildUpstreamHeaders = (streamEntry) => {
          const h = {};
          if (req.headers.range) h.Range = req.headers.range;
          if (streamEntry.userAgent) h['User-Agent'] = streamEntry.userAgent;
          return h;
        };

        let upstream = await fetch(entry.url, { headers: buildUpstreamHeaders(entry) });
        if ((upstream.status === 403 || upstream.status === 410) && streamCache.has(videoId)) {
          streamCache.delete(videoId);
          entry = await resolveDirectAudioStream(videoId);
          upstream = await fetch(entry.url, { headers: buildUpstreamHeaders(entry) });
        }
        if (!upstream.ok && upstream.status !== 206) {
          streamCache.delete(videoId);
          res.writeHead(upstream.status, corsHeaders);
          res.end();
          return;
        }

        const outHeaders = {
          'Content-Type': upstream.headers.get('content-type') || entry.mimeType,
          'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
        };
        const contentLength = upstream.headers.get('content-length');
        if (contentLength) outHeaders['Content-Length'] = contentLength;
        const contentRange = upstream.headers.get('content-range');
        if (contentRange) outHeaders['Content-Range'] = contentRange;

        res.writeHead(upstream.status, { ...outHeaders, ...corsHeaders });
        if (upstream.body) {
          const nodeStream = Readable.fromWeb(upstream.body);
          res.on('close', () => {
            if (!res.writableEnded) nodeStream.destroy();
          });
          nodeStream.pipe(res);
        } else {
          res.end();
        }
      } catch (err) {
        console.error('Stream proxy error:', err);
        if (!res.headersSent) {
          res.writeHead(502, { 'Access-Control-Allow-Origin': '*' });
        }
        res.end();
      }
    });
    streamProxyServer.listen(0, '127.0.0.1', () => {
      streamProxyPort = streamProxyServer.address().port;
      resolve(streamProxyPort);
    });
  });
}

ipcMain.handle('brio:resolve-stream', async (_event, videoId) => {
  if (!videoId) throw new Error('videoId is required');
  await resolveDirectAudioStream(videoId);
  const port = await startStreamProxyServer();
  return {
    url: `http://127.0.0.1:${port}/stream?v=${encodeURIComponent(videoId)}`,
    expiresInSec: 21600,
  };
});

ipcMain.handle('brio:ytm-status', () => ({
  connected: Boolean(ytmClient.loadSavedSession()),
}));

ipcMain.handle('brio:ytm-disconnect', async () => {
  ytmClient.clearSavedSession();
  try {
    await session.fromPartition('persist:brio-ytm').clearStorageData({ storages: ['cookies'] });
  } catch {
    // Ignore cookie clear errors
  }
  return { connected: false };
});

ipcMain.handle('brio:ytm-connect', () => {
  return new Promise((resolve, reject) => {
    let settled = false;
    const loginWin = new BrowserWindow({
      width: 480,
      height: 700,
      parent: mainWindow || undefined,
      modal: false,
      title: 'Connect YouTube Music — Brio',
      autoHideMenuBar: true,
      backgroundColor: '#070709',
      webPreferences: {
        partition: 'persist:brio-ytm',
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      if (!loginWin.isDestroyed()) loginWin.close();
      fn(val);
    };

    const tryCaptureCookies = async (urlStr) => {
      if (settled || !urlStr?.startsWith('https://music.youtube.com')) return;
      try {
        const cookies = await loginWin.webContents.session.cookies.get({ url: 'https://music.youtube.com' });
        const sapisid =
          cookies.find((c) => c.name === 'SAPISID')?.value ||
          cookies.find((c) => c.name === '__Secure-3PAPISID')?.value;
        if (!sapisid) return;
        const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
        ytmClient.saveSession({ cookie: cookieHeader, sapisid });
        finish(resolve, { connected: true });
      } catch (err) {
        finish(reject, err);
      }
    };

    loginWin.webContents.on('did-navigate', (_e, url) => tryCaptureCookies(url));
    loginWin.webContents.on('did-finish-load', () => {
      tryCaptureCookies(loginWin.webContents.getURL());
    });
    loginWin.on('closed', () => {
      if (!settled) {
        settled = true;
        resolve({ connected: Boolean(ytmClient.loadSavedSession()), cancelled: true });
      }
    });

    loginWin.loadURL(
      'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F',
    );
  });
});

ipcMain.handle('brio:ytm-home', async (_event, { params = null, hl = 'en', gl = 'US' } = {}) => {
  const parser = await ytmClient.getParser();
  const clientGl = gl === 'ZZ' ? 'US' : gl;
  const body = { browseId: 'FEmusic_home' };
  if (params) body.params = params;
  const json = await ytmClient.callWebRemix('browse', body, { hl, gl: clientGl });
  return parser.parseHomeResponse(json);
});

ipcMain.handle('brio:ytm-explore', async (_event, { hl = 'en', gl = 'US' } = {}) => {
  const parser = await ytmClient.getParser();
  const clientGl = gl === 'ZZ' ? 'US' : gl;
  const [exploreJson, newRelJson, chartsJson, moodsJson] = await Promise.all([
    ytmClient.callWebRemix('browse', { browseId: 'FEmusic_explore' }, { hl, gl: clientGl }),
    ytmClient.callWebRemix('browse', { browseId: 'FEmusic_new_releases_albums' }, { hl, gl: clientGl }),
    ytmClient.callWebRemix(
      'browse',
      {
        browseId: 'FEmusic_charts',
        params: 'sgYPRkVtdXNpY19leHBsb3Jl',
        formData: { selectedValues: [gl] },
      },
      { hl, gl: clientGl },
    ),
    ytmClient.callWebRemix('browse', { browseId: 'FEmusic_moods_and_genres' }, { hl, gl: clientGl }),
  ]);
  const newReleases = parser.parseNewReleasesResponse(newRelJson);
  const { topSongs: chartSongs, charts, topArtists, countries } = parser.parseChartsResponse(chartsJson);
  const exploreFallback = parser.parseExploreResponse(exploreJson);
  const topSongs = chartSongs.length > 0 ? chartSongs : exploreFallback.topSongs;
  const moodGroups = parser.parseMoodsGridResponse(moodsJson);
  return { newReleases, topSongs, charts, topArtists, countries, moodGroups };
});

ipcMain.handle('brio:ytm-search-artist', async (_event, query) => {
  if (!query) return null;
  const parser = await ytmClient.getParser();
  const json = await ytmClient.callWebRemix('search', {
    query: String(query),
    params: 'EgWKAQIgAWoKEAkQChADEAUQBA%3D%3D',
  });
  return parser.parseSearchFirstArtistId(json);
});

ipcMain.handle('brio:ytm-artist', async (_event, { browseId, hl = 'en', gl = 'US' } = {}) => {
  if (!browseId) throw new Error('browseId is required');
  const parser = await ytmClient.getParser();
  const clientGl = gl === 'ZZ' ? 'US' : gl;
  const json = await ytmClient.callWebRemix('browse', { browseId }, { hl, gl: clientGl });
  return parser.parseArtistResponse(json, browseId);
});

ipcMain.handle('brio:ytm-album', async (_event, { browseId, hl = 'en', gl = 'US' } = {}) => {
  if (!browseId) throw new Error('browseId is required');
  const parser = await ytmClient.getParser();
  const clientGl = gl === 'ZZ' ? 'US' : gl;
  const json = await ytmClient.callWebRemix('browse', { browseId }, { hl, gl: clientGl });
  return parser.parseAlbumResponse(json, browseId);
});

ipcMain.handle('brio:ytm-mood', async (_event, { params, hl = 'en', gl = 'US' } = {}) => {
  if (!params) throw new Error('params is required');
  const parser = await ytmClient.getParser();
  const clientGl = gl === 'ZZ' ? 'US' : gl;
  const json = await ytmClient.callWebRemix(
    'browse',
    { browseId: 'FEmusic_moods_and_genres_category', params },
    { hl, gl: clientGl },
  );
  return parser.parseMoodResponse(json);
});

ipcMain.handle('brio:ytm-video-counterpart', async (_event, payload) => {
  const videoId = typeof payload === 'string' ? payload : payload?.videoId;
  const title = typeof payload === 'object' ? payload?.title : '';
  const artist = typeof payload === 'object' ? payload?.artist : '';
  const durationSec = typeof payload === 'object' ? Number(payload?.durationSec || 0) : 0;
  if (!videoId) return [];
  const parser = await ytmClient.getParser();
  const candidates = [];
  const addId = (id) => {
    if (id && id !== videoId && !candidates.includes(id)) candidates.push(id);
  };

  try {
    const json = await ytmClient.callWebRemix('next', {
      videoId,
      isAudioOnly: true,
      enablePersistentPlaylistPanel: true,
    });
    addId(parser.parseNextVideoCounterpart(json));
  } catch {
    // Fall through to YTM Videos tab search
  }
  if (title) {
    try {
      const q = `${title} ${String(artist || '').split(',')[0]}`.trim();
      const searchJson = await ytmClient.callWebRemix('search', {
        query: q,
        params: 'EgWKAQIQAWoKEAkQChADEAUQBA%3D%3D',
      });
      const ids = parser.parseSearchVideoCandidates(searchJson, title, durationSec);
      ids.forEach(addId);
    } catch {
      // Ignore search failure
    }
  }
  return candidates;
});

function getDeviceSettingsPath() {
  return path.join(app.getPath('userData'), 'device-settings.json');
}

ipcMain.handle('brio:get-device-settings', () => {
  try {
    const p = getDeviceSettingsPath();
    if (!fs.existsSync(p)) return {};
    return JSON.parse(fs.readFileSync(p, 'utf8')) || {};
  } catch {
    return {};
  }
});

ipcMain.handle('brio:save-device-settings', (_event, nextSettings) => {
  try {
    const p = getDeviceSettingsPath();
    const current = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
    const merged = { ...current, ...(nextSettings || {}) };
    fs.writeFileSync(p, JSON.stringify(merged, null, 2));
    return merged;
  } catch {
    return null;
  }
});

ipcMain.handle('brio:ytm-subscribe', async (_event, { channelId, subscribe = true } = {}) => {
  if (!channelId) throw new Error('channelId is required');
  const endpoint = subscribe ? 'subscription/subscribe' : 'subscription/unsubscribe';
  await ytmClient.callWebRemix(endpoint, { channelIds: [channelId] });
  return { subscribed: Boolean(subscribe) };
});

ipcMain.handle('brio:ytm-playlists', async () => {
  if (!ytmClient.loadSavedSession()) return [];
  const parser = await ytmClient.getParser();
  const json = await ytmClient.callWebRemix('browse', { browseId: 'FEmusic_liked_playlists' });
  return parser.parseUserPlaylistsResponse(json);
});

ipcMain.handle('brio:ytm-playlist-detail', async (_event, browseId) => {
  if (!browseId) throw new Error('browseId is required');
  const normalized = browseId.startsWith('VL') || browseId === 'LM' ? browseId : `VL${browseId}`;
  const parser = await ytmClient.getParser();
  const json = await ytmClient.callWebRemix('browse', { browseId: normalized });
  return parser.parseAlbumResponse(json, normalized);
});

ipcMain.handle('brio:ytm-playlist-create', async (_event, { title, privacyStatus = 'PRIVATE' } = {}) => {
  if (!title?.trim()) throw new Error('Playlist title is required');
  const res = await ytmClient.callWebRemix('playlist/create', {
    title: title.trim(),
    description: '',
    privacyStatus,
  });
  return { playlistId: res?.playlistId || null };
});

ipcMain.handle('brio:ytm-playlist-add', async (_event, { playlistId, videoId } = {}) => {
  if (!playlistId || !videoId) throw new Error('playlistId and videoId are required');
  await ytmClient.callWebRemix('browse/edit_playlist', {
    playlistId,
    actions: [{ action: 'ACTION_ADD_VIDEO', addedVideoId: videoId }],
  });
  return { ok: true };
});

ipcMain.handle('brio:ytm-playlist-remove', async (_event, { playlistId, videoId, setVideoId } = {}) => {
  if (!playlistId || !videoId) throw new Error('playlistId and videoId are required');
  const action = setVideoId
    ? { action: 'ACTION_REMOVE_VIDEO', removedVideoId: videoId, setVideoId }
    : { action: 'ACTION_REMOVE_VIDEO_BY_VIDEO_ID', removedVideoId: videoId };
  await ytmClient.callWebRemix('browse/edit_playlist', { playlistId, actions: [action] });
  return { ok: true };
});

ipcMain.on('brio:update-tray-title', (_event, title) => {
  if (tray && title) tray.setToolTip(`Brio — ${title}`);
});

ipcMain.on('brio:update-tray', async (_event, payload) => {
  if (!tray) return;
  const title = payload?.title || 'Brio';
  tray.setToolTip(`Brio — ${title}`);
  const artworkUrl = payload?.artworkUrl;
  if (!artworkUrl) return;
  try {
    const res = await fetch(artworkUrl);
    if (!res.ok) return;
    const buf = Buffer.from(await res.arrayBuffer());
    const img = nativeImage.createFromBuffer(buf).resize({ width: 16, height: 16 });
    if (!img.isEmpty()) tray.setImage(img);
  } catch {
    // Keep existing tray icon if artwork fetch fails offline
  }
});

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) return;
  await createWindow();
  createTray();
  initializeAutoUpdater();
});

app.on('before-quit', () => {
  staticServer?.close();
  streamProxyServer?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
