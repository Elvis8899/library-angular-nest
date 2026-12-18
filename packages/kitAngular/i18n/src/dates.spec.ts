import { registerLocaleData } from "@angular/common";
import localePt from "@angular/common/locales/pt";
import { dayFormat, momentFormat } from "./dates";

registerLocaleData(localePt, "pt-BR");

describe("Date formats", () => {
  it("Should write a day as each language does", () => {
    expect(dayFormat("pt-BR")("2026-11-13")).toBe("13/11/2026");
    expect(dayFormat("en-US")("2026-11-13")).toBe("11/13/26");
    expect(dayFormat(undefined)("2026-11-13")).toBe("11/13/26");
  });

  it("Should write a moment as each language does", () => {
    const moment = new Date(2026, 10, 13, 14, 30);
    expect(momentFormat("pt-BR")(moment)).toBe("13/11/2026 14:30");
    expect(momentFormat(undefined)(moment.toISOString())).toBe(
      "11/13/26, 2:30\u202fPM",
    );
  });
});
