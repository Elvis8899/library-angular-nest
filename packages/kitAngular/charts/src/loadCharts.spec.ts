import * as chartEngine from "./chartEngine";
import { engineLoader } from "./loadCharts";

describe("engineLoader", () => {
  it("Should load the library once, whoever asks", async () => {
    const chunk = vi.fn(() => Promise.resolve(chartEngine));
    const { engine, load } = engineLoader(chunk);
    expect(engine()).toBeNull();
    await Promise.all([load(), load()]);
    expect(chunk).toHaveBeenCalledOnce();
    expect(engine()).toBe(chartEngine);
    expect(engine()?.init).toBeTypeOf("function");
  });

  it("Should fail for good, as a browser's import() does", async () => {
    const error = new Error("offline");
    const chunk = vi.fn().mockRejectedValue(error);
    const { engine, load } = engineLoader(chunk);
    await expect(load()).rejects.toBe(error);
    await expect(load()).rejects.toBe(error);
    expect(chunk).toHaveBeenCalledOnce();
    expect(engine()).toBeNull();
  });
});
