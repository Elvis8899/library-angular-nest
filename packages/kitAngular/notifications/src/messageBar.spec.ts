import { plainMessageBar } from "./messageBar";

describe("plainMessageBar", () => {
  let bar: ReturnType<typeof plainMessageBar>;
  const region = (role: string) => document.querySelector(`[role=${role}]`)!;

  beforeEach(() => {
    vi.useFakeTimers();
    bar = plainMessageBar(document);
  });
  afterEach(() => {
    bar.remove();
    vi.useRealTimers();
  });

  it("Should be read out, an error at once, though a dialog hides the page", () => {
    // Assert: both there before any message
    expect(region("status")).toHaveAttribute("aria-live", "polite");
    expect(region("alert")).toHaveAttribute("aria-live", "assertive");
    // Act
    bar.open("<b>Saved</b>", undefined, { politeness: "polite" });
    // Assert
    expect(region("status").textContent).toBe("<b>Saved</b>");
    expect(region("status").querySelector("button")).toBeNull();
  });

  it("Should show one at a time, the newest", () => {
    // Arrange
    const dismissed = vi.fn();
    bar
      .open("Saved", undefined, { politeness: "polite" })
      .afterDismissed()
      .subscribe(dismissed);
    // Act
    bar.open("Failed", "Close", {
      politeness: "assertive",
      panelClass: ["bad"],
    });
    // Assert
    expect(region("status").textContent).toBe("");
    expect(region("alert").querySelector(".bad")).not.toBeNull();
    expect(dismissed).toHaveBeenCalledOnce();
  });

  it("Should go after its time, and tell so once", () => {
    // Arrange
    const dismissed = vi.fn();
    const message = bar.open("Saved", undefined, {
      politeness: "polite",
      duration: 4000,
    });
    message.afterDismissed().subscribe(dismissed);
    // Act
    vi.advanceTimersByTime(3999);
    // Assert
    expect(region("status").textContent).toBe("Saved");
    // Act
    vi.advanceTimersByTime(1);
    message.dismiss();
    // Assert
    expect(region("status").textContent).toBe("");
    expect(dismissed).toHaveBeenCalledOnce();
  });

  it("Should tell its action was picked, with a button a keyboard reaches", () => {
    // Arrange
    const told: string[] = [];
    const message = bar.open("New", "Update", { politeness: "polite" });
    message.onAction().subscribe(() => told.push("picked"));
    message.afterDismissed().subscribe(() => told.push("dismissed"));
    // Act
    region("status").querySelector<HTMLElement>("button[type=button]")!.click();
    // Assert
    expect(told).toEqual(["picked", "dismissed"]);
  });

  it("Should be over the dialogs, where the browser has a top layer", () => {
    // Arrange
    const showPopover = vi.fn();
    Object.assign(HTMLElement.prototype, { showPopover });
    // Act
    bar.open("Failed", "Close", { politeness: "assertive" });
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    // Assert
    expect(showPopover).toHaveBeenCalledOnce();
  });
});
