const path = require('node:path');
const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage } = require('electron');

let mainWindow = null;
let tray = null;
let innertubeClient = null;

async function getInnertube() {
  if (innertubeClient) return innertubeClient;
  const { Innertube, Platform } = await import('youtubei.js');

  // Required by youtubei.js to decipher player rolling-cipher signatures
  Platform.shim.eval = async (data) => new Function(data.output)();
  innertubeClient = await Innertube.create();
  return innertubeClient;
}

function createWindow() {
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
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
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
      {
        label: 'Quit',
        click: () => {
          app.isQuiting = true;
          app.quit();
        },
      },
    ])
  );
  tray.on('click', () => mainWindow?.show());
}

ipcMain.handle('brio:sync-playlist', async (_event, playlistId) => {
  if (!playlistId) throw new Error('Playlist ID is required');
  const yt = await getInnertube();
  const playlist = await yt.music.getPlaylist(playlistId);
  return (playlist.items || []).map((item) => ({
    videoId: item.id,
    title: item.title || 'Unknown Title',
    artist: item.artists?.map((a) => a.name).join(', ') || 'Unknown Artist',
    durationSec: item.duration?.seconds || 0,
    artworkUrl: item.thumbnails?.[0]?.url || '',
    isDeadLink: false,
  }));
});

ipcMain.handle('brio:resolve-stream', async (_event, videoId) => {
  if (!videoId) throw new Error('videoId is required');
  const yt = await getInnertube();
  const info = await yt.getBasicInfo(videoId);
  const format = info.chooseFormat({ type: 'audio', quality: 'best' });
  const url = format?.decipher(yt.session.player);
  if (!url) throw new Error('Could not resolve audio stream');
  return { url, expiresInSec: 21600 };
});

ipcMain.on('brio:update-tray-title', (_event, title) => {
  if (tray && title) tray.setToolTip(`Brio — ${title}`);
});

app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
