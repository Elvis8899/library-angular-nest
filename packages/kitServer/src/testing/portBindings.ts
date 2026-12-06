import type { Provider } from "../application/container.js";
import type { PortBinding } from "../database/portBindings.js";
import { moduleExports } from "./moduleExports.js";

const isPortBinding = (value: unknown): value is PortBinding =>
  typeof value === "object" &&
  value !== null &&
  "port" in value &&
  "real" in value &&
  "fake" in value;

/**
 * Every port binding the app declares (`portBinding(…)`), from the files
 * under `dir` whose path matches `pattern`, each loaded by the app, so its
 * own module loader and aliases resolve it; one binding exported twice is
 * one. Under Vite (Vitest), the template's `import()` takes a `@vite-ignore`
 * comment before its argument (the README's example), or Vite warns it
 * can't analyse it. The harnesses bind them, so neither lists the ports:
 *
 *   findPortBindings({
 *     dir: "src/modules",
 *     pattern: /^\w+\/database\/\w+\.ports\.ts$/,
 *     load: (path) => import(`@modules/${path}`),
 *   })
 */
export const findPortBindings = async (options: {
  dir: string;
  pattern: RegExp;
  load: (path: string) => Promise<object>;
}): Promise<PortBinding[]> => [
  ...new Set(
    (await moduleExports(options)).flatMap(({ exports }) =>
      Object.values(exports).filter(isPortBinding),
    ),
  ),
];

/**
 * Each port bound to its fake, as a use case's spec has it: the fake
 * under its own class too, so `get(FakeUserRepository)` answers the same
 * instance, typed, and the Reads and what its module exports bound to it.
 */
export const fakeProviders = (bindings: readonly PortBinding[]): Provider[] =>
  bindings.flatMap(({ port, fake, reads, exported }) => [
    fake,
    ...[port, reads, exported].flatMap((token) =>
      token ? [{ provide: token, useExisting: fake }] : [],
    ),
  ]);

/**
 * Each port bound to its database repository, as the modules bind them
 * (with the Reads and what its module exports, on the same instance): a
 * port suite's other side. The container needs the database's token
 * beside them.
 */
export const realProviders = (bindings: readonly PortBinding[]): Provider[] =>
  bindings.flatMap(({ port, real, reads, exported }) => [
    real,
    ...[port, reads, exported].flatMap((token) =>
      token ? [{ provide: token, useExisting: real }] : [],
    ),
  ]);
