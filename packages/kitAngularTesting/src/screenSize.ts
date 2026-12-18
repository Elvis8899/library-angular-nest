import { BreakpointObserver, BreakpointState } from "@angular/cdk/layout";
import { BehaviorSubject } from "rxjs";
import { beforeEach } from "vitest";

const sized = (small: boolean): BreakpointState => ({
  matches: small,
  breakpoints: {},
});

/**
 * The screen's size for a spec, in a describe: `providers: [screenSize.provider]`
 * stands in for the BreakpointObserver kit-angular's `injectIsSmallScreen`
 * asks, each test
 * starts on a desk, and `small()` turns it into a phone (`small(false)` back).
 */
export const screenSizeTesting = () => {
  const breakpoints = new BehaviorSubject(sized(false));
  beforeEach(() => breakpoints.next(sized(false)));
  return {
    provider: {
      provide: BreakpointObserver,
      useFactory: () => ({ observe: () => breakpoints }),
    },
    small: (small = true) => breakpoints.next(sized(small)),
  };
};
