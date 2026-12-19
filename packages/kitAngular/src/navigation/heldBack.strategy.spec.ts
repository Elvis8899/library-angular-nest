import { LocationStrategy, PlatformLocation } from "@angular/common";
import { createEnvironmentInjector, EnvironmentInjector } from "@angular/core";
import { createInjectionContextFactory } from "@elvis8899/kit-angular-testing";
import { fakeHistory } from "../testing/fakeHistory";
import { HeldBackStrategy } from "./heldBack.strategy";

describe("HeldBackStrategy", () => {
  const holds = vi.fn(() => true);
  const heard = vi.fn();
  const browser = fakeHistory();
  const createContext = createInjectionContextFactory({
    providers: [
      { provide: LocationStrategy, useExisting: HeldBackStrategy },
      { provide: PlatformLocation, useValue: browser },
    ],
  });

  // The browser's entries, as the Navigation API has them
  class FakeNavigation extends EventTarget {
    entries = ["a", "b", "c"].map((key, index) => ({ key, index }));
    currentEntry = this.entries[2];
    traverseTo = vi.fn<(key: string) => object>(() => ({
      committed: Promise.reject(new Error("interrupted")),
      finished: Promise.reject(new Error("interrupted")),
    }));

    /** Back or Forward, to the entry at `index`. */
    go(index: number) {
      const from = this.currentEntry;
      this.currentEntry = this.entries[index];
      this.dispatchEvent(
        Object.assign(new Event("currententrychange"), { from }),
      );
      browser.emit();
    }
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  let strategy: HeldBackStrategy;
  const start = () => {
    const spectator = createContext();
    spectator.inject(LocationStrategy).onPopState(heard);
    strategy = spectator.inject(HeldBackStrategy);
    strategy.holds = holds;
    strategy.layers = [".news-panel", ".scrim"];
  };

  it("Should hold nothing until told what to", () => {
    // Arrange
    createContext().inject(LocationStrategy).onPopState(heard);
    // Act
    browser.emit();
    // Assert
    expect(heard).toHaveBeenCalledTimes(1);
  });

  describe("with the Navigation API", () => {
    let navigation: FakeNavigation;

    beforeEach(() => {
      navigation = new FakeNavigation();
      vi.stubGlobal("navigation", navigation);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("Should leave what isn't held to the app", () => {
      // Arrange
      holds.mockReturnValue(false);
      start();
      // Act
      navigation.go(1);
      // Assert
      expect(heard).toHaveBeenCalledTimes(1);
      expect(navigation.traverseTo).not.toHaveBeenCalled();
    });

    it("Should return to the entry it left, however many Back skipped", () => {
      // Arrange
      start();
      // Act
      navigation.go(0);
      // Assert
      expect(navigation.traverseTo).toHaveBeenCalledExactlyOnceWith("c");
      // Act: it arrives
      navigation.go(2);
      // Assert: asked once, and the app heard nothing
      expect(holds).toHaveBeenCalledTimes(1);
      expect(heard).not.toHaveBeenCalled();
      // Act
      navigation.go(1);
      // Assert
      expect(holds).toHaveBeenCalledTimes(2);
    });

    it("Should still return when a second Back interrupts it", () => {
      // Arrange
      start();
      navigation.go(1);
      // Act
      navigation.go(0);
      // Assert
      expect(navigation.traverseTo.mock.calls).toEqual([["c"], ["c"]]);
      expect(holds).toHaveBeenCalledTimes(1);
    });

    it("Should go on to where the held move was going, unasked", () => {
      // Arrange: held, and back on its entry
      start();
      navigation.go(0);
      navigation.go(2);
      // Act
      strategy.goOn();
      // Assert
      expect(navigation.traverseTo).toHaveBeenLastCalledWith("a");
      // Act
      navigation.go(0);
      // Assert
      expect(heard).toHaveBeenCalledTimes(1);
      expect(holds).toHaveBeenCalledTimes(1);
      // Act
      navigation.go(1);
      // Assert: only that one
      expect(holds).toHaveBeenCalledTimes(2);
    });

    it("Should give up on an entry that's gone", () => {
      // Arrange
      start();
      navigation.go(1);
      navigation.entries[2].index = -1;
      // Act
      navigation.go(0);
      navigation.go(1);
      // Assert: the next one is asked about again
      expect(holds).toHaveBeenCalledTimes(2);
    });

    it("Should go by one where the API doesn't follow the app's entries", () => {
      // Arrange: WebKit 26.0 gives one entry, left and reached
      start();
      const { currentEntry } = navigation;
      // Act
      navigation.go(currentEntry.index);
      vi.runAllTimers();
      // Assert
      expect(navigation.traverseTo).not.toHaveBeenCalled();
      expect(browser.forward).toHaveBeenCalledTimes(1);
      // Act: back on it, then held again, the API trusted no more
      browser.emit();
      navigation.go(1);
      vi.runAllTimers();
      // Assert
      expect(navigation.traverseTo).not.toHaveBeenCalled();
      expect(browser.forward).toHaveBeenCalledTimes(2);
      // Act: back on it, then agreed
      browser.emit();
      strategy.goOn();
      // Assert
      expect(browser.back).toHaveBeenCalledTimes(1);
    });

    it("Should stop listening with the app", () => {
      // Arrange
      const stop = vi.spyOn(navigation, "removeEventListener");
      const app = createEnvironmentInjector(
        [HeldBackStrategy],
        createContext().inject(EnvironmentInjector),
      );
      app.get(HeldBackStrategy);
      // Act
      app.destroy();
      // Assert
      expect(stop).toHaveBeenCalledTimes(1);
    });
  });

  it("Should go forward by one without the Navigation API", () => {
    // Arrange
    start();
    // Act
    browser.emit();
    browser.emit();
    // Assert: not at once, which WebKit drops
    expect(browser.forward).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(browser.forward).toHaveBeenCalledTimes(1);
    expect(holds).toHaveBeenCalledTimes(1);
    expect(heard).not.toHaveBeenCalled();
    // Act
    browser.emit();
    // Assert
    expect(holds).toHaveBeenCalledTimes(2);
  });

  it("Should go on by one Back without the Navigation API", () => {
    // Arrange
    start();
    browser.emit();
    browser.emit();
    // Act
    strategy.goOn();
    browser.emit();
    // Assert
    expect(browser.back).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  describe("with something open over the screen", () => {
    const keys = vi.fn<(event: KeyboardEvent) => void>();
    const shown: HTMLElement[] = [];
    const show = (tag: string, className = "", style = "") => {
      const element = document.createElement(tag);
      element.className = className;
      element.setAttribute("style", style);
      document.body.append(element);
      shown.push(element);
    };

    beforeEach(() => {
      holds.mockReturnValue(false);
      document.body.addEventListener("keydown", keys);
      start();
    });
    afterEach(() => {
      document.body.removeEventListener("keydown", keys);
      shown.splice(0).forEach((element) => {
        element.remove();
      });
    });

    it.each([
      "mat-mdc-menu-panel",
      "mat-mdc-select-panel",
      "mat-mdc-autocomplete-visible",
      "news-panel",
      "scrim",
    ])("Should send Escape to a .%s and stay", (layer) => {
      // Arrange
      show("mat-dialog-container");
      show("div", layer);
      // Act
      browser.emit();
      vi.runAllTimers();
      // Assert
      expect(keys.mock.lastCall?.[0].key).toBe("Escape");
      expect(browser.forward).toHaveBeenCalledTimes(1);
      expect(holds).not.toHaveBeenCalled();
      expect(heard).not.toHaveBeenCalled();
    });

    it("Should leave one under a dialog, or not shown, as it is", () => {
      // Arrange
      show("div", "mat-mdc-menu-panel");
      show("mat-dialog-container");
      show("div", "scrim", "display: none");
      // Act
      browser.emit();
      // Assert
      expect(keys).not.toHaveBeenCalled();
      expect(heard).toHaveBeenCalledTimes(1);
    });
  });
});
