import { contracts } from "@elvis8899/kit-routes";
import { z } from "zod";

// The pieces of a route's OpenAPI operation the document takes from the
// named contracts (kit-routes' registry)

/** A reference to a named contract. */
export const contractRef = (schema: z.ZodType): { $ref: string } => {
  const meta = contracts.get(schema);
  if (!meta) throw new Error("The schema isn't a named contract");
  return { $ref: `#/components/schemas/${meta.id}` };
};

/** A list of a named contract. */
export const contractList = (schema: z.ZodType) => ({
  type: "array" as const,
  items: contractRef(schema),
});

/** A query string's parameters, one per field of the schema. */
export const contractQuery = (schema: z.ZodObject) =>
  Object.entries(schema.shape).map(([name, field]) => {
    const { description, ...json } = z.toJSONSchema(field, {
      target: "openapi-3.0",
      io: "input",
      unrepresentable: "any",
    });
    return {
      name,
      required: !field.safeParse(undefined).success,
      ...(description && { description }),
      schema: json,
    };
  });
