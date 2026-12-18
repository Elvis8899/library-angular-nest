import { moduleSeamProblems } from "@elvis8899/kit-server/testing";

describe("[Unit] Module seams", () => {
  // A new crossing goes through the owner's Reads or Writes
  it("Should keep each module out of the others' ports and tables, with no import cycle", () => {
    expect(
      moduleSeamProblems({
        modules: "src/modules",
        schema: "prisma/schema",
        allowed: {
          ports: {
            "auth -> user": "logins and sessions write the account",
            "audit -> user": "it names who ran each entry",
            "rental -> user": "a rental checks who takes the book",
            "rental -> book": "a rental checks the copy it takes",
          },
          tables: {
            "rental -> bookItem":
              "renting takes the copy off the shelf in the rental's own transaction",
          },
          imports: {
            "user -> auth":
              "only the types of the fields auth adds to a binding",
          },
        },
      }),
    ).toEqual([]);
  });
});
