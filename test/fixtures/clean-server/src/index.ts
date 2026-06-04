// FIXTURE: a correct stdio MCP server (modeled on ast-lens-mcp's idioms).
// Expected findings: ZERO. Exercises every true-negative guard.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "clean", version: "1.0.0" });

// OK: inputSchema declared for a handler that reads input.
server.registerTool(
  "get_weather",
  { description: "Get the weather", inputSchema: { city: z.string() } },
  async ({ city }) => ({ content: [{ type: "text", text: `weather in ${city}` }] })
);

// OK: a parameterless tool correctly has no inputSchema — must NOT be flagged.
server.registerTool("ping", { description: "health check" }, async () => ({
  content: [{ type: "text", text: "pong" }]
}));

// OK: legacy .tool() WITH a zod raw-shape params schema.
server.tool("greet", { name: z.string() }, async ({ name }) => ({
  content: [{ type: "text", text: `hi ${name}` }]
}));

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  // OK: stderr is the correct place to log on a stdio server.
  console.error("starting clean server");
  process.stderr.write("connecting\n");
  await server.connect(transport);
}

void main();
