import angular from "angular-eslint";
import { defineConfig, type Config } from "eslint/config";
import tseslint from "typescript-eslint";

/**
 * The ESLint config an Angular app linted by Oxlint (`kitOxlintConfig({
 * preset: "angular" })`) keeps for what Oxlint can't parse: angular-eslint's
 * template rules, recommended and accessibility, on the `.html` files and,
 * through its processor, the components' inline templates. It needs no type
 * information, and leaves unused disable directives to Oxlint, which knows
 * every rule.
 *
 *   // eslint.config.mts
 *   export default kitAngularTemplates();
 */
export const kitAngularTemplates = (): Config[] =>
  defineConfig(
    {
      files: ["**/*.html"],
      extends: [
        ...angular.configs.templateRecommended,
        ...angular.configs.templateAccessibility,
      ],
    },
    {
      files: ["**/*.ts"],
      languageOptions: { parser: tseslint.parser },
      // A directive in a .ts file names typescript-eslint's rules, which
      // Oxlint runs: registered, so it resolves
      plugins: { "@typescript-eslint": tseslint.plugin },
      processor: angular.createProcessor(),
    },
    { linterOptions: { reportUnusedDisableDirectives: "off" } },
  );
