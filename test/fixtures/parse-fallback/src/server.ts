// FIXTURE: the stdio entrypoint has a SYNTAX ERROR (fails to parse). The tool
// must still detect stdio (raw-source fallback) so it doesn't downgrade the
// stdout rule to a warning + green-pass exit on a broken stdio server.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

export function broken( {
  return new StdioServerTransport();
}
