const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dialogApi', {
  result: (index) => ipcRenderer.send('dialog:result', index),
});
