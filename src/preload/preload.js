const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('broCodiumAPI', {
  // DOM & Browser Context for AI Layer
  getDOMContext: (webContentsId) => ipcRenderer.invoke('brocodium:get-dom-context', { webContentsId }),
  evalInBrowser: (webContentsId, script) => ipcRenderer.invoke('brocodium:eval-in-browser', { webContentsId, script }),
  capturePage: (webContentsId) => ipcRenderer.invoke('brocodium:capture-page', { webContentsId }),

  // Codebase File Read / Write for AI Layer & Pane B
  readFile: (filePath) => ipcRenderer.invoke('brocodium:read-file', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('brocodium:write-file', { filePath, content }),

  // Google OAuth Auto Sign-In
  googleLogin: () => ipcRenderer.invoke('brocodium:google-login'),

  // Event Listeners
  onWebviewAttached: (callback) => {
    ipcRenderer.on('brocodium:webview-attached', (event, data) => callback(data));
  }
});
