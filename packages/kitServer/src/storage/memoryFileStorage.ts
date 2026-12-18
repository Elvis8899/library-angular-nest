import { E, O, TE } from "../application/monads.js";
import {
  FileStorage,
  type StorageKey,
  type StoredFile,
} from "./fileStorage.js";

/**
 * Files kept in memory, for the handler specs. Give it the app's `keyOf`,
 * if it has one, and a call that would fail in the bucket (outside a
 * tenant) fails here too; the files are held by the keys the use cases
 * give, so a spec never names the tenant's prefix.
 */
export class MemoryFileStorage extends FileStorage {
  /** What's stored, by key, for specs to inspect or add to. */
  readonly files = new Map<string, StoredFile>();

  constructor(private readonly keyOf: StorageKey = (key) => key) {
    super();
  }

  private held = <T>(key: string, work: () => T): TE.TaskEither<Error, T> =>
    TE.fromEither(
      E.tryCatch(() => {
        this.keyOf(key);
        return work();
      }, E.toError),
    );

  put = (
    key: string,
    body: Buffer,
    mimeType: string,
  ): TE.TaskEither<Error, void> =>
    this.held(key, () => {
      this.files.set(key, { body, mimeType });
    });

  get = (key: string): TE.TaskEither<Error, O.Option<StoredFile>> =>
    this.held(key, () => O.fromNullable(this.files.get(key)));

  remove = (key: string): TE.TaskEither<Error, void> =>
    this.held(key, () => {
      this.files.delete(key);
    });
}
