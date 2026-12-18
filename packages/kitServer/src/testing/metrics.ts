/** What these read of the app's `Metrics` (`/metrics`), by its shape, so
 * the specs' entry takes no prom-client. */
export interface ReadableMetrics {
  registry: {
    getSingleMetric(name: string):
      | {
          get(): Promise<{
            values: readonly {
              value: number;
              labels: Partial<Record<string, string | number>>;
              metricName?: string;
            }[];
          }>;
        }
      | undefined;
  };
}

// How many observations a histogram holds by one label, among the series
// whose other labels match `where`
const countsBy = async (
  { registry }: ReadableMetrics,
  name: string,
  label: string,
  where: Readonly<Record<string, string>>,
): Promise<Record<string, number>> => {
  const metric = await registry.getSingleMetric(name)?.get();
  return Object.fromEntries(
    (metric?.values ?? [])
      .filter(
        ({ metricName, labels }) =>
          // A histogram's values are its buckets, its sum and its count
          metricName === `${name}_count` &&
          Object.entries(where).every(
            ([key, expected]) => labels[key] === expected,
          ),
      )
      .map(({ labels, value }) => [String(labels[label]), value]),
  );
};

/** A use case's runs by outcome: `{ ok: 2, notFound: 1 }`. */
export const useCaseRuns = (
  metrics: ReadableMetrics,
  useCase: string,
): Promise<Record<string, number>> =>
  countsBy(metrics, "use_case_duration_seconds", "outcome", {
    use_case: useCase,
  });

/** A route's requests by status, its pattern as served
 * (`/v1/users/:id`): `{ "200": 1 }`. */
export const requestsTo = (
  metrics: ReadableMetrics,
  method: string,
  route: string,
): Promise<Record<string, number>> =>
  countsBy(metrics, "http_request_duration_seconds", "status", {
    method,
    route,
  });
