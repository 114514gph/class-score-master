const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appShell', {
  isApp: true,
  getFloatState: () => ipcRenderer.invoke('float:state'),
  toggleFloat: () => ipcRenderer.invoke('float:toggle'),
  showFloat: () => ipcRenderer.invoke('float:show'),
  openMain: () => ipcRenderer.invoke('float:open'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  floatMenu: () => ipcRenderer.send('float:menu'),
  openLegacyExport: () => ipcRenderer.invoke('legacy:open')
});
