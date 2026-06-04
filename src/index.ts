/**
 * Library entry point. Lets the linter be embedded (CI scripts, a future MCP
 * companion server, editor integrations) without going through the CLI.
 */
export { lintProject, type LintOptions } from "./lint.js";
export { RULES, noConsoleOnStdio, requireToolInputSchema } from "./rules/index.js";
export { formatMarkdown, formatJson, formatCompact } from "./report.js";
export type {
  Finding,
  LintReport,
  Rule,
  RuleContext,
  Severity,
  TransportMode,
  Position
} from "./core/types.js";
