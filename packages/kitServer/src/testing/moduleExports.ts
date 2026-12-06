import { readdirSync } from "node:fs";

/** A source file's exports, by its path under the folder read. */
export interface ModuleExports {
  path: string;
  exports: Readonly<Record<string, unknown>>;
}

/**
 * The exports of every file under `dir` (its subfolders' too) whose path
 * there matches `pattern`, each loaded by the app, so its own module
 * loader and aliases resolve it, given the path without its extension (under
 * Vite, the template's `import()` takes a `@vite-ignore` comment before its
 * argument, the README's example, or Vite warns it can't analyse it):
 *
 *   moduleExports({
 *     dir: "src/modules",
 *     pattern: /^\w+\/domain\/\w+\.errors\.ts$/,
 *     load: (path) => import(`@modules/${path}`),
 *   })
 */
export const moduleExports = async ({
  dir,
  pattern,
  load,
}: {
  dir: string;
  pattern: RegExp;
  load: (path: string) => Promise<object>;
}): Promise<ModuleExports[]> =>
  Promise.all(
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .map((path) => path.split("\\").join("/"))
      .filter((path) => pattern.test(path))
      .sort()
      .map(async (path) => ({
        path,
        exports: { ...(await load(path.replace(/\.[^./]+$/, ""))) },
      })),
  );
