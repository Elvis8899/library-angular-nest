import { FPF } from "@elvis8899/kit-server";
import { Sessions, SocketSessions } from "@elvis8899/kit-server/sessions";
import {
  SocketGateway,
  SocketServer,
} from "@modules/liveUpdates/socket.gateway";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import {
  Resource,
  RESOURCE_CHANGED,
} from "@shared/domainEventPublisher/resourceChanged.event";
import { RequestJWTPayload } from "@shared/utils/http/authenticatedRequest";

type Middleware = (
  socket: { handshake: { auth: unknown }; data: Partial<{ user: unknown }> },
  next: (error?: Error) => void,
) => void;

describe("[Unit] Socket gateway", () => {
  const user: RequestJWTPayload = FPF.unsafeCoerce({
    sub: "user-id",
    role: UserRoleEnum.Admin,
  });
  const sessionHandshake = vi.fn(() => Promise.resolve(user));
  const sockets = {
    opened: vi.fn(() => Promise.resolve(true)),
    closed: vi.fn(),
  };
  const toRooms = { emit: vi.fn() };
  const server = { use: vi.fn(), emit: vi.fn(), to: vi.fn(() => toRooms) };
  let gateway: SocketGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new SocketGateway(
      FPF.unsafeCoerce<object, Sessions>({ handshake: sessionHandshake }),
      FPF.unsafeCoerce<typeof sockets, SocketSessions>(sockets),
    );
    Object.assign(gateway, { server });
  });

  // Registers the handshake middleware and runs it for one socket
  const handshake = async (auth: unknown) => {
    gateway.afterInit(FPF.unsafeCoerce<typeof server, SocketServer>(server));
    const [[middleware]] = FPF.unsafeCoerce<unknown, [[Middleware]]>(
      server.use.mock.calls,
    );
    const socket = { handshake: { auth }, data: {} };
    const error = await new Promise<Error | undefined>((resolve) => {
      middleware(socket, resolve);
    });
    return { error, socket };
  };

  it("Should accept a handshake the sessions accept, keeping its user", async () => {
    const { error, socket } = await handshake({ token: "token" });

    expect(error).toBeUndefined();
    expect(sessionHandshake).toHaveBeenCalledWith({ token: "token" });
    expect(socket.data).toEqual({ user });
  });

  it("Should refuse a handshake the sessions refuse", async () => {
    sessionHandshake.mockRejectedValueOnce(new Error("invalid"));

    const { error } = await handshake({});

    expect(error?.message).toBe("Unauthorized");
  });

  it("Should join the rooms of the token's role on connection, then keep the socket until it disconnects", async () => {
    const join = vi.fn();
    const handlers = new Map<string, () => void>();
    const client = {
      data: { user },
      join,
      on: (event: string, handler: () => void) => handlers.set(event, handler),
    };

    await gateway.handleConnection(FPF.unsafeCoerce(client));

    expect(join).toHaveBeenCalledWith(["admins"]);
    expect(sockets.opened).toHaveBeenCalledWith(client, user);
    expect(sockets.closed).not.toHaveBeenCalled();
    handlers.get("disconnect")?.();
    expect(sockets.closed).toHaveBeenCalledWith(client, "user-id");
  });

  it("Should send the admins' change to their room", () => {
    const change = { resource: Resource.Users, key: "id" };

    gateway.handleResourceChanged(change);

    expect(server.to).toHaveBeenCalledWith(["admins"]);
    expect(toRooms.emit).toHaveBeenCalledWith(RESOURCE_CHANGED, change);
    expect(server.emit).not.toHaveBeenCalled();
  });

  it("Should send a change without rooms to everyone", () => {
    // Lending example: the only resources everyone reads
    const change = { resource: Resource.Books };

    gateway.handleResourceChanged(change);

    expect(server.emit).toHaveBeenCalledWith(RESOURCE_CHANGED, change);
    expect(server.to).not.toHaveBeenCalled();
  });
});
