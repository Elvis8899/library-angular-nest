import {
  createPipeFactory,
  SpectatorPipe,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import {
  currencyFormat,
  MONEY_FORMAT,
  MoneyPipe,
  qtyFormat,
  QtyPipe,
  unitFormat,
  volumeFormat,
  VolumePipe,
} from "./numbers";

describe("Number formats", () => {
  it("Should write a currency as each language does", () => {
    const reais = currencyFormat("BRL");
    expect(reais("pt-BR")(1234.5)).toBe("R$\u00a01.234,50");
    expect(reais("en-US")(1234.5)).toBe("R$1,234.50");
  });

  it("Should write a unit after its number, to its decimals", () => {
    expect(unitFormat("Kz", 2)("pt-BR")(1234.5)).toBe("1.234,50\u00a0Kz");
    expect(unitFormat("Kz", 2, 4)("pt-BR")(12.3456)).toBe("12,3456\u00a0Kz");
    expect(volumeFormat("pt-BR")(0.9059)).toBe("0,906\u00a0m³");
  });

  it("Should write a quantity with up to 3 decimals", () => {
    expect(qtyFormat("pt-BR")(1234.5)).toBe("1.234,5");
    expect(qtyFormat("en-US")(0.12345)).toBe("0.123");
  });
});

describe("Number pipes", () => {
  let spectator: SpectatorPipe<MoneyPipe>;
  const createPipe = createPipeFactory({
    pipe: MoneyPipe,
    imports: [QtyPipe, VolumePipe],
    providers: [
      provideTranslateService(),
      { provide: MONEY_FORMAT, useValue: currencyFormat("BRL") },
    ],
  });

  it("Should write in the default locale before a language is set", () => {
    spectator = createPipe(`{{ 1234.5 | money }}`);
    expect(spectator.element).toHaveText("R$1,234.50");
  });

  it("Should write in the screen's language, and follow a change", () => {
    // Arrange
    spectator = createPipe(
      `{{ 1234.5 | money }} · {{ 1.5 | volume }} · {{ 1234.5 | qty }}`,
    );
    spectator.inject(TranslateService).use("pt-BR");
    spectator.detectChanges();
    // Assert
    expect(spectator.element).toHaveText("R$ 1.234,50 · 1,500 m³ · 1.234,5");
    // Act
    spectator.inject(TranslateService).use("en-US");
    spectator.detectChanges();
    // Assert
    expect(spectator.element).toHaveText("R$1,234.50 · 1.500 m³ · 1,234.5");
  });
});
