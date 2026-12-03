import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { domainError, DomainErrorKindEnum } from "../domain/domain.errors.js";
import { announcedRuns } from "../events/afterCommand.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import { HttpError } from "../http/httpError.js";
import { Logger } from "../logger/logger.js";
import { spyLogger, useCaseContainer } from "../specHelpers.js";
import { defineModule, joinModules } from "./appModule.js";
import { Container } from "./container.js";
import { FPF, RTE, TE } from "./monads.js";
import { logReceived, type RunHook } from "./runHooks.js";
import {
  Command,
  given,
  nothingChangedRTE,
  publishRTE,
  Query,
  runNameOf,
  UseCase,
} from "./useCase.js";
import {
  observedRuns,
  UseCaseObserver,
  type UseCaseRun,
} from "./useCaseObserver.js";
import {
  type AnswerOf,
  type InputOf,
  isUseCase,
  run,
  UseCases,
} from "./useCases.js";

const { root, logger } = spyLogger();
const publishEvent = vi.fn(() => TE.right(undefined));
const commandSucceeded = vi.fn(() => TE.right(undefined));
const events = FPF.unsafeCoerce<object, DomainEventPublisher>({
  publishEvent,
  commandSucceeded,
});

beforeEach(() => {
  vi.clearAllMocks();
});

