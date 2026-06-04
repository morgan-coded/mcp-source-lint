/**
 * Rule: no-console-on-stdio
 *
 * A stdio MCP server speaks JSON-RPC over stdout. ANY other write to stdout
 * (console.log/info/debug/... or process.stdout.write) is interleaved into the
 * protocol stream and silently corrupts framing — a documented, common, and
 * hard-to-debug MCP failure. The official MCP Inspector does not catch it; it
 * only shows up as a flaky/broken client at runtime.
 *
 * Precision choices:
 *  - Only stdout-bound console methods are flagged. console.error/warn/trace/
 *    assert write to stderr and are SAFE on stdio, so they are never flagged.
 *  - The rule is skipped entirely when a file uses an HTTP/SSE transport
 *    (stdout logging is fine there). On a committed stdio file it is an error.
 *    In a MULTI-transport server, a file that does not itself bind stdio is a
 *    warning (it may run over http/sse). Unconfirmed transport is also a warning.
 */
import type { NodePath } from "@babel/traverse";
import type { File } from "@babel/types";
import * as t from "@babel/types";
import { calleeName, calleeProperty } from "../core/ast.js";
import { positionOf } from "../core/parser.js";
import { snippetOf, traverse } from "../core/traverse.js";
import type { Finding, Rule, RuleContext, Severity } from "../core/types.js";

// console methods that write to STDOUT (and therefore corrupt JSON-RPC on stdio).
// Deliberately excludes error/warn/trace/assert/group* that go to stderr.
const STDOUT_CONSOLE = new Set([
  "log",
  "info",
  "debug",
  "dir",
  "dirxml",
  "table",
  "group",
  "groupCollapsed",
  "count",
  "countReset",
  "time",
  "timeEnd",
  "timeLog"
]);

// Anchored to the true global only: `console.x` or `globalThis.console.x`.
// A suffix match would false-positive on `ui.console.log` / `this.console.log`.
const CONSOLE_CALL = /^(?:globalThis\.)?console\.([a-zA-Z]+)$/;

function matchedStdoutWrite(name: string | undefined): string | undefined {
  if (!name) return undefined;
  if (name === "process.stdout.write") return "process.stdout.write";
  const m = CONSOLE_CALL.exec(name);
  if (m && STDOUT_CONSOLE.has(m[1]!)) return `console.${m[1]}`;
  return undefined;
}

export const noConsoleOnStdio: Rule = {
  id: "no-console-on-stdio",
  title: "stdout writes corrupt JSON-RPC framing on a stdio MCP server",
  rationale:
    "A stdio server multiplexes JSON-RPC over stdout; console.log/process.stdout.write interleave into that stream and break the protocol. Log to stderr instead (console.error / process.stderr.write).",
  check(ast: File, ctx: RuleContext): Finding[] {
    // HTTP/SSE servers may log to stdout freely — not a bug there.
    if (ctx.transport === "http") return [];
    // Test files and build scripts run outside the server process.
    if (ctx.isTestOrScript) return [];

    // A stdio MCP server entrypoint often ALSO has CLI sub-commands (auth setup,
    // --help, transport selection) that legitimately write to stdout and never
    // run while a transport is live. Reachability can't be proven syntactically,
    // so: a write is a hard ERROR only when it is on the server-runtime path —
    // its enclosing function (or module top level) also calls `.connect(`. In a
    // file that dispatches on process.argv, a write OUTSIDE that connect scope is
    // an ambiguous CLI/sub-command path → warning, not a false accusation.
    const hasCliDispatch = /\bprocess\.argv\b/.test(ctx.code);

    const connectFns = new Set<t.Node>();
    let topLevelConnects = false;
    traverse(ast, {
      CallExpression(path) {
        if (calleeProperty(path.node) === "connect") {
          const fp = path.getFunctionParent();
          if (fp) connectFns.add(fp.node);
          else topLevelConnects = true;
        }
      }
    });

    // Base "definite stdio" signal before the per-write reachability check.
    const definiteStdioBase = ctx.transport === "stdio" && (ctx.fileDeclaresStdio || !ctx.multiTransport);
    const findings: Finding[] = [];

    const visit = (path: NodePath<t.CallExpression> | NodePath<t.OptionalCallExpression>) => {
      const node = path.node;
      const matched = matchedStdoutWrite(calleeName(node));
      if (!matched) return;

      const fp = path.getFunctionParent();
      const inConnectScope = fp ? connectFns.has(fp.node) : topLevelConnects;
      const ambiguousCliPath = ctx.transport === "stdio" && hasCliDispatch && !inConnectScope;
      const definiteStdio = definiteStdioBase && !ambiguousCliPath;

      let severity: Severity;
      let message: string;
      if (definiteStdio) {
        severity = "error";
        message = `${matched}(...) writes to stdout on a stdio MCP server and will corrupt the JSON-RPC stream.`;
      } else if (ambiguousCliPath) {
        severity = "warning";
        message = `${matched}(...) writes to stdout in a CLI/sub-command path (this file dispatches on process.argv) that may not run while a stdio transport is live; prefer stderr to be safe.`;
      } else if (ctx.transport === "stdio") {
        severity = "warning";
        message = `${matched}(...) writes to stdout. This server exposes multiple transports; it corrupts the JSON-RPC stream when run over stdio, so prefer stderr to be safe in every mode.`;
      } else {
        severity = "warning";
        message = `${matched}(...) writes to stdout. If this server uses stdio transport it will corrupt the JSON-RPC stream (transport could not be confirmed).`;
      }

      findings.push({
        ruleId: noConsoleOnStdio.id,
        severity,
        message,
        file: ctx.file,
        position: positionOf(node),
        snippet: snippetOf(ctx.code, node),
        hint: "Send diagnostics to stderr instead: console.error(...) or process.stderr.write(...)."
      });
    };

    traverse(ast, {
      CallExpression(path) {
        visit(path);
      },
      OptionalCallExpression(path) {
        visit(path);
      }
    });
    return findings;
  }
};
