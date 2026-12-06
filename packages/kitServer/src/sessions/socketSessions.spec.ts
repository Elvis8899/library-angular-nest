import { describe, expect, it, vi } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { TE } from "../application/monads.js";
import { AccessVersionRows, sessionsContainer } from "../specHelpers.js";
import { AccessVersions } from "./accessVersions.js";
import { SocketSessions, type SessionSocket } from "./socketSessions.js";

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
});
