import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** A source file as text, by its path under the folder read. */
export interface SourceFile {
  path: string;
  text: string;
}

/** The files under a folder (its subfolders' too) with an extension, in
 * order of their paths, which is the migrations' order. */
export const sourceFiles = (dir: string, extension: string): SourceFile[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((path) => path.split("\\").join("/"))
    .filter((path) => path.endsWith(extension))
    .sort()
    .map((path) => ({ path, text: readFileSync(join(dir, path), "utf8") }));

/** TypeScript without the comments that have lines of their own: what
 * they say of a module or a table, the code doesn't do. */
export const withoutComments = (text: string): string =>
  text.replace(/^[ \t]*(?:\/\*[\s\S]*?\*\/|\/\/.*$)/gm, "");
