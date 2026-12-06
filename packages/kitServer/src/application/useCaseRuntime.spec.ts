import { describe, expect, it } from "vitest";
import { z } from "zod";
import { Clock } from "../clock/clock.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import { Logger } from "../logger/logger.js";
import { AnyEvent, spyLogger, StoppedClock } from "../specHelpers.js";
import { Container } from "./container.js";
import { RTE } from "./monads.js";
import type { RunHook } from "./runHooks.js";
import { Command } from "./useCase.js";
import { UseCaseObserver, type UseCaseRun } from "./useCaseObserver.js";
import { useCaseRuntime } from "./useCaseRuntime.js";

abstract class Tally {
  abstract readonly names: string[];
}

class SaveThing extends Command(z.object({ name: z.string() })) {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

describe("useCaseRuntime", () => {
  it("Should run use cases between the hooks made of the app's tokens, the publisher and the observer", async () => {
    const { logger } = spyLogger();
    const tally: Tally = { names: [] };
    const runs: UseCaseRun[] = [];
    const counted =
      (into: Tally): RunHook =>
      ({ name }) => {
        into.names.push(name);
        return undefined;
      };
    let publisher: DomainEventPublisher | undefined;
    const container = new Container([
      { provide: Logger, useValue: logger },
      {
        provide: DomainEventPublisher,
        useValue: new DomainEventPublisher(logger, AnyEvent),
      },
      { provide: Clock, useClass: StoppedClock },
      { provide: Tally, useValue: tally },
      SaveThing,
      ...useCaseRuntime([Tally], (own, { events, observer }) => {
        publisher = events;
        return [
          counted(own),
          ({ name }) =>
            () => {
              observer.ran({
                name,
                command: true,
                succeeded: true,
                published: [],
                changedNothing: false,
              });
            },
        ];
      }),
    ]).override(UseCaseObserver, { ran: (run) => runs.push(run) });

    await container.get(SaveThing).execute({ name: "Mesa" });

    expect(tally.names).toEqual(["SaveThing"]);
    expect(runs.map(({ name }) => name)).toEqual(["SaveThing"]);
    expect(publisher).toBe(container.get(DomainEventPublisher));
  });
});
