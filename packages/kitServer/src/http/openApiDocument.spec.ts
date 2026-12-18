import { contract, oneOf, route } from "@elvis8899/kit-routes";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { domainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import { bindRoutes } from "./bindRoutes.js";
import { documentedCodes } from "./documentedErrors.js";
import {
  errorBodySchema,
  openApiDocument,
  operationOf,
} from "./openApiDocument.js";

domainError(DomainErrorKindEnum.NotFound, "probe.docMissing", "Não existe.");
domainError(DomainErrorKindEnum.Conflict, "probe.docTaken", "Já existe.");
domainError(DomainErrorKindEnum.Conflict, "probe.docChanged", "Mudou.");

const DocAnswer = contract(z.object({ ok: z.boolean() }), { id: "DocAnswer" });
const DocOther = contract(z.object({ no: z.boolean() }), { id: "DocOther" });
const DocUpload = contract(z.object({ file: z.string() }), { id: "DocUpload" });
const DocQuery = contract(
  z.object({
    from: z.string().describe("Desde"),
    open: z.string().optional(),
  }),
  { id: "DocQuery" },
);

// Documented, never run
const probe = {
  summary: "Probe",
  // Documented, never run
  run: {
    options: [],
    choose: (): never => {
      throw new Error("Not run");
    },
  },
};

const routes = [
  ...bindRoutes(
    "Probe",
    {
      list: route.get("sections/:section/things/:id", {
        params: { section: ["pallet", "panel"] },
        query: DocQuery,
        answers: [DocAnswer],
      }),
      either: route.put("either/:day", {
        body: oneOf(DocAnswer, DocOther),
        answers: oneOf(DocAnswer, DocOther),
      }),
      create: route.post("things", {
        upload: DocUpload,
        answers: DocAnswer,
        status: 201,
        errors: [
          "probe.docMissing",
          ["probe.docTaken", "details.name"],
          "probe.docChanged",
        ],
      }),
      file: route.get("files/:id", {
        content: ["application/pdf", "image/png"],
      }),
      remove: route.delete("things/:id", { status: 204 }),
      plain: route.post("plain", {}),
      login: route.post("login", { body: DocAnswer, answers: DocAnswer }),
    },
    {
      list: {
        ...probe,
        description: "Todas.",
        params: { id: { description: "A coisa", example: "7" } },
      },
      either: probe,
      create: {
        ...probe,
        responses: {
          201: "Criada.",
          404: "Id inválido ou inexistente.",
          422: "Corpo inválido.",
        },
      },
      file: probe,
      remove: { ...probe, responses: { 204: "Removida." } },
      plain: probe,
      login: { ...probe, tag: "Login", public: true },
    },
  ),
];

const document = openApiDocument(routes, {
  info: { title: "API", version: "1.0" },
  prefix: "/v1/",
  extraPaths: { "/check": { get: { operationId: "check" } } },
  locales: ["pt-BR", "en-US"],
});
const operation = (path: string, method: string): unknown =>
  Object.entries(document.paths).find(([at]) => at === path)?.[1][method];

const json = (schema: object) => ({ "application/json": { schema } });

describe("openApiDocument", () => {
  it("Should describe the API, its token and the contracts' schemas", () => {
    expect(document).toMatchObject({
      openapi: "3.0.0",
      info: { title: "API", description: "", version: "1.0", contact: {} },
      tags: [],
      servers: [],
      components: {
        securitySchemes: { bearer: { type: "http", scheme: "bearer" } },
        schemas: { DocAnswer: { type: "object" } },
      },
    });
    expect(Object.keys(document.paths)).toEqual([
      "/check",
      "/v1/sections/{section}/things/{id}",
      "/v1/either/{day}",
      "/v1/things",
      "/v1/files/{id}",
      "/v1/things/{id}",
      "/v1/plain",
      "/v1/login",
    ]);
  });

  it("Should document the path's parameters, described ones first, then the query string's", () => {
    expect(operation("/v1/sections/{section}/things/{id}", "get")).toEqual({
      description: "Todas.",
      operationId: "list",
      parameters: [
        {
          name: "id",
          required: true,
          in: "path",
          description: "A coisa",
          schema: { example: "7", type: "string" },
        },
        {
          name: "section",
          required: true,
          in: "path",
          schema: { enum: ["pallet", "panel"], type: "string" },
        },
        {
          name: "from",
          required: true,
          in: "query",
          description: "Desde",
          schema: { type: "string" },
        },
        {
          name: "open",
          required: false,
          in: "query",
          schema: { type: "string" },
        },
      ],
      responses: {
        200: {
          description: "",
          content: json({
            type: "array",
            items: { $ref: "#/components/schemas/DocAnswer" },
          }),
        },
      },
      security: [{ bearer: [] }],
      summary: "Probe",
      tags: ["Probe"],
    });
  });

  it("Should document either body and answer of a oneOf", () => {
    const either = {
      oneOf: [
        { $ref: "#/components/schemas/DocAnswer" },
        { $ref: "#/components/schemas/DocOther" },
      ],
    };
    expect(operation("/v1/either/{day}", "put")).toMatchObject({
      requestBody: { required: true, content: json(either) },
      responses: { 200: { description: "", content: json(either) } },
    });
  });

  it("Should require a body unless its contract lets it be left out", () => {
    const required = (body: z.ZodType | ReturnType<typeof oneOf>) => {
      const [bound] = bindRoutes(
        "Probe",
        { save: route.post("save", { body }) },
        { save: probe },
      );
      return bound && operationOf(bound);
    };
    const DocMaybe = contract(DocOther.optional(), { id: "DocMaybe" });
    const ref = (id: string) => ({ $ref: `#/components/schemas/${id}` });

    expect(required(DocAnswer)).toMatchObject({
      requestBody: { required: true, content: json(ref("DocAnswer")) },
    });
    expect(required(DocAnswer.optional())).toMatchObject({
      requestBody: { required: false, content: json(ref("DocAnswer")) },
    });
    expect(required(DocAnswer.prefault({ ok: true }))).toMatchObject({
      requestBody: { required: false, content: json(ref("DocAnswer")) },
    });
    expect(required(DocMaybe)).toMatchObject({
      requestBody: { required: false, content: json(ref("DocMaybe")) },
    });
    expect(required(oneOf(DocAnswer, DocOther.optional()))).toMatchObject({
      requestBody: {
        required: false,
        content: json({ oneOf: [ref("DocAnswer"), ref("DocOther")] }),
      },
    });
  });

  it("Should document an upload, and the errors by their kind's status, the binding's text first", () => {
    const errorBody = (status: number, codes: string[]) => ({
      type: "object",
      properties: {
        statusCode: { type: "integer", enum: [status] },
        code: { type: "string", enum: codes },
        messages: { required: ["pt-BR", "en-US"] },
      },
    });

    expect(operation("/v1/things", "post")).toMatchObject({
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: { $ref: "#/components/schemas/DocUpload" },
          },
        },
      },
      responses: {
        // Its answer joins the text for the same status
        201: {
          description: "Criada.",
          content: json({ $ref: "#/components/schemas/DocAnswer" }),
        },
        404: {
          description: "Id inválido ou inexistente. probe.docMissing.",
          content: json(errorBody(404, ["probe.docMissing"])),
        },
        409: {
          description: "probe.docTaken (details.name), probe.docChanged.",
          content: json(errorBody(409, ["probe.docTaken", "probe.docChanged"])),
        },
        422: { description: "Corpo inválido." },
      },
    });
  });

  it("Should document a file's types", () => {
    const binary = { schema: { type: "string", format: "binary" } };
    expect(operation("/v1/files/{id}", "get")).toMatchObject({
      responses: {
        200: {
          description: "O arquivo.",
          content: { "application/pdf": binary, "image/png": binary },
        },
      },
    });
  });

  it("Should document a 204 by its text alone, and a route saying nothing as succeeding", () => {
    expect(operation("/v1/things/{id}", "delete")).toMatchObject({
      responses: { 204: { description: "Removida." } },
    });
    expect(operation("/v1/plain", "post")).toMatchObject({
      parameters: [],
      responses: { 200: { description: "" } },
    });
  });

  it("Should leave the token out of a public route, in its own tag", () => {
    const login = operation("/v1/login", "post");

    expect(login).toMatchObject({ tags: ["Login"] });
    expect(login).not.toHaveProperty("security");
  });

  it("Should leave the texts in each language out where the app names none", () => {
    const [create] = routes.filter(({ name }) => name === "create");
    if (!create) throw new Error("no create");

    expect(operationOf(create)).toMatchObject({
      responses: {
        409: {
          content: json(
            errorBodySchema(409, ["probe.docTaken", "probe.docChanged"]),
          ),
        },
      },
    });
    expect(errorBodySchema(409, ["probe.docTaken"])).toMatchObject({
      required: ["statusCode", "error", "message", "code"],
      properties: { message: { description: "O texto." } },
    });
    expect(
      errorBodySchema(409, ["probe.docTaken"]).properties,
    ).not.toHaveProperty("messages");
    expect(errorBodySchema(409, ["probe.docTaken"], ["pt-BR"])).toMatchObject({
      required: ["statusCode", "error", "message", "messages", "code"],
      properties: { message: { description: "O texto em pt-BR." } },
    });
  });

  it("Should list the codes a route documents", () => {
    const [create] = routes.filter(({ name }) => name === "create");
    if (!create) throw new Error("no create");

    expect([...documentedCodes(create.route)]).toEqual([
      "probe.docMissing",
      "probe.docTaken",
      "probe.docChanged",
    ]);
    expect(documentedCodes(route.get("quiet", {}))).toEqual(new Set());
  });

  it("Should refuse a route listing a code no domain error declares", () => {
    const undeclared = bindRoutes(
      "Probe",
      { lost: route.get("lost", { errors: ["probe.undeclared"] }) },
      { lost: probe },
    );

    expect(() =>
      openApiDocument(undeclared, {
        info: { title: "API", version: "1" },
        prefix: "/",
      }),
    ).toThrow(
      "GET lost lists probe.undeclared, which no domain error declares",
    );
  });
});
