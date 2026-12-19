const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viewerConfig', {
  onResetCamera: (callback) => ipcRenderer.on('camera:reset', callback),
  onSaveCamera: (callback) => ipcRenderer.on('camera:save', callback),
  onInitCamera: (callback) => ipcRenderer.on('camera:init', callback),
  quickMenu: () => ipcRenderer.send('avatar:quick-menu'),
  moveWindow: (dx, dy) => ipcRenderer.send('window:move-by', dx, dy),
  chat: (messages) => ipcRenderer.invoke('chat:send', messages),
  summarize: (messages) => ipcRenderer.invoke('chat:summarize', messages),
  speak: (text) => ipcRenderer.invoke('tts:speak', text),
  fureaiAudio: (index) => ipcRenderer.invoke('tts:fureai', index),
  transcribe: (base64, mimeType) => ipcRenderer.invoke('stt:transcribe', base64, mimeType),
  // Settings / tray integration
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  pickFont: () => ipcRenderer.invoke('settings:pick-font'),
  pickVrm: () => ipcRenderer.invoke('settings:pick-vrm'),
  pickGameExe: () => ipcRenderer.invoke('settings:pick-game-exe'),
  listModels: () => ipcRenderer.invoke('models:list'),
  onSettingsChanged: (callback) => ipcRenderer.on('settings:changed', (_e, s) => callback(s)),
  onCursor: (cb) => ipcRenderer.on('cursor:pos', (_e, p) => cb(p)),
  onChatFocus: (callback) => ipcRenderer.on('chat:focus', callback),
  onResetSummary: (callback) => ipcRenderer.on('conversation:reset-summary', callback),
  onResetFull: (callback) => ipcRenderer.on('conversation:reset-full', callback),
});
