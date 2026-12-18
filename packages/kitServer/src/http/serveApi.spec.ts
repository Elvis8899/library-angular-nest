import { contract, route, type RouteError } from "@elvis8899/kit-routes";
import type { FastifyRequest } from "fastify";
import { Writable } from "node:stream";
import { pinoHttp } from "pino-http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { defineModule } from "../application/appModule.js";
import { injectable, type Provider } from "../application/container.js";
import { RTE } from "../application/monads.js";
import { logReceived, RunHooks } from "../application/runHooks.js";
import { Command, given, Query } from "../application/useCase.js";
import { useCaseProviders } from "../application/useCase.providers.js";
import { clockProviders } from "../clock/clock.providers.js";
import { domainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import { onDomainEvent } from "../events/onDomainEvent.js";
import { Logger } from "../logger/logger.js";
import { AnyEvent } from "../specHelpers.js";
import { boundRoute } from "../testing/routeChecks.js";
import { uuidProviders } from "../uuid/uuid.providers.js";
import {
  bind,
  bindBy,
  bindRoutes,
  type FileContent,
  type RouteCheck,
  useCasesOf,
} from "./bindRoutes.js";
import { forbidden, unauthorized } from "./httpError.js";
import { inlineDisposition } from "./registerRoutes.js";
import { type Api, type ApiOptions, serveApi } from "./serveApi.js";
import { readUpload } from "./upload.js";

// The lines the API logs, as JSON
const lines: Record<string, unknown>[] = [];
const requestLog = pinoHttp(
  {},
  new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      done();
    },
  }),
);
const logger = new Logger(() => requestLog.logger);

const ServedProbe = contract(z.object({ ok: z.boolean() }), {
  id: "ServedProbe",
});
const ServedThing = contract(
  z.object({ id: z.string(), name: z.string(), by: z.string() }),
  {
    id: "ServedThing",
  },
);
const ServedName = contract(z.object({ name: z.string() }), {
  id: "ServedName",
});
const ServedUpload = contract(
  z.object({ note: z.string(), file: z.string() }),
  {
    id: "ServedUpload",
  },
);

class ProbeMissing extends domainError(
  DomainErrorKindEnum.NotFound,
  "probe.missing",
  "Não há.",
) {}

class ProbeQuery extends Query()<{ ok: boolean }> {
  protected pipeline() {
    return RTE.right({ ok: true });
  }
}

class OtherProbeQuery extends Query()<{ ok: boolean }> {
  protected pipeline() {
    return RTE.right({ ok: false });
  }
}

const NameInput = z.object({
  id: z.string(),
  name: z.string(),
  by: given<string>(),
});

class NameThing extends Command(NameInput)<{
  id: string;
  name: string;
  by: string;
}> {
  protected pipeline(input: z.output<typeof NameInput>) {
    return RTE.right(input);
  }
}

class RemoveThing extends Command(z.object({ id: z.string() }))<string> {
  protected pipeline({ id }: { id: string }) {
    return RTE.right(`removed ${id}`);
  }
}

class MissingQuery extends Query()<{ ok: boolean }> {
  protected pipeline() {
    return RTE.left(new ProbeMissing());
  }
}

class BrokenQuery extends Query()<{ ok: boolean }> {
  protected pipeline() {
    return RTE.left(new Error("database down"));
  }
}

class FileQuery extends Query(z.object({ id: z.string() }))<FileContent> {
  protected pipeline({ id }: { id: string }) {
    const file: FileContent =
      id === "image"
        ? { mimeType: "image/png", body: Buffer.from("PNG") }
        : {
            name: `nota ${id}ção".pdf`,
            mimeType: "application/pdf",
            body: Buffer.from("%PDF"),
          };
    return RTE.right(file);
  }
}

const UploadInput = z.object({
  note: z.string(),
  name: z.string(),
  size: z.number(),
});

class StoreUpload extends Command(UploadInput)<{ name: string }> {
  protected pipeline({ name }: z.output<typeof UploadInput>) {
    return RTE.right({ name });
  }
}

// Every route's check: a token in a header
const tokenCheck: RouteCheck = {
  check: (request) => {
    if (request.headers.authorization !== "Bearer ok") throw unauthorized();
  },
};

