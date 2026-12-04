import { BreakpointObserver, BreakpointState } from "@angular/cdk/layout";
import {
  createInjectionContextFactory,
  SpectatorInjectionContext,
} from "@elvis8899/kit-angular-testing";
import { Subject } from "rxjs";
import { injectIsSmallScreen, smallScreenQuery } from "./smallScreen";

describe("injectIsSmallScreen", () => {
  let spectator: SpectatorInjectionContext;
  const states = new Subject<BreakpointState>();
  const breakpointObserverMock = { observe: vi.fn(() => states) };
  const createInjectionContext = createInjectionContextFactory({
    providers: [
      { provide: BreakpointObserver, useValue: breakpointObserverMock },
    ],
  });

  beforeEach(() => (spectator = createInjectionContext()));

  it("Should follow the small screen query", () => {
    // Arrange
    const isSmall = spectator.runInInjectionContext(injectIsSmallScreen);
    // Assert
    expect(breakpointObserverMock.observe).toHaveBeenCalledWith(
      smallScreenQuery,
    );
    expect(isSmall()).toBe(false);
    // Act
    states.next({ matches: true, breakpoints: {} });
    // Assert
    expect(isSmall()).toBe(true);
  });
});
