import { BreakpointObserver } from "@angular/cdk/layout";
import { injectIsSmallScreen } from "@elvis8899/kit-angular";
import { screenSizeTesting } from "./screenSize";
import { createInjectionContextFactory } from "./spectator";

describe("screenSizeTesting", () => {
  const screenSize = screenSizeTesting();
  const createContext = createInjectionContextFactory({
    providers: [screenSize.provider],
  });

  it("Should turn the screen into a phone and back", () => {
    const context = createContext();
    const isSmall = context.runInInjectionContext(injectIsSmallScreen);
    expect(context.inject(BreakpointObserver)).toBeDefined();
    expect(isSmall()).toBe(false);
    screenSize.small();
    expect(isSmall()).toBe(true);
    screenSize.small(false);
    expect(isSmall()).toBe(false);
    screenSize.small();
  });

  it("Should start each test on a desk", () => {
    const isSmall = createContext().runInInjectionContext(injectIsSmallScreen);
    expect(isSmall()).toBe(false);
  });
});
