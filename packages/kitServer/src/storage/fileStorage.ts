import { O, TE } from "../application/monads.js";
import type { FileContent } from "../http/bindRoutes.js";

/** A stored file: its bytes and type, which a `content` route answers as
 * they are. */
export type StoredFile = Pick<FileContent, "body" | "mimeType">;

/**
 * Where the files users upload are kept: an S3-compatible bucket in the app
 * (`S3FileStorage`, `/storage/s3`), memory in the handler specs
 * (`MemoryFileStorage`). The caller picks the keys, and checks who may read
 * a file before getting it: the bucket is private.
 */
export abstract class FileStorage {
  abstract put: (
    key: string,
    body: Buffer,
    mimeType: string,
  ) => TE.TaskEither<Error, void>;
  /** None when the key has no file. */
  abstract get: (key: string) => TE.TaskEither<Error, O.Option<StoredFile>>;
  /** Removing a missing key succeeds. */
  abstract remove: (key: string) => TE.TaskEither<Error, void>;
}

/** Where a key is kept: an app with tenants puts each one's files under its
 * id. One that throws (outside a tenant) fails the call, which stores
 * nothing. */
export type StorageKey = (key: string) => string;

/** What the API asks of the storage. */
export type StorageOperation = "put" | "get" | "remove";

/** How a storage request ended; "missing" is a get of a key with no file. */
export type StorageOutcome = "ok" | "missing" | "error";
