import { execFile } from "node:child_process";
import { rm, writeFile } from "node:fs/promises";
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
      "src/abusiveDisable.ts": [unused, "unicorn(no-abusive-eslint-disable)"],
      "src/BadFolder/inside.ts": ["check-file(folder-naming-convention)"],
      "src/cast.ts": ["typescript(consistent-type-assertions)"],
      "src/logged.ts": ["eslint(no-console)"],
      "src/nested/parentImport.ts": ["eslint(no-restricted-imports)"],
      "src/relative.ts": ["eslint(no-restricted-imports)"],
      "src/setter.ts": ["kit(no-setters)"],
      "src/unsafe.ts": ["typescript(no-unsafe-member-access)"],
      "src/unusedDisable.ts": [unused],
      "src/usesZod.ts": ["eslint(no-restricted-imports)"],
    });
  });

  it("Should leave out what isn't asked for", async () => {
    expect(await findings(kitOxlintConfig())).toEqual({
      "src/abusiveDisable.ts": [unused, "unicorn(no-abusive-eslint-disable)"],
      "src/logged.ts": ["eslint(no-console)"],
      "src/matchers.spec.ts": ["typescript(no-unsafe-member-access)"],
      "src/nested/parentImport.ts": ["eslint(no-restricted-imports)"],
      "src/relative.ts": ["eslint(no-restricted-imports)"],
      "src/setter.ts": ["kit(no-setters)"],
      "src/unsafe.ts": ["typescript(no-unsafe-member-access)"],
      "src/unusedDisable.ts": [unused],
    });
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
    const context: RuleContext = { report: vi.fn() };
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
});
