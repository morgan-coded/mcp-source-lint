/**
 * Parsing layer.
 *
 * Wraps @babel/parser with permissive, configuration-free plugin selection so
 * we can parse any modern TS/TSX/JS file without a build. This mirrors the
 * approach proven in ast-lens-mcp: purely syntactic, never type-checking, so it
 * is fast and dependency-light. Parse failures are returned, never thrown.
 */
import { parse, type ParserOptions } from "@babel/parser";
import type { File } from "@babel/types";
import path from "node:path";
import type { Position } from "./types.js";

export interface ParsedFile {
  /** Absolute path to the file. */
  file: string;
  /** Parsed Babel AST. */
  ast: File;
  /** Raw source text. */
  code: string;
}

export type ParseResult =
  | { ok: true; value: ParsedFile }
  | { ok: false; error: { file: string; message: string; position?: Position } };

const SUPPORTED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs"]);

/** Whether a path has an extension this linter can parse. */
export function isSupportedFile(filePath: string): boolean {
  return SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/** Build permissive Babel parser options appropriate for the file extension. */
export function parserOptionsFor(filePath: string): ParserOptions {
  const ext = path.extname(filePath).toLowerCase();
  const isTs = ext === ".ts" || ext === ".tsx" || ext === ".mts" || ext === ".cts";
  const isJsx = ext === ".tsx" || ext === ".jsx" || ext === ".js" || ext === ".mjs" || ext === ".cjs";

  const plugins: ParserOptions["plugins"] = [
    "classProperties",
    "classPrivateProperties",
    "classPrivateMethods",
    "decorators-legacy",
    "dynamicImport",
    "exportDefaultFrom",
    "exportNamespaceFrom",
    "importAssertions",
    "objectRestSpread",
    "optionalChaining",
    "nullishCoalescingOperator",
    "topLevelAwait"
  ];

  if (isTs) plugins.push("typescript");
  if (isJsx) plugins.push("jsx");

  return {
    sourceType: "module",
    allowReturnOutsideFunction: true,
    allowAwaitOutsideFunction: true,
    allowUndeclaredExports: true,
    errorRecovery: false,
    ranges: true,
    plugins
  };
}

/** Parse a source string. Pure (no I/O). */
export function parseCode(code: string, filePath: string): ParseResult {
  try {
    const ast = parse(code, parserOptionsFor(filePath));
    return { ok: true, value: { file: filePath, ast, code } };
  } catch (err) {
    const anyErr = err as { message?: string; loc?: { line: number; column: number } };
    const position: Position | undefined = anyErr.loc
      ? { line: anyErr.loc.line, column: anyErr.loc.column + 1 }
      : undefined;
    return { ok: false, error: { file: filePath, message: anyErr.message ?? "Unknown parse error", position } };
  }
}

/** Convert a Babel node's loc into a 1-based Position (column 1-based). */
export function positionOf(node: {
  loc?: { start: { line: number; column: number } } | null;
}): Position {
  const loc = node.loc;
  if (!loc) return { line: 0, column: 0 };
  return { line: loc.start.line, column: loc.start.column + 1 };
}
