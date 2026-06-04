/**
 * Project-level MCP transport detection.
 *
 * Whether a console/stdout write is a bug depends entirely on the transport:
 * a stdio server multiplexes JSON-RPC over stdout, so any extra stdout write
 * corrupts the protocol — but an HTTP/SSE server logs to stdout freely. We
 * detect transport once for the whole project by looking for the SDK's
 * transport classes (as imported names or `new X()` callees).
 */
import type { File } from "@babel/types";
import * as t from "@babel/types";
import { traverse } from "./traverse.js";
import type { TransportMode } from "./types.js";

const STDIO = new Set(["StdioServerTransport"]);
const HTTP = new Set(["StreamableHTTPServerTransport", "SSEServerTransport"]);

// Raw-source fallbacks so a file that FAILS to parse (the exact "my server
// source is broken" case this tool targets) still contributes its transport
// signal instead of silently degrading the whole project to "unknown".
const STDIO_RE = /\bStdioServerTransport\b/;
const HTTP_RE = /\b(?:StreamableHTTPServerTransport|SSEServerTransport)\b/;

/** Names referenced anywhere in a file (imports, `new X`, bare identifiers). */
function referencedNames(ast: File): Set<string> {
  const names = new Set<string>();
  try {
    traverse(ast, {
      ImportSpecifier(path) {
        const imported = path.node.imported;
        if (t.isIdentifier(imported)) names.add(imported.name);
        names.add(path.node.local.name);
      },
      Identifier(path) {
        names.add(path.node.name);
      }
    });
  } catch {
    // Some real repos contain intentionally-invalid fixtures that parse but
    // fail Babel scope construction during traversal (for example duplicate
    // import/local declarations). Transport detection should degrade for that
    // file, not crash the whole project.
  }
  return names;
}

/** The transport a SINGLE file itself signals, if any (undefined = no local signal). */
export function fileTransport(ast: File): TransportMode | undefined {
  const names = referencedNames(ast);
  for (const n of names) if (STDIO.has(n)) return "stdio";
  for (const n of names) if (HTTP.has(n)) return "http";
  return undefined;
}

export interface TransportInfo {
  mode: TransportMode;
  /**
   * True when BOTH a stdio and an http/sse transport are referenced — a
   * multi-transport server (e.g. a launcher that selects a transport at
   * runtime). stdout writes are only corrupting in stdio mode there, so they
   * are ambiguous rather than definite errors.
   */
  multi: boolean;
}

/**
 * Decide the transport for the whole project. stdio wins if seen anywhere (it
 * is the failure-prone one); otherwise http; otherwise unknown. Considers both
 * parsed ASTs and the raw source of every readable file (including ones that
 * failed to parse), so a broken stdio entrypoint is not missed. Also reports
 * whether the project is multi-transport.
 */
export function detectProjectTransportInfo(asts: File[], rawSources: string[]): TransportInfo {
  let hasStdio = false;
  let hasHttp = false;
  for (const ast of asts) {
    const tmode = fileTransport(ast);
    if (tmode === "stdio") hasStdio = true;
    else if (tmode === "http") hasHttp = true;
  }
  for (const s of rawSources) {
    if (STDIO_RE.test(s)) hasStdio = true;
    if (HTTP_RE.test(s)) hasHttp = true;
  }
  const mode: TransportMode = hasStdio ? "stdio" : hasHttp ? "http" : "unknown";
  return { mode, multi: hasStdio && hasHttp };
}

/** Convenience: just the project transport mode. */
export function detectProjectTransport(asts: File[], rawSources: string[]): TransportMode {
  return detectProjectTransportInfo(asts, rawSources).mode;
}
