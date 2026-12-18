import { registerLocaleData } from "@angular/common";
import localePt from "@angular/common/locales/pt";
import { catchSavedFiles } from "@elvis8899/kit-angular-testing";
import { readXlsx, textsOf } from "./readXlsx";
import { dayCell, momentCell, saveSheets, sheetOf } from "./sheets";

registerLocaleData(localePt, "pt-BR");

describe("sheetOf", () => {
  it("Should write the headers, then a row per item", () => {
    expect(
      sheetOf(
        "Itens",
        [
          { header: "Nome", value: (row: { name: string }) => row.name },
          { header: "Valor", value: (row) => row.name.length, decimals: 2 },
        ],
        [{ name: "Mesa" }, { name: "Cadeira" }],
      ),
    ).toEqual({
      name: "Itens",
      rows: [
        ["Nome", "Valor"],
        ["Mesa", 4],
        ["Cadeira", 7],
      ],
      decimals: [undefined, 2],
    });
  });
});

describe("dayCell and momentCell", () => {
  it("Should write a day and a moment as the screen does, and a missing one empty", () => {
    const moment = new Date(2026, 10, 13, 14, 30);
    expect([
      dayCell("2026-11-13", "pt-BR"),
      momentCell(moment, "pt-BR"),
      dayCell(null, "pt-BR"),
      momentCell(null, "pt-BR"),
    ]).toEqual(["13/11/2026", "13/11/2026 14:30", null, null]);
  });
});

describe("saveSheets", () => {
  it("Should save an Excel file named for the list and its period", async () => {
    // Arrange
    const files = catchSavedFiles();
    // Act
    saveSheets(
      [{ name: "Saídas", rows: [["Peças"], [12]] }],
      "saidas",
      "2026-11-01",
      "2026-11-13",
    );
    // Assert
    const { name, blob } = files.saved();
    expect(name).toBe("saidas_2026-11-01_2026-11-13.xlsx");
    expect(blob.type).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const [sheet] = readXlsx(new Uint8Array(await blob.arrayBuffer()));
    expect(sheet.rows.map(textsOf)).toEqual([["Peças"], ["12"]]);
  });
});
