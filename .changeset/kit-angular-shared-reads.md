---
"@elvis8899/kit-angular": patch
---

A reload no longer gets the answer of a read sent before the change it's for. `authInterceptor` shared a read with any other of the same URL while it was in flight, so two parts of a page reloading after a change joined the slow read of the page's opening, and both kept the old data until the next change. A read is now shared only within 250 ms of being sent (`sharedReadMs`), as the parts of a page ask when it opens, and never once a write answered or failed. The parts that reload together still send one request between them.

It costs a request when a part asks for what another asked for more than 250 ms before, still in flight. An app changes nothing: its reloads after a live update wait 500 ms (`changeSettleMs`). One that reloads at once on a live update may call the new `ReadsInFlight.written()` first.
