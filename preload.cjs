const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mcp2web", {
  connect: (serverConfig) => ipcRenderer.invoke("mcp:connect", serverConfig),
  disconnect: () => ipcRenderer.invoke("mcp:disconnect"),
  listResources: () => ipcRenderer.invoke("mcp:list-resources"),
  readResource: (uri) => ipcRenderer.invoke("mcp:read-resource", uri),
  listTools: () => ipcRenderer.invoke("mcp:list-tools"),
  callTool: (name, args) => ipcRenderer.invoke("mcp:call-tool", name, args),

  // History
  searchHistory: (query) => ipcRenderer.invoke("mcp:history-search", query),
  getServers: () => ipcRenderer.invoke("mcp:history-servers"),
  clearHistory: () => ipcRenderer.invoke("mcp:history-clear"),
});
