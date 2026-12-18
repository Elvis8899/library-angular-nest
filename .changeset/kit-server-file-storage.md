---
"@elvis8899/kit-server": minor
---

The files users upload, in two new entries. `/storage` has the port `FileStorage` (`put`, `get`, `remove`), `MemoryFileStorage` for the specs, `fileTypeOf` (the type from the bytes), `cleanFileName`, `fileExtensions`, and `removeUnsavedRTE` and `removeUnusedRTE` for a row's file. `/storage/s3` has `S3FileStorage` over an S3-compatible bucket (`s3BucketOf(s3Settings(process.env))`), with `keyOf` for an app that keeps each tenant's files apart and `onRequest` for its metrics, and `emptyBucket` and `deleteBucket` for the specs. Only `/storage/s3` needs `@aws-sdk/client-s3`, an optional peer.

An app with its own copy deletes it, imports these and provides `FileStorage` with a factory (README, "File storage"). A stored file's type is `mimeType`, as a `content` route's answer.
