import {
  factory,
  type Class,
  type Provider,
} from "../application/container.js";
import { TE } from "../application/monads.js";
import { Clock } from "../clock/clock.js";
import { DomainEventPublisher } from "../events/domainEventPublisher.js";
import type { DomainEvent } from "../events/domainEvents.js";
import { RealUUIDGeneratorService } from "../uuid/realUUIDGenerator.service.js";
import { AccessTokenCheck } from "./accessTokenCheck.js";
import {
  AccessVersions,
  AccessVersionStore,
  type AccessChange,
} from "./accessVersions.js";
import { ClaimCheck } from "./claimCheck.js";
import { JwtService } from "./jwtService.js";
import { RefreshSessionStore } from "./refreshSessions.js";
import { jwtOptionsOf, Sessions, type SessionOptions } from "./sessions.js";
import { SocketSessions } from "./socketSessions.js";

/** The sessions' options, what announces a change of access, and the
 * app's claim check. */
export interface SessionProviderOptions extends SessionOptions {
  /**
   * The app's event telling some logins' open tabs their versions moved
   * (`AccessVersions.changed` or `ended`), published after the new
   * versions are held, before their sockets close; undefined announces
   * nothing. The change says why (`reason`) and which session an `ended`
   * spared (`except`), whose tab mustn't be told to refresh. Announce both
   * reasons, leaving the spared session out (its sid in the event, and
   * `toUsers(server, userIds, { except })` sending to the logins' rooms but
   * its own): a frontend from before its sockets closed, still open in
   * some tab, hears of an `ended` only this way, and shows its re-login at
   * once. None, the tabs find out at their next request or as their
   * sockets close.
   */
  announce?: (
    userIds: string[],
    change: AccessChange,
  ) => DomainEvent | undefined;
  /**
   * The app's check of a token's claims against what sent it (a tenant's
   * token on its own host), which every request's check and every socket's
   * handshake ask (`ClaimCheck`): a class the container builds, bound as
   * `ClaimCheck`. None, the kit's checks alone.
   */
  claimCheck?: Class<ClaimCheck>;
}

/**
 * The sessions' providers, for the module that logs users in: `JwtService`
 * (the access tokens' secret, audience, issuer and lifetime by default),
 * `AccessVersions`, `Sessions`, `AccessTokenCheck` and `SocketSessions`
 * (the open sockets, closed when their login's versions move), and the
 * app's `claimCheck` as `ClaimCheck` when it has one. They take the app's
 * `RefreshSessionStore` and `AccessVersionStore` adapters, its `Clock`,
 * `RealUUIDGeneratorService` and `DomainEventPublisher`.
 */
export const sessionProviders = ({
  announce,
  claimCheck,
  ...options
}: SessionProviderOptions): readonly Provider[] => [
  factory(JwtService, [], () => new JwtService(jwtOptionsOf(options.settings))),
  factory(
    AccessVersions,
    [AccessVersionStore, DomainEventPublisher],
    (store, events) =>
      new AccessVersions(store, (userIds, change) => {
        const event = announce?.([...userIds], change);
        return event ? events.publishEvent(event) : TE.right(undefined);
      }),
  ),
  ...(claimCheck
    ? [
        { provide: ClaimCheck, useClass: claimCheck },
        factory(
          Sessions,
          [
            JwtService,
            RefreshSessionStore,
            AccessVersions,
            Clock,
            RealUUIDGeneratorService,
            ClaimCheck,
          ],
          (jwt, store, versions, clock, uuids, claims) =>
            new Sessions(options, jwt, store, versions, clock, uuids, claims),
        ),
      ]
    : [
        factory(
          Sessions,
          [
            JwtService,
            RefreshSessionStore,
            AccessVersions,
            Clock,
            RealUUIDGeneratorService,
          ],
          (jwt, store, versions, clock, uuids) =>
            new Sessions(options, jwt, store, versions, clock, uuids),
        ),
      ]),
  AccessTokenCheck,
  SocketSessions,
];
