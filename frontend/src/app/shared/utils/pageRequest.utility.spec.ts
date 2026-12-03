import { pageQuery } from "@app/shared/utils/pageRequest.utility";

describe("pageQuery", () => {
  it("Should send nothing without a request, page 0 or empty values", () => {
    expect(pageQuery()).toEqual({ page: undefined, limit: undefined });
    expect(pageQuery({ page: 0, limit: 0 })).toEqual({
      page: undefined,
      limit: undefined,
    });
  });

  it("Should send the page and limit, not the sort or the filters", () => {
    expect(
      pageQuery<{ createdAt: string }, object>({
        page: 2,
        limit: 10,
        sort: { property: "createdAt", order: "desc" },
        query: { name: "Dom" },
      }),
    ).toEqual({ page: 2, limit: 10 });
  });
});
