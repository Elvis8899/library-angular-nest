import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  NoSuchBucket,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { z } from "zod";
import type { OnClose, OnInit } from "../application/container.js";
import { E, O, TE } from "../application/monads.js";
import {
  FileStorage,
  type StorageKey,
  type StorageOperation,
  type StorageOutcome,
  type StoredFile,
} from "./fileStorage.js";

/** The S3-compatible bucket the files are kept in, and how it's reached. */
export interface S3Settings {
  /** Unset for AWS S3; a self-hosted server's URL otherwise. */
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Self-hosted servers address buckets by path, not by host name. */
  forcePathStyle: boolean;
}

// A variable left blank (`S3_ENDPOINT=`) is one not set
const set = <T extends z.ZodType>(value: T) =>
  z.preprocess((given) => (given === "" ? undefined : given), value);

const S3Environment = z.object({
  S3_ENDPOINT: set(z.url().optional()),
  S3_REGION: set(z.string().default("us-east-1")),
  S3_BUCKET: set(z.string()),
  S3_ACCESS_KEY_ID: set(z.string()),
  S3_SECRET_ACCESS_KEY: set(z.string()),
  S3_FORCE_PATH_STYLE: set(z.stringbool().default(false)),
});

/**
 * The bucket the environment names (`s3Settings(process.env)`):
 * `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`, with
 * `S3_ENDPOINT` and `S3_FORCE_PATH_STYLE=true` for a self-hosted server and
 * `S3_REGION` (us-east-1). Throws naming the variables missing or wrong,
 * never their values.
 */
export const s3Settings = (
  environment: Readonly<Record<string, string | undefined>>,
): S3Settings => {
  const read = S3Environment.safeParse(environment);
  if (!read.success)
    throw new Error(
      `The file storage's settings are missing or wrong: ${read.error.issues
        .map(({ path }) => path.join("."))
        .join(", ")}`,
    );
  const { S3_ENDPOINT: endpoint } = read.data;
  return {
    ...(endpoint !== undefined && { endpoint }),
    region: read.data.S3_REGION,
    bucket: read.data.S3_BUCKET,
    accessKeyId: read.data.S3_ACCESS_KEY_ID,
    secretAccessKey: read.data.S3_SECRET_ACCESS_KEY,
    forcePathStyle: read.data.S3_FORCE_PATH_STYLE,
  };
};

/** A bucket and the client that reaches it, for what isn't a use case's: a
 * script over the files, the specs' own buckets. */
export class S3Bucket {
  constructor(
    readonly client: S3Client,
    readonly name: string,
  ) {}
}

export const s3BucketOf = ({ bucket, ...settings }: S3Settings): S3Bucket =>
  new S3Bucket(
    new S3Client({
      ...(settings.endpoint !== undefined && { endpoint: settings.endpoint }),
      region: settings.region,
      forcePathStyle: settings.forcePathStyle,
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
    }),
    bucket,
  );

/** What `S3FileStorage` does besides keeping the files. */
export interface S3FileStorageOptions {
  /** Where a key is kept in the bucket, the key itself by default. */
  keyOf?: StorageKey;
  /** Told of each request by how it ended: the metrics' counter
   * (`storageRequests(metrics)`). */
  onRequest?: (operation: StorageOperation, outcome: StorageOutcome) => void;
}

/**
 * The files in an S3-compatible bucket, which the start creates when it's
 * missing, as in a new environment, failing when the storage can't be
 * reached. One for the whole app:
 *
 *   factory(FileStorage, [Metrics], (metrics) =>
 *     new S3FileStorage(s3BucketOf(s3Settings(process.env)), {
 *       onRequest: storageRequests(metrics),
 *     }))
 */
export class S3FileStorage extends FileStorage implements OnInit, OnClose {
  private readonly keyOf: StorageKey;
  private readonly onRequest: NonNullable<S3FileStorageOptions["onRequest"]>;

  constructor(
    private readonly bucket: S3Bucket,
    {
      keyOf = (key) => key,
      onRequest = () => undefined,
    }: S3FileStorageOptions = {},
  ) {
    super();
    this.keyOf = keyOf;
    this.onRequest = onRequest;
  }

  async onInit(): Promise<void> {
    const { client, name } = this.bucket;
    await client
      .send(new HeadBucketCommand({ Bucket: name }))
      .catch(async (error: unknown) => {
        if (!(error instanceof NotFound)) throw error;
        await client.send(new CreateBucketCommand({ Bucket: name }));
      });
  }

  onClose(): void {
    this.bucket.client.destroy();
  }

  // Runs a request on the object a key names, telling how it ended
  private request = <T>(
    operation: StorageOperation,
    key: string,
    send: (object: { Bucket: string; Key: string }) => Promise<T>,
    outcomeOf: (answer: T) => StorageOutcome = () => "ok",
  ): TE.TaskEither<Error, T> =>
    TE.tryCatch(async () => {
      const object = { Bucket: this.bucket.name, Key: this.keyOf(key) };
      try {
        const answer = await send(object);
        this.onRequest(operation, outcomeOf(answer));
        return answer;
      } catch (error) {
        this.onRequest(operation, "error");
        throw error;
      }
    }, E.toError);

  put = (
    key: string,
    body: Buffer,
    mimeType: string,
  ): TE.TaskEither<Error, void> =>
    this.request("put", key, async (object) => {
      await this.bucket.client.send(
        new PutObjectCommand({ ...object, Body: body, ContentType: mimeType }),
      );
    });

  get = (key: string): TE.TaskEither<Error, O.Option<StoredFile>> =>
    this.request(
      "get",
      key,
      async (object): Promise<O.Option<StoredFile>> => {
        try {
          const { Body, ContentType = "application/octet-stream" } =
            await this.bucket.client.send(new GetObjectCommand(object));
          if (Body === undefined) return O.none;
          return O.some({
            body: Buffer.from(await Body.transformToByteArray()),
            mimeType: ContentType,
          });
        } catch (error) {
          if (error instanceof NoSuchKey) return O.none;
          throw error;
        }
      },
      (file) => (O.isSome(file) ? "ok" : "missing"),
    );

  remove = (key: string): TE.TaskEither<Error, void> =>
    this.request("remove", key, async (object) => {
      await this.bucket.client.send(new DeleteObjectCommand(object));
    });
}

// What a missing bucket answers is undefined
const unlessMissing = <T>(sent: Promise<T>): Promise<T | undefined> =>
  sent.catch((error: unknown) => {
    if (error instanceof NoSuchBucket) return undefined;
    throw error;
  });

/** Deletes every file in the bucket; a missing bucket is already empty. For
 * the specs' own buckets. */
export const emptyBucket = async ({
  client,
  name,
}: S3Bucket): Promise<void> => {
  let more = true;
  while (more) {
    const listed = await unlessMissing(
      client.send(new ListObjectsV2Command({ Bucket: name })),
    );
    const { Contents: files = [], IsTruncated: truncated = false } =
      listed ?? {};
    if (files.length > 0)
      await client.send(
        new DeleteObjectsCommand({
          Bucket: name,
          Delete: { Objects: files.map(({ Key }) => ({ Key })) },
        }),
      );
    more = truncated;
  }
};

/** Deletes the bucket and its files; a missing bucket is already gone. For
 * the specs' own buckets. */
export const deleteBucket = async (bucket: S3Bucket): Promise<void> => {
  await emptyBucket(bucket);
  await unlessMissing(
    bucket.client.send(new DeleteBucketCommand({ Bucket: bucket.name })),
  );
};
