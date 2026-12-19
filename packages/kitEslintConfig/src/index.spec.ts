import { ESLint, type Linter } from "eslint";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  kitConfig,
  noRestrictedImports,
  relativeImports,
  type KitConfigOptions,
} from "./index.js";

const fixtures = join(import.meta.dirname, "..", "test", "fixtures");
const unusedDirective =
  "Unused eslint-disable directive (no problems were reported from 'no-console').";

// Each fixture's findings, by file name and rule
const findings = async (options: KitConfigOptions) => {
  const eslint = new ESLint({
    cwd: fixtures,
    overrideConfigFile: true,
    overrideConfig: kitConfig(options),
  });
  const results = await eslint.lintFiles(["src/**/*.ts"]);
  return Object.fromEntries(
    results.map((result) => [
      result.filePath.slice(fixtures.length + 1),
      result.messages.map((message) => message.ruleId ?? message.message),
    ]),
  );
};

// The rule a config object sets, by its files
const ruleOf = (configs: Linter.Config[], rule: string, files?: string[]) =>
  configs.find(
    (config) =>
      config.rules?.[rule] !== undefined &&
      JSON.stringify(config.files) === JSON.stringify(files),
  )?.rules?.[rule];

describe("kitConfig", () => {
  it("Should give a config ESLint lints with, finding what the kit forbids", async () => {
    expect(
      await findings({
        tsconfigRootDir: fixtures,
        noTypeAssertions: true,
        restrictedImports: {
          paths: [{ name: "zod", message: "Use the contracts." }],
        },
        specFiles: ["**/*.spec.ts"],
        naming: { roots: ["src"] },
      }),
    ).toEqual({
      "src/abusiveDisable.ts": [
        "Unused eslint-disable directive (no problems were reported).",
      ],
      "src/BadFolder/inside.ts": ["check-file/folder-naming-convention"],
      "src/BadName.ts": ["check-file/filename-naming-convention"],
      "src/cast.ts": ["@typescript-eslint/consistent-type-assertions"],
      "src/compared.ts": [
        "@typescript-eslint/no-unnecessary-boolean-literal-compare",
      ],
      "src/goodName.ts": [],
      "src/logged.ts": ["no-console"],
      "src/matchers.spec.ts": [],
      "src/nested/parentImport.ts": ["no-restricted-imports"],
      "src/noReason.ts": [],
      "src/relative.ts": ["no-restricted-imports"],
      "src/setter.ts": ["no-restricted-syntax"],
      "src/unsafe.ts": ["@typescript-eslint/no-unsafe-member-access"],
      "src/unusedDisable.ts": [unusedDirective],
      "src/usesZod.ts": ["no-restricted-imports"],
    });
  });

  it("Should leave out what isn't asked for", async () => {
    expect(await findings({ tsconfigRootDir: fixtures })).toEqual({
      "src/abusiveDisable.ts": [
        "Unused eslint-disable directive (no problems were reported).",
      ],
      "src/BadFolder/inside.ts": [],
      "src/BadName.ts": [],
      "src/cast.ts": [],
      "src/compared.ts": [
        "@typescript-eslint/no-unnecessary-boolean-literal-compare",
      ],
      "src/goodName.ts": [],
      "src/logged.ts": ["no-console"],
      "src/matchers.spec.ts": ["@typescript-eslint/no-unsafe-member-access"],
      "src/nested/parentImport.ts": ["no-restricted-imports"],
      "src/noReason.ts": [],
      "src/relative.ts": ["no-restricted-imports"],
      "src/setter.ts": ["no-restricted-syntax"],
      "src/unsafe.ts": ["@typescript-eslint/no-unsafe-member-access"],
      "src/unusedDisable.ts": [unusedDirective],
      "src/usesZod.ts": [],
    });
  });

  it("Should apply the app's files, ignores, configs, processor and rules", () => {
    const processor: Linter.Processor = {
      preprocess: (text) => [text],
      postprocess: (messages) => messages.flat(),
    };
    const configs = kitConfig({
      tsconfigRootDir: fixtures,
      files: ["**/*.ts"],
      ignores: ["generated/**"],
      extends: [{ rules: { "no-alert": "error" } }],
      processor,
      rules: { "no-console": "off" },
      untypedFiles: ["**/*.js"],
      naming: {
        roots: ["src", "test"],
        extensions: ["ts", "html"],
        ignores: ["src/i18n/*-*.ts"],
      },
    });

    expect(configs[0]).toEqual({ ignores: ["generated/**"] });
    expect(ruleOf(configs, "no-alert", ["**/*.ts"])).toBe("error");
    expect(ruleOf(configs, "no-console", ["**/*.ts"])).toBe("off");
    expect(
      configs.some(
        (config) =>
          config.processor === processor &&
          JSON.stringify(config.files) === '["**/*.ts"]',
      ),
    ).toBe(true);
    expect(
      ruleOf(configs, "@typescript-eslint/await-thenable", ["**/*.js"]),
    ).toBe("off");

    const naming = configs.find((config) => config.plugins?.["check-file"]);
    expect(naming).toMatchObject({
      files: ["src/**/*.ts", "src/**/*.html", "test/**/*.ts", "test/**/*.html"],
      ignores: ["src/i18n/*-*.ts"],
      rules: {
        "check-file/filename-naming-convention": [
          "error",
          { "**/*.{ts,html}": "CAMEL_CASE" },
          { ignoreMiddleExtensions: true },
        ],
        "check-file/folder-naming-convention": [
          "error",
          { "src/**/": "CAMEL_CASE", "test/**/": "CAMEL_CASE" },
        ],
      },
    });
  });
});

describe("noRestrictedImports", () => {
  it("Should forbid relative imports, and the given ones besides", () => {
    expect(noRestrictedImports()).toEqual([
      "error",
      { patterns: relativeImports },
    ]);
    const nest = { group: ["@nestjs/*"], message: "No Nest." };
    const http = { name: "@angular/common/http", importNames: ["HttpClient"] };
    expect(noRestrictedImports({ paths: [http], patterns: [nest] })).toEqual([
      "error",
      { patterns: [...relativeImports, nest], paths: [http] },
    ]);
  });
});
