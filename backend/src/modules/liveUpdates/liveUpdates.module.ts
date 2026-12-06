import { defineModule, onDomainEvent } from "@elvis8899/kit-server";
import { Sessions, SocketSessions } from "@elvis8899/kit-server/sessions";
import { SocketGateway } from "@modules/liveUpdates/socket.gateway";
import { RESOURCE_CHANGED } from "@shared/domainEventPublisher/resourceChanged.event";

/** The live updates: the sockets tell the open tabs what changed
 * (`resource.changed`), so their screens reload, until their user's
 * sessions end or access changes. */
export const liveUpdatesModule = defineModule({
  name: "liveUpdates",
  providers: [SocketGateway],
  // Each connection's handshake checks its token as every request's check
  // does, and its socket closes when its user's sessions end or access
  // changes (auth's sessions)
  uses: [Sessions, SocketSessions],
  subscriptions: [
    onDomainEvent(RESOURCE_CHANGED, SocketGateway, (gateway, change) => {
      gateway.handleResourceChanged(change);
    }),
  ],
});
