import { FPF, T, TE } from "../application/monads.js";

/**
 * Where the logins' access versions are read: the app's adapter over its
 * accounts (a column of its users). The app writes them itself, in the
 * same write as the change they follow.
 */
export abstract class AccessVersionStore {
  /** The current access versions of these logins; one that doesn't exist
   * is left out. */
  abstract versionsOf: (
    userIds: readonly string[],
  ) => TE.TaskEither<Error, ReadonlyMap<string, number>>;
}

/**
 * Some logins' versions moved: their sessions `ended` (logout,
 * deactivation, a new password, a deletion: their refresh fails too), or
 * only their access changed (`accessChanged`: a role, a permission, what
 * their tokens say), their refresh carrying the new access.
 */
export interface AccessChange {
  userIds: readonly string[];
  reason: "ended" | "accessChanged";
}

/** What hears each change (`AccessVersions.watch`): an open socket's
 * server, which closes or re-checks those logins' sockets. */
export type AccessChangeListener = (change: AccessChange) => void;

/**
 * The logins' access versions, which their access tokens carry (`av`), held
 * in memory: every request's check and every socket's handshake ask whether
 * a token's is current, so the store is read only for a login not held or
 * a token that doesn't match.
 *
 * One process only: each write that moves a version must tell this
 * process (`changed`) once it's done, and another process's copy would go
 * on holding the old version, answering its tokens as current.
 */
export class AccessVersions {
  private readonly held = new Map<string, number>();
  private readonly listeners = new Set<AccessChangeListener>();

  constructor(
    private readonly store: AccessVersionStore,
    private readonly announce: (
      userIds: readonly string[],
    ) => TE.TaskEither<Error, void> = () => TE.right(undefined),
  ) {}

  /** Whether a token carrying `version` is the login's current one; never
   * for a login that doesn't exist. */
  isCurrent = (
    userId: string,
    version: number,
  ): TE.TaskEither<Error, boolean> =>
    this.held.get(userId) === version
      ? TE.right(true)
      : FPF.pipe(
          this.hold([userId]),
          TE.map(() => this.held.get(userId) === version),
        );

  /**
   * After a write that moved these logins' access versions, their access
   * changed (a role, a permission) but their sessions go on: holds the new
   * ones, so older tokens are refused from the next request, announces it
   * (the sessions' `announce`: the app's event telling their open tabs),
   * then tells the listeners (`watch`), their sockets closed or re-checked.
   * None changed, nothing to do.
   */
  changed = (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    this.moved({ userIds, reason: "accessChanged" });

  /**
   * As `changed`, after a write that ended these logins' sessions (logout,
   * deactivation, a new password, a deletion): the listeners close their
   * sockets.
   */
  ended = (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    this.moved({ userIds, reason: "ended" });

  /**
   * Hears each change `changed` and `ended` tell, after it is held and
   * announced, until the returned function is called. A listener that
   * throws doesn't stop the others, nor the write that told it.
   */
  watch = (listener: AccessChangeListener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** As `changed`, without the announcement nor the listeners: the new
   * versions held, every open socket left as it is. */
  hold = (userIds: readonly string[]): TE.TaskEither<Error, void> =>
    FPF.pipe(
      this.store.versionsOf(userIds),
      TE.map((versions) => {
        for (const userId of userIds) {
          const version = versions.get(userId);
          if (version === undefined) this.held.delete(userId);
          else this.held.set(userId, version);
        }
      }),
    );

  // Held, then announced, then heard: an app's announcement reaches the
  // tabs before their sockets close, and the sockets close even when it
  // fails
  private moved = (change: AccessChange): TE.TaskEither<Error, void> =>
    change.userIds.length === 0
      ? TE.right(undefined)
      : FPF.pipe(
          this.hold(change.userIds),
          TE.chain(() =>
            FPF.pipe(
              this.announce(change.userIds),
              T.chainFirstIOK(() => () => {
                this.tell(change);
              }),
            ),
          ),
        );

  private tell = (change: AccessChange): void => {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch {
        // Its own failure: the change is held all the same
      }
    }
  };
}
