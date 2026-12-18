import { S3ServiceException } from "@aws-sdk/client-s3";
import { executeTask, O } from "@elvis8899/kit-server";
import {
  deleteBucket,
  s3BucketOf,
  S3FileStorage,
  s3Settings,
} from "@elvis8899/kit-server/storage/s3";
import { FileType } from "@library/contracts";
import { randomUUID } from "node:crypto";

// Against the dev compose file's storage (S3_ENDPOINT), in a bucket of its
// own, removed first so the start creates it
// What the kit's S3FileStorage does with a real server's answers
describe("[Integration] S3FileStorage", () => {
  const settings = s3Settings(process.env);
  const config = { ...settings, bucket: `${settings.bucket}-s3` };
  const bucket = s3BucketOf(config);
  const storage = new S3FileStorage(bucket);

  beforeAll(async () => {
    await deleteBucket(bucket);
    await storage.onInit();
  });

  afterAll(() => {
    storage.onClose();
  });

  it("Should keep a file and give it back with its type", async () => {
    const key = `spec/${randomUUID()}`;
    const body = Buffer.from("%PDF-1.4 notes");
    await executeTask(storage.put(key, body, FileType.Pdf));

    expect(await executeTask(storage.get(key))).toEqual(
      O.some({ body, mimeType: FileType.Pdf }),
    );

    await executeTask(storage.remove(key));
    expect(await executeTask(storage.get(key))).toEqual(O.none);
    // Removing what isn't there succeeds
    await executeTask(storage.remove(key));
  });

  it("Should start on a bucket that already exists", async () => {
    await expect(storage.onInit()).resolves.toBeUndefined();
  });

  it("Should fail when the storage refuses it", async () => {
    const refused = new S3FileStorage(
      s3BucketOf({ ...config, secretAccessKey: "wrong" }),
    );
    await expect(refused.onInit()).rejects.toBeInstanceOf(S3ServiceException);
    await expect(
      executeTask(refused.put("a", Buffer.from("x"), FileType.Pdf)),
    ).rejects.toBeInstanceOf(S3ServiceException);
    await expect(executeTask(refused.get("a"))).rejects.toBeInstanceOf(
      S3ServiceException,
    );
    refused.onClose();
  });
});
