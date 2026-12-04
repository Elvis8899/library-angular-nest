import { kitConfig, noRestrictedImports } from "@elvis8899/kit-eslint-config";
import angular from "angular-eslint";
import { defineConfig } from "eslint/config";

export default defineConfig(
  {
    // Templates: the .html files and, through the processor below, inline ones
    files: ["**/*.html"],
    extends: [
      ...angular.configs.templateRecommended,
      ...angular.configs.templateAccessibility,
    ],
  },
  // The kit's rules (@elvis8899/kit-eslint-config): typescript-eslint's
  // strictTypeChecked and stylisticTypeChecked, Prettier, no relative imports,
  // camelCase names
  kitConfig({
    tsconfigRootDir: import.meta.dirname,
    files: ["**/*.ts"],
    extends: [...angular.configs.tsRecommended],
    // Lints inline templates with the .html files' rules
    processor: angular.processInlineTemplates,
    // Vitest's asymmetric matchers (expect.objectContaining…) and the calls
    // spies record are `any`
    specFiles: ["**/*.spec.ts", "src/app/shared/utils/test/**/*.ts"],
    // The API is called through the kit's ApiService, typed by the
    // contracts' routes (src/app/apiRoutes.d.ts)
    restrictedImports: {
      paths: [
        {
          name: "@angular/common/http",
          importNames: ["HttpClient", "HttpParams"],
          message: "Call the API with ApiService (@elvis8899/kit-angular).",
        },
      ],
    },
    // Translation files keep their locale codes (en-US)
    naming: {
      roots: ["src"],
      extensions: ["ts", "html"],
      ignores: ["src/app/shared/i18n/translations/*-*.ts"],
    },
    rules: {
      // `() => this.saved.emit()` and the like: a shorthand arrow that
      // returns a void call is how callbacks are written
      "@typescript-eslint/no-confusing-void-expression": [
        "error",
        { ignoreArrowShorthand: true },
      ],
      // Trusts that every index exists (no noUncheckedIndexedAccess here, as
      // the backend has), so it calls needed guards on rows[i] unnecessary
      "@typescript-eslint/no-unnecessary-condition": "off",
      // Assertions are allowed here, `as` and `!` alike (the backend allows
      // neither): a validated form's required values are still typed nullable
      "@typescript-eslint/no-non-null-assertion": "off",
      // Components and directives can be empty classes: their decorator is
      // what they are
      "@typescript-eslint/no-extraneous-class": [
        "error",
        { allowWithDecorator: true },
      ],
      // Angular's own API: output<void>(), Subject<void>
      "@typescript-eslint/no-invalid-void-type": "off",
      // Angular's validators (Validators.required) are static functions meant
      // to be passed around, and specs pass spied methods to expect()
      "@typescript-eslint/unbound-method": "off",
      // Angular's options are classes passed as literals (MatDialogConfig),
      // and specs build the router's snapshots and stand-ins as plain values
      // of their shape
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
      // Specs reach private members with obj["member"], which TypeScript allows
      "@typescript-eslint/dot-notation": [
        "error",
        {
          allowPrivateClassPropertyAccess: true,
          allowProtectedClassPropertyAccess: true,
        },
      ],
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        { allowNumber: true },
      ],
      "@angular-eslint/directive-selector": [
        "error",
        {
          type: "attribute",
          prefix: "app",
          style: "camelCase",
        },
      ],
      "@angular-eslint/component-selector": [
        "error",
        {
          type: "element",
          prefix: "app",
          style: "kebab-case",
        },
      ],
    },
  }),
  {
    // The specs of what HttpClient's requests go through: the interceptors
    // and the app's providers
    files: [
      "src/app/app.config.spec.ts",
      "src/app/shared/interceptors/*.spec.ts",
    ],
    rules: { "no-restricted-imports": noRestrictedImports() },
  },
);
