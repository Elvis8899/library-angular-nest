import { publishRTE, RTE, UseCaseEnv } from "@elvis8899/kit-server";
import { Resource, RESOURCE_CHANGED, ResourceChange } from "@library/contracts";
import { z } from "zod";

// The resources and the event's name are the contracts' (liveUpdates.ts),
// which the frontend listens with
export {
  Resource,
  RESOURCE_CHANGED,
  type ResourceChange,
} from "@library/contracts";

/**
 * Tells the clients that see a resource that it changed, so they reload it
 * through its REST route. It carries no data: the route's guards decide what
 * each client may read. Sent by the socket gateway to the admins' room for
 * their resources, to everyone otherwise.
 */
export const ResourceChangedEvent = z.object({
  eventKey: z.literal(RESOURCE_CHANGED),
  payload: z.object({
    resource: z.enum(Resource),
    // What changed within it, such as an id
    key: z.string().optional(),
  }),
});

export type ResourceChangedEvent = z.infer<typeof ResourceChangedEvent>;

export const resourceChanged = (
  change: ResourceChange,
): ResourceChangedEvent => ({ eventKey: RESOURCE_CHANGED, payload: change });

/**
 * Ends a write command, after its transaction committed: tells the screens
 * that show what it changed to reload (`resource.changed`, one per change).
 * `RTE.tap((book) => changedRTE({ resource: Resource.Books, key: book.id }))`
 * keeps the pipeline's value.
 */
export const changedRTE = (
  ...changes: ResourceChange[]
): RTE.ReaderTaskEither<UseCaseEnv, Error, void> =>
  publishRTE(() => changes.map(resourceChanged))(undefined);
