import { injectable } from "../application/container.js";
import { E } from "../application/monads.js";
import { AccessVersions, type AccessChangeListener } from "./accessVersions.js";

/**
 * An open socket as the sessions see it: closed when its login's sessions
 * end or its access changes. Socket.IO's server-side `Socket` is one; any
 * socket server's can be, through a small adapter.
 */
export interface SessionSocket {
  /** Closes it; Socket.IO's client sees "io server disconnect" and doesn't
   * reconnect by itself. */
  disconnect(close?: boolean): unknown;
  /** False once it closed: one closed during its handshake isn't kept. */
  readonly connected?: boolean;
}

/** What an open socket's handshake checked of its access token
 * (`Sessions.handshake`'s claims). */
export interface SocketClaims {
  sub: string;
  av?: number;
  /** The session its token belongs to; absent from tokens issued before
   * access tokens carried it, whose sockets no `ended` spares. */
  sid?: string;
}

/**
 * The open sockets of each login, closed when its versions move
 * (`AccessVersions.changed` or `ended`): an ended session's, so its tab
 * stops hearing what changed and its client, refused a refresh, goes to the
 * login page; and a changed access's, so its client refreshes, connects
 * again and is checked again at the handshake, joining the rooms of its
 * new access. An `ended` that spares a session (`except`, the writer's own)
 * leaves that session's sockets open. A socket server keeps each socket from its handshake
 * (`opened`) to its disconnection (`closed`).
 *
 * An access token expiring while its socket is open closes nothing: the
 * handshake checked it, and every change of the login's sessions or access
 * closes the socket, which is what the token's expiry stands for between
 * requests. Its next request refreshes as ever. One process only, as
 * `AccessVersions`.
 */
export class SocketSessions {
  // Each login's sockets, with the session their token belongs to
  private readonly open = new Map<
    string,
    Map<SessionSocket, string | undefined>
  >();

  constructor(private readonly versions: AccessVersions) {
    versions.watch(this.changed);
  }

  /**
   * Keeps a socket whose handshake passed, once it joined its rooms, and
   * checks its token again: a change told while the handshake ran found no
   * socket to close, so one no longer current closes now (false). True when
   * it stays open.
   */
  opened = async (
    socket: SessionSocket,
    claims: SocketClaims,
  ): Promise<boolean> => {
    if (socket.connected === false) return false;
    const sockets =
      this.open.get(claims.sub) ?? new Map<SessionSocket, string | undefined>();
    sockets.set(socket, claims.sid);
    this.open.set(claims.sub, sockets);
    const current = await this.versions.isCurrent(claims.sub, claims.av ?? 0)();
    if (E.isRight(current) && current.right) return true;
    this.closed(socket, claims.sub);
    socket.disconnect(true);
    return false;
  };

  /** Forgets a socket that disconnected. */
  closed = (socket: SessionSocket, userId: string): void => {
    const sockets = this.open.get(userId);
    sockets?.delete(socket);
    if (sockets?.size === 0) this.open.delete(userId);
  };

  // Either reason closes them, the client telling them apart by its
  // refresh, refused or not; but a spared session's stay open
  private readonly changed: AccessChangeListener = ({ userIds, except }) => {
    for (const userId of userIds) {
      const sockets = this.open.get(userId);
      if (!sockets) continue;
      for (const [socket, sid] of sockets) {
        if (except !== undefined && sid === except.sid) continue;
        this.closed(socket, userId);
        socket.disconnect(true);
      }
    }
  };
}
injectable(SocketSessions, [AccessVersions]);
