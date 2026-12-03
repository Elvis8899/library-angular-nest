import { describe, expect, it } from "vitest";
import { z } from "zod";
import { E, FPF, RTE } from "../application/monads.js";
import { Command, nothingChangedRTE } from "../application/useCase.js";
import { spyLogger, useCaseContainer } from "../specHelpers.js";
import { afterCommand, commandDoneKey } from "./afterCommand.js";
import { DomainEventPublisher } from "./domainEventPublisher.js";
import { onDomainEvent } from "./onDomainEvent.js";
import { subscribeAll } from "./subscriptions.js";

const ThingSaved = z.object({
  eventKey: z.literal("thingSaved"),
  payload: z.object({ id: z.string() }),
});

describe("DomainEventPublisher", () => {
  it("Should hand an event to each of its subscribers, waiting for them", async () => {
    const { logger } = spyLogger();
    const publisher = new DomainEventPublisher(logger, ThingSaved);
    const heard: unknown[] = [];
    publisher.subscribe("thingSaved", async (payload) => {
      await Promise.resolve();
      heard.push(["first", payload]);
    });
    publisher.subscribe("thingSaved", (payload) =>
      heard.push(["second", payload]),
    );

    const published = await publisher.publishEvent({
      eventKey: "thingSaved",
      payload: { id: "t1" },
    })();

    expect(published).toEqual(E.right(undefined));
    expect(heard).toEqual([
      ["second", { id: "t1" }],
      ["first", { id: "t1" }],
    ]);
  });

  it("Should refuse an event its schema doesn't parse", async () => {
    const { logger } = spyLogger();
    const publisher = new DomainEventPublisher(logger, ThingSaved);

    const published = await publisher.publishEvent({
      eventKey: "thingSaved",
      payload: { id: 1 },
    })();

    expect(published).toMatchObject(E.left({ status: 422 }));
  });

  it("Should log a subscriber's error, not return it", async () => {
    const { root, logger } = spyLogger();
    const publisher = new DomainEventPublisher(logger, ThingSaved);
    const error = new Error("down");
    publisher.subscribe("thingSaved", () => {
      throw error;
    });

    const published = await publisher.publishEvent({
      eventKey: "thingSaved",
      payload: { id: "t1" },
    })();

    expect(published).toEqual(E.right(undefined));
    expect(root.error).toHaveBeenCalledWith({ context: "Event", err: error });
  });

  it("Should publish an event nobody hears", async () => {
    const publisher = new DomainEventPublisher(spyLogger().logger, ThingSaved);

    expect(
      await publisher.publishEvent({
        eventKey: "thingSaved",
        payload: { id: "t1" },
      })(),
    ).toEqual(E.right(undefined));
  });
});

class Probe {
  readonly heard: unknown[] = [];
  hear(payload: unknown) {
    this.heard.push(payload);
  }
}

const SaveInput = z.object({ id: z.string(), skip: z.boolean() });

class SaveThing extends Command(SaveInput)<string> {
  protected pipeline({ id, skip }: z.output<typeof SaveInput>) {
    return skip
      ? RTE.map(() => id)(nothingChangedRTE)
      : RTE.right(`saved ${id}`);
  }
}

describe("onDomainEvent, afterCommand and subscribeAll", () => {
  it("Should subscribe a provider to an event, with its instance", async () => {
    const container = useCaseContainer([Probe]);
    const publisher = container.get(DomainEventPublisher);
    subscribeAll(publisher, (token) => container.get(token), [
      onDomainEvent("thingSaved", Probe, (probe, payload) => {
        probe.hear(payload);
      }),
    ]);

    await publisher.publishEvent({
      eventKey: "thingSaved",
      payload: { id: "t1" },
    })();

    expect(container.get(Probe).heard).toEqual([{ id: "t1" }]);
  });

  it("Should run a command's subscribers after it succeeded and changed something", async () => {
    const container = useCaseContainer([Probe, SaveThing]);
    subscribeAll(
      container.get(DomainEventPublisher),
      (token) => container.get(token),
      [
        afterCommand(SaveThing, Probe, (probe, done) => {
          probe.hear(done);
        }),
      ],
    );
    const save = container.get(SaveThing);

    await save.execute({ id: "t1", skip: false });
    await save.execute({ id: "t2", skip: true });
    await expect(
      save.execute({ id: FPF.unsafeCoerce<number, string>(3), skip: false }),
    ).rejects.toThrow();

    expect(container.get(Probe).heard).toEqual([
      { input: { id: "t1", skip: false }, result: "saved t1" },
    ]);
    expect(commandDoneKey("SaveThing")).toBe("command:SaveThing");
  });
});
