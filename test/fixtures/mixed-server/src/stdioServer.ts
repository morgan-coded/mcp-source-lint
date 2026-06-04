// FIXTURE (mixed repo): a stdio server. Its console.log MUST be flagged (error).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({ name: "s", version: "1.0.0" });

async function main(): Promise<void> {
  console.log("stdio server starting");
  await server.connect(new StdioServerTransport());
}
void main();
