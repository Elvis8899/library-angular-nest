import {
  startChecks,
  type Found,
  type Problem,
  type Update,
} from "./checks.js";
import { registries, type Fetch } from "./registries.js";

export interface Surroundings {
  /** The repository's root */
  root: string;
  fetch: Fetch;
  print: (line: string) => void;
}

const heading = (title: string, count: number) =>
  count === 0 ? `${title}: none` : `${title} (${String(count)})`;

const updateLines = (updates: Update[]): string[] => {
  const name = Math.max(...updates.map((update) => update.name.length));
  const change = Math.max(
    ...updates.map(({ current, next }) => `${current} → ${next}`.length),
  );
  return updates.map((update) =>
    [
      " ",
      update.name.padEnd(name),
      `${update.current} → ${update.next}`.padEnd(change),
      update.where.join(", "),
    ]
      .join("  ")
      .slice(1),
  );
};

const foundLines =
  (title: string) =>
  ({ updates, notes }: Found): string[] => [
    heading(title, updates.length),
    ...updateLines(updates),
    ...notes.map((note) => `  ! ${note}`),
  ];

const problemLines = (problems: Problem[]): string[] => [
  heading("Security problems", problems.length),
  ...problems.flatMap(({ name, versions, severity, title, url, broughtBy }) => [
    `  ${name} ${versions.join(", ")}  ${severity}: ${title}`,
    `    through ${broughtBy.join(", ")}; ${url}`,
  ]),
];

/** Why a check couldn't be made, without its stack */
const reasonOf = (error: unknown): string =>
  String(error).replace(/^\w*Error: /, "");

/**
 * Prints what has a newer version and the known security problems; answers the
 * exit code, 0 whatever it found and 1 when a check couldn't be made
 */
export const printUpdates = async ({
  root,
  fetch,
  print,
}: Surroundings): Promise<number> => {
  let code = 0;
  const unchecked = (title: string) => (error: unknown) => {
    code = 1;
    return [`${title}: not checked, ${reasonOf(error)}`];
  };
  try {
    const { npm, images, problems } = startChecks(root, registries(fetch));
    const sections = await Promise.all([
      npm.then(foundLines("npm packages")).catch(unchecked("npm packages")),
      images
        .then(foundLines("Docker images"))
        .catch(unchecked("Docker images")),
      problems.then(problemLines).catch(unchecked("Security problems")),
    ]);
    for (const lines of sections) {
      [...lines, ""].forEach(print);
    }
    print("What .github/dependabot.yml ignores isn't listed.");
  } catch (error) {
    code = 1;
    print(`updates: ${reasonOf(error)}`);
  }
  return code;
};
