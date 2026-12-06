// Fails when a kit package's peer range on a sibling kit package doesn't
// start at the kit's minor (`^0.4.0` while the kit is at 0.4.x): a peer
// that still takes an older sibling lets an app install one whose types
// this version imports, which `skipLibCheck` turns into a silent `any`.
// The kit's minor is the one its pending changesets release, if any (the
// packages are one fixed group: the highest bump over the highest
// version), else the one the packages are at. `bun run kit:peers`; run by
// `kit:test` and, on the versioned tree, by `kit:version`.
//
// Changesets keeps the ranges there by itself: with
// `onlyUpdatePeerDependentsWhenOutOfRange`, a patch leaves `^0.4.0` alone
// and the next minor, out of its range, rewrites it to `^0.5.0`.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const scope = "@elvis8899/kit-";

const kit = readdirSync(join(root, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const path = join(root, "packages", entry.name, "package.json");
    try {
      return { path, json: JSON.parse(readFileSync(path, "utf8")) };
    } catch {
      return undefined;
    }
  })
  .filter((pkg) => pkg?.json.name?.startsWith(scope));

const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const highest = kit
  .map(({ json }) => json.version.split(".").map(Number))
  .sort(compare)
  .at(-1);

// The highest bump the pending changesets give a kit package
const bumps = { patch: 1, minor: 2, major: 3 };
const changesets = join(root, ".changeset");
let bump = 0;
for (const file of readdirSync(changesets)) {
  if (!file.endsWith(".md") || file === "README.md") continue;
  const front =
    /^---\n([\s\S]*?)\n---/.exec(
      readFileSync(join(changesets, file), "utf8"),
    )?.[1] ?? "";
  for (const line of front.split("\n")) {
    const [, name, type] = /^\s*"?([^":]+)"?\s*:\s*(\w+)/.exec(line) ?? [];
    if (name?.startsWith(scope)) bump = Math.max(bump, bumps[type] ?? 0);
  }
}
const [major, minor] =
  bump === bumps.major
    ? [highest[0] + 1, 0]
    : bump === bumps.minor
      ? [highest[0], highest[1] + 1]
      : highest;
const expected = `^${major}.${minor}.0`;

const problems = kit.flatMap(({ json }) =>
  Object.entries(json.peerDependencies ?? {})
    .filter(([name, range]) => name.startsWith(scope) && range !== expected)
    .map(
      ([name, range]) =>
        `${json.name}'s peer ${name} is "${range}", not "${expected}"`,
    ),
);
if (problems.length > 0) {
  console.error(
    `Kit peer ranges off the kit's minor (${major}.${minor}):\n- ${problems.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(`Kit peer ranges at ${expected}.`);
