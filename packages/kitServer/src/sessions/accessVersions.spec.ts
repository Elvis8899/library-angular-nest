import { describe, expect, it, vi } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { TE } from "../application/monads.js";
import { AccessVersionRows } from "../specHelpers.js";
import { AccessVersions } from "./accessVersions.js";

describe("AccessVersions", () => {
  const setUp = () => {
    const rows = new AccessVersionRows();
    rows.versions.set("user-1", 0);
    const announce = vi.fn(() => TE.right(undefined));
    return { rows, announce, versions: new AccessVersions(rows, announce) };
  };
  const isCurrent = (versions: AccessVersions, version: number) =>
    executeTask(versions.isCurrent("user-1", version));

  it("Should read a login's version once, then hold it", async () => {
    const { rows, versions } = setUp();

    expect([
      await isCurrent(versions, 0),
      await isCurrent(versions, 0),
    ]).toEqual([true, true]);
    expect(rows.reads).toBe(1);
  });

  it("Should read again for a version it doesn't hold", async () => {
    const { rows, versions } = setUp();
    await isCurrent(versions, 0);
    // A write it wasn't told of
    rows.versions.set("user-1", 1);

    expect([
      await isCurrent(versions, 1),
      await isCurrent(versions, 0),
    ]).toEqual([true, false]);
    expect(rows.reads).toBe(3);
  });

  it("Should refuse every version of a login that doesn't exist", async () => {
    const { versions } = setUp();

    expect(await executeTask(versions.isCurrent("user-9", 0))).toBe(false);
  });

  it("Should hold the new versions once told, and announce them", async () => {
    const { rows, versions, announce } = setUp();
    await isCurrent(versions, 0);
    rows.versions.set("user-1", 1);

    await executeTask(versions.changed(["user-1"]));

    expect(await isCurrent(versions, 0)).toBe(false);
    expect(announce).toHaveBeenCalledWith(["user-1"], {
      userIds: ["user-1"],
      reason: "accessChanged",
    });
  });

  it("Should announce and tell which session an ended spares", async () => {
    const { rows, versions, announce } = setUp();
    const listener = vi.fn();
    versions.watch(listener);
    rows.versions.set("user-1", 1);

    await executeTask(
      versions.ended(["user-1"], { except: { sid: "session-1" } }),
    );

    const change = {
      userIds: ["user-1"],
      reason: "ended",
      except: { sid: "session-1" },
    };
    expect(announce).toHaveBeenCalledWith(["user-1"], change);
    expect(listener).toHaveBeenCalledWith(change);
    expect(await isCurrent(versions, 1)).toBe(true);
  });

  it("Should forget a login that's gone", async () => {
    const { rows, versions } = setUp();
    await isCurrent(versions, 0);
    rows.versions.delete("user-1");

    await executeTask(versions.hold(["user-1"]));

    expect(await isCurrent(versions, 0)).toBe(false);
  });

  it("Should do nothing when no login changed", async () => {
    const { rows, versions, announce } = setUp();

    await executeTask(versions.changed([]));

    expect([rows.reads, announce.mock.calls.length]).toEqual([0, 0]);
  });

  it("Should announce nothing by default", async () => {
    const rows = new AccessVersionRows();

    await expect(
      executeTask(new AccessVersions(rows).changed(["user-1"])),
    ).resolves.toBeUndefined();
  });

  it("Should tell its listeners which logins' access changed, after announcing", async () => {
    const { rows, versions, announce } = setUp();
    const heard: unknown[] = [];
    versions.watch((change) =>
      heard.push([change, announce.mock.calls.length]),
    );
    rows.versions.set("user-1", 1);

    await executeTask(versions.changed(["user-1"]));
    await executeTask(versions.ended(["user-1", "user-2"]));

    expect(heard).toEqual([
      [{ userIds: ["user-1"], reason: "accessChanged" }, 1],
      [{ userIds: ["user-1", "user-2"], reason: "ended" }, 2],
    ]);
    // Ended: held as any change
    expect(await isCurrent(versions, 1)).toBe(true);
  });

  it("Should tell its listeners even when the announcement fails", async () => {
    const rows = new AccessVersionRows();
    const failure = new Error("announce");
    const versions = new AccessVersions(rows, () => TE.left(failure));
    const listener = vi.fn();
    versions.watch(listener);

    await expect(executeTask(versions.ended(["user-1"]))).rejects.toBe(failure);
    expect(listener).toHaveBeenCalledWith({
      userIds: ["user-1"],
      reason: "ended",
    });
  });

  it("Should go on telling the others when a listener throws", async () => {
    const { versions } = setUp();
    const after = vi.fn();
    versions.watch(() => {
      throw new Error("listener");
    });
    versions.watch(after);

    await executeTask(versions.ended(["user-1"]));

    expect(after).toHaveBeenCalledTimes(1);
  });

  it("Should tell neither a listener that stopped, nor anyone of what's only held or of nobody", async () => {
    const { versions } = setUp();
    const listener = vi.fn();
    const stop = versions.watch(listener);

    await executeTask(versions.hold(["user-1"]));
    await executeTask(versions.ended([]));
    stop();
    await executeTask(versions.ended(["user-1"]));

    expect(listener).not.toHaveBeenCalled();
  });
});
