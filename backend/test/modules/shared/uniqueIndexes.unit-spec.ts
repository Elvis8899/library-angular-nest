import { uniqueIndexProblems } from "@elvis8899/kit-server/testing";

describe("[Unit] Unique indexes", () => {
  // A write that breaks one nothing maps answers a 500
  it("Should give every unique index its error", () => {
    expect(
      uniqueIndexProblems({
        migrations: "prisma/migrations",
        sources: "src/modules",
      }),
    ).toEqual([]);
  });
});
