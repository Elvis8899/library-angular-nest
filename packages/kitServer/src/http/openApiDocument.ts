import {
  type AnyRoute,
  contractSchemas,
  type OneOf,
} from "@elvis8899/kit-routes";
import { z } from "zod";
import type { BoundRoute } from "./bindRoutes.js";
import { contractList, contractQuery, contractRef } from "./contractDocs.js";
import { errorsByStatus, type StatusErrors } from "./documentedErrors.js";
import { servedPath } from "./registerRoutes.js";

// The API's OpenAPI document, written from the contracts' routes and their
// bindings: what Swagger shows, never what Fastify validates or serializes
// with

type Answers = NonNullable<AnyRoute["spec"]["answers"]>;
type Body = NonNullable<AnyRoute["spec"]["body"]>;

// `[X]`: a list of X
const isList = (answers: Answers): answers is readonly [z.ZodType] =>
  Array.isArray(answers);

// `oneOf(X, Y)`: either, as a route's parameter decides
const isOneOf = (schema: Answers | Body): schema is OneOf => "oneOf" in schema;

// A contract's schema, or each of them for a oneOf
const schemaOf = (schema: z.ZodType | OneOf): object =>
  isOneOf(schema)
    ? { oneOf: schema.oneOf.map(contractRef) }
    : contractRef(schema);

// The parameters a path names: "machines/:id/status" names id
const paramsOf = (path: string): string[] =>
  path
    .split("/")
    .filter((part) => part.startsWith(":"))
    .map((part) => part.slice(1));

// OpenAPI's path: "machines/:id" is /v1/machines/{id}
const documentedPath = (prefix: string, path: string): string =>
  servedPath(prefix, path).replace(/:(\w+)/g, "{$1}");

const json = (schema: object) => ({ "application/json": { schema } });

/** The body of a domain error's answer (kit-routes' `ApiErrorBody`,
 * `domainErrorBody`), its code one of those the route answers with the
 * status, and its text in each of the app's languages where it names
 * them. */
export const errorBodySchema = (
  status: number,
  codes: readonly string[],
  locales: readonly string[] = [],
) => ({
  type: "object",
  required: [
    "statusCode",
    "error",
    "message",
    ...(locales.length > 0 ? ["messages"] : []),
    "code",
  ],
  properties: {
    statusCode: { type: "integer", enum: [status] },
    error: { type: "string" },
    message: {
      type: "string",
      description:
        locales[0] === undefined ? "O texto." : `O texto em ${locales[0]}.`,
    },
    ...(locales.length > 0 && {
      messages: {
        type: "object",
        description: "O texto em cada idioma das telas.",
        required: [...locales],
        properties: Object.fromEntries(
          locales.map((locale) => [locale, { type: "string" }]),
        ),
      },
    }),
    code: { type: "string", enum: [...new Set(codes)] },
    changedMeanwhile: {
      type: "boolean",
      enum: [true],
      description: "Outra gravação chegou antes: a tela recarrega.",
    },
    details: {
      type: "object",
      description: "O que alguns códigos mandam para a tela agir.",
    },
  },
});

// A path parameter: the values the route takes, and the binding's text
const pathParameter = ({ spec }: AnyRoute, doc: BoundRoute["binding"]) => {
  const texts = doc.params ?? {};
  return (name: string) => {
    const { description, example } = texts[name] ?? {};
    const values = spec.params?.[name];
    return {
      name,
      required: true,
      in: "path",
      ...(description !== undefined && { description }),
      schema: {
        ...(example !== undefined && { example }),
        ...(values && { enum: [...values] }),
        type: "string",
      },
    };
  };
};

// Its parameters: the path's, those the binding describes first, then the
// query string's
const parametersOf = ({ route, binding }: BoundRoute): object[] => {
  const inPath = paramsOf(route.path);
  const described = Object.keys(binding.params ?? {});
  return [
    ...[
      ...described,
      ...inPath.filter((name) => !described.includes(name)),
    ].map(pathParameter(route, binding)),
    ...(route.spec.query
      ? contractQuery(route.spec.query).map(({ name, required, ...rest }) => ({
          name,
          required,
          in: "query",
          ...rest,
        }))
      : []),
  ];
};

// A body its contract lets leave out isn't required (either of a oneOf's)
const isRequired = (body: Body): boolean =>
  !(isOneOf(body) ? body.oneOf : [body]).some(
    ({ _zod }) => _zod.optin !== undefined,
  );

