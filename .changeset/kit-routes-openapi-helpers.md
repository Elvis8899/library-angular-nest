---
"@elvis8899/kit-routes": patch
---

`contractRef`, `contractList` and `contractQuery` are deprecated: kit-server writes the OpenAPI document with its own, and they leave kit-routes' interface in a later minor. An app's specs that call them (a contracts package's `openapi.spec.ts`) keep `contractSchemas()`'s case and drop theirs. Their comments no longer speak of Swagger's decorators, and the README installs with `bun add`.
