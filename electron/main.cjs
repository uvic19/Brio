const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage } = require('electron');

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
let innertubeClient = null;
let playlistServerModule = null;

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

  return new Promise((resolve) => {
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
    staticServer.listen(41731, '127.0.0.1', () => resolve(41731));
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 390,
    minHeight: 680,
    backgroundColor: '#000000',
    icon: path.join(__dirname, '../public/brio-icon-dark.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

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

ipcMain.handle('brio:sync-playlist', async (_event, playlistId) => {
  const { fetchYouTubePlaylistTracks } = await getPlaylistServer();
  return fetchYouTubePlaylistTracks(playlistId);
});

ipcMain.handle('brio:search-tracks', async (_event, query) => {
  const { searchYouTubeTracks } = await getPlaylistServer();
  return searchYouTubeTracks(query);
});

ipcMain.handle('brio:resolve-stream', async (_event, videoId) => {
  if (!videoId) throw new Error('videoId is required');
  const yt = await getInnertube();
  const info = await yt.getBasicInfo(videoId);
  const format = info.chooseFormat({ type: 'audio', quality: 'best' });
  if (!format) throw new Error('No audio format found');
  const url = format.has_cipher
    ? await format.decipher(yt.session.player)
    : format.url || (await format.decipher(yt.session.player));
  if (!url) throw new Error('Could not resolve audio stream');
  return { url, expiresInSec: 21600 };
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
  await createWindow();
  createTray();
});

app.on('before-quit', () => {
  staticServer?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