const requestBodyOf = ({ spec }: AnyRoute) =>
  spec.body
    ? {
        requestBody: {
          required: isRequired(spec.body),
          content: json(schemaOf(spec.body)),
        },
      }
    : spec.upload
      ? {
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": { schema: contractRef(spec.upload) },
            },
          },
        }
      : {};

// What it answers when it succeeds, under the binding's text for the status
const successOf = (
  { spec }: AnyRoute,
  texts: Partial<Record<string, string>>,
): Record<string, object> => {
  const status = spec.status ?? 200;
  if (spec.content)
    return {
      200: {
        description: "O arquivo.",
        content: Object.fromEntries(
          spec.content.map((type) => [
            type,
            { schema: { type: "string", format: "binary" } },
          ]),
        ),
      },
    };
  // A 204 answers nothing
  if (spec.answers === undefined || status === 204) return {};
  return {
    [status]: {
      description: texts[status] ?? "",
      content: json(
        isList(spec.answers)
          ? contractList(spec.answers[0])
          : schemaOf(spec.answers),
      ),
    },
  };
};

// Its domain errors by status, each status's text first ("Id inválido.
// purchase.lineStatus (já comprado).")
const errorResponses = (
  byStatus: ReadonlyMap<number, StatusErrors>,
  texts: Partial<Record<string, string>>,
  locales: readonly string[],
): Record<string, object> =>
  Object.fromEntries(
    [...byStatus].map(([status, { codes, described }]) => [
      status,
      {
        description: [texts[status], `${described.join(", ")}.`]
          .filter((part) => part !== undefined)
          .join(" "),
        content: json(errorBodySchema(status, codes, locales)),
      },
    ]),
  );

const responsesOf = (
  { route, binding }: BoundRoute,
  locales: readonly string[],
) => {
  const texts: Partial<Record<string, string>> = binding.responses ?? {};
  const errors = errorsByStatus(route);
  const responses = {
    // The binding's texts, but where its errors document the status
    ...Object.fromEntries(
      Object.entries(texts)
        .filter(([status]) => !errors.has(Number(status)))
        .map(([status, description]) => [status, { description }]),
    ),
    ...errorResponses(errors, texts, locales),
    // Its answer joins the text for the same status
    ...successOf(route, texts),
  };
  // A route documenting nothing still succeeds
  return Object.keys(responses).length > 0
    ? responses
    : { [route.spec.status ?? 200]: { description: "" } };
};

/** One route's operation. */
export const operationOf = (
  bound: BoundRoute,
  locales: readonly string[] = [],
): object => {
  const { name, tag, route, binding } = bound;
  return {
    ...(binding.description !== undefined && {
      description: binding.description,
    }),
    operationId: name,
    parameters: parametersOf(bound),
    ...requestBodyOf(route),
    responses: responsesOf(bound, locales),
    ...(!binding.public && { security: [{ bearer: [] }] }),
    summary: binding.summary,
    tags: [tag],
  };
};

/** What the document says of the API. */
export interface ApiInfo {
  title: string;
  version: string;
}

/** An operation served beside the contracts' routes (the health check),
 * by its path and method. */
export type ExtraPaths = Record<string, Record<string, object>>;

/** What the document says beyond the routes. */
export interface DocumentOptions {
  info: ApiInfo;
  /** What every route's path starts with (`servedPath`). */
  prefix: string;
  /** Served beside the routes, listed first. */
  extraPaths?: ExtraPaths;
  /** The languages a domain error's text is written in (its `messages`),
   * as the app names them in kit-routes' `ErrorLocales`; none by default. */
  locales?: readonly string[];
}

/**
 * The OpenAPI document of the bound routes: each one's parameters (a path
 * parameter's values, the query string's fields), body or upload, answer
 * or file, the domain errors it answers by status, the binding's texts,
 * and the Bearer token on every route but a public one; the contracts'
 * schemas, which the routes reference by name, in its components. A route
 * listing an error code no domain error declares fails it, so the API
 * doesn't start (`serveApi` writes it at startup, once every module's
 * errors are loaded).
 */
export const openApiDocument = (
  routes: readonly BoundRoute[],
  {
    info: { title, version },
    prefix,
    extraPaths = {},
    locales = [],
  }: DocumentOptions,
) => {
  const paths: Record<string, Record<string, object>> = { ...extraPaths };
  for (const bound of routes) {
    const path = documentedPath(prefix, bound.route.path);
    paths[path] = {
      ...paths[path],
      [bound.route.method.toLowerCase()]: operationOf(bound, locales),
    };
  }
  return {
    openapi: "3.0.0",
    paths,
    info: { title, description: "", version, contact: {} },
    tags: [],
    servers: [],
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
      schemas: contractSchemas(),
    },
  };
};
