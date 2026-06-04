import { describe, expect, it } from "vitest";
import { noConsoleOnStdio } from "../src/rules/noConsoleOnStdio.js";
import { requireToolInputSchema } from "../src/rules/requireToolInputSchema.js";
import { runRule } from "./helpers.js";

describe("no-console-on-stdio", () => {
  it("flags console.log on stdio as an error", () => {
    const f = runRule(noConsoleOnStdio, `console.log("hi");`);
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("error");
    expect(f[0]!.ruleId).toBe("no-console-on-stdio");
  });

  it("flags process.stdout.write", () => {
    expect(runRule(noConsoleOnStdio, `process.stdout.write("x");`)).toHaveLength(1);
  });

  it("flags console.info, console.debug, console.table", () => {
    expect(runRule(noConsoleOnStdio, `console.info("a"); console.debug("b"); console.table([]);`)).toHaveLength(3);
  });

  it("does NOT flag stderr methods (console.error / warn / trace)", () => {
    expect(runRule(noConsoleOnStdio, `console.error("a"); console.warn("b"); console.trace("c");`)).toHaveLength(0);
  });

  it("does NOT flag a custom logger named .log", () => {
    expect(runRule(noConsoleOnStdio, `logger.log("a"); myObj.info("b");`)).toHaveLength(0);
  });

  it("is skipped entirely on http transport", () => {
    expect(runRule(noConsoleOnStdio, `console.log("hi");`, { transport: "http" })).toHaveLength(0);
  });

  it("downgrades to a warning when transport is unknown", () => {
    const f = runRule(noConsoleOnStdio, `console.log("hi");`, { transport: "unknown" });
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("warning");
  });

  it("is skipped in test/script files", () => {
    expect(runRule(noConsoleOnStdio, `console.log("hi");`, { isTestOrScript: true })).toHaveLength(0);
  });

  it("does NOT flag a member chain merely ENDING in console.<m> (ui.console.log, this.console.log)", () => {
    expect(runRule(noConsoleOnStdio, `ui.console.log("a"); this.console.log("b"); ns.console.info("c");`)).toHaveLength(0);
  });

  it("still flags the real global via globalThis.console.log", () => {
    expect(runRule(noConsoleOnStdio, `globalThis.console.log("x");`)).toHaveLength(1);
  });

  it("flags console.group (also writes to stdout)", () => {
    expect(runRule(noConsoleOnStdio, `console.group("x");`)).toHaveLength(1);
  });

  it("downgrades to a WARNING in a multi-transport server when the file does not itself bind stdio", () => {
    const f = runRule(noConsoleOnStdio, `console.log("hi");`, { transport: "stdio", multiTransport: true, fileDeclaresStdio: false });
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("warning");
  });

  it("stays a hard ERROR in a multi-transport server when the file itself binds stdio", () => {
    const f = runRule(noConsoleOnStdio, `console.log("hi");`, { transport: "stdio", multiTransport: true, fileDeclaresStdio: true });
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("error");
  });

  it("downgrades a write in a process.argv CLI sub-command path (not in the connect scope) to a warning", () => {
    const code = `
      async function auth() { console.log("Launching auth flow"); }
      async function run() { const t = new StdioServerTransport(); await server.connect(t); }
      if (process.argv[2] === "auth") { void auth(); } else { void run(); }
    `;
    const f = runRule(noConsoleOnStdio, code, { transport: "stdio", fileDeclaresStdio: true });
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("warning");
  });

  it("keeps a write in the SAME function that calls server.connect as an error, even with CLI dispatch", () => {
    const code = `
      async function run() { console.log("starting"); const t = new StdioServerTransport(); await server.connect(t); }
      if (process.argv[2] === "x") { /* noop */ } else { void run(); }
    `;
    const f = runRule(noConsoleOnStdio, code, { transport: "stdio", fileDeclaresStdio: true });
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("error");
  });
});

describe("require-tool-input-schema", () => {
  it("flags registerTool with a destructuring handler and no inputSchema", () => {
    const f = runRule(
      requireToolInputSchema,
      `server.registerTool("t", { description: "d" }, async ({ city }) => ({}));`
    );
    expect(f).toHaveLength(1);
    expect(f[0]!.severity).toBe("error");
  });

  it("does NOT flag registerTool that declares inputSchema", () => {
    expect(
      runRule(
        requireToolInputSchema,
        `server.registerTool("t", { inputSchema: { city: z.string() } }, async ({ city }) => ({}));`
      )
    ).toHaveLength(0);
  });

  it("does NOT flag a parameterless tool (no inputSchema is correct)", () => {
    expect(
      runRule(requireToolInputSchema, `server.registerTool("ping", { description: "d" }, async () => ({}));`)
    ).toHaveLength(0);
  });

  it("flags legacy .tool() with a destructuring handler and no params schema", () => {
    expect(runRule(requireToolInputSchema, `server.tool("t", async ({ name }) => ({}));`)).toHaveLength(1);
  });

  it("does NOT flag legacy .tool() that passes a params schema", () => {
    expect(
      runRule(requireToolInputSchema, `server.tool("t", { name: z.string() }, async ({ name }) => ({}));`)
    ).toHaveLength(0);
  });

  it("does NOT flag legacy .tool() with description + non-destructuring handler", () => {
    expect(runRule(requireToolInputSchema, `server.tool("t", "a description", async () => ({}));`)).toHaveLength(0);
  });

  it("stays silent when the schema is supplied indirectly (no false positive)", () => {
    expect(
      runRule(requireToolInputSchema, `server.registerTool("t", cfg, async ({ city }) => ({}));`)
    ).toHaveLength(0);
  });

  it("does not run on files that do not import the MCP SDK", () => {
    expect(
      runRule(requireToolInputSchema, `server.tool("t", async ({ name }) => ({}));`, { importsMcpSdk: false })
    ).toHaveLength(0);
  });

  it("ignores unrelated method calls named tool()", () => {
    expect(runRule(requireToolInputSchema, `toolbox.tool(42, () => {});`)).toHaveLength(0);
  });

  it("flags a DEFAULT-valued destructuring handler — registerTool (async ({city} = {}))", () => {
    expect(
      runRule(requireToolInputSchema, `server.registerTool("t", { description: "d" }, async ({ city } = {}) => ({}));`)
    ).toHaveLength(1);
  });

  it("flags a DEFAULT-valued destructuring handler — legacy .tool()", () => {
    expect(runRule(requireToolInputSchema, `server.tool("t", async ({ name } = {}) => ({}));`)).toHaveLength(1);
  });

  it("does NOT flag inputSchema supplied via a computed string-literal key ['inputSchema']", () => {
    expect(
      runRule(requireToolInputSchema, `server.registerTool("t", { ["inputSchema"]: { city: z.string() } }, async ({ city }) => ({}));`)
    ).toHaveLength(0);
  });

  it("stays silent on a registerTool config with a dynamic computed key (no false positive)", () => {
    expect(
      runRule(requireToolInputSchema, `server.registerTool("t", { [key]: { city: z.string() } }, async ({ city }) => ({}));`)
    ).toHaveLength(0);
  });

  it("does NOT flag legacy .tool() with an unrecognized non-string middle arg (array) — conservative", () => {
    expect(runRule(requireToolInputSchema, `server.tool("t", [1, 2, 3], async ({ name }) => ({}));`)).toHaveLength(0);
  });
});
