import { list, record, text } from "./json.js";
import { changeBetween, type Version } from "./versions.js";

/** One entry of a `.github/dependabot.yml` `ignore` */
interface Ignore {
  name: string;
  changes: string[];
  ranges: string[];
}

/** What the repository holds back on purpose, by kind of dependency */
export interface Holds {
  npm: Ignore[];
  images: Ignore[];
}

/** `docker.io/library/postgres`, `library/postgres` and `postgres` are one image */
export const imageName = (name: string): string =>
  name.replace(/^docker\.io\//, "").replace(/^library\//, "");

/**
 * A range in npm's syntax, or in Bundler's, which Dependabot reads for images
 * (`>= 4, < 5`, `~> 4.5`), as npm's
 */
const npmRange = (range: string, name: string): string => {
  // Bun.semver takes a range it can't read for "any version", which would hold
  // everything back without a word
  if (!/^[\s\d.x*<>=~^|,]+$/i.test(range)) {
    throw new Error(
      `.github/dependabot.yml: can't read "${range}", a version ignored for ${name}`,
    );
  }
  return range
    .replaceAll(",", " ")
    .replace(/([<>=^]|~>?)\s+/g, "$1")
    .replace(/~>(\d+)(\.\d+)?(?![\d.])/g, (_, major: string, minor?: string) =>
      minor === undefined
        ? `>=${major}`
        : `>=${major}${minor} <${String(Number(major) + 1)}`,
    )
    .replaceAll("~>", "~");
};

const ignoresOf = (update: Record<string, unknown>): Ignore[] =>
  list(update["ignore"])
    .map(record)
    .map((ignore) => {
      const name = text(ignore["dependency-name"]) || "*";
      return {
        name: imageName(name),
        changes: list(ignore["update-types"]).map((type) =>
          text(type).replace("version-update:semver-", ""),
        ),
        ranges: [ignore["versions"] ?? []]
          .flat()
          .map((range) => npmRange(String(range), name)),
      };
    });

/** Reads the ignores of every entry, whichever its folders: the names say enough */
export const readHolds = (dependabot: string): Holds => {
  const updates = list(record(Bun.YAML.parse(dependabot))["updates"]).map(
    record,
  );
  const of = (...ecosystems: string[]) =>
    updates
      .filter((update) =>
        ecosystems.includes(text(update["package-ecosystem"])),
      )
      .flatMap(ignoresOf);
  return { npm: of("bun", "npm"), images: of("docker", "docker-compose") };
};

const matches = (pattern: string, name: string): boolean =>
  new RegExp(
    `^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*")}$`,
    "i",
  ).test(name);

/**
 * Whether an ignore covers the update, as Dependabot reads them: by its update
 * types or its versions, or every update when it names neither. `names` are the
 * dependency's: an alias has two
 */
export const isHeld = (
  ignores: Ignore[],
  names: string[],
  current: Version,
  next: Version,
): boolean => {
  const version = [...next.numbers, 0, 0].slice(0, 3).join(".");
  return ignores
    .filter(({ name }) => names.some((each) => matches(name, each)))
    .some(
      ({ changes, ranges }) =>
        (changes.length === 0 && ranges.length === 0) ||
        changes.includes(changeBetween(current, next)) ||
        ranges.some((range) => Bun.semver.satisfies(version, range)),
    );
};
