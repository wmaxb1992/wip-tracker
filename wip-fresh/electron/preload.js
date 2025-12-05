// Preload script for Electron
// This runs in the renderer process before the web page loads

const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Platform info
  platform: process.platform,
  
  // App version
  getVersion: () => ipcRenderer.invoke('get-version'),
  
  // File system operations (if needed in future)
  // saveFile: (data) => ipcRenderer.invoke('save-file', data),
  // openFile: () => ipcRenderer.invoke('open-file'),
});

// Log that preload script has loaded
console.log('WIP Tracker Electron preload script loaded');

