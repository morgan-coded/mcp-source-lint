/**
 * Shared types for mcp-source-lint.
 *
 * The model is deliberately small: a Finding is one flagged location, a
 * RuleContext is what a rule needs to decide, and a LintReport is the whole
 * run. Everything is plain data so the CLI, the JSON output, and (later) an MCP
 * companion server can all serialize it without translation.
 */

/** 1-based source position (column normalized to 1-based to match editors). */
export interface Position {
  line: number;
  column: number;
}

export type Severity = "error" | "warning" | "info";

/** Which transport an MCP server uses — decides whether stdout writes corrupt the protocol. */
export type TransportMode = "stdio" | "http" | "unknown";

/** One flagged location produced by a rule. */
export interface Finding {
  /** Stable rule id, e.g. "no-console-on-stdio". */
  ruleId: string;
  severity: Severity;
  /** Human-readable message (factual, no prescription beyond the fix hint). */
  message: string;
  /** Project-relative path with forward slashes. */
  file: string;
  position: Position;
  /** The trimmed source line, for context. */
  snippet: string;
  /** A short, concrete fix hint. */
  hint: string;
}

/** What a rule is given for a single parsed file. */
export interface RuleContext {
  /** Project-relative display path of the file being checked. */
  file: string;
  /** Raw source text (for snippet extraction). */
  code: string;
  /** Effective transport for this file (its own signal, else project default). */
  transport: TransportMode;
  /** Whether THIS file itself binds a stdio transport (definite stdio context). */
  fileDeclaresStdio: boolean;
  /** Whether the project exposes BOTH stdio and http/sse (multi-transport server). */
  multiTransport: boolean;
  /** Whether THIS file imports the MCP SDK (`@modelcontextprotocol/sdk`). */
  importsMcpSdk: boolean;
  /** Whether THIS file looks like a test or build script (excluded from some rules). */
  isTestOrScript: boolean;
}

/** A single static-analysis rule. */
export interface Rule {
  id: string;
  /** One-line description of what the rule catches. */
  title: string;
  /** Why it matters (shown in `--explain`). */
  rationale: string;
  /** Inspect one parsed file and return any findings. */
  check(ast: import("@babel/types").File, ctx: RuleContext): Finding[];
}

export interface LintReport {
  root: string;
  /** Detected MCP transport for the scanned project. */
  transport: TransportMode;
  filesScanned: number;
  /** Files that failed to parse (reported, never fatal). */
  parseErrors: { file: string; message: string }[];
  findings: Finding[];
  counts: { error: number; warning: number; info: number };
}
