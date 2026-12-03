import { kitConfig, noRestrictedImports } from "@elvis8899/kit-eslint-config";
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs";
import { defineConfig } from "eslint/config";

// Commands and queries name what they answer, and the decorators check
// their handlers against it
const nestCqrs = [
  {
    name: "@nestjs/cqrs",
    message: "Import from @shared/utils/application/cqrs.",
  },
];
// Subscribers name a domain event, and the decorator checks the payload they
// take against it
const nestEventEmitter = [
  {
    name: "@nestjs/event-emitter",
    message: "Subscribe with @shared/domainEventPublisher/onDomainEvent.",
  },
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
    restrictedImports: { paths: [...nestCqrs, ...nestEventEmitter] },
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
    },
  }),
  {
    // The files that wrap @nestjs/cqrs and @nestjs/event-emitter
    files: [
      "src/modules/shared/utils/application/cqrs.ts",
      "src/modules/shared/domainEventPublisher/*.ts",
    ],
    rules: { "no-restricted-imports": noRestrictedImports() },
  },
  {
    // The seed and the scripts are command-line tools: they report progress
    files: ["prisma/seed.ts", "scripts/**/*.ts"],
    rules: { "no-console": "off" },
  },
);
