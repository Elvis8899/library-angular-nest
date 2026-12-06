import { injectable } from "@elvis8899/kit-server";
import {
  SessionHandshake,
  Sessions,
  SocketSessions,
} from "@elvis8899/kit-server/sessions";
import { LIVE_UPDATES_PATH, LiveUpdateEvents } from "@library/contracts";
import { roomsFor, roomsOf } from "@modules/liveUpdates/socketRooms";
import {
  RESOURCE_CHANGED,
  ResourceChange,
} from "@shared/domainEventPublisher/resourceChanged.event";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";
import { Server as HttpServer } from "node:http";
import { Server, Socket } from "socket.io";

type ServerEvents = LiveUpdateEvents;
interface SocketData {
  user: RequestJWTPayload;
}
export type SocketServer = Server<
  Record<string, never>,
  ServerEvents,
  Record<string, never>,
  SocketData
>;
export type AuthenticatedSocket = Socket<
  Record<string, never>,
  ServerEvents,
  Record<string, never>,
  SocketData
>;

/**
 * The live updates: socket.io on the API's own HTTP server, at
 * LIVE_UPDATES_PATH, telling each client's rooms what changed (its
 * module's subscriptions). Same origin as the API (nginx in production,
 * the dev server's proxy), so no CORS. A socket closes when its user's
 * sessions end or access changes (the kit's SocketSessions): the client
 * refreshes, and connects again or goes to the login page.
 */
export class SocketGateway {
  private server!: SocketServer;

  // What it asks of the sessions and the open sockets, so its spec stands
  // in for them without a cast
  constructor(
    private readonly sessions: SessionHandshake<RequestJWTPayload>,
    private readonly sockets: Pick<SocketSessions, "opened" | "closed">,
  ) {}

  /** Serves the sockets on the API's server, before it listens. */
  attach(httpServer: HttpServer): void {
    const server: SocketServer = new Server(httpServer, {
      path: LIVE_UPDATES_PATH,
    });
    this.afterInit(server);
    server.on("connection", (client) => {
      void this.handleConnection(client);
    });
    this.server = server;
  }

  /** Disconnects the clients, and closes the HTTP server too: first, so
   * closing the server doesn't wait for them. */
  async close(): Promise<void> {
    await this.server.close();
  }

  // A connection without a current access token (`auth.token`, checked as
  // every request's) is refused in the handshake: the client gets a
  // connect_error and no events
  afterInit(server: SocketServer): void {
    server.use((socket, next) => {
      this.sessions.handshake(socket.handshake.auth, socket.handshake).then(
        (user) => {
          socket.data.user = user;
          next();
        },
        () => {
          next(new Error("Unauthorized"));
        },
      );
    });
  }

  // Kept from its rooms to its disconnection (the kit joins it to its
  // user's and its session's too), and closed if its user's access moved
  // while it connected
  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    const { user } = client.data;
    client.on("disconnect", () => {
      this.sockets.closed(client, user.sub);
    });
    await client.join(roomsOf(user));
    await this.sockets.opened(client, user);
  }

  handleResourceChanged(change: ResourceChange): void {
    const rooms = roomsFor(change);
    (rooms === null ? this.server : this.server.to(rooms)).emit(
      RESOURCE_CHANGED,
      change,
    );
  }
}
injectable(SocketGateway, [Sessions, SocketSessions]);
