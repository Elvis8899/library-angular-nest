import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { moduleExports } from "./moduleExports.js";

describe("moduleExports", () => {
  const dir = mkdtempSync(join(tmpdir(), "kit-modules-"));
  for (const path of [
    "user/domain/user.errors.ts",
    "book/domain/book.errors.ts",
    "book/domain/book.entity.ts",
    "book/book.module.ts",
  ]) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), "");
  }
  afterAll(() => {
    rmSync(dir, { recursive: true });
  });

  it("Should load each matching file, by its path without its extension, in order", async () => {
    const loaded: string[] = [];

    const files = await moduleExports({
      dir,
      pattern: /^\w+\/domain\/\w+\.errors\.ts$/,
      load: (path) => {
        loaded.push(path);
        return Promise.resolve({ loaded: path });
      },
    });

    expect(files).toEqual([
      {
        path: "book/domain/book.errors.ts",
        exports: { loaded: "book/domain/book.errors" },
      },
      {
        path: "user/domain/user.errors.ts",
        exports: { loaded: "user/domain/user.errors" },
      },
    ]);
    expect(loaded.sort()).toEqual([
      "book/domain/book.errors",
      "user/domain/user.errors",
    ]);
  });
});
