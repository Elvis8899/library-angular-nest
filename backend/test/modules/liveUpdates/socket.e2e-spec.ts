import { DomainEventPublisher, executeTask } from "@elvis8899/kit-server";
import { Sessions } from "@elvis8899/kit-server/sessions";
import { sessionAccountOf } from "@modules/auth/utils/sessions";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { User, UserRoleEnum } from "@modules/user/domain/user.entity";
import { BcryptPasswordHasher } from "@modules/user/utils/bcryptPasswordHasher";
import {
  Resource,
  RESOURCE_CHANGED,
  ResourceChange,
  resourceChanged,
} from "@shared/domainEventPublisher/resourceChanged.event";
import { UserBuilder } from "@test/dataBuilders/userBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { io, Socket } from "socket.io-client";
import { z } from "zod";

// Real sockets against the listening app, with access tokens of stored
// users from its sessions
const e2e = useE2eApp({ resetEachTest: true });
let url: string;
const sockets: Socket[] = [];

const userOf = async (role: UserRoleEnum, index: number) => {
  const user = new UserBuilder(index)
    .withEmail(`user${index.toString()}@example.com`)
    .withRole(role)
    .withCPF(role === UserRoleEnum.Admin ? "" : "52998224725")
    .build();
  await executeTask(e2e.get(UserRepository).save(user));
  return user;
};

// A login of the user: another browser's, each call
const loginOf = async (user: User) => {
  const { accessToken } = await executeTask(
    e2e.get(Sessions).start(sessionAccountOf(user)),
  );
  return accessToken;
};

const tokenFor = async (role: UserRoleEnum, index: number) =>
  loginOf(await userOf(role, index));

const open = (auth: Record<string, unknown>) => {
  const socket = io(url, {
    path: "/v1/socket.io",
    transports: ["websocket"],
    reconnection: false,
    auth,
  });
  sockets.push(socket);
  return socket;
};

// Resolves "connected", or the message of the handshake's connect_error
const connect = (auth: Record<string, unknown>) =>
  new Promise<{ socket: Socket; result: string }>((resolve) => {
    const socket = open(auth);
    socket.on("connect", () => {
      resolve({ socket, result: "connected" });
    });
    socket.on("connect_error", (error) => {
      resolve({ socket, result: error.message });
    });
  });

const connectWith = async (token: string) => {
  const { socket, result } = await connect({ token });
  expect(result).toBe("connected");
  const received: ResourceChange[] = [];
  socket.on(RESOURCE_CHANGED, (change: unknown) => {
    received.push(ResourceChangeBody.parse(change));
  });
  // Why the server closed it, once it did
  const closed: string[] = [];
  socket.on("disconnect", (reason) => {
    closed.push(reason);
  });
  return { socket, received, closed };
};

const connectAs = async (role: UserRoleEnum, index: number) =>
  (await connectWith(await tokenFor(role, index))).received;

const ResourceChangeBody = z.object({
  resource: z.enum(Resource),
  key: z.string().optional(),
});

const publish = (change: ResourceChange) =>
  executeTask(
    e2e.get(DomainEventPublisher).publishEvent(resourceChanged(change)),
  );

beforeAll(async () => {
  // The Socket.IO server only answers on a listening app
  await e2e.app.listen(0, "127.0.0.1");
  const { port } = z
    .object({ port: z.number() })
    .parse(e2e.app.server.address());
  url = `http://127.0.0.1:${String(port)}`;
});

afterEach(() => {
  sockets.splice(0).forEach((socket) => socket.disconnect());
});

