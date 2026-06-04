/**
 * Shared traversal helpers.
 *
 * @babel/traverse ships a CJS default export that interop-imports as an object
 * under ESM in some toolchains; normalize it to the callable (same shim
 * ast-lens-mcp uses).
 */
import _traverse from "@babel/traverse";
import type * as t from "@babel/types";

const traverse = ((_traverse as unknown as { default?: typeof _traverse }).default ??
  _traverse) as typeof _traverse;

export { traverse };

/** Extract a trimmed, single-line snippet for a node's first source line. */
export function snippetOf(code: string, node: t.Node, maxLen = 200): string {
  const loc = node.loc;
  if (!loc) return "";
  const lines = code.split(/\r?\n/);
  const line = lines[loc.start.line - 1] ?? "";
  const trimmed = line.trim();
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}…` : trimmed;
}
