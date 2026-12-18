import { DOCUMENT } from "@angular/common";
import {
  computed,
  DestroyRef,
  inject,
  InjectionToken,
  Injector,
  runInInjectionContext,
  type Signal,
  signal,
  untracked,
} from "@angular/core";
import {
  defer,
  finalize,
  firstValueFrom,
  from,
  NEVER,
  type Observable,
  of,
  shareReplay,
  switchMap,
  throwError,
} from "rxjs";
import { Logger } from "../utils/logger";

const log = new Logger("BrowserLogin");

/** What every login holds: the token its requests carry and the single-use
 * one that gets the next pair. The app's own login (its API's answer, with
 * the account) extends it. */
export interface LoginTokens {
  readonly accessToken: string;
  readonly refreshToken: string;
}

/** How an app keeps its login: what `BrowserLogin` asks of it. `refresh`
 * runs in the login's injection context, so it can `inject`. */
export interface BrowserLoginOptions<L extends LoginTokens> {
  /** The stored JSON as this app's login, or null when it isn't one
   * (another app's on the same address, an old version's), which is then
   * dropped. Its tokens are already checked: this checks the account. */
  read: (stored: object) => L | null;
  /** The id of the account the login is for. */
  accountOf: (login: L) => string;
  /** The API's refresh request, sent without the access token
   * (`noauth`). Its error is passed on as it came. */
  refresh: (refreshToken: string) => Observable<L>;
  /** The `localStorage` key ("credentials" when left out). */
  key?: string;
  /** The address that logs out when it's opened ("/logout" when left out),
   * as the router writes it. The app is never loaded anew there. */
  logoutPage?: string;
  /** Where the app is loaded anew instead, as the router writes it ("/"
   * when left out): the first page of who's logged in, where "/" is
   * something else (a public site). */
  homePage?: string;
}

/** Loads the app anew: at `page`, or at the address the tab is on. A spec
 * gives its own, since a test's page can't be loaded. */
export const LOAD_APP = new InjectionToken<(page?: string) => void>("LoadApp", {
  providedIn: "root",
  factory: () => {
    const { location } = inject(DOCUMENT);
    return (page) => {
      if (page === undefined) location.reload();
      else location.replace(page);
    };
  },
});

/** How long another account's login waits, in ms, for what ends with the
 * one before it (`onEnd`): the page is loaded anew right after. */
export const loginEndWaitMs = 2000;

// Every tab of the app takes this lock to refresh (Web Locks API)
const refreshLockName = "auth-refresh";

// The task holding the lock, or directly where the browser has none
const withRefreshLock = <T>(task: () => Promise<T>): Promise<T> =>
  navigator.locks ? navigator.locks.request(refreshLockName, task) : task();

const hasTokens = (value: unknown): value is LoginTokens =>
  typeof value === "object" &&
  value !== null &&
  "accessToken" in value &&
  typeof value.accessToken === "string" &&
  "refreshToken" in value &&
  typeof value.refreshToken === "string";

/**
 * This browser's login: one for every tab, in `localStorage`. It's this
 * account's, or none, and each tab works with the one it was loaded with:
 *
 * - the same account's new tokens, from a refresh or a login in any tab,
 *   reach every tab, whose screens stay as they are;
 * - when the stored login ends or becomes another account's, every other
 *   tab loads the app anew, so one person's screen never works with
 *   another's tokens; not at the page that logs out (`logoutPage`), which
 *   would end the other's login: there it opens the app's first page;
 * - whatever ends a login (`end`, or another account's `enter`), what hangs
 *   from it (`onEnd`: a push subscription, rights kept in memory) ends too;
 * - a refresh token works once, so refreshes go one at a time, in this tab
 *   and among the tabs.
 *
 * The app extends it with how its login is read and refreshed, and with
 * what its screens ask of the account:
 *
 *   @Injectable({ providedIn: "root" })
 *   export class CredentialsService extends BrowserLogin<Credentials> {
 *     constructor() {
 *       super({
 *         read: (stored) => (isCredentials(stored) ? stored : null),
 *         accountOf: ({ user }) => user.id,
 *         refresh: (refreshToken) =>
 *           inject(ApiService).post("refresh", { body: { refreshToken } }, { headers: { noauth: "true" } }),
 *       });
 *     }
 *   }
 *
 * Built in an injection context.
 */
export abstract class BrowserLogin<L extends LoginTokens> {
  private readonly _injector = inject(Injector);
  private readonly _loadApp = inject(LOAD_APP);
  private readonly _document = inject(DOCUMENT);
  private readonly _key: string;
  private readonly _current = signal<L | null>(null);
  private readonly _endings = new Set<(ended: L) => unknown>();
  private _refreshing: Observable<L> | null = null;
  // What a browser that blocks the storage keeps: this tab's login alone
  private _unstored: string | null = null;

