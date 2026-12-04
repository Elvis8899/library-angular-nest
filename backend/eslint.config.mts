import { kitConfig, noRestrictedImports } from "@elvis8899/kit-eslint-config";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import { defineConfig } from "eslint/config";

// The server is @elvis8899/kit-server's: NestJS is gone, and so is the
// reflection its decorators needed
const noNest = [
  { name: "nestjs-pino", message: "Log with @elvis8899/kit-server's Logger." },
  {
    name: "reflect-metadata",
    message: "Declare a class's dependencies with injectable.",
  },
];
const noNestPatterns = [
  { group: ["@nestjs/*"], message: "The server is @elvis8899/kit-server's." },
];

export default defineConfig(
  // The kit's rules (@elvis8899/kit-eslint-config): typescript-eslint's
  // strictTypeChecked and stylisticTypeChecked, Prettier, no relative imports,
  // camelCase names
  kitConfig({
    tsconfigRootDir: import.meta.dirname,
    // Written by prisma generate, and the coverage report
    ignores: ["prisma/generated/**", "coverage/**"],
    extends: [comments.recommended],
    restrictedImports: { paths: noNest, patterns: noNestPatterns },
    // Casts go through FPF.unsafeCoerce, which makes them easy to spot;
    // `as const` is still allowed
    noTypeAssertions: true,
    untypedFiles: ["**/*.{js,mjs,d.ts}"],
    naming: { roots: ["src", "test", "prisma", "scripts"] },
    rules: {
      "@typescript-eslint/no-unsafe-member-access": [
        "error",
        { allowOptionalChaining: true },
      ],
      "@eslint-community/eslint-comments/require-description": [
        "error",
        { ignore: [] },
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-extraneous-class": "off",
      // Ports are abstract classes that factories and specs' fakes provide as
      // plain values of their shape: the types are structural on purpose
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
    },
  }),
  {
    // The seed and the scripts are command-line tools: they report progress
    files: ["prisma/seed.ts", "scripts/**/*.ts"],
    rules: { "no-console": "off" },
  },
);
