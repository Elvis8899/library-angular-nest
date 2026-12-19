import { createRequire } from "node:module";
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

/** What kind of app the config lints: `"server"`, an app on
 * `@elvis8899/kit-server`; `"angular"`, one on `@elvis8899/kit-angular`.
 * Each brings the kit's bans and the relaxations its apps share. */
export type KitPreset = "server" | "angular";

export interface KitOxlintOptions {
  /** The kind of app, whose bans and relaxations come first; the other
   * options add to them (bans, spec files, plugins) or win (rules). */
  preset?: KitPreset;
  /** Files nothing lints (generated code, coverage reports). */
  ignores?: string[];
  /** Imports the files can't use, besides relative ones. */
  restrictedImports?: RestrictedImports;
  /** No `as` type assertions (`as const` is still allowed); the server
   * preset's default. */
  noTypeAssertions?: boolean;
  /** Where file and folder names must be camelCase (the Angular preset's
   * extensions: `ts` and `html`). */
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

// A rule whose fix changes what the code does: it turns `done === false`
// into `!done`, not the same where the value is missing in spite of its
// type (an answer's older field, a form's). Oxlint can't turn off a fix and
// keep its rule, so a fixing run goes without the rule and a checking one
// tells it. The directives that turn it off somewhere would be unused in
// the first, which leaves those to the second too
const unfixable = "typescript/no-unnecessary-boolean-literal-compare";
const isFixing = () => process.argv.some((arg) => /^--fix(?:-|$)/.test(arg));

const anyInSpecs = {
  "typescript/no-unsafe-argument": "off",
  "typescript/no-unsafe-assignment": "off",
  "typescript/no-unsafe-call": "off",
  "typescript/no-unsafe-member-access": "off",
  "typescript/no-unsafe-return": "off",
} as const;

// What a preset brings, before the app's options
interface Preset {
  restrictedImports: Required<RestrictedImports>;
  noTypeAssertions: boolean;
  specFiles: string[];
  jsPlugins: ExternalPluginEntry[];
  rules: NonNullable<OxlintConfig["rules"]>;
  namingExtensions?: string[];
}

const noPreset: Preset = {
  restrictedImports: { paths: [], patterns: [] },
  noTypeAssertions: false,
  specFiles: [],
  jsPlugins: [],
  rules: {},
};

// A kit-server app: no Nest, the kit's container and logger instead; casts
// through FPF.unsafeCoerce; ports and fakes typed structurally
const serverPreset = (): Preset => ({
  restrictedImports: {
    patterns: [
      {
        group: ["@nestjs/*"],
        message:
          "No Nest: providers declare their dependencies with injectable() (@elvis8899/kit-server), routes are bindRoutes tables, events onDomainEvent subscriptions.",
      },
    ],
    paths: [
      {
        name: "nestjs-pino",
        message: "Log with @elvis8899/kit-server's Logger.",
      },
      {
        name: "reflect-metadata",
        message: "Declare dependencies with injectable().",
      },
    ],
  },
  // Casts go through FPF.unsafeCoerce, which makes them easy to spot
  noTypeAssertions: true,
  specFiles: [],
  jsPlugins: [],
  rules: {
    "typescript/no-unsafe-member-access": [
      "error",
      { allowOptionalChaining: true },
    ],
    "no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      },
    ],
    // Modules of static helpers, and a container's tokens
    "typescript/no-extraneous-class": "off",
    // Fakes stand in for ports and reads, and specs expect errors, as plain
    // values of the class's shape: the types are structural on purpose
    "typescript/no-unsafe-class-instance-assignment": "off",
  },
});

// angular-eslint's recommended TypeScript rules, from the app's install
// (an optional peer, which only the Angular preset loads)
const angularRecommended = (): Record<string, unknown> => {
  const angular = createRequire(import.meta.url)("angular-eslint") as {
    configs: { tsRecommended: { rules?: Record<string, unknown> }[] };
  };
  return Object.assign(
    {},
    ...angular.configs.tsRecommended.map(({ rules }) => rules ?? {}),
  ) as Record<string, unknown>;
};

