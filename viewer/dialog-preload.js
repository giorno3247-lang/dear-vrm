const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dialogApi', {
  result: (index, checkboxChecked = false) => ipcRenderer.send('dialog:result', { index, checkboxChecked: !!checkboxChecked }),
});
