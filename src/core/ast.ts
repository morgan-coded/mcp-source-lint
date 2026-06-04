/**
 * AST helpers used by the rules: resolving a call's dotted callee name, the
 * trailing method name, function detection, and import inspection. Kept
 * name-based and syntactic (no type resolution), matching ast-lens-mcp.
 */
import * as t from "@babel/types";

/**
 * Flatten a member/identifier expression into a dotted name when statically
 * knowable: `console.log` -> "console.log", `process.stdout.write` ->
 * "process.stdout.write", `this.server.tool` -> "this.server.tool". Returns
 * undefined for computed/dynamic shapes we cannot resolve by name.
 */
export function flattenMemberName(node: t.Node): string | undefined {
  if (t.isIdentifier(node)) return node.name;
  if (t.isThisExpression(node)) return "this";
  if (t.isMemberExpression(node) || t.isOptionalMemberExpression(node)) {
    const objectName = flattenMemberName(node.object);
    if (objectName === undefined) return undefined;
    const prop = node.property;
    if (!node.computed && t.isIdentifier(prop)) return `${objectName}.${prop.name}`;
    if (node.computed && t.isStringLiteral(prop)) return `${objectName}.${prop.value}`;
    return undefined;
  }
  return undefined;
}

/** The dotted callee name of a (possibly optional) call expression. */
export function calleeName(call: t.CallExpression | t.OptionalCallExpression): string | undefined {
  return flattenMemberName(call.callee);
}

/** The trailing method name of a member-call callee (`a.b.tool(...)` -> "tool"). */
export function calleeProperty(call: t.CallExpression | t.OptionalCallExpression): string | undefined {
  const callee = call.callee;
  if (t.isMemberExpression(callee) || t.isOptionalMemberExpression(callee)) {
    const prop = callee.property;
    if (!callee.computed && t.isIdentifier(prop)) return prop.name;
    if (callee.computed && t.isStringLiteral(prop)) return prop.value;
  }
  return undefined;
}

/** Is this node a function value (arrow, function expression, or declaration)? */
export function isFunctionNode(node: t.Node | null | undefined): boolean {
  return (
    !!node &&
    (t.isArrowFunctionExpression(node) ||
      t.isFunctionExpression(node) ||
      t.isFunctionDeclaration(node))
  );
}

/** True when any import/require/export-from in the file resolves a matching source. */
export function fileImportsFrom(ast: t.File, predicate: (source: string) => boolean): boolean {
  for (const node of ast.program.body) {
    if (t.isImportDeclaration(node) && predicate(node.source.value)) return true;
    if (
      (t.isExportNamedDeclaration(node) || t.isExportAllDeclaration(node)) &&
      node.source &&
      predicate(node.source.value)
    ) {
      return true;
    }
  }
  return false;
}

/** True when the file imports the MCP SDK (`@modelcontextprotocol/sdk...`). */
export function fileImportsMcpSdk(ast: t.File): boolean {
  return fileImportsFrom(ast, (s) => s.startsWith("@modelcontextprotocol/sdk"));
}
