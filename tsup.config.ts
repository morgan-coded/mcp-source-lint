import { defineConfig } from "tsup";

export default defineConfig({
  // Two entries: the CLI (the published `bin`) and the library API (index).
  entry: ["src/cli.ts", "src/index.ts"],
  format: ["esm"],
  target: "node18",
  outDir: "dist",
  clean: true,
  dts: false,
  sourcemap: true,
  splitting: false,
  shims: false
  // tsup preserves the `#!/usr/bin/env node` shebang at the top of src/cli.ts
  // and marks the output executable, so no banner is needed.
});
