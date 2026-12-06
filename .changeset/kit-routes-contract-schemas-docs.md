---
"@elvis8899/kit-routes": patch
---

Docs: `contractSchemas()` sees only the contracts registered so far, as a schema registers when its file loads; a spec reading them loads the files it expects first, with a side-effect import when it imports nothing else of them.
