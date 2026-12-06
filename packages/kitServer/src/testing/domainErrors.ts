import { FPF } from "../application/monads.js";
import {
  DomainError,
  type DomainErrorClass,
  DomainErrorKindEnum,
} from "../domain/domain.errors.js";
import { domainErrorStatuses } from "../http/errorAnswers.js";
import type { ModuleExports } from "./moduleExports.js";

// A class `domainError` made, its kind and code on the class
const isErrorClass = (value: unknown): value is DomainErrorClass =>
  typeof value === "function" &&
  value.prototype instanceof DomainError &&
  "kind" in value &&
  "code" in value;

// Whatever a factory takes (an id, a row, a list): any field or call of it
// is itself, so the factory builds its details from it
const anything: unknown = new Proxy(FPF.constVoid, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => "x" : anything),
  apply: () => anything,
});

// What's wrong with one error class, as its file declares it
const classProblems = (
  name: string,
  ErrorClass: DomainErrorClass,
  locales: readonly string[],
): string[] => {
  const error = new ErrorClass();
  return [
    ...(error.kind === ErrorClass.kind && error.code === ErrorClass.code
      ? []
      : [`${name} isn't the kind and code its class declares`]),
    // Answered with its kind's status
    ...(error.kind in domainErrorStatuses
      ? []
      : [`${name}'s kind, ${error.kind}, has no status`]),
    // The message stays readable for any client
    ...(error.message === error.code || error.message.trim() === ""
      ? [`${name}'s message is its code, or empty`]
      : []),
    ...locales.flatMap((locale) =>
      (error.messages?.[locale] ?? "").trim() === ""
        ? [`${name} has no text in ${locale}`]
        : [],
    ),
    // Only a conflict tells a client to reload before trying again
    ...(error.changedMeanwhile && error.kind !== DomainErrorKindEnum.Conflict
      ? [`${name} is changed-meanwhile but no conflict`]
      : []),
  ];
};

// What's wrong with a factory: it must build a domain error from any
// arguments
const factoryProblems = (name: string, factory: unknown): string[] => {
  if (typeof factory !== "function" || isErrorClass(factory)) return [];
  const build = FPF.unsafeCoerce<unknown, (...args: unknown[]) => unknown>(
    factory,
  );
  try {
    return build(
      ...Array.from({ length: build.length }, () => anything),
    ) instanceof DomainError
      ? []
      : [`${name} doesn't build a domain error`];
  } catch (error) {
    return [`${name} fails: ${String(error)}`];
  }
};

/**
 * Every domain error of the files (each module's `*.errors.ts`, read with
 * `moduleExports`) against its own declaration, so a new error needs no
 * case of its own: each file declares at least one class; each class is
 * the kind and code it declares, a kind with a status, has a readable message
 * and, where the app names its languages (`locales`), a text in each; a
 * changed-meanwhile error is a conflict; every other function the files
 * export is a factory building a domain error from anything; and no two
 * classes share a code. The problems, none when every error holds.
 */
export const domainErrorProblems = (
  files: readonly ModuleExports[],
  { locales = [] }: { locales?: readonly string[] } = {},
): string[] => {
  const classes = files.flatMap(({ path, exports }) =>
    Object.entries(exports).flatMap(([name, value]) =>
      isErrorClass(value) ? [{ path, name, ErrorClass: value }] : [],
    ),
  );
  const codes = classes.map(({ ErrorClass }) => ErrorClass.code);
  return [
    ...(files.length === 0 ? ["No errors file was given"] : []),
    ...files.flatMap(({ path }) =>
      classes.some((each) => each.path === path)
        ? []
        : [`${path} declares no domain error`],
    ),
    ...classes.flatMap(({ path, name, ErrorClass }) =>
      classProblems(`${path}: ${name}`, ErrorClass, locales),
    ),
    ...files.flatMap(({ path, exports }) =>
      Object.entries(exports).flatMap(([name, value]) =>
        factoryProblems(`${path}: ${name}`, value),
      ),
    ),
    ...[
      ...new Set(codes.filter((code, index) => codes.indexOf(code) !== index)),
    ].map(
      (code) =>
        `${code} is the code of ${classes
          .filter(({ ErrorClass }) => ErrorClass.code === code)
          .map(({ name }) => name)
          .join(" and ")}`,
    ),
  ];
};
