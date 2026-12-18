---
"@elvis8899/kit-angular": minor
---

`BrowserLogin`: one module for this browser's login, which every app copied (the stored credentials, the refresh shared by the tab's requests and by its tabs, the token already replaced). It also fixes what the copies got wrong:

- with two tabs open, when one person logged out and another logged in, the first person's tab took the new login and went on with the old screens (or ended it). Now a tab whose login ended or became another account's loads the app anew, and never uses or ends the other's. The same account logging in again keeps every tab's screens;
- whatever ends or replaces a login (logging out, an expired session, a link, another login) runs the same clean-up, `onEnd`: a push subscription, what a service keeps of the person's;
- a token replaced while a request was on its way isn't refreshed a second time (the request goes again with the stored one, for any app);
- a refresh answered after the person logged out no longer brings the login back.

What an app changes (its README section, "This browser's login"):

- its credentials service extends `BrowserLogin<Credentials>`, with `read`, `accountOf` and `refresh` (the request its authentication service made) given to `super`, and drops its own storage, signal, `storage` listener and lock. `setCredentials(login)` becomes `enter(login)` (an Observable of the login, or of nothing when the app loads anew: `switchMap`, not `map`), `clearCredentials()` and `setCredentials()` `end()`, the authentication service's `refresh` the login's. The storage key stays `credentials` and the lock `auth-refresh`, so open tabs of the old version go on working. A login without a refresh token is no longer read, and there's no "remember" variant in `sessionStorage`: tabs with their own copy of a single-use token end each other's sessions;
- **`SessionRecovery` (breaking)**: `refresh()` and `end()` give way to `login` (the credentials service) and `goToLogin()` (the navigation alone); `end()` is now the kit's, which forgets the login and calls it. `loginAgain`, `renewals`, `accessChangedCode` and `lostAccess` are as before;
- an app's own interceptor for replaced tokens goes;
- its socket client calls `credentials.refresh(tokenOfTheHandshake)` on a refused handshake, `credentials.refresh()` when the API closed the socket, and `session.end()` when the API refused it;
- its test setup provides `{ provide: LOAD_APP, useValue: () => undefined }`.
