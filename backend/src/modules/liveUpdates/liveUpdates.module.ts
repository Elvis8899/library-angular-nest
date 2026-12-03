import { defineModule, onDomainEvent } from "@elvis8899/kit-server";
import { TokenRevocationRepository } from "@modules/auth/database/tokenRevocation.repository.port";
import { JwtService } from "@modules/auth/utils/jwtService";
import { SocketGateway } from "@modules/liveUpdates/socket.gateway";
import { SocketAuthService } from "@modules/liveUpdates/socketAuth.service";
import { RESOURCE_CHANGED } from "@shared/domainEventPublisher/resourceChanged.event";

/** The live updates: the sockets tell the open tabs what changed
 * (`resource.changed`), so their screens reload. */
export const liveUpdatesModule = defineModule({
  name: "liveUpdates",
  providers: [SocketGateway, SocketAuthService],
  // Each connection's handshake checks its token as AuthCheck does (auth)
  uses: [JwtService, TokenRevocationRepository],
  subscriptions: [
    onDomainEvent(RESOURCE_CHANGED, SocketGateway, (gateway, change) => {
      gateway.handleResourceChanged(change);
    }),
  ],
});
