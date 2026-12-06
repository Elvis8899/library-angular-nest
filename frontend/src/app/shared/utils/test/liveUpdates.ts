import {
  LiveUpdatesService,
  RESOURCE,
  ResourceChange,
} from "@app/services/liveUpdates.service";
import { filter, Subject } from "rxjs";

/**
 * LiveUpdatesService for a spec: `provider` goes in its providers, and
 * `change(RESOURCE.X)` sends a change as the socket would, to who listens
 * to that resource.
 *
 *   const live = liveUpdatesTesting();
 *   live.change(RESOURCE.MACHINES);
 */
export const liveUpdatesTesting = () => {
  const changes = new Subject<ResourceChange>();
  return {
    provider: {
      provide: LiveUpdatesService,
      useValue: {
        changes: (resource: RESOURCE) =>
          changes.pipe(filter((change) => change.resource === resource)),
      },
    },
    change: (
      resource: RESOURCE,
      details: Omit<ResourceChange, "resource"> = {},
    ) => {
      changes.next({ resource, ...details });
    },
  };
};
