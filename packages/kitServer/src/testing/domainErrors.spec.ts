import { describe, expect, it } from "vitest";
import { FPF } from "../application/monads.js";
import {
  changedMeanwhileError,
  DomainError,
  domainError,
  DomainErrorKindEnum,
} from "../domain/domain.errors.js";
import { domainErrorProblems } from "./domainErrors.js";

class ThingMissing extends domainError(
  DomainErrorKindEnum.NotFound,
  "errors.thingMissing",
  "A coisa não existe.",
) {}
class ThingChanged extends changedMeanwhileError(
  "errors.thingChanged",
  "Outra pessoa alterou a coisa.",
) {}
const thingMissing = (id: string, row: { owner: () => { name: string } }) =>
  new ThingMissing({ cause: `${id} of ${row.owner().name}` });

// In each language the app names
class Spoken extends domainError(
  DomainErrorKindEnum.Forbidden,
  "errors.spoken",
  FPF.unsafeCoerce({ "pt-BR": "Não pode.", "en-US": "Can't." }),
) {}
class HalfSpoken extends domainError(
  DomainErrorKindEnum.Forbidden,
  "errors.halfSpoken",
  FPF.unsafeCoerce({ "pt-BR": "Não pode.", "en-US": " " }),
) {}

describe("domainErrorProblems", () => {
  it("Should find nothing wrong with errors that hold to their declaration", () => {
    expect(
      domainErrorProblems([
        {
          path: "thing/domain/thing.errors.ts",
          exports: { ThingMissing, ThingChanged, thingMissing, note: "x" },
        },
      ]),
    ).toEqual([]);
  });

  it("Should want a text in each of the app's languages", () => {
    expect(
      domainErrorProblems(
        [{ path: "a.errors.ts", exports: { Spoken, HalfSpoken } }],
        { locales: ["pt-BR", "en-US"] },
      ),
    ).toEqual(["a.errors.ts: HalfSpoken has no text in en-US"]);
    expect(
      domainErrorProblems(
        [{ path: "a.errors.ts", exports: { ThingMissing } }],
        { locales: ["pt-BR"] },
      ),
    ).toEqual(["a.errors.ts: ThingMissing has no text in pt-BR"]);
  });

  it("Should refuse a message that is the code, or empty", () => {
    class Coded extends domainError(
      DomainErrorKindEnum.Conflict,
      "errors.coded",
      "errors.coded",
    ) {}
    class Blank extends domainError(
      DomainErrorKindEnum.Conflict,
      "errors.blank",
      " ",
    ) {}

    expect(
      domainErrorProblems([{ path: "a.errors.ts", exports: { Coded, Blank } }]),
    ).toEqual([
      "a.errors.ts: Coded's message is its code, or empty",
      "a.errors.ts: Blank's message is its code, or empty",
    ]);
  });

  it("Should refuse a class that isn't what it declares, a kind without a status, and a changed-meanwhile error that isn't a conflict", () => {
    class Other extends domainError(
      DomainErrorKindEnum.NotFound,
      "errors.other",
      "Outro.",
    ) {}
    Object.defineProperty(Other, "code", { value: "errors.renamed" });
    class Strange extends domainError(
      DomainErrorKindEnum.NotFound,
      "errors.strange",
      "Estranho.",
    ) {
      constructor() {
        super();
        Reflect.set(this, "kind", "strange");
      }
    }
    Object.defineProperty(Strange, "kind", { value: "strange" });
    class Stale extends domainError(
      DomainErrorKindEnum.NotFound,
      "errors.stale",
      "Velho.",
    ) {
      override readonly changedMeanwhile = true;
    }

    expect(
      domainErrorProblems([
        { path: "a.errors.ts", exports: { Other, Strange, Stale } },
      ]),
    ).toEqual([
      "a.errors.ts: Other isn't the kind and code its class declares",
      "a.errors.ts: Strange's kind, strange, has no status",
      "a.errors.ts: Stale is changed-meanwhile but no conflict",
    ]);
  });

  it("Should refuse a factory that builds no domain error, or fails", () => {
    expect(
      domainErrorProblems([
        {
          path: "a.errors.ts",
          exports: {
            ThingMissing,
            plain: () => new Error("x"),
            broken: () => {
              throw new Error("broken");
            },
            base: (kind: DomainErrorKindEnum) =>
              new DomainError(kind, "errors.thingMissing", "Base."),
          },
        },
      ]),
    ).toEqual([
      "a.errors.ts: plain doesn't build a domain error",
      "a.errors.ts: broken fails: Error: broken",
    ]);
  });

  it("Should refuse files without errors, none at all, and two classes of one code", () => {
    class Again extends domainError(
      DomainErrorKindEnum.NotFound,
      "errors.thingMissing",
      "De novo.",
    ) {}

    expect(domainErrorProblems([])).toEqual(["No errors file was given"]);
    expect(
      domainErrorProblems([
        { path: "a.errors.ts", exports: { ThingMissing } },
        { path: "b.errors.ts", exports: { Again } },
        { path: "c.errors.ts", exports: { thingMissing } },
      ]),
    ).toEqual([
      "c.errors.ts declares no domain error",
      "errors.thingMissing is the code of ThingMissing and Again",
    ]);
  });
});
