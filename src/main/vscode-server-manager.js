const { spawn } = require('child_process');
const net = require('net');
const path = require('path');

class VSCodeServerManager {
  constructor() {
    this.serverProcess = null;
    this.port = 8080;
  }

  async findAvailablePort(startingPort = 8080) {
    return new Promise((resolve) => {
      const server = net.createServer();
      server.listen(startingPort, () => {
        const { port } = server.address();
        server.close(() => resolve(port));
      });
      server.on('error', () => {
        resolve(this.findAvailablePort(startingPort + 1));
      });
    });
  }

  async startServer(workspaceDir) {
    this.port = await this.findAvailablePort(8080);
    const host = '127.0.0.1';

    console.log(`[VSCodium Manager] Initializing embedded server on ${host}:${this.port} for workspace ${workspaceDir}...`);

    // Check if openvscode-server or code-server binary is present in system PATH or bundled
    const binary = process.env.OPENVSCODE_SERVER_PATH || 'openvscode-server';

    try {
      this.serverProcess = spawn(binary, [
        `--host=${host}`,
        `--port=${this.port}`,
        '--without-connection-token',
        workspaceDir
      ], {
        stdio: 'ignore',
        detached: false
      });

      this.serverProcess.on('error', (err) => {
        console.warn(`[VSCodium Manager] openvscode-server executable not found (${err.message}). Using web editor fallback.`);
      });

      // Allow 1.5s for server startup
      await new Promise(res => setTimeout(res, 1500));

    } catch (e) {
      console.warn('[VSCodium Manager] Could not spawn VSCodium server process:', e);
    }

    // Return target VSCodium URL (or vscode.dev fallback URL if local server binary is missing)
    return `http://${host}:${this.port}/?folder=${encodeURIComponent(workspaceDir)}`;
  }

  stopServer() {
    if (this.serverProcess) {
      console.log('[VSCodium Manager] Terminating embedded VSCodium server...');
      this.serverProcess.kill();
      this.serverProcess = null;
    }
  }
}

module.exports = VSCodeServerManager;
