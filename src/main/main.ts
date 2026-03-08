import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import { fileURLToPath } from "url";
import { McpManager } from "./mcp-manager.js";
import { defaultServers } from "./config.js";
import {
  recordServerConnection,
  recordVisit,
  getServers,
  searchHistory,
  clearHistory,
} from "./history.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mcpManager = new McpManager();

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "../../preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.loadFile(path.join(__dirname, "../renderer/index.html"));

  return win;
}

function registerIpcHandlers(): void {
  ipcMain.handle("mcp:connect", async (_event, serverConfig?: { name: string; command: string; args: string[]; cwd?: string }) => {
    const config = serverConfig || defaultServers[0];
    await mcpManager.connect(config);
    recordServerConnection(config.name, config.command, config.args, config.cwd);
    return { success: true };
  });

  ipcMain.handle("mcp:disconnect", async () => {
    await mcpManager.disconnect();
    return { success: true };
  });

  ipcMain.handle("mcp:list-resources", async () => {
    return await mcpManager.listResources();
  });

  ipcMain.handle("mcp:read-resource", async (_event, uri: string) => {
    const result = await mcpManager.readResource(uri);
    recordVisit(uri);
    return result;
  });

  ipcMain.handle("mcp:list-tools", async () => {
    return await mcpManager.listTools();
  });

  ipcMain.handle("mcp:call-tool", async (_event, name: string, args: Record<string, unknown>) => {
    return await mcpManager.callTool(name, args);
  });

  // History
  ipcMain.handle("mcp:history-search", async (_event, query: string) => {
    return searchHistory(query);
  });

  ipcMain.handle("mcp:history-servers", async () => {
    return getServers();
  });

  ipcMain.handle("mcp:history-clear", async () => {
    clearHistory();
    return { success: true };
  });
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  const win = createWindow();

  // Connection is initiated by the renderer's auto-connect call.

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", async () => {
  await mcpManager.disconnect();
  if (process.platform !== "darwin") {
    app.quit();
  }
});
