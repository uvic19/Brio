const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brioDesktop', {
  syncPlaylist: (playlistId) => ipcRenderer.invoke('brio:sync-playlist', playlistId),
  searchTracks: (query, limit) => ipcRenderer.invoke('brio:search-tracks', query, limit),
  searchPlaylists: (query, limit) => ipcRenderer.invoke('brio:search-playlists', query, limit),
  searchVideoForTrack: (track) => ipcRenderer.invoke('brio:search-video-for-track', track),
  resolveStreamUrl: (videoId) => ipcRenderer.invoke('brio:resolve-stream', videoId),
  checkForUpdates: () => ipcRenderer.invoke('brio:check-updates'),
  installUpdate: () => ipcRenderer.invoke('brio:install-update'),
  signInViaBrowser: () => ipcRenderer.invoke('brio:oauth-browser'),
  windowAction: (action) => ipcRenderer.send('brio:window-action', action),
  updateTrayTitle: (title) => ipcRenderer.send('brio:update-tray-title', title),
  updateTray: (payload) => ipcRenderer.send('brio:update-tray', payload),
  onTrayAction: (callback) => {
    const handler = (_event, action) => callback?.(action);
    ipcRenderer.on('brio:tray-action', handler);
    return () => ipcRenderer.removeListener('brio:tray-action', handler);
  },
  onUpdateStatus: (callback) => {
    const handler = (_event, status) => callback?.(status);
    ipcRenderer.on('brio:update-status', handler);
    return () => ipcRenderer.removeListener('brio:update-status', handler);
  },
});
