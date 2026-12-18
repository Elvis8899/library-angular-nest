import { factory, Provider } from "@elvis8899/kit-server";
import { Metrics, storageRequests } from "@elvis8899/kit-server/metrics";
import { FileStorage } from "@elvis8899/kit-server/storage";
import {
  s3BucketOf,
  S3FileStorage,
  s3Settings,
} from "@elvis8899/kit-server/storage/s3";
import "@shared/utils/config/dotenv";

/** The files users upload (the books' covers), in the bucket the
 * environment names (S3_*), read when it's created, so each test worker
 * gets its own; each request to it in the metrics. */
export const storageProviders: readonly Provider[] = [
  factory(
    FileStorage,
    [Metrics],
    (metrics) =>
      new S3FileStorage(s3BucketOf(s3Settings(process.env)), {
        onRequest: storageRequests(metrics),
      }),
  ),
];
