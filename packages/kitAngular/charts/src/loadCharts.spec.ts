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
  });

  it("Should try again after it fails to load", async () => {
    const error = new Error("offline");
    const { engine, load } = engineLoader(
      vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(chartEngine),
    );
    await expect(load()).rejects.toBe(error);
    expect(engine()).toBeNull();
    await load();
    expect(engine()).toBe(chartEngine);
  });
});
