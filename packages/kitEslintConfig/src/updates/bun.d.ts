// The little of Bun the updates command uses, which spares the package the
// types of all of it
declare const Bun: {
  JSONC: { parse: (text: string) => unknown };
  YAML: { parse: (text: string) => unknown };
  semver: { satisfies: (version: string, range: string) => boolean };
};
