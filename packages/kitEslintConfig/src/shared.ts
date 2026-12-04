// What the ESLint and the Oxlint configs share, importing neither

/** An import no file may use: a module by name, some of its exports
 * (`importNames`), and why. */
export interface RestrictedPath {
  name: string;
  importNames?: string[];
  message?: string;
}

/** Imports no file may use, by pattern: gitignore-style globs
 * (`group: ["@nestjs/*"]`) or a regular expression (`regex`). */
export type RestrictedPattern = (
  { group: string[]; regex?: never } | { regex: string; group?: never }
) & {
  importNames?: string[];
  message?: string;
};

/** Imports the TypeScript files can't use, besides relative ones. */
export interface RestrictedImports {
  paths?: RestrictedPath[];
  patterns?: RestrictedPattern[];
}

/** Where names must be camelCase (a role suffix such as `.command` or
 * `.unit-spec` aside): each root's files of each extension, and its
 * folders. */
export interface NamingOptions {
  /** The folders whose files and subfolders are named so: `["src", "test"]`. */
  roots: string[];
  /** The extensions checked: `["ts"]`, `["ts", "html"]`. Default `["ts"]`. */
  extensions?: string[];
  /** Files that keep other names (locale files: `src/i18n/*-*.ts`). */
  ignores?: string[];
}

/** Relative imports, which apps replace with path aliases: a regular
 * expression, which ESLint and Oxlint read alike (Oxlint's globs match
 * `["./", "../"]` with nothing). */
export const relativeImports: RestrictedPattern[] = [
  { regex: "^\\.{1,2}/", message: "Relative imports are not allowed." },
];

// File and folder names in camelCase, ignoring suffixes such as .command:
// the files they apply to, and check-file's rules
export const namingRules = ({
  roots,
  extensions = ["ts"],
}: NamingOptions): {
  files: string[];
  rules: Record<string, ["error", ...unknown[]]>;
} => {
  const extension =
    extensions.length === 1 ? extensions.join("") : `{${extensions.join(",")}}`;
  return {
    files: roots.flatMap((root) =>
      extensions.map((each) => `${root}/**/*.${each}`),
    ),
    rules: {
      "check-file/filename-naming-convention": [
        "error",
        { [`**/*.${extension}`]: "CAMEL_CASE" },
        { ignoreMiddleExtensions: true },
      ],
      "check-file/folder-naming-convention": [
        "error",
        Object.fromEntries(roots.map((root) => [`${root}/**/`, "CAMEL_CASE"])),
      ],
    },
  };
};
