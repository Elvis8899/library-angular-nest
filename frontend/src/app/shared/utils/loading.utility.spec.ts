import { NotificationService } from "@app/services/notification.service";
import { afterChange } from "@app/shared/utils/loading.utility";
import { Logger, LogLevel } from "@elvis8899/kit-angular";
import { of, throwError } from "rxjs";

Logger.level = LogLevel.Off;

describe("afterChange", () => {
  const log = new Logger("test");
  const notify = { success: vi.fn(), errorMessage: vi.fn() };
  const reload = vi.fn();
  const observer = afterChange(
    log,
    notify as unknown as NotificationService,
    reload,
  );

  beforeEach(() => vi.clearAllMocks());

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
