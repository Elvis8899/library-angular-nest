---
"@elvis8899/kit-server": minor
---

`/testing` gains the two checks of an app's sources against its database, each answering its problems, none when the app holds:

- `uniqueIndexProblems({ migrations, sources, unbreakable, names })`: every unique index the migrations leave (partial ones, constraints, drops and renames included) is mapped to its domain error or listed with why no write breaks it, and every index the sources name exists.
- `moduleSeamProblems({ modules, schema, owners, allowed, … })`: no module imports another's repository port, names another's table on a Prisma client, or imports a module that imports it back. Exceptions say why, and one nothing needs any more is a problem.

An app with its own `uniqueIndexes` and `moduleSeams` specs replaces their bodies with these (README, "The sources and the database").
