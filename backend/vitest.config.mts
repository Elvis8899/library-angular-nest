import { defineConfig } from "vitest/config";

// The specs run as the API does, on Bun (`bun --bun vitest`): Vite strips the
// types with the settings of tsconfig.json, which Bun reads too
// (useDefineForClassFields among them), and resolves its path aliases
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    clearMocks: true,
    bail: 1,
    // More workers gain little: each loads the app again, and the database
    // suites copy the test database once per worker. VITEST_MAX_WORKERS sets
    // another count (the pre-push hook, beside the frontend's suite)
    maxWorkers: Number(process.env.VITEST_MAX_WORKERS) || "50%",
    // Each spec builds its own container or app, so the files of a worker
    // share its imports instead of loading them again: 2-5x faster
    isolate: false,
    projects: [
      {
        extends: true,
        // Fakes instead of a database
        test: {
          name: "unit",
          include: ["test/**/*.unit-spec.ts"],
          // Every command that succeeds tells its screens, and every
          // refusal is one its routes document
          setupFiles: [
            "test/util/screenChanges.ts",
            "test/util/routeErrors.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "database",
          include: ["test/**/*.inte-spec.ts", "test/**/*.e2e-spec.ts"],
          // One database per worker, copied from the test database
          globalSetup: ["test/globalSetup.ts"],
          setupFiles: [
            "test/util/useWorkerDatabase.ts",
            "test/util/screenChanges.ts",
            "test/util/routeErrors.ts",
          ],
        },
      },
    ],
    // On with --coverage. The test:unit, test:inte and test:e2e scripts
    // narrow `include` to the code their suites cover.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // main.ts only listens; the e2e tests run src/app.setup.ts
      exclude: ["src/main.ts"],
      reporter: ["json", "text-summary", "lcov", "clover", "json-summary"],
      thresholds: {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    },
  },
});
