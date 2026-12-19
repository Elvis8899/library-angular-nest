import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { imageName } from "./holds.js";
import { readVersion, type Version } from "./versions.js";

/** An image at one tag, and the files that name it */
export interface Image {
  name: string;
  tag: Version;
  files: string[];
}

const skippedFolders = new Set([
  "node_modules",
  "dist",
  "coverage",
  ".git",
  ".angular",
  ".bun-cache",
]);

/** Walks the folder rather than asking Git, which the containers the hooks run in don't have */
const filesIn = (root: string, folder = ""): string[] =>
  readdirSync(join(root, folder), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isFile()) {
        return [path];
      }
      // A folder with its own .git is another checkout: a worktree, a submodule
      return entry.isDirectory() &&
        !skippedFolders.has(entry.name) &&
        !existsSync(join(root, path, ".git"))
        ? filesIn(root, path)
        : [];
    });

/**
 * The images `docker run` and `podman run` lines name (or a `podmanRun`
 * function's), and an `image=` variable
 */
const inShell = (text: string): string[] =>
  text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n")
    .replace(/\\\n/g, " ")
    .split("\n")
    .flatMap((line) => {
      const words = line.split(/[\s"'();]+/);
      return /\b(docker|podman)\s*(run|pull|create)\b/i.test(line)
        ? words.map((word) => word.replace(/^\w*image=/i, ""))
        : words
            .filter((word) => /^\w*image=/i.test(word))
            .map((word) => word.replace(/^\w+=/, ""));
    });

const inYaml = (text: string): string[] => [
  ...[
    ...text.matchAll(
      /^[^#\n]*?\b(?:image|container)["']?\s*:\s*(?:&\S+\s+)?["']?([^\s"',}]+)/gm,
    ),
  ].flatMap((match) => match.slice(1)),
  ...inShell(text),
];

const inDockerfile = (text: string): string[] =>
  [
    ...text.matchAll(/^\s*(?:FROM\s+(?:--\S+\s+)*|COPY\s.*?--from=)(\S+)/gim),
  ].flatMap((match) => match.slice(1));

const readerOf = (file: string): ((text: string) => string[]) | undefined => {
  if (/\.ya?ml$/.test(file)) {
    return inYaml;
  }
  if (/(^|\/)(Dockerfile|Containerfile)[^/]*$|\.Dockerfile$/.test(file)) {
    return inDockerfile;
  }
  return /\.(sh|mk)$|(^|\/)Makefile$|^\.husky\/[^/]+$/.test(file)
    ? inShell
    : undefined;
};

/** `name:tag`, when a registry has it and its tag is a version: no variable, build stage, port or local image */
const readImage = (
  word: string,
): { name: string; tag: Version } | undefined => {
  const [, name = "", tag = ""] =
    /^([a-z0-9][a-z0-9._-]*(?:\/[a-z0-9._-]+)*):(\w[\w.-]*)(?:@sha256:\w+)?$/.exec(
      word,
    ) ?? [];
  const version = readVersion(tag);
  return version === undefined ||
    !/[a-z]/.test(name) ||
    /^localhost(\/|$)/.test(name)
    ? undefined
    : { name: imageName(name), tag: version };
};

/** The images the compose files, Dockerfiles, workflows and scripts name, each tag once */
export const findImages = (root: string): Image[] => {
  const images = new Map<string, Image>();
  for (const file of filesIn(root)) {
    const words =
      readerOf(file)?.(readFileSync(join(root, file), "utf8")) ?? [];
    for (const image of words
      .map(readImage)
      .filter((each) => each !== undefined)) {
      const id = `${image.name}:${image.tag.text}`;
      const before = images.get(id)?.files ?? [];
      images.set(id, { ...image, files: [...new Set([...before, file])] });
    }
  }
  return [...images.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
};
