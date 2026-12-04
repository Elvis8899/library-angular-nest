import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExternalPluginEntry, OxlintConfig, OxlintOverride } from "oxlint";
import { oxlintBase } from "./oxlintBase.js";
import {
  namingRules,
  relativeImports,
  type NamingOptions,
  type RestrictedImports,
} from "./shared.js";

export interface KitOxlintOptions {
  /** Files nothing lints (generated code, coverage reports). */
  ignores?: string[];
  /** Imports the files can't use, besides relative ones. */
  restrictedImports?: RestrictedImports;
  /** No `as` type assertions (`as const` is still allowed). */
  noTypeAssertions?: boolean;
  /** Where file and folder names must be camelCase. */
  naming?: NamingOptions;
  /** Specs and test helpers, where the `no-unsafe-*` rules are off. */
  specFiles?: string[];
  /** The app's JS plugins (`"@angular-eslint/eslint-plugin"`). */
  jsPlugins?: ExternalPluginEntry[];
  /** The app's rules, in Oxlint's names (`typescript/…`), over the kit's. */
  rules?: OxlintConfig["rules"];
  /** The app's config for some files (the scripts' `no-console`). */
  overrides?: OxlintOverride[];
}

/** The `no-restricted-imports` rule: relative imports, and the given ones.
 * For an override that changes what some files may import. */
export const oxlintRestrictedImports = ({
  paths,
  patterns = [],
}: RestrictedImports = {}): ["error", Record<string, unknown>] => [
  "error",
  {
    patterns: [...relativeImports, ...patterns],
    ...(paths?.length && { paths }),
  },
];

// The kit's plugin beside this module (oxlintPlugin.js, or .ts in the specs)
const kitPlugin = fileURLToPath(
  new URL(
    `./oxlintPlugin${extname(fileURLToPath(import.meta.url))}`,
    import.meta.url,
  ),
);

const anyInSpecs = {
  "typescript/no-unsafe-argument": "off",
  "typescript/no-unsafe-assignment": "off",
  "typescript/no-unsafe-call": "off",
  "typescript/no-unsafe-member-access": "off",
  "typescript/no-unsafe-return": "off",
} as const;

const namingOverride = (naming: NamingOptions): OxlintOverride => ({
  ...namingRules(naming),
  ...(naming.ignores && { excludeFiles: naming.ignores }),
  jsPlugins: ["eslint-plugin-check-file"],
});

/**
 * The Oxlint config the kit's apps share, type-aware (oxlint-tsgolint:
 * TypeScript 7, outside Node's heap): `kitConfig`'s rules in Oxlint's names
 * (`oxlintBase`, generated from it), its bans (relative imports and the
 * app's, labels, `with`, setters through the kit's plugin), unused disable
 * directives and a bare `eslint-disable` as errors, and the options'
 * additions. Neither ESLint nor TypeScript 6 is needed.
 *
 *   // oxlint.config.mts
 *   export default kitOxlintConfig({ naming: { roots: ["src"] } });
 */
export const kitOxlintConfig = (
  options: KitOxlintOptions = {},
): OxlintConfig => ({
  ...oxlintBase,
  plugins: ["typescript", "unicorn"],
  options: { typeAware: true, reportUnusedDisableDirectives: "error" },
  ...(options.ignores && { ignorePatterns: options.ignores }),
  jsPlugins: [
    { name: "kit", specifier: kitPlugin },
    ...(options.jsPlugins ?? []),
  ],
  rules: {
    ...oxlintBase.rules,
    "no-restricted-imports": oxlintRestrictedImports(options.restrictedImports),
    "no-labels": "error",
    "kit/no-setters": "error",
    "unicorn/no-abusive-eslint-disable": "error",
    ...(options.noTypeAssertions && {
      "typescript/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ],
    }),
    ...options.rules,
  },
  overrides: [
    ...oxlintBase.overrides,
    ...(options.specFiles
      ? [{ files: options.specFiles, rules: anyInSpecs }]
      : []),
    ...(options.naming ? [namingOverride(options.naming)] : []),
    ...(options.overrides ?? []),
  ],
});
