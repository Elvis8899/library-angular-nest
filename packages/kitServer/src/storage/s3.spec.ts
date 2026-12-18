import {
  NoSuchBucket,
  NoSuchKey,
  NotFound,
  type S3Client,
} from "@aws-sdk/client-s3";
import { beforeEach, describe, expect, it } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { E, FPF, O } from "../application/monads.js";
import {
  deleteBucket,
  emptyBucket,
  S3Bucket,
  s3BucketOf,
  S3FileStorage,
  s3Settings,
} from "./s3.js";

const answer = { $metadata: {}, message: "" };

// A command as the server sees it: its name and what it names
interface Sent {
  constructor: { name: string };
  input: {
    Bucket: string;
    Key?: string;
    Body?: Buffer;
    ContentType?: string;
    Delete?: { Objects: { Key: string }[] };
  };
}

/** Buckets in memory behind the client's `send`, listing two files a
 * page, whose answers a spec may replace. */
const fakeS3 = () => {
  const buckets = new Map<string, Map<string, Sent["input"]>>();
  const given = new Map<string, () => unknown>();
  const sent: string[] = [];
  let closed = false;
  const filesOf = (bucket: string) => {
    const files = buckets.get(bucket);
    if (!files) throw new NoSuchBucket(answer);
    return files;
  };
  const commands: Record<string, (input: Sent["input"]) => unknown> = {
    HeadBucketCommand: ({ Bucket }) => {
      if (!buckets.has(Bucket)) throw new NotFound(answer);
      return {};
    },
    CreateBucketCommand: ({ Bucket }) => buckets.set(Bucket, new Map()),
    DeleteBucketCommand: ({ Bucket }) => {
      filesOf(Bucket);
      buckets.delete(Bucket);
    },
    PutObjectCommand: (input) =>
      filesOf(input.Bucket).set(String(input.Key), input),
    GetObjectCommand: ({ Bucket, Key }) => {
      const file = filesOf(Bucket).get(String(Key));
      if (!file) throw new NoSuchKey(answer);
      return {
        Body: { transformToByteArray: () => Promise.resolve(file.Body) },
        ContentType: file.ContentType,
      };
    },
    DeleteObjectCommand: ({ Bucket, Key }) =>
      filesOf(Bucket).delete(String(Key)),
    ListObjectsV2Command: ({ Bucket }) => {
      const keys = [...filesOf(Bucket).keys()];
      return keys.length === 0
        ? {}
        : {
            Contents: keys.slice(0, 2).map((Key) => ({ Key })),
            IsTruncated: keys.length > 2,
          };
    },
    DeleteObjectsCommand: ({ Bucket, Delete }) => {
      for (const { Key } of Delete?.Objects ?? []) filesOf(Bucket).delete(Key);
    },
  };
  const client: S3Client = FPF.unsafeCoerce({
    send: async ({ constructor: { name }, input }: Sent) => {
      sent.push(name);
      return (given.get(name) ?? (() => commands[name]?.(input)))();
    },
    destroy: () => {
      closed = true;
    },
  });
  return {
    bucket: new S3Bucket(client, "library"),
    buckets,
    sent,
    answering: (command: string, what: () => unknown) =>
      given.set(command, what),
    isClosed: () => closed,
  };
};

const down = () => {
  throw new Error("storage down");
};