  /** The login this tab works with; null when logged out. */
  readonly current: Signal<L | null> = this._current.asReadonly();

  /** The id of its account, or null: what a choice remembered in this
   * browser is kept by, so one person's isn't another's. */
  readonly accountId: Signal<string | null> = computed(() => {
    const login = this._current();
    return login && this._options.accountOf(login);
  });

  protected constructor(private readonly _options: BrowserLoginOptions<L>) {
    this._key = _options.key ?? "credentials";
    this._current.set(this._stored());
    const view = this._document.defaultView;
    const onStorage = ({ key }: StorageEvent) => {
      // Null: the storage was cleared
      if (key === this._key || key === null) this._follow();
    };
    // A tab the browser had frozen may have heard nothing
    const onShown = () => {
      this._follow();
    };
    view?.addEventListener("storage", onStorage);
    view?.addEventListener("pageshow", onShown);
    inject(DestroyRef).onDestroy(() => {
      view?.removeEventListener("storage", onStorage);
      view?.removeEventListener("pageshow", onShown);
    });
  }

  /**
   * This browser's login is now this one: a login's answer, a link's, or
   * new tokens the API gave for the same account (its changed password).
   * It's stored at once, subscribed to or not; the answer is the login, as
   * soon as the tab goes on with it.
   *
   * Over another account's login, what that one held ends first (waited for
   * a little, `loginEndWaitMs`), and when this tab was working with it the
   * app is loaded anew, at `page` or where the tab is, and nothing is
   * answered: what the screens hold is the other person's, requests waiting
   * to go again included.
   */
  enter(login: L, page?: string): Observable<L> {
    const before = this._stored();
    const mine = untracked(this._current);
    this._store(login);
    const replacesMine = mine !== null && !this._sameAccount(mine, login);
    if (!replacesMine) this._current.set(login);
    const ending =
      before !== null && !this._sameAccount(before, login)
        ? this._ended(before)
        : null;
    if (!replacesMine)
      return ending ? from(ending.then(() => login)) : of(login);
    const load = () => {
      this._loadAnew(page);
    };
    if (ending) void ending.then(load);
    else load();
    return NEVER;
  }

  /** Changes what's stored of the account (the password it must change),
   * for every tab; nothing when this tab has no login, or when the stored
   * one is no longer its account's. */
  update(change: (login: L) => L): void {
    const login = this._follow();
    if (login) this._keep(change(login));
  }

  /**
   * This browser has no login from now on. False when the stored login is
   * already another account's, which stays: the tab loads the app anew,
   * with it, and goes to no login page.
   */
  end(): boolean {
    const mine = untracked(this._current);
    const stored = this._stored();
    if (mine && stored && !this._sameAccount(mine, stored)) {
      this._loadAnew();
      return false;
    }
    const ended = mine ?? stored;
    this._store(null);
    this._current.set(null);
    // What ends with the login doesn't hold the person here
    if (ended) void this._ended(ended);
    return true;
  }

  /** Runs when a login of this browser ends or gives way to another
   * account's, in the tab that did it (the others load the app anew), with
   * that login: to forget what was read for it, to end its push
   * subscription. A failure is logged and stops nothing. */
  onEnd(task: (ended: L) => unknown): void {
    this._endings.add(task);
  }

  /** The login that took the place of one whose access token the API
   * refused, since another request or another tab refreshed it: what was
   * refused goes again with it, without a refresh. Null when the refused
   * token is still the login's. */
  replaced(refused: string | undefined): L | null {
    const login = this._follow();
    return login && login.accessToken !== refused ? login : null;
  }

  /**
   * New tokens, with the stored refresh token. One request, however many
   * ask at once in this tab, and one tab at a time: a tab that waited takes
   * the tokens the other got. Give it the access token the API refused,
   * when that's why (a request's, a socket handshake's): if it was replaced
   * since, the stored login answers without a request. Without it, the
   * tokens are always new (the account's access changed).
   *
   * It fails with the request's own error, as it came, and with
   * "Logged out" when there's no login. When the login is no longer this
   * tab's account's, it never answers: the app is loading anew.
   */
  refresh(refused?: string): Observable<L> {
    const replaced = refused === undefined ? null : this.replaced(refused);
    if (replaced) return of(replaced);
    const mine = untracked(this._current);
    if (!mine) return throwError(() => new Error("Logged out"));
    this._refreshing ??= defer(() =>
      withRefreshLock(() => this._refreshOnce(mine)),
    ).pipe(
      // Out of the lock, which a tab that stays would hold forever
      switchMap((login) => (login ? of(login) : this._gone())),
      finalize(() => (this._refreshing = null)),
      shareReplay(1),
    );
    return this._refreshing;
  }

