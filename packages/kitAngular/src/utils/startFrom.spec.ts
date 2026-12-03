import { startFrom } from "./startFrom";

describe("startFrom", () => {
  interface Area {
    name: string;
    cardId: string | null;
  }

  it("Should start from the record's values", () => {
    const start = startFrom<Area>({ name: "Oficina", cardId: "c1" });
    expect([start("name", ""), start("cardId", null)]).toEqual([
      "Oficina",
      "c1",
    ]);
  });

  it("Should start blank while adding, or where the record has none", () => {
    expect(startFrom<Area>(null)("name", "")).toBe("");
    expect(
      startFrom<Area>({ name: "Oficina", cardId: null })("cardId", ""),
    ).toBe("");
  });
});
