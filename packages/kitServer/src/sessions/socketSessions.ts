import { injectable } from "../application/container.js";
import { E } from "../application/monads.js";
import {
  AccessVersions,
  type AccessChangeListener,
  type EndedOptions,
} from "./accessVersions.js";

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
  /** Joins rooms (Socket.IO's `join`): its login's and its session's,
   * which `opened` joins it to (`sessionRoomsOf`). A socket without rooms
   * joins none. */
  join?(rooms: string[]): unknown;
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

// Whether a socket closed (read again after an await)
const isClosed = (socket: SessionSocket): boolean => socket.connected === false;

/** A login's room, which every socket of its sessions joins
 * (`SocketSessions.opened`): `user:<id>`. */
export const userRoom = (userId: string): string => `user:${userId}`;

/** A session's room, by its tokens' `sid`, which its sockets join
 * (`SocketSessions.opened`), so a message to its login can leave it out:
 * `session:<sid>`. */
export const sessionRoom = (sid: string): string => `session:${sid}`;

/** The rooms a socket of these claims joins: its login's, and its
 * session's when its token carries one. */
export const sessionRoomsOf = (claims: SocketClaims): string[] => [
  userRoom(claims.sub),
  ...(claims.sid === undefined ? [] : [sessionRoom(claims.sid)]),
];

/** What sends to rooms: Socket.IO's server (`to(rooms)`, then
 * `except(room)`), or any socket server's through a small adapter. */
export interface RoomSender<
  Broadcast extends { except(room: string): Broadcast },
> {
  to(rooms: string[]): Broadcast;
}

/**
 * The open tabs of some logins (their rooms, `userRoom`), but a spared
 * session's (`except`, as `AccessVersions.ended`'s, its `sessionRoom`
 * left out): where an app's announcement of a change (`sessionProviders`'
 * `announce`, its `except.sid` carried in the event) goes, so every
 * session hears it but the one whose answer carries its new tokens.
 * Undefined for no logins, as a server's `to([])` would send to everyone:
 * `toUsers(server, userIds, { except: { sid } })?.emit("access.changed")`.
 */
export const toUsers = <Broadcast extends { except(room: string): Broadcast }>(
  server: RoomSender<Broadcast>,
  userIds: readonly string[],
  { except }: EndedOptions = {},
): Broadcast | undefined => {
  if (userIds.length === 0) return undefined;
  const rooms = server.to(userIds.map(userRoom));
  return except?.sid === undefined
    ? rooms
    : rooms.except(sessionRoom(except.sid));
};

/**
 * The open sockets of each login, closed when its versions move
 * (`AccessVersions.changed` or `ended`): an ended session's, so its tab
 * stops hearing what changed and its client, refused a refresh, goes to the
 * login page; and a changed access's, so its client refreshes, connects
 * again and is checked again at the handshake, joining the rooms of its
 * new access. An `ended` that spares a session (`except`, the writer's own)
 * leaves that session's sockets open, and one session's own end
 * (`Sessions.end`) closes that session's alone. A socket server keeps each
 * socket from its handshake
 * (`opened`, which joins it to its login's and its session's rooms, so
 * `toUsers` reaches it) to its disconnection (`closed`).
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
   * Keeps a socket whose handshake passed, once it joined the app's rooms,
   * joining it to its login's and its session's (`sessionRoomsOf`), and
   * checks its token again: a change told while the handshake ran found no
   * socket to close, so one no longer current closes now (false). True when
   * it stays open.
   */
  opened = async (
    socket: SessionSocket,
    claims: SocketClaims,
  ): Promise<boolean> => {
    if (isClosed(socket)) return false;
    await socket.join?.(sessionRoomsOf(claims));
    // One that closed while it joined is gone: its disconnection came first
    if (isClosed(socket)) return false;
    const sockets =
      this.open.get(claims.sub) ?? new Map<SessionSocket, string | undefined>();
    sockets.set(socket, claims.sid);
    this.open.set(claims.sub, sockets);
    const current = await this.versions.isCurrent(
      claims.sub,
      claims.av ?? 0,
      claims.sid,
    )();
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
  // refresh, refused or not; but a spared session's stay open, and those of
  // the others when one session ended
  private readonly changed: AccessChangeListener = ({
    userIds,
    except,
    only,
  }) => {
    for (const userId of userIds) {
      const sockets = this.open.get(userId);
      if (!sockets) continue;
      for (const [socket, sid] of sockets) {
        if (except !== undefined && sid === except.sid) continue;
        if (only !== undefined && sid !== only.sid) continue;
        this.closed(socket, userId);
        socket.disconnect(true);
      }
    }
  };
}
injectable(SocketSessions, [AccessVersions]);
