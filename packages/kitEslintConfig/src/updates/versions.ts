/** An npm version or an image's tag: `v5.12.0-slim` is `v`, 5.12.0 and `-slim` */
export interface Version {
  text: string;
  prefix: string;
  numbers: number[];
  suffix: string;
}

export type Change = "major" | "minor" | "patch";

export const readVersion = (text: string): Version | undefined => {
  const [, prefix = "", numbers, suffix = ""] =
    /^(v?)(\d+(?:\.\d+)*)(.*)$/.exec(text) ?? [];
  return numbers === undefined
    ? undefined
    : { text, prefix, numbers: numbers.split(".").map(Number), suffix };
};

/** The first number two versions differ at, and by how much; a missing one is 0 */
const difference = (a: Version, b: Version): { at: number; by: number } => {
  const longest = a.numbers.length >= b.numbers.length ? a.numbers : b.numbers;
  const by = longest.map(
    (_, index) => (a.numbers[index] ?? 0) - (b.numbers[index] ?? 0),
  );
  const at = by.findIndex((each) => each !== 0);
  return { at, by: by[at] ?? 0 };
};

/** A prerelease (`8.0.0-rc.1`) is older than its release */
export const isNewer = (next: Version, current: Version): boolean => {
  const { by } = difference(next, current);
  return by > 0 || (by === 0 && current.suffix !== "" && next.suffix === "");
};

export const changeBetween = (current: Version, next: Version): Change => {
  const { at } = difference(next, current);
  return at === 0 ? "major" : at === 1 ? "minor" : "patch";
};

export const newestOf = (versions: Version[]): Version | undefined =>
  versions.reduce<Version | undefined>(
    (newest, version) =>
      newest === undefined || isNewer(version, newest) ? version : newest,
    undefined,
  );

/**
 * Tags that name the same kind of image: a project's old `v3.33` isn't newer
 * than its `4.58`, nor is `27` an update of `26-slim`
 */
export const sameShape = (a: Version, b: Version): boolean =>
  a.prefix === b.prefix &&
  a.suffix === b.suffix &&
  a.numbers.length === b.numbers.length;
