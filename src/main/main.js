const { app, BrowserWindow, ipcMain, webContents } = require('electron');
const path = require('path');
const CDPContextBridge = require('./cdp-context-bridge');
const VSCodeServerManager = require('./vscode-server-manager');
const GoogleAuthManager = require('./google-auth-manager');

class BroCodiumApp {
  constructor() {
    this.mainWindow = null;
    this.cdpBridge = new CDPContextBridge();
    this.vscodeManager = new VSCodeServerManager();
    this.googleAuth = new GoogleAuthManager();
  }

  async init() {
    await app.whenReady();
    
    // Start local VSCodium server process (or fallback URL)
    const vscodeUrl = await this.vscodeManager.startServer(process.cwd());

    this.createMainWindow(vscodeUrl);
    this.setupGlobalDevToolsAutoOpen();
    this.setupIPCHandlers();

    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        this.vscodeManager.stopServer();
        app.quit();
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        this.createMainWindow(vscodeUrl);
      }
    });
  }

  createMainWindow(vscodeUrl) {
    this.mainWindow = new BrowserWindow({
      width: 1600,
      height: 1000,
      minWidth: 1024,
      minHeight: 600,
      title: 'BroCodium | AI Developer Browser',
      titleBarStyle: 'hiddenInset',
      backgroundColor: '#0f172a',
      webPreferences: {
        preload: path.join(__dirname, '../preload/preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: true, // Enables <webview> tags for Browser Pane A and VSCodium Pane B
        devTools: true
      }
    });

    // Pass VSCodium URL to renderer
    this.mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'), {
      query: { vscodeUrl }
    });

    // Auto-open DevTools for the main window if requested (e.g. for debugging app shell)
    // this.mainWindow.webContents.openDevTools({ mode: 'detach' });

    this.mainWindow.on('closed', () => {
      this.mainWindow = null;
    });
  }

  /**
   * REQUIREMENT 1: Developer Tools MUST be configured to open automatically
   * on every new tab, webview, or popup window.
   */
  setupGlobalDevToolsAutoOpen() {
    // 1. Listen for new webviews attached in the renderer (Pane A browser tabs)
    app.on('web-contents-created', (event, contents) => {
      const type = contents.getType();
      
      // Auto-open DevTools for webviews (Browser tabs) or newly created windows
      if (type === 'webview' || type === 'window') {
        contents.on('did-attach-webview', () => {
          console.log('[BroCodium Engine] Webview attached. Auto-launching DevTools...');
          contents.openDevTools({ mode: 'right' });
        });

        // Fallback for direct navigation or created popup windows
        contents.on('did-finish-load', () => {
          if (!contents.isDevToolsOpened()) {
            console.log('[BroCodium Engine] Auto-opening DevTools for WebContents:', contents.id);
            contents.openDevTools({ mode: 'right' });
          }
        });

        // Initialize Chrome DevTools Protocol debugging session for AI Context Engine
        this.cdpBridge.registerWebContents(contents);
      }
    });
  }

  setupIPCHandlers() {
    // IPC: Capture Active DOM Context from active WebContents
    ipcMain.handle('brocodium:get-dom-context', async (event, { webContentsId }) => {
      return await this.cdpBridge.captureDOMContext(webContentsId);
    });

    // IPC: Execute Debugger action in active Browser pane
    ipcMain.handle('brocodium:eval-in-browser', async (event, { webContentsId, script }) => {
      return await this.cdpBridge.evaluateScript(webContentsId, script);
    });

    // IPC: Capture Screenshot for AI Visual Context
    ipcMain.handle('brocodium:capture-page', async (event, { webContentsId }) => {
      return await this.cdpBridge.captureScreenshot(webContentsId);
    });

    // IPC: Google & Antigravity Auto Sign-In OAuth Handler
    ipcMain.handle('brocodium:google-login', async () => {
      try {
        const authData = await this.googleAuth.startGoogleLogin();
        return authData;
      } catch (err) {
        return { success: false, error: err.message };
      }
    });

    // IPC: Read / Write workspace code files for Pane B & AI Assistant
    ipcMain.handle('brocodium:read-file', async (event, filePath) => {
      const fs = require('fs').promises;
      try {
        const fullPath = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
        const data = await fs.readFile(fullPath, 'utf-8');
        return { success: true, content: data };
      } catch (err) {
        return { success: false, error: err.message };
      }
    });

    ipcMain.handle('brocodium:write-file', async (event, { filePath, content }) => {
      const fs = require('fs').promises;
      try {
        const fullPath = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, content, 'utf-8');
        return { success: true };
      } catch (err) {
        return { success: false, error: err.message };
      }
    });
  }
}

const broCodium = new BroCodiumApp();
broCodium.init().catch(err => {
  console.error('[BroCodium Fatal Error]:', err);
});
