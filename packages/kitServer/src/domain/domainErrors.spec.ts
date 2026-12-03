import { describe, expect, it } from "vitest";
import {
  changedMeanwhileError,
  DomainError,
  domainError,
  DomainErrorKindEnum,
  kindOfCode,
} from "./domain.errors.js";

class ThingNotFound extends domainError(
  DomainErrorKindEnum.NotFound,
  "thing.notFound",
  "Coisa não encontrada.",
) {}

class ThingChanged extends changedMeanwhileError(
  "thing.changed",
  "Outra pessoa alterou a coisa.",
) {}

describe("domainError", () => {
  it("Should build a domain error of its kind and code, with its text", () => {
    const error = new ThingNotFound();

    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({
      kind: DomainErrorKindEnum.NotFound,
      code: "thing.notFound",
      message: "Coisa não encontrada.",
      name: "ThingNotFound",
      changedMeanwhile: false,
      details: undefined,
      messages: undefined,
    });
    expect(ThingNotFound.kind).toBe(DomainErrorKindEnum.NotFound);
    expect(ThingNotFound.code).toBe("thing.notFound");
  });

  it("Should keep its details and cause", () => {
    const cause = new Error("db");
    const error = new ThingNotFound({ cause, details: undefined });

    expect(error.cause).toBe(cause);
  });

  it("Should know each declared code's kind", () => {
    expect(kindOfCode("thing.notFound")).toBe(DomainErrorKindEnum.NotFound);
    expect(kindOfCode("thing.changed")).toBe(DomainErrorKindEnum.Conflict);
    expect(kindOfCode("thing.unknown")).toBeUndefined();
  });

  it("Should mark a conflict that changed meanwhile", () => {
    expect(new ThingChanged()).toMatchObject({
      kind: DomainErrorKindEnum.Conflict,
      code: "thing.changed",
      changedMeanwhile: true,
    });
  });

  it("Should keep its text in each language, its message the first's", () => {
    // What an app naming its languages (ErrorLocales) passes
    const texts = { "pt-BR": "Não achei.", "en-US": "Not found." };
    const error = new DomainError(
      DomainErrorKindEnum.NotFound,
      "thing.lost",
      texts as unknown as string,
    );
    const empty = new DomainError(
      DomainErrorKindEnum.NotFound,
      "thing.lost",
      {} as unknown as string,
    );

    expect(error.message).toBe("Não achei.");
    expect(error.messages).toEqual(texts);
    expect(empty.message).toBe("");
  });
});
