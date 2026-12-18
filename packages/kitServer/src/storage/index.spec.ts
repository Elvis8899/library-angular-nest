import { describe, expect, it } from "vitest";
import * as storage from "./index.js";
import * as s3 from "./s3.js";

describe("The package's storage entries", () => {
  it("Should export the port, its memory and the files' helpers", () => {
    expect(Object.keys(storage).sort()).toEqual([
      "FileStorage",
      "MemoryFileStorage",
      "cleanFileName",
      "fileExtensions",
      "fileTypeOf",
      "removeUnsavedRTE",
      "removeUnusedRTE",
    ]);
  });

  it("Should keep the S3 client behind an entry of its own", () => {
    expect(Object.keys(s3).sort()).toEqual([
      "S3Bucket",
      "S3FileStorage",
      "deleteBucket",
      "emptyBucket",
      "s3BucketOf",
      "s3Settings",
    ]);
  });
});
