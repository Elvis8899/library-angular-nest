---
"@elvis8899/kit-server": patch
---

`domainError` and `changedMeanwhileError` declare what they return (`DomainErrorClass`, a class of `DomainError`s with its `kind` and `code`; `ChangedMeanwhileDomainError` for the latter), so the published types keep the `DomainError` and `Error` base: throwing or rejecting with these errors satisfies typescript-eslint's `only-throw-error` and `prefer-promise-reject-errors`, and `instanceof` narrows to an `Error`.
