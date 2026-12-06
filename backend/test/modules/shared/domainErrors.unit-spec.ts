import {
  domainErrorProblems,
  moduleExports,
} from "@elvis8899/kit-server/testing";

// Every module's errors: src/modules/<module>/domain/*.errors.ts
const errorFiles = () =>
  moduleExports({
    dir: "src/modules",
    pattern: /^\w+\/domain\/\w+\.errors\.ts$/,
    // Resolved when it runs, through the alias
    load: (path) => import(/* @vite-ignore */ `@modules/${path}`),
  });

/**
 * Every domain error against its own declaration (the kit's
 * domainErrorProblems), so a new one needs no case here: each is the kind
 * and code it declares, its message readable, every factory builds one,
 * and no two share a code. The frontend translates errors by code
 * (errors.<code> in its pt-BR.ts; translationKeys.spec.ts checks each has
 * one), and contractErrorCodes.unit-spec.ts that each listed code is used.
 */
describe("[Unit] Domain errors", () => {
  it("Should hold every module's errors to their declarations", async () => {
    const files = await errorFiles();

    // auth, book, rental and user
    expect(files.length).toBeGreaterThanOrEqual(4);
    expect(domainErrorProblems(files)).toEqual([]);
  });
});
