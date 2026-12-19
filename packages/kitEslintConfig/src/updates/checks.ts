import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isHeld, readHolds, type Holds } from "./holds.js";
import { findImages, type Image } from "./images.js";
import { readLockfile, type Lockfile } from "./lockfile.js";
import { NotThere, type Registries } from "./registries.js";
import {
  isNewer,
  newestOf,
  readVersion,
  sameShape,
  type Version,
} from "./versions.js";

export interface Update {
  name: string;
  current: string;
  next: string;
  /** The workspaces or files that name it */
  where: string[];
}

export interface Found {
  updates: Update[];
  /** What else to know: an image named at two versions, one its registry doesn't show */
  notes: string[];
}

export interface Problem {
  name: string;
  versions: string[];
  severity: string;
  title: string;
  url: string;
  broughtBy: string[];
}

/** The three checks, under way */
export interface Checks {
  npm: Promise<Found>;
  images: Promise<Found>;
  problems: Promise<Problem[]>;
}

/** Looks one dependency up; one its registry doesn't show is a note, as no later try will find it */
const lookUp = async <T>(
  items: T[],
  named: (item: T) => string,
  look: (item: T) => Promise<Update[]>,
): Promise<Found> => {
  const found = await Promise.all(
    items.map(async (item): Promise<Found> => {
      try {
        return { updates: await look(item), notes: [] };
      } catch (error) {
        if (error instanceof NotThere) {
          return { updates: [], notes: [`${named(item)}: ${error.message}`] };
        }
        throw error;
      }
    }),
  );
  return {
    updates: found
      .flatMap(({ updates }) => updates)
      .sort((a, b) => (a.name < b.name ? -1 : 1)),
    notes: [...new Set(found.flatMap(({ notes }) => notes))],
  };
};

const updateOf = (
  name: string,
  current: Version,
  next: Version | undefined,
  where: string[],
): Update[] =>
  next === undefined || !isNewer(next, current)
    ? []
    : [{ name, current: current.text, next: next.text, where }];

/** Each thing asked for once, whoever asks */
const once = <T>(
  ask: (name: string) => Promise<T>,
): ((name: string) => Promise<T>) => {
  const asked = new Map<string, Promise<T>>();
  return (name) => {
    const answer = asked.get(name) ?? ask(name);
    asked.set(name, answer);
    return answer;
  };
};

const npmUpdates = async (
  { dependencies }: Lockfile,
  holds: Holds,
  registries: Registries,
): Promise<Found> => {
  const latestOf = once(registries.latest);
  const versionsOf = once(registries.versions);
  return await lookUp(
    dependencies,
    ({ npmName }) => npmName,
    async ({ names, npmName, version, usedBy }) => {
      const latest = readVersion(await latestOf(npmName));
      if (latest === undefined || !isNewer(latest, version)) {
        return [];
      }
      const offered = (next: Version) =>
        next.suffix === "" && !isHeld(holds.npm, names, version, next);
      if (offered(latest)) {
        return updateOf(npmName, version, latest, usedBy);
      }
      // Held back, or a prerelease published as the latest: the newest before it
      const versions = (await versionsOf(npmName))
        .map(readVersion)
        .filter((next) => next !== undefined);
      const before = versions.filter(
        (next) => offered(next) && !isNewer(next, latest),
      );
      return updateOf(npmName, version, newestOf(before), usedBy);
    },
  );
};

const disagreements = (images: Image[]): string[] => {
  const names = [...new Set(images.map(({ name }) => name))];
  return names.flatMap((name) => {
    const versions = new Map<string, string[]>();
    for (const { tag, files } of images.filter(
      (image) => image.name === name,
    )) {
      const version = `${tag.prefix}${tag.numbers.join(".")}`;
      versions.set(version, [...(versions.get(version) ?? []), ...files]);
    }
    const named = [...versions].map(
      ([version, files]) => `${version} in ${[...new Set(files)].join(", ")}`,
    );
    return named.length > 1
      ? [
          `${name} is named at ${String(named.length)} versions: ${named.join("; ")}`,
        ]
      : [];
  });
};

const imageUpdates = async (
  root: string,
  holds: Holds,
  registries: Registries,
): Promise<Found> => {
  const images = findImages(root);
  const tagsOf = once(registries.tags);
  const { updates, notes } = await lookUp(
    images,
    ({ name }) => name,
    async ({ name, tag, files }) => {
      const tags = (await tagsOf(name))
        .map(readVersion)
        .filter((next) => next !== undefined);
      const offered = tags.filter(
        (next) =>
          sameShape(next, tag) && !isHeld(holds.images, [name], tag, next),
      );
      return updateOf(name, tag, newestOf(offered), files);
    },
  );
  return { updates, notes: [...disagreements(images), ...notes] };
};

const securityProblems = async (
  { installed, broughtBy }: Lockfile,
  registries: Registries,
): Promise<Problem[]> => {
  const versions: Record<string, string[]> = {};
  for (const { npmName, version } of installed) {
    versions[npmName] = [
      ...new Set([...(versions[npmName] ?? []), version.text]),
    ];
  }
  return Object.entries(await registries.advisories(versions)).flatMap(
    ([name, advisories]) =>
      advisories.flatMap(({ versions: range, ...advisory }) => {
        const affected = (versions[name] ?? []).filter((version) =>
          Bun.semver.satisfies(version, range),
        );
        return affected.length === 0
          ? []
          : [
              {
                name,
                versions: affected,
                ...advisory,
                broughtBy: broughtBy(name),
              },
            ];
      }),
  );
};

/** Starts the checks of the repository in `root` */
export const startChecks = (root: string, registries: Registries): Checks => {
  const lock = join(root, "bun.lock");
  if (!existsSync(lock)) {
    throw new Error("no bun.lock here: run it from the repository's root");
  }
  const lockfile = readLockfile(readFileSync(lock, "utf8"));
  const dependabot = join(root, ".github", "dependabot.yml");
  const holds = readHolds(
    existsSync(dependabot) ? readFileSync(dependabot, "utf8") : "",
  );
  return {
    npm: npmUpdates(lockfile, holds, registries),
    images: imageUpdates(root, holds, registries),
    problems: securityProblems(lockfile, registries),
  };
};
