---
"@elvis8899/kit-server": minor
---

The small pieces every app copied: `DateType` and `BaseDateEntity` (an entity's moments), `toDbDate`, `fromDbDate` and `DbDateColumn` (a `@db.Date` column as its day), `monthDays`, `dayStartIn(timeZone)` (the instant a day starts, daylight saving included), `PageRequestSchema`, `PageRequest` and `PaginatedQueryParams` (a page's query as its rows' window), `parseTrustProxy` (`serveApi`'s `trustProxy` from the environment), and in `/prisma` `rowsOf` (a raw query's rows checked by their schema). An app imports them instead of its own, under the same names.
