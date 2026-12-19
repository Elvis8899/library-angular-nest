import { list, record, text } from "./json.js";
import { readVersion, type Version } from "./versions.js";

/** A package a `package.json` asks for, at the version installed for it */
export interface Dependency {
  /** Its name there, and on npm: an alias (`npm:…`) has two */
  names: string[];
  npmName: string;
  version: Version;
  /** The workspaces that ask for it */
  usedBy: string[];
}

interface Installed {
  alias: string;
  npmName: string;
  version: Version;
  needs: string[];
}

export interface Lockfile {
  dependencies: Dependency[];
  installed: Installed[];
  /** The packages a `package.json` asks for that bring this one */
  broughtBy: (npmName: string) => string[];
}

/** `backend/@types/node`, the copy backend has of its own, is `@types/node` */
const aliasOf = (key: string): string =>
  key.replace(/^.*?((?:@[^/]+\/)?[^/]+)$/, "$1");

const installedOf = (key: string, entry: unknown): Installed[] => {
  const spec = text(list(entry)[0]);
  const at = spec.lastIndexOf("@");
  // Not from npm: a workspace's own package, a Git one
  const version = readVersion(spec.slice(at + 1));
  if (version === undefined) {
    return [];
  }
  const info = record(list(entry).find((part) => typeof part === "object"));
  const needs = [
    ...Object.keys(record(info["dependencies"])),
    ...Object.keys(record(info["optionalDependencies"])),
  ];
  return [{ alias: aliasOf(key), npmName: spec.slice(0, at), version, needs }];
};

/** Reads a `bun.lock`: the workspaces' dependencies, the root's overrides and all that's installed */
export const readLockfile = (lock: string): Lockfile => {
  const { workspaces, overrides, packages } = record(Bun.JSONC.parse(lock));
  const entries = record(packages);
  const installed = Object.entries(entries).flatMap(([key, entry]) =>
    installedOf(key, entry),
  );

  const asked = Object.entries(record(workspaces)).flatMap(
    ([folder, value]) => {
      const workspace = record(value);
      return ["dependencies", "devDependencies", "optionalDependencies"]
        .flatMap((kind) => Object.keys(record(workspace[kind])))
        .map((alias) => ({
          alias,
          own: `${text(workspace["name"])}/${alias}`,
          usedBy: folder || "package.json",
        }));
    },
  );
  const overridden = Object.keys(record(overrides)).map((alias) => ({
    alias,
    own: alias,
    usedBy: "package.json",
  }));

  const dependencies = new Map<string, Dependency>();
  for (const { alias, own, usedBy } of [...asked, ...overridden]) {
    const key = own in entries ? own : alias;
    for (const { npmName, version } of installedOf(key, entries[key])) {
      const id = `${alias} ${npmName}@${version.text}`;
      const before = dependencies.get(id)?.usedBy ?? [];
      dependencies.set(id, {
        names: [...new Set([alias, npmName])],
        npmName,
        version,
        usedBy: [...new Set([...before, usedBy])],
      });
    }
  }

  const direct = new Set(asked.map(({ alias }) => alias));
  const broughtBy = (npmName: string): string[] => {
    const seen = new Set(
      installed
        .filter((each) => each.npmName === npmName)
        .map(({ alias }) => alias),
    );
    // The set grows as it's read: each package's dependents join it, up to the direct ones
    for (const name of seen) {
      if (!direct.has(name)) {
        installed
          .filter(({ needs }) => needs.includes(name))
          .forEach(({ alias }) => seen.add(alias));
      }
    }
    return [...seen].filter((name) => direct.has(name)).sort();
  };

  return { dependencies: [...dependencies.values()], installed, broughtBy };
};
