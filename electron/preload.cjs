const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brioDesktop', {
  syncPlaylist: (playlistId) => ipcRenderer.invoke('brio:sync-playlist', playlistId),
  resolveStreamUrl: (videoId) => ipcRenderer.invoke('brio:resolve-stream', videoId),
  updateTrayTitle: (title) => ipcRenderer.send('brio:update-tray-title', title),
});
