export interface ServerConfig {
  name: string;
  command: string;
  args: string[];
  cwd?: string;
}

export const defaultServers: ServerConfig[] = [
  {
    name: "demo",
    command: "node",
    args: ["dist/server.js"],
    cwd: "../testmcp2web"  // relative to app root
  }
];