describe("[e2e] Socket", () => {
  it("Should refuse a handshake without a token, or with an invalid one", async () => {
    await expect(connect({})).resolves.toMatchObject({
      result: "Unauthorized",
    });
    await expect(connect({ token: "not-a-jwt" })).resolves.toMatchObject({
      result: "Unauthorized",
    });
  });

  it("Should refuse a token from before its user's sessions ended", async () => {
    const token = await tokenFor(UserRoleEnum.Client, 2);
    await e2e
      .http()
      .post("/v1/logout")
      .set("Authorization", `Bearer ${token}`)
      .expect(204);

    await expect(connect({ token })).resolves.toMatchObject({
      result: "Unauthorized",
    });
  });

  it("Should send the accounts' changes to the admins only, the others to everyone", async () => {
    const admin = await connectAs(UserRoleEnum.Admin, 1);
    const client = await connectAs(UserRoleEnum.Client, 2);
    const users = { resource: Resource.Users, key: "id" };
    // Lending example: the only resources everyone reads
    const books = { resource: Resource.Books };

    await publish(users);
    // A later change for everyone, so the client's socket gets one too
    await publish(books);

    await vi.waitFor(() => {
      expect(admin).toEqual([users, books]);
      expect(client).toEqual([books]);
    });
  });

  describe("A connected socket", () => {
    const serverClosed = "io server disconnect";
    const post = (path: string, token: string, status: number) =>
      e2e
        .http()
        .post(path)
        .set("Authorization", `Bearer ${token}`)
        .expect(status);

    // The other user's socket stays connected, and still hears a change
    const expectStillConnected = async (other: {
      socket: Socket;
      received: ResourceChange[];
    }) => {
      const books = { resource: Resource.Books };
      await publish(books);
      await vi.waitFor(() => {
        expect(other.received).toEqual([books]);
      });
      expect(other.socket.connected).toBe(true);
    };

    it("Should close when its user logs out elsewhere, another user's staying connected", async () => {
      const user = await userOf(UserRoleEnum.Client, 2);
      const [here, elsewhere] = [await loginOf(user), await loginOf(user)];
      const socket = await connectWith(here);
      const other = await connectWith(await tokenFor(UserRoleEnum.Admin, 1));

      await post("/v1/logout", elsewhere, 204);

      await vi.waitFor(() => {
        expect(socket.closed).toEqual([serverClosed]);
      });
      await expectStillConnected(other);
      expect(socket.received).toEqual([]);
    });

    it("Should close the other browsers' sockets when its user changes the password here, this tab's staying open", async () => {
      const user = new UserBuilder(2)
        .withEmail("user2@example.com")
        .withPassword(await new BcryptPasswordHasher().hash("123456"))
        .build();
      await executeTask(e2e.get(UserRepository).save(user));
      const [here, elsewhere] = [await loginOf(user), await loginOf(user)];
      const thisTab = await connectWith(here);
      const otherBrowser = await connectWith(elsewhere);

      const answer = await e2e.api.put(
        "users/me/password",
        { body: { currentPassword: "123456", newPassword: "novaSenha" } },
        { headers: { Authorization: `Bearer ${here}` } },
      );

      await vi.waitFor(() => {
        expect(otherBrowser.closed).toEqual([serverClosed]);
      });
      // This tab's socket goes on hearing the changes until it connects
      // again with its new tokens, which it may
      await expectStillConnected(thisTab);
      expect(thisTab.closed).toEqual([]);
      const again = await connectWith(answer.accessToken);
      expect(again.socket.connected).toBe(true);
    });

    it("Should close when an admin deactivates its user, the admin's staying connected", async () => {
      const user = await userOf(UserRoleEnum.Client, 2);
      const socket = await connectWith(await loginOf(user));
      const adminToken = await tokenFor(UserRoleEnum.Admin, 1);
      const admin = await connectWith(adminToken);

      await post(`/v1/users/${user.id}/deactivate`, adminToken, 200);

      await vi.waitFor(() => {
        expect(socket.closed).toEqual([serverClosed]);
      });
      // The admin's socket heard the account change, and goes on
      await vi.waitFor(() => {
        expect(admin.received).toEqual([
          { resource: Resource.Users, key: user.id },
        ]);
      });
      expect(admin.socket.connected).toBe(true);
    });

    it("Should close when its user's access changes, and connect again with refreshed tokens", async () => {
      const user = await userOf(UserRoleEnum.Client, 2);
      const { accessToken, refreshToken } = await executeTask(
        e2e.get(Sessions).start(sessionAccountOf(user)),
      );
      const socket = await connectWith(accessToken);
      const adminToken = await tokenFor(UserRoleEnum.Admin, 1);
      const { password: _, ...changes } = new UserBuilder(2)
        .withEmail("user2@example.com")
        .withRole(UserRoleEnum.Admin)
        .withCPF("")
        .buildCreateDTO();

      await e2e
        .http()
        .put(`/v1/users/${user.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send(changes)
        .expect(200);

      await vi.waitFor(() => {
        expect(socket.closed).toEqual([serverClosed]);
      });
      // Its session goes on: refreshed, it's an admin's socket now
      const refreshed = z
        .object({ accessToken: z.string() })
        .parse(
          (
            await e2e
              .http()
              .post("/v1/refresh")
              .send({ refreshToken })
              .expect(200)
          ).body,
        );
      const again = await connectWith(refreshed.accessToken);
      const users = { resource: Resource.Users, key: "id" };
      await publish(users);
      await vi.waitFor(() => {
        expect(again.received).toEqual([users]);
      });
    });
  });
});
