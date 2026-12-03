import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readConfigFile, sys } from "typescript";
import { z } from "zod";

// The path aliases are written twice: tsconfig.json's, which the type check
// reads, and .swcrc's, which the build, the image and the dev stack compile
// with (and vitest.config.mts reads). An alias only tsconfig.json
// knows passes the checks and the tests, then fails the API's start
const root = join(__dirname, "..", "..", "..");

const Paths = z.record(z.string(), z.array(z.string()));
const TsConfig = z.object({ compilerOptions: z.object({ paths: Paths }) });
const SwcConfig = z.object({ jsc: z.object({ paths: Paths }) });

const tsconfigPaths = () => {
  const read = readConfigFile(join(root, "tsconfig.json"), (path) =>
    sys.readFile(path),
  );
  expect(read.error).toBeUndefined();
  return TsConfig.parse(read.config).compilerOptions.paths;
};

const swcPaths = () =>
  SwcConfig.parse(JSON.parse(readFileSync(join(root, ".swcrc"), "utf8"))).jsc
    .paths;

describe("[Unit] Path aliases", () => {
  it("Should give .swcrc the aliases of tsconfig.json", () => {
    const aliases = tsconfigPaths();

    expect(Object.keys(aliases).length).toBeGreaterThan(0);
    expect(swcPaths()).toEqual(aliases);
  });
});
