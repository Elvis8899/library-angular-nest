import type { Token } from "../application/container.js";
import type { EventKey, PayloadOf } from "./domainEvents.js";
import type { Subscription } from "./subscriptions.js";

/**
 * Subscribes a provider to a domain event, in the app's subscriptions
 * (a module's `subscriptions`, `defineModule`), which DomainEventPublisher waits for (its
 * errors are logged, not returned). The key must be one of DomainEvent's,
 * and the handler takes that event's payload: `onDomainEvent(
 * RESOURCE_CHANGED, SocketGateway, (gateway, change) =>
 * gateway.handleResourceChanged(change))`. A command's subscriber takes
 * `afterCommand` instead.
 */
export const onDomainEvent = <K extends EventKey, S>(
  key: K,
  subscriber: Token<S>,
  handle: (subscriber: S, payload: PayloadOf<K>) => void | Promise<void>,
): Subscription => ({ key, subscriber, handle });
