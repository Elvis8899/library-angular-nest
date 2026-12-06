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
    expect(announce).toHaveBeenCalledWith(["user-1"]);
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
});
