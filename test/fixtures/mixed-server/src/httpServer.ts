// FIXTURE (mixed repo): an HTTP server in the SAME tree as a stdio server.
// Its console.log MUST NOT be flagged — per-file transport, no cross-file bleed.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

const server = new McpServer({ name: "h", version: "1.0.0" });

async function start(): Promise<void> {
  console.log("http server listening on :3000");
  await server.connect(new StreamableHTTPServerTransport({ sessionIdGenerator: undefined }));
}
void start();
