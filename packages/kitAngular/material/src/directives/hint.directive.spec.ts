import { MatTooltip } from "@angular/material/tooltip";
import {
  createDirectiveFactory,
  SpectatorDirective,
} from "@elvis8899/kit-angular-testing";
import { HintDirective } from "./hint.directive";

describe("HintDirective", () => {
  let spectator: SpectatorDirective<HintDirective>;
  const createDirective = createDirectiveFactory(HintDirective);

  // The tooltip shows after a timer, even with no delay
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    spectator.detectChanges();
  };
  const tooltip = () =>
    spectator.query<HTMLElement>(".mat-mdc-tooltip-surface", { root: true });
  const shown = () => spectator.query(MatTooltip)?._isTooltipVisible();

  beforeEach(() => {
    spectator = createDirective(
      `<span class="chip" appHint="Feita: a parada correu bem">Feita</span>
       <button name="elsewhere">Outro</button>`,
    );
  });

  it("Should make the element focusable, with the tooltip's text, off on a long press", () => {
    // Assert
    expect(spectator.element).toHaveAttribute("tabindex", "0");
    expect(spectator.element).toHaveClass("has-hint");
    expect(spectator.query(MatTooltip)?.message).toBe(
      "Feita: a parada correu bem",
    );
    expect(spectator.query(MatTooltip)?.touchGestures).toBe("off");
  });

  it("Should open on a click and close on the next", async () => {
    // Act
    spectator.click(spectator.element);
    await settle();
    // Assert
    expect(shown()).toBe(true);
    expect(tooltip()).toHaveText("Feita: a parada correu bem");
    // Act
    spectator.click(spectator.element);
    await settle();
    // Assert
    expect(shown()).toBe(false);
  });

  it("Should close on a tap elsewhere, and not on one on itself", async () => {
    // Arrange
    spectator.click(spectator.element);
    await settle();
    // Act
    spectator.dispatchFakeEvent(spectator.element, "pointerdown", true);
    await settle();
    // Assert
    expect(shown()).toBe(true);
    // Act
    spectator.dispatchFakeEvent(
      spectator.get("button[name='elsewhere']"),
      "pointerdown",
      true,
    );
    await settle();
    // Assert
    expect(shown()).toBe(false);
    // Act: the next click opens it again
    spectator.click(spectator.element);
    await settle();
    // Assert
    expect(shown()).toBe(true);
  });

  it("Should open on the click that follows a hover's opening and leaving", async () => {
    // Arrange: opened, then the mouse left
    spectator.click(spectator.element);
    await settle();
    spectator.dispatchFakeEvent(spectator.element, "mouseleave");
    await settle();
    // Act
    spectator.click(spectator.element);
    await settle();
    // Assert
    expect(shown()).toBe(true);
  });

  it("Should ignore a tap elsewhere while closed", () => {
    // Act
    spectator.dispatchFakeEvent(document.body, "pointerdown", true);
    // Assert
    expect(shown()).toBe(false);
  });
});
