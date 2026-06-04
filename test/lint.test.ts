import { describe, expect, it } from "vitest";
import { lintProject } from "../src/lint.js";
import { formatJson, formatMarkdown } from "../src/report.js";
import { fixture } from "./helpers.js";

describe("broken-server fixture (true positives)", () => {
  it("detects stdout-on-stdio and missing-input-schema with correct counts", async () => {
    const report = await lintProject({ target: fixture("broken-server") });

    expect(report.transport).toBe("stdio");
    expect(report.filesScanned).toBe(2);

    const consoleFindings = report.findings.filter((f) => f.ruleId === "no-console-on-stdio");
    const schemaFindings = report.findings.filter((f) => f.ruleId === "require-tool-input-schema");

    // console.log + console.info (index.ts) + console.log (util.ts) = 3; console.error (util) is safe.
    expect(consoleFindings).toHaveLength(3);
    // registerTool get_weather + legacy .tool greet = 2.
    expect(schemaFindings).toHaveLength(2);

    // On stdio, console findings are errors.
    expect(consoleFindings.every((f) => f.severity === "error")).toBe(true);
    expect(report.counts.error).toBe(5);
    expect(report.counts.warning).toBe(0);
  });

  it("cites real line numbers and files", async () => {
    const report = await lintProject({ target: fixture("broken-server") });
    const util = report.findings.find((f) => f.file === "src/util.ts");
    expect(util).toBeDefined();
    expect(util!.ruleId).toBe("no-console-on-stdio");
    expect(util!.position.line).toBeGreaterThan(0);
    // util.ts does NOT import the SDK, so the schema rule must not run there.
    expect(report.findings.filter((f) => f.file === "src/util.ts" && f.ruleId === "require-tool-input-schema")).toHaveLength(0);
  });
});

describe("clean-server fixture (true negatives)", () => {
  it("produces zero findings", async () => {
    const report = await lintProject({ target: fixture("clean-server") });
    expect(report.transport).toBe("stdio");
    expect(report.findings).toEqual([]);
    expect(report.counts).toEqual({ error: 0, warning: 0, info: 0 });
  });
});

describe("http-server fixture (transport-aware true negative)", () => {
  it("does not flag console.log on an http transport, and the schema'd tool is clean", async () => {
    const report = await lintProject({ target: fixture("http-server") });
    expect(report.transport).toBe("http");
    expect(report.findings).toEqual([]);
  });
});

describe("mixed-server fixture (per-file transport — no cross-file bleed)", () => {
  it("flags console.log in the stdio file but NOT in the sibling http file", async () => {
    const report = await lintProject({ target: fixture("mixed-server") });
    const consoleFindings = report.findings.filter((f) => f.ruleId === "no-console-on-stdio");
    expect(consoleFindings).toHaveLength(1);
    expect(consoleFindings[0]!.file).toBe("src/stdioServer.ts");
    expect(consoleFindings[0]!.severity).toBe("error");
  });
});

describe("parse-fallback fixture (broken stdio entrypoint still detected)", () => {
  it("detects stdio via raw-source fallback and keeps the stdout write an ERROR", async () => {
    const report = await lintProject({ target: fixture("parse-fallback") });
    expect(report.transport).toBe("stdio");
    expect(report.parseErrors).toHaveLength(1);
    const consoleFindings = report.findings.filter((f) => f.ruleId === "no-console-on-stdio");
    expect(consoleFindings).toHaveLength(1);
    expect(consoleFindings[0]!.severity).toBe("error");
    expect(report.counts.error).toBeGreaterThan(0);
  });
});

describe("traverse-error-project fixture (invalid fixtures do not crash the run)", () => {
  it("does not fatal when a file parses but Babel traversal scope construction throws", async () => {
    const report = await lintProject({ target: fixture("traverse-error-project") });
    expect(report.transport).toBe("stdio");
    expect(report.filesScanned).toBe(2);
    expect(report.findings).toEqual([]);
  });
});

describe("report formatting", () => {
  it("markdown includes the transport, counts, and a finding citation", async () => {
    const report = await lintProject({ target: fixture("broken-server") });
    const md = formatMarkdown(report);
    expect(md).toContain("mcp-source-lint report");
    expect(md).toContain("Transport: stdio");
    expect(md).toContain("no-console-on-stdio");
    expect(md).toContain("src/index.ts:");
  });

  it("clean project renders the no-issues line", async () => {
    const report = await lintProject({ target: fixture("clean-server") });
    expect(formatMarkdown(report)).toContain("No issues found");
  });

  it("json is valid and round-trips the finding count", async () => {
    const report = await lintProject({ target: fixture("broken-server") });
    const parsed = JSON.parse(formatJson(report));
    expect(parsed.findings).toHaveLength(5);
    expect(parsed.transport).toBe("stdio");
  });
});
