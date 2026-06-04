/**
 * Report formatting: a human-readable markdown report and a stable JSON shape.
 * Both are derived purely from a LintReport.
 */
import type { Finding, LintReport, Severity } from "./core/types.js";

const ICON: Record<Severity, string> = { error: "✖", warning: "⚠", info: "ℹ" };

function transportNote(t: LintReport["transport"]): string {
  if (t === "stdio") return "stdio (stdout is the JSON-RPC channel)";
  if (t === "http") return "http/sse (stdout logging is safe; stdout rule skipped)";
  return "unknown (could not confirm; stdout writes reported as warnings)";
}

/** A human-readable markdown report. */
export function formatMarkdown(report: LintReport): string {
  const { counts } = report;
  const lines: string[] = [];
  lines.push(`# mcp-source-lint report`);
  lines.push("");
  lines.push(`- Root: \`${report.root}\``);
  lines.push(`- Transport: ${transportNote(report.transport)}`);
  lines.push(`- Files scanned: ${report.filesScanned}`);
  lines.push(`- Findings: ${counts.error} error, ${counts.warning} warning, ${counts.info} info`);
  if (report.parseErrors.length) {
    lines.push(`- Parse errors (skipped): ${report.parseErrors.length}`);
  }
  lines.push("");

  if (report.findings.length === 0) {
    lines.push(`✓ No issues found.`);
    return lines.join("\n");
  }

  let currentFile = "";
  for (const f of report.findings) {
    if (f.file !== currentFile) {
      currentFile = f.file;
      lines.push(`## ${f.file}`);
    }
    lines.push(`- ${ICON[f.severity]} **${f.severity}** \`${f.file}:${f.position.line}:${f.position.column}\` — ${f.message} _(${f.ruleId})_`);
    if (f.snippet) lines.push(`    \`${f.snippet}\``);
    lines.push(`    fix: ${f.hint}`);
  }
  return lines.join("\n");
}

/** Stable JSON output (for CI / programmatic consumers). */
export function formatJson(report: LintReport): string {
  return JSON.stringify(report, null, 2);
}

/** One-line-per-finding compact form (used by `--format=compact`). */
export function formatCompact(report: LintReport): string {
  if (!report.findings.length) return "ok: no issues found";
  return report.findings
    .map((f: Finding) => `${f.file}:${f.position.line}:${f.position.column} ${f.severity} ${f.ruleId} ${f.message}`)
    .join("\n");
}
