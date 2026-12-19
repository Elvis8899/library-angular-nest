import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { OxlintConfig, OxlintOverride } from "oxlint";
import { describe, expect, it, vi } from "vitest";
import { generatedBase } from "../test/oxlintBase.js";
import { kitOxlintConfig, oxlintRestrictedImports } from "./oxlint.js";
import { oxlintBase } from "./oxlintBase.js";
import kitPlugin, { type RuleContext } from "./oxlintPlugin.js";
import { relativeImports } from "./shared.js";

const fixtures = join(import.meta.dirname, "..", "test", "fixtures");
const oxlint = join(
  dirname(createRequire(import.meta.url).resolve("oxlint/package.json")),
  "bin",
  "oxlint",
);

interface Diagnostic {
  filename: string;
  code?: string;
  message: string;
}

// Oxlint's findings by file, its config written beside the fixtures, where
// it finds check-file and roots its ignores
const findings = async (config: OxlintConfig) => {
  const file = join(fixtures, ".oxlintrc.json");
  await writeFile(file, JSON.stringify(config));
  try {
    const { stdout } = await promisify(execFile)(
      oxlint,
      ["-c", file, "--format", "json", "src"],
      { cwd: fixtures },
    ).catch((error: unknown) => error as { stdout: string });
    const { diagnostics } = JSON.parse(stdout) as {
      diagnostics: Diagnostic[];
    };
    const byFile: Record<string, string[]> = {};
    for (const { filename, code, message } of diagnostics) {
      (byFile[filename] ??= []).push(code ?? message);
    }
    for (const codes of Object.values(byFile)) codes.sort();
    return byFile;
  } finally {
    await rm(file);
  }
};

const unused = "Unused eslint-disable directive (no problems were reported).";
// Every rule off, the kit's that asks why too
const bare = ["unicorn(no-abusive-eslint-disable)"];
// Three directives, the others described or not one
const noReason = Array.from({ length: 3 }, () => "kit(require-description)");

