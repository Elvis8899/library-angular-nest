import { describe, expect, it } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { E, O, TE } from "../application/monads.js";
import { spyLogger } from "../specHelpers.js";
import { cleanFileName, fileTypeOf } from "./fileType.js";
import { MemoryFileStorage } from "./memoryFileStorage.js";
import { removeUnsavedRTE, removeUnusedRTE } from "./storedFiles.js";

describe("fileTypeOf", () => {
  it.each([
    ["image/jpeg", "\xff\xd8\xff\xdb"],
    ["image/png", "\x89PNG\r\n\x1a\n\0"],
    ["image/gif", "GIF87a"],
    ["image/gif", "GIF89a"],
    ["image/webp", "RIFF\0\0\0\0WEBPVP8 "],
    ["application/pdf", "%PDF-1.7"],
  ])("Should tell a %s by its first bytes", (type, bytes) => {
    expect(fileTypeOf(Buffer.from(bytes, "latin1"))).toEqual(O.some(type));
  });

  it("Should tell nothing of other files", () => {
    expect(fileTypeOf(Buffer.from("PK\x03\x04"))).toEqual(O.none);
    // RIFF without WEBP: a WAV
    expect(fileTypeOf(Buffer.from("RIFF\0\0\0\0WAVE"))).toEqual(O.none);
    expect(fileTypeOf(Buffer.alloc(0))).toEqual(O.none);
  });
});

describe("cleanFileName", () => {
  it("Should keep a name without its path, control characters or excess", () => {
    expect([
      cleanFileName("C:\\photos\\cover 1.jpg", "image/jpeg"),
      cleanFileName("/tmp/a\u0000b\n.pdf", "application/pdf"),
      cleanFileName(`${"x".repeat(200)}.pdf`, "application/pdf").length,
      cleanFileName("  ", "image/webp"),
      cleanFileName("", "image/png", "file"),
    ]).toEqual(["cover 1.jpg", "ab.pdf", 120, "arquivo.webp", "file.png"]);
  });
});

describe("MemoryFileStorage", () => {
  it("Should keep, give and remove files by key", async () => {
    const storage = new MemoryFileStorage();
    const file = { body: Buffer.from("x"), mimeType: "application/pdf" };

    await executeTask(storage.put("a/b", file.body, file.mimeType));
    expect(await executeTask(storage.get("a/b"))).toEqual(O.some(file));
    await executeTask(storage.remove("a/b"));
    expect(await executeTask(storage.get("a/b"))).toEqual(O.none);
  });

  it("Should fail where the app's key does, holding files by the caller's", async () => {
    let tenant: string | undefined = "t1";
    const storage = new MemoryFileStorage((key) => {
      if (tenant === undefined) throw new Error("no tenant");
      return `${tenant}/${key}`;
    });
    await executeTask(storage.put("a", Buffer.from("x"), "image/png"));
    expect([...storage.files.keys()]).toEqual(["a"]);

    tenant = undefined;
    const refused = E.left(new Error("no tenant"));
    expect([
      await storage.put("b", Buffer.from("x"), "image/png")(),
      await storage.get("a")(),
      await storage.remove("a")(),
    ]).toEqual([refused, refused, refused]);
    expect([...storage.files.keys()]).toEqual(["a"]);
  });
});

describe("The stored files' removal", () => {
  const failing = new MemoryFileStorage();
  failing.remove = () => TE.left(new Error("storage down"));

  it("Should keep the write's error whether or not the unsaved file goes", async () => {
    const env = spyLogger();
    const storage = new MemoryFileStorage();
    await executeTask(storage.put("a", Buffer.from("x"), "image/png"));
    const error = new Error("write refused");

    expect(await removeUnsavedRTE(storage, "a")(error)(env)()).toEqual(
      E.left(error),
    );
    expect(storage.files.size).toBe(0);
    expect(env.root.warn).not.toHaveBeenCalled();
    expect(await removeUnsavedRTE(failing, "a")(error)(env)()).toEqual(
      E.left(error),
    );
    expect(env.root.warn).toHaveBeenCalledWith(
      { key: "a" },
      "File left in the storage",
    );
  });

  it("Should remove an unused file, only logging a failure, and nothing for no key", async () => {
    const env = spyLogger();

    expect(await removeUnusedRTE(failing, null)(env)()).toEqual(
      E.right(undefined),
    );
    expect(env.root.error).not.toHaveBeenCalled();
    expect(await removeUnusedRTE(failing, "a")(env)()).toEqual(
      E.right(undefined),
    );
    expect(env.root.error).toHaveBeenCalled();
    expect(env.root.warn).toHaveBeenCalledWith(
      { key: "a" },
      "File left in the storage",
    );
  });
});
