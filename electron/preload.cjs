const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('brioDesktop', {
  syncPlaylist: (playlistId) => ipcRenderer.invoke('brio:sync-playlist', playlistId),
  searchTracks: (query, limit) => ipcRenderer.invoke('brio:search-tracks', query, limit),
  searchPlaylists: (query, limit) => ipcRenderer.invoke('brio:search-playlists', query, limit),
  searchVideoForTrack: (track) => ipcRenderer.invoke('brio:search-video-for-track', track),
  resolveStreamUrl: (videoId) => ipcRenderer.invoke('brio:resolve-stream', videoId),
  getYtmStatus: () => ipcRenderer.invoke('brio:ytm-status'),
  connectYtm: () => ipcRenderer.invoke('brio:ytm-connect'),
  disconnectYtm: () => ipcRenderer.invoke('brio:ytm-disconnect'),
  fetchYtmHome: (opts) => ipcRenderer.invoke('brio:ytm-home', opts),
  fetchYtmExplore: (opts) => ipcRenderer.invoke('brio:ytm-explore', opts),
  fetchYtmArtist: (opts) => ipcRenderer.invoke('brio:ytm-artist', opts),
  fetchYtmAlbum: (opts) => ipcRenderer.invoke('brio:ytm-album', opts),
  fetchYtmMood: (opts) => ipcRenderer.invoke('brio:ytm-mood', opts),
  searchYtmArtistId: (query) => ipcRenderer.invoke('brio:ytm-search-artist', query),
  fetchYtmVideoCounterpart: (videoId) => ipcRenderer.invoke('brio:ytm-video-counterpart', videoId),
  toggleYtmSubscribe: (opts) => ipcRenderer.invoke('brio:ytm-subscribe', opts),
  fetchYtmPlaylists: () => ipcRenderer.invoke('brio:ytm-playlists'),
  fetchYtmPlaylistDetail: (browseId) => ipcRenderer.invoke('brio:ytm-playlist-detail', browseId),
  createYtmPlaylist: (opts) => ipcRenderer.invoke('brio:ytm-playlist-create', opts),
  addToYtmPlaylist: (opts) => ipcRenderer.invoke('brio:ytm-playlist-add', opts),
  removeFromYtmPlaylist: (opts) => ipcRenderer.invoke('brio:ytm-playlist-remove', opts),
  getDeviceSettings: () => ipcRenderer.invoke('brio:get-device-settings'),
  saveDeviceSettings: (settings) => ipcRenderer.invoke('brio:save-device-settings', settings),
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
