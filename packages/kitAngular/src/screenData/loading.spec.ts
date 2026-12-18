import { signal } from "@angular/core";
import { of, throwError } from "rxjs";
import { Logger } from "../utils/logger";
import { afterChange, loadedTogether } from "./loading";

describe("afterChange", () => {
  const log = new Logger("test");
  const notify = { success: vi.fn(), error: vi.fn(), errorMessage: vi.fn() };
  const reload = vi.fn();
  const observer = afterChange(log, notify, reload);

  it("Should show the message with its params, then reload", () => {
    // Act
    of(undefined).subscribe(observer("users.deactivated", { name: "Ana" }));
    // Assert
    expect(notify.success).toHaveBeenCalledWith("users.deactivated", {
      name: "Ana",
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("Should report a failure without reloading", () => {
    // Act
    throwError(() => ({ message: "Falhou" })).subscribe(
      observer("users.deactivated"),
    );
    // Assert
    expect(notify.errorMessage).toHaveBeenCalledWith("Falhou");
    expect(notify.success).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("loadedTogether", () => {
  it("Should load while one loads, fail once one failed, else give them all", () => {
    const order = signal<{ id: string } | null | undefined>(undefined);
    const lines = signal<string[] | null | undefined>(undefined);
    const both = loadedTogether({ order, lines });
    expect(both()).toBeUndefined();
    lines.set(null);
    // A failure shows once the others arrived
    expect(both()).toBeUndefined();
    order.set({ id: "o1" });
    expect(both()).toBeNull();
    lines.set([]);
    expect(both()).toEqual({ order: { id: "o1" }, lines: [] });
  });
});