// A binding's check that needs a service
class Gate {
  open = true;
}
class GateCheck implements RouteCheck {
  constructor(private readonly gate: Gate) {}
  check() {
    if (!this.gate.open) throw forbidden();
  }
}
injectable(GateCheck, [Gate]);

class Heard {
  readonly events: unknown[] = [];
}

const routes = {
  probe: route.get("probe", { answers: ServedProbe }),
  either: route.get("either/:side", {
    answers: ServedProbe,
    params: { side: ["one", "other"] },
  }),
  name: route.put("things/:id", { body: ServedName, answers: ServedThing }),
  remove: route.delete("things/:id", { status: 204 }),
  missing: route.get("missing", {
    answers: ServedProbe,
    errors: ["probe.missing"],
  }),
  broken: route.get("broken", { answers: ServedProbe }),
  file: route.get("files/:id", { content: ["application/pdf"] }),
  upload: route.post("uploads", {
    upload: ServedUpload,
    answers: ServedName,
    status: 201,
  }),
  open: route.get("open", { answers: ServedProbe }),
  gated: route.get("gated", { answers: ServedProbe }),
  limited: route.get("limited", { answers: ServedProbe }),
};

const userOf = (request: FastifyRequest) =>
  String(request.headers["x-user"] ?? "nobody");

const probeModule = (errors: readonly RouteError[] = []) =>
  defineModule({
    name: "probe",
    providers: [
      ProbeQuery,
      OtherProbeQuery,
      NameThing,
      RemoveThing,
      MissingQuery,
      BrokenQuery,
      FileQuery,
      StoreUpload,
      Gate,
      GateCheck,
      Heard,
    ],
    routes: [
      ...bindRoutes("Probe", routes, {
        probe: { summary: "Sonda", run: bind(ProbeQuery) },
        either: {
          summary: "Um ou outro",
          run: bindBy(
            { one: bind(ProbeQuery), other: bind(OtherProbeQuery) },
            ({ params: { side } }) => (side === "one" ? "one" : "other"),
          ),
        },
        name: {
          summary: "Nomear",
          run: bind(
            NameThing,
            ({ params: { id }, body: { name } }, request) => ({
              id,
              name,
              by: userOf(request),
            }),
          ),
        },
        remove: {
          summary: "Remover",
          run: bind(RemoveThing, ({ params: { id } }) => ({ id })),
        },
        missing: { summary: "Falta", run: bind(MissingQuery) },
        broken: { summary: "Quebra", run: bind(BrokenQuery) },
        file: {
          summary: "Arquivo",
          headers: { "cache-control": "private, max-age=60" },
          run: bind(FileQuery, ({ params: { id } }) => ({ id })),
        },
        upload: {
          summary: "Enviar",
          run: bind(StoreUpload, async (_call, request) => {
            const { fields, name, body } = await readUpload(request, 1024);
            return { note: fields.note ?? "", name, size: body.length };
          }),
        },
        open: { summary: "Aberta", public: true, run: bind(ProbeQuery) },
        gated: {
          summary: "Portão",
          checks: [GateCheck, { check: () => undefined }],
          run: bind(ProbeQuery),
        },
        limited: {
          summary: "Limitada",
          rateLimit: { max: 1, timeWindow: 60_000 },
          run: bind(ProbeQuery),
        },
      }),
      ...bindRoutes(
        "Erros",
        { listed: route.get("listed", { errors }) },
        { listed: { summary: "Lista", run: bind(ProbeQuery) } },
      ),
    ],
    subscriptions: [
      onDomainEvent("probe.heard", Heard, (heard, payload) => {
        heard.events.push(payload);
      }),
    ],
  });

const runProviders: readonly Provider[] = [
  { provide: Logger, useValue: logger },
  {
    provide: DomainEventPublisher,
    useFactory: (own: Logger) => new DomainEventPublisher(own, AnyEvent),
    inject: [Logger],
  },
  { provide: RunHooks, useValue: { hooks: [logReceived] } },
  ...clockProviders("America/Sao_Paulo"),
  ...uuidProviders,
  ...useCaseProviders,
];

const onChecked = vi.fn();
const closeAttached = vi.fn(() => Promise.resolve());

