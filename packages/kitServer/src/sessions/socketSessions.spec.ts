import { describe, expect, it, vi } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { TE } from "../application/monads.js";
import { AccessVersionRows, sessionsContainer } from "../specHelpers.js";
import { AccessVersions } from "./accessVersions.js";
import { Sessions } from "./sessions.js";
import {
  sessionRoom,
  sessionRoomsOf,
  SocketSessions,
  toUsers,
  userRoom,
  type SessionSocket,
} from "./socketSessions.js";

// A socket as Socket.IO's server holds it: connected until disconnected
const socketOf = (connected = true) => {
  const socket = {
    connected,
    disconnect: vi.fn((close?: boolean) => {
      socket.connected = false;
      return close;
    }),
  };
  return socket;
};

describe("SocketSessions", () => {
  const setUp = () => {
    const rows = new AccessVersionRows();
    rows.versions.set("user-1", 0);
    rows.versions.set("user-2", 0);
    const versions = new AccessVersions(rows);
    return { rows, versions, sockets: new SocketSessions(versions) };
  };

  it("Should close the open sockets of logins whose sessions ended, and theirs only", async () => {
    const { rows, versions, sockets } = setUp();
    const [first, second, other] = [socketOf(), socketOf(), socketOf()];
    expect(
      await Promise.all([
        sockets.opened(first, { sub: "user-1", av: 0 }),
        sockets.opened(second, { sub: "user-1" }),
        sockets.opened(other, { sub: "user-2", av: 0 }),
      ]),
    ).toEqual([true, true, true]);
    rows.versions.set("user-1", 1);

    await executeTask(versions.ended(["user-1"]));

    expect(first.disconnect).toHaveBeenCalledWith(true);
    expect(second.disconnect).toHaveBeenCalledWith(true);
    expect(other.disconnect).not.toHaveBeenCalled();
  });

  it("Should leave open the sockets of the session an ended spares, and close the login's others", async () => {
    const { rows, versions, sockets } = setUp();
    const [writer, writerOther, otherBrowser, oldToken] = [
      socketOf(),
      socketOf(),
      socketOf(),
      socketOf(),
    ];
    await Promise.all([
      sockets.opened(writer, { sub: "user-1", av: 0, sid: "session-1" }),
      sockets.opened(writerOther, { sub: "user-1", av: 0, sid: "session-1" }),
      sockets.opened(otherBrowser, { sub: "user-1", av: 0, sid: "session-2" }),
      // A token from before access tokens carried their session
      sockets.opened(oldToken, { sub: "user-1", av: 0 }),
    ]);
    rows.versions.set("user-1", 1);

    await executeTask(
      versions.ended(["user-1"], { except: { sid: "session-1" } }),
    );

    expect(writer.disconnect).not.toHaveBeenCalled();
    expect(writerOther.disconnect).not.toHaveBeenCalled();
    expect(otherBrowser.disconnect).toHaveBeenCalledWith(true);
    expect(oldToken.disconnect).toHaveBeenCalledWith(true);

    // Still kept: a later change closes them
    await executeTask(versions.changed(["user-1"]));
    expect(writer.disconnect).toHaveBeenCalledWith(true);
    expect(otherBrowser.disconnect).toHaveBeenCalledTimes(1);
  });

  it("Should close only the sockets of a session that ended by itself, one still opening too", async () => {
    const { container, versions: rows } = sessionsContainer();
    rows.versions.set("user-1", 0);
    const [sockets, sessions] = [
      container.get(SocketSessions),
      container.get(Sessions),
    ];
    const [left, other, late] = [socketOf(), socketOf(), socketOf()];
    const claims = { sub: "user-1", av: 0, sid: "session-1" };
    await sockets.opened(left, claims);
    await sockets.opened(other, { ...claims, sid: "session-2" });

    await executeTask(sessions.end(claims));

    expect(left.disconnect).toHaveBeenCalledWith(true);
    expect(other.disconnect).not.toHaveBeenCalled();
    // Its handshake passed just before
    expect(await sockets.opened(late, claims)).toBe(false);
    expect(late.disconnect).toHaveBeenCalledWith(true);
  });

  it("Should spare nothing when the writer's session is unknown", async () => {
    const { rows, versions, sockets } = setUp();
    const socket = socketOf();
    await sockets.opened(socket, { sub: "user-1", av: 0, sid: "session-1" });
    rows.versions.set("user-1", 1);

    await executeTask(
      versions.ended(["user-1"], { except: { sid: undefined } }),
    );

    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it("Should close those whose access changed too, so they're checked again as they reconnect", async () => {
    const { rows, versions, sockets } = setUp();
    const socket = socketOf();
    await sockets.opened(socket, { sub: "user-1", av: 0 });
    rows.versions.set("user-1", 1);

    await executeTask(versions.changed(["user-1"]));
    // Already closed: a later change finds nothing to close
    await executeTask(versions.changed(["user-1"]));

    expect(socket.disconnect).toHaveBeenCalledTimes(1);
  });

  it("Should not close a socket that disconnected before", async () => {
    const { versions, sockets } = setUp();
    const [gone, open] = [socketOf(), socketOf()];
    await sockets.opened(gone, { sub: "user-1", av: 0 });
    await sockets.opened(open, { sub: "user-1", av: 0 });

    sockets.closed(gone, "user-1");
    sockets.closed(open, "user-1");
    // Never kept
    sockets.closed(socketOf(), "user-2");
    await executeTask(versions.ended(["user-1", "user-2"]));

    expect(gone.disconnect).not.toHaveBeenCalled();
    expect(open.disconnect).not.toHaveBeenCalled();
  });

  it("Should close at once a socket whose access moved during its handshake", async () => {
    const { rows, versions, sockets } = setUp();
    rows.versions.set("user-1", 1);
    // Told while the handshake ran: no socket to close yet
    await executeTask(versions.ended(["user-1"]));
    const socket = socketOf();

    expect(await sockets.opened(socket, { sub: "user-1", av: 0 })).toBe(false);
    expect(socket.disconnect).toHaveBeenCalledWith(true);

    // Not kept: nothing to close again
    await executeTask(versions.ended(["user-1"]));
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
  });

  it("Should close a socket whose access versions can't be read", async () => {
    const rows = new AccessVersionRows();
    rows.versionsOf = () => TE.left(new Error("database"));
    const sockets = new SocketSessions(new AccessVersions(rows));
    const socket = socketOf();

    expect(await sockets.opened(socket, { sub: "user-1" })).toBe(false);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it("Should not keep a socket that closed during its handshake", async () => {
    const { versions, sockets } = setUp();
    const socket = socketOf(false);

    expect(await sockets.opened(socket, { sub: "user-1", av: 0 })).toBe(false);
    await executeTask(versions.ended(["user-1"]));

    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it("Should take a socket without a connected flag as open", async () => {
    const { sockets } = setUp();
    const socket: SessionSocket = { disconnect: vi.fn() };

    expect(await sockets.opened(socket, { sub: "user-1", av: 0 })).toBe(true);
  });

  it("Should be one of the sessions' providers, closing on the container's AccessVersions", async () => {
    const ctx = sessionsContainer();
    ctx.versions.versions.set("user-1", 0);
    const socket = socketOf();
    await ctx.container
      .get(SocketSessions)
      .opened(socket, { sub: "user-1", av: 0 });
    ctx.versions.versions.set("user-1", 1);

    await executeTask(ctx.container.get(AccessVersions).ended(["user-1"]));

    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it("Should join a socket to its login's and its session's rooms as it keeps it", async () => {
    const { sockets } = setUp();
    const joined: string[][] = [];
    const socket = {
      ...socketOf(),
      join: vi.fn((rooms: string[]) => {
        joined.push(rooms);
        return Promise.resolve();
      }),
    };
    const old = { ...socketOf(), join: vi.fn() };

    expect(
      await Promise.all([
        sockets.opened(socket, { sub: "user-1", av: 0, sid: "session-1" }),
        sockets.opened(old, { sub: "user-1", av: 0 }),
      ]),
    ).toEqual([true, true]);

    expect(joined).toEqual([["user:user-1", "session:session-1"]]);
    expect(old.join).toHaveBeenCalledWith(["user:user-1"]);
  });

  it("Should not keep a socket that closed while it joined its rooms", async () => {
    const { versions, sockets } = setUp();
    const socket = socketOf();
    const joining = {
      ...socket,
      get connected() {
        return socket.connected;
      },
      join: vi.fn(() => {
        socket.connected = false;
      }),
    };

    expect(await sockets.opened(joining, { sub: "user-1", av: 0 })).toBe(false);
    await executeTask(versions.ended(["user-1"]));

    expect(socket.disconnect).not.toHaveBeenCalled();
  });
});

describe("The sockets' rooms", () => {
  it("Should name a login's room and a session's", () => {
    expect([userRoom("u1"), sessionRoom("s1")]).toEqual([
      "user:u1",
      "session:s1",
    ]);
    expect(sessionRoomsOf({ sub: "u1", sid: "s1" })).toEqual([
      "user:u1",
      "session:s1",
    ]);
    expect(sessionRoomsOf({ sub: "u1" })).toEqual(["user:u1"]);
  });

  // A socket server's broadcast, as Socket.IO's: to rooms, then but some
  interface Broadcast {
    rooms: string[];
    but: string[];
    except: (room: string) => Broadcast;
  }
  const broadcastOf = (rooms: string[], but: string[]): Broadcast => ({
    rooms,
    but,
    except: (room) => broadcastOf(rooms, [...but, room]),
  });
  const serverOf = () => ({
    server: { to: vi.fn((rooms: string[]) => broadcastOf(rooms, [])) },
  });

  it("Should send to the logins' rooms, but the spared session's", () => {
    const { server } = serverOf();

    expect(
      toUsers(server, ["u1", "u2"], { except: { sid: "s1" } }),
    ).toMatchObject({ rooms: ["user:u1", "user:u2"], but: ["session:s1"] });
    expect(toUsers(server, ["u1"])).toMatchObject({
      rooms: ["user:u1"],
      but: [],
    });
    // A token from before access tokens carried their session spares none
    expect(
      toUsers(server, ["u1"], { except: { sid: undefined } }),
    ).toMatchObject({ rooms: ["user:u1"], but: [] });
  });

  it("Should send nowhere for no logins, where a server's to([]) would send to all", () => {
    const { server } = serverOf();

    expect(toUsers(server, [])).toBeUndefined();
    expect(server.to).not.toHaveBeenCalled();
  });
});
