import { injectable } from "@elvis8899/kit-server";
import { Sessions } from "@elvis8899/kit-server/sessions";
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
 * the dev server's proxy), so no CORS.
 */
export class SocketGateway {
  private server!: SocketServer;

  constructor(private readonly sessions: Sessions) {}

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
      this.sessions.handshake<RequestJWTPayload>(socket.handshake.auth).then(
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

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    await client.join(roomsOf(client.data.user));
  }

  handleResourceChanged(change: ResourceChange): void {
    const rooms = roomsFor(change);
    (rooms === null ? this.server : this.server.to(rooms)).emit(
      RESOURCE_CHANGED,
      change,
    );
  }
}
injectable(SocketGateway, [Sessions]);
