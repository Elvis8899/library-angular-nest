import { contract, route } from "@elvis8899/kit-routes";
import type { FastifyRequest } from "fastify";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineModule } from "../application/appModule.js";
import { FPF, RTE } from "../application/monads.js";
import { Command, given, Query } from "../application/useCase.js";
import { observedRuns } from "../application/useCaseObserver.js";
import { useCaseRuntime } from "../application/useCaseRuntime.js";
import { Clock } from "../clock/clock.js";
import { domainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import { bind, bindBy, bindRoutes } from "../http/bindRoutes.js";
import { readUpload } from "../http/upload.js";
import { Logger } from "../logger/logger.js";
import { AnyEvent, spyLogger, StoppedClock } from "../specHelpers.js";
import { handlerContainer } from "./handlerContainer.js";
import {
  presentLiteral,
  routeErrorCheck,
  routeUseCases,
} from "./routeErrors.js";
import { runChecks } from "./runChecks.js";
import { testingState } from "./state.js";

class ThingMissing extends domainError(
  DomainErrorKindEnum.NotFound,
  "testing.thingMissing",
  "Não há.",
) {}

class ThingTaken extends domainError(
  DomainErrorKindEnum.Conflict,
  "testing.thingTaken",
  "Já é.",
) {}

const ActInput = z.object({
  id: z.string(),
  action: z.object({ action: z.string() }),
  by: z.string(),
});

// Refuses with the error its thing's id names
class ActOnThing extends Command(ActInput)<void> {
  protected pipeline({ id }: z.output<typeof ActInput>) {
    return id === "missing"
      ? RTE.left(new ThingMissing())
      : id === "taken"
        ? RTE.left(new ThingTaken())
        : RTE.right(undefined);
  }
}

const AttachInput = z.object({
  holder: z.object({ thingId: z.string() }),
  name: z.string(),
  size: z.number(),
  body: given<Buffer>(),
});

class AttachFile extends Command(AttachInput)<void> {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

const DeepInput = z.object({ a: given<object>(), open: z.boolean() });

class ThingsQuery extends Query(DeepInput)<{ ok: boolean }> {
  protected pipeline() {
    return RTE.right({ ok: true });
  }
}

class OtherThingsQuery extends Query()<{ ok: boolean }> {
  protected pipeline() {
    return RTE.right({ ok: true });
  }
}

const Ok = contract(z.object({ ok: z.boolean() }), { id: "TestingOk" });
const Attached = contract(z.object({ note: z.string(), file: z.string() }), {
  id: "TestingAttached",
});

// Who asks, as the app's checks set it
const userOf = (request: FastifyRequest) =>
  FPF.unsafeCoerce<unknown, { sub: string; teams: string[] }>(
    Reflect.get(request, "user"),
  );

const thingModule = () =>
  defineModule({
    name: "thing",
    providers: [ActOnThing, AttachFile, ThingsQuery, OtherThingsQuery],
    routes: bindRoutes(
      "Coisas",
      {
        finish: route.put("things/:id/finish", {
          errors: ["testing.thingMissing"],
        }),
        undo: route.put("things/:id/undo", { errors: ["testing.thingTaken"] }),
        attach: route.post("things/:id/files", {
          upload: Attached,
          errors: ["testing.thingMissing"],
        }),
        loose: route.post("files", {
          upload: Attached,
          errors: ["testing.thingTaken"],
        }),
        things: route.get("things", { answers: Ok }),
        teams: route.get("teams", { answers: Ok }),
        either: route.get("either/:side", { answers: Ok }),
      },
      {
        finish: {
          summary: "Terminar",
          run: bind(ActOnThing, ({ params: { id } }, request) => ({
            id,
            action: { action: "finish" },
            by: userOf(request).sub,
          })),
        },
        undo: {
          summary: "Desfazer",
          run: bind(ActOnThing, ({ params: { id } }, request) => ({
            id,
            action: { action: "undo" },
            by: userOf(request).sub,
          })),
        },
        attach: {
          summary: "Anexar",
          run: bind(AttachFile, async ({ params: { id } }, request) => {
            const { name, body } = await readUpload(request, 1024);
            return { holder: { thingId: id }, name, size: body.length, body };
          }),
        },
        loose: {
          summary: "Anexar solto",
          run: bind(AttachFile, async (_, request) => {
            const { name, body } = await readUpload(request, 1024);
            return {
              holder: { thingId: "loose" },
              name,
              size: body.length,
              body,
            };
          }),
        },
        things: {
          summary: "Coisas",
          // Past four levels, an input's objects hold no literals
          run: bind(ThingsQuery, () => ({
            a: { b: { c: { d: { e: { f: 1 } }, g: 2 } } },
            open: true,
          })),
        },
        teams: {
          summary: "Times",
          // A user without teams breaks it: no literals
          run: bind(ThingsQuery, (_, request) => ({
            a: { teams: userOf(request).teams.length },
            open: false,
          })),
        },
        either: {
          summary: "Um ou outro",
          run: bindBy(
            {
              one: bind(ThingsQuery, () => ({ a: {}, open: true })),
              other: bind(OtherThingsQuery),
            },
            ({ params: { side } }) => (side === "one" ? "one" : "other"),
          ),
        },
      },
    ),
  });

describe("routeUseCases", () => {
  it("Should know each route's use cases, by their run's names", async () => {
    const routes = await routeUseCases([thingModule()]);

    expect(routes.map(({ route, useCase }) => `${route} ${useCase}`)).toEqual([
      "finish ActOnThing",
      "undo ActOnThing",
      "attach AttachFile",
      "loose AttachFile",
      "things Things",
      "teams Things",
      "either Things",
      "either OtherThings",
    ]);
    expect(routes[0]?.documented).toEqual(new Set(["testing.thingMissing"]));
  });

  it("Should read the literals each binding puts in its input, and what the request gave as present", async () => {
    const literals = Object.fromEntries(
      (await routeUseCases([thingModule()])).map(({ route, literals }) => [
        route,
        literals,
      ]),
    );

    expect(literals.finish).toEqual([
      ["id", presentLiteral],
      ["action.action", "finish"],
      ["by", presentLiteral],
    ]);
    // An upload's, whose form the stand-in request holds: one empty file
    expect(literals.attach).toEqual([
      ["holder.thingId", presentLiteral],
      ["name", presentLiteral],
      ["size", 0],
    ]);
    expect(literals.things).toEqual([
      ["a.b.c.g", 2],
      ["open", true],
    ]);
    expect(literals.teams).toEqual([]);
  });

  it("Should give the bindings the app's user", async () => {
    const routes = await routeUseCases([thingModule()], {
      user: (id) => ({ sub: id, teams: [] }),
    });

    expect(routes.find(({ route }) => route === "teams")?.literals).toEqual([
      ["a.teams", 0],
      ["open", false],
    ]);
  });
});

describe("routeErrorCheck", () => {
  const modules = [thingModule()];
  const { check, ready } = routeErrorCheck(modules);
  beforeAll(async () => {
    await ready?.();
  });
  const act = (action: string, failedWith?: string) => ({
    name: "ActOnThing",
    command: true,
    succeeded: failedWith === undefined,
    published: [],
    changedNothing: false,
    input: { id: "t1", action: { action }, by: "u1" },
    ...(failedWith === undefined ? {} : { failedWith }),
  });

  it("Should fail any refusal before its routes were read", () => {
    expect(
      routeErrorCheck([thingModule()]).check(
        act("finish", "testing.thingTaken"),
      ),
    ).toEqual([
      "ActOnThing failed with testing.thingTaken before the routes were read (await the checks' ready() first)",
    ]);
  });

  it("Should read the routes once per worker", async () => {
    const read = testingState().routes.get(modules);
    await routeErrorCheck(modules).ready?.();

    expect(testingState().routes.get(modules)).toBe(read);
  });

  it("Should pass a refusal the run's own route documents", () => {
    expect(check(act("finish", "testing.thingMissing"))).toEqual([]);
    expect(check(act("undo", "testing.thingTaken"))).toEqual([]);
  });

  it("Should fail a refusal its own route doesn't document, though another route of the use case does", () => {
    expect(check(act("undo", "testing.thingMissing"))).toEqual([
      "undo (ActOnThing): testing.thingMissing",
    ]);
  });

  it("Should check a run no route's literals match against any route of its use case", () => {
    expect(check(act("other", "testing.thingTaken"))).toEqual([]);
    expect(
      check({
        ...act("other", "testing.thingTaken"),
        input: { id: "t1", action: "finish" },
      }),
    ).toEqual([]);
    expect(check(act("other", "testing.unknownToAll"))).toEqual([
      "finish or undo (ActOnThing): testing.unknownToAll",
    ]);
  });

  it("Should hold a present literal to any value but none", () => {
    const attach = (holder: object) => ({
      ...act("finish", "testing.thingTaken"),
      name: "AttachFile",
      input: { holder, name: "x", size: 0 },
    });

    // The loose route's, which documents it
    expect(check(attach({}))).toEqual([]);
    expect(check(attach({ thingId: "t1" }))).toEqual([
      "attach (AttachFile): testing.thingTaken",
    ]);
  });

  it("Should let through a success, an unknown error and a use case no route runs", () => {
    expect(check(act("finish"))).toEqual([]);
    expect(check(act("finish", "unknown"))).toEqual([]);
    expect(
      check({ ...act("finish", "testing.thingTaken"), name: "Subscriber" }),
    ).toEqual([]);
  });
});

describe("routeErrorCheck, observing a container's runs", () => {
  const modules = [thingModule()];
  const checks = runChecks(routeErrorCheck(modules));

  afterEach(() => {
    checks.failures();
  });

  it("Should fail the refusals the run's route doesn't document", async () => {
    await checks.ready();
    const logger = spyLogger().logger;
    const { get } = handlerContainer({
      defaults: [
        { provide: Logger, useValue: logger },
        {
          provide: DomainEventPublisher,
          useValue: new DomainEventPublisher(logger, AnyEvent),
        },
        { provide: Clock, useClass: StoppedClock },
        ...useCaseRuntime([], ({ observer }) => [observedRuns(observer)]),
        ActOnThing,
      ],
      observer: checks,
    });
    const act = (id: string, action: string) =>
      get(ActOnThing)
        .execute({ id, action: { action }, by: "u1" })
        .catch(() => undefined);

    await act("t1", "finish");
    await act("missing", "finish");
    await act("missing", "undo");
    await act("taken", "undo");

    expect(checks.failures()).toEqual([
      "a refusal its route doesn't document: undo (ActOnThing): testing.thingMissing",
    ]);
  });
});
