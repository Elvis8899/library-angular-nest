import {
  kitOxlintConfig,
  oxlintRestrictedImports,
} from "@elvis8899/kit-eslint-config/oxlint";

// The kit's rules for a kit-angular app (@elvis8899/kit-eslint-config/oxlint,
// its README: typescript-eslint's strictTypeChecked and stylisticTypeChecked
// in Oxlint's names, type-aware, angular-eslint's TypeScript rules, no
// relative imports, camelCase names, HttpClient only in ApiService, Angular's
// idioms) with this app's files. The templates' rules are ESLint's
// (eslint.config.mts)
export default kitOxlintConfig({
  preset: "angular",
  // The specs' helpers, beside the specs
  specFiles: ["src/app/shared/utils/test/**/*.ts"],
  // ApiService builds the query strings too
  restrictedImports: {
    paths: [
      {
        name: "@angular/common/http",
        importNames: ["HttpParams"],
        message: "Call the API with ApiService (@elvis8899/kit-angular).",
      },
    ],
  },
  // Translation files keep their locale codes (en-US)
  naming: {
    roots: ["src"],
    ignores: ["src/app/shared/i18n/translations/*-*.ts"],
  },
  overrides: [
    {
      // The specs of what HttpClient's requests go through: the
      // interceptors and the app's providers
      files: [
        "src/app/app.config.spec.ts",
        "src/app/shared/interceptors/*.spec.ts",
      ],
      rules: { "no-restricted-imports": oxlintRestrictedImports() },
    },
  ],
});
