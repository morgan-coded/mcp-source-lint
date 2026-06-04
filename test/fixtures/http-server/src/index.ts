// FIXTURE: an HTTP MCP server. console.log to stdout is SAFE here (stdout is not
// the protocol channel), so the stdout rule must be SKIPPED.
// Expected findings: ZERO (transport=http, and the tool has a schema).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import express from "express";

const server = new McpServer({ name: "http", version: "1.0.0" });

server.registerTool(
  "echo",
  { description: "echo a message", inputSchema: { msg: z.string() } },
  async ({ msg }) => ({ content: [{ type: "text", text: msg }] })
);

const app = express();
app.post("/mcp", async (_req, _res) => {
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
});
app.listen(3000, () => {
  // SAFE on HTTP transport — stdout is not the JSON-RPC channel here.
  console.log("HTTP MCP server listening on :3000");
});
