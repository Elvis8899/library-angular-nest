---
"@elvis8899/kit-server": minor
---

`e2eClient` (`/testing`) fails a call whose answer has a field its route's contract doesn't: `GET users/:id answers fields its contract doesn't have: password`. The API sends what a use case answers unfiltered and a contract drops what it doesn't know, so an internal field added to an answer went out with every spec passing. Nested objects, lists, records, unions (held to the option that fits best), intersections, codecs and transforms are read; `z.unknown()` and loose objects take anything.

An app whose answers already carry more fails its e2e specs after the upgrade. To find them all in one run, pass `onExtraFields: (found) => appendFileSync("extraFields.txt", found + "\n")` to `e2eClient`, run the e2e specs and read `sort -u extraFields.txt`; leave each field out of the answer or add it to the contract, then take the option away (README, "Finding every extra field").