describe("kitOxlintConfig", () => {
  it("Should find what the kit forbids, type-aware, and what the options add", async () => {
    expect(
      await findings(
        kitOxlintConfig({
          noTypeAssertions: true,
          restrictedImports: {
            paths: [{ name: "zod", message: "Use the contracts." }],
          },
          specFiles: ["**/*.spec.ts"],
          naming: { roots: ["src"], ignores: ["src/BadName.ts"] },
        }),
      ),
    ).toEqual({
      "src/abusiveDisable.ts": bare,
      "src/BadFolder/inside.ts": ["check-file(folder-naming-convention)"],
      "src/cast.ts": ["typescript(consistent-type-assertions)"],
      "src/compared.ts": ["typescript(no-unnecessary-boolean-literal-compare)"],
      "src/logged.ts": ["eslint(no-console)"],
      "src/nested/parentImport.ts": ["eslint(no-restricted-imports)"],
      "src/noReason.ts": noReason,
      "src/relative.ts": ["eslint(no-restricted-imports)"],
      "src/setter.ts": ["kit(no-setters)"],
      "src/unsafe.ts": ["typescript(no-unsafe-member-access)"],
      "src/unusedDisable.ts": [unused],
      "src/usesZod.ts": ["eslint(no-restricted-imports)"],
    });
  });

  it("Should leave out what isn't asked for", async () => {
    expect(await findings(kitOxlintConfig())).toEqual({
      "src/abusiveDisable.ts": bare,
      "src/compared.ts": ["typescript(no-unnecessary-boolean-literal-compare)"],
      "src/logged.ts": ["eslint(no-console)"],
      "src/matchers.spec.ts": ["typescript(no-unsafe-member-access)"],
      "src/nested/parentImport.ts": ["eslint(no-restricted-imports)"],
      "src/noReason.ts": noReason,
      "src/relative.ts": ["eslint(no-restricted-imports)"],
      "src/setter.ts": ["kit(no-setters)"],
      "src/unsafe.ts": ["typescript(no-unsafe-member-access)"],
      "src/unusedDisable.ts": [unused],
    });
  });

  it("Should leave a comparison with a boolean as it's written when fixing", async () => {
    // Beside the fixtures, where the packages are found
    const folder = await mkdtemp(join(fixtures, "..", "fixing-"));
    const argv = process.argv;
    try {
      await cp(fixtures, folder, { recursive: true });
      const compared = join(folder, "src", "compared.ts");
      const written = `// eslint-disable-next-line @typescript-eslint/no-unnecessary-boolean-literal-compare -- it may be missing
export const kept = (done: boolean): boolean => done === true;
${await readFile(compared, "utf8")}`;
      await writeFile(compared, written);

      process.argv = [...argv, "--fix"];
      const config = join(folder, ".oxlintrc.json");
      await writeFile(config, JSON.stringify(kitOxlintConfig()));
      const { stdout } = await promisify(execFile)(
        oxlint,
        ["-c", config, "--format", "json", "--fix", "src/compared.ts"],
        { cwd: folder },
      );

      expect(await readFile(compared, "utf8")).toBe(written);
      expect(JSON.parse(stdout)).toMatchObject({ diagnostics: [] });
    } finally {
      process.argv = argv;
      await rm(folder, { recursive: true });
    }
  });

  it("Should apply the app's ignores, plugins, rules and overrides", () => {
    const scripts: OxlintOverride = {
      files: ["scripts/**"],
      rules: { "no-console": "off" },
    };
    const config = kitOxlintConfig({
      ignores: ["generated/**"],
      jsPlugins: ["@angular-eslint/eslint-plugin"],
      rules: { "no-console": "off" },
      overrides: [scripts],
    });

    expect(config.ignorePatterns).toEqual(["generated/**"]);
    expect(config.jsPlugins?.at(-1)).toBe("@angular-eslint/eslint-plugin");
    expect(config.rules?.["no-console"]).toBe("off");
    expect(config.overrides?.at(-1)).toBe(scripts);
  });

  it("Should bring a kit-server app's bans and relaxations with the server preset", async () => {
    expect(await findings(kitOxlintConfig({ preset: "server" }))).toEqual({
      "src/abusiveDisable.ts": bare,
      "src/cast.ts": ["typescript(consistent-type-assertions)"],
      "src/compared.ts": ["typescript(no-unnecessary-boolean-literal-compare)"],
      "src/logged.ts": ["eslint(no-console)"],
      "src/matchers.spec.ts": ["typescript(no-unsafe-member-access)"],
      "src/nested/parentImport.ts": ["eslint(no-restricted-imports)"],
      "src/noReason.ts": noReason,
      "src/relative.ts": ["eslint(no-restricted-imports)"],
      "src/setter.ts": ["kit(no-setters)"],
      "src/unsafe.ts": ["typescript(no-unsafe-member-access)"],
      "src/unusedDisable.ts": [unused],
    });

    const config = kitOxlintConfig({
      preset: "server",
      noTypeAssertions: false,
      restrictedImports: { paths: [{ name: "zod" }] },
      rules: { "typescript/no-extraneous-class": "error" },
    });
    const [, banned] = config.rules?.["no-restricted-imports"] as [
      string,
      { patterns: { group?: string[] }[]; paths: { name: string }[] },
    ];
    expect(banned.paths.map(({ name }) => name)).toEqual([
      "nestjs-pino",
      "reflect-metadata",
      "zod",
    ]);
    expect(banned.patterns.at(-1)?.group).toEqual(["@nestjs/*"]);
    // The app's options win: the base's assertion style, not the ban
    expect(config.rules?.["typescript/consistent-type-assertions"]).toEqual(
      oxlintBase.rules?.["typescript/consistent-type-assertions"],
    );
    expect(config.rules?.["typescript/no-extraneous-class"]).toBe("error");
  });

  it("Should bring a kit-angular app's rules and relaxations with the Angular preset", async () => {
    // The specs are spec files; angular-eslint's plugin loads
    expect(await findings(kitOxlintConfig({ preset: "angular" }))).toEqual({
      "src/abusiveDisable.ts": bare,
      "src/compared.ts": ["typescript(no-unnecessary-boolean-literal-compare)"],
      "src/logged.ts": ["eslint(no-console)"],
      "src/nested/parentImport.ts": ["eslint(no-restricted-imports)"],
      "src/noReason.ts": noReason,
      "src/relative.ts": ["eslint(no-restricted-imports)"],
      "src/setter.ts": ["kit(no-setters)"],
      "src/unsafe.ts": ["typescript(no-unsafe-member-access)"],
      "src/unusedDisable.ts": [unused],
    });

    const config = kitOxlintConfig({
      preset: "angular",
      specFiles: ["src/testing/**/*.ts"],
      naming: { roots: ["src"] },
    });
    expect(config.jsPlugins?.at(-1)).toBe("@angular-eslint/eslint-plugin");
    expect(config.rules).toHaveProperty("@angular-eslint/prefer-standalone");
    expect(config.rules?.["typescript/unbound-method"]).toBe("off");
    expect(config.rules?.["no-restricted-imports"]).toEqual(
      oxlintRestrictedImports({
        paths: [
          {
            name: "@angular/common/http",
            importNames: ["HttpClient"],
            message: "Call the API with ApiService (@elvis8899/kit-angular).",
          },
        ],
      }),
    );
    expect(config.overrides?.map(({ files }) => files).slice(-2)).toEqual([
      ["**/*.spec.ts", "src/testing/**/*.ts"],
      ["src/**/*.ts", "src/**/*.html"],
    ]);
  });

  it("Should start from kitConfig's rules (bun run oxlint:base when this fails)", async () => {
    expect(oxlintBase).toEqual(await generatedBase());
  });
});

