import { sentParams } from "./queryParams";

describe("sentParams", () => {
  it("Should send each parameter given, as HttpClient takes it", () => {
    expect(sentParams({ status: "open", open: true, page: 2 })).toEqual({
      status: "open",
      open: true,
      page: 2,
    });
  });

  it("Should send a moment as its ISO text", () => {
    expect(sentParams({ from: new Date("2026-10-21T03:00:00.000Z") })).toEqual({
      from: "2026-10-21T03:00:00.000Z",
    });
  });

  it("Should leave out what's missing, null or blank", () => {
    expect(
      sentParams({ areaId: null, status: undefined, q: "", open: false }),
    ).toEqual({ open: false });
  });
});
