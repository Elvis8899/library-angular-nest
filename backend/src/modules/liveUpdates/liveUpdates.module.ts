import { defineModule, onDomainEvent } from "@elvis8899/kit-server";
import { Sessions } from "@elvis8899/kit-server/sessions";
import { SocketGateway } from "@modules/liveUpdates/socket.gateway";
import { RESOURCE_CHANGED } from "@shared/domainEventPublisher/resourceChanged.event";

/** The live updates: the sockets tell the open tabs what changed
 * (`resource.changed`), so their screens reload. */
export const liveUpdatesModule = defineModule({
  name: "liveUpdates",
  providers: [SocketGateway],
  // Each connection's handshake checks its token as every request's check
  // does (auth's sessions)
  uses: [Sessions],
  subscriptions: [
    onDomainEvent(RESOURCE_CHANGED, SocketGateway, (gateway, change) => {
      gateway.handleResourceChanged(change);
    }),
  ],
});