describe("oxlintRestrictedImports", () => {
  it("Should forbid relative imports, and the given ones besides", () => {
    expect(oxlintRestrictedImports()).toEqual([
      "error",
      { patterns: relativeImports },
    ]);
    const nest = { group: ["@nestjs/*"], message: "No Nest." };
    const http = { name: "@angular/common/http", importNames: ["HttpClient"] };
    expect(
      oxlintRestrictedImports({ paths: [http], patterns: [nest] }),
    ).toEqual([
      "error",
      { patterns: [...relativeImports, nest], paths: [http] },
    ]);
  });
});

describe("the kit's Oxlint plugin", () => {
  it("Should report setters, not getters or methods", () => {
    const context: RuleContext = {
      report: vi.fn(),
      sourceCode: { getAllComments: () => [] },
    };
    const visit = kitPlugin.rules["no-setters"].create(context);
    const setter = { type: "MethodDefinition", kind: "set" };

    visit.MethodDefinition(setter);
    visit.MethodDefinition({ type: "MethodDefinition", kind: "get" });
    visit.MethodDefinition({ type: "MethodDefinition", kind: "method" });

    expect(context.report).toHaveBeenCalledExactlyOnceWith({
      node: setter,
      messageId: "setter",
    });
  });

  it("Should ask each directive that turns rules off why, and only those", () => {
    const loc = {};
    const reported = (value: string) => {
      const report = vi.fn<RuleContext["report"]>();
      kitPlugin.rules["require-description"]
        .create({
          report,
          sourceCode: { getAllComments: () => [{ value, loc }] },
        })
        .Program();
      return report.mock.calls.map(([problem]) => problem);
    };

    for (const value of [
      " eslint-disable",
      " eslint-disable no-console, no-labels ",
      " eslint-disable-next-line no-console",
      "oxlint-disable-line no-console --",
      " oxlint-disable-next-line no-console --  ",
    ])
      expect(reported(value), value).toEqual([{ loc, messageId: "noReason" }]);
    for (const value of [
      " eslint-disable-next-line no-console -- the command's output",
      "\n  oxlint-disable no-console\n  -- the command's output\n",
      " eslint-enable no-console",
      " eslint-disabled rules are listed here",
      "* eslint-disable no-console",
    ])
      expect(reported(value), value).toEqual([]);
  });
});
