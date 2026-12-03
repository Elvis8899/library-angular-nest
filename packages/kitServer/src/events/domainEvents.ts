/**
 * The events the app publishes (the screens' changes, whose access
 * changed…), each as its type under a name of its own: the app declares
 * them by merging into this interface, and gives their schema to the
 * publisher, which checks each event against it:
 *
 *   declare module "@elvis8899/kit-server" {
 *     interface DomainEvents {
 *       resourceChanged: ResourceChangedEvent;
 *     }
 *   }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the app's events merge into it
export interface DomainEvents {}

/** What every event is: its key and what it carries. */
export interface AnyDomainEvent {
  eventKey: string;
  payload: unknown;
}

/** An event the app publishes: its key and what it carries (any key and
 * payload until the app declares its `DomainEvents`). */
export type DomainEvent = [keyof DomainEvents] extends [never]
  ? AnyDomainEvent
  : DomainEvents[keyof DomainEvents];

/** An event's name: a key of DomainEvent. */
export type EventKey = DomainEvent["eventKey"];

/** What the event named `K` carries. */
export type PayloadOf<K extends EventKey> = Extract<
  DomainEvent,
  { eventKey: K }
>["payload"];
