/**
 * Lint orchestrator: discover -> parse -> detect transport -> run rules.
 *
 * Pure of process concerns (no exit codes, no printing) so it is reusable from
 * the CLI, tests, and a future MCP companion server.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileImportsMcpSdk } from "./core/ast.js";
import { discoverFiles, isTestOrScript, toDisplayPath } from "./core/files.js";
import { parseCode, type ParsedFile } from "./core/parser.js";
import { detectProjectTransportInfo, fileTransport } from "./core/transport.js";
import { RULES } from "./rules/index.js";
import type { Finding, LintReport, Rule } from "./core/types.js";

export interface LintOptions {
  /** File or directory to lint. */
  target: string;
  /** Override the rule set (defaults to all registered rules). */
  rules?: Rule[];
  maxFiles?: number;
}

/** Run the linter over a target path and return a structured report. */
export async function lintProject(opts: LintOptions): Promise<LintReport> {
  const rules = opts.rules ?? RULES;
  const absTarget = path.resolve(opts.target);

  // Display root: the directory itself, or the file's parent.
  let root = absTarget;
  try {
    const stat = await fs.stat(absTarget);
    if (stat.isFile()) root = path.dirname(absTarget);
  } catch {
    // non-existent target: discoverFiles will return empty.
  }

  const { files } = await discoverFiles(absTarget, opts.maxFiles);

  const parsed: ParsedFile[] = [];
  const parseErrors: { file: string; message: string }[] = [];
  const rawSources: string[] = [];
  for (const file of files) {
    let code: string;
    try {
      code = await fs.readFile(file, "utf8");
    } catch (err) {
      parseErrors.push({ file: toDisplayPath(root, file), message: (err as Error).message });
      continue;
    }
    rawSources.push(code);
    const result = parseCode(code, file);
    if (result.ok) parsed.push(result.value);
    else parseErrors.push({ file: toDisplayPath(root, file), message: result.error.message });
  }

  // Raw sources include files that failed to parse, so a broken stdio
  // entrypoint still contributes its transport signal.
  const tinfo = detectProjectTransportInfo(
    parsed.map((p) => p.ast),
    rawSources
  );
  const transport = tinfo.mode;

  const findings: Finding[] = [];
  for (const p of parsed) {
    const display = toDisplayPath(root, p.file);
    const ownTransport = fileTransport(p.ast);
    const ctx = {
      file: display,
      code: p.code,
      // Per-file transport when the file itself signals one; otherwise the
      // project default. Prevents flagging a pure-HTTP file as a stdio error
      // just because a sibling file in the same tree uses stdio.
      transport: ownTransport ?? transport,
      fileDeclaresStdio: ownTransport === "stdio",
      multiTransport: tinfo.multi,
      importsMcpSdk: fileImportsMcpSdk(p.ast),
      isTestOrScript: isTestOrScript(display)
    };
    for (const rule of rules) {
      try {
        findings.push(...rule.check(p.ast, ctx));
      } catch {
        // A rule must never crash the run; skip its output for this file.
      }
    }
  }

  // Stable, locale-independent ordering (codepoint compare, matching the
  // file discovery sort): by file, then line, then column, then rule.
  const cmp = (x: string, y: string): number => (x < y ? -1 : x > y ? 1 : 0);
  findings.sort(
    (a, b) =>
      cmp(a.file, b.file) ||
      a.position.line - b.position.line ||
      a.position.column - b.position.column ||
      cmp(a.ruleId, b.ruleId)
  );

  const counts = { error: 0, warning: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;

  return { root, transport, filesScanned: parsed.length, parseErrors, findings, counts };
}
