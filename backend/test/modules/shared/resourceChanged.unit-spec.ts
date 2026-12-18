import {
  Command,
  DomainEventPublisher,
  FPF,
  Logger,
  RTE,
  TE,
  UseCase,
} from "@elvis8899/kit-server";
import {
  changedRTE,
  Resource,
  resourceChanged,
} from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

class SaveThing extends Command(z.void()) {
  protected pipeline() {
    return RTE.right(undefined);
  }
}

describe("[Unit] changedRTE", () => {
  it("Should tell the screens each change, in order", async () => {
    const publishEvent = vi.fn(() => TE.right(undefined));
    const events = FPF.unsafeCoerce<object, DomainEventPublisher>({
      publishEvent,
    });
    const logger: Logger = FPF.unsafeCoerce({
      withContext: () => logger,
      info: vi.fn(),
      debug: vi.fn(),
    });

    await new UseCase(logger, events, [], new SaveThing()).run(
      {},
      changedRTE(
        { resource: Resource.Users, key: "u1" },
        { resource: Resource.Books },
      ),
    );

    expect(publishEvent.mock.calls).toEqual([
      [resourceChanged({ resource: Resource.Users, key: "u1" })],
      [resourceChanged({ resource: Resource.Books })],
    ]);
  });
});
