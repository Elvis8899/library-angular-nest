import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { startChecks } from "./checks.js";
import { registries } from "./registries.js";
import type { Surroundings } from "./updates.js";

const week = 7 * 24 * 60 * 60 * 1000;

const counted = (count: number, one: string, many: string): string[] =>
  count === 0 ? [] : [`${String(count)} ${count === 1 ? one : many}`];

/**
 * At most once a week, prints one line when something is out of date. It never
 * throws nor takes longer than `timeout`, and what it couldn't check (no
 * internet) it says nothing about and tries again the next time
 */
export const remind = async ({
  root,
  fetch,
  print,
  now,
  timeout,
}: Surroundings & { now: () => Date; timeout: number }): Promise<void> => {
  // Ignored by Git, in the folder a container mounts, and each worktree's own
  const stamp = join(
    root,
    "node_modules",
    ".cache",
    "kit-updates",
    "lastCheck",
  );
  const ended = new AbortController();
  try {
    const since = existsSync(stamp)
      ? now().getTime() - Date.parse(readFileSync(stamp, "utf8"))
      : week;
    // A time still to come is a wrong clock's
    if (since >= 0 && since < week) {
      return;
    }
    const late = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("too slow"));
      }, timeout);
      ended.signal.addEventListener("abort", () => {
        clearTimeout(timer);
      });
    });
    const { npm, images, problems } = startChecks(
      root,
      registries(fetch, ended.signal),
    );
    const found = await Promise.race([
      Promise.all([npm, images, problems]),
      late,
    ]);
    const line = [
      ...counted(
        found[0].updates.length + found[1].updates.length,
        "update available",
        "updates available",
      ),
      ...counted(found[2].length, "security problem", "security problems"),
    ].join(", ");
    if (line !== "") {
      print(`${line}: bun run updates`);
    }
    mkdirSync(dirname(stamp), { recursive: true });
    writeFileSync(stamp, now().toISOString());
  } catch {
    // Not a push's problem: bun run updates says what's wrong
  } finally {
    ended.abort();
  }
};
