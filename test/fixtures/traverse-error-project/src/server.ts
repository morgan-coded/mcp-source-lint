// FIXTURE: clean stdio server in a project that also contains a parseable file
// that fails Babel traversal scope construction. The whole run must not crash.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

const server = new McpServer({ name: "traverse-error", version: "1.0.0" });

async function main(): Promise<void> {
  console.error("starting");
  await server.connect(new StdioServerTransport());
}

void main();