describe("S3FileStorage", () => {
  let s3: ReturnType<typeof fakeS3>;
  beforeEach(() => {
    s3 = fakeS3();
  });

  it("Should create the bucket when it's missing, once, and close the client", async () => {
    const storage = new S3FileStorage(s3.bucket);

    await storage.onInit();
    await storage.onInit();
    storage.onClose();

    expect(s3.sent).toEqual([
      "HeadBucketCommand",
      "CreateBucketCommand",
      "HeadBucketCommand",
    ]);
    expect(s3.isClosed()).toBe(true);
  });

  it("Should fail the start when the storage can't be reached", async () => {
    s3.answering("HeadBucketCommand", down);

    await expect(new S3FileStorage(s3.bucket).onInit()).rejects.toThrow(
      "storage down",
    );
  });

  it("Should keep, give and remove files, telling how each request ended", async () => {
    const told: string[] = [];
    const storage = new S3FileStorage(s3.bucket, {
      onRequest: (operation, outcome) => told.push(`${operation} ${outcome}`),
    });
    await storage.onInit();
    const file = { body: Buffer.from("x"), mimeType: "image/png" };

    await executeTask(storage.put("a", file.body, file.mimeType));
    expect(await executeTask(storage.get("a"))).toEqual(O.some(file));
    await executeTask(storage.remove("a"));
    expect(await executeTask(storage.get("a"))).toEqual(O.none);
    s3.answering("GetObjectCommand", down);
    expect(await storage.get("a")()).toEqual(E.left(new Error("storage down")));

    expect(told).toEqual([
      "put ok",
      "get ok",
      "remove ok",
      "get missing",
      "get error",
    ]);
  });

  it("Should take an answer without a body as no file, and one without a type as plain bytes", async () => {
    const storage = new S3FileStorage(s3.bucket);

    s3.answering("GetObjectCommand", () => ({}));
    expect(await executeTask(storage.get("a"))).toEqual(O.none);
    s3.answering("GetObjectCommand", () => ({
      Body: {
        transformToByteArray: () => Promise.resolve(new Uint8Array([1])),
      },
    }));
    expect(await executeTask(storage.get("a"))).toEqual(
      O.some({ body: Buffer.from([1]), mimeType: "application/octet-stream" }),
    );
  });

  it("Should keep each file where keyOf says, sending nothing when it throws", async () => {
    let tenant: string | undefined = "t1";
    const storage = new S3FileStorage(s3.bucket, {
      keyOf: (key) => {
        if (tenant === undefined) throw new Error("no tenant");
        return `${tenant}/${key}`;
      },
    });
    await storage.onInit();
    await executeTask(storage.put("a", Buffer.from("x"), "image/png"));
    expect([...(s3.buckets.get("library")?.keys() ?? [])]).toEqual(["t1/a"]);

    tenant = undefined;
    s3.sent.length = 0;
    expect(await storage.get("a")()).toEqual(E.left(new Error("no tenant")));
    expect(s3.sent).toEqual([]);
  });
});

describe("The specs' buckets", () => {
  it("Should empty a bucket page by page, and delete it", async () => {
    const { bucket, buckets } = fakeS3();
    const storage = new S3FileStorage(bucket);
    await storage.onInit();
    for (const key of ["a", "b", "c"])
      await executeTask(storage.put(key, Buffer.from("x"), "image/png"));

    await emptyBucket(bucket);
    expect(buckets.get("library")?.size).toBe(0);
    await deleteBucket(bucket);
    expect(buckets.size).toBe(0);
    // Already gone
    await deleteBucket(bucket);
  });

  it("Should fail when the storage does", async () => {
    const { bucket, answering } = fakeS3();
    answering("ListObjectsV2Command", down);

    await expect(deleteBucket(bucket)).rejects.toThrow("storage down");
  });
});

describe("s3Settings", () => {
  const required = {
    S3_BUCKET: "library",
    S3_ACCESS_KEY_ID: "id",
    S3_SECRET_ACCESS_KEY: "secret",
  };

  it("Should read AWS S3's with the region's default, a blank one as not set", () => {
    const settings = {
      region: "us-east-1",
      bucket: "library",
      accessKeyId: "id",
      secretAccessKey: "secret",
      forcePathStyle: false,
    };

    expect(s3Settings(required)).toEqual(settings);
    expect(
      s3Settings({ ...required, S3_ENDPOINT: "", S3_FORCE_PATH_STYLE: "" }),
    ).toEqual(settings);
  });

  it("Should read a self-hosted server's, which its bucket's client reaches", async () => {
    const settings = s3Settings({
      ...required,
      S3_ENDPOINT: "http://storage:8333",
      S3_REGION: "sa-east-1",
      S3_FORCE_PATH_STYLE: "true",
    });
    const { client, name } = s3BucketOf(settings);

    expect(name).toBe("library");
    expect(client.config.forcePathStyle).toBe(true);
    expect(await client.config.region()).toBe("sa-east-1");
    expect(await client.config.endpoint?.()).toMatchObject({
      hostname: "storage",
      port: 8333,
    });
    expect(await client.config.credentials()).toMatchObject({
      accessKeyId: "id",
      secretAccessKey: "secret",
    });
    expect(s3BucketOf(s3Settings(required)).client.config.endpoint).toBe(
      undefined,
    );
  });

  it("Should name what's missing or wrong, never the values", () => {
    expect(() =>
      s3Settings({ ...required, S3_BUCKET: "", S3_ENDPOINT: "a secret" }),
    ).toThrow(
      new Error(
        "The file storage's settings are missing or wrong: S3_ENDPOINT, S3_BUCKET",
      ),
    );
  });
});