// A kit-angular app: angular-eslint's TypeScript rules, the API called
// only through ApiService, and Angular's idioms the strict rules refuse
const angularPreset = (): Preset => ({
  restrictedImports: {
    paths: [
      {
        name: "@angular/common/http",
        importNames: ["HttpClient"],
        message: "Call the API with ApiService (@elvis8899/kit-angular).",
      },
    ],
    patterns: [],
  },
  noTypeAssertions: false,
  // Vitest's asymmetric matchers and the calls spies record are `any`
  specFiles: ["**/*.spec.ts"],
  jsPlugins: ["@angular-eslint/eslint-plugin"],
  rules: {
    ...(angularRecommended() as NonNullable<OxlintConfig["rules"]>),
    // `() => this.saved.emit()`: a shorthand arrow returning a void call is
    // how callbacks are written
    "typescript/no-confusing-void-expression": [
      "error",
      { ignoreArrowShorthand: true },
    ],
    // Without noUncheckedIndexedAccess (Angular's default), it calls the
    // needed guards on rows[i] unnecessary
    "typescript/no-unnecessary-condition": "off",
    // A validated form's required values are still typed nullable
    "typescript/no-non-null-assertion": "off",
    // Components and directives are what their decorator says
    "typescript/no-extraneous-class": ["error", { allowWithDecorator: true }],
    // Angular's own API: output<void>(), Subject<void>
    "typescript/no-invalid-void-type": "off",
    // Validators.required and the like are static functions passed around,
    // and specs pass spied methods to expect()
    "typescript/unbound-method": "off",
    // Angular's options are classes passed as literals (MatDialogConfig),
    // and specs build events and snapshots as plain values of their shape
    "typescript/no-unsafe-class-instance-assignment": "off",
    // Specs reach private members with obj["member"], which TypeScript allows
    "typescript/dot-notation": [
      "error",
      {
        allowPrivateClassPropertyAccess: true,
        allowProtectedClassPropertyAccess: true,
      },
    ],
    "typescript/restrict-template-expressions": [
      "error",
      { allowNumber: true },
    ],
    "@angular-eslint/directive-selector": [
      "error",
      { type: "attribute", prefix: "app", style: "camelCase" },
    ],
    "@angular-eslint/component-selector": [
      "error",
      { type: "element", prefix: "app", style: "kebab-case" },
    ],
  },
  namingExtensions: ["ts", "html"],
});

const presets: Record<KitPreset, () => Preset> = {
  server: serverPreset,
  angular: angularPreset,
};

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
 * directives, a bare `eslint-disable` and one that doesn't say why as
 * errors, the preset's bans and relaxations, and the options' additions. Neither ESLint nor TypeScript 6
 * is needed. With `oxlint --fix` it leaves out what only a run without it
 * tells (README, "Fixing"): run both.
 *
 *   // oxlint.config.mts
 *   export default kitOxlintConfig({ preset: "server", naming: { roots: ["src"] } });
 */
export const kitOxlintConfig = (
  options: KitOxlintOptions = {},
): OxlintConfig => {
  const preset = options.preset ? presets[options.preset]() : noPreset;
  const restrictedImports: RestrictedImports = {
    paths: [
      ...preset.restrictedImports.paths,
      ...(options.restrictedImports?.paths ?? []),
    ],
    patterns: [
      ...preset.restrictedImports.patterns,
      ...(options.restrictedImports?.patterns ?? []),
    ],
  };
  const fixing = isFixing();
  const specFiles = [...preset.specFiles, ...(options.specFiles ?? [])];
  const naming = options.naming && {
    ...(preset.namingExtensions && { extensions: preset.namingExtensions }),
    ...options.naming,
  };
  return {
    ...oxlintBase,
    plugins: ["typescript", "unicorn"],
    options: {
      typeAware: true,
      reportUnusedDisableDirectives: fixing ? "off" : "error",
    },
    ...(options.ignores && { ignorePatterns: options.ignores }),
    jsPlugins: [
      { name: "kit", specifier: kitPlugin },
      ...preset.jsPlugins,
      ...(options.jsPlugins ?? []),
    ],
    rules: {
      ...oxlintBase.rules,
      "no-restricted-imports": oxlintRestrictedImports(restrictedImports),
      "no-labels": "error",
      "kit/no-setters": "error",
      "kit/require-description": "error",
      "unicorn/no-abusive-eslint-disable": "error",
      ...((options.noTypeAssertions ?? preset.noTypeAssertions) && {
        "typescript/consistent-type-assertions": [
          "error",
          { assertionStyle: "never" },
        ],
      }),
      ...preset.rules,
      ...(fixing && { [unfixable]: "off" }),
      ...options.rules,
    },
    overrides: [
      ...oxlintBase.overrides,
      ...(specFiles.length ? [{ files: specFiles, rules: anyInSpecs }] : []),
      ...(naming ? [namingOverride(naming)] : []),
      ...(options.overrides ?? []),
    ],
  };
};
