import eslint from "@eslint/js";
import checkFile from "eslint-plugin-check-file";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import { defineConfig, type Config } from "eslint/config";
import tseslint from "typescript-eslint";
import {
  namingRules,
  relativeImports,
  type NamingOptions,
  type RestrictedImports,
} from "./shared.js";

export {
  relativeImports,
  type NamingOptions,
  type RestrictedImports,
  type RestrictedPath,
  type RestrictedPattern,
} from "./shared.js";

// A config object that may extend others, as defineConfig takes it
type Block = Exclude<Parameters<typeof defineConfig>[0], readonly unknown[]>;
type Rules = NonNullable<Block["rules"]>;

export interface KitConfigOptions {
  /** The folder the type-aware rules find the tsconfig from:
   * `import.meta.dirname`. */
  tsconfigRootDir: string;
  /** The files the TypeScript rules apply to; every file linted when left
   * out. */
  files?: string[];
  /** Files nothing lints (generated code, coverage reports). */
  ignores?: string[];
  /** Configs the TypeScript files extend after the kit's base and before
   * Prettier's: `angular.configs.tsRecommended`, eslint-comments'
   * `recommended`. */
  extends?: NonNullable<Block["extends"]>;
  /** A processor for the TypeScript files (`angular.processInlineTemplates`). */
  processor?: Block["processor"];
  /** The app's rules for the TypeScript files, over the kit's. */
  rules?: Rules;
  /** Imports the TypeScript files can't use, besides relative ones: a
   * framework's that an app wraps, a client only one service may use. */
  restrictedImports?: RestrictedImports;
  /** No `as` type assertions (`as const` is still allowed). */
  noTypeAssertions?: boolean;
  /** Files linted without type information (`["**\/*.{js,mjs,d.ts}"]`). */
  untypedFiles?: string[];
  /** Where file and folder names must be camelCase. */
  naming?: NamingOptions;
  /** Specs and test helpers, where Vitest's asymmetric matchers and the
   * calls spies record are `any`: the `no-unsafe-*` rules are off there. */
  specFiles?: string[];
}

/**
 * The `no-restricted-imports` rule: relative imports, and the given ones.
 * For a config object that changes what some files may import (a wrapper
 * of a banned module), since a rule set again replaces it whole.
 */
export const noRestrictedImports = ({
  paths,
  patterns = [],
}: RestrictedImports = {}): Rules[string] => [
  "error",
  {
    patterns: [...relativeImports, ...patterns],
    ...(paths?.length && { paths }),
  },
];

// The relaxations and additions both apps share over strictTypeChecked and
// stylisticTypeChecked
const sharedRules: Rules = {
  "no-console": "error",
  // `text.trim() || null`: an empty text means none
  "@typescript-eslint/prefer-nullish-coalescing": [
    "error",
    { ignorePrimitives: { string: true } },
  ],
  // Its rewrite of `x === null || x.y === null` (`x?.y === null`) is false
  // for a null x
  "@typescript-eslint/prefer-optional-chain": "off",
  "no-restricted-syntax": [
    "error",
    {
      selector: "LabeledStatement",
      message:
        "Labels are a form of GOTO; using them makes code confusing and hard to maintain and understand.",
    },
    {
      selector: "WithStatement",
      message:
        "`with` is disallowed in strict mode because it makes code impossible to predict and optimize.",
    },
    {
      selector: "MethodDefinition[kind='set']",
      message: "Property setters are not allowed",
    },
  ],
};

/** The `no-unsafe-*` rules, which Vitest's `any` matchers and spies break. */
const anyInSpecs: Rules = {
  "@typescript-eslint/no-unsafe-argument": "off",
  "@typescript-eslint/no-unsafe-assignment": "off",
  "@typescript-eslint/no-unsafe-call": "off",
  "@typescript-eslint/no-unsafe-member-access": "off",
  "@typescript-eslint/no-unsafe-return": "off",
};

// File and folder names in camelCase, ignoring suffixes such as .command
const namingConfig = (naming: NamingOptions): Block => ({
  ...namingRules(naming),
  ...(naming.ignores && { ignores: naming.ignores }),
  plugins: { "check-file": checkFile },
});

/**
 * The lint config the kit's apps share, as flat config objects: ESLint's
 * recommended rules, typescript-eslint's `strictTypeChecked` and
 * `stylisticTypeChecked` with the relaxations both apps make, Prettier, no
 * relative imports (and the app's restricted ones), and camelCase names.
 * An app spreads it into its own `defineConfig`, then adds its own objects:
 *
 *   export default defineConfig(
 *     kitConfig({ tsconfigRootDir: import.meta.dirname, naming: { roots: ["src"] } }),
 *     { files: ["scripts/**\/*.ts"], rules: { "no-console": "off" } },
 *   );
 */
export const kitConfig = (options: KitConfigOptions): Config[] =>
  defineConfig(
    options.ignores ? [{ ignores: options.ignores }] : [],
    {
      ...(options.files && { files: options.files }),
      languageOptions: {
        parserOptions: {
          projectService: true,
          tsconfigRootDir: options.tsconfigRootDir,
        },
      },
      extends: [
        eslint.configs.recommended,
        tseslint.configs.strictTypeChecked,
        tseslint.configs.stylisticTypeChecked,
        ...(options.extends ?? []),
        // Includes eslint-config-prettier
        prettierRecommended,
      ],
      ...(options.processor && { processor: options.processor }),
      rules: {
        ...sharedRules,
        "no-restricted-imports": noRestrictedImports(options.restrictedImports),
        ...(options.noTypeAssertions && {
          "@typescript-eslint/consistent-type-assertions": [
            "error",
            { assertionStyle: "never" },
          ],
        }),
        ...options.rules,
      },
    },
    options.untypedFiles
      ? [
          {
            files: options.untypedFiles,
            ...tseslint.configs.disableTypeChecked,
          },
        ]
      : [],
    options.specFiles ? [{ files: options.specFiles, rules: anyInSpecs }] : [],
    options.naming ? [namingConfig(options.naming)] : [],
  );
