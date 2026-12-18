/**
 * The bucket of one Vitest worker in one run: library-test-<run>-1… for
 * library-test (S3_BUCKET), so workers never share files. The app creates
 * it when it starts; test/globalSetup.ts deletes the run's buckets after.
 */
export const workerBucket = (
  bucket: string,
  run: string,
  workerId: string | number,
) => `${bucket}-${run}-${String(workerId)}`;