  // The new tokens; null when the login is no longer this account's
  private async _refreshOnce(mine: L): Promise<L | null> {
    // Whether another tab got tokens meanwhile: while this one waited for
    // the lock, or a login while the request was on its way
    const taken = () => {
      const stored = this._stored();
      if (!stored || !this._sameAccount(stored, mine)) return null;
      return stored.refreshToken === mine.refreshToken ? undefined : stored;
    };
    const before = taken();
    if (before !== undefined) return this._adopted(before);
    let answer: L;
    try {
      answer = await firstValueFrom(
        runInInjectionContext(this._injector, () =>
          this._options.refresh(mine.refreshToken),
        ),
      );
    } catch (error) {
      // Refused because a login took its place, or it ended
      const now = taken();
      if (now === undefined) throw error;
      return this._adopted(now);
    }
    // Logged out while it was on its way: the new tokens don't bring the
    // login back
    const after = taken();
    if (after !== undefined) return this._adopted(after);
    this._keep(answer);
    return answer;
  }

  // At the page given, or where the tab is. But where that logs out, at the
  // app's first page: what loads it is another person's login, which would
  // end as well
  private _loadAnew(page?: string): void {
    const { logoutPage = "/logout", homePage = "/" } = this._options;
    const path = this._document.location.pathname.replace(/\/$/, "");
    // What's before it is where the app is served ("" or "/app")
    const opened =
      page ??
      (path.endsWith(logoutPage)
        ? path.slice(0, -logoutPage.length) + homePage
        : undefined);
    if (opened === undefined) this._loadApp();
    else this._loadApp(opened);
  }

  private _adopted(login: L | null): L | null {
    if (login) this._current.set(login);
    return login;
  }

  // A refresh whose login is gone: ended by this tab, or by another, whose
  // storage event is on its way here
  private _gone(): Observable<never> {
    if (!untracked(this._current))
      return throwError(() => new Error("Logged out"));
    this._loadAnew();
    return NEVER;
  }

  // The login this tab goes on with, after what the other tabs stored: the
  // same account's newest tokens. With another account's login, or none, in
  // its place, the app is loaded anew, and until then the tab keeps the
  // login it has, never the other's
  private _follow(): L | null {
    const mine = untracked(this._current);
    const stored = this._stored();
    if (mine && !(stored && this._sameAccount(mine, stored))) {
      this._loadAnew();
      return null;
    }
    if (JSON.stringify(stored) !== JSON.stringify(mine))
      this._current.set(stored);
    return stored;
  }

  private _sameAccount(one: L, other: L): boolean {
    return this._options.accountOf(one) === this._options.accountOf(other);
  }

  // Runs what ends with the login; null when nothing has to be waited for
  private _ended(login: L): Promise<unknown> | null {
    const waits = [...this._endings].flatMap((task) => {
      try {
        const done = task(login);
        return done instanceof Promise
          ? [
              done.catch((error: unknown) => {
                log.warn("What ends with the login failed", error);
              }),
            ]
          : [];
      } catch (error) {
        log.warn("What ends with the login failed", error);
        return [];
      }
    });
    return waits.length
      ? Promise.race([
          Promise.all(waits),
          new Promise((resolve) => setTimeout(resolve, loginEndWaitMs)),
        ])
      : null;
  }

  private _keep(login: L): void {
    this._store(login);
    this._current.set(login);
  }

  private _store(login: L | null): void {
    this._unstored = login && JSON.stringify(login);
    try {
      if (this._unstored === null) localStorage.removeItem(this._key);
      else localStorage.setItem(this._key, this._unstored);
    } catch {
      // Blocked: this tab keeps its own
    }
  }

  private _saved(): string | null {
    try {
      return localStorage.getItem(this._key);
    } catch {
      return this._unstored;
    }
  }

  // The stored login, when it's this app's. As a login, another app's would
  // open nothing, and the guards could send it around forever: it's dropped
  private _stored(): L | null {
    const saved = this._saved();
    if (saved === null) return null;
    let login: L | null = null;
    try {
      const value: unknown = JSON.parse(saved);
      login = hasTokens(value) ? this._options.read(value) : null;
    } catch {
      // Not JSON
    }
    if (!login) this._store(null);
    return login;
  }
}
