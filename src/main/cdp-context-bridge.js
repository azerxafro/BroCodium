const { webContents } = require('electron');

/**
 * CDPContextBridge manages Chrome DevTools Protocol (CDP) debugging sessions
 * for active webviews, allowing the AI layer to extract full DOM trees, CSS metrics,
 * console logs, network activity, and DOM mutations.
 */
class CDPContextBridge {
  constructor() {
    this.sessions = new Map(); // webContentsId -> debugger session
  }

  registerWebContents(contents) {
    const id = contents.id;
    if (this.sessions.has(id)) return;

    try {
      if (!contents.debugger.isAttached()) {
        contents.debugger.attach('1.3');
        console.log(`[CDP Context Bridge] Attached debugger to WebContents ID ${id}`);

        // Enable DOM, Page, and Runtime domains
        contents.debugger.sendCommand('DOM.enable');
        contents.debugger.sendCommand('Page.enable');
        contents.debugger.sendCommand('Runtime.enable');
        contents.debugger.sendCommand('Console.enable');

        this.sessions.set(id, {
          contents,
          logs: [],
          networkRequests: []
        });

        // Listen for console logs and errors
        contents.debugger.on('message', (event, method, params) => {
          if (method === 'Console.messageAdded') {
            const session = this.sessions.get(id);
            if (session) {
              session.logs.push(params.message);
              if (session.logs.length > 100) session.logs.shift(); // Keep last 100 logs
            }
          }
        });

        contents.on('destroyed', () => {
          this.sessions.delete(id);
        });
      }
    } catch (err) {
      console.warn(`[CDP Context Bridge] Could not attach debugger to WebContents ${id}:`, err.message);
    }
  }

  /**
   * Captures the full active DOM hierarchy, URL, title, and recent console logs
   */
  async captureDOMContext(webContentsId) {
    const targetContents = webContentsId 
      ? webContents.fromId(webContentsId) 
      : Array.from(this.sessions.values())[0]?.contents;

    if (!targetContents) {
      return { success: false, error: 'No active webview target found' };
    }

    try {
      // Fetch document root via CDP
      const doc = await targetContents.debugger.sendCommand('DOM.getDocument', { depth: -1, pierce: true });
      const outerHTML = await targetContents.debugger.sendCommand('DOM.getOuterHTML', { nodeId: doc.root.nodeId });
      
      const session = this.sessions.get(targetContents.id);
      
      return {
        success: true,
        url: targetContents.getURL(),
        title: targetContents.getTitle(),
        outerHTML: outerHTML.outerHTML,
        recentConsoleLogs: session ? session.logs : []
      };
    } catch (err) {
      // Fallback via webContents executeJavaScript if CDP attach fails
      try {
        const html = await targetContents.executeJavaScript('document.documentElement.outerHTML');
        return {
          success: true,
          url: targetContents.getURL(),
          title: targetContents.getTitle(),
          outerHTML: html,
          recentConsoleLogs: []
        };
      } catch (fallbackErr) {
        return { success: false, error: fallbackErr.message };
      }
    }
  }

  /**
   * Evaluates JavaScript script inside the targeted browser tab
   */
  async evaluateScript(webContentsId, script) {
    const targetContents = webContentsId ? webContents.fromId(webContentsId) : null;
    if (!targetContents) return { success: false, error: 'Target webview not found' };

    try {
      const result = await targetContents.executeJavaScript(script);
      return { success: true, result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  /**
   * Captures high-res PNG screenshot buffer for AI visual reasoning
   */
  async captureScreenshot(webContentsId) {
    const targetContents = webContentsId ? webContents.fromId(webContentsId) : null;
    if (!targetContents) return { success: false, error: 'Target webview not found' };

    try {
      const image = await targetContents.capturePage();
      return { success: true, dataUrl: image.toDataURL() };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = CDPContextBridge;
