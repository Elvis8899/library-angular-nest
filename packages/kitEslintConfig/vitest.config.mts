import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.spec.ts"],
    // Type-aware linting starts a TypeScript program per run
    testTimeout: 60_000,
    coverage: {
      include: ["src/**/*.ts"],
      // Only hands the process's own things to what the specs check
      exclude: ["src/updates/bin.ts", "**/*.d.ts"],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