const options = (more: Partial<ApiOptions> = {}): ApiOptions => ({
  modules: [
    defineModule({ name: "runs", providers: runProviders }),
    probeModule(),
  ],
  prefix: "/api/",
  checks: () => [tokenCheck],
  onChecked,
  requestLog,
  info: { title: "Probe", version: "1" },
  ...more,
});

const auth = { authorization: "Bearer ok" };

describe("serveApi", () => {
  let api: Api | undefined;

  afterEach(async () => {
    await api?.close();
    api = undefined;
    vi.clearAllMocks();
    lines.length = 0;
  });

  it("Should log each request without its credentials, the app's own names too", async () => {
    api = await serveApi(
      options({ secretNames: ["id"], secretPages: ["/invites/:code"] }),
    );

    await api.fastify.inject({
      url: "/api/files/s3cret?access_token=s3cret",
      headers: { ...auth, referer: "https://app.example/invites/s3cret" },
    });

    expect(lines.at(-1)).toMatchObject({
      msg: "request completed",
      req: {
        url: "/api/files/[Redacted]?access_token=[Redacted]",
        headers: {
          authorization: "[Redacted]",
          referer: "https://app.example/invites/[Redacted]",
        },
      },
    });
  });

  it("Should serve the routes at the prefix behind every route's checks, and their document", async () => {
    api = await serveApi(options());

    const answer = await api.fastify.inject({
      url: "/api/probe",
      headers: auth,
    });
    const refused = await api.fastify.inject({ url: "/api/probe" });
    const document = await api.fastify.inject({ url: "/swagger/json" });

    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toEqual({ ok: true });
    expect(refused.statusCode).toBe(401);
    expect(refused.json()).toEqual({
      message: "Unauthorized",
      statusCode: 401,
    });
    expect(Object.keys(document.json<{ paths: object }>().paths)).toContain(
      "/api/probe",
    );
    expect(onChecked).toHaveBeenCalledTimes(1);
  });

  it("Should serve Swagger where the app says", async () => {
    api = await serveApi(options({ swaggerPath: "/docs" }));

    expect((await api.fastify.inject({ url: "/docs/json" })).statusCode).toBe(
      200,
    );
    expect(
      (await api.fastify.inject({ url: "/swagger/json" })).statusCode,
    ).toBe(404);
  });

  it("Should give a use case the input its call and request give it, and answer with the route's status", async () => {
    api = await serveApi(options());

    const named = await api.fastify.inject({
      method: "PUT",
      url: "/api/things/t1",
      headers: { ...auth, "x-user": "u1" },
      payload: { name: "Mesa" },
    });
    const removed = await api.fastify.inject({
      method: "DELETE",
      url: "/api/things/t1",
      headers: auth,
    });

    expect(named.json()).toEqual({ id: "t1", name: "Mesa", by: "u1" });
    // What a use case answers beside the route's answer isn't sent
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe("");
  });

  it("Should run the use case its call chooses", async () => {
    api = await serveApi(options());

    const one = await api.fastify.inject({
      url: "/api/either/one",
      headers: auth,
    });
    const other = await api.fastify.inject({
      url: "/api/either/other",
      headers: auth,
    });

    expect([one.json(), other.json()]).toEqual([{ ok: true }, { ok: false }]);
  });

  it("Should answer a domain error with its body, and an unexpected one with a 500 it logs", async () => {
    api = await serveApi(options());

    const missing = await api.fastify.inject({
      url: "/api/missing",
      headers: auth,
    });
    const broken = await api.fastify.inject({
      url: "/api/broken",
      headers: auth,
    });

    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({
      statusCode: 404,
      error: "Not Found",
      message: "Não há.",
      code: "probe.missing",
    });
    expect(broken.statusCode).toBe(500);
    expect(broken.json()).toEqual({
      statusCode: 500,
      message: "Internal server error",
    });
    expect(lines).toContainEqual(
      expect.objectContaining({
        context: "ExceptionsHandler",
        err: expect.objectContaining({ message: "database down" }),
      }),
    );
  });

  it("Should answer a path no route serves as NestJS did", async () => {
    api = await serveApi(options());

    const lost = await api.fastify.inject({ url: "/api/nowhere" });

    expect(lost.statusCode).toBe(404);
    expect(lost.json()).toEqual({
      message: "Cannot GET /api/nowhere",
      error: "Not Found",
      statusCode: 404,
    });
  });

  it("Should send a file's bytes to open in the browser, under its name if it has one, with the binding's headers", async () => {
    api = await serveApi(options());

    const file = await api.fastify.inject({
      url: "/api/files/7",
      headers: auth,
    });

    expect(file.headers["content-type"]).toBe("application/pdf");
    expect(file.headers["content-length"]).toBe("4");
    expect(file.headers["content-disposition"]).toBe(
      `inline; filename="nota 7__o_.pdf"; filename*=UTF-8''nota%207%C3%A7%C3%A3o%22.pdf`,
    );
    expect(file.body).toBe("%PDF");
    const image = await api.fastify.inject({
      url: "/api/files/image",
      headers: auth,
    });
    expect(image.headers["content-type"]).toBe("image/png");
    expect(image.headers).not.toHaveProperty("content-disposition");
    expect(image.headers["cache-control"]).toBe("private, max-age=60");
    expect(inlineDisposition("a.pdf")).toBe(
      `inline; filename="a.pdf"; filename*=UTF-8''a.pdf`,
    );
  });

  it("Should read an upload where its binding asks", async () => {
    api = await serveApi(options());
    const boundary = "probe";
    const payload = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="note"',
      "",
      "Proforma",
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="proforma.pdf"',
      "Content-Type: application/pdf",
      "",
      "%PDF",
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const stored = await api.fastify.inject({
      method: "POST",
      url: "/api/uploads",
      headers: {
        ...auth,
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });

    expect(stored.statusCode).toBe(201);
    expect(stored.json()).toEqual({ name: "proforma.pdf" });
  });

  it("Should serve a public route without the checks, and a binding's checks after every route's", async () => {
    api = await serveApi(options());

    const open = await api.fastify.inject({ url: "/api/open" });
    const gated = await api.fastify.inject({
      url: "/api/gated",
      headers: auth,
    });
    api.container.get(Gate).open = false;
    const closed = await api.fastify.inject({
      url: "/api/gated",
      headers: auth,
    });
    const again = await api.fastify.inject({
      url: "/api/gated",
      headers: auth,
    });

    expect(open.statusCode).toBe(200);
    expect(gated.statusCode).toBe(200);
    expect(closed.statusCode).toBe(403);
    expect(again.statusCode).toBe(403);
  });

  it("Should limit how often a client calls a route with its own limit", async () => {
    api = await serveApi(options());

    const first = await api.fastify.inject({
      url: "/api/limited",
      headers: auth,
    });
    const second = await api.fastify.inject({
      url: "/api/limited",
      headers: auth,
    });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(429);
    expect(second.json()).toEqual({
      statusCode: 429,
      message: "Rate limit exceeded, retry in 1 minute",
    });
  });

  it("Should log each request, and give the lines logged while it's handled its req", async () => {
    api = await serveApi(options());

    await api.fastify.inject({ url: "/api/probe", headers: auth });

    const received = lines.find(({ msg }) => msg === "Probe received");
    const completed = lines.find(({ msg }) => msg === "request completed");
    expect(received).toMatchObject({ context: "Probe", req: { id: "req-1" } });
    expect(completed).toMatchObject({
      req: { method: "GET", url: "/api/probe" },
      res: {
        statusCode: 200,
        headers: expect.objectContaining({
          "content-type": expect.any(String),
        }),
      },
    });
  });

  it("Should run the app's setup and subscriptions, override providers, and close what's attached first", async () => {
    const closed: string[] = [];
    closeAttached.mockImplementation(() => {
      closed.push("attached");
      return Promise.resolve();
    });
    const overridden = new Gate();
    overridden.open = false;
    api = await serveApi(
      options({
        override: (container) => container.override(Gate, overridden),
        setup: (fastify, container) => {
          fastify.get("/check/status", () => ({
            gate: container.get(Gate).open,
          }));
        },
        attach: (server) => {
          expect(server.listening).toBe(false);
          return { close: closeAttached };
        },
        extraPaths: { "/check/status": { get: { operationId: "status" } } },
      }),
    );

    const status = await api.fastify.inject({ url: "/check/status" });
    await api.container
      .get(DomainEventPublisher)
      .publishEvent({ eventKey: "probe.heard", payload: 1 })();
    const document = await api.fastify.inject({ url: "/swagger/json" });

    expect(status.json()).toEqual({ gate: false });
    expect(api.container.get(Heard).events).toEqual([1]);
    expect(Object.keys(document.json<{ paths: object }>().paths)[0]).toBe(
      "/check/status",
    );
    await api.close();
    api = undefined;
    expect(closed).toEqual(["attached"]);
  });

  it("Should listen on the port and host given", async () => {
    api = await serveApi(options());

    await api.listen(0, "127.0.0.1");

    expect(api.server.listening).toBe(true);
  });

  it("Should not start when a route lists a code no domain error declares", async () => {
    await expect(
      serveApi(
        options({
          modules: [
            defineModule({ name: "runs", providers: runProviders }),
            probeModule(["probe.undeclared"]),
          ],
        }),
      ),
    ).rejects.toThrow(
      "GET listed lists probe.undeclared, which no domain error declares",
    );
  });

  describe("with strictModules", () => {
    // A module whose provider takes the probe module's Gate
    class Opener {
      constructor(readonly gate: Gate) {}
    }
    injectable(Opener, [Gate]);
    const opener = (uses: readonly (typeof Gate)[] = []) =>
      defineModule({ name: "opener", providers: [Opener], uses });
    const runs = defineModule({ name: "runs", providers: runProviders });

    it("Should start when every module keeps to its uses", async () => {
      api = await serveApi(
        options({
          modules: [runs, probeModule(), opener([Gate])],
          strictModules: { shared: "runs" },
        }),
      );

      expect(api.container.get(Opener).gate).toBeInstanceOf(Gate);
    });

    it("Should not start when a module's provider takes what its module doesn't use", async () => {
      await expect(
        serveApi(
          options({
            modules: [
              defineModule({ name: "shared", providers: runProviders }),
              probeModule(),
              opener(),
            ],
            strictModules: true,
          }),
        ),
      ).rejects.toThrow(
        "Opener (opener) takes Gate, probe's: list it among opener's uses (its defineModule's)",
      );
    });

    it("Should not start when a module's route check is another module's it doesn't use", async () => {
      const gated = defineModule({
        name: "gated",
        providers: [],
        routes: [boundRoute({ checks: [GateCheck] }, route.get("gated", {}))],
      });

      await expect(
        serveApi(
          options({
            modules: [runs, probeModule(), gated],
            strictModules: { shared: "runs" },
          }),
        ),
      ).rejects.toThrow(
        "gated's routes (gated) takes GateCheck, probe's: list it among gated's uses (its defineModule's)",
      );
    });
  });
});

describe("bind and bindBy", () => {
  it("Should list the use cases a binding may run", () => {
    const one = bind(ProbeQuery);
    const either = bindBy({ one, other: bind(OtherProbeQuery) }, () => "one");

    expect(useCasesOf(one).map(({ useCase }) => useCase)).toEqual([ProbeQuery]);
    expect(useCasesOf(either).map(({ useCase }) => useCase)).toEqual([
      ProbeQuery,
      OtherProbeQuery,
    ]);
    expect(one.input({}, {} as FastifyRequest)).toBeUndefined();
  });

  it("Should refuse, in its types, an input the use case doesn't take", () => {
    // @ts-expect-error: RemoveThing takes { id } only
    bind(RemoveThing, () => ({ id: "t1", extra: 1 }));
    // @ts-expect-error: RemoveThing takes an input
    bind(RemoveThing);
    expect(true).toBe(true);
  });

  it("Should refuse, in its types, a binding whose use case answers something else", () => {
    bindRoutes(
      "Probe",
      { probe: routes.probe },
      {
        probe: {
          summary: "Sonda",
          // @ts-expect-error: RemoveThing answers a string, the route { ok }
          run: bind(RemoveThing, () => ({ id: "t1" })),
        },
      },
    );
    expect(true).toBe(true);
  });
});
