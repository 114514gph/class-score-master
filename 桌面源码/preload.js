const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appShell', {
  isApp: true,
  getFloatState: () => ipcRenderer.invoke('float:state'),
  toggleFloat: () => ipcRenderer.invoke('float:toggle'),
  showFloat: () => ipcRenderer.invoke('float:show'),
  openMain: () => ipcRenderer.invoke('float:open'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  floatMenu: () => ipcRenderer.send('float:menu'),
  setFloatZoom: (zoom) => ipcRenderer.invoke('float:zoom', zoom),
  setFloatAppearance: (opts) => ipcRenderer.invoke('float:appearance', opts || {}),
  getAutoStart: () => ipcRenderer.invoke('autostart:get'),
  setAutoStart: (on) => ipcRenderer.invoke('autostart:set', !!on),
  openLegacyExport: () => ipcRenderer.invoke('legacy:open'),
  legacyInfo: () => ipcRenderer.invoke('legacy:info'),
  readLegacyState: () => ipcRenderer.sendSync('legacy:state-sync'),
  consumeLegacyState: () => ipcRenderer.invoke('legacy:state-consume'),
  legacyPickDir: () => ipcRenderer.invoke('legacy:pick-dir'),
  importLegacyDir: (dir) => ipcRenderer.invoke('legacy:import-dir', dir),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),

  appInfo: () => ipcRenderer.invoke('app:info'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),

  netAccelStatus: () => ipcRenderer.invoke('net:accel-status'),
  netAccelSet: (on) => ipcRenderer.invoke('net:accel-set', !!on),

  checkUpdate: (opts) => ipcRenderer.invoke('update:check', opts || {}),
  updateStatus: () => ipcRenderer.invoke('update:status'),
  onUpdateStatus: (fn) => {
    const handler = (e, s) => fn(s);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },

  voiceCacheGet: (key) => ipcRenderer.invoke('voice:cache-get', key),
  voiceCachePut: (key, data) => ipcRenderer.invoke('voice:cache-put', key, data),
  voiceCacheInfo: () => ipcRenderer.invoke('voice:cache-info'),
  voiceCacheClear: () => ipcRenderer.invoke('voice:cache-clear'),
  voiceDiskCheck: (need) => ipcRenderer.invoke('voice:disk-check', need),
  netDownload: (url) => ipcRenderer.invoke('net:download', url),
  localTtsList: () => ipcRenderer.invoke('localtts:list'),
  localTtsStatus: (id) => ipcRenderer.invoke('localtts:status', id),
  localTtsPrepare: (id) => ipcRenderer.invoke('localtts:prepare', id),
  localTtsSpeak: (id, text, speed, sid) => ipcRenderer.invoke('localtts:speak', id, text, speed, sid),
  localTtsClear: (id) => ipcRenderer.invoke('localtts:clear', id),
  onLocalTtsProgress: (cb) => ipcRenderer.on('localtts:progress', (e, p) => cb(p))
});
