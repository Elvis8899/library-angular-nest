import type { RouteSpec } from "@elvis8899/kit-routes";
import { z } from "zod";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Each once: a list's items repeat theirs
const once = (paths: readonly string[]): string[] => [...new Set(paths)];

// Of several readings, the one that leaves the fewest fields out
const fewest = (readings: readonly (readonly string[])[]): readonly string[] =>
  readings.reduce<readonly string[] | undefined>(
    (best, reading) => (best && best.length <= reading.length ? best : reading),
    undefined,
  ) ?? [];

/**
 * The fields of a value as it goes on the wire that its schema doesn't
 * have, each by its path (`lines[].cost`, a record's entry `*`), which Zod
 * drops as it parses. A union's value is held to the option that reads it
 * with the fewest left over, an intersection's field to either side, a
 * codec's or a transform's value to what it reads. Where the schema takes
 * anything (`z.unknown()`, a loose object), nothing is extra; a value the
 * schema refuses is the parse's to say.
 */
const extrasOf = (
  schema: z.core.$ZodType,
  value: unknown,
  path: string,
): readonly string[] => {
  // Zod's own union of its schemas, told apart by their definition
  const { def } = (schema as z.core.$ZodTypes)._zod;
  const within = (inner: z.core.$ZodType, at = path, held = value) =>
    extrasOf(inner, held, at);
  switch (def.type) {
    case "object": {
      if (!isRecord(value)) return [];
      return Object.entries(value).flatMap(([name, held]) => {
        const at = path ? `${path}.${name}` : name;
        const field = Object.hasOwn(def.shape, name)
          ? def.shape[name]
          : def.catchall;
        return field ? within(field, at, held) : [at];
      });
    }
    case "array":
      return Array.isArray(value)
        ? once(value.flatMap((item) => within(def.element, `${path}[]`, item)))
        : [];
    case "tuple":
      return Array.isArray(value)
        ? once(
            value.flatMap((item, index) => {
              const field = def.items[index] ?? def.rest;
              return field ? within(field, `${path}[]`, item) : [];
            }),
          )
        : [];
    case "record":
      return isRecord(value)
        ? once(
            Object.values(value).flatMap((held) =>
              within(def.valueType, path ? `${path}.*` : "*", held),
            ),
          )
        : [];
    case "union":
      return fewest(
        def.options
          .filter((option) => z.safeParse(option, value).success)
          .map((option) => within(option)),
      );
    case "intersection": {
      const right = within(def.right);
      return within(def.left).filter((field) => right.includes(field));
    }
    case "optional":
    case "nullable":
    case "nonoptional":
    case "default":
    case "prefault":
    case "catch":
    case "readonly":
      return within(def.innerType);
    case "pipe":
      // What it reads; a preprocess's, what its function gives
      return within(def.in._zod.def.type === "transform" ? def.out : def.in);
    case "lazy":
      return within(def.getter());
    default:
      return [];
  }
};

/** The fields of a route's answer its contract doesn't have. */
export const extraFields = (
  answers: NonNullable<RouteSpec["answers"]>,
  body: unknown,
): readonly string[] => {
  if ("oneOf" in answers) return extrasOf(z.union(answers.oneOf), body, "");
  return "parse" in answers
    ? extrasOf(answers, body, "")
    : extrasOf(z.array(answers[0]), body, "");
};
