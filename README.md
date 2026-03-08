# mcp2web Browser — Electron App

An Electron mini-browser that connects to mcp2web-compliant MCP servers and renders their HTML content.

## Setup

```bash
npm install
npm run build
```

## Usage

```bash
npm start       # launch the browser
npm run dev     # build + launch
```

On launch, the browser auto-connects to the demo server configured in `src/main/config.ts`.

## Features

- **Address bar** — navigate to any `mcp2web://` URI
- **Resource sidebar** — lists all resources and tools from the connected server
- **Content rendering** — HTML pages rendered in a sandboxed iframe
- **Link interception** — `mcp2web://` links trigger resource reads
- **Form handling** — `mcp2web-tool://` form actions trigger tool calls
- **Connection management** — connect/disconnect from MCP servers

## File Structure

```
app/
├── package.json
├── tsconfig.json
├── preload.cjs                  # Preload script (CommonJS, exposes IPC bridge)
└── src/
    ├── main/
    │   ├── main.ts              # Electron main process + IPC handlers
    │   ├── mcp-manager.ts       # MCP client connection manager
    │   └── config.ts            # Server configuration
    └── renderer/
        ├── index.html           # Browser chrome UI
        ├── renderer.js          # Navigation logic + iframe bridge
        └── styles.css           # Dark theme styles
```

## How It Works

### Connection

The main process spawns the MCP server as a child process and communicates via stdio using `StdioClientTransport` from the MCP SDK. The `McpManager` class wraps all MCP operations (listResources, readResource, listTools, callTool).

### Rendering

HTML content from MCP resources is loaded into an iframe using `srcdoc`. A bridge script is prepended to all HTML that intercepts:

- **Links** — clicks on `<a href="mcp2web://...">` send a `postMessage` to the parent window, which triggers a resource read
- **Forms** — submissions of `<form action="mcp2web-tool://...">` collect form data and send a `postMessage`, which triggers a tool call

### Security

The iframe sandbox is set to `allow-scripts allow-forms` but **not** `allow-same-origin`, preventing content from escaping the sandbox or accessing the parent window directly.

### IPC

The preload script (`preload.cjs`) exposes a `window.mcp2web` API via `contextBridge`, mapping renderer calls to `ipcRenderer.invoke()` channels handled in the main process.

## Connecting to a Different Server

Edit `src/main/config.ts` to add or change server configurations:

```typescript
export const defaultServers: ServerConfig[] = [
  {
    name: "my-server",
    command: "node",
    args: ["dist/server.js"],
    cwd: "../path-to-server"
  }
];
```

Rebuild with `npm run build` after changes.
