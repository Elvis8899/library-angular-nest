import { PortBinding } from "@elvis8899/kit-server";
import { findPortBindings } from "@elvis8899/kit-server/testing";

let found: Promise<PortBinding[]> | undefined;

/**
 * Every module's port binding (`src/modules/<module>/database/*.ports.ts`,
 * `portBinding.ts`), found once per worker, so neither harness lists them.
 */
export const portBindings = (): Promise<PortBinding[]> =>
  (found ??= findPortBindings({
    dir: "src/modules",
    pattern: /^\w+\/database\/\w+\.ports\.ts$/,
    load: (path) => import(/* @vite-ignore */ `@modules/${path}`),
  }));
