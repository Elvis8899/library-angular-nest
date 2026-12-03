import { factory, Provider } from "@elvis8899/kit-server";
import { FileStorage } from "@shared/storage/fileStorage";
import {
  S3Bucket,
  s3BucketOf,
  S3FileStorage,
} from "@shared/storage/s3FileStorage";
import { storageConfig } from "@shared/storage/storage.config";

/** The bucket from the environment (S3_*), for every module's files. */
export const storageProviders: readonly Provider[] = [
  factory(S3Bucket, [], () => s3BucketOf(storageConfig())),
  { provide: FileStorage, useClass: S3FileStorage },
];
