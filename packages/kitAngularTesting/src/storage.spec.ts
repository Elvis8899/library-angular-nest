import { blockStorage } from "./storage";

describe("blockStorage", () => {
  it("Should refuse every read and write until the globals are unstubbed", () => {
    blockStorage();
    expect(() => localStorage.getItem("a")).toThrow("Storage is blocked");
    expect(() => localStorage.setItem("a", "b")).toThrow("Storage is blocked");
    vi.unstubAllGlobals();
    localStorage.setItem("a", "b");
    expect(localStorage.getItem("a")).toBe("b");
    localStorage.clear();
  });
});
