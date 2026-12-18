---
"@elvis8899/kit-server": minor
---

Prometheus' metrics, in a new entry, `/metrics` (`prom-client` becomes an optional peer, only for it): `Metrics` (requests by route and status, use cases by outcome, the 5xx and the conflicts as totals there at 0 from the start, `watched` outcomes at 0 too, and `counter` for what an app counts of its own), `timedRuns` (the run hook), `observeRequests` (`serveApi`'s `setup`), `storageRequests` (`S3FileStorage`'s `onRequest`) and `serveMetrics` (`GET /metrics` on its own port, the process' metrics included). `/testing` gains `useCaseRuns` and `requestsTo`, which read what was counted.

The names and labels are those of the apps' own copies, so their dashboards and alerts stay as they are. An app deletes its copy, provides `Metrics` and calls `serveMetrics(metrics, { port, host })` where it started its own server (README, "Metrics").
