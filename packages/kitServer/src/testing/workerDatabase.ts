/**
 * The database of one test worker in one run: `<base>-<run>-1`,
 * `<base>-<run>-2`… for `<base>`, the migrated test database the run's
 * global setup copies to each worker's before the suites run (and drops
 * after), so workers never share tables.
 */
export const workerDatabaseUrl = (
  baseUrl: string,
  run: string,
  workerId: string | number,
): string => {
  const url = new URL(baseUrl);
  url.pathname = `${url.pathname}-${run}-${String(workerId)}`;
  return url.toString();
};
