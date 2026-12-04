import { describe, expectTypeOf, it } from "vitest";
import {
  type ChangedMeanwhileDomainError,
  changedMeanwhileError,
  DomainError,
  domainError,
  DomainErrorKindEnum,
  type DomainErrorOptions,
} from "./domain.errors.js";

// A code with details, as an app declares them
declare module "@elvis8899/kit-routes" {
  interface ErrorDetailsOf {
    "thing.typed": { thingId: string };
  }
}

class ThingTyped extends domainError(
  DomainErrorKindEnum.Invalid,
  "thing.typed",
  "Coisa inválida.",
) {}

class ThingMoved extends changedMeanwhileError(
  "thing.moved",
  "Outra pessoa moveu a coisa.",
) {}

// The classes' types keep the DomainError (and Error) base, so a lint
// that wants Error thrown (only-throw-error) and instanceof see one
describe("domainError's types", () => {
  it("Should build DomainErrors, which are Errors", () => {
    expectTypeOf(
      new ThingTyped({ details: { thingId: "t1" } }),
    ).toExtend<DomainError>();
    expectTypeOf(
      new ThingTyped({ details: { thingId: "t1" } }),
    ).toExtend<Error>();
    expectTypeOf(new ThingMoved()).toExtend<ChangedMeanwhileDomainError>();
    expectTypeOf(new ThingMoved()).toExtend<Error>();
    expectTypeOf(new ThingMoved().changedMeanwhile).toEqualTypeOf<true>();
  });

  it("Should narrow with instanceof", () => {
    const narrowed = (error: unknown) =>
      error instanceof ThingTyped ? error : undefined;

    expectTypeOf(narrowed).returns.toEqualTypeOf<ThingTyped | undefined>();
    expectTypeOf<ThingTyped>().toExtend<DomainError>();
  });

  it("Should keep the kind and code on the class", () => {
    expectTypeOf(ThingTyped.kind).toEqualTypeOf<DomainErrorKindEnum>();
    expectTypeOf(ThingTyped.code).toEqualTypeOf<"thing.typed">();
    expectTypeOf(ThingMoved.code).toEqualTypeOf<"thing.moved">();
  });

  it("Should take the code's details only", () => {
    expectTypeOf(ThingTyped).constructorParameters.toEqualTypeOf<
      [options?: DomainErrorOptions<"thing.typed">]
    >();
    expectTypeOf<DomainErrorOptions<"thing.typed">["details"]>().toEqualTypeOf<
      { thingId: string } | undefined
    >();
    // @ts-expect-error: another shape than the code's details
    new ThingTyped({ details: { other: 1 } });
    // @ts-expect-error: a code without details takes none
    new ThingMoved({ details: { thingId: "t1" } });
  });
});
