import { AllBookInfoEvents } from "@modules/book/domain/events";
import { AllRentalEvents } from "@modules/rental/domain/events";
import { AllUserEvents } from "@modules/user/domain/events";
import { ResourceChangedEvent } from "@shared/domainEventPublisher/resourceChanged.event";
import { z } from "zod";

/** Every event the app publishes besides commands' announcements
 * (`afterCommand`): a new one goes in its module's `All*Events`, or
 * publishing it fails validation. */
export const DomainEvent = z.discriminatedUnion("eventKey", [
  ...AllUserEvents,
  ResourceChangedEvent,
  // Lending example
  ...AllBookInfoEvents,
  ...AllRentalEvents,
]);

export type DomainEvent = z.infer<typeof DomainEvent>;

// The kit's publishRTE, onDomainEvent and DomainEventPublisher take them,
// typed by their keys
declare module "@elvis8899/kit-server" {
  interface DomainEvents {
    app: DomainEvent;
  }
}
