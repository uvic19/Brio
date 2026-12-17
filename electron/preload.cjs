const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brioDesktop', {
  syncPlaylist: (playlistId) => ipcRenderer.invoke('brio:sync-playlist', playlistId),
  searchTracks: (query) => ipcRenderer.invoke('brio:search-tracks', query),
  resolveStreamUrl: (videoId) => ipcRenderer.invoke('brio:resolve-stream', videoId),
  signInViaBrowser: () => ipcRenderer.invoke('brio:oauth-browser'),
  windowAction: (action) => ipcRenderer.send('brio:window-action', action),
  updateTrayTitle: (title) => ipcRenderer.send('brio:update-tray-title', title),
  updateTray: (payload) => ipcRenderer.send('brio:update-tray', payload),
  onTrayAction: (callback) => {
    const handler = (_event, action) => callback?.(action);
    ipcRenderer.on('brio:tray-action', handler);
    return () => ipcRenderer.removeListener('brio:tray-action', handler);
  },
});
