// FIXTURE: a deliberately-broken stdio MCP server. Not run — only parsed.
// Expected findings: 2x no-console-on-stdio here (+1 in util.ts), 2x require-tool-input-schema.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { logProgress } from "./util.js";

const server = new McpServer({ name: "broken", version: "1.0.0" });

// BUG (require-tool-input-schema): handler destructures `city` but no inputSchema declared.
server.registerTool("get_weather", { description: "Get the weather" }, async ({ city }) => {
  return { content: [{ type: "text", text: `weather in ${city}` }] };
});

// BUG (require-tool-input-schema): legacy .tool() destructures `name`, no params schema.
server.tool("greet", async ({ name }) => {
  return { content: [{ type: "text", text: `hi ${name}` }] };
});

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  // BUG (no-console-on-stdio): writes to stdout, corrupts the JSON-RPC stream.
  console.log("starting broken server");
  await server.connect(transport);
  // BUG (no-console-on-stdio): console.info also goes to stdout.
  console.info("connected", z);
  logProgress("ready");
}

void main();
