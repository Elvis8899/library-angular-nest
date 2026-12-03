import {
  DomainEventPublisher,
  factory,
  Logger,
  Provider,
} from "@elvis8899/kit-server";
import { DomainEvent } from "@shared/domainEventPublisher/domainEvent";

// The publisher, checking the app's events against their schema
export const domainEventPublisherProviders: readonly Provider[] = [
  factory(
    DomainEventPublisher,
    [Logger],
    (logger) => new DomainEventPublisher(logger, DomainEvent),
  ),
];
