import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Fixtures are sample MCP-server source files analyzed at runtime, not tests.
    exclude: ["test/fixtures/**", "node_modules/**", "dist/**"],
    environment: "node"
  }
});