class SaveThing extends Command(z.void()) {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

class ThingsQuery extends Query()<string[]> {
  protected pipeline() {
    return RTE.right(["mesa"]);
  }
}

const NotFound = domainError(
  DomainErrorKindEnum.NotFound,
  "thing.notFound",
  "Não encontrado.",
);

const runs: UseCaseRun[] = [];
const observer = { ran: (ran: UseCaseRun) => runs.push(ran) };

const useCaseFor = (handler?: object, hooks?: readonly RunHook[]) =>
  new UseCase(
    logger,
    events,
    hooks ?? [logReceived, announcedRuns(events), observedRuns(observer)],
    handler,
  );

describe("UseCase", () => {
  const useCase = useCaseFor(new SaveThing());

  it("Should log the request under the use case's name, and resolve", async () => {
    await expect(useCase.run({ name: "Ana" }, RTE.right(1))).resolves.toBe(1);
    await useCase.run(undefined, RTE.right(1));

    expect(root.info).toHaveBeenCalledWith(
      { context: "SaveThing", name: "Ana" },
      "SaveThing received",
    );
    expect(root.info).toHaveBeenCalledWith(
      { context: "SaveThing" },
      "SaveThing received",
    );
  });

  it("Should name a query's runs without its Query suffix", async () => {
    await useCaseFor(new ThingsQuery()).run({}, RTE.right(1));

    expect(root.info).toHaveBeenCalledWith(
      { context: "Things" },
      "Things received",
    );
    expect(runNameOf(ThingsQuery)).toBe("Things");
    expect(runNameOf(SaveThing)).toBe("SaveThing");
  });

  it("Should refuse to be built for anything but a use case", () => {
    expect(() => useCaseFor()).toThrow("only a command or a query");
    expect(() => useCaseFor({})).toThrow("only a command or a query");
  });

  it("Should refuse to run a use case no container prepared", () => {
    expect(() => new SaveThing().execute()).toThrow(
      "SaveThing runs only once built by a container that prepares use cases (useCaseRunContext)",
    );
  });

  it("Should start its hooks in order before the pipeline, and end them in order after it", async () => {
    const steps: string[] = [];
    const hook =
      (name: string): RunHook =>
      () => {
        steps.push(`${name} started`);
        return async () => {
          await Promise.resolve();
          steps.push(`${name} ended`);
        };
      };
    const silent: RunHook = () => {
      steps.push("silent started");
      return undefined;
    };

    await useCaseFor(new SaveThing(), [
      hook("first"),
      silent,
      hook("second"),
    ]).run(
      {},
      RTE.fromIO(() => {
        steps.push("pipeline");
      }),
    );

    expect(steps).toEqual([
      "first started",
      "silent started",
      "second started",
      "pipeline",
      "first ended",
      "second ended",
    ]);
  });

  it("Should reject with the pipeline's error", async () => {
    await expect(
      useCase.run({}, RTE.left(new Error("conflict"))),
    ).rejects.toThrow("conflict");
  });

  it("Should tell the observer each run: what it published, how it failed, its input", async () => {
    runs.length = 0;
    const event = { eventKey: "thingSaved", payload: { id: "t1" } };

    await useCase.run(
      {},
      FPF.pipe(RTE.right(event), RTE.tap(publishRTE(FPF.identity))),
      {
        id: "t1",
      },
    );
    await expect(useCase.run({}, RTE.left(new NotFound()))).rejects.toThrow();
    await expect(
      useCase.run({}, RTE.left(new Error("down"))),
    ).rejects.toThrow();
    await useCaseFor(new ThingsQuery()).run({}, RTE.right(1));
    await useCase.run({}, nothingChangedRTE);

    const ran = { name: "SaveThing", command: true, changedNothing: false };
    expect(runs).toEqual([
      {
        ...ran,
        succeeded: true,
        published: ["thingSaved"],
        input: { id: "t1" },
      },
      { ...ran, succeeded: false, published: [], failedWith: "thing.notFound" },
      { ...ran, succeeded: false, published: [] },
      {
        ...ran,
        name: "Things",
        command: false,
        succeeded: true,
        published: [],
      },
      { ...ran, succeeded: true, published: [], changedNothing: true },
    ]);
  });

  it("Should publish every event a factory builds, in order", async () => {
    const saved = { eventKey: "thingSaved", payload: 1 };
    const listed = { eventKey: "thingsListed", payload: 2 };

    await useCase.run(
      {},
      FPF.pipe(RTE.right(0), RTE.tap(publishRTE(() => [saved, listed]))),
    );

    expect(publishEvent.mock.calls).toEqual([[saved], [listed]]);
  });

  it("Should announce a command that succeeded, with its input as given and its answer", async () => {
    await useCase.run({ id: "w1" }, RTE.right("done"), { id: "w1", extra: 1 });

    expect(commandSucceeded).toHaveBeenCalledWith("SaveThing", {
      input: { id: "w1", extra: 1 },
      result: "done",
    });
  });

  it("Should not announce a refused command, one that changed nothing, or a query", async () => {
    await expect(useCase.run({}, RTE.left(new Error("no")))).rejects.toThrow();
    await useCase.run({}, nothingChangedRTE);
    await useCaseFor(new ThingsQuery()).run({}, RTE.right(1));

    expect(commandSucceeded).not.toHaveBeenCalled();
  });
});

// What a use case stamps rows with: the injected clock read once, new ids
class StampQuery extends Query(z.object({ requesterId: given<string>() }))<{
  recordedById: string;
  today: string;
  now: Date;
  ids: string[];
}> {
  protected pipeline({ requesterId }: { requesterId: string }) {
    const recording = this.recordingBy(requesterId);
    return RTE.right({
      recordedById: recording.recordedById,
      today: recording.today,
      now: recording.now,
      ids: [recording.newId(), recording.newId()],
    });
  }
}

const NameInput = z.object({ name: z.string().min(1), secret: z.string() });

class RenameThing extends Command(NameInput)<string> {
  protected override logged({ name }: z.input<typeof NameInput>) {
    return { name };
  }

