import {
  computed,
  effect,
  inject,
  Injectable,
  InjectionToken,
  untracked,
} from "@angular/core";
import { AppSession } from "@app/services/appSession.service";
import { CredentialsService } from "@app/services/credentials.service";
import { isApiRefusal } from "@elvis8899/kit-angular";
import {
  LIVE_UPDATES_PATH,
  type LiveUpdateEvents,
  Resource,
  RESOURCE_CHANGED,
  type ResourceChange,
} from "@library/contracts";
import { filter, map, merge, Observable, Subject } from "rxjs";
import { io, Socket } from "socket.io-client";

/** What a screen shows and reloads (the contracts' `Resource`). */
export const RESOURCE = {
  USERS: Resource.Users,
  // Lending example
  BOOKS: Resource.Books,
  RENTALS: Resource.Rentals,
} as const;
export type RESOURCE = Resource;

/** A change the backend announces: the client reloads it through REST. */
export type { ResourceChange };

// The API's Socket.IO gateway, on the page's own host (nginx, or the dev
// server's proxy)
export const LIVE_UPDATES_SOCKET = new InjectionToken<Socket<LiveUpdateEvents>>(
  "LiveUpdatesSocket",
  {
    providedIn: "root",
    factory: () => io({ path: LIVE_UPDATES_PATH, autoConnect: false }),
  },
);

/**
 * Tells screens when what they show changed, so they reload it. Connected
 * while a user is logged in, and again as another user, who joins other
 * rooms. Changes announced while disconnected are lost, so after a
 * reconnection every screen reloads. The API closes the socket when the
 * user's sessions end or access changes: refreshed, it connects again with
 * the new access; refused, the session ends on the login page.
 */
@Injectable({
  providedIn: "root",
})
export class LiveUpdatesService {
  private readonly _socket = inject(LIVE_UPDATES_SOCKET);
  private readonly _credentials = inject(CredentialsService);
  private readonly _session = inject(AppSession);
  private readonly _changes = new Subject<ResourceChange>();
  private readonly _reconnected = new Subject<void>();
  private _connectedBefore = false;
  private _refreshTried = false;
  // The access token the last handshake sent
  private _handshakeToken: string | undefined;

  // Refreshed tokens keep the session; another user or role starts a new one
  private readonly _login = computed(() => {
    const user = this._credentials.credentials?.user;
    return user ? `${user.id} ${user.role}` : null;
  });

  constructor() {
    // Read on every (re)connection, so it sends the current access token
    // (untracked: a connect the login's effect starts doesn't make the
    // effect follow the token)
    this._socket.auth = (cb) => {
      this._handshakeToken = untracked(
        () => this._credentials.credentials?.accessToken,
      );
      cb({ token: this._handshakeToken });
    };
    this._socket.on(RESOURCE_CHANGED, (change) => this._changes.next(change));
    this._socket.on("connect", () => {
      this._refreshTried = false;
      if (this._connectedBefore) this._reconnected.next();
      this._connectedBefore = true;
    });
    this._socket.on("connect_error", (error) => this._onConnectError(error));
    // Closed by the API (its user's sessions ended or access changed), which
    // Socket.IO doesn't reconnect by itself
    this._socket.on("disconnect", (reason) => {
      if (reason !== "io server disconnect") return;
      this._refreshTried = true;
      this._refreshAndConnect();
    });
    effect(() => {
      const login = this._login();
      this._socket.disconnect();
      if (login) this._socket.connect();
    });
  }

  /**
   * Connects again with the stored tokens: after a change of the user's own
   * password, whose tokens are new while the API left this tab's socket
   * open, so its socket carries the new session from then on (a later
   * change spares that one). Screens reload, as after any reconnection.
   */
  reconnect() {
    this._socket.disconnect();
    if (this._login()) this._socket.connect();
  }

  /** Each reconnection after the first connection: a deploy restarts nginx,
   * which carries the socket, so every open tab sees one when a new version
   * is being served. */
  readonly reconnected: Observable<void> = this._reconnected.asObservable();

  /** The changes of a resource, and one after each reconnection. */
  changes(resource: RESOURCE): Observable<ResourceChange> {
    return merge(
      this._changes.pipe(filter((change) => change.resource === resource)),
      this._reconnected.pipe(map(() => ({ resource }))),
    );
  }

  // A refused handshake isn't retried by Socket.IO. The access token may
  // have expired: refresh it once, then connect again; one already replaced
  // since the handshake sent it isn't refreshed again
  private _onConnectError(error: Error) {
    if (error.message !== "Unauthorized" || this._refreshTried) return;
    this._refreshTried = true;
    this._refreshAndConnect(this._handshakeToken);
  }

  // The API refusing the refresh (an API error, with its code) means the
  // session ended: the login page, and no socket until the next login. A
  // refresh that didn't reach it is left to the HTTP requests
  private _refreshAndConnect(refused?: string) {
    this._credentials.refresh(refused).subscribe({
      next: () => this._socket.connect(),
      error: (error: unknown) => {
        if (isApiRefusal(error)) this._session.end();
      },
    });
  }
}
