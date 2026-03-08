import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ServerConfig } from "./config.js";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "../..");

export class McpManager {
  private client: Client | null = null;
  private transport: StdioClientTransport | null = null;

  async connect(config: ServerConfig): Promise<void> {
    if (this.client) {
      await this.disconnect();
    }

    try {
      const cwd = config.cwd
        ? path.resolve(appRoot, config.cwd)
        : appRoot;

      this.transport = new StdioClientTransport({
        command: config.command,
        args: config.args,
        cwd,
      });

      this.client = new Client({
        name: "mcp2web-browser",
        version: "1.0.0",
      });

      await this.client.connect(this.transport);
    } catch (error) {
      this.client = null;
      this.transport = null;
      throw new Error(
        `Failed to connect to MCP server "${config.name}": ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      try {
        await this.client.close();
      } catch (error) {
        // Ignore close errors
      } finally {
        this.client = null;
        this.transport = null;
      }
    }
  }

  async listResources(): Promise<unknown[]> {
    if (!this.client) {
      throw new Error("Not connected to any MCP server");
    }
    try {
      const result = await this.client.listResources();
      return result.resources;
    } catch (error) {
      throw new Error(
        `Failed to list resources: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async readResource(uri: string): Promise<unknown> {
    if (!this.client) {
      throw new Error("Not connected to any MCP server");
    }
    try {
      const result = await this.client.readResource({ uri });
      return result.contents;
    } catch (error) {
      throw new Error(
        `Failed to read resource "${uri}": ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async listTools(): Promise<unknown[]> {
    if (!this.client) {
      throw new Error("Not connected to any MCP server");
    }
    try {
      const result = await this.client.listTools();
      return result.tools;
    } catch (error) {
      throw new Error(
        `Failed to list tools: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.client) {
      throw new Error("Not connected to any MCP server");
    }
    try {
      const result = await this.client.callTool({ name, arguments: args });
      return result;
    } catch (error) {
      throw new Error(
        `Failed to call tool "${name}": ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  isConnected(): boolean {
    return this.client !== null;
  }
}
