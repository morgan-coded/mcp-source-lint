// FIXTURE helper: does NOT import the MCP SDK, but runs in the same stdio
// process, so its stdout write still corrupts the protocol.
// Expected: 1x no-console-on-stdio. (require-tool-input-schema must NOT run here.)
export function logProgress(msg: string): void {
  console.log(`[util] ${msg}`);
}

// stderr is safe even on stdio — must NOT be flagged.
export function logError(msg: string): void {
  console.error(`[util] ${msg}`);
}
