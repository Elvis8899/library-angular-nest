import { appRunChecks } from "@test/util/runChecks";

// A setup file: Vitest runs it before each spec file. The checks read the
// routes once per worker, and fail a test whose use case runs they refuse
beforeAll(async () => {
  await appRunChecks.ready();
});

afterEach(() => {
  expect(
    appRunChecks.failures(),
    "use case runs the run checks refuse",
  ).toEqual([]);
});
