/**
 * File discovery, confined to the target directory.
 *
 * Resolves a directory (or single file) into the list of supported source files
 * to lint, applying the same default ignores ast-lens-mcp uses. Symlinks are
 * not followed.
 */
import fg from "fast-glob";
import { promises as fs } from "node:fs";
import path from "node:path";
import { isSupportedFile } from "./parser.js";

export const DEFAULT_IGNORE = [
  "**/node_modules/**",
  "**/.git/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/.next/**",
  "**/.turbo/**",
  "**/.cache/**"
];

const SUPPORTED_GLOB = "**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}";

export interface DiscoverResult {
  files: string[];
  truncated: boolean;
}

/** True when `child` is the same as or nested under `parent` (both absolute). */
export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Resolve a target (file or directory) into a sorted list of absolute, supported
 * source files. A single supported file returns just itself; a directory is
 * globbed recursively with the default ignores.
 */
export async function discoverFiles(target: string, maxFiles = 5000): Promise<DiscoverResult> {
  const abs = path.resolve(target);
  let stat: Awaited<ReturnType<typeof fs.stat>> | undefined;
  try {
    stat = await fs.stat(abs);
  } catch {
    stat = undefined;
  }

  if (stat?.isFile()) {
    return { files: isSupportedFile(abs) ? [abs] : [], truncated: false };
  }
  if (!stat?.isDirectory()) {
    return { files: [], truncated: false };
  }

  const matches = await fg(SUPPORTED_GLOB, {
    cwd: abs,
    ignore: DEFAULT_IGNORE,
    absolute: true,
    onlyFiles: true,
    dot: false,
    followSymbolicLinks: false,
    suppressErrors: true
  });
  const unique = Array.from(new Set(matches.filter(isSupportedFile))).sort();
  if (unique.length > maxFiles) {
    return { files: unique.slice(0, maxFiles), truncated: true };
  }
  return { files: unique, truncated: false };
}

/** Make an absolute path relative to root for display (forward slashes). */
export function toDisplayPath(root: string, abs: string): string {
  const rel = path.relative(root, abs);
  return rel === "" ? path.basename(abs) : rel.split(path.sep).join("/");
}

/** Heuristic: is this file a test or build script (excluded from process-wide rules)? */
export function isTestOrScript(displayPath: string): boolean {
  return (
    /(^|\/)(test|tests|__tests__|scripts?)\//.test(displayPath) ||
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(displayPath)
  );
}
