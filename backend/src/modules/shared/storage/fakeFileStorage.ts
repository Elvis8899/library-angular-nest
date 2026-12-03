import { O, TE } from "@elvis8899/kit-server";
import { FileStorage, StoredFile } from "@shared/storage/fileStorage";

/** Files kept in memory, by key, for the unit tests. */
export class FakeFileStorage implements FileStorage {
  /** What's stored, for specs to inspect. */
  readonly files = new Map<string, StoredFile>();

  put = (
    key: string,
    body: Buffer,
    contentType: string,
  ): TE.TaskEither<Error, void> => {
    this.files.set(key, { body, contentType });
    return TE.right(undefined);
  };

  get = (key: string): TE.TaskEither<Error, O.Option<StoredFile>> =>
    TE.right(O.fromNullable(this.files.get(key)));

  remove = (key: string): TE.TaskEither<Error, void> => {
    this.files.delete(key);
    return TE.right(undefined);
  };
}
