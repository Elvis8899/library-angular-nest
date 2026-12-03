import type { Token } from "../application/container.js";
import { DomainEventPublisher } from "./domainEventPublisher.js";

/** A provider's handler for an event or a command's announcement
 * (`onDomainEvent`, `afterCommand`). */
export interface Subscription {
  key: string;
  subscriber: Token;
  handle: (subscriber: never, payload: never) => void | Promise<void>;
}

/**
 * Subscribes each handler to the publisher, with its provider's instance:
 * once, at startup, from the app's modules (`appModules`).
 */
export const subscribeAll = (
  publisher: DomainEventPublisher,
  get: <T>(token: Token<T>) => T,
  subscriptions: readonly Subscription[],
): void => {
  for (const { key, subscriber, handle } of subscriptions) {
    const instance = get(subscriber);
    publisher.subscribe(key, (payload) =>
      Reflect.apply(handle, undefined, [instance, payload]),
    );
  }
};
