import { kitOxlintConfig } from "@elvis8899/kit-eslint-config/oxlint";

// The kit's rules for a kit-server app (@elvis8899/kit-eslint-config/oxlint,
// its README: typescript-eslint's strictTypeChecked and stylisticTypeChecked
// in Oxlint's names, type-aware, no relative imports, camelCase names; no
// Nest, no `as`, `_` names unused) with this app's files
export default kitOxlintConfig({
  preset: "server",
  // Written by prisma generate, the coverage report, and plain scripts
  ignores: ["prisma/generated/**", "coverage/**", "**/*.{js,mjs}"],
  naming: { roots: ["src", "test", "prisma", "scripts"] },
  overrides: [
    {
      // The seed and the scripts are command-line tools: they report progress
      files: ["prisma/seed.ts", "scripts/**/*.ts"],
      rules: { "no-console": "off" },
    },
  ],
});
