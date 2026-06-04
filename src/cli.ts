#!/usr/bin/env node
/**
 * mcp-source-lint CLI.
 *
 *   npx mcp-source-lint <serverDir>           # markdown report
 *   npx mcp-source-lint <serverDir> --json     # JSON for CI
 *   npx mcp-source-lint <serverDir> --compact   # one line per finding
 *   npx mcp-source-lint --explain               # list the rules
 *
 * Exits non-zero when any error-severity finding is present, so it can gate CI.
 * (This is a normal CLI: printing to stdout is correct here — that is exactly
 * the behavior this tool forbids inside a *stdio MCP server*, not in a CLI.)
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { lintProject } from "./lint.js";
import { formatCompact, formatJson, formatMarkdown } from "./report.js";
import { RULES } from "./rules/index.js";

const VERSION = "0.1.0";

function printHelp(): void {
  process.stdout.write(
    `mcp-source-lint v${VERSION}\n\n` +
      "Static-analysis linter for an MCP server's own TypeScript/JavaScript source.\n" +
      "Catches correctness bugs the MCP Inspector misses, fully locally (no account, no network).\n\n" +
      "Usage:\n" +
      "  mcp-source-lint <path>            Lint a server directory (or single file)\n" +
      "  mcp-source-lint <path> --json      Emit JSON (for CI)\n" +
      "  mcp-source-lint <path> --compact   One line per finding\n" +
      "  mcp-source-lint --explain          Describe the rules\n" +
      "  mcp-source-lint --version          Print version\n\n" +
      "Exit code: 1 if any error-severity finding, else 0.\n"
  );
}

function printExplain(): void {
  const lines = [`mcp-source-lint rules (v${VERSION}):`, ""];
  for (const r of RULES) {
    lines.push(`  ${r.id}`);
    lines.push(`    ${r.title}`);
    lines.push(`    ${r.rationale}`);
    lines.push("");
  }
  process.stdout.write(lines.join("\n"));
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) return printHelp();
  if (argv.includes("--version") || argv.includes("-v")) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  if (argv.includes("--explain")) return printExplain();

  const asJson = argv.includes("--json");
  const asCompact = argv.includes("--compact");
  const target = argv.find((a) => !a.startsWith("-")) ?? ".";

  // Fail loudly on a missing/typo'd path rather than green-passing an empty
  // scan (a misconfigured CI step should not look like a clean run).
  try {
    await fs.stat(path.resolve(target));
  } catch {
    process.stderr.write(`mcp-source-lint: path not found: ${target}\n`);
    process.exitCode = 2;
    return;
  }

  const report = await lintProject({ target });

  if (report.filesScanned === 0) {
    process.stderr.write(`mcp-source-lint: no supported source files found under ${target}\n`);
  }

  if (asJson) process.stdout.write(formatJson(report) + "\n");
  else if (asCompact) process.stdout.write(formatCompact(report) + "\n");
  else process.stdout.write(formatMarkdown(report) + "\n");

  process.exitCode = report.counts.error > 0 ? 1 : 0;
}

main().catch((err) => {
  process.stderr.write(`Fatal: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`);
  process.exit(2);
});
