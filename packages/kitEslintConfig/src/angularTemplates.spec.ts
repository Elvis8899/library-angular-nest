import { ESLint } from "eslint";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { kitAngularTemplates } from "./angularTemplates.js";

const templates = join(import.meta.dirname, "..", "test", "templates");

describe("kitAngularTemplates", () => {
  it("Should lint the templates, inline ones too, and leave the directives to Oxlint", async () => {
    const eslint = new ESLint({
      cwd: templates,
      overrideConfigFile: true,
      overrideConfig: kitAngularTemplates(),
    });
    const results = await eslint.lintFiles(["**/*.html", "**/*.ts"]);
    expect(
      Object.fromEntries(
        results.map((result) => [
          result.filePath.slice(templates.length + 1),
          result.messages.map((message) => message.ruleId ?? message.message),
        ]),
      ),
    ).toEqual({
      "inline.component.ts": ["@angular-eslint/template/alt-text"],
      "page.html": ["@angular-eslint/template/alt-text"],
    });
  });
});
