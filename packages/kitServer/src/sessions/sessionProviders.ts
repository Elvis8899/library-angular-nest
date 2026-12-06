import { factory, type Provider } from "../application/container.js";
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
import { JwtService } from "./jwtService.js";
import { RefreshSessionStore } from "./refreshSessions.js";
import { jwtOptionsOf, Sessions, type SessionOptions } from "./sessions.js";
import { SocketSessions } from "./socketSessions.js";

/** The sessions' options, and what announces a change of access. */
export interface SessionProviderOptions extends SessionOptions {
  /**
   * The app's event telling some logins' open tabs their versions moved
   * (`AccessVersions.changed` or `ended`), published after the new
   * versions are held, before their sockets close; undefined announces
   * nothing. The change says why (`reason`) and which session an `ended`
   * spared (`except`), whose tab mustn't be told to refresh: an app
   * announcing an `ended` leaves that session out, or announces only
   * `accessChanged` (an ended session's sockets close all the same). None,
   * the tabs find out at their next request or as their sockets close.
   */
  announce?: (
    userIds: string[],
    change: AccessChange,
  ) => DomainEvent | undefined;
}

/**
 * The sessions' providers, for the module that logs users in: `JwtService`
 * (the access tokens' secret, audience, issuer and lifetime by default),
 * `AccessVersions`, `Sessions`, `AccessTokenCheck` and `SocketSessions`
 * (the open sockets, closed when their login's versions move). They take the app's
 * `RefreshSessionStore` and `AccessVersionStore` adapters, its `Clock`,
 * `RealUUIDGeneratorService` and `DomainEventPublisher`.
 */
export const sessionProviders = ({
  announce,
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
  AccessTokenCheck,
  SocketSessions,
];
