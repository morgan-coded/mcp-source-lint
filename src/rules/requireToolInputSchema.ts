/**
 * Rule: require-tool-input-schema
 *
 * Flags an MCP tool whose handler DESTRUCTURES input fields from its first
 * argument while the registration declares NO input schema. With no schema the
 * SDK does not pass (or validate) an arguments object, so those destructured
 * fields arrive undefined/unvalidated — a real correctness + input-validation
 * bug. The MCP Inspector and metadata-only scanners don't see it.
 *
 * Precision choices:
 *  - Only runs on files that import the MCP SDK.
 *  - A parameterless tool (handler takes no args, or only `extra`) is CORRECT
 *    with no schema and is never flagged. We require an ObjectPattern first
 *    parameter (clear consumption of named input) before flagging — so the rule
 *    does not false-accuse legitimate no-input tools.
 *  - When the schema is provided indirectly (a referenced const, a z.object(...)
 *    call, etc.) we treat it as present and stay silent (no false positive).
 *
 * Handles both SDK shapes:
 *   server.registerTool(name, { inputSchema, ... }, handler)   // current
 *   server.tool(name, [description], [paramsSchema], handler)  // legacy
 */
import type { File } from "@babel/types";
import * as t from "@babel/types";
import { calleeProperty } from "../core/ast.js";
import { positionOf } from "../core/parser.js";
import { snippetOf, traverse } from "../core/traverse.js";
import type { Finding, Rule, RuleContext } from "../core/types.js";

type AnyCall = t.CallExpression | t.OptionalCallExpression;

/** A function-valued argument (the tool handler). */
function asFunction(node: t.Node | undefined): t.Function | undefined {
  if (!node) return undefined;
  if (t.isArrowFunctionExpression(node) || t.isFunctionExpression(node) || t.isFunctionDeclaration(node)) {
    return node;
  }
  return undefined;
}

/** Does the handler's first parameter destructure named input fields? */
function handlerConsumesNamedInput(fn: t.Function): boolean {
  let first: t.Node | undefined = fn.params[0];
  // A default value (`async ({ city } = {}) =>`) wraps the pattern in an
  // AssignmentPattern; unwrap it so the defaulted form is still recognized.
  if (first && t.isAssignmentPattern(first)) first = first.left;
  return !!first && t.isObjectPattern(first);
}

/** Tool name argument must be a string-ish literal/identifier (filters unrelated `.tool()`). */
function looksLikeToolName(node: t.Node | undefined): boolean {
  return !!node && (t.isStringLiteral(node) || t.isTemplateLiteral(node) || t.isIdentifier(node));
}

/** For registerTool: does the config object literal declare an `inputSchema`? */
function configHasInputSchema(configNode: t.Node): boolean | "unknown" {
  if (!t.isObjectExpression(configNode)) return "unknown"; // indirect config — can't verify
  for (const prop of configNode.properties) {
    if (t.isSpreadElement(prop)) return "unknown"; // spread may carry inputSchema
    if (t.isObjectProperty(prop) || t.isObjectMethod(prop)) {
      const key = prop.key;
      if (prop.computed) {
        // A computed key that is a static string literal is knowable; a dynamic
        // computed key might be "inputSchema", so don't false-accuse.
        if (t.isStringLiteral(key)) {
          if (key.value === "inputSchema") return true;
        } else {
          return "unknown";
        }
      } else {
        const name = t.isIdentifier(key) ? key.name : t.isStringLiteral(key) ? key.value : undefined;
        if (name === "inputSchema") return true;
      }
    }
  }
  return false;
}

/** For legacy `.tool()`: is a schema present among the middle (non-name, non-handler) args? */
function legacyHasSchema(middle: t.Node[]): boolean | "unknown" {
  let sawIndirect = false;
  for (const arg of middle) {
    if (t.isObjectExpression(arg)) return true; // ZodRawShape literal
    if (t.isStringLiteral(arg) || t.isTemplateLiteral(arg)) continue; // description
    // Anything else (identifier, z.object(...), array, etc.) — a schema may be
    // supplied indirectly; stay conservative rather than false-accuse.
    sawIndirect = true;
  }
  return sawIndirect ? "unknown" : false;
}

export const requireToolInputSchema: Rule = {
  id: "require-tool-input-schema",
  title: "tool handler reads input fields but no input schema is declared",
  rationale:
    "A handler that destructures fields from its first argument needs a declared input schema; without one the SDK passes no validated arguments object, so those fields are undefined and unvalidated.",
  check(ast: File, ctx: RuleContext): Finding[] {
    if (!ctx.importsMcpSdk) return [];
    const findings: Finding[] = [];

    const visit = (call: AnyCall) => {
      const method = calleeProperty(call);
      if (method !== "tool" && method !== "registerTool") return;
      const args = call.arguments;
      if (args.length < 2) return;
      if (!looksLikeToolName(args[0])) return;

      const handler = asFunction(args[args.length - 1] as t.Node);
      if (!handler) return; // can't analyze without seeing the handler inline
      if (!handlerConsumesNamedInput(handler)) return; // parameterless / non-destructured: correct, don't flag

      let schemaState: boolean | "unknown";
      if (method === "registerTool") {
        schemaState = configHasInputSchema(args[1] as t.Node);
      } else {
        const middle = args.slice(1, args.length - 1) as t.Node[];
        schemaState = legacyHasSchema(middle);
      }
      if (schemaState !== false) return; // present or unverifiable — stay silent

      findings.push({
        ruleId: requireToolInputSchema.id,
        severity: "error",
        message: `Tool registered with ${method}(...) has a handler that destructures input fields but declares no input schema; those fields will be undefined/unvalidated at runtime.`,
        file: ctx.file,
        position: positionOf(call),
        snippet: snippetOf(ctx.code, call),
        hint:
          method === "registerTool"
            ? "Add an `inputSchema` (zod raw shape) to the registerTool config object."
            : "Pass a zod raw-shape params schema before the handler: server.tool(name, { field: z.string() }, handler)."
      });
    };

    traverse(ast, {
      CallExpression(path) {
        visit(path.node);
      },
      OptionalCallExpression(path) {
        visit(path.node);
      }
    });
    return findings;
  }
};
