import { createInjectionContextFactory } from "@elvis8899/kit-angular-testing";
import { injectListLimit, provideListLimit } from "./listLimit";

describe("injectListLimit", () => {
  const createInjectionContext = createInjectionContextFactory({
    providers: [],
  });

  it("Should keep the list's own limit", () => {
    expect(
      createInjectionContext().runInInjectionContext(() =>
        injectListLimit(200),
      ),
    ).toBe(200);
  });
});

describe("provideListLimit", () => {
  const createInjectionContext = createInjectionContextFactory({
    providers: [provideListLimit(3)],
  });

  it("Should lower every list's limit", () => {
    expect(
      createInjectionContext().runInInjectionContext(() =>
        injectListLimit(200),
      ),
    ).toBe(3);
  });
});
