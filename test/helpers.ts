import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCode } from "../src/core/parser.js";
import type { Finding, Rule, RuleContext } from "../src/core/types.js";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Absolute path to a named fixture project under test/fixtures/. */
export function fixture(name: string): string {
  return path.join(here, "fixtures", name);
}

/** Parse an inline snippet and run a single rule against it with a default ctx. */
export function runRule(rule: Rule, code: string, ctxOverride: Partial<RuleContext> = {}): Finding[] {
  const res = parseCode(code, "snippet.ts");
  if (!res.ok) throw new Error(`parse failed: ${res.error.message}`);
  const ctx: RuleContext = {
    file: "snippet.ts",
    code,
    transport: "stdio",
    fileDeclaresStdio: false,
    multiTransport: false,
    importsMcpSdk: true,
    isTestOrScript: false,
    ...ctxOverride
  };
  return rule.check(res.value.ast, ctx);
}
