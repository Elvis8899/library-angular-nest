import { createInjectionContextFactory } from "@elvis8899/kit-angular-testing";
import { specTexts } from "../../src/testing/specTexts";
import { injectKitTexts, provideKitTexts } from "./texts";

describe("injectKitTexts", () => {
  const createContext = createInjectionContextFactory({
    providers: [provideKitTexts({ ...specTexts, save: "x.keep" })],
  });

  it("Should give the keys the app provided", () => {
    const texts = createContext().runInInjectionContext(injectKitTexts);
    expect(texts.save).toBe("x.keep");
    expect(texts.close).toBe("common.close");
  });
});