  protected pipeline({ name }: z.output<typeof NameInput>) {
    return RTE.right(name.toUpperCase());
  }
}

class CountThings extends Query(z.object({ by: z.number().int() }))<number> {
  protected pipeline({ by }: { by: number }) {
    return RTE.right(by + 1);
  }
}

describe("A use case's execute", () => {
  it("Should parse its input, run its pipeline and log what it logs of it", async () => {
    const spy = spyLogger();
    const container = useCaseContainer([RenameThing], { logger: spy.logger });

    await expect(
      container.get(RenameThing).execute({ name: "mesa", secret: "x" }),
    ).resolves.toBe("MESA");
    expect(spy.root.info).toHaveBeenCalledWith(
      { context: "RenameThing", name: "mesa" },
      "RenameThing received",
    );
  });

  it("Should refuse an input its schema doesn't parse, a 422 named for the use case", async () => {
    const container = useCaseContainer([RenameThing]);

    const refused = container
      .get(RenameThing)
      .execute({ name: "", secret: "x" });

    await expect(refused).rejects.toBeInstanceOf(HttpError);
    await expect(refused).rejects.toMatchObject({
      status: 422,
      body: { error: "invalid-RenameThing", statusCode: 422 },
    });
  });

  it("Should stamp who records and when, from the clock, with new ids", async () => {
    const stamped = await useCaseContainer([StampQuery])
      .get(StampQuery)
      .execute({ requesterId: "u1" });

    expect(stamped).toMatchObject({
      recordedById: "u1",
      today: "2026-10-21",
      now: new Date("2026-10-21T12:00:00Z"),
    });
    expect(stamped.ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(stamped.ids[0]).not.toBe(stamped.ids[1]);
  });

  it("Should type a use case's input and answer", () => {
    expectTypeOf<InputOf<typeof RenameThing>>().toEqualTypeOf<{
      name: string;
      secret: string;
    }>();
    expectTypeOf<AnswerOf<typeof RenameThing>>().toEqualTypeOf<string>();
    expectTypeOf<AnswerOf<typeof SaveThing>>().toEqualTypeOf<void>();
  });
});

describe("run", () => {
  it("Should pair a use case with its input, or none for a query taking none", () => {
    expect(run(CountThings, { by: 2 })).toEqual({
      useCase: CountThings,
      input: { by: 2 },
    });
    expect(run(ThingsQuery)).toEqual({
      useCase: ThingsQuery,
      input: undefined,
    });
    // @ts-expect-error: CountThings takes { by }
    run(CountThings, { from: 2 });
  });
});

describe("UseCases", () => {
  it("Should run a use case wherever its module provides it", async () => {
    const useCases = useCaseContainer([CountThings, ThingsQuery]).get(UseCases);

    await expect(useCases.execute(run(CountThings, { by: 2 }))).resolves.toBe(
      3,
    );
    await expect(useCases.execute(run(ThingsQuery))).resolves.toEqual(["mesa"]);
  });

  it("Should fail a use case no module provides", () => {
    const useCases = new Container([UseCases]).get(UseCases);

    expect(() => useCases.execute(run(CountThings, { by: 2 }))).toThrow(
      "Nothing provides CountThings",
    );
  });

  it("Should give no observer that watches, by default", () => {
    const observer = useCaseContainer([]).get(UseCaseObserver);

    expect(observer.ran(FPF.unsafeCoerce({}))).toBeUndefined();
  });
});

describe("isUseCase", () => {
  it("Should tell a use case's class from anything else", () => {
    expect(isUseCase(CountThings)).toBe(true);
    expect(isUseCase(ThingsQuery)).toBe(true);
    expect(isUseCase(Query)).toBe(false);
    expect(isUseCase(Command)).toBe(false);
    expect(isUseCase(UseCases)).toBe(false);
    expect(isUseCase(() => undefined)).toBe(false);
    expect(isUseCase("CountThings")).toBe(false);
  });
});

describe("defineModule and joinModules", () => {
  it("Should default what a module leaves out, and join every module's parts", () => {
    const things = defineModule({ name: "things", providers: [CountThings] });
    const listing = defineModule({
      name: "listing",
      providers: [ThingsQuery],
      uses: [CountThings],
      routes: [],
      subscriptions: [
        { key: "k", subscriber: ThingsQuery, handle: () => undefined },
      ],
    });

    expect(things).toEqual({
      name: "things",
      providers: [CountThings],
      uses: [],
      routes: [],
      subscriptions: [],
    });
    expect(joinModules([things, listing])).toEqual({
      providers: [CountThings, ThingsQuery],
      routes: [],
      subscriptions: listing.subscriptions,
    });
  });
});

describe("The run's logger", () => {
  it("Should be the use case's, its lines under its name", async () => {
    const lines: unknown[] = [];
    class LoggingQuery extends Query()<void> {
      protected pipeline() {
        return RTE.asks(({ logger: own }: { logger: Logger }) => {
          own.warn("careful");
          lines.push("logged");
        });
      }
    }
    const spy = spyLogger();

    await useCaseContainer([LoggingQuery], { logger: spy.logger })
      .get(LoggingQuery)
      .execute();

    expect(lines).toEqual(["logged"]);
    expect(spy.root.warn).toHaveBeenCalledWith(
      { context: "Logging" },
      "careful",
    );
  });
});
