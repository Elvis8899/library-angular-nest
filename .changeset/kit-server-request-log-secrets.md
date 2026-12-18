---
"@elvis8899/kit-server": minor
---

The request log never holds a credential. `serveApi` printed each request's headers and address as they came, so the log held every `Authorization` token and the tokens in links (`invites/:token`, `?access_token=`, the page in `Referer`). They are now `[Redacted]`, whichever pino-http the app passes: headers, query parameters and path parameters named as credentials, values that are a bearer token or a JWT, and the long opaque parts of `Referer` and of a path no route matches. `serveApi({ secretNames })` adds an app's own names; nothing takes one away.

`createAppLog({ name, level, pretty })` is the app's one log: `requestLog` for `serveApi`, and `logger`, the container's `Logger`. It's built when first used, and each line carries the app's `name`, which the apps' own settings dropped.

An app gets the hiding by upgrading. To use `createAppLog`, it deletes its `logger.config.ts` and `httpLogger.ts` (with any `redact` of its own, and the `requestId` merged into `http`'s `IncomingMessage`, which nothing reads), writes `export const appLog = createAppLog({ name: appInfo.name, level, pretty })` from its environment, and gives `appLog.logger` to the `Logger` provider and `appLog.requestLog` to `serveApi`. The kit now loads `pino` and `pino-http` itself, its peers as before. A log query that reads a route's `:token`, or a record's id from `Referer`, finds `[Redacted]`.
