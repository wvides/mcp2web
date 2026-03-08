import { app } from "electron";
import fs from "fs";
import path from "path";

export interface HistoryEntry {
  uri: string;
  title?: string;
  lastVisited: number;
  visitCount: number;
}

export interface ServerHistory {
  serverName: string;
  command: string;
  args: string[];
  cwd?: string;
  lastConnected: number;
  entries: HistoryEntry[];
}

interface HistoryStore {
  servers: ServerHistory[];
}

const HISTORY_FILE = "mcp2web-history.json";
const MAX_ENTRIES = 200;

let _historyPath: string | null = null;
function getHistoryPath(): string {
  if (!_historyPath) {
    _historyPath = path.join(app.getPath("userData"), HISTORY_FILE);
  }
  return _historyPath;
}

function readStore(): HistoryStore {
  try {
    const raw = fs.readFileSync(getHistoryPath(), "utf-8");
    return JSON.parse(raw) as HistoryStore;
  } catch {
    return { servers: [] };
  }
}

function writeStore(store: HistoryStore): void {
  const historyPath = getHistoryPath();
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.writeFileSync(historyPath, JSON.stringify(store, null, 2), "utf-8");
}

export function recordServerConnection(
  serverName: string,
  command: string,
  args: string[],
  cwd?: string
): void {
  const store = readStore();
  let server = store.servers.find((s) => s.serverName === serverName);
  if (!server) {
    server = {
      serverName,
      command,
      args,
      cwd,
      lastConnected: Date.now(),
      entries: [],
    };
    store.servers.push(server);
  } else {
    server.lastConnected = Date.now();
    server.command = command;
    server.args = args;
    server.cwd = cwd;
  }
  writeStore(store);
}

export function recordVisit(uri: string, title?: string): void {
  const store = readStore();
  // Find which server this URI belongs to by matching the server name in the URI
  const match = uri.match(/^mcp2web:\/\/([^/]+)/);
  if (!match) return;
  const serverName = match[1];

  let server = store.servers.find((s) => s.serverName === serverName);
  if (!server) {
    server = {
      serverName,
      command: "",
      args: [],
      lastConnected: Date.now(),
      entries: [],
    };
    store.servers.push(server);
  }

  const existing = server.entries.find((e) => e.uri === uri);
  if (existing) {
    existing.lastVisited = Date.now();
    existing.visitCount++;
    if (title) existing.title = title;
  } else {
    server.entries.push({
      uri,
      title,
      lastVisited: Date.now(),
      visitCount: 1,
    });
  }

  // Trim old entries
  if (server.entries.length > MAX_ENTRIES) {
    server.entries.sort((a, b) => b.lastVisited - a.lastVisited);
    server.entries = server.entries.slice(0, MAX_ENTRIES);
  }

  writeStore(store);
}

export function getServers(): ServerHistory[] {
  const store = readStore();
  return store.servers.sort((a, b) => b.lastConnected - a.lastConnected);
}

export function getAllEntries(): HistoryEntry[] {
  const store = readStore();
  const all: HistoryEntry[] = [];
  for (const server of store.servers) {
    all.push(...server.entries);
  }
  return all.sort((a, b) => b.lastVisited - a.lastVisited);
}

export function searchHistory(query: string): HistoryEntry[] {
  const q = query.toLowerCase();
  const store = readStore();
  const results: HistoryEntry[] = [];
  for (const server of store.servers) {
    for (const e of server.entries) {
      if (
        e.uri.toLowerCase().includes(q) ||
        (e.title && e.title.toLowerCase().includes(q))
      ) {
        results.push(e);
      }
    }
  }
  return results.sort((a, b) => b.lastVisited - a.lastVisited);
}

export function clearHistory(): void {
  writeStore({ servers: [] });
}
