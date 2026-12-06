import { describe, expect, it, vi } from "vitest";
import { executeTask } from "../application/executeTask.js";
import { sessionsContainer } from "../specHelpers.js";
import { AccessVersions } from "./accessVersions.js";

describe("sessionProviders", () => {
  it("Should announce a change of access with the app's event", async () => {
    const ctx = sessionsContainer({
      announce: (userIds) => ({
        eventKey: "access.changed",
        payload: { userIds },
      }),
    });
    const heard = vi.fn();
    ctx.events.subscribe("access.changed", heard);
    ctx.versions.versions.set("user-1", 1);

    await executeTask(ctx.container.get(AccessVersions).changed(["user-1"]));

    expect(heard).toHaveBeenCalledWith({ userIds: ["user-1"] });
  });

  it("Should announce nothing without one", async () => {
    const ctx = sessionsContainer();
    const heard = vi.fn();
    ctx.events.subscribe("access.changed", heard);

    await executeTask(ctx.container.get(AccessVersions).changed(["user-1"]));

    expect(heard).not.toHaveBeenCalled();
  });
});
