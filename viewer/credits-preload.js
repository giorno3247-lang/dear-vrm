const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('creditsApi', {
  openLicenses: () => ipcRenderer.invoke('credits:open-licenses'),
});
